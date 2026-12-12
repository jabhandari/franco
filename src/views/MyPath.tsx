import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useApiResource } from '../hooks/useApi';
import { getLearnProgress, saveLearnProgress, saveProfile, translateWord } from '../api/client';
import type { ContentConcept, ContentConceptsResponse, LearnerProfile } from '../api/client';
import type { DialectVariant, LearnProgressResponse, LearnProgressRow, LearnProgressSaveResponse, LearnRoute, LearnTopicCard, LessonStepScores } from '../types';
import { getErrorMessage } from '../presenters/format.presenter';
import { topicCards, isPublishedLesson } from '../presenters/learn.presenter';
import { parseLearnRoute, learnUrl } from '../presenters/learn-route.presenter';
import {
  CLB_NOTE, examTagLabels, lessonTitle, levelHeading, pathLevels, topicLessons, topicMark, topicMeta, topicsDoneLine, upNext, upNextLine,
  type ProgressState,
} from '../presenters/path.presenter';
import { lessonMeta, lessonWatchOut, playerSteps, resumeStepIndex } from '../presenters/lesson-player.presenter';
import {
  minutesNote, nextLessonAfter, nextLessonLabel, resultEyebrow, resultLessons, resultLine, resultScores, resultTitle, reviewSummary, type NextLesson,
} from '../presenters/lesson-result.presenter';
import { CEFR_LEVELS } from '../presenters/levels.presenter';
import { browserTimeZone } from '../presenters/streak.presenter';
import { CurriculumLesson } from '../components/CurriculumLesson';
import { LevelCheckpoint } from '../components/LevelCheckpoint';
import { checkpointOffer } from '../presenters/checkpoint.presenter';
import {
  ActionStatus, Box, Button, DialectPicker, LessonResult, LevelRail, PageHeader, PageSkeleton, Panel, RequestStatus, ReviewTimeline, SectionHeader,
  SplitLayout, Text, TopicList, TopicRow, UpNextCard,
} from '../components/ui';

type Props = {
  token: string | null;
  profile: LearnerProfile | null;
  // A saved profile row (the accent picker), so the app shell sees it.
  onProfile: (profile: LearnerProfile) => void;
};

// FRA-252: My path, one curriculum from A1 to C2 (replaces Learn). The URL
// (?level&topic&subtopic) is the state, so deep links and Back/Forward work.
export function MyPath({ token, profile, onProfile }: Props) {
  const resource = useApiResource<ContentConceptsResponse>('/api/content/v1/concepts', token);
  const { data, loading, error } = resource;
  const [search, setSearch] = React.useState(window.location.search);
  const [revision, setRevision] = React.useState(0);
  const concepts = data?.concepts ?? [];
  const learnerLevel = profile?.current_level ?? null;
  const route = parseLearnRoute(search, concepts, learnerLevel ?? 'A1');
  // Every level's rows in one read: the level rail shows them all.
  const progressResource = useApiResource<LearnProgressResponse>(`/api/me/learn/progress?level=all&revision=${revision}`, token);
  const rows = progressResource.data?.level === 'all' ? progressResource.data.subtopics : [];
  const progress: ProgressState = progressResource.data?.level === 'all' ? 'ready' : progressResource.error ? 'unavailable' : 'pending';
  const cards = topicCards(concepts, rows, route.level);
  const next = upNext(cards, rows, route.level, progress);
  const selected = cards.find(c => c.slug === route.topic);
  const concept = concepts.find(c => c.slug === route.topic);
  const previous = React.useRef<LearnRoute | null>(null);
  const headingId = React.useId();
  React.useEffect(() => { const pop = () => setSearch(window.location.search); window.addEventListener('popstate', pop); return () => window.removeEventListener('popstate', pop); }, []);
  React.useEffect(() => {
    if (!data) return;
    const url = learnUrl(route);
    if (window.location.pathname + window.location.search !== url) { window.history.replaceState(window.history.state, '', url); setSearch(window.location.search); }
  }, [data, route.level, route.topic, route.subtopic, route.checkpoint]);
  React.useEffect(() => {
    if (!data) return;
    const old = previous.current;
    if (route.subtopic || route.checkpoint) window.scrollTo(0, 0);
    else if (route.topic) document.getElementById(`topic-${route.topic}`)?.scrollIntoView({ block: 'nearest' });
    else if (old?.topic) document.getElementById(`toggle-${old.topic}`)?.focus();
    previous.current = route;
  }, [data, route.level, route.topic, route.subtopic, route.checkpoint]);
  function navigate(nextRoute: LearnRoute) {
    const url = learnUrl(nextRoute);
    if (url === window.location.pathname + window.location.search) return;
    const listUrl = learnUrl({ ...nextRoute, subtopic: undefined });
    if (nextRoute.subtopic && window.location.pathname + window.location.search !== listUrl) window.history.pushState({}, '', listUrl);
    window.history.pushState(nextRoute.subtopic || nextRoute.checkpoint ? { learnReturn: learnUrl({ ...nextRoute, subtopic: undefined, checkpoint: undefined }) } : {}, '', url);
    setSearch(window.location.search);
  }
  // In-app links (level rail, lessons, Up next) carry their own URL.
  function openHref(href: string) {
    const query = href.split('?')[1] ?? '';
    navigate(parseLearnRoute(query, concepts, route.level));
  }
  function back() {
    const fallback = learnUrl({ level: route.level, topic: route.topic });
    if (window.history.state?.learnReturn === fallback) window.history.back();
    else navigate({ level: route.level, topic: route.topic });
  }
  const statuses = <><RequestStatus label="Topics" {...resource} onRetry={resource.retry} /><RequestStatus label="Learning progress" {...progressResource} onRetry={progressResource.retry} /></>;
  const header = <PageHeader title="My path" lede="One curriculum from your first bonjour to C2. We suggest an order; every topic stays open." />;
  if (loading && !data) return <Box as="section" direction="column" gap="lg" aria-label="My path">{statuses}{header}<PageSkeleton label="Loading topics…" layout="topics" count={4} /></Box>;
  if (error && !data) return <RequestStatus label="Topics" {...resource} onRetry={resource.retry} />;
  if (route.checkpoint) return <>{statuses}<LevelCheckpoint key={`${token}:${route.level}`} token={token} level={route.level} onExit={back} onFinished={() => setRevision(r => r + 1)} onOpenLesson={lesson => navigate({ level: lesson.level, topic: lesson.topicId, subtopic: lesson.subtopicId })} /></>;
  if (route.subtopic && selected && concept) return <>{statuses}<LearnLesson key={`${token}:${route.subtopic}`} token={token} card={selected} concept={concept} concepts={concepts} subtopicId={route.subtopic} rows={rows} progress={progress} onExit={back} onSaved={() => setRevision(r => r + 1)} onOpenLesson={lesson => navigate({ level: lesson.level, topic: lesson.slug, subtopic: lesson.subtopicId })} /></>;
  return (
    <Box as="section" direction="column" gap="lg" aria-label="My path">
      {statuses}
      {header}
      <LevelRail levels={pathLevels(concepts, rows, learnerLevel, progress)} selected={route.level} onNavigate={openHref} note={CLB_NOTE} />
      <SplitLayout
        asideLabel="Next steps"
        main={(
          <Panel tone="plain" aria-labelledby={headingId}>
            <SectionHeader id={headingId} title={levelHeading(route.level)} meta={topicsDoneLine(cards, progress)} />
            {cards.length ? (
              <TopicList aria-label={`${route.level} topics`}>
                {cards.map((card, index) => (
                  <TopicRow
                    key={card.slug}
                    slug={card.slug}
                    number={index + 1}
                    title={card.title}
                    mark={topicMark(card, next, progress)}
                    tags={examTagLabels(card.examTags, profile?.goal_detail)}
                    meta={topicMeta(card, progress)}
                    expanded={route.topic === card.slug}
                    onToggle={() => navigate({ level: route.level, ...(route.topic !== card.slug ? { topic: card.slug } : {}) })}
                    lessons={topicLessons(card, route.level, next, progress)}
                    onNavigate={openHref}
                  />
                ))}
              </TopicList>
            ) : <Text>No topics at {route.level} yet. Try another level above.</Text>}
          </Panel>
        )}
        lead={next ? <UpNextCard title={next.title} line={upNextLine(next)} action={{ label: next.started ? 'Continue lesson' : 'Start lesson', href: next.href, onNavigate: openHref }} /> : undefined}
        aside={(
          <>
            {token && checkpointOffer(cards, progress) ? <CheckpointPanel level={route.level} onStart={() => navigate({ level: route.level, checkpoint: true })} /> : null}
            <AccentPanel token={token} profile={profile} onProfile={onProfile} />
          </>
        )}
      />
    </Box>
  );
}

// FRA-257: the way into the level checkpoint (board 3).
function CheckpointPanel({ level, onStart }: { level: string; onStart: () => void }) {
  return (
    <Panel tone="plain">
      <SectionHeader title={`Already know some of ${level}?`} />
      <Text variant="muted">A 15-minute checkpoint marks the topics you’ve mastered, so your path skips ahead.</Text>
      <Button variant="secondary" onClick={onStart}>Take the {level} checkpoint</Button>
    </Panel>
  );
}

// France / Québec / Both, saved to the profile as dialect_variant.
function AccentPanel({ token, profile, onProfile }: { token: string | null; profile: LearnerProfile | null; onProfile: (profile: LearnerProfile) => void }) {
  const [saving, setSaving] = React.useState<DialectVariant | null>(null);
  const [error, setError] = React.useState('');
  const [failed, setFailed] = React.useState<DialectVariant | null>(null);
  async function save(variant: DialectVariant) {
    if (!token) return;
    setSaving(variant);
    setError('');
    setFailed(null);
    try {
      const payload = await saveProfile({ dialect_variant: variant }, token);
      if (payload.profile) onProfile(payload.profile);
    } catch (requestError) {
      setError(requestError instanceof Error ? getErrorMessage(requestError) : 'Could not save your accent.');
      setFailed(variant);
    } finally {
      setSaving(null);
    }
  }
  return (
    <Panel tone="plain">
      <DialectPicker label="Accent" hint="Examples and audio follow your choice." value={saving ?? profile?.dialect_variant ?? 'both'} onChange={variant => void save(variant)} disabled={!token || saving !== null} />
      {saving ? <ActionStatus label="Saving your accent…" /> : null}
      <RequestStatus error={error} onRetry={() => { if (failed) void save(failed); }} />
    </Panel>
  );
}

// One lesson (FRA-253, FRA-255): the stepped player. It opens on the first step
// without a saved score, saves each step's score as it goes and completes
// the lesson through the same progress API. The results (FRA-256) come from
// the completion's response: the server's review schedule and topic progress.
function LearnLesson({token,card,concept,concepts,subtopicId,rows,progress,onExit,onSaved,onOpenLesson}:{key?:React.Key;token:string|null;card:LearnTopicCard;concept:ContentConcept;concepts:ContentConcept[];subtopicId:string;rows:LearnProgressRow[];progress:ProgressState;onExit:()=>void;onSaved:()=>void;onOpenLesson:(next:NextLesson)=>void}) {
 const lesson=concept.metadata.lesson?.subtopic_lessons?.[subtopicId];
 const published=isPublishedLesson(concept,subtopicId);
 const position=card.subtopics.findIndex(s=>s.subtopicId===subtopicId);
 const subtopic=card.subtopics[position];
 const row=rows.find(r=>r.topic_id===card.topicId && r.subtopic_id===subtopicId);
 const saved=row?.status==='completed';
 // Where the lesson opens is decided once, when progress is known, so a
 // refresh mid-lesson comes back to the same step. Signed in, that means
 // waiting for a successful progress read: initializing on a failed read
 // would seed empty scores, and a later retry could not restore the saved
 // ones (start is already set) — each Learn save would then replace the
 // stored step_scores, deleting e.g. a finished Quick check. Guests have
 // no progress to wait for, so they open straight away.
 const [start,setStart]=React.useState<{step:number;scores:LessonStepScores}|null>(null);
 React.useEffect(()=>{
  if(start || !lesson || (token && progress!=='ready'))return;
  setStart({step:resumeStepIndex(playerSteps(lesson),row?.step_scores,saved),scores:saved?{}:row?.step_scores ?? {}});
 },[start,lesson,progress,row,saved,token]);
 const [saveError,setSaveError]=React.useState('');
 const [saving,setSaving]=React.useState(false);
 const retrySave=React.useRef<(()=>void)|null>(null);
 // Completion supersedes any step save: once the learner finishes, the
 // step-save error and its retry are obsolete — retrying the captured
 // pre-completion scores would replace the saved step_scores (dropping
 // master_it / watch_out) while the status stays completed. A step save
 // still in flight when completion starts must not resurface its error
 // on the results screen either.
 const supersededRef=React.useRef(false);
 const opened=React.useRef(false);
 // The completion: its scores, then the server's answer (or why it failed).
 const [finished,setFinished]=React.useState<{scores:LessonStepScores;response:LearnProgressSaveResponse|null;at:Date;error:string}|null>(null);
 React.useEffect(()=>{
  if(!published || !token || opened.current)return;
  opened.current=true;
  if(saved)return;
  void startProgress();
 },[published,token,saved,card.topicId,subtopicId,concept.level_code]);
 async function startProgress() {
  if(!token)return;
  retrySave.current=()=>void startProgress();setSaveError('');setSaving(true);
  try {
   const progress=await getLearnProgress(concept.level_code || 'A1',token);
   if(progress.subtopics.some(r=>r.topic_id===card.topicId && r.subtopic_id===subtopicId && r.status==='completed'))return;
   await saveLearnProgress({topic_id:card.topicId,subtopic_id:subtopicId,status:'in_progress'},token);
  } catch(error) {if(!supersededRef.current)setSaveError(error instanceof Error ? error.message : 'Could not save progress.');}
  finally {setSaving(false);}
 }
 // Each step's score saves as it is done (send every step so far).
 function save(step_scores:LessonStepScores) {
  if(!published || !token || supersededRef.current)return;
  retrySave.current=()=>save(step_scores);setSaving(true);setSaveError('');
  void saveLearnProgress({topic_id:card.topicId,subtopic_id:subtopicId,status:'in_progress',step_scores},token)
   .then(()=>onSaved())
   .catch(error=>{if(!supersededRef.current)setSaveError(error instanceof Error ? error.message : 'Could not save progress.');})
   .finally(()=>setSaving(false));
 }
 // A completed lesson posts again: the server counts a due review or a practice attempt.
 function complete(scores:LessonStepScores) {
  supersededRef.current=true;setSaveError('');retrySave.current=null;
  setFinished({scores,response:null,at:new Date(),error:''});
  if(!published || !token)return;
  void saveLearnProgress({topic_id:card.topicId,subtopic_id:subtopicId,status:'completed',step_scores:scores},token)
   .then(response=>{setFinished({scores,response,at:new Date(),error:''});onSaved();})
   .catch(error=>setFinished({scores,response:null,at:new Date(),error:error instanceof Error ? error.message : 'Could not save this lesson.'}));
 }
 const level=concept.level_code || 'A1';
 const title=subtopic ? lessonTitle(subtopic.title) : card.title;
 const meta=lessonMeta(level,card.title,position+1,card.subtopicCount);
 const statuses=<>{saving && <ActionStatus label="Saving progress…"/>}<RequestStatus error={saveError} onRetry={()=>retrySave.current?.()}/></>;
 const next=React.useMemo(()=>finished ? nextLessonAfter(CEFR_LEVELS.map(entry=>({level:entry,cards:topicCards(concepts,rows,entry)})),rows,card.slug,subtopicId) : null,[finished,concepts,rows,card.slug,subtopicId]);
 if(!published || !lesson) return <Box as="section" direction="column" gap="lg" aria-label={title}>
  <Box display="flex"><Button variant="link" icon={ArrowLeft} onClick={onExit}>Back to {level} topics</Button></Box>
  <PageHeader eyebrow={meta} title={title} lede={`From the topic “${card.title}”`}/>
  <Text>In preparation. This lesson is being reviewed; explore any other topic freely.</Text>
 </Box>;
 if(!start) {
  // Blocked on a failed progress read: the page's "Learning progress"
  // status above offers Retry; a successful retry loads the saved scores,
  // then the effect above initializes from them.
  if(token && progress==='unavailable') return <Box as="section" direction="column" gap="lg" aria-label={title}>
   <Box display="flex"><Button variant="link" icon={ArrowLeft} onClick={onExit}>Back to {level} topics</Button></Box>
   <PageHeader eyebrow={meta} title={title} lede={`From the topic “${card.title}”`}/>
   <Text>Your saved progress didn’t load, so this lesson waits for it. Retry above to pick up where you left off.</Text>
  </Box>;
  return <PageSkeleton label="Opening your lesson…" layout="topics" count={2}/>;
 }
 const response=finished?.response ?? null;
 const schedule=response && finished
  ? <ReviewTimeline {...reviewSummary({...response.progress,reviewDays:response.review_days,reviewed:response.reviewed},finished.at,browserTimeZone())}/>
  : !token ? <ReviewTimeline title="We’ll bring this back" lede="Sign in to have reviews of this lesson scheduled on your Today plan." items={[]}/>
   : finished?.error ? <ReviewTimeline title="Reviews not scheduled yet" items={[]}><RequestStatus error={finished.error} onRetry={()=>complete(finished.scores)}/></ReviewTimeline>
    : <ReviewTimeline title="We’ll bring this back" items={[]}><ActionStatus label="Scheduling your reviews…"/></ReviewTimeline>;
 const topicList=resultLessons(card,response?.topic_progress.completed ?? null,subtopicId,next);
 const result=finished ? <LessonResult
  eyebrow={resultEyebrow(position+1,card.subtopicCount)}
  title={resultTitle(subtopic?.title ?? card.title)}
  line={resultLine(lesson.outcome)}
  scores={resultScores(playerSteps(lesson),finished.scores)}
  schedule={schedule}
  topic={{title:card.title,count:topicList.count,lessons:topicList.lessons}}
  next={next ? {label:nextLessonLabel(next),onClick:()=>onOpenLesson(next)} : null}
  back={{label:'Back to My path',onClick:onExit}}
  note={next ? minutesNote(next.minutes) : undefined}
 /> : null;
 const watchOut=lessonWatchOut(lesson,concept.metadata.lesson?.common_mistakes,position);
 const glossLookup=token ? (word:string)=>translateWord(word,token) : undefined;
 return <>{statuses}<CurriculumLesson lesson={lesson} meta={meta} title={title} initialStep={start.step} savedScores={start.scores} watchOut={watchOut} glossLookup={glossLookup} onExit={onExit} onStepDone={save} onComplete={complete} result={result}/></>;
}
