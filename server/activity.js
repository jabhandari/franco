// FRA-292: one write path for the daily streak. Every completion that
// counts (a practice, race, game, story, checkpoint or mock-exam answer, a
// finished lesson, placement, or a conversation turn) calls recordActivity,
// which rolls the event into learner_activity_days and returns the reward
// payload the client celebrates with. Words of the day never call this —
// word practice stays out of the streak (FRA-154).
import { localDateString, normalizeTimeZone, shiftDate, summarizeActivity, STREAK_MILESTONES } from './streak.js';

export const ACTIVITY_SOURCES = ['practice', 'race', 'lesson', 'story', 'game', 'mock_exam', 'placement', 'conversation', 'checkpoint'];

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// The Mon–Sun week containing `today`, Monday first.
export function weekChain(activeDates, today) {
  const active = new Set(activeDates);
  const [year, month, day] = today.split('-').map(Number);
  const offset = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
  const monday = shiftDate(today, -offset);
  return DAY_LABELS.map((label, index) => {
    const date = shiftDate(monday, index);
    return { date, label, active: active.has(date), today: date === today, future: date > today };
  });
}

// Pure: the reward payload for a summary taken right after a write.
// `extendedToday` is true only when this write created today's row, i.e.
// it is the event that lit the day.
export function streakReward(summary, { extendedToday, today, source, finish = false }) {
  const yesterday = shiftDate(today, -1);
  // Milestone and freeze news ride the write that lit the day, and every
  // whole finish (the client shows the finish pop-up once a day).
  const news = Boolean(extendedToday) || Boolean(finish);
  return {
    current: summary.currentStreak,
    best: summary.longestStreak,
    studied_today: summary.studiedToday,
    extended_today: Boolean(extendedToday),
    milestone: news && STREAK_MILESTONES.includes(summary.currentStreak) ? summary.currentStreak : null,
    freeze_used: news && summary.frozenDates.includes(yesterday),
    freezes: summary.freezes,
    source,
    finish: Boolean(finish),
    today,
    week: weekChain(summary.days.map((row) => row.date), today),
  };
}

// `run(sql, params)` resolves to rows. Pass the pool query helper, or wrap
// a transaction client: (sql, params) => client.query(sql, params).then((r) => r.rows).
export async function recordActivity(run, { userId, timeZone, source, at = new Date(), finish = false }) {
  if (!ACTIVITY_SOURCES.includes(source)) throw new Error(`Unknown activity source: ${source}`);
  const today = localDateString(at, normalizeTimeZone(timeZone));
  const written = await run(`INSERT INTO learner_activity_days(user_id,activity_date,attempts_count,first_activity_at,last_activity_at,sources)
    VALUES($1,$2,1,$3,$3,ARRAY[$4]::text[])
    ON CONFLICT(user_id,activity_date) DO UPDATE SET attempts_count=learner_activity_days.attempts_count+1,
      first_activity_at=LEAST(learner_activity_days.first_activity_at,EXCLUDED.first_activity_at),
      last_activity_at=GREATEST(learner_activity_days.last_activity_at,EXCLUDED.last_activity_at),
      sources=CASE WHEN $4=ANY(learner_activity_days.sources) THEN learner_activity_days.sources
        ELSE array_append(learner_activity_days.sources,$4) END
    RETURNING (xmax = 0) AS inserted`, [userId, today, at, source]);
  const rows = await run('SELECT activity_date, attempts_count FROM learner_activity_days WHERE user_id=$1 ORDER BY activity_date', [userId]);
  return streakReward(summarizeActivity(rows, today), { extendedToday: Boolean(written[0]?.inserted), today, source, finish });
}
