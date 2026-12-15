// FRA-253/255 presenter: the lesson player's steps, where a lesson resumes,
// each step's score and the Watch out note. Pure functions only — no JSX, no hooks.
import type { CurriculumLesson, CurriculumMistake, LessonStepScore, LessonStepScores } from '../types';

export type PlayerStepId = 'learn' | 'quick_check' | 'your_turn' | 'read' | 'master_it';
export type PlayerStep = {
  id: PlayerStepId;
  label: string;
  // Outline detail under the label ("3 questions").
  detail: string;
  // The step_scores keys the step saves (FRA-247). The key named like the
  // step holds its score; any other key (Master it's watch_out) means seen.
  scoreKeys: readonly string[];
  // The lesson's questions answered in this step.
  questionIds: readonly string[];
};
export type PlayerStepState = 'done' | 'current' | 'todo';

type LessonQuestions = Pick<CurriculumLesson, 'recognition' | 'guided_production' | 'mastery'> & Partial<Pick<CurriculumLesson, 'textbook'>>;

function questionsLabel(count: number): string {
  return `${count} question${count === 1 ? '' : 's'}`;
}

// Learn, Quick check, Your turn, Read, Master it. A step with no questions
// in this lesson is left out (Learn and Read always stay). A textbook
// lesson (FRA-293) teaches more in Learn and adds a listening script to Read.
export function playerSteps(lesson: LessonQuestions): PlayerStep[] {
  const ids = (questions: { id: string }[]) => questions.map(question => question.id);
  const steps: PlayerStep[] = [
    { id: 'learn', label: 'Learn', detail: lesson.textbook ? 'Rules, a worked example and pitfalls' : 'The idea and examples', scoreKeys: ['learn'], questionIds: [] },
    { id: 'quick_check', label: 'Quick check', detail: questionsLabel(lesson.recognition.length), scoreKeys: ['quick_check'], questionIds: ids(lesson.recognition) },
    { id: 'your_turn', label: 'Your turn', detail: `Write ${lesson.guided_production.length} answer${lesson.guided_production.length === 1 ? '' : 's'}`, scoreKeys: ['your_turn'], questionIds: ids(lesson.guided_production) },
    { id: 'read', label: 'Read', detail: lesson.textbook ? 'A short passage, then listen' : 'A short passage', scoreKeys: ['read'], questionIds: [] },
    { id: 'master_it', label: 'Master it', detail: `Watch out, then ${questionsLabel(lesson.mastery.length)}`, scoreKeys: ['watch_out', 'master_it'], questionIds: ids(lesson.mastery) },
  ];
  return steps.filter(step => step.id === 'learn' || step.id === 'read' || step.questionIds.length > 0);
}

// Where a lesson opens: the first step without a saved score, so a refresh
// mid-lesson comes back to the same step. A completed lesson (a review)
// starts again at Learn; a lesson with every step saved but not completed
// opens on its last step.
export function resumeStepIndex(steps: readonly PlayerStep[], scores: LessonStepScores | null | undefined, completed: boolean): number {
  if (completed || !steps.length) return 0;
  const index = steps.findIndex(step => step.scoreKeys.some(key => !scores?.[key]));
  return index >= 0 ? index : steps.length - 1;
}

export function stepStates(steps: readonly PlayerStep[], current: number): { id: PlayerStepId; label: string; detail: string; state: PlayerStepState }[] {
  return steps.map((step, index) => ({
    id: step.id,
    label: step.label,
    detail: index === current ? 'You are here' : step.detail,
    state: index < current ? 'done' : index === current ? 'current' : 'todo',
  }));
}

// "Step 2 of 5 · Quick check"
export function stepEyebrow(steps: readonly PlayerStep[], index: number): string {
  const step = steps[index];
  return step ? `Step ${index + 1} of ${steps.length} · ${step.label}` : '';
}

// A step's score from first tries: a retry can fix an answer, not the score.
export function firstTryScore(firstTries: Readonly<Record<string, boolean>>, questionIds: readonly string[]): LessonStepScore {
  const correct = questionIds.filter(id => firstTries[id] === true).length;
  return { correct, total: Math.max(1, questionIds.length) };
}

// The step_scores to save once a step is done: every key it covers. A step
// without questions (Learn, Read) and a key that only shows something
// (watch_out) record 1 of 1, meaning "seen".
export function stepScores(step: PlayerStep, firstTries: Readonly<Record<string, boolean>>): LessonStepScores {
  const seen = { correct: 1, total: 1 };
  const score = step.questionIds.length ? firstTryScore(firstTries, step.questionIds) : seen;
  return Object.fromEntries(step.scoreKeys.map(key => [key, key === step.id ? score : seen]));
}

// The step_scores to save when a step is finished again on a later visit:
// after a resume, Back reopens a step done before, whose questions this visit
// hasn't all answered. Its saved score stands then, rather than counting the
// unanswered questions as missed. A step answered in full scores as usual.
export function finishedStepScores(step: PlayerStep, firstTries: Readonly<Record<string, boolean>>, saved: Readonly<LessonStepScores>): LessonStepScores {
  const fresh = stepScores(step, firstTries);
  const answered = step.questionIds.every(id => id in firstTries);
  if (answered || !saved[step.id]) return fresh;
  return Object.fromEntries(step.scoreKeys.map(key => [key, saved[key] ?? fresh[key]]));
}

// "3 questions · about a minute", under the button that starts a step.
export function stepStartNote(step: PlayerStep | undefined): string {
  if (!step) return '';
  if (!step.questionIds.length) return 'About a minute';
  return `${questionsLabel(step.questionIds.length)} · about a minute`;
}

// The button that leaves a step: the next step's name when there is one.
export function continueLabel(next: PlayerStep | undefined): string {
  if (!next) return 'Finish';
  if (next.id === 'quick_check') return 'Start the quick check';
  return `Continue to ${next.label}`;
}

// "B1 · Introduction to Subjunctive · Lesson 2 of 5"
export function lessonMeta(level: string, topicTitle: string, position: number, count: number): string {
  return [level, topicTitle, position > 0 && count > 0 ? `Lesson ${position} of ${count}` : ''].filter(Boolean).join(' · ');
}

// Master it's "Watch out" (FRA-255): one of the topic's common mistakes
// (FRA-249), a different one for each lesson of the topic. Before those
// exist, the lesson's error feedback ("Check the spelling and word order.");
// its remediation ("…then try again") only fits after an answer.
export type WatchOutNote = { wrong: string | null; right: string | null; why: string };
export function lessonWatchOut(lesson: Pick<CurriculumLesson, 'feedback'>, mistakes: readonly CurriculumMistake[] | null | undefined, position: number): WatchOutNote {
  const usable = (mistakes ?? []).filter(mistake => mistake.wrong.trim() && mistake.right.trim() && mistake.why.trim());
  if (usable.length) {
    const mistake = usable[Math.max(0, position) % usable.length];
    return { wrong: mistake.wrong, right: mistake.right, why: mistake.why };
  }
  return { wrong: null, right: null, why: lesson.feedback.error.trim() };
}
