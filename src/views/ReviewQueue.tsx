import React from 'react';
import type { CurriculumTextbook, FixDiff, FixProposal } from '../types';
import { aiReports, auditNote, diffValue, type AiReview, type AuditEntry } from '../presenters/review-studio.presenter';
import { CheckCircle2, KeyRound, RefreshCw, Sparkles, TriangleAlert } from 'lucide-react';
import { apiGet, apiPost, getErrorMessage } from '../api/client';
import { Box, Button, Callout, CollapsibleSection, EmptyState, ErrorMessage, Field, PageHeader, PageSkeleton, Pagination, Panel, ReviewEntry, ReviewFixDiff, ReviewNoteList, ReviewPipeline, ReviewQuestionList, ReviewReports, SectionHeader, SegmentedControl, Tabs, Text, Textarea } from '../components/ui';
import { TextbookListening, TextbookTeaching } from '../components/TextbookLesson';

export const REVIEW_KEY_STORAGE = 'franco_review_key';
export const REVIEWER_STORAGE = 'franco_review_name';
type Stage = 'ai_1' | 'ai_2' | 'final' | 'needs_fixes' | 'published';
type ReviewKind = 'content' | 'lesson' | 'drill';
type ReviewQuestion = { id: string; prompt: string; context: string; answer: string; choices: { id?: string; key?: string; text: string }[] };
type Duplicate = { question_id: string; other_kind: string; other_id: string; other_prompt: string; other_answer: string; kind: string; similarity: number; other_status?: string };
type QueueEntry = { kind: ReviewKind; id: string; version: string; level: string; status: string; blockers?: string[]; report_count?: number; fix_proposal?: FixProposal; fix_diff?: FixDiff[]; revision_json?: string; audit?: AuditEntry[]; questions: ReviewQuestion[]; reviews: AiReview[]; duplicates: Duplicate[]; lesson: LessonReviewContext | null };
// FRA-293: a lesson's textbook blocks, keyed by the lesson that carries each one.
type LessonReviewContext = { explanation?: string; outcome?: string; textbooks?: Record<string, CurriculumTextbook> };
type StudioAction = 'force-publish' | 'resubmit' | 'accept-fix' | 'reject-fix';
type KindCounts = { lesson: number; content: number; drill: number };
type Queue = { total: number; items: QueueEntry[]; counts?: KindCounts };
// FRA-342: Learn lessons (one card per topic) list after every practice
// question, so a filter keeps them one click away.
type KindFilter = 'all' | 'lesson' | 'content';
function initialKind(): KindFilter {
  const requested = new URLSearchParams(window.location.search).get('kind');
  return requested === 'lesson' || requested === 'content' ? requested : 'all';
}
const PAGE_SIZE = 40;
const STAGES: { id: Stage; label: string }[] = [
  { id: 'ai_1', label: 'AI review 1' },
  { id: 'ai_2', label: 'AI review 2' }, { id: 'final', label: 'Final review' },
  { id: 'needs_fixes', label: 'Needs fixes' }, { id: 'published', label: 'Published' },
];
function initialStage(): Stage {
  const requested = new URLSearchParams(window.location.search).get('stage');
  if (requested === 'incoming') return 'ai_1';
  return STAGES.find(value => value.id === requested)?.id ?? 'final';
}
function identity(entry: QueueEntry) { return `${entry.kind}:${entry.id}`; }

export function ReviewQueue({ onKeyChange, reviewerName }: { onKeyChange?: (hasKey: boolean) => void; reviewerName?: string }) {
  const [apiKey, setApiKey] = React.useState(() => localStorage.getItem(REVIEW_KEY_STORAGE) || '');
  const [keyDraft, setKeyDraft] = React.useState('');
  const [stage, setStage] = React.useState<Stage>(initialStage);
  const [kind, setKind] = React.useState<KindFilter>(initialKind);
  const [page, setPage] = React.useState(0);
  const [queue, setQueue] = React.useState<Queue | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [selected, setSelected] = React.useState<Record<string, { kind: ReviewKind; id: string; version: string }>>({});
  const [reviewer, setReviewer] = React.useState(() => reviewerName?.trim() || localStorage.getItem(REVIEWER_STORAGE) || '');
  const [note, setNote] = React.useState('');
  React.useEffect(() => { if (error) document.getElementById('review-action-error')?.scrollIntoView({ block: 'nearest' }); }, [error]);
  const requestId = React.useRef(0);
  const load = React.useCallback(async () => {
    if (!apiKey) return;
    const current = ++requestId.current;
    setLoading(true); setError('');
    try {
      const result = await apiGet<Queue>(`/api/content/v1/review/queue?stage=${stage}&kind=${kind}&limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}`, null, { apiKey });
      if (current === requestId.current) setQueue(result);
    } catch (cause) {
      if (current === requestId.current) { setError(getErrorMessage(cause)); setQueue(null); }
    } finally { if (current === requestId.current) setLoading(false); }
  }, [apiKey, stage, kind, page]);
  React.useEffect(() => { void load(); }, [load]);
  function changeStage(next: Stage) {
    requestId.current++;
    setStage(next); setPage(0); setQueue(null); setSelected({});
    const url = new URL(window.location.href); url.searchParams.set('stage', next); window.history.replaceState({}, '', url);
  }
  function changeKind(next: KindFilter) {
    requestId.current++;
    setKind(next); setPage(0); setQueue(null); setSelected({});
    const url = new URL(window.location.href);
    if (next === 'all') url.searchParams.delete('kind'); else url.searchParams.set('kind', next);
    window.history.replaceState({}, '', url);
  }
  function saveKey(event: React.FormEvent) {
    event.preventDefault(); if (!keyDraft.trim()) return;
    requestId.current++;
    localStorage.setItem(REVIEW_KEY_STORAGE, keyDraft.trim()); setApiKey(keyDraft.trim()); onKeyChange?.(true);
  }
  function clearKey() {
    requestId.current++;
    localStorage.removeItem(REVIEW_KEY_STORAGE); setApiKey(''); setKeyDraft(''); setQueue(null); setSelected({}); onKeyChange?.(false);
  }
  function toggle(entry: QueueEntry) {
    setSelected(current => {
      const next = { ...current }; const key = identity(entry);
      if (next[key]) delete next[key]; else next[key] = { kind: entry.kind, id: entry.id, version: entry.version };
      return next;
    });
  }
  async function publishSelected() {
    if (!Object.keys(selected).length || !reviewer.trim()) { setError('Select an item and provide your name.'); return; }
    setBusy(true); setError('');
    try {
      const entries = Object.keys(selected).map(key => selected[key]);
      for (let offset = 0; offset < entries.length; offset += 100) {
        const items = entries.slice(offset, offset + 100);
        await apiPost('/api/content/v1/review/finalize', { items, reviewer: reviewer.trim(), note: note.trim() }, null, { apiKey });
        localStorage.setItem(REVIEWER_STORAGE, reviewer.trim());
        setSelected(current => { const next = { ...current }; for (const item of items) delete next[`${item.kind}:${item.id}`]; return next; });
      }
      setNote(''); await load();
    } catch (cause) { setError(getErrorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function returnEntry(entry: QueueEntry) {
    if (!reviewer.trim()) { setError('Provide your name before returning an item.'); return; }
    setBusy(true); setError('');
    try {
      await apiPost('/api/content/v1/review/return', { kind: entry.kind, id: entry.id, version: entry.version, reviewer: reviewer.trim(), note: note.trim() }, null, { apiKey });
      localStorage.setItem(REVIEWER_STORAGE, reviewer.trim());
      setSelected(current => { const next = { ...current }; delete next[identity(entry)]; return next; });
      await load();
    } catch (cause) { setError(getErrorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function takeOffline(entry: QueueEntry) {
    if (!reviewer.trim() || entry.kind !== 'content') { setError('Provide your name for this Practice question.'); return; }
    setBusy(true); setError('');
    try {
      await apiPost(`/api/content/v1/items/${encodeURIComponent(entry.id)}/reject`, { note: note.trim() ? `${reviewer.trim()}: ${note.trim()}` : reviewer.trim() }, null, { apiKey });
      localStorage.setItem(REVIEWER_STORAGE, reviewer.trim());
      await load();
    } catch (cause) { setError(getErrorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function studioAction(entry: QueueEntry, action: StudioAction, detail: string) {
    if (!reviewer.trim()) { setError('Provide your name.'); return; }
    if (action === 'resubmit' && !detail.trim()) { setError('Provide a revised question.'); return; }
    setBusy(true); setError('');
    try {
      const target = { kind: entry.kind, id: entry.id, version: entry.version };
      await apiPost(`/api/content/v1/review/${action}`, action === 'force-publish'
        ? { items: [target], reviewer: reviewer.trim(), note: note.trim(), override_note: note.trim() || null }
        : action === 'resubmit'
          ? { ...target, reviewer: reviewer.trim(), note: note.trim(), revision_json: detail }
          : { ...target, proposal_id: entry.fix_proposal?.id, reviewer: reviewer.trim(), note: note.trim() }, null, { apiKey });
      localStorage.setItem(REVIEWER_STORAGE, reviewer.trim());
      setSelected(current => { const next = { ...current }; delete next[identity(entry)]; return next; });
      await load();
    } catch (cause) { setError(getErrorMessage(cause)); }
    finally { setBusy(false); }
  }
  const header = <PageHeader eyebrow={apiKey ? 'Content quality' : 'Content review'} title="The review studio"
    lede={apiKey ? 'Two independent AI checks, then your final call. Practice and Learn questions share this queue.' : 'Use a content review key to inspect every stage and publish verified questions.'} />;
  if (!apiKey) return <Box as="section" direction="column" gap="lg">{header}
    <Panel tone="plain"><Box as="form" direction="column" gap="md" onSubmit={saveKey}>
      <Field label="Review API key" type="password" value={keyDraft} onChange={event => setKeyDraft(event.target.value)} placeholder="CONTENT_API_KEY" autoComplete="off" />
      <Box direction="row"><Button variant="solid" type="submit" icon={KeyRound} disabled={!keyDraft.trim()}>Open review studio</Button></Box>
      <Text variant="note">The key stays in this browser and is sent in the x-api-key header.</Text>
    </Box></Panel></Box>;
  const visible = queue?.items ?? [];
  const selectedCount = Object.keys(selected).length;
  const pageCount = queue ? Math.ceil(queue.total / PAGE_SIZE) : 0;
  return <Box as="section" direction="column" gap="lg">{header}
    <ReviewPipeline label="Review stages" steps={PIPELINE} />
    <Tabs ariaLabel="Review stage" options={STAGES} value={stage} onChange={id => { const next = STAGES.find(option => option.id === id); if (next) changeStage(next.id); }}>
      <Box direction="column" gap="lg">
        <SegmentedControl label="Show" size="sm" value={kind} onChange={changeKind} options={kindOptions(queue?.counts)} />
        <Box direction="row" justify={queue ? 'space-between' : 'flex-end'} align="center" gap="sm" wrap>{queue ? <Text variant="muted">{`${queue.total} item${queue.total === 1 ? '' : 's'} in this stage`}</Text> : null}<Box direction="row" gap="xs" align="center"><Button variant="ghost" size="sm" icon={RefreshCw} onClick={() => void load()} disabled={loading}>Refresh</Button><Button variant="ghost" size="sm" onClick={clearKey}>Remove key</Button></Box></Box>
        {(stage === 'final' || stage === 'needs_fixes' || stage === 'published') && <Panel tone="plain"><Box direction="column" gap="md">
          <SectionHeader title={stage === 'final' ? 'Final verification' : stage === 'published' ? 'Live question review' : 'Resolve review findings'} meta={stage === 'published' ? 'Learner-reported questions appear first. You can add evidence before taking one offline.' : 'Review the answer, AI reports, and possible duplicates. Publication checks every version again.'} />
          <Box direction="row" gap="md" wrap><Field label="Your name" required aria-label="Reviewer name" placeholder="Reviewer name" value={reviewer} onChange={event => setReviewer(event.target.value)} /><Field label="Review evidence" aria-label="Review evidence" placeholder="What did you verify?" value={note} onChange={event => setNote(event.target.value)} /></Box>
          <Text variant="note">Only your name is required. Optional evidence is used for every action, including force publish.</Text>
          {stage === 'final' && <Box direction="row" gap="sm" align="center" wrap><Button variant="ghost" disabled={!visible.length} onClick={() => setSelected(current => { const next = { ...current }; for (const entry of visible) next[identity(entry)] = { kind: entry.kind, id: entry.id, version: entry.version }; return next; })}>Select this page</Button><Button variant="ghost" disabled={!selectedCount} onClick={() => setSelected({})}>Clear selection</Button><Button variant="solid" disabled={busy || !selectedCount || !reviewer.trim()} onClick={() => void publishSelected()}>Publish {selectedCount} selected</Button></Box>}
        </Box></Panel>}
        {error && <Box id="review-action-error" role="alert"><ErrorMessage message={error} /></Box>}
        {loading && !queue && <PageSkeleton label="Loading this stage…" layout="list" count={2} />}
        {!loading && queue?.total === 0 && <EmptyState icon={stage === 'needs_fixes' ? TriangleAlert : CheckCircle2} title="Nothing in this stage" text="New or re-reviewed questions will appear here automatically." />}
        {visible.length > 0 && <Box direction="column" gap="lg">{visible.map(entry => <ReviewCard key={`${identity(entry)}:${entry.version}`} entry={entry} selected={Boolean(selected[identity(entry)])} selectable={stage === 'final'} returnable={(stage === 'final' || stage === 'needs_fixes') && entry.status !== 'revision_needed'} actionable={stage === 'final' || stage === 'needs_fixes'} busy={busy} onAction={(action, detail) => void studioAction(entry, action, detail)} canReturn={Boolean(reviewer.trim()) && !busy} onToggle={() => toggle(entry)} onReturn={() => void returnEntry(entry)} onTakeOffline={() => void takeOffline(entry)} offlineable={stage === 'published' && entry.kind === 'content'} />)}</Box>}
        <Pagination label="Review queue pages" page={page} pageCount={pageCount} disabled={loading} onChange={next => { requestId.current++; setPage(next); }} />
      </Box>
    </Tabs>
  </Box>;
}

function kindOptions(counts?: KindCounts): { value: KindFilter; label: string }[] {
  const count = (value: number | undefined) => (counts ? ` (${value ?? 0})` : '');
  return [
    { value: 'all', label: `All${counts ? ` (${counts.lesson + counts.content + counts.drill})` : ''}` },
    { value: 'lesson', label: `Learn lessons${count(counts?.lesson)}` },
    { value: 'content', label: `Practice questions${count(counts?.content)}` },
  ];
}
const PIPELINE = [{ label: 'Incoming', icon: Sparkles }, { label: 'AI reviewer 1' }, { label: 'AI reviewer 2' }, { label: 'Final verification' }, { label: 'Live', icon: CheckCircle2 }];
const KIND_LABELS: Record<ReviewKind, string> = { lesson: 'Learn lesson', content: 'Practice question', drill: 'Practice drill' };

function ReviewCard({ entry, selected, selectable, returnable, canReturn, onToggle, onReturn, onTakeOffline, offlineable, actionable, busy, onAction }: { key?: React.Key; entry: QueueEntry; selected: boolean; selectable: boolean; returnable: boolean; canReturn: boolean; onToggle: () => void; onReturn: () => void; onTakeOffline: () => void; offlineable: boolean; actionable: boolean; busy: boolean; onAction: (action: StudioAction, detail: string) => void }) {
  const [revision, setRevision] = React.useState(entry.revision_json ?? '');
  const exact = entry.duplicates?.filter(match => match.kind === 'exact' || match.kind === 'answer_conflict') ?? [];
  const fix = actionable ? entry.fix_proposal : undefined;
  return <ReviewEntry
    kicker={`${KIND_LABELS[entry.kind]} · ${entry.level}${entry.report_count ? ` · ${entry.report_count} learner reports` : ''}`}
    title={entry.kind === 'lesson' ? entry.id : entry.questions[0]?.prompt ?? entry.id}
    titleLang={entry.kind === 'lesson' ? undefined : 'fr'}
    action={selectable ? <Button variant={selected ? 'solid' : 'secondary'} size="sm" aria-pressed={selected} onClick={onToggle}>{selected ? 'Selected' : 'Select for publication'}</Button> : undefined}
    meta={`Version ${entry.version.slice(0, 18)} · ${entry.status.replaceAll('_', ' ')}`}
    actions={returnable || offlineable ? <>{returnable && <Button variant="ghost" size="sm" disabled={!canReturn} onClick={onReturn}>Return for revision</Button>}{offlineable && <Button variant="ghost" size="sm" disabled={!canReturn} onClick={onTakeOffline}>Take offline</Button>}</> : undefined}>
    {entry.blockers?.length ? <Callout tone="warm" icon={TriangleAlert} title="Fix this before review">
      <Text variant="note">AI review and publishing wait until it is fixed.</Text>
      {entry.blockers.map(blocker => <Text key={blocker}>{blocker}</Text>)}
    </Callout> : null}
    {entry.lesson?.outcome && <Text>{entry.lesson.outcome}</Text>}
    {Object.entries(entry.lesson?.textbooks ?? {}).map(([lessonId, textbook]) => <CollapsibleSection key={lessonId} variant="v2" title={`Textbook teaching · ${lessonId} · review as learners will read it`}>
      <Box direction="column" gap="lg"><TextbookTeaching textbook={textbook} /><TextbookListening textbook={textbook} transcriptOpen /></Box>
    </CollapsibleSection>)}
    <ReviewQuestionList heading={entry.questions.length === 1 ? 'Question and answer' : `${entry.questions.length} questions and answers`}
      questions={entry.questions.map(question => ({ id: question.id, prompt: question.prompt, context: question.context, answer: question.answer, choices: (question.choices ?? []).map((choice, index) => `${choice.id ?? choice.key ?? index + 1}. ${choice.text}`) }))} />
    <ReviewReports reports={aiReports(entry.reviews)} />
    {entry.duplicates?.length > 0 && <Callout tone="warm" icon={TriangleAlert} title={`${entry.duplicates.length} possible duplicate${entry.duplicates.length === 1 ? '' : 's'}${exact.length ? ` · ${exact.length} exact/conflicting` : ''}`}>
      {entry.duplicates.map(match => <Text key={`${match.question_id}:${match.other_kind}:${match.other_id}`}>{match.kind} ({Math.round(match.similarity * 100)}%) · {match.other_kind} · {match.other_status?.replaceAll('_', ' ') ?? 'status unavailable'}: {match.other_prompt} · answer: {match.other_answer}</Text>)}
    </Callout>}
    {fix && <Panel tone="plain" compact><Box direction="column" gap="md">
      <SectionHeader level={3} size="sm" title="Proposed fix" meta={`By ${fix.fixed_by === 'muse' ? 'Muse' : 'Codex'} · ${new Date(fix.created_at).toLocaleString()}`} />
      <ReviewNoteList notes={fix.findings.map((item, index) => ({ id: `${index}`, title: `${item.finding.issue} · ${item.verdict}`, meta: item.finding.reason, lines: [item.reason] }))} />
      {fix.type === 'assessment'
        ? <Text>This assessment recommends force publishing the original version. Review the reasons above before using Force publish.</Text>
        : <Box direction="column" gap="md"><Text variant="note">Read-only changes. Sending this fix restarts AI review 1 → AI review 2 → Final from scratch, with the fixing agent excluded.</Text>
          <ReviewFixDiff changes={(entry.fix_diff ?? []).map(change => ({ field: change.field, before: diffValue(change.before), after: diffValue(change.after) }))} />
          <Box direction="row"><Button variant="solid" disabled={!canReturn || busy} onClick={() => onAction('accept-fix', '')}>Send to AI review — restart AI review 1 → AI review 2 → Final from scratch</Button></Box>
        </Box>}
      <Box direction="row"><Button variant="ghost" disabled={!canReturn || busy} onClick={() => onAction('reject-fix', '')}>Reject fix</Button></Box>
    </Box></Panel>}
    {entry.audit?.length ? <ReviewNoteList heading="Review history" notes={entry.audit.map(auditNote)} /> : null}
    {actionable && <Box direction="column" gap="sm">
      {entry.status === 'revision_needed' && entry.revision_json && <CollapsibleSection title="Edit and resubmit for AI review"><Text variant="note">Edit the question JSON below. Keep the existing field names; resubmission validates the answer and starts fresh AI checks.</Text><Textarea code aria-label={`Revision for ${entry.id}`} rows={12} value={revision} onChange={event => setRevision(event.target.value)} /><Box direction="row"><Button variant="solid" disabled={!canReturn || busy || !revision.trim()} onClick={() => onAction('resubmit', revision)}>Resubmit revised question</Button></Box></CollapsibleSection>}
      <CollapsibleSection title="Force publish with a human override"><Text variant="note">Bypass AI verdicts for this exact version. Structural and duplicate checks still apply. Your optional evidence and overridden findings will remain in its history.</Text><Box direction="row"><Button variant="solid" disabled={!canReturn || busy} onClick={() => onAction('force-publish', '')}>Force publish this version</Button></Box></CollapsibleSection>
    </Box>}
  </ReviewEntry>;
}
