import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { Button } from './Button';
import { StatTile } from './StatTile';

export type LessonResultScore = { label: string; value: string; note?: string };
// skipped: marked done by a level checkpoint (FRA-257).
export type LessonResultLessonState = 'done' | 'current' | 'skipped' | 'next' | 'todo';
export type LessonResultLesson = { id: string; title: string; state: LessonResultLessonState; stateLabel?: string };
export type LessonResultAction = { label: string; onClick: () => void };

export type LessonResultProps = {
  // "Lesson 2 of 5 complete"
  eyebrow: string;
  // "Wishes: done."
  title: string;
  // "You can now recognise and use wishes in French."
  line?: string;
  // One tile per step with questions.
  scores: readonly LessonResultScore[];
  // The review schedule: a ReviewTimeline, or its saving status. Without
  // one (the level checkpoint), the list takes the full width, in columns.
  schedule?: React.ReactNode;
  // The topic's lessons, this one marked current ("Just now").
  topic: { title: string; count: string; lessons: readonly LessonResultLesson[] };
  // The next lesson; none after the last lesson of the path.
  next?: LessonResultAction | null;
  back: LessonResultAction;
  // Under the actions ("About 7 minutes").
  note?: string;
  key?: React.Key;
};

// The end of a lesson (FRA-256, board 5f): a navy hero, a score per step,
// the review schedule, the topic's progress, then Next lesson and Back to
// My path. The heading takes focus when it opens.
export function LessonResult({ eyebrow, title, line, scores, schedule, topic, next, back, note }: LessonResultProps) {
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const topicId = React.useId();
  React.useEffect(() => { headingRef.current?.focus(); }, []);
  return (
    <div className="v2-lesson-result">
      <section className="v2-lesson-result__hero">
        <svg className="v2-lesson-result__confetti" aria-hidden="true" viewBox="0 0 1040 260" preserveAspectRatio="xMaxYMid slice">
          <rect className="v2-lesson-result__shape--lime" x="820" y="40" width="18" height="18" rx="4" transform="rotate(20 829 49)" />
          <rect className="v2-lesson-result__shape--coral" x="930" y="120" width="14" height="14" rx="3" transform="rotate(-25 937 127)" />
          <circle className="v2-lesson-result__shape--soft" cx="760" cy="200" r="8" />
          <rect className="v2-lesson-result__shape--primary" x="980" y="30" width="12" height="28" rx="6" transform="rotate(35 986 44)" />
          <circle className="v2-lesson-result__shape--lime" cx="890" cy="220" r="6" />
          <rect className="v2-lesson-result__shape--coral" x="700" y="60" width="10" height="24" rx="5" transform="rotate(-40 705 72)" />
          <circle className="v2-lesson-result__shape--lime v2-lesson-result__shape--faint" cx="1000" cy="200" r="10" />
        </svg>
        <span className="v2-lesson-result__badge" aria-hidden="true"><Check size={52} strokeWidth={2.6} /></span>
        <div className="v2-lesson-result__intro">
          <span className="v2-lesson-result__eyebrow">{eyebrow}</span>
          <h1 ref={headingRef} tabIndex={-1} className="v2-lesson-result__title">{title}</h1>
          {line ? <p className="v2-lesson-result__line">{line}</p> : null}
        </div>
      </section>
      {scores.length ? (
        <section className="v2-lesson-result__scores" aria-label="Your scores">
          {scores.map(score => <StatTile key={score.label} label={score.label} value={score.value} note={score.note} />)}
        </section>
      ) : null}
      <div className="v2-lesson-result__panels">
        {schedule ? <div className="v2-lesson-result__schedule">{schedule}</div> : null}
        <section className={schedule ? 'v2-lesson-result__topic' : 'v2-lesson-result__topic v2-lesson-result__topic--wide'} aria-labelledby={topicId}>
          <div className="v2-lesson-result__topic-head">
            <h2 id={topicId} className="v2-lesson-result__topic-title">{topic.title}</h2>
            <span className="v2-lesson-result__topic-count">{topic.count}</span>
          </div>
          <ol className="v2-lesson-result__lessons">
            {topic.lessons.map((lesson, index) => (
              <li key={lesson.id} className={`v2-lesson-result__lesson v2-lesson-result__lesson--${lesson.state}`} aria-current={lesson.state === 'current' ? 'step' : undefined}>
                <span className="v2-lesson-result__mark" aria-hidden="true">{lesson.state === 'done' || lesson.state === 'current' || lesson.state === 'skipped' ? <Check size={14} strokeWidth={3} /> : index + 1}</span>
                <span className="v2-lesson-result__lesson-title">{lesson.title}</span>
                {lesson.stateLabel ? <span className="v2-lesson-result__lesson-state">{lesson.stateLabel}</span> : null}
              </li>
            ))}
          </ol>
        </section>
      </div>
      <div className="v2-lesson-result__actions">
        {next ? <Button variant="solid" icon={ArrowRight} iconPosition="after" onClick={next.onClick}>{next.label}</Button> : null}
        <Button variant={next ? 'secondary' : 'solid'} onClick={back.onClick}>{back.label}</Button>
        {note && next ? <span className="v2-lesson-result__note">{note}</span> : null}
      </div>
    </div>
  );
}
