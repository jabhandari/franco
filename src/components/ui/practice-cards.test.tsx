// Render tests for the FRA-267 Practice components: skill tiles, the
// speaking partner card and its scenarios, question type chips, the review
// callout and pagination; and the FRA-284 QuestionCard. Static markup only
// (react-dom/server).
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
// Direct imports: the barrel also exports components that load the API client.
import { Pagination } from './Pagination';
import { QuestionCard } from './QuestionCard';
import { QuestionTypeChips } from './QuestionTypeChips';
import { ReviewCallout } from './ReviewCallout';
import { ScenarioRow, SpeakingPartnerCard } from './ScenarioRow';
import { SkillTile } from './SkillTile';

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);
const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;

// SkillTile: one link; badge hidden from assistive tech; the bar follows accuracy.
const tile = html(<SkillTile abbr="CE" name="Reading" nameFr="Lire" blurb="Signs and emails." count="80 at B1" accuracy={78} accuracyLabel="78% correct" tone="reading" href="/app/practice?skill=lire&level=B1" />);
assert.match(tile, /^<a class="v2-skill-tile" href="\/app\/practice\?skill=lire&amp;level=B1">/);
assert.equal(count(tile, /<a /g), 1);
assert.match(tile, /<span class="v2-skill-tile__badge v2-skill-tile__badge--reading" aria-hidden="true">CE<\/span>/);
assert.match(tile, /<span class="v2-skill-tile__count">80 at B1<\/span>/);
assert.match(tile, /<span class="v2-skill-tile__name-fr" lang="fr">Lire<\/span>/);
assert.match(tile, /<span class="v2-skill-tile__bar" aria-hidden="true"><span class="v2-skill-tile__fill" style="width:78%"><\/span><\/span><span>78% correct<\/span>/);
const fresh = html(<SkillTile abbr="EO" name="Speaking" nameFr="Parler" blurb="Out loud." count="None at C2 yet" accuracy={null} accuracyLabel="Not started" tone="speaking" href="/x" />);
assert.match(fresh, /style="width:0%"/);
assert.match(fresh, /Not started/);
assert.match(html(<SkillTile abbr="CO" name="Listening" nameFr="Écouter" blurb="b" count="1 at A1" accuracy={140} accuracyLabel="?" tone="listening" href="/x" />), /style="width:100%"/, 'clamped');

// ScenarioRow and SpeakingPartnerCard: a labelled section with a list of links.
assert.equal(html(<ScenarioRow title="Meet someone new" meta="B1 · 2 min" href="/app/conversation?pick=3" />),
  '<a class="v2-scenario-row" href="/app/conversation?pick=3"><strong class="v2-scenario-row__title">Meet someone new</strong><span class="v2-scenario-row__meta">B1 · 2 min</span></a>');
const partner = html(<SpeakingPartnerCard eyebrow="Speaking partner" title="Have a real conversation" text="Talk." scenarios={[
  { title: 'A', meta: 'B1 · 2 min', href: '/app/conversation?pick=0' },
  { title: 'B', meta: 'B1 · 2 min', href: '/app/conversation?pick=1' },
]} />);
const labelled = partner.match(/^<section class="v2-speaking-partner" aria-labelledby="([^"]+)">/);
assert.ok(labelled, 'the card is a labelled section');
assert.match(partner, new RegExp(`<h2 class="v2-speaking-partner__title" id="${labelled[1]}">Have a real conversation</h2>`));
assert.equal(count(partner, /<li><a class="v2-scenario-row"/g), 2);

// QuestionTypeChips: a labelled list of links, counts when given.
const chips = html(<QuestionTypeChips label="Question types at B1" items={[
  { id: 'multiple_choice', label: 'Multiple choice', count: 36, href: '/app/practice?skill=lire&level=B1&type=multiple_choice' },
  { id: 'word_order', label: 'Word order', href: '/w' },
]} />);
assert.match(chips, /^<ul class="v2-type-chips" aria-label="Question types at B1">/);
assert.match(chips, /<li><a class="v2-type-chips__chip" href="\/app\/practice\?skill=lire&amp;level=B1&amp;type=multiple_choice">Multiple choice<span class="v2-type-chips__count">36<\/span><\/a><\/li>/);
assert.match(chips, /<a class="v2-type-chips__chip" href="\/w">Word order<\/a>/);

// ReviewCallout: a labelled section; the button only with an action.
const callout = html(<ReviewCallout title="Review your mistakes" text="15 reviews are due today." action={{ label: 'Do 15 reviews', href: '/app/session' }} />);
const calloutId = callout.match(/^<section class="v2-review-callout" aria-labelledby="([^"]+)">/);
assert.ok(calloutId);
assert.match(callout, new RegExp(`<h2 class="v2-review-callout__title" id="${calloutId[1]}">Review your mistakes</h2>`));
assert.match(callout, /<a [^>]*href="\/app\/session"[^>]*>.*Do 15 reviews.*<\/a>/);
assert.doesNotMatch(html(<ReviewCallout title="Review your mistakes" text="Nothing is due today." />), /<a |<button/);

// Pagination: nothing for one page; five numbers around the current page.
assert.equal(html(<Pagination label="Pages" page={0} pageCount={1} onChange={() => undefined} />), '');
const pages = html(<Pagination label="Question pages" page={6} pageCount={9} onChange={() => undefined} />);
assert.match(pages, /^<nav class="v2-pagination" aria-label="Question pages">/);
assert.deepEqual([...pages.matchAll(/aria-label="Page (\d+)"/g)].map(match => match[1]), ['5', '6', '7', '8', '9']);
assert.match(pages, /aria-current="page" aria-label="Page 7"/);
assert.match(pages, /Page 7 of 9/);
assert.doesNotMatch(pages, /disabled=""[^>]*>.*Previous/, 'Previous works mid-list');
const last = html(<Pagination label="Question pages" page={8} pageCount={9} onChange={() => undefined} />);
assert.match(last, /class="v2-pagination__step" disabled="">Next/);
assert.deepEqual([...html(<Pagination label="P" page={0} pageCount={3} onChange={() => undefined} />).matchAll(/aria-label="Page (\d+)"/g)].map(match => match[1]), ['1', '2', '3']);

// QuestionCard before an answer: a section named by its position, the exercise, a quiet Skip.
const question = html(<QuestionCard position="Question 13 of 36 · Listening passage" answered={false} nextLabel="Skip" onNext={() => undefined}><p>exercise</p></QuestionCard>);
const questionId = question.match(/^<section class="v2-question-card" aria-labelledby="([^"]+)">/)?.[1];
assert.ok(questionId, 'a labelled section');
assert.match(question, new RegExp(`<p class="v2-question-card__position" id="${questionId}" tabindex="-1">Question 13 of 36 · Listening passage</p>`));
assert.match(question, /<div class="v2-question-card__exercise"><p>exercise<\/p><\/div>/);
assert.match(question, /<div class="v2-question-card__footer"><button[^>]*class="[^"]*v2-button--ghost[^"]*"[^>]*>Skip<svg/);
assert.doesNotMatch(question, /aria-busy/);
// Answered: Next is the main action. Busy (the next page loading): Next waits.
const answeredQuestion = html(<QuestionCard position="Question 14 of 36" answered nextLabel="Next question" onNext={() => undefined} busy><p>x</p></QuestionCard>);
assert.match(answeredQuestion, /^<section class="v2-question-card" aria-labelledby="[^"]+" aria-busy="true">/);
assert.match(answeredQuestion, /<button[^>]*class="[^"]*v2-button--solid[^"]*"[^>]*disabled=""[^>]*>Next question<svg/);

console.log('practice cards: ok');
