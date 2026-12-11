// FRA-247: the lesson review schedule, shared by the API and the app.
//
// A lesson pack's review_due_policy gives the gap before the first review
// (initial_days) and between later ones (subsequent_days). Every pack today
// uses 1, 3, 7, 14 and 30 days. Lesson reviews are their own queue: SM-2 item
// reviews (server/sm2.js, learner_item_state) are scheduled separately.
//
// review_step counts the reviews done. A lesson completed for the first time
// is due after reviewDays[0]; after review n it is due after reviewDays[n];
// once every gap is used, nothing more is scheduled.

export const DEFAULT_REVIEW_POLICY = Object.freeze({ initial_days: 1, subsequent_days: Object.freeze([3, 7, 14, 30]) });

const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;

// The gaps in days, in order. Falls back to the default for a missing or
// malformed policy (drafts, legacy packs).
export function reviewDays(policy) {
  const valid = policy && positive(policy.initial_days)
    && Array.isArray(policy.subsequent_days) && policy.subsequent_days.every(positive);
  const chosen = valid ? policy : DEFAULT_REVIEW_POLICY;
  return [chosen.initial_days, ...chosen.subsequent_days];
}

export function addDays(instant, days) {
  return new Date(instant.getTime() + days * 86_400_000);
}

// The learner's calendar date and clock time at an instant, in timeZone.
function zoned(instant, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(instant);
  const part = type => Number(parts.find(p => p.type === type).value);
  return { year: part('year'), month: part('month'), day: part('day'), hour: part('hour'), minute: part('minute'), second: part('second') };
}

// How far timeZone's clock is ahead of UTC at an instant, in ms.
function offsetAt(instant, timeZone) {
  const t = zoned(instant, timeZone);
  return Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second) - Math.floor(instant.getTime() / 1000) * 1000;
}

// The first instant of the learner's next calendar day: lesson reviews due
// before it are "due today". GET /api/me/learn/reviews?due=today uses the
// same cutoff in SQL, so a review listed today also counts when completed
// today. timeZone must be valid (server/streak.js normalizeTimeZone).
export function localDayEnd(now, timeZone) {
  const today = zoned(now, timeZone);
  const midnight = Date.UTC(today.year, today.month - 1, today.day + 1);
  // Twice, so a DST change between now and midnight is accounted for.
  const first = midnight - offsetAt(new Date(midnight), timeZone);
  return new Date(midnight - offsetAt(new Date(first), timeZone));
}

// The schedule after a completed attempt.
// `state` is the stored { review_step, next_review_at } (null for a new row).
// `dueBefore`: a review due before this instant counts (the end of the
// learner's day, from localDayEnd); by default, one due by `now`.
// - Never scheduled (a first completion, or one recorded before FRA-247):
//   start the schedule at the first gap.
// - Review due: count it and move to the next gap, or stop after the last.
// - Not due yet, or every review done: practice only, the schedule stays.
// Returns { review_step, next_review_at, reviewed }.
export function scheduleAfterCompletion(state, now, days, dueBefore = new Date(now.getTime() + 1)) {
  const step = state?.review_step ?? 0;
  const due = state?.next_review_at ? new Date(state.next_review_at) : null;
  if (!due && step === 0) return { review_step: 0, next_review_at: addDays(now, days[0]), reviewed: false };
  if (due && due.getTime() < dueBefore.getTime()) {
    const next = step + 1;
    return { review_step: next, next_review_at: next < days.length ? addDays(now, days[next]) : null, reviewed: true };
  }
  return { review_step: step, next_review_at: due, reviewed: false };
}
