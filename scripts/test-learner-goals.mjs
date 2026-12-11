// FRA-246: learner goal, exam and daily-plan validation, and the
// POST /api/me/profile save path (against an in-memory stand-in for the
// learner_profiles and users tables).
import assert from 'node:assert/strict';
import { DAILY_MINUTES, goalChanges, isoDate, profilePayload, saveProfile } from '../server/learner-goals.js';

const today = '2026-12-07';
const empty = null;
const exam = { learning_goal: 'exam', goal_detail: 'tcf_canada', exam_window: '1_3m', exam_date: new Date(2027, 2, 15), target_score: 7, daily_minutes: 20 };

// Every invalid value is a 400-style error with a message naming the field.
const invalid = [
  [{ learning_goal: 'work' }, /^learning_goal must be one of: exam, everyday/],
  [{ learning_goal: true }, /^learning_goal/],
  [{ learning_goal: 'exam', goal_detail: 'ielts' }, /^goal_detail must be one of: tcf_canada, tef_canada, delf_dalf, travel, move, fun/],
  [{ learning_goal: 'exam', exam_window: 'soon' }, /^exam_window must be one of: lt_1m, 1_3m, 3_6m, none/],
  [{ learning_goal: 'exam', exam_date: '15/03/2027' }, /^exam_date must be a calendar date/],
  [{ learning_goal: 'exam', exam_date: '2027-02-30' }, /^exam_date must be a calendar date/],
  [{ learning_goal: 'exam', exam_date: '2026-12-01' }, /^exam_date is in the past/],
  [{ learning_goal: 'exam', goal_detail: 'tcf_canada', target_score: 7.5 }, /^target_score must be a whole number/],
  [{ learning_goal: 'exam', goal_detail: 'tcf_canada', target_score: '7' }, /^target_score must be a whole number/],
  [{ daily_minutes: 25 }, /^daily_minutes must be one of: 5, 10, 20, 30/],
  [{ daily_minutes: '10' }, /^daily_minutes/],
  [{ onboarding_completed: false }, /^onboarding_completed can only be true/],
  // learning_goal agrees with goal_detail.
  [{ learning_goal: 'exam', goal_detail: 'travel' }, /^goal_detail travel doesn't fit learning_goal exam\. Use one of: tcf_canada, tef_canada, delf_dalf/],
  [{ learning_goal: 'everyday', goal_detail: 'tcf_canada' }, /doesn't fit learning_goal everyday/],
  [{ goal_detail: 'travel' }, /^Set learning_goal before goal_detail/],
  // Exam timing and target only with the exam goal.
  [{ learning_goal: 'everyday', exam_window: '1_3m' }, /^exam_window, exam_date and target_score need learning_goal exam/],
  [{ exam_date: '2027-03-15' }, /need learning_goal exam/],
  // Target score on the exam's scale.
  [{ learning_goal: 'exam', target_score: 7 }, /^Choose the exam \(goal_detail\) before target_score/],
  [{ learning_goal: 'exam', goal_detail: 'tcf_canada', target_score: 13 }, /^target_score for tcf_canada must be 1 to 12/],
  [{ learning_goal: 'exam', goal_detail: 'tef_canada', target_score: 0 }, /^target_score for tef_canada must be 1 to 12/],
  [{ learning_goal: 'exam', goal_detail: 'delf_dalf', target_score: 7 }, /^target_score for delf_dalf must be 1 to 6/],
];
for (const [body, message] of invalid) {
  const result = goalChanges(body, empty, today);
  assert.match(result.error ?? '', message, JSON.stringify(body));
}

// Valid full onboarding write.
assert.deepEqual(goalChanges({ learning_goal: 'exam', goal_detail: 'delf_dalf', exam_window: 'none', exam_date: '2026-12-06', target_score: 4, daily_minutes: 5, onboarding_completed: true }, empty, today), {
  changes: { learning_goal: 'exam', goal_detail: 'delf_dalf', exam_window: 'none', exam_date: '2026-12-06', target_score: 4, daily_minutes: 5 },
  completeOnboarding: true,
});
for (const minutes of DAILY_MINUTES) assert.deepEqual(goalChanges({ daily_minutes: minutes }, empty, today).changes, { daily_minutes: minutes });

// Partial updates merge with the stored row.
assert.deepEqual(goalChanges({ exam_window: '3_6m' }, exam, today).changes, { exam_window: '3_6m' });
assert.deepEqual(goalChanges({ target_score: 9 }, exam, today).changes, { target_score: 9 });
assert.match(goalChanges({ target_score: 13 }, exam, today).error, /1 to 12/);
assert.match(goalChanges({ goal_detail: 'travel' }, exam, today).error, /doesn't fit learning_goal exam/);
// Changing the goal resets what depended on it, unless the request sets it.
assert.deepEqual(goalChanges({ learning_goal: 'everyday', goal_detail: 'move' }, exam, today).changes, {
  learning_goal: 'everyday', goal_detail: 'move', exam_window: null, exam_date: null, target_score: null,
});
assert.deepEqual(goalChanges({ learning_goal: 'everyday' }, exam, today).changes, {
  learning_goal: 'everyday', goal_detail: null, exam_window: null, exam_date: null, target_score: null,
});
assert.deepEqual(goalChanges({ learning_goal: null }, exam, today).changes, {
  learning_goal: null, goal_detail: null, exam_window: null, exam_date: null, target_score: null,
});
// Same goal again changes nothing else.
assert.deepEqual(goalChanges({ learning_goal: 'exam' }, exam, today).changes, { learning_goal: 'exam' });
// A new exam resets the target (its scale may differ), unless sent with it.
assert.deepEqual(goalChanges({ goal_detail: 'delf_dalf' }, exam, today).changes, { goal_detail: 'delf_dalf', target_score: null });
assert.deepEqual(goalChanges({ goal_detail: 'delf_dalf', target_score: 5 }, exam, today).changes, { goal_detail: 'delf_dalf', target_score: 5 });
// Clearing with null.
assert.deepEqual(goalChanges({ exam_date: null, daily_minutes: null }, exam, today).changes, { exam_date: null, daily_minutes: null });

// Dates: DATE columns come back as local-midnight Dates; the payload sends YYYY-MM-DD.
assert.equal(isoDate(new Date(2027, 2, 15)), '2027-03-15');
assert.equal(isoDate(null), null);
assert.equal(profilePayload(null), null);
assert.equal(profilePayload({ user_id: 'u', exam_date: new Date(2027, 0, 9) }).exam_date, '2027-01-09');

// saveProfile against an in-memory stand-in.
function fakeDb(profile) {
  const state = { profile: profile && { ...profile }, user: { first_name: 'Ana', last_name: 'Silva' }, writes: [] };
  const query = async (sql, params = []) => {
    state.writes.push(sql.split(' ')[0]);
    if (sql.startsWith('SELECT * FROM learner_profiles')) return state.profile ? [{ ...state.profile }] : [];
    if (sql.startsWith('INSERT INTO learner_profiles')) { state.profile ??= { user_id: params[0], dialect_variant: 'both', onboarding_completed_at: null }; return []; }
    if (sql.startsWith('UPDATE users')) { [state.user.first_name, state.user.last_name] = params; return []; }
    if (sql.startsWith('UPDATE learner_profiles')) {
      const columns = sql.slice('UPDATE learner_profiles SET '.length, sql.indexOf(',updated_at=NOW()')).split(',');
      let i = 0;
      for (const column of columns) {
        if (column.startsWith('onboarding_completed_at=')) state.profile.onboarding_completed_at ??= 'now';
        else state.profile[column.replace('=?', '')] = params[i++];
      }
      return [{ ...state.profile }];
    }
    throw new Error(`unexpected SQL: ${sql}`);
  };
  // One transaction: a throw restores the tables as they were.
  const transaction = async work => {
    const saved = structuredClone({ profile: state.profile, user: state.user });
    try { return await work(query); } catch (error) { Object.assign(state, saved); throw error; }
  };
  return { state, query, transaction };
}

{
  // Names-only update keeps working (the current Profile page).
  const { state, transaction } = fakeDb({ user_id: 'u', dialect_variant: 'both' });
  const saved = await saveProfile(transaction, 'u', { first_name: ' Marie ', last_name: 'Curie', dialect_variant: 'quebec' }, today);
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.names, { first_name: 'Marie', last_name: 'Curie', name: 'Marie Curie' });
  assert.equal(saved.profile.dialect_variant, 'quebec');
  assert.deepEqual(state.user, { first_name: 'Marie', last_name: 'Curie' });
}
{
  // Goal-only update: names untouched, onboarding stamped once.
  const { state, transaction } = fakeDb({ user_id: 'u', dialect_variant: 'both', onboarding_completed_at: null });
  const saved = await saveProfile(transaction, 'u', { learning_goal: 'everyday', goal_detail: 'fun', daily_minutes: 10, onboarding_completed: true }, today);
  assert.equal(saved.status, 200);
  assert.equal(saved.names, null);
  assert.equal(saved.profile.learning_goal, 'everyday');
  assert.equal(saved.profile.onboarding_completed_at, 'now');
  assert.equal(state.user.first_name, 'Ana');
}
{
  // A missing profile row is created before the update.
  const { state, transaction } = fakeDb(null);
  const saved = await saveProfile(transaction, 'u', { daily_minutes: 30 }, today);
  assert.equal(saved.status, 200);
  assert.equal(state.profile.daily_minutes, 30);
}
{
  // FRA-250: "complete beginner" sets A1 and skipped, with the goal in one request.
  const { state, transaction } = fakeDb({ user_id: 'u', dialect_variant: 'both', current_level: null, placement_status: 'not_started' });
  const saved = await saveProfile(transaction, 'u', { learning_goal: 'everyday', goal_detail: 'travel', daily_minutes: 10, placement_skipped: true }, today);
  assert.equal(saved.status, 200);
  assert.equal(state.profile.current_level, 'A1');
  assert.equal(state.profile.placement_status, 'skipped');
  assert.equal(state.profile.goal_detail, 'travel');
}
{
  // An assessed level is kept: skipping after the quiz changes nothing, and is not an error.
  const { state, transaction } = fakeDb({ user_id: 'u', dialect_variant: 'both', current_level: 'B1', placement_status: 'complete' });
  const saved = await saveProfile(transaction, 'u', { placement_skipped: true }, today);
  assert.equal(saved.status, 200);
  assert.equal(saved.profile.current_level, 'B1');
  assert.equal(state.profile.placement_status, 'complete');
  assert.deepEqual(state.writes.filter(sql => sql === 'UPDATE'), []);
}
{
  // Errors write nothing.
  for (const [body, error] of [
    [{ first_name: 'Marie' }, 'First name and last name are required.'],
    [{ dialect_variant: 'belgium' }, 'Choose France, Québec, or Both.'],
    [{ first_name: 'Marie', last_name: 'Curie', learning_goal: 'work' }, /^learning_goal/],
    [{}, 'Nothing to update.'],
    [{ placement_skipped: false }, 'placement_skipped can only be true.'],
    [{ unknown: 1 }, 'Nothing to update.'],
    [[], 'Send a JSON object.'],
  ]) {
    const { state, transaction } = fakeDb({ user_id: 'u', dialect_variant: 'both' });
    const saved = await saveProfile(transaction, 'u', body, today);
    assert.equal(saved.status, 400, JSON.stringify(body));
    if (error instanceof RegExp) assert.match(saved.error, error); else assert.equal(saved.error, error);
    assert.deepEqual(state.writes.filter(sql => sql === 'UPDATE'), [], `no updates for ${JSON.stringify(body)}`);
  }
}
{
  // The profile row is read with FOR UPDATE, and names and profile save together:
  // a failing profile write leaves the names unsaved too.
  const { state, query } = fakeDb({ user_id: 'u', dialect_variant: 'both' });
  const seen = [];
  const failing = async work => {
    const saved = structuredClone({ profile: state.profile, user: state.user });
    try {
      return await work(async (sql, params) => {
        seen.push(sql);
        if (sql.startsWith('UPDATE learner_profiles')) throw Object.assign(new Error('check'), { code: '23514' });
        return query(sql, params);
      });
    } catch (error) { Object.assign(state, saved); throw error; }
  };
  await assert.rejects(saveProfile(failing, 'u', { first_name: 'Marie', last_name: 'Curie', daily_minutes: 5 }, today), /check/);
  assert.equal(state.user.first_name, 'Ana');
  assert.ok(seen.some(sql => sql.endsWith('FOR UPDATE')), 'profile row locked');
}

console.log(`learner goals: ok (${invalid.length} invalid cases, partial updates, resets, save path)`);
