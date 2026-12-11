import React from 'react';
import { ArrowLeft, Flag, Heart, Sparkles, Trophy } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from './Button';
import { CardGrid } from './CardGrid';
import { StatTile } from './StatTile';
import { Tag } from './Tag';

// The game screens (FRA-276): Verb Sprint, French Rush, Expedition and the
// friend race. Exercise cards, options, word banks and feedback inside a
// GameRun take the v2 practice look (styles.css, "v2 practice and lesson").

export type GameRunProps = {
  onBack: () => void;
  backLabel?: string;
  // Outside the app shell (a race link a guest opens): adds page padding.
  standalone?: boolean;
  children?: React.ReactNode;
  key?: React.Key;
};

// The frame of a game screen: the way back to Play, then the run.
export function GameRun({ onBack, backLabel = 'All games', standalone = false, children }: GameRunProps) {
  return (
    <div className={`game-run${standalone ? ' game-run--standalone' : ''}`}>
      <span className="game-run__back"><Button variant="ghost" size="sm" icon={ArrowLeft} onClick={onBack}>{backLabel}</Button></span>
      {children}
    </div>
  );
}

export type GameFact = { icon: LucideIcon; label: string };
export type GameIntroArt = 'summit' | 'race';

export type GameIntroProps = {
  eyebrow: string;
  icon?: LucideIcon | null;
  title: string;
  line: string;
  facts: readonly GameFact[];
  actions: React.ReactNode;
  // Beside the copy: a StatTile (the best score) or the game's decorative art.
  aside?: React.ReactNode;
  art?: GameIntroArt;
  note?: React.ReactNode;
  key?: React.Key;
};

function IntroArt({ art }: { art: GameIntroArt }) {
  if (art === 'summit') {
    return (
      <span className="game-intro__art game-intro__art--summit" aria-hidden="true">
        <span className="game-art-sun" /><span className="game-art-mountain game-art-mountain--back" /><span className="game-art-mountain game-art-mountain--front" />
        <span className="game-art-badge"><Flag size={22} />The summit awaits</span>
      </span>
    );
  }
  return (
    <span className="game-intro__art game-intro__art--race" aria-hidden="true">
      <span className="game-art-lane"><span>01</span><span className="game-art-runner game-art-runner--ahead">FR</span></span>
      <span className="game-art-lane"><span>02</span><span className="game-art-runner">VOUS</span></span>
      <span className="game-art-badge"><Flag size={22} />Finish</span>
    </span>
  );
}

// A game's start screen: eyebrow, title, line, fact pills and the start
// actions, with the best score or the game's art beside it.
export function GameIntro({ eyebrow, icon: Icon = null, title, line, facts, actions, aside, art, note }: GameIntroProps) {
  const id = React.useId();
  return (
    <section className="game-intro" aria-labelledby={id}>
      <div className="game-intro__copy">
        <p className="game-intro__eyebrow">{Icon ? <Icon size={16} aria-hidden="true" /> : null}{eyebrow}</p>
        <h1 id={id} className="game-intro__title">{title}</h1>
        <p className="game-intro__line">{line}</p>
        <ul className="game-intro__facts">
          {facts.map(fact => <li key={fact.label}><Tag icon={fact.icon}>{fact.label}</Tag></li>)}
        </ul>
        <div className="game-intro__actions">{actions}</div>
        {note ? <p className="game-intro__note">{note}</p> : null}
      </div>
      {aside ? <div className="game-intro__aside">{aside}</div> : art ? <IntroArt art={art} /> : null}
    </section>
  );
}

export type GameStat = { label: string; value: React.ReactNode };

export type GameResultProps = {
  eyebrow?: string;
  // Omit when the screen's header already names the result (Expedition).
  title?: string;
  line: React.ReactNode;
  score: number;
  scoreLabel: string;
  // "Personal best" when this run set one.
  best?: string | null;
  stats: readonly GameStat[];
  actions: React.ReactNode;
  children?: React.ReactNode;
  key?: React.Key;
};

// The end of a run: trophy, the score, a StatTile per stat, then the way on.
export function GameResult({ eyebrow, title, line, score, scoreLabel, best = null, stats, actions, children }: GameResultProps) {
  return (
    <section className="game-result" aria-label={title ? undefined : 'Your result'}>
      <span className="game-result__icon" aria-hidden="true"><Trophy size={36} /></span>
      {eyebrow ? <p className="game-result__eyebrow">{eyebrow}</p> : null}
      {title ? <h1 className="game-result__title">{title}</h1> : null}
      <p className="game-result__line">{line}</p>
      <p className="game-result__score"><strong>{score}</strong><span>{scoreLabel}</span></p>
      {best ? <Tag tone="lime" icon={Sparkles}>{best}</Tag> : null}
      <CardGrid min="xs" aria-label="Run stats">
        {stats.map(stat => <StatTile key={stat.label} label={stat.label} value={stat.value} />)}
      </CardGrid>
      {children}
      <div className="game-result__actions">{actions}</div>
    </section>
  );
}

export type LivesLeftProps = { left: number; total: number; key?: React.Key };

// Hearts for a run's lives: filled while left, outlined once lost.
export function LivesLeft({ left, total }: LivesLeftProps) {
  return (
    <span className="lives-left" role="img" aria-label={`${left} of ${total} lives left`}>
      {Array.from({ length: total }, (_, index) => (
        <Heart key={index} size={22} className={index < left ? 'lives-left__heart' : 'lives-left__heart lives-left__heart--lost'} aria-hidden="true" />
      ))}
    </span>
  );
}
