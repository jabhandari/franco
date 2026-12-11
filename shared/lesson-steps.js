// The lesson player's steps (FRA-253, FRA-255), about a minute each. Shared
// by the Today API (server/today.js) and My path's "Up next" card, so both
// quote the same time for a lesson.

export const LESSON_STEPS = Object.freeze(['learn', 'quick_check', 'your_turn', 'read', 'watch_out', 'master_it']);

// Steps that only record that the learner saw something (Learn, Read, and
// Master it's Watch out note): the lesson player saves 1 of 1 for them,
// meaning "seen", not an answer. Accuracy totals must skip them, or a
// lesson with 5 of 7 questions right reads as 8 of 10.
export const NON_ASSESSMENT_STEPS = Object.freeze(['learn', 'read', 'watch_out']);

// A progress row's step_scores, minus the completion markers above:
// [[step, { correct, total }], …] for the steps that asked a question.
export function assessmentStepScores(stepScores) {
  return Object.entries(stepScores ?? {}).filter(([step]) => !NON_ASSESSMENT_STEPS.includes(step));
}

// Minutes left in a lesson: one per step without a saved score, at least 1.
// stepScores is a progress row's step_scores ({ <step>: { correct, total } })
// or null for a lesson not started.
export function lessonRemainingMinutes(stepScores) {
  return Math.max(1, LESSON_STEPS.filter(step => !stepScores?.[step]).length);
}
