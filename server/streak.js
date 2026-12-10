// FRA-44: daily-streak date math. Pure helpers — streaks derive entirely
// from learner_activity_days rows, so nothing here touches the database.
// A "day" is the learner's local calendar day; all math is on YYYY-MM-DD
// date strings, never on 24-hour windows.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Accepts a pg DATE value (a Date at UTC midnight), a timestamp, or a
// string, and returns its YYYY-MM-DD date string.
export function toDateString(value) {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value);
  if (DATE_RE.test(text)) return text;
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

// IANA timezone validation: unknown names fall back to UTC rather than
// throwing inside a request handler.
export function normalizeTimeZone(value) {
  if (typeof value !== 'string' || !value) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value });
    return value;
  } catch {
    return 'UTC';
  }
}

// The learner-local calendar date for an instant, as YYYY-MM-DD.
export function localDateString(instant, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: normalizeTimeZone(timeZone),
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(instant instanceof Date ? instant : new Date(instant));
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${byType.year}-${byType.month}-${byType.day}`;
}

// Shift a YYYY-MM-DD date string by whole days (UTC math, DST-free).
export function shiftDate(dateStr, days) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day) + days * 86400000);
  return shifted.toISOString().slice(0, 10);
}

// Days since 1970-01-01 for a YYYY-MM-DD date string (UTC math).
export function dayNumber(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / 86400000;
}

// FRA-292 streak freezes, derived from the activity days alone (no stored
// state): every FREEZE_EARN_DAYS consecutive active days bank one freeze,
// up to FREEZE_BANK_MAX. A banked freeze is spent automatically on a single
// missed day that is followed by an active day; the frozen day keeps the
// streak alive but does not add to it. Two or more missed days in a row
// break the streak. Banked freezes survive a broken streak (they were earned).
export const FREEZE_EARN_DAYS = 7;
export const FREEZE_BANK_MAX = 2;
// Streak lengths that get the bigger celebration.
export const STREAK_MILESTONES = [3, 7, 14, 30, 100, 365];

// Current/longest streaks from a list of active date strings. Current:
// consecutive active days ending today, or ending yesterday while today
// is still in play (bridged by freezes, see above). Longest: the longest
// run anywhere in the list. While today is not yet active and yesterday
// was missed, a banked freeze keeps the current streak alive
// (`freezePending`): activity today spends it, a second missed day does not.
export function computeStreaks(activeDates, today) {
  const days = new Set((activeDates || []).map(toDateString).filter(Boolean));
  const studiedToday = days.has(today);
  const sorted = [...days].filter((date) => date <= today).sort();
  let run = 0;
  let longestStreak = 0;
  let earned = 0;
  let freezes = 0;
  const frozenDates = [];
  if (sorted.length) {
    for (let date = sorted[0]; date <= today; date = shiftDate(date, 1)) {
      if (days.has(date)) {
        run += 1;
        earned += 1;
        if (earned === FREEZE_EARN_DAYS) { freezes = Math.min(FREEZE_BANK_MAX, freezes + 1); earned = 0; }
        if (run > longestStreak) longestStreak = run;
        continue;
      }
      if (date === today) break; // today still in play
      const next = shiftDate(date, 1);
      const bridged = run > 0 && freezes > 0 && (days.has(next) || next === today);
      if (bridged && days.has(next)) { freezes -= 1; frozenDates.push(date); continue; }
      if (bridged) continue; // yesterday missed, today not yet played: pending
      run = 0;
      earned = 0;
    }
  }
  const yesterday = shiftDate(today, -1);
  const freezePending = !studiedToday && run > 0 && !days.has(yesterday) && sorted.length > 0;
  return {
    currentStreak: run,
    longestStreak,
    studiedToday,
    freezes: freezePending ? freezes - 1 : freezes,
    frozenDates,
    freezePending,
  };
}

// Read model for GET /api/me/streak from learner_activity_days rows:
// streak counters plus all-time activity totals. The endpoint slices
// `days` to the heatmap window before responding.
export function summarizeActivity(rows, today) {
  const days = (rows || [])
    .map((row) => ({ date: toDateString(row.activity_date), attempts: Number(row.attempts_count) || 0 }))
    .filter((row) => row.date);
  const { currentStreak, longestStreak, studiedToday, freezes, frozenDates, freezePending } = computeStreaks(days.map((day) => day.date), today);
  return {
    currentStreak,
    longestStreak,
    studiedToday,
    freezes,
    frozenDates,
    freezePending,
    activeDays: days.length,
    totalAttempts: days.reduce((sum, day) => sum + day.attempts, 0),
    days,
  };
}
