// Render tests for the FRA-265 Play components: the personal bests row,
// the Expedition hero, the game cards with their "start a new run?" prompt,
// and the race card. Static markup only (react-dom/server).
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Flame, Zap } from 'lucide-react';
// Direct imports: the barrel also exports components that load the API client.
import { BestsStrip, GameCard, GameHero } from './Games';
import { RaceJoin } from './RaceJoin';

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);
const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;
const noop = () => {};

// BestsStrip: a labelled dl; each game is a dt (icon hidden) and its score a dd.
const bests = html(<BestsStrip label="Your personal bests" items={[{ label: 'French Rush', value: '34', icon: Zap }, { label: 'Verb Sprint', value: '—', icon: Flame }]} />);
assert.match(bests, /^<dl class="v2-bests" aria-label="Your personal bests">/);
assert.equal(count(bests, /<dt class="v2-bests__label">/g), 2);
assert.match(bests, /<dt class="v2-bests__label"><svg[^>]*aria-hidden="true"[^>]*>.*?<\/svg>French Rush<\/dt><dd class="v2-bests__value">34<\/dd>/);

// GameHero with a run in progress.
const heroProps = {
  eyebrow: 'The choose-your-path game', title: 'French Expedition', text: 'Ten encounters.',
  rewardsLabel: 'At each fork:', rewards: [{ label: 'the gentle trail', value: '+1' }, { label: 'make camp', value: '+1 life' }],
  primary: { label: 'Continue from the Bridge', onClick: noop },
};
const hero = html(<GameHero {...heroProps} status="Run in progress"
  run={{ heading: 'Encounter 7 of 10 · The Bridge', livesLeft: 2, lives: 3, combo: 'Combo ×2', points: '28 pts', done: 6, total: 10 }}
  map={{ step: 6, label: 'You · The Bridge' }} secondary={{ label: 'Start a new trail', onClick: noop }} />);
const heroLabel = hero.match(/^<section class="v2-game-hero" aria-labelledby="([^"]+)">/);
assert.ok(heroLabel, 'a section labelled by its title');
assert.match(hero, new RegExp(`<h2 class="v2-game-hero__title" id="${heroLabel[1]}">French Expedition</h2>`));
assert.match(hero, /<span class="v2-game-hero__status">Run in progress<\/span>/);
assert.match(hero, /<strong class="v2-game-hero__run-title">Encounter 7 of 10 · The Bridge<\/strong>/);
assert.match(hero, /<span class="v2-game-lives" aria-label="2 of 3 lives left" role="img">/);
assert.equal(count(hero, /v2-game-lives__heart--lost/g), 1);
assert.match(hero, /<span class="v2-game-hero__combo">Combo ×2<\/span><span>28 pts<\/span>/);
assert.match(hero, /<span class="v2-game-hero__meter" aria-hidden="true">/);
assert.equal(count(hero, /v2-game-hero__segment--done/g), 6);
assert.equal(count(hero, /v2-game-hero__segment--current/g), 1);
assert.equal(count(hero, /class="v2-game-hero__segment"/g), 3, 'upcoming encounters');
assert.match(hero, /At each fork: the gentle trail <strong class="v2-game-hero__reward">\+1<\/strong> · make camp <strong class="v2-game-hero__reward">\+1 life<\/strong>/);
assert.match(hero, /<svg class="v2-game-hero__map"[^>]*aria-hidden="true"/, 'the map is decorative');
assert.match(hero, />You · The Bridge<\/text>/);
assert.equal(count(hero, /v2-trail__stop--done/g), 6, 'stops behind the learner');
assert.match(hero, /<button[^>]*class="v2-button v2-button--solid[^"]*"[^>]*>Continue from the Bridge/);
assert.match(hero, /<button[^>]*class="v2-button v2-button--link[^"]*"[^>]*>Start a new trail/);

// GameHero before any run: the idle line, no meter, no marker.
const idle = html(<GameHero {...heroProps} run={null} idle="Your best: 46 pts" map={null} primary={{ label: 'Start the trail', onClick: noop }} />);
assert.match(idle, /<strong class="v2-game-hero__run-title">Your best: 46 pts<\/strong>/);
assert.doesNotMatch(idle, /v2-game-hero__status|v2-game-hero__meter|v2-trail__marker|v2-game-lives/);
assert.equal(count(idle, /v2-trail__stop--done/g), 0);

// The confirm prompt replaces the actions: a labelled group with both choices.
const confirming = html(<GameHero {...heroProps} run={null} map={null} secondary={{ label: 'Start a new trail', onClick: noop }}
  confirm={{ text: 'Your trail ends if you start a new one.', confirmLabel: 'Start a new trail', cancelLabel: 'Keep my trail', onConfirm: noop, onCancel: noop }} />);
const group = confirming.match(/<div class="v2-game-confirm" role="group" aria-labelledby="([^"]+)">/);
assert.ok(group);
assert.match(confirming, new RegExp(`<p class="v2-game-confirm__text" id="${group[1]}">Your trail ends if you start a new one.</p>`));
assert.match(confirming, />Keep my trail</);
assert.doesNotMatch(confirming, /Continue from the Bridge/, 'the actions give way to the prompt');

// GameCard, Rush: art follows the rules; settings and the note; the best.
const rush = html(<GameCard art={{ kind: 'rush', lives: 5, clock: '3:00' }} eyebrow="The endurance game" title="French Rush" text="Quick questions."
  note="Room to learn: five lives to play with." best={{ label: 'Best with these rules', value: 'No runs yet' }}
  primary={{ label: 'Start French Rush', onClick: noop }}><span>pickers</span></GameCard>);
const rushLabel = rush.match(/^<article class="v2-game-card v2-game-card--rush" aria-labelledby="([^"]+)">/);
assert.ok(rushLabel);
assert.match(rush, new RegExp(`<h2 class="v2-game-card__title" id="${rushLabel[1]}">French Rush</h2>`));
assert.match(rush, /<div class="v2-game-card__art" aria-hidden="true">/);
assert.equal(count(rush.split('v2-game-card__hearts')[1].split('</span>')[0], /<svg/g), 5, 'one heart per life');
assert.match(rush, /3:00<\/span>/);
assert.match(rush, /<div class="v2-game-card__settings"><span>pickers<\/span><p class="v2-game-card__note" aria-live="polite">Room to learn/);
assert.match(rush, /<span class="v2-game-card__best-label">Best with these rules<\/span><strong class="v2-game-card__best-value">No runs yet<\/strong>/);
assert.doesNotMatch(rush, /v2-game-card__facts/);

// GameCard, Sprint: facts instead of settings.
const sprint = html(<GameCard art={{ kind: 'sprint' }} eyebrow="The speed game" title="Verb Sprint" text="Conjugations."
  facts={[{ value: '1 min', label: 'One round' }, { value: 'Present', label: 'Tense in play' }, { value: 'Streaks', label: 'A miss resets' }]}
  best={{ label: 'Your best', value: '21 correct' }} primary={{ label: 'Play Verb Sprint', onClick: noop }} />);
assert.match(sprint, /^<article class="v2-game-card v2-game-card--sprint"/);
assert.equal(count(sprint, /<li class="v2-game-card__fact">/g), 3);
assert.match(sprint, /<strong class="v2-game-card__fact-value">1 min<\/strong><span class="v2-game-card__fact-label">One round<\/span>/);
assert.doesNotMatch(sprint, /v2-game-card__settings/);

// RaceJoin: a labelled section; the code input has a label; an error is announced and tied to it.
const raceProps = {
  eyebrow: 'Play together · up to 5 players', title: 'Race a friend', steps: ['Create a room.', 'Send the link.', 'Race.'],
  caption: 'Same questions for everyone', create: { label: 'Create a race', onClick: noop }, code: '', onCodeChange: noop, onJoin: noop,
};
const race = html(<RaceJoin {...raceProps} rooms={{ label: 'Your race rooms', onClick: noop }} />);
const raceLabel = race.match(/^<section class="v2-race-join" aria-labelledby="([^"]+)">/);
assert.ok(raceLabel);
assert.match(race, new RegExp(`<h2 class="v2-race-join__title" id="${raceLabel[1]}">Race a friend</h2>`));
assert.match(race, /<div class="v2-race-join__art" aria-hidden="true">/);
assert.match(race, /style="width:80%"/);
assert.equal(count(race, /<li class="v2-race-join__step">/g), 3);
const input = race.match(/<label class="v2-race-join__label" for="([^"]+)">Got a room code\?<\/label>/);
assert.ok(input, 'the code input is labelled');
assert.match(race, new RegExp(`<input id="${input[1]}" class="v2-race-join__input"`));
assert.doesNotMatch(race, /aria-invalid|role="alert"/);
assert.match(race, /<button class="v2-race-join__submit" type="submit">Join<\/button>/);
assert.match(race, />Your race rooms</);
const failed = html(<RaceJoin {...raceProps} code="ABCDEFGH" error="This race is full." joining={false} createError="You already have 3 open race rooms." />);
const described = failed.match(/aria-invalid="true" aria-describedby="([^"]+)"/);
assert.ok(described, 'the input points at its error');
assert.match(failed, new RegExp(`<p class="v2-race-join__error" id="${described[1]}" role="alert">This race is full.</p>`));
assert.match(failed, /<p class="v2-race-join__error" role="alert">You already have 3 open race rooms.<\/p>/);
assert.match(html(<RaceJoin {...raceProps} joining />), /disabled="">Joining…<\/button>/);

console.log('Play components: bests strip, game hero, game cards and confirm, race join passed.');
