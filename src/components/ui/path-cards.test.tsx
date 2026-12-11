// Render tests for the FRA-252 My path components: links, current markers,
// state labels, expansion wiring and the no-progress states. Static markup
// only (react-dom/server).
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
// Direct imports: the barrel also exports components that load the API client.
import { DialectPicker } from './DialectPicker';
import { LevelRail } from './LevelRail';
import { SplitLayout } from './SplitLayout';
import { TopicList, TopicRow } from './TopicRow';
import { UpNextCard } from './UpNextCard';

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);
const go = (href: string) => { void href; };
const noop = () => {};

// LevelRail: a nav of links; the level on screen is aria-current, and a
// level without known progress draws no bar.
const rail = html(<LevelRail selected="B1" onNavigate={go} levels={[
  { level: 'A1', clb: 'CLB 1–2', state: 'done', stateLabel: 'Done', percent: 100, href: '/app/path?level=A1' },
  { level: 'B1', clb: 'CLB 5–6', state: 'current', stateLabel: 'You are here', percent: 53, href: '/app/path?level=B1' },
  { level: 'C1', clb: 'CLB 8–9', state: 'ahead', stateLabel: '', percent: null, href: '/app/path?level=C1' },
]} />);
assert.match(rail, /^<nav class="v2-level-rail" aria-label="Levels"><ol class="v2-level-rail__list">/);
assert.match(rail, /<a class="v2-level-rail__item v2-level-rail__item--current v2-level-rail__item--selected" href="\/app\/path\?level=B1" aria-current="page" aria-label="B1, CLB 5–6, you are here, 53% done">/);
assert.match(rail, /<span class="v2-level-rail__state">You are here<\/span>/);
assert.match(rail, /style="width:53%"/);
assert.match(rail, /class="v2-level-rail__item v2-level-rail__item--ahead" href="\/app\/path\?level=C1" aria-label="C1, CLB 8–9">/);
assert.equal(rail.match(/v2-level-rail__bar/g)?.length, 2);
assert.doesNotMatch(rail, /aria-describedby|v2-level-rail__note/);
// A note renders under the list and describes the nav.
const noted = html(<LevelRail selected="A1" note="CLB levels are approximate." levels={[
  { level: 'A1', clb: 'CLB 1–2', state: 'current', stateLabel: 'You are here', percent: null, href: '/app/path?level=A1' },
]} />);
const describedBy = noted.match(/^<nav class="v2-level-rail" aria-label="Levels" aria-describedby="([^"]+)">/)?.[1];
assert.ok(describedBy);
assert.match(noted, new RegExp(`</ol><p id="${describedBy}" class="v2-level-rail__note">CLB levels are approximate.</p></nav>$`));

// TopicRow: the title toggles the lessons region; collapsed rows render none.
const collapsed = html(<TopicList aria-label="B1 topics"><TopicRow slug="B1-09" number={9} title="Introduction to the subjunctive" mark="current" meta="1 of 5 done" expanded={false} onToggle={noop} lessons={[]} /></TopicList>);
assert.match(collapsed, /^<ol class="v2-topic-list" aria-label="B1 topics"><li class="v2-topic-row v2-topic-row--current" id="topic-B1-09">/);
assert.match(collapsed, /<span class="v2-topic-row__mark" aria-hidden="true">9<\/span>/);
assert.match(collapsed, /<button id="toggle-B1-09" type="button" class="v2-topic-row__toggle" aria-expanded="false" aria-controls="lessons-B1-09">/);
assert.doesNotMatch(collapsed, /v2-topic-row__lessons|v2-tag/);
const open = html(<TopicRow slug="B1-09" number={9} title="Subjunctive" mark="done" tags={['TCF writing']} meta="5 lessons · done" expanded onToggle={noop} onNavigate={go} lessons={[
  { id: 'B1-09-1', title: 'Il faut que', stateLabel: 'Done', tone: 'done', href: '/app/path?level=B1&topic=B1-09&subtopic=B1-09-1' },
  { id: 'B1-09-2', title: 'Wishes', stateLabel: 'Up next', tone: 'next', href: '/app/path?level=B1&topic=B1-09&subtopic=B1-09-2' },
  { id: 'B1-09-3', title: 'Necessity', stateLabel: '', tone: 'none', href: '/app/path?level=B1&topic=B1-09&subtopic=B1-09-3' },
]} />);
assert.match(open, /aria-expanded="true"/);
assert.match(open, /<svg[^>]*lucide-check/);
assert.match(open, /<span class="v2-tag v2-tag--ember v2-tag--sm">TCF writing<\/span>/);
assert.match(open, /<ul id="lessons-B1-09" class="v2-topic-row__lessons" aria-label="Subjunctive lessons">/);
assert.match(open, /<a class="v2-topic-row__lesson v2-topic-row__lesson--next" href="\/app\/path\?level=B1&amp;topic=B1-09&amp;subtopic=B1-09-2"><span class="v2-topic-row__lesson-title">Wishes<\/span><span class="v2-topic-row__lesson-state">Up next<\/span><\/a>/);
assert.match(open, /<span class="v2-topic-row__lesson-title">Necessity<\/span><\/a>/);

// UpNextCard: heading tied to the section, one link.
const next = html(<UpNextCard title="Wishes" line="Introduction to the subjunctive · lesson 2 of 5 · 7 min" action={{ label: 'Start lesson', href: '/app/path?level=B1&topic=B1-09&subtopic=B1-09-2', onNavigate: go }} />);
const nextId = next.match(/aria-labelledby="([^"]+)"/)?.[1];
assert.ok(nextId && next.includes(`<h2 id="${nextId}" class="v2-up-next__title">Wishes</h2>`));
assert.match(next, /<p class="v2-up-next__eyebrow">Up next<\/p>/);
assert.match(next, /<a class="v2-button v2-button--md v2-up-next__cta" href="\/app\/path\?level=B1&amp;topic=B1-09&amp;subtopic=B1-09-2">Start lesson<svg/);

// SplitLayout: main, then a labelled aside; an optional lead comes first in
// the DOM (first on phones, top of the side column on desktop).
assert.equal(html(<SplitLayout asideLabel="Next steps" main="M" aside="A" />), '<div class="v2-split"><div class="v2-split__grid"><div class="v2-split__main">M</div><aside class="v2-split__aside" aria-label="Next steps">A</aside></div></div>');
assert.equal(html(<SplitLayout asideLabel="Next steps" main="M" aside="A" lead="L" />), '<div class="v2-split"><div class="v2-split__grid v2-split__grid--lead"><div class="v2-split__lead">L</div><div class="v2-split__main">M</div><aside class="v2-split__aside" aria-label="Next steps">A</aside></div></div>');

// DialectPicker: label and hint can be renamed; defaults unchanged.
assert.match(html(<DialectPicker label="Accent" hint="Examples and audio follow your choice." value="quebec" onChange={noop} />), /Accent[\s\S]*Examples and audio follow your choice\./);
assert.match(html(<DialectPicker />), /French variant[\s\S]*Shared French is always included\./);

console.log('path cards: ok (level rail, topic rows, up next, split layout, accent label)');
