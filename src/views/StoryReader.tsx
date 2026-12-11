import React from 'react';
import {ArrowLeft,ArrowRight,BookOpen,Compass,RotateCcw,SkipForward} from 'lucide-react';
import {apiGet,apiPost,getErrorMessage} from '../api/client';
import type {ReadingStory,StoryActionResult,StoryState} from '../types';
import {
  Box,Button,ErrorMessage,ExerciseShell,Feedback,GlossList,OptionList,PageHeader,PageSkeleton,Panel,QuestionPrompt,
  SectionHeader,SplitLayout,StoryCoverImage,StoryPassage,Text,
} from '../components/ui';

type Graded = {questionId:string;optionId:string;correct:boolean};

// A titled step under the story: skip or retry confirmations, the
// questions' start and the finished states.
function ReaderStep({title,children,actions}:{title:string;children:React.ReactNode;actions:React.ReactNode}) {
  const id=React.useId();
  return <Panel tone="tinted" aria-labelledby={id}>
    <SectionHeader id={id} title={title}/>
    <Text variant="muted">{children}</Text>
    <Box display="flex" gap="sm" wrap>{actions}</Box>
  </Panel>;
}

// The story reader (FRA-147, on library v2 in FRA-282): read with read-aloud
// and the glossary beside the text, then answer six questions, skip them or
// start over. The Library (FRA-264) opens it for ?story=.
export function StoryReader({id,token,onBack,onProgress}:{key?:React.Key;id:string;token:string;onBack:()=>void;onProgress:()=>Promise<void>}) {
  const [story,setStory]=React.useState<ReadingStory|null>(null),[state,setState]=React.useState<StoryState>('current');
  const [answered,setAnswered]=React.useState<string[]>([]),[questionsOpen,setQuestionsOpen]=React.useState(false);
  const [selection,setSelection]=React.useState(''),[feedback,setFeedback]=React.useState<StoryActionResult|null>(null),[error,setError]=React.useState(''),[busy,setBusy]=React.useState(false);
  const [graded,setGraded]=React.useState<Graded|null>(null);
  const [skipConfirm,setSkipConfirm]=React.useState(false),[skipDone,setSkipDone]=React.useState(false);
  const [resetConfirm,setResetConfirm]=React.useState(false);
  const glossaryId=React.useId();
  function openResetConfirm() {setSkipConfirm(false);setSkipDone(false);setResetConfirm(true);}
  React.useEffect(()=>{
    let active=true;
    apiGet<{story:ReadingStory;state:StoryState}>(`/api/me/stories/${id}`,token).then(data=>{if(active){setStory(data.story);setAnswered(data.story.answered_question_ids);setState(data.state);}}).catch(error=>{if(active) setError(getErrorMessage(error));});
    return()=>{active=false;};
  },[id,token]);
  const question=story?.questions.find(q=>!answered.includes(q.id));
  // While graded feedback is up, keep showing the graded question — not
  // the next unanswered one — so Correct! + Next (or Finish) stays visible
  // until clearGraded runs. Without this, a correct answer advanced
  // `question` immediately and the feedback panel never rendered.
  const gradedQuestion=graded ? story?.questions.find(q=>q.id===graded.questionId) : undefined;
  const visibleQuestion=gradedQuestion ?? question;
  const total=story?.questions.length ?? 6;
  // FRA-202: tapping an option grades it instantly — there is no Check
  // answer step — and the question stays on screen with its feedback:
  // Correct! + Next question on a right answer, Not quite. + Retry on a
  // wrong one. Options stay disabled while the feedback is up.
  async function answerOption(optionId:string) {
    if(!story || busy || !visibleQuestion) return;
    if(graded && graded.questionId===visibleQuestion.id && graded.optionId===optionId && !graded.correct) return;
    setBusy(true);setError('');
    try {
      const result=await apiPost<StoryActionResult>(`/api/me/stories/${id}/answer`,{version:story.version,question_id:visibleQuestion.id,option_id:optionId},token);
      setFeedback(result);setAnswered(result.answered_question_ids);setState(result.state);
      setGraded({questionId:visibleQuestion.id,optionId,correct:result.correct ?? false});
      setSelection(optionId);
      await onProgress();
    } catch(error) {setError(getErrorMessage(error));} finally {setBusy(false);}
  }
  function clearGraded() {
    setGraded(null);setSelection('');setFeedback(null);
  }
  async function skip() {
    if(!story || busy) return;
    setBusy(true);setError('');
    try {
      const result=await apiPost<StoryActionResult>(`/api/me/stories/${id}/skip`,{version:story.version},token);
      setState(result.state);setAnswered(result.answered_question_ids);setSkipConfirm(false);setSkipDone(true);
      await onProgress();
    } catch(error) {setError(getErrorMessage(error));} finally {setBusy(false);}
  }
  async function reset() {
    if(!story || busy) return;
    setBusy(true);setError('');
    try {
      const result=await apiPost<StoryActionResult>(`/api/me/stories/${id}/reset`,{version:story.version},token);
      setAnswered(result.answered_question_ids);setState(result.state);setSelection('');setFeedback(null);setSkipDone(false);setResetConfirm(false);setQuestionsOpen(true);
      await onProgress();
    } catch(error) {setError(getErrorMessage(error));} finally {setBusy(false);}
  }
  const gradedHere=Boolean(graded && visibleQuestion && graded.questionId===visibleQuestion.id);
  const questionNumber=visibleQuestion && story ? story.questions.findIndex(q=>q.id===visibleQuestion.id)+1 : 0;

  const questions=story && (skipDone
    ? <ReaderStep title="Questions skipped" actions={<Button variant="solid" icon={Compass} onClick={onBack}>Choose another story</Button>}>
        No problem — this story stays in your library. Open it again whenever you want the questions.
      </ReaderStep>
    : skipConfirm
    ? <ReaderStep title="Skip the questions for this story?" actions={<>
        <Button variant="solid" icon={SkipForward} disabled={busy} onClick={skip}>{busy?'Skipping…':'Skip questions'}</Button>
        <Button variant="ghost" disabled={busy} onClick={()=>setSkipConfirm(false)}>Keep answering</Button>
      </>}>
        The story stays in your library and you can answer the questions any time. Any answers you have already given are kept.
      </ReaderStep>
    : resetConfirm
    ? <ReaderStep title="Retry the questions for this story?" actions={<>
        <Button variant="solid" icon={RotateCcw} disabled={busy} onClick={reset}>{busy?'Resetting…':'Reset questions'}</Button>
        <Button variant="ghost" disabled={busy} onClick={()=>setResetConfirm(false)}>Keep my answers</Button>
      </>}>
        Your answers and the completed status will be cleared, and you can answer all six questions again from the start.
      </ReaderStep>
    : !questionsOpen
    ? <ReaderStep title="Ready for the questions?" actions={<>
        <Button variant="solid" icon={BookOpen} onClick={()=>setQuestionsOpen(true)}>Continue to 6 questions</Button>
        {state!=='completed' && <Button variant="ghost" icon={SkipForward} onClick={()=>setSkipConfirm(true)}>Skip questions</Button>}
      </>}>
        Settle in, read at your pace, then see what you remember. You can reread the story at any time.
      </ReaderStep>
    : <Box direction="column" gap="md">
        <SectionHeader title="Questions" meta={`${answered.length} of ${total} answered · take as many tries as you need`}/>
        {visibleQuestion
          ? <ExerciseShell variant="v2" eyebrow={`Question ${questionNumber} of ${total}`}>
              <QuestionPrompt text={visibleQuestion.prompt} lang="fr"/>
              <OptionList
                options={visibleQuestion.options.map(option=>({key:option.id,label:option.text}))}
                selectedKey={selection || undefined}
                answered={gradedHere}
                correct={graded?.correct ?? false}
                disabled={busy || gradedHere}
                onSelect={answerOption}
              />
              {gradedHere && (graded?.correct
                ? <Feedback tone="correct" title="Correct!" message={feedback?.explanation}
                    action={<Button variant="solid" icon={ArrowRight} iconPosition="after" onClick={clearGraded}>{answered.length>=total ? 'Finish' : 'Next question'}</Button>}/>
                : <Feedback tone="incorrect" title="Not quite." message={feedback?.correct_answer ? `Correct answer: ${feedback.correct_answer}` : undefined} 
                    action={<Button variant="secondary" icon={RotateCcw} onClick={clearGraded}>Retry</Button>}/>)}
            </ExerciseShell>
          : <ReaderStep title="All six questions answered. Well done!" actions={<Button variant="solid" icon={RotateCcw} onClick={openResetConfirm}>Retry questions</Button>}>
              Every answer is saved to your account.
            </ReaderStep>}
        {state!=='completed' && <Box display="flex" gap="sm" wrap>
          <Button variant="ghost" icon={SkipForward} onClick={()=>setSkipConfirm(true)}>Skip questions</Button>
          {answered.length>0 && <Button variant="ghost" icon={RotateCcw} onClick={openResetConfirm}>Retry questions</Button>}
        </Box>}
      </Box>);

  return <Box direction="column" gap="lg">
    <Box display="flex"><Button variant="ghost" size="sm" icon={ArrowLeft} onClick={onBack}>Back to the library</Button></Box>
    {error && <ErrorMessage message={error}/>}
    {!story && !error && <PageSkeleton label="Loading story…" layout="list" count={2}/>}
    {story && <>
      <PageHeader variant="v2" eyebrow={`Reading room · ${story.level} · ${story.text.trim().split(/\s+/).length} words`} title={story.title} titleLang="fr" lede={story.title_en}
        aside={<StoryCoverImage storyId={story.id} level={story.level} title={story.title}/>}/>
      <SplitLayout
        asideLabel="Words to help you along"
        main={<Box direction="column" gap="lg">
          <Panel tone="plain" aria-label="Story"><StoryPassage text={story.text}/></Panel>
          {questions}
          {state==='completed' && !resetConfirm && <ReaderStep title="Story completed" actions={<>
            <Button variant="solid" icon={Compass} onClick={onBack}>Choose another story</Button>
            <Button variant="ghost" icon={RotateCcw} onClick={openResetConfirm}>Retry questions</Button>
          </>}>
            Your progress is saved to your account. Choose any story to read next.
          </ReaderStep>}
        </Box>}
        aside={story.glossary.length ? <Panel tone="plain" aria-labelledby={glossaryId}>
          <SectionHeader id={glossaryId} size="sm" title="Words to help you along"/>
          <GlossList items={story.glossary.map(word=>({id:word.french,term:word.french,gloss:word.english}))} listen aria-label="Glossary"/>
        </Panel> : null}
      />
    </>}
  </Box>;
}
