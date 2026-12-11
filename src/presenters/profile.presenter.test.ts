// FRA-268: Profile settings copy and checks. Run with tsx (in npm test).
import assert from 'node:assert/strict';
import {
  DEFAULT_MINUTES, MINUTES_OPTIONS, THEME_OPTIONS, goalValue, headerLede, learningSince, levelValue, minutesChoice,
  minutesFromChoice, minutesValue, nameError, passwordDraftError, passwordValue, themeChoice,
} from './profile.presenter';

// Theme: three choices; anything else is "match device".
assert.deepEqual(THEME_OPTIONS.map(option => option.label), ['Light', 'Dark', 'Match device']);
assert.equal(themeChoice('dark'), 'dark');
assert.equal(themeChoice('system'), 'system');
assert.equal(themeChoice(undefined), 'system');

// Daily time: the FRA-246 set, 30 reads "30+", unset shows Today's default.
assert.deepEqual(MINUTES_OPTIONS.map(option => option.label), ['5 min', '10 min', '20 min', '30+ min']);
assert.equal(minutesChoice(20), '20');
assert.equal(minutesChoice(null), String(DEFAULT_MINUTES));
assert.equal(minutesFromChoice('30'), 30);
assert.match(minutesValue({ daily_minutes: null }), /10 min until you choose/);
assert.equal(minutesValue({ daily_minutes: 5 }), 'How long Today’s plan runs');

// Header.
assert.equal(learningSince('2026-03-14T09:00:00Z'), 'Learning since March 2026');
assert.equal(learningSince('not a date'), null);
assert.equal(learningSince(null), null);
assert.equal(headerLede({ email: 'lina@example.test' }, { created_at: '2026-03-14T09:00:00Z' }), 'lina@example.test · Learning since March 2026');
assert.equal(headerLede({ email: 'lina@example.test' }, null), 'lina@example.test');

// Your learning.
assert.equal(goalValue({ goal_detail: 'tcf_canada', exam_window: '1_3m', daily_minutes: 10 }), 'TCF Canada · Exam in 1–3 months');
assert.equal(goalValue({ goal_detail: 'travel', exam_window: null, daily_minutes: 30 }), 'Travel & everyday · 30+ min a day');
assert.equal(goalValue(null), 'No goal set yet');
assert.equal(levelValue({ current_level: 'B1', placement_status: 'complete' }), 'B1 · Placement complete');
assert.equal(levelValue({ current_level: 'A1', placement_status: 'skipped' }), 'A1 · Started as a beginner');
assert.equal(levelValue({ current_level: null, placement_status: 'not_started' }), 'Not placed yet · Placement pending');

// Account.
assert.equal(passwordValue({ has_password: true }), 'Sign in with email and password');
assert.match(passwordValue({ has_password: false }), /Google, so there is no password to change/);
assert.equal(passwordDraftError({ current: '', next: 'new-password', confirm: 'new-password' }), 'Enter your current password.');
assert.match(passwordDraftError({ current: 'old-password', next: 'short', confirm: 'short' }) ?? '', /at least 8 characters/);
assert.match(passwordDraftError({ current: 'old-password', next: 'new-password', confirm: 'new-passw0rd' }) ?? '', /don’t match/);
assert.match(passwordDraftError({ current: 'same-password', next: 'same-password', confirm: 'same-password' }) ?? '', /not your current one/);
assert.equal(passwordDraftError({ current: 'old-password', next: 'new-password', confirm: 'new-password' }), null);
assert.equal(nameError('Lina', 'Haddad'), null);
assert.equal(nameError('Lina', '  '), 'Please enter your first and last name.');

console.log('Profile presenter: theme, daily time, header, goal and level, password checks.');
