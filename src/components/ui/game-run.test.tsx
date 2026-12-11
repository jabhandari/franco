// Render tests for the FRA-276 game-run components: the frame, intro, result
// and lives; the Expedition fork and provisions; the race lineup, standings
// and invite; GlossList's right/missed marks. Static markup only.
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Clock3, Users } from 'lucide-react';
// Direct imports: the barrel also exports components that load the API client.
import { GameIntro, GameResult, GameRun, LivesLeft } from './GameRun';
import { ExpeditionFork, TrailProvisions } from './ExpeditionRun';
import { RaceLineup, RaceStandings } from './RaceRun';
import { RaceInviteCode } from './RaceInviteCode';
import { GlossList } from './GlossList';

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);
const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;
const noop = () => {};

// GameRun: the back button first; standalone adds page padding outside the shell.
const run = html(<GameRun onBack={noop}><p>run</p></GameRun>);
assert.match(run, /^<div class="game-run"><span class="game-run__back"><button[^>]*>.*All games<\/button><\/span><p>run<\/p><\/div>$/);
assert.match(html(<GameRun onBack={noop} standalone backLabel="Leave" />), /^<div class="game-run game-run--standalone">.*Leave/);

// GameIntro: a labelled section, the facts as a list, decorative art hidden.
const intro = html(<GameIntro eyebrow="New" title="Your crew." line="Race a friend." art="race"
  facts={[{ icon: Users, label: '2–5 players' }, { icon: Clock3, label: 'Your pace' }]} actions={<button type="button">Start</button>} note="Links last a day." />);
const labelled = intro.match(/<section class="game-intro" aria-labelledby="([^"]+)">/);
assert.ok(labelled, 'intro is a section named by its title');
assert.match(intro, new RegExp(`<h1 id="${labelled[1]}" class="game-intro__title">Your crew.</h1>`));
assert.equal(count(intro, /<li>/g), 2, 'one list item per fact');
assert.match(intro, /class="game-intro__art game-intro__art--race" aria-hidden="true"/);
assert.match(intro, /<p class="game-intro__note">Links last a day.<\/p>/);

// GameResult: score with its label, a StatTile per stat, extra content before the actions.
const result = html(<GameResult eyebrow="Race complete" title="You won!" line="Ready for a rematch?" score={8} scoreLabel="correct answers" best="New personal best"
  stats={[{ label: 'Place', value: '1st of 3' }, { label: 'Answered', value: '10 of 10' }]} actions={<button type="button">Again</button>}><p>extra</p></GameResult>);
assert.match(result, /<strong>8<\/strong><span>correct answers<\/span>/);
assert.equal(count(result, /class="v2-stat v2-stat--/g), 2);
assert.match(result, /New personal best/);
assert.ok(result.indexOf('<p>extra</p>') < result.indexOf('Again'), 'extra content sits above the actions');

// LivesLeft: one image label, lost hearts marked.
const lives = html(<LivesLeft left={1} total={3} />);
assert.match(lives, /role="img" aria-label="1 of 3 lives left"/);
assert.equal(count(lives, /lives-left__heart--lost/g), 2);

// ExpeditionFork: a button per route; the hard route's wager is a toggle.
const fork = html(<ExpeditionFork title="Choose your path" disabled={false} onChoose={noop}
  routes={[{ kind: 'easy', eyebrow: 'The gentle trail', title: 'Take it easy', line: '+1 point' }, { kind: 'hard', eyebrow: 'The high road', title: 'Push onward', line: '+3 points' }]}
  wager={{ on: true, label: 'Double or nothing ON', onToggle: noop }} />);
assert.equal(count(fork, /class="expedition-route-main"/g), 2);
assert.match(fork, /aria-label="Push onward: \+3 points"/);
assert.equal(count(fork, /class="expedition-wager[^"]*"/g), 1, 'only the hard route offers the wager');
assert.match(fork, /aria-pressed="true"[^>]*>.*Double or nothing ON/);

// TrailProvisions: Loupe and Dico are buttons (disabled when spent); Seconde chance is status.
const provisions = html(<TrailProvisions loupe={0} dictionary={2} secondChance={false} loupeDisabled dictionaryDisabled={false} onLoupe={noop} onDictionary={noop} />);
assert.match(provisions, /role="group" aria-label="Trail provisions"/);
assert.equal(count(provisions, /<button/g), 2);
assert.match(provisions, /<button[^>]*disabled=""[^>]*>.*?Loupe/);
assert.match(provisions, /épuisée/);

// RaceLineup: a named list; open seats have no name and a question mark.
const lineup = html(<RaceLineup label="Starting line-up" seats={[
  { key: '1', role: 'You', name: 'Lina', line: '10 questions ahead' },
  { key: '2', role: 'Player 2', name: null, line: 'Waiting for a challenger' },
]} />);
assert.match(lineup, /^<ul class="race-lineup" aria-label="Starting line-up">/);
assert.match(lineup, /<li class="race-seat is-here"><span class="race-seat__avatar" aria-hidden="true">L<\/span>/);
assert.match(lineup, /<li class="race-seat"><span class="race-seat__avatar" aria-hidden="true">\?<\/span>.*Open seat/);

// RaceStandings: an ordered list; yours tinted, winners with a trophy.
const standings = html(<RaceStandings label="Final standings" rows={[
  { key: '1', role: 'Winner', name: 'Lina', line: '10 of 10 answered', points: 8, winner: true },
  { key: '2', role: 'You', name: 'Samir', line: '10 of 10 answered', points: 6, you: true },
]} />);
assert.match(standings, /^<ol class="race-standings" aria-label="Final standings">/);
assert.match(standings, /<li class="race-standing is-winner"><span class="race-standing__avatar" aria-hidden="true"><svg/);
assert.match(standings, /<li class="race-standing is-you">.*<strong>6<\/strong><small>correct<\/small>/);

// RaceInviteCode: the link shows under the QR code.
const invite = html(<RaceInviteCode image={null} url="https://franco.example/app/race/ABCD1234" />);
assert.match(invite, /Preparing QR code…/);
assert.match(invite, /<p class="race-invite-link"><small>Private invite link<\/small><span>https:\/\/franco.example\/app\/race\/ABCD1234<\/span><\/p>/);

// GlossList: a result marks the row right or missed, named for screen readers.
const review = html(<GlossList aria-label="Your question review" items={[
  { id: 'a', term: 'Je ___ au cinéma.', gloss: 'vais', result: 'incorrect' },
  { id: 'b', term: 'Nous ___.', gloss: 'finissons', result: 'correct' },
  { id: 'c', term: 'plain', gloss: 'row' },
]} />);
assert.match(review, /<li class="v2-gloss-list__row v2-gloss-list__row--incorrect"><span class="v2-gloss-list__mark"><svg[^>]*aria-hidden="true"[^>]*>.*?<\/svg><span class="v2-visually-hidden">Missed:<\/span><\/span>/);
assert.match(review, /<li class="v2-gloss-list__row v2-gloss-list__row--correct">.*?Right:/);
assert.match(review, /<li class="v2-gloss-list__row"><strong class="v2-gloss-list__term" lang="fr">plain<\/strong>/);

console.log('game-run components: frame, intro, result, lives, fork, provisions, race lineup/standings/invite, review marks passed');
