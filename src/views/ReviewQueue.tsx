import React from 'react';
import type { FixDiff, FixProposal, ReviewFinding } from '../types';
import { CheckCircle2, KeyRound, RefreshCw, Sparkles, TriangleAlert } from 'lucide-react';
import { apiGet, apiPost, getErrorMessage } from '../api/client';
import { Box, Button, EmptyState, ErrorMessage, Field, Page, PageHeader, Panel, Tabs, Text, TextInput, Textarea } from '../components/ui';

export const REVIEW_KEY_STORAGE = 'franco_review_key';
export const REVIEWER_STORAGE = 'franco_review_name';
type Stage = 'ai_1' | 'ai_2' | 'final' | 'needs_fixes' | 'published';
type ReviewKind = 'content' | 'lesson' | 'exam' | 'drill';
type ReviewQuestion = { id: string; prompt: string; context: string; answer: string; choices: { id?: string; key?: string; text: string }[] };
type AiReview = { stage: number; verdict: 'approve' | 'reject'; model: string; findings: ReviewFinding[] };
type Duplicate = { question_id: string; other_kind: string; other_id: string; other_prompt: string; other_answer: string; kind: string; similarity: number; other_status?: string };
type AuditEntry = { version: string; reviewer: string; note: string; action: string; override_note?: string | null; overridden_reviews: AiReview[]; created_at: string };
type ReviewEntry = { kind: ReviewKind; id: string; version: string; level: string; status: string; report_count?: number; fix_proposal?: FixProposal; fix_diff?: FixDiff[]; revision_json?: string; audit?: AuditEntry[]; questions: ReviewQuestion[]; reviews: AiReview[]; duplicates: Duplicate[]; lesson: { explanation?: string; outcome?: string } | null };
type StudioAction = 'force-publish' | 'resubmit' | 'accept-fix' | 'reject-fix';
type Queue = { total: number; items: ReviewEntry[] };
const PAGE_SIZE = 40;
const ACTION_LABELS: Record<string, string> = { publish: 'Published', force_publish: 'Force published', return: 'Returned for revision', resubmit: 'Resubmitted', fix_proposed: 'Fix proposed', fix_accepted: 'Fix accepted', fix_rejected: 'Fix rejected' };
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
function identity(entry: ReviewEntry) { return `${entry.kind}:${entry.id}`; }

export function ReviewQueue({ onKeyChange, reviewerName }: { onKeyChange?: (hasKey: boolean) => void; reviewerName?: string }) {
  const [apiKey, setApiKey] = React.useState(() => localStorage.getItem(REVIEW_KEY_STORAGE) || '');
  const [keyDraft, setKeyDraft] = React.useState('');
  const [stage, setStage] = React.useState<Stage>(initialStage);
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
      const result = await apiGet<Queue>(`/api/content/v1/review/queue?stage=${stage}&limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}`, null, { apiKey });
      if (current === requestId.current) setQueue(result);
    } catch (cause) {
      if (current === requestId.current) { setError(getErrorMessage(cause)); setQueue(null); }
    } finally { if (current === requestId.current) setLoading(false); }
  }, [apiKey, stage, page]);
  React.useEffect(() => { void load(); }, [load]);
  function changeStage(next: Stage) {
    requestId.current++;
    setStage(next); setPage(0); setQueue(null); setSelected({});
    const url = new URL(window.location.href); url.searchParams.set('stage', next); window.history.replaceState({}, '', url);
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
  function toggle(entry: ReviewEntry) {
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
  async function returnEntry(entry: ReviewEntry) {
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
  async function takeOffline(entry: ReviewEntry) {
    if (!reviewer.trim() || entry.kind !== 'content') { setError('Provide your name for this Practice question.'); return; }
    setBusy(true); setError('');
    try {
      await apiPost(`/api/content/v1/items/${encodeURIComponent(entry.id)}/reject`, { note: note.trim() ? `${reviewer.trim()}: ${note.trim()}` : reviewer.trim() }, null, { apiKey });
      localStorage.setItem(REVIEWER_STORAGE, reviewer.trim());
      await load();
    } catch (cause) { setError(getErrorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function studioAction(entry: ReviewEntry, action: StudioAction, detail: string) {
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
  if (!apiKey) return <Box className="review-studio"><Page><PageHeader eyebrow="Content review" title="The review studio" lede="Use a content review key to inspect every stage and publish verified questions." />
    <Panel><Box as="form" className="review-key-form" onSubmit={saveKey}>
      <Field label="Review API key" icon={KeyRound}><TextInput type="password" value={keyDraft} onChange={event => setKeyDraft(event.target.value)} placeholder="CONTENT_API_KEY" autoComplete="off" /></Field>
      <Button variant="primary" type="submit" icon={KeyRound} disabled={!keyDraft.trim()}>Open review studio</Button>
      <Text variant="note">The key stays in this browser and is sent in the x-api-key header.</Text>
    </Box></Panel></Page></Box>;
  const visible = queue?.items ?? [];
  const selectedCount = Object.keys(selected).length;
  return <Box className="review-studio"><Page><PageHeader eyebrow="Content quality" title="The review studio" lede="Two independent AI checks, then your final call. Practice and Learn questions share this queue." />
    <Box className="review-pipeline-steps"><Text><Sparkles size={18} /> Incoming</Text><Text>AI reviewer 1</Text><Text>AI reviewer 2</Text><Text>Final verification</Text><Text><CheckCircle2 size={18} /> Live</Text></Box>
    <Tabs variant="section" ariaLabel="Review stage" options={STAGES} value={stage} onChange={changeStage} />
    <Box className="review-toolbar"><Text variant="muted">{loading ? 'Loading…' : `${queue?.total ?? 0} item${queue?.total === 1 ? '' : 's'} in this stage`}</Text><Box className="review-actions"><Button variant="text" icon={RefreshCw} onClick={() => void load()} disabled={loading}>Refresh</Button><Button variant="text" onClick={clearKey}>Remove key</Button></Box></Box>
    {(stage === 'final' || stage === 'needs_fixes' || stage === 'published') && <Panel><Box className="review-batch-panel"><Text as="h2">{stage === 'final' ? 'Final verification' : stage === 'published' ? 'Live question review' : 'Resolve review findings'}</Text><Text variant="muted">{stage === 'published' ? 'Learner-reported questions appear first. You can add evidence before taking one offline.' : 'Review the answer, AI reports, and possible duplicates. Publication checks every version again.'}</Text>
      <Box className="review-batch-fields"><Field label="Your name"><TextInput required aria-label="Reviewer name" placeholder="Reviewer name" value={reviewer} onChange={event => setReviewer(event.target.value)} /></Field><Field label="Review evidence"><TextInput aria-label="Review evidence" placeholder="What did you verify?" value={note} onChange={event => setNote(event.target.value)} /></Field></Box>
      <Text variant="note">Only your name is required. Optional evidence is used for every action, including force publish.</Text>
      {stage === 'final' && <Box className="review-batch-actions"><Button variant="text" disabled={!visible.length} onClick={() => setSelected(current => { const next = { ...current }; for (const entry of visible) next[identity(entry)] = { kind: entry.kind, id: entry.id, version: entry.version }; return next; })}>Select this page</Button><Button variant="text" disabled={!selectedCount} onClick={() => setSelected({})}>Clear selection</Button><Button variant="primary" disabled={busy || !selectedCount || !reviewer.trim()} onClick={() => void publishSelected()}>Publish {selectedCount} selected</Button></Box>}
    </Box></Panel>}
    {error && <Box id="review-action-error" role="alert"><ErrorMessage message={error} /></Box>}
    {!loading && queue?.total === 0 && <EmptyState icon={stage === 'needs_fixes' ? TriangleAlert : CheckCircle2} title="Nothing in this stage" text="New or re-reviewed questions will appear here automatically." />}
    <Box className="review-stage-list">{visible.map(entry => <ReviewCard key={`${identity(entry)}:${entry.version}`} entry={entry} selected={Boolean(selected[identity(entry)])} selectable={stage === 'final'} returnable={(stage === 'final' || stage === 'needs_fixes') && entry.status !== 'revision_needed'} actionable={stage === 'final' || stage === 'needs_fixes'} busy={busy} onAction={(action, detail) => void studioAction(entry, action, detail)} canReturn={Boolean(reviewer.trim()) && !busy} onToggle={() => toggle(entry)} onReturn={() => void returnEntry(entry)} onTakeOffline={() => void takeOffline(entry)} offlineable={stage === 'published' && entry.kind === 'content'} />)}</Box>
    {queue && queue.total > PAGE_SIZE && <Box className="review-pagination"><Button variant="text" disabled={loading || page === 0} onClick={() => { requestId.current++; setPage(value => value - 1); }}>Previous</Button><Text>Page {page + 1} of {Math.ceil(queue.total / PAGE_SIZE)}</Text><Button variant="text" disabled={loading || (page + 1) * PAGE_SIZE >= queue.total} onClick={() => { requestId.current++; setPage(value => value + 1); }}>Next</Button></Box>}
  </Page></Box>;
}

function ReviewCard({ entry, selected, selectable, returnable, canReturn, onToggle, onReturn, onTakeOffline, offlineable, actionable, busy, onAction }: { key?: React.Key; entry: ReviewEntry; selected: boolean; selectable: boolean; returnable: boolean; canReturn: boolean; onToggle: () => void; onReturn: () => void; onTakeOffline: () => void; offlineable: boolean; actionable: boolean; busy: boolean; onAction: (action: StudioAction, detail: string) => void }) {
  const [revision, setRevision] = React.useState(entry.revision_json ?? '');
  const exact = entry.duplicates?.filter(match => match.kind === 'exact' || match.kind === 'answer_conflict') ?? [];
  return <Panel><Box className="review-stage-card"><Box className="review-stage-heading"><Box><Text variant="muted">{entry.kind === 'lesson' ? 'Learn lesson' : entry.kind === 'content' ? 'Practice question' : entry.kind === 'exam' ? 'Exam question' : 'Practice drill'} · {entry.level}{entry.report_count ? ` · ${entry.report_count} learner reports` : ''}</Text><Text as="h2">{entry.kind === 'lesson' ? entry.id : entry.questions[0]?.prompt}</Text></Box>{selectable && <Button variant={selected ? 'primary' : 'text'} onClick={onToggle}>{selected ? 'Selected' : 'Select for publication'}</Button>}</Box>
    {entry.lesson?.outcome && <Text>{entry.lesson.outcome}</Text>}
    <Box className="review-question-details"><Text as="h3">{entry.questions.length === 1 ? 'Question and answer' : `${entry.questions.length} questions and answers`}</Text><Box className="review-question-grid">{entry.questions.map(question => <Box key={question.id} className="review-question-card"><Text as="strong">{question.prompt}</Text>{question.context && <Text variant="muted">{question.context}</Text>}{question.choices?.length > 0 && <Box>{question.choices.map((choice, index) => <Text key={`${question.id}:${index}`} variant="muted">{choice.id ?? choice.key ?? index + 1}. {choice.text}</Text>)}</Box>}<Text>Answer: <Text as="strong">{question.answer || 'No keyed answer'}</Text></Text></Box>)}</Box></Box>
    <Box className="review-ai-reports">{[1, 2].map(number => { const review = entry.reviews.find(item => item.stage === number); return <Box key={number} className="review-ai-report"><Text as="strong">AI reviewer {number} · {review ? review.verdict : 'Waiting'}</Text>{review?.findings.length ? review.findings.map((finding, index) => <Text key={index}>{finding.issue}: {finding.reason}</Text>) : <Text variant="muted">{review ? 'No issues reported.' : 'No review yet.'}</Text>}</Box>; })}</Box>
    {entry.duplicates?.length > 0 && <Box className="review-duplicates"><Text as="strong"><TriangleAlert size={17} /> {entry.duplicates.length} possible duplicate{entry.duplicates.length === 1 ? '' : 's'}{exact.length ? ` · ${exact.length} exact/conflicting` : ''}</Text>{entry.duplicates.map(match => <Text key={`${match.question_id}:${match.other_kind}:${match.other_id}`}>{match.kind} ({Math.round(match.similarity * 100)}%) · {match.other_kind} · {match.other_status?.replaceAll('_', ' ') ?? 'status unavailable'}: {match.other_prompt} · answer: {match.other_answer}</Text>)}</Box>}
    {actionable && entry.fix_proposal && <Box className="review-proposed-fix">
      <Text as="h3">Proposed fix</Text>
      <Text>By {entry.fix_proposal.fixed_by === 'muse' ? 'Muse' : 'Codex'} · {new Date(entry.fix_proposal.created_at).toLocaleString()}</Text>
      {entry.fix_proposal.findings.map((entry, index) => <Box key={index} className="review-audit-entry">
        <Text as="strong">{entry.finding.issue} · {entry.verdict}</Text><Text variant="muted">{entry.finding.reason}</Text><Text>{entry.reason}</Text>
      </Box>)}
      {entry.fix_proposal.type === 'assessment'
        ? <Text>This assessment recommends force publishing the original version. Review the reasons above before using Force publish.</Text>
        : <Box><Text variant="note">Read-only changes. Sending this fix restarts AI review 1 → AI review 2 → Final from scratch, with the fixing agent excluded.</Text>
          {entry.fix_diff?.map(change => <Box key={change.field} className="review-fix-field"><Text as="strong">{change.field}</Text><Box className="review-fix-comparison">
            <Box><Text variant="note">Before</Text><Text as="pre">{typeof change.before === 'string' ? change.before : JSON.stringify(change.before, null, 2)}</Text></Box>
            <Box><Text variant="note">After</Text><Text as="pre">{typeof change.after === 'string' ? change.after : JSON.stringify(change.after, null, 2)}</Text></Box>
          </Box></Box>)}
          <Button variant="primary" disabled={!canReturn || busy} onClick={() => onAction('accept-fix', '')}>Send to AI review — restart AI review 1 → AI review 2 → Final from scratch</Button>
        </Box>}
      <Button variant="text" disabled={!canReturn || busy} onClick={() => onAction('reject-fix', '')}>Reject fix</Button>
    </Box>}
    {entry.audit?.length ? <Box className="review-audit"><Text as="h3">Review history</Text>{entry.audit.map((audit, index) => <Box key={index} className="review-audit-entry"><Text as="strong">{ACTION_LABELS[audit.action] ?? audit.action} · {audit.reviewer}</Text><Text variant="note">{new Date(audit.created_at).toLocaleString()} · version {audit.version.slice(0, 18)}</Text><Text>{audit.note}</Text>{audit.override_note && <Text><Text as="strong">Override reason: </Text>{audit.override_note}</Text>}{audit.overridden_reviews?.map(review => <Box key={review.stage}><Text>{audit.action === 'force_publish' ? 'Overridden AI' : 'AI at return'} {review.stage}: {review.verdict}</Text>{review.findings.map((finding, i) => <Text key={i}>{finding.issue}: {finding.reason}</Text>)}</Box>)}</Box>)}</Box> : null}
    {actionable && <Box className="review-resolution">
      {entry.status === 'revision_needed' && entry.revision_json && <Box as="details"><Box as="summary">Edit and resubmit for AI review</Box><Text variant="note">Edit the question JSON below. Keep the existing field names; resubmission validates the answer and starts fresh AI checks.</Text><Textarea aria-label={`Revision for ${entry.id}`} rows={12} value={revision} onChange={event => setRevision(event.target.value)} /><Button variant="primary" disabled={!canReturn || busy || !revision.trim()} onClick={() => onAction('resubmit', revision)}>Resubmit revised question</Button></Box>}
      <Box as="details"><Box as="summary">Force publish with a human override</Box><Text variant="note">Bypass AI verdicts for this exact version. Structural and duplicate checks still apply. Your optional evidence and overridden findings will remain in its history.</Text><Button variant="primary" disabled={!canReturn || busy} onClick={() => onAction('force-publish', '')}>Force publish this version</Button></Box>
    </Box>}
    <Box className="review-stage-footer"><Text variant="note">Version {entry.version.slice(0, 18)} · {entry.status.replaceAll('_', ' ')}</Text>{returnable && <Button variant="text" disabled={!canReturn} onClick={onReturn}>Return for revision</Button>}{offlineable && <Button variant="text" disabled={!canReturn} onClick={onTakeOffline}>Take offline</Button>}</Box>
  </Box></Panel>;
}
