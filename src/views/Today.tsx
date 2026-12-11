import React from 'react';
import { ArrowRight, Flame, Target } from 'lucide-react';
import { useApiResource } from '../hooks/useApi.js';
import type { TodayResponse } from '../types';
import {
  cardMeta, dateLabel, examName, examNote, focusLine, greetingTitle, lastPractisedNote, lessonProgress, lessonProgressLabel,
  minutesLabel, moreTimeLinks, paceLine, planMeta, sectionCode, stepDescription, stepKicker, stepMinutes, streakLabel,
  streakNote, targetLabel, todayPath, topicLink,
} from '../presenters/today.presenter';
import { ESTIMATE_META, estimateItems, estimateSourceLine, targetPosition } from '../presenters/estimate.presenter';
import { STORY_QUESTIONS } from '../presenters/stories.presenter';
import {
  AgendaRow, Box, Button, Callout, CardGrid, ContinueLessonCard, CountdownCard, Meter, PageHeader, PageSkeleton, Panel,
  PhraseCard, PlanStep, RequestStatus, SectionHeader, SkillEstimate, SpeakPrompt, StoryTeaser, Tag,
} from '../components/ui';
import { DailyWordsCard } from '../components/DailyWordsCard';

type Navigate = (href: string) => void;

type TodayProps = {
  token: string | null;
  // Placement not taken yet: offer it above the plan.
  placementPending: boolean;
  onNavigate: Navigate;
};

// FRA-254: the home screen, a plan for today from one GET /api/me/today.
// `mode` picks the variant: exam (countdown, three-step plan, focus,
// coming up) or everyday (continue your path, words, story, speaking).
export function Today({ token, placementPending, onNavigate }: TodayProps) {
  const resource = useApiResource<TodayResponse>(todayPath(), token);
  const today = resource.data;
  const status = <RequestStatus label="Today" {...resource} onRetry={resource.retry} />;
  if (!today) {
    return (
      <Box as="section" direction="column" gap="lg" aria-label="Today">
        {status}
        {resource.loading ? <PageSkeleton label="Loading today…" layout="cards" count={3} /> : null}
      </Box>
    );
  }
  const exam = today.mode === 'exam' ? today.exam : null;
  const aside = exam
    ? <CountdownCard days={exam.days_left} exam={examName(exam.kind)} target={targetLabel(exam)} note={examNote(exam)} />
    : (
      <Box display="flex" wrap gap="sm">
        {today.streak ? <Tag tone="outline" size="lg" icon={Flame}>{streakLabel(today.streak)}</Tag> : null}
        {today.minutes ? <Tag tone="outline" size="lg">{minutesLabel(today.minutes)}</Tag> : null}
      </Box>
    );
  return (
    <Box as="section" direction="column" gap="lg" aria-label="Today">
      {status}
      <PageHeader variant="v2" eyebrow={dateLabel(today.greeting.local_date)} title={greetingTitle(today.greeting)} lede={paceLine(today)} aside={aside} />
      {placementPending ? (
        <Callout tone="info" title="Find your level in about 2 minutes" action={{ label: 'Take the placement quiz', href: '/app/placement', onNavigate }}>
          Lessons, words and stories then start at the right level.
        </Callout>
      ) : null}
      {exam ? <ExamToday today={today} onNavigate={onNavigate} /> : <EverydayToday today={today} onNavigate={onNavigate} />}
    </Box>
  );
}

function ExamToday({ today, onNavigate }: { today: TodayResponse; onNavigate: Navigate }) {
  const { plan, weakest_skill: weakest, streak } = today;
  const comingUp = today.exam?.coming_up ?? null;
  const estimates = today.exam?.estimates ?? null;
  const target = today.exam ? targetPosition(today.exam) : null;
  const planId = React.useId();
  const focusId = React.useId();
  const comingId = React.useId();
  return (
    <>
      {plan.length ? (
        <Panel tone="plain" size="hero" aria-labelledby={planId}>
          <Box display="flex" justify="space-between" align="flex-end" wrap gap="md">
            <SectionHeader id={planId} title="Today's plan" meta={planMeta(plan)} />
            <Button variant="solid" href={plan[0].link} onNavigate={onNavigate} icon={ArrowRight} iconPosition="after">Start step 1</Button>
          </Box>
          <CardGrid list min="sm">
            {plan.map((step, index) => (
              <PlanStep
                key={step.kind}
                number={index + 1}
                kicker={stepKicker(step, weakest)}
                minutes={step.minutes}
                title={step.title}
                description={stepDescription(step, today)}
                href={step.link}
                onNavigate={onNavigate}
                current={index === 0}
              />
            ))}
          </CardGrid>
        </Panel>
      ) : null}
      <CardGrid min="lg">
        <Panel tone="plain" aria-labelledby={focusId}>
          {estimates ? (
            <>
              <SectionHeader id={focusId} title="Where you stand" meta={ESTIMATE_META} />
              <SkillEstimate
                items={estimateItems(estimates)}
                target={target}
                targetLabel={target === null ? undefined : `NCLC ${target}`}
                source={estimateSourceLine(estimates)}
              />
              {weakest ? <Callout tone="warm" icon={Target}>{focusLine(weakest)}</Callout> : null}
            </>
          ) : (
            <>
              <SectionHeader id={focusId} title="Where to focus" meta="From your practice accuracy, not an exam score" />
              {weakest ? <Meter label={`${weakest.label}, right on the first try`} value={weakest.accuracy * 100} tone="ember" /> : null}
              <Callout tone={weakest ? 'warm' : 'neutral'} icon={Target}>{focusLine(weakest)}</Callout>
            </>
          )}
        </Panel>
        <Panel tone="plain" aria-labelledby={comingId}>
          <SectionHeader id={comingId} title="Coming up this week" />
          {comingUp ? (
            <AgendaRow
              tone="coral"
              kicker="Mock"
              value={sectionCode(comingUp.skill)}
              title={`${comingUp.label} section practice`}
              note={lastPractisedNote(comingUp.last_practiced_at, today.greeting.local_date)}
              action={{ label: 'Open', href: comingUp.link, onNavigate }}
            />
          ) : null}
          {streak ? <AgendaRow kicker="Daily" value={streak.current} title="Day streak" note={streakNote(streak)} /> : null}
          <Button variant="link" href="/app/exam" onNavigate={onNavigate} icon={ArrowRight} iconPosition="after">Open the full exam prep hub</Button>
        </Panel>
      </CardGrid>
    </>
  );
}

function EverydayToday({ today, onNavigate }: { today: TodayResponse; onNavigate: Navigate }) {
  const { continue: lesson, words, story, speak } = today;
  const moreId = React.useId();
  return (
    <>
      {lesson ? (
        <ContinueLessonCard
          eyebrow={`${lesson.state === 'in_progress' ? 'Continue your path' : 'Your next lesson'} · ${lesson.level} · ${lesson.topic_title}`}
          title={lesson.title}
          progress={lessonProgress(lesson)}
          progressLabel={lessonProgressLabel(lesson)}
          action={{ label: lesson.state === 'in_progress' ? 'Continue lesson' : 'Start lesson', href: lesson.link, onNavigate }}
          secondaryAction={{ label: 'See the whole topic', href: topicLink(lesson), onNavigate }}
          aside={lesson.phrase ? <PhraseCard tilted label="Phrase from this lesson" french={lesson.phrase.french} english={lesson.phrase.english} /> : undefined}
        />
      ) : null}
      <CardGrid min="md">
        <DailyWordsCard words={words} meta={words ? cardMeta(words.level, stepMinutes(today, 'words')) : ''} onNavigate={onNavigate} />
        {story ? (
          <StoryTeaser
            meta={cardMeta(story.level, stepMinutes(today, 'story'))}
            storyId={story.id}
            level={story.level}
            title={story.title}
            titleEn={story.title_en}
            text={story.answered > 0
              ? `${story.answered} of ${STORY_QUESTIONS} questions answered. Pick up where you left off.`
              : `A short ${story.level} story to read, then ${STORY_QUESTIONS} questions about it.`}
            action={{ label: story.answered > 0 ? 'Keep reading →' : 'Start reading →', href: story.link, onNavigate }}
          />
        ) : null}
        {speak ? (
          <SpeakPrompt
            meta={`${stepMinutes(today, 'speak') ?? 3} min`}
            prompt={speak.prompt}
            focus={speak.target ? `Practises ${speak.target.title}` : undefined}
            hint="Answer out loud. You get a transcript and feedback on what to fix."
            action={{ label: 'Record', href: speak.link, onNavigate }}
          />
        ) : null}
      </CardGrid>
      <Box as="section" direction="column" gap="sm" aria-labelledby={moreId}>
        <SectionHeader id={moreId} size="sm" title="Got more time?" />
        <Box display="flex" wrap gap="sm">
          {moreTimeLinks(today.reviews).map(link => <Button key={link.href} variant="secondary" href={link.href} onNavigate={onNavigate}>{link.label}</Button>)}
        </Box>
      </Box>
    </>
  );
}
