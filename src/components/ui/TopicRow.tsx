import React from 'react';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';
import { AppLink, type NavigateHandler } from './AppLink';
import { Tag } from './Tag';

export type TopicRowMark = 'done' | 'current' | 'todo';
export type TopicRowLessonTone = 'done' | 'next' | 'progress' | 'none';
export type TopicRowLesson = { id: string; title: string; stateLabel: string; tone: TopicRowLessonTone; href: string };

export type TopicRowProps = {
  // The topic slug: the row's anchor (topic-<slug>) and toggle (toggle-<slug>) ids.
  slug: string;
  number: number;
  title: string;
  mark: TopicRowMark;
  // Exam badges ("TCF writing"); none until FRA-248 data exists.
  tags?: string[];
  meta: string;
  expanded: boolean;
  onToggle: () => void;
  lessons: TopicRowLesson[];
  onNavigate?: NavigateHandler;
  key?: React.Key;
};

// The ordered list of TopicRows, joined by the path line (FRA-252).
export function TopicList({ children, ...aria }: { children: React.ReactNode; [ariaProp: `aria-${string}`]: string | undefined }) {
  return <ol className="v2-topic-list" {...aria}>{children}</ol>;
}

// One topic on My path (FRA-252): a mark on the path line, the title (it
// expands the row), exam badges and meta; expanded, its subtopic lessons.
export function TopicRow({ slug, number, title, mark, tags = [], meta, expanded, onToggle, lessons, onNavigate }: TopicRowProps) {
  const region = `lessons-${slug}`;
  return (
    <li className={`v2-topic-row v2-topic-row--${mark}`} id={`topic-${slug}`}>
      <span className="v2-topic-row__mark" aria-hidden="true">{mark === 'done' ? <Check size={15} /> : number}</span>
      <div className="v2-topic-row__body">
        <div className="v2-topic-row__head">
          <button id={`toggle-${slug}`} type="button" className="v2-topic-row__toggle" aria-expanded={expanded} aria-controls={region} onClick={onToggle}>
            {expanded ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}
            <span>{title}</span>
          </button>
          <span className="v2-topic-row__meta">
            {tags.map(tag => <Tag key={tag} tone="ember" size="sm">{tag}</Tag>)}
            <span>{meta}</span>
          </span>
        </div>
        {expanded ? (
          <ul id={region} className="v2-topic-row__lessons" aria-label={`${title} lessons`}>
            {lessons.map(lesson => (
              <li key={lesson.id}>
                <AppLink className={`v2-topic-row__lesson v2-topic-row__lesson--${lesson.tone}`} href={lesson.href} onNavigate={onNavigate}>
                  <span className="v2-topic-row__lesson-title">{lesson.title}</span>
                  {lesson.stateLabel ? <span className="v2-topic-row__lesson-state">{lesson.stateLabel}</span> : null}
                </AppLink>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  );
}
