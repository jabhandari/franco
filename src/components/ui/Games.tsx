import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Check, Clock3, Flame, Heart } from 'lucide-react';
import { Button } from './Button';

// FRA-265, Play: the featured game (GameHero), the game cards (GameCard),
// the personal bests row (BestsStrip) and the inline "are you sure?" both
// cards use before a new run replaces one in progress.

export type GameAction = {
  label: string;
  onClick: () => void;
  icon?: LucideIcon | null;
  disabled?: boolean;
};

// Asks before a new run ends the one in progress. Focus moves to the safe
// choice; when the prompt closes, the card puts focus back on its actions.
export type GameConfirm = {
  text: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
};

function ConfirmPrompt({ text, confirmLabel, cancelLabel, onConfirm, onCancel, busy = false }: GameConfirm) {
  const id = React.useId();
  const cancelRef = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => { cancelRef.current?.focus(); }, []);
  return (
    <div className="v2-game-confirm" role="group" aria-labelledby={id}>
      <p className="v2-game-confirm__text" id={id}>{text}</p>
      <div className="v2-game-confirm__actions">
        <Button variant="solid" onClick={onConfirm} disabled={busy}>{confirmLabel}</Button>
        <Button variant="ghost" ref={cancelRef} onClick={onCancel} disabled={busy}>{cancelLabel}</Button>
      </div>
    </div>
  );
}

// The action row, or the confirm prompt in its place. Closing the prompt
// returns focus to the first action, so keyboard users don't land on <body>.
function GameActions({ primary, secondary, confirm }: { primary: GameAction; secondary?: GameAction | null; confirm?: GameConfirm | null }) {
  const actionsRef = React.useRef<HTMLDivElement>(null);
  const wasConfirming = React.useRef(false);
  const confirming = Boolean(confirm);
  React.useEffect(() => {
    if (wasConfirming.current && !confirming) actionsRef.current?.querySelector<HTMLElement>('button, a')?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);
  if (confirm) return <ConfirmPrompt {...confirm} />;
  return (
    <div className="v2-game-actions" ref={actionsRef}>
      <Button variant="solid" onClick={primary.onClick} disabled={primary.disabled} icon={primary.icon} iconPosition="after">{primary.label}</Button>
      {secondary ? <Button variant="link" onClick={secondary.onClick} disabled={secondary.disabled} icon={secondary.icon}>{secondary.label}</Button> : null}
    </div>
  );
}

function Lives({ left, total, size = 16 }: { left: number; total: number; size?: number }) {
  return (
    <span className="v2-game-lives" aria-label={`${left} of ${total} ${total === 1 ? 'life' : 'lives'} left`} role="img">
      {Array.from({ length: total }, (_, index) => (
        <Heart key={index} size={size} aria-hidden="true" fill="currentColor" className={index < left ? 'v2-game-lives__heart' : 'v2-game-lives__heart v2-game-lives__heart--lost'} />
      ))}
    </span>
  );
}

// ——— BestsStrip ———

export type BestsStripItem = { label: string; value: string; icon: LucideIcon };
export type BestsStripProps = { label: string; items: readonly BestsStripItem[] };

export function BestsStrip({ label, items }: BestsStripProps) {
  return (
    <dl className="v2-bests" aria-label={label}>
      {items.map(({ label: itemLabel, value, icon: Icon }) => (
        <div className="v2-bests__item" key={itemLabel}>
          <dt className="v2-bests__label"><Icon size={18} aria-hidden="true" className="v2-bests__icon" />{itemLabel}</dt>
          <dd className="v2-bests__value">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// ——— GameHero ———

// The trail stops on the hero's map (a 640×440 view box), trailhead to
// summit. The run screen's ten encounters map one-to-one onto them.
const TRAIL: readonly (readonly [number, number])[] = [
  [52, 412], [132, 382], [214, 356], [290, 326], [252, 290], [222, 256], [296, 224], [368, 198], [350, 148], [430, 70],
];

function TrailArt({ step, label }: { step: number | null; label: string | null }) {
  const current = step === null ? null : Math.min(Math.max(0, step), TRAIL.length - 1);
  const marker = current === null ? null : TRAIL[current];
  // The map keeps its left edge and crops the right when the hero is tall
  // (xMinYMax slice), so the "You · The Bridge" tag goes left of the marker
  // once it would pass x=470.
  const tagWidth = label ? Math.round(24 + label.length * 7.6) : 0;
  const tagX = marker ? (marker[0] + 20 + tagWidth > 470 ? marker[0] - 20 - tagWidth : marker[0] + 20) : 0;
  return (
    <svg className="v2-game-hero__map" viewBox="0 0 640 440" preserveAspectRatio="xMinYMax slice" aria-hidden="true" focusable="false">
      <circle className="v2-trail__sun" cx="540" cy="92" r="44" />
      <rect className="v2-trail__cloud" x="70" y="70" width="120" height="26" rx="13" />
      <rect className="v2-trail__cloud" x="110" y="52" width="70" height="26" rx="13" />
      <rect className="v2-trail__cloud v2-trail__cloud--far" x="430" y="150" width="110" height="22" rx="11" />
      <polygon className="v2-trail__hills" points="0,330 80,250 150,290 240,190 320,250 380,210 470,280 560,200 640,250 640,440 0,440" />
      <polygon className="v2-trail__mountain" points="0,440 0,370 140,330 220,270 300,240 360,160 430,62 500,160 570,220 640,270 640,440" />
      <polygon className="v2-trail__snow" points="430,62 404,100 418,96 430,110 444,96 458,102" />
      <polygon className="v2-trail__lake" points="0,440 0,398 120,374 260,404 400,378 520,404 640,380 640,440" />
      <polyline className="v2-trail__path" points={TRAIL.map(([x, y]) => `${x},${y}`).join(' ')} />
      {TRAIL.map(([x, y], index) => (
        index === current ? null
          : <circle key={index} className={current !== null && index < current ? 'v2-trail__stop v2-trail__stop--done' : 'v2-trail__stop'} cx={x} cy={y} r="9" />
      ))}
      {marker ? <>
        <circle className="v2-trail__marker" cx={marker[0]} cy={marker[1]} r="16" />
        <circle className="v2-trail__marker-dot" cx={marker[0]} cy={marker[1]} r="6" />
        {label ? <>
          <rect className="v2-trail__tag" x={tagX} y={marker[1] + 12} width={tagWidth} height="34" rx="10" />
          <text className="v2-trail__tag-text" x={tagX + tagWidth / 2} y={marker[1] + 34} textAnchor="middle">{label}</text>
        </> : null}
      </> : null}
      <line className="v2-trail__pole" x1="430" y1="70" x2="430" y2="24" />
      <polygon className="v2-trail__flag" points="432,24 466,32 432,42" />
      <text className="v2-trail__label" x="420" y="40" textAnchor="end">Summit</text>
      <text className="v2-trail__label v2-trail__label--light" x="40" y="436">Trailhead</text>
    </svg>
  );
}

export type GameHeroRun = {
  heading: string;
  livesLeft: number;
  lives: number;
  combo?: string | null;
  points: string;
  // Encounters behind the learner and in total, for the segmented meter.
  done: number;
  total: number;
};

export type GameHeroProps = {
  eyebrow: string;
  // A status pill beside the eyebrow ("Run in progress").
  status?: string | null;
  title: string;
  text: string;
  // The run in progress, or null for the idle panel (`idle` line only).
  run: GameHeroRun | null;
  idle?: string;
  // The rewards line under the meter: "At each fork: the gentle trail +1 · …".
  rewardsLabel?: string;
  rewards?: readonly { label: string; value: string }[];
  // The map marker: the current stop (0-based) and its tag, or null before a run.
  map: { step: number; label: string } | null;
  primary: GameAction;
  secondary?: GameAction | null;
  confirm?: GameConfirm | null;
};

export function GameHero({ eyebrow, status, title, text, run, idle, rewardsLabel, rewards, map, primary, secondary, confirm }: GameHeroProps) {
  const titleId = React.useId();
  return (
    <section className="v2-game-hero" aria-labelledby={titleId}>
      <div className="v2-game-hero__body">
        <div className="v2-game-hero__eyebrow-row">
          <span className="v2-game-hero__eyebrow">{eyebrow}</span>
          {status ? <span className="v2-game-hero__status">{status}</span> : null}
        </div>
        <h2 className="v2-game-hero__title" id={titleId}>{title}</h2>
        <p className="v2-game-hero__text">{text}</p>
        <div className="v2-game-hero__panel">
          {run ? <>
            <div className="v2-game-hero__run-head">
              <strong className="v2-game-hero__run-title">{run.heading}</strong>
              <span className="v2-game-hero__run-stats">
                <Lives left={run.livesLeft} total={run.lives} />
                {run.combo ? <span className="v2-game-hero__combo">{run.combo}</span> : null}
                <span>{run.points}</span>
              </span>
            </div>
            <span className="v2-game-hero__meter" aria-hidden="true">
              {Array.from({ length: run.total }, (_, index) => (
                <span key={index} className={index < run.done ? 'v2-game-hero__segment v2-game-hero__segment--done' : index === run.done ? 'v2-game-hero__segment v2-game-hero__segment--current' : 'v2-game-hero__segment'} />
              ))}
            </span>
          </> : idle ? <strong className="v2-game-hero__run-title">{idle}</strong> : null}
          {rewards?.length ? (
            <span className="v2-game-hero__rewards">
              {rewardsLabel ? `${rewardsLabel} ` : null}
              {rewards.map(({ label, value }, index) => (
                <React.Fragment key={label}>{index ? ' · ' : null}{label} <strong className="v2-game-hero__reward">{value}</strong></React.Fragment>
              ))}
            </span>
          ) : null}
        </div>
        <GameActions primary={primary} secondary={secondary} confirm={confirm} />
      </div>
      <div className="v2-game-hero__art">
        <TrailArt step={map?.step ?? null} label={map?.label ?? null} />
      </div>
    </section>
  );
}

// ——— GameCard ———

// Decorative art for each card. Rush's art follows the chosen rules (hearts
// and clock); Sprint's is a still of a round.
export type GameCardArt =
  | { kind: 'rush'; lives: number; clock: string }
  | { kind: 'sprint' };

function RushArt({ lives, clock }: { lives: number; clock: string }) {
  return (
    <div className="v2-game-card__art" aria-hidden="true">
      <span className="v2-game-card__orb" />
      <span className="v2-game-card__ring" />
      <span className="v2-game-card__rules">
        <span className="v2-game-card__hearts">{Array.from({ length: lives }, (_, index) => <Heart key={index} size={16} fill="currentColor" />)}</span>
        <span className="v2-game-card__clock"><Clock3 size={14} />{clock}</span>
      </span>
      <span className="v2-game-card__stack">
        <span className="v2-game-card__sheet v2-game-card__sheet--back"><span className="v2-game-card__sheet-label">Put in order</span></span>
        <span className="v2-game-card__sheet v2-game-card__sheet--middle"><span className="v2-game-card__sheet-label">Listen</span></span>
        <span className="v2-game-card__sheet v2-game-card__sheet--front">
          <span className="v2-game-card__sheet-label">Pick the word</span>
          <span className="v2-game-card__sentence" lang="fr">Il <span className="v2-game-card__blank">fait</span> beau aujourd’hui.</span>
          <span className="v2-game-card__options" lang="fr">
            <span className="v2-game-card__option v2-game-card__option--picked">fait<Check size={14} /></span>
            <span className="v2-game-card__option">est</span>
            <span className="v2-game-card__option">a</span>
          </span>
        </span>
      </span>
    </div>
  );
}

function SprintArt() {
  return (
    <div className="v2-game-card__art v2-game-card__art--sprint" aria-hidden="true">
      <span className="v2-game-card__timer">
        <svg viewBox="0 0 136 136" width="136" height="136" focusable="false">
          <circle className="v2-game-card__timer-track" cx="68" cy="68" r="58" />
          <circle className="v2-game-card__timer-fill" cx="68" cy="68" r="58" pathLength="100" strokeDasharray="70 100" transform="rotate(-90 68 68)" />
        </svg>
        <span className="v2-game-card__timer-text"><strong className="v2-game-card__timer-value">60</strong>seconds</span>
      </span>
      <span className="v2-game-card__chips" lang="fr">
        <span className="v2-game-card__chip">je vais</span>
        <span className="v2-game-card__chip">nous prenons</span>
        <span className="v2-game-card__chip v2-game-card__chip--right">vous faites<Check size={14} /></span>
        <span className="v2-game-card__chip v2-game-card__chip--faint">ils ont</span>
        <span className="v2-game-card__chip v2-game-card__chip--faint">tu dis</span>
        <span className="v2-game-card__chip v2-game-card__chip--streak"><Flame size={14} />Streak</span>
      </span>
    </div>
  );
}

export type GameCardProps = {
  art: GameCardArt;
  eyebrow: string;
  title: string;
  text: string;
  // Short facts under the text (Sprint: "1 min · One round").
  facts?: readonly { value: string; label: string }[];
  // Settings for the next run (Rush: lives and clock pickers), and a line
  // under them that follows the choice (what the chosen lives mean).
  children?: React.ReactNode;
  note?: string | null;
  best: { label: string; value: string };
  primary: GameAction;
  secondary?: GameAction | null;
  confirm?: GameConfirm | null;
};

export function GameCard({ art, eyebrow, title, text, facts, children, note, best, primary, secondary, confirm }: GameCardProps) {
  const titleId = React.useId();
  return (
    <article className={`v2-game-card v2-game-card--${art.kind}`} aria-labelledby={titleId}>
      {art.kind === 'rush' ? <RushArt lives={art.lives} clock={art.clock} /> : <SprintArt />}
      <div className="v2-game-card__body">
        <span className="v2-game-card__eyebrow">{eyebrow}</span>
        <h2 className="v2-game-card__title" id={titleId}>{title}</h2>
        <p className="v2-game-card__text">{text}</p>
        {facts?.length ? (
          <ul className="v2-game-card__facts">
            {facts.map(({ value, label }) => <li key={label} className="v2-game-card__fact"><strong className="v2-game-card__fact-value">{value}</strong><span className="v2-game-card__fact-label">{label}</span></li>)}
          </ul>
        ) : null}
        {children ? (
          <div className="v2-game-card__settings">
            {children}
            {note ? <p className="v2-game-card__note" aria-live="polite">{note}</p> : null}
          </div>
        ) : null}
        <div className="v2-game-card__foot">
          <span className="v2-game-card__best"><span className="v2-game-card__best-label">{best.label}</span><strong className="v2-game-card__best-value">{best.value}</strong></span>
          <GameActions primary={primary} secondary={secondary} confirm={confirm} />
        </div>
      </div>
    </article>
  );
}
