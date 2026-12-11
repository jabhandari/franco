// FRA-246: why someone is learning, which exam or reason, exam timing and
// target, and the daily plan. Validation for POST /api/me/profile and the
// profile payload for GET /api/me. The CHECKs in
// supabase/migrations/20261207000000_learner_goals.sql mirror these rules;
// this module turns them into readable 400s before anything is written.
import { displayName, isNonEmptyName } from './user-names.js';
import { DIALECT_VARIANTS } from './dialects.js';

export const LEARNING_GOALS = ['exam', 'everyday'];
export const GOAL_DETAILS = { exam: ['tcf_canada', 'tef_canada', 'delf_dalf'], everyday: ['travel', 'move', 'fun'] };
export const EXAM_WINDOWS = ['lt_1m', '1_3m', '3_6m', 'none'];
// One set for onboarding chips and the Profile control (30 reads "30+").
export const DAILY_MINUTES = [5, 10, 20, 30];
// TCF and TEF Canada targets are NCLC levels; DELF/DALF targets are CEFR
// levels as an index (1 = A1 ... 6 = C2).
export const TARGET_SCORE_RANGES = { tcf_canada: [1, 12], tef_canada: [1, 12], delf_dalf: [1, 6] };

const ALL_DETAILS = [...GOAL_DETAILS.exam, ...GOAL_DETAILS.everyday];
const EXAM_FIELDS = ['exam_window', 'exam_date', 'target_score'];
export const GOAL_COLUMNS = ['learning_goal', 'goal_detail', ...EXAM_FIELDS, 'daily_minutes'];
const list = values => values.join(', ');

// A DATE column arrives from pg as a local-midnight Date; send 'YYYY-MM-DD'.
export function isoDate(value) {
  if (!(value instanceof Date)) return value ?? null;
  const pad = n => String(n).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

export function profilePayload(row) {
  return row ? { ...row, exam_date: isoDate(row.exam_date) } : null;
}

function calendarDate(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

function dayBefore(today) {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

// The goal fields a request sets, checked against the stored row.
// Returns { error } or { changes, completeOnboarding }. `changes` maps column
// to value (null clears). Partial updates merge with `current`; changing the
// goal (or the exam) resets what depended on it unless the request sets it.
// `today` is the server's UTC date; one day of slack covers time zones.
export function goalChanges(body, current, today) {
  const changes = {};
  const given = key => body[key] !== undefined;
  const nullOr = (key, ok, message) => {
    if (!given(key)) return null;
    if (body[key] !== null && !ok(body[key])) return message;
    changes[key] = body[key];
    return null;
  };
  const error =
    nullOr('learning_goal', value => LEARNING_GOALS.includes(value), `learning_goal must be one of: ${list(LEARNING_GOALS)} (or null).`)
    || nullOr('goal_detail', value => ALL_DETAILS.includes(value), `goal_detail must be one of: ${list(ALL_DETAILS)} (or null).`)
    || nullOr('exam_window', value => EXAM_WINDOWS.includes(value), `exam_window must be one of: ${list(EXAM_WINDOWS)} (or null).`)
    || nullOr('exam_date', calendarDate, 'exam_date must be a calendar date as YYYY-MM-DD (or null).')
    || nullOr('target_score', Number.isInteger, 'target_score must be a whole number (or null).')
    || nullOr('daily_minutes', value => DAILY_MINUTES.includes(value), `daily_minutes must be one of: ${list(DAILY_MINUTES)} (or null).`);
  if (error) return { error };
  if (typeof changes.exam_date === 'string' && changes.exam_date < dayBefore(today)) return { error: 'exam_date is in the past.' };
  if (given('onboarding_completed') && body.onboarding_completed !== true) return { error: 'onboarding_completed can only be true.' };

  const before = Object.fromEntries(GOAL_COLUMNS.map(key => [key, current?.[key] ?? null]));
  const unset = key => !(key in changes);
  if (!unset('learning_goal') && changes.learning_goal !== before.learning_goal) {
    if (unset('goal_detail')) changes.goal_detail = null;
    if (changes.learning_goal !== 'exam') for (const key of EXAM_FIELDS) if (unset(key)) changes[key] = null;
  }
  if (!unset('goal_detail') && changes.goal_detail !== before.goal_detail && unset('target_score')) changes.target_score = null;

  const next = { ...before, ...changes };
  if (next.goal_detail !== null && !(GOAL_DETAILS[next.learning_goal] ?? []).includes(next.goal_detail)) {
    return { error: next.learning_goal
      ? `goal_detail ${next.goal_detail} doesn't fit learning_goal ${next.learning_goal}. Use one of: ${list(GOAL_DETAILS[next.learning_goal])}.`
      : 'Set learning_goal before goal_detail.' };
  }
  if (next.learning_goal !== 'exam' && EXAM_FIELDS.some(key => next[key] !== null)) {
    return { error: 'exam_window, exam_date and target_score need learning_goal exam.' };
  }
  if (next.target_score !== null) {
    const range = TARGET_SCORE_RANGES[next.goal_detail];
    if (!range) return { error: 'Choose the exam (goal_detail) before target_score.' };
    if (next.target_score < range[0] || next.target_score > range[1]) {
      return { error: `target_score for ${next.goal_detail} must be ${range[0]} to ${range[1]}.` };
    }
  }
  return { changes, completeOnboarding: body.onboarding_completed === true };
}

// POST /api/me/profile. Every field is optional; names travel as a pair.
// placement_skipped: true sets level A1 and placement_status 'skipped',
// unless the placement quiz is already complete (then it changes nothing).
// `transaction(work)` runs work(query) atomically (server/database.js): the
// profile row is locked while the request is checked against it, so two
// partial updates can't combine into a row the CHECKs reject.
// Returns { status: 400, error } or { status: 200, names, profile }.
export async function saveProfile(transaction, userId, body, today = new Date().toISOString().slice(0, 10)) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { status: 400, error: 'Send a JSON object.' };
  if (body.dialect_variant !== undefined && !DIALECT_VARIANTS.has(body.dialect_variant)) return { status: 400, error: 'Choose France, Québec, or Both.' };
  if (body.placement_skipped !== undefined && body.placement_skipped !== true) return { status: 400, error: 'placement_skipped can only be true.' };
  let names = null;
  if (body.first_name !== undefined || body.last_name !== undefined) {
    const firstName = String(body.first_name ?? '').trim(), lastName = String(body.last_name ?? '').trim();
    if (!isNonEmptyName(firstName) || !isNonEmptyName(lastName)) return { status: 400, error: 'First name and last name are required.' };
    names = { first_name: firstName, last_name: lastName, name: displayName(firstName, lastName) };
  }
  return transaction(async query => {
    await query('INSERT INTO learner_profiles (user_id) VALUES (?) ON CONFLICT (user_id) DO NOTHING', [userId]);
    const current = (await query('SELECT * FROM learner_profiles WHERE user_id=? FOR UPDATE', [userId]))[0] ?? null;
    const goal = goalChanges(body, current, today);
    if (goal.error) return { status: 400, error: goal.error };

    const sets = [], params = [];
    if (body.dialect_variant !== undefined) { sets.push('dialect_variant=?'); params.push(body.dialect_variant); }
    for (const [column, value] of Object.entries(goal.changes)) { sets.push(`${column}=?`); params.push(value); }
    // FRA-250: "I'm a complete beginner" starts at A1 without the placement
    // quiz. An assessed level is never overwritten.
    const skipPlacement = body.placement_skipped === true && current?.placement_status !== 'complete';
    if (skipPlacement) { sets.push('current_level=?', 'placement_status=?'); params.push('A1', 'skipped'); }
    if (goal.completeOnboarding) sets.push('onboarding_completed_at=COALESCE(onboarding_completed_at,NOW())');
    if (!names && !sets.length && body.placement_skipped !== true) return { status: 400, error: 'Nothing to update.' };

    if (names) await query('UPDATE users SET first_name=?,last_name=?,name=? WHERE id=?', [names.first_name, names.last_name, names.name, userId]);
    const row = sets.length
      ? (await query(`UPDATE learner_profiles SET ${sets.join(',')},updated_at=NOW() WHERE user_id=? RETURNING *`, [...params, userId]))[0] ?? null
      : current;
    return { status: 200, names, profile: profilePayload(row) };
  });
}
