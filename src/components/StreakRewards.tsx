import React from 'react';
import { StreakCelebration, StreakToast } from './ui';
import { onStreakReward } from '../api/streak-events';
import type { StreakReward } from '../api/streak-events';
import {
  celebrationCopy, celebrationKey, confettiCount, dayLabel, freezeLine, rewardMoment, rewardNote, toastTitle,
} from '../presenters/streak-reward.presenter';

const TOAST_MS = 4500;

function celebratedToday(today: string): boolean {
  try { return window.localStorage.getItem(celebrationKey(today)) !== null; } catch { return true; }
}

function markCelebrated(today: string): void {
  try { window.localStorage.setItem(celebrationKey(today), '1'); } catch { /* storage unavailable: no pop-up gate, toast only */ }
}

// FRA-292: the app-level streak reward host. Every counted completion's
// response publishes its reward (src/api/client.ts); this decides the
// moment — the Week Builder pop-up on the first whole finish of the day,
// or a "Day N" toast when an answer lights the day — and renders it.
export function StreakRewards() {
  const [celebration, setCelebration] = React.useState<StreakReward | null>(null);
  const [toast, setToast] = React.useState<StreakReward | null>(null);

  React.useEffect(() => onStreakReward((reward) => {
    const moment = rewardMoment(reward, celebratedToday(reward.today));
    if (moment === 'celebrate') { markCelebrated(reward.today); setToast(null); setCelebration(reward); }
    else if (moment === 'toast') setToast(reward);
  }), []);

  React.useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const closeCelebration = React.useCallback(() => setCelebration(null), []);

  if (celebration) {
    const copy = celebrationCopy(celebration.source);
    return (
      <StreakCelebration
        title={copy.title}
        french={copy.french}
        streakLabel={dayLabel(celebration.current)}
        week={celebration.week}
        freezeLine={freezeLine(celebration.freezes)}
        note={rewardNote(celebration)}
        confetti={confettiCount(celebration)}
        onClose={closeCelebration}
      />
    );
  }
  if (toast) return <StreakToast title={toastTitle(toast)} note={rewardNote(toast)} onClose={() => setToast(null)} />;
  return null;
}
