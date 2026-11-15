import React from 'react';
import { CheckCircle2, KeyRound, RefreshCw, Sparkles, TriangleAlert } from 'lucide-react';
import { apiGet, apiPost, getErrorMessage } from '../api/client';
import { Box, Button, EmptyState, ErrorMessage, Field, Page, PageHeader, Panel, Tabs, Text, TextInput } from '../components/ui';

export const REVIEW_KEY_STORAGE = 'franco_review_key';
type Stage = 'ai_1' | 'ai_2' | 'final' | 'needs_fixes' | 'published';
type ReviewKind = 'content' | 'lesson' | 'exam' | 'drill';
type ReviewQuestion = { id: string; prompt: string; context: string; answer: string; choices: { id?: string; key?: string; text: string }[] };
type AiReview = { stage: number; verdict: 'approve' | 'reject'; model: string; findings: { question_id: string; issue: string; reason: string }[] };
type Duplicate = { question_id: string; other_kind: string; other_id: string; other_prompt: string; other_answer: string; kind: string; similarity: number };
type ReviewEntry = { kind: ReviewKind; id: string; version: string; level: string; status: string; report_count?: number; questions: ReviewQuestion[]; reviews: AiReview[]; duplicates: Duplicate[]; lesson: { explanation?: string; outcome?: string } | null };
type Queue = { total: number; items: ReviewEntry[] };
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
function identity(entry: ReviewEntry) { return `${entry.kind}:${entry.id}`; }

export function ReviewQueue({ onKeyChange }: { onKeyChange?: (hasKey: boolean) => void }) {
  const [apiKey, setApiKey] = React.useState(() => localStorage.getItem(REVIEW_KEY_STORAGE) || '');
  const [keyDraft, setKeyDraft] = React.useState('');
  const [stage, setStage] = React.useState<Stage>(initialStage);
  const [page, setPage] = React.useState(0);
  const [queue, setQueue] = React.useState<Queue | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [selected, setSelected] = React.useState<Record<string, { kind: ReviewKind; id: string; version: string }>>({});
  const [reviewer, setReviewer] = React.useState('');
  const [note, setNote] = React.useState('');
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
    if (!Object.keys(selected).length || !reviewer.trim() || !note.trim()) return;
    setBusy(true); setError('');
    try {
      const entries = Object.keys(selected).map(key => selected[key]);
      for (let offset = 0; offset < entries.length; offset += 100) {
        const items = entries.slice(offset, offset + 100);
        await apiPost('/api/content/v1/review/finalize', { items, reviewer: reviewer.trim(), note: note.trim() }, null, { apiKey });
        setSelected(current => { const next = { ...current }; for (const item of items) delete next[`${item.kind}:${item.id}`]; return next; });
      }
      setNote(''); await load();
    } catch (cause) { setError(getErrorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function returnEntry(entry: ReviewEntry) {
    if (!reviewer.trim() || !note.trim()) return;
    setBusy(true); setError('');
    try {
      await apiPost('/api/content/v1/review/return', { kind: entry.kind, id: entry.id, version: entry.version, reviewer: reviewer.trim(), note: note.trim() }, null, { apiKey });
      setSelected(current => { const next = { ...current }; delete next[identity(entry)]; return next; });
      await load();
    } catch (cause) { setError(getErrorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function takeOffline(entry: ReviewEntry) {
    if (!reviewer.trim() || !note.trim() || entry.kind !== 'content') return;
    setBusy(true); setError('');
    try {
      await apiPost(`/api/content/v1/items/${encodeURIComponent(entry.id)}/reject`, { note: `${reviewer.trim()}: ${note.trim()}` }, null, { apiKey });
      await load();
    } catch (cause) { setError(getErrorMessage(cause)); }
    finally { setBusy(false); }
  }
  if (!apiKey) return <Page><PageHeader eyebrow="Content review" title="The review studio" lede="Use a content review key to inspect every stage and publish verified questions." />
    <Panel><Box as="form" className="review-key-form" onSubmit={saveKey}>
      <Field label="Review API key" icon={KeyRound}><TextInput type="password" value={keyDraft} onChange={event => setKeyDraft(event.target.value)} placeholder="CONTENT_API_KEY" autoComplete="off" /></Field>
      <Button variant="primary" type="submit" icon={KeyRound} disabled={!keyDraft.trim()}>Open review studio</Button>
      <Text variant="note">The key stays in this browser and is sent in the x-api-key header.</Text>
    </Box></Panel></Page>;
  const visible = queue?.items ?? [];
  const selectedCount = Object.keys(selected).length;
  return <Page><PageHeader eyebrow="Content quality" title="The review studio" lede="Two independent AI checks, then your final call. Practice and Learn questions share this queue." />
    <Box className="review-pipeline-steps"><Text><Sparkles size={18} /> Incoming</Text><Text>AI reviewer 1</Text><Text>AI reviewer 2</Text><Text>Final verification</Text><Text><CheckCircle2 size={18} /> Live</Text></Box>
    <Tabs variant="section" ariaLabel="Review stage" options={STAGES} value={stage} onChange={changeStage} />
    <Box className="review-toolbar"><Text variant="muted">{loading ? 'Loading…' : `${queue?.total ?? 0} items in this stage`}</Text><Box className="review-actions"><Button variant="text" icon={RefreshCw} onClick={() => void load()} disabled={loading}>Refresh</Button><Button variant="text" onClick={clearKey}>Remove key</Button></Box></Box>
    {(stage === 'final' || stage === 'needs_fixes' || stage === 'published') && <Panel><Box className="review-batch-panel"><Text as="h2">{stage === 'final' ? 'Final verification' : stage === 'published' ? 'Live question review' : 'Send back for revision'}</Text><Text variant="muted">{stage === 'published' ? 'Learner-reported questions appear first. Give a reason before taking one offline.' : 'Review the answer, AI reports, and possible duplicates. Publication checks every version again.'}</Text>
      <Box className="review-batch-fields"><TextInput aria-label="Reviewer name" placeholder="Your name" value={reviewer} onChange={event => setReviewer(event.target.value)} /><TextInput aria-label="Review evidence" placeholder="What did you verify?" value={note} onChange={event => setNote(event.target.value)} /></Box>
      {stage === 'final' && <Box className="review-batch-actions"><Button variant="text" disabled={!visible.length} onClick={() => setSelected(current => { const next = { ...current }; for (const entry of visible) next[identity(entry)] = { kind: entry.kind, id: entry.id, version: entry.version }; return next; })}>Select this page</Button><Button variant="text" disabled={!selectedCount} onClick={() => setSelected({})}>Clear selection</Button><Button variant="primary" disabled={busy || !selectedCount || !reviewer.trim() || !note.trim()} onClick={() => void publishSelected()}>Publish {selectedCount} selected</Button></Box>}
    </Box></Panel>}
    {error && <ErrorMessage message={error} />}
    {!loading && queue?.total === 0 && <EmptyState icon={stage === 'needs_fixes' ? TriangleAlert : CheckCircle2} title="Nothing in this stage" text="New or re-reviewed questions will appear here automatically." />}
    <Box className="review-stage-list">{visible.map(entry => <ReviewCard key={identity(entry)} entry={entry} selected={Boolean(selected[identity(entry)])} selectable={stage === 'final'} returnable={stage === 'final' || stage === 'needs_fixes'} canReturn={Boolean(reviewer.trim() && note.trim()) && !busy} onToggle={() => toggle(entry)} onReturn={() => void returnEntry(entry)} onTakeOffline={() => void takeOffline(entry)} offlineable={stage === 'published' && entry.kind === 'content'} />)}</Box>
    {queue && queue.total > PAGE_SIZE && <Box className="review-pagination"><Button variant="text" disabled={loading || page === 0} onClick={() => { requestId.current++; setPage(value => value - 1); }}>Previous</Button><Text>Page {page + 1} of {Math.ceil(queue.total / PAGE_SIZE)}</Text><Button variant="text" disabled={loading || (page + 1) * PAGE_SIZE >= queue.total} onClick={() => { requestId.current++; setPage(value => value + 1); }}>Next</Button></Box>}
  </Page>;
}

function ReviewCard({ entry, selected, selectable, returnable, canReturn, onToggle, onReturn, onTakeOffline, offlineable }: { key?: React.Key; entry: ReviewEntry; selected: boolean; selectable: boolean; returnable: boolean; canReturn: boolean; onToggle: () => void; onReturn: () => void; onTakeOffline: () => void; offlineable: boolean }) {
  const exact = entry.duplicates?.filter(match => match.kind === 'exact' || match.kind === 'answer_conflict') ?? [];
  return <Panel><Box className="review-stage-card"><Box className="review-stage-heading"><Box><Text variant="muted">{entry.kind === 'lesson' ? 'Learn lesson' : entry.kind === 'content' ? 'Practice question' : entry.kind === 'exam' ? 'Exam question' : 'Practice drill'} · {entry.level}{entry.report_count ? ` · ${entry.report_count} learner reports` : ''}</Text><Text as="h2">{entry.kind === 'lesson' ? entry.id : entry.questions[0]?.prompt}</Text></Box>{selectable && <Button variant={selected ? 'primary' : 'text'} onClick={onToggle}>{selected ? 'Selected' : 'Select for publication'}</Button>}</Box>
    {entry.lesson?.outcome && <Text>{entry.lesson.outcome}</Text>}
    <Box as="details" className="review-question-details"><Box as="summary">Inspect {entry.questions.length} question{entry.questions.length === 1 ? '' : 's'} and answers</Box><Box className="review-question-grid">{entry.questions.map(question => <Box key={question.id} className="review-question-card"><Text as="strong">{question.prompt}</Text>{question.context && <Text variant="muted">{question.context}</Text>}{question.choices?.length > 0 && <Box>{question.choices.map((choice, index) => <Text key={`${question.id}:${index}`} variant="muted">{choice.id ?? choice.key}. {choice.text}</Text>)}</Box>}<Text>Answer: <Text as="strong">{question.answer || 'No keyed answer'}</Text></Text></Box>)}</Box></Box>
    <Box className="review-ai-reports">{[1, 2].map(number => { const review = entry.reviews.find(item => item.stage === number); return <Box key={number} className="review-ai-report"><Text as="strong">AI reviewer {number} · {review ? review.verdict : 'Waiting'}</Text>{review?.findings.length ? review.findings.map((finding, index) => <Text key={index}>{finding.issue}: {finding.reason}</Text>) : <Text variant="muted">{review ? 'No issues reported.' : 'No review yet.'}</Text>}</Box>; })}</Box>
    {entry.duplicates?.length > 0 && <Box className="review-duplicates"><Text as="strong"><TriangleAlert size={17} /> {entry.duplicates.length} possible duplicates{exact.length ? ` · ${exact.length} exact/conflicting` : ''}</Text>{entry.duplicates.map(match => <Text key={`${match.question_id}:${match.other_kind}:${match.other_id}`}>{match.kind} ({Math.round(match.similarity * 100)}%) · {match.other_kind}: {match.other_prompt} · answer: {match.other_answer}</Text>)}</Box>}
    <Box className="review-stage-footer"><Text variant="note">Version {entry.version.slice(0, 18)} · {entry.status}</Text>{returnable && <Button variant="text" disabled={!canReturn} onClick={onReturn}>Return for revision</Button>}{offlineable && <Button variant="text" disabled={!canReturn} onClick={onTakeOffline}>Take offline</Button>}</Box>
  </Box></Panel>;
}
