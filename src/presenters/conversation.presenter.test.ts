import assert from 'node:assert/strict';
import {
  composerStatus, phrasesWorthKeeping, reviewAnswer, turnsLabel, conversationPartner, goalsUsed, partnerMeta, spokenLabel, usedLabel,
} from './conversation.presenter';

// Partners: one per situation, the same pick always naming the same one.
assert.equal(conversationPartner(0).name, 'Karim');
assert.equal(conversationPartner(2).name, 'Léa');
assert.equal(conversationPartner(6).name, 'Léa', 'wraps like the server');
assert.equal(conversationPartner(-1).name, 'Thomas', 'negative picks wrap too');
assert.match(conversationPartner(2).opener.french, /week-end/);
assert.equal(conversationPartner(2).initial, 'L');
assert.equal(partnerMeta(conversationPartner(2), 'B1'), 'Your friend in Lyon · Plan a weekend together · B1');
assert.equal(partnerMeta(conversationPartner(2), null), 'Your friend in Lyon · Plan a weekend together');

// Time spoken.
assert.equal(spokenLabel(0), '0 s');
assert.equal(spokenLabel(45), '45 s');
assert.equal(spokenLabel(80), '1 min 20 s');
assert.equal(spokenLabel(120), '2 min');
assert.equal(spokenLabel(-3), '0 s');

// Composer status.
assert.equal(composerStatus('idle', false, 'Léa', 0), 'Your turn: answer Léa.');
assert.equal(composerStatus('requesting', false, 'Léa', 0), 'Waiting for the microphone…');
assert.equal(composerStatus('recording', false, 'Léa', 12), 'Recording · 12 s. Tap again to send.');
assert.equal(composerStatus('ready', true, 'Léa', 12), 'Listening to what you said…');
assert.equal(composerStatus('idle', false, 'Léa', 0, true), 'Léa is replying…');
assert.equal(composerStatus('ready', true, 'Léa', 0, true), 'Listening to what you said…', 'the transcript comes first');

// Goals: a goal counts once the feedback praises it by name.
const goals = [{ id: 'a', title: 'Le futur proche' }, { id: 'b', title: 'Give a reason' }, { id: 'c', title: '' }];
const feedback = { what_went_well: [{ point: 'Good use of le futur proche.', quote: 'on va aller au cinéma' }] };
assert.deepEqual(goalsUsed(goals, feedback), ['a']);
assert.deepEqual(goalsUsed(goals, null), []);
assert.deepEqual(goalsUsed(goals, { what_went_well: [] }), []);
assert.equal(usedLabel(goals, ['a', 'b']), 'Used: Le futur proche, Give a reason');
assert.equal(usedLabel(goals, []), null);

// FRA-288: phrases worth keeping, from the partner's lines.
const lines = [
  { french: 'Salut ! Je suis libre ce week-end. On fait quelque chose ensemble ?', english: 'Hi! I’m free this weekend. Shall we do something together?', opener: true },
  { french: 'Super idée ! J’adore le marché de la Croix-Rousse. On se retrouve à quelle heure ?' },
  { french: 'Ça marche !', english: 'Works for me!' },
  { french: 'Si on allait faire une randonnée dimanche matin avec mes amis de Lyon et leurs enfants qui adorent marcher ?' },
];
const cues = [{ title: 'Hypotheses & Conditions', text: 'Si + imparfait to suggest a plan', hint: { sentence: 'Si on allait au marché ?' } }];
const kept = phrasesWorthKeeping(lines, cues);
assert.equal(kept.length, 3);
assert.ok(kept.some(phrase => /marché/.test(phrase.french)), 'a sentence sharing the concept’s words comes first');
assert.ok(kept.every(phrase => phrase.french.split(/\s+/).length <= 12), 'only short sentences');
assert.ok(!kept.some(phrase => /randonnée/.test(phrase.french)), 'long sentences are left out');
assert.ok(!kept.some(phrase => phrase.french === 'Salut !'), 'one-word sentences are left out');
assert.deepEqual(kept.map(phrase => phrase.french), ['J’adore le marché de la Croix-Rousse.', 'On se retrouve à quelle heure ?', 'Ça marche !']);
assert.ok(!kept.some(phrase => /libre/.test(phrase.french)), 'the replies come before the opener');
assert.equal(phrasesWorthKeeping([lines[0]], []).length, 2, 'the opener fills in when there are no replies');
assert.deepEqual(phrasesWorthKeeping([{ french: 'Super idée !' }, { french: 'On y va demain ?' }], [], 1), [{ french: 'On y va demain ?', english: null }], 'three words or more before an interjection');
const order = kept.map(phrase => lines.findIndex(line => line.french.includes(phrase.french)));
assert.deepEqual(order, [...order].sort((a, b) => a - b), 'kept in the order they were said');
// Only a line kept whole keeps its English.
assert.deepEqual(phrasesWorthKeeping([lines[2]], []), [{ french: 'Ça marche !', english: 'Works for me!' }]);
assert.equal(phrasesWorthKeeping([lines[0]], [])[0].english, null);
// Repeats count once; max is respected.
assert.equal(phrasesWorthKeeping([{ french: 'Ça marche !' }, { french: 'ça  marche !' }], []).length, 1);
assert.equal(phrasesWorthKeeping(lines, cues, 1).length, 1);
assert.deepEqual(phrasesWorthKeeping([], cues), []);

// The learner's turns as one answer: the latest that fit, oldest first.
assert.equal(reviewAnswer(['Bonjour.', '  ', 'On va au cinéma.']), 'Bonjour.\n\nOn va au cinéma.');
assert.equal(reviewAnswer(['a'.repeat(50), 'b'.repeat(50), 'c'.repeat(50)], 110), `${'b'.repeat(50)}\n\n${'c'.repeat(50)}`);
assert.equal(reviewAnswer(['x'.repeat(40)], 30), 'x'.repeat(30), 'one long turn is cut to fit');
assert.equal(reviewAnswer([]), '');
assert.equal(turnsLabel(1), '1 turn');
assert.equal(turnsLabel(6), '6 turns');

console.log('conversation presenter: ok');
