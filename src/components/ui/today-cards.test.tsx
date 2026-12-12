// Render tests for the FRA-254 Today components and the props added for
// them: class hooks, links, headings tied to their regions, and accessible
// names. Static markup only (react-dom/server).
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Flame } from 'lucide-react';
// Direct imports: the barrel also exports components that load the API client.
import { AgendaRow } from './AgendaRow';
import { Button } from './Button';
import { CardGrid } from './CardGrid';
import { ContinueLessonCard } from './ContinueLessonCard';
import { CountdownCard } from './CountdownCard';
import { GlossList } from './GlossList';
import { Meter } from './Meter';
import { PhraseCard } from './PhraseCard';
import { PlanStep } from './PlanStep';
import { SectionHeader } from './SectionHeader';
import { SpeakPrompt } from './SpeakPrompt';
import { StoryTeaser } from './StoryTeaser';
import { Tag } from './Tag';
import { PageHeader } from './Text';

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);
const go = (href: string) => { void href; };

// CardGrid: div by default, ordered list with `list`.
assert.match(html(<CardGrid min="lg">x</CardGrid>), /^<div class="v2-card-grid v2-card-grid--lg">/);
assert.match(html(<CardGrid list min="sm" aria-label="Plan">x</CardGrid>), /^<ol class="v2-card-grid v2-card-grid--sm" aria-label="Plan">/);

// PlanStep: a list item whose whole card is the link; the current step is marked.
const step = html(<PlanStep number={1} kicker="Weakest skill" minutes={10} title="Listening drill" description="Exam-style questions." href="/app/practice?skill=ecouter" onNavigate={go} current />);
assert.match(step, /^<li class="v2-plan-step-item"><a class="v2-plan-step v2-plan-step--current" href="\/app\/practice\?skill=ecouter" aria-current="step">/);
assert.match(step, /<span>1 · Weakest skill<\/span><span>10 min<\/span>/);
assert.match(step, /class="v2-plan-step__text">Exam-style questions\.</);
assert.doesNotMatch(html(<PlanStep number={2} kicker="Review" minutes={5} title="4 reviews due" href="/app/session" />), /aria-current|v2-plan-step__text/);

// CountdownCard: days, or the no-date state.
const countdown = html(<CountdownCard days={38} exam="TCF Canada" target="Target NCLC 7" note="Exam on 15 January 2027" />);
assert.match(countdown, /<section class="v2-countdown" aria-label="TCF Canada countdown">/);
assert.match(countdown, />38<\/strong><span class="v2-countdown__unit">days</);
assert.match(html(<CountdownCard days={1} exam="TEF Canada" />), />day</);
assert.match(html(<CountdownCard days={null} exam="TEF Canada" />), />–<\/strong><span class="v2-countdown__unit">no date</);

// AgendaRow: tone class, value column and an action link.
const row = html(<AgendaRow tone="coral" kicker="Mock" value="EE" title="Writing section practice" note="Not practised yet" action={{ label: 'Open', href: '/app/exam?section=ecrire', onNavigate: go }} />);
assert.match(row, /class="v2-agenda-row v2-agenda-row--coral"/);
assert.match(row, /v2-agenda-row__kicker">Mock<\/span><strong class="v2-agenda-row__value">EE</);
assert.match(row, /<a class="v2-link" href="\/app\/exam\?section=ecrire">Open<\/a>/);

// ContinueLessonCard: the region is named by its heading; inverse meter; two links; optional aside.
const resume = html(<ContinueLessonCard eyebrow="Continue your path · A1" title="Greetings" progress={50} progressLabel="Lesson 2 of 3 · 4 min left" action={{ label: 'Continue lesson', href: '/app/path?level=A1&topic=t&subtopic=s', onNavigate: go }} secondaryAction={{ label: 'See the whole topic', href: '/app/path?level=A1&topic=t' }} aside={<PhraseCard label="Phrase" french="Bonjour !" english="Hello!" tilted />} />);
const labelledBy = resume.match(/<section class="v2-continue" aria-labelledby="([^"]+)">/)?.[1];
assert.ok(labelledBy, 'continue card is a labelled region');
assert.match(resume, new RegExp(`<h2 id="${labelledBy}" class="v2-continue__title">Greetings</h2>`));
assert.match(resume, /v2-meter--inverse[^>]*>[^]*role="meter" aria-label="Lesson 2 of 3 · 4 min left"[^>]*aria-valuenow="50"/);
assert.match(resume, /<a class="v2-button v2-button--md v2-continue__cta" href="\/app\/path\?level=A1&amp;topic=t&amp;subtopic=s">Continue lesson<svg/);
assert.match(resume, /<a class="v2-button v2-button--md v2-continue__more" href="\/app\/path\?level=A1&amp;topic=t">See the whole topic<\/a>/);
assert.match(resume, /<div class="v2-continue__aside"><div class="v2-phrase-card v2-phrase-card--tilted">/);
assert.doesNotMatch(html(<ContinueLessonCard eyebrow="e" title="t" progress={0} progressLabel="p" action={{ label: 'Start lesson', href: '/x' }} />), /v2-continue__aside|v2-continue__more/);

// PhraseCard: French marked as French, translation optional.
assert.match(html(<PhraseCard label="Phrase" french="C'est au coin." english="It's on the corner." />), /<span class="v2-phrase-card__french" lang="fr">C&#x27;est au coin\.<\/span>/);
assert.doesNotMatch(html(<PhraseCard label="Phrase" french="Salut" english={null} />), /v2-phrase-card__english/);

// StoryTeaser and SpeakPrompt: labelled regions with their links.
const story = html(<StoryTeaser meta="A1 · 5 min" storyId="story-01" level="A1" title="Le sac bleu" titleEn="The blue bag" text="A short A1 story to read, then 6 questions about it." action={{ label: 'Start reading →', href: '/app/library?tab=stories&story=s1' }} />);
const storyId = story.match(/aria-labelledby="([^"]+)"/)?.[1];
assert.ok(storyId);
assert.match(story, new RegExp(`<h2 id="${storyId}" class="v2-section-header__title">Story for today</h2>`));
// The illustrated cover carries the French title with its translation under it.
assert.match(story, /<span class="v2-story-cover v2-story-cover--a1 v2-story-cover--teaser v2-story-cover--with-art"><img class="v2-story-cover__art" src="\/stories\/story-01.webp"/);
assert.match(story, /<span class="v2-story-cover__titles"><span class="v2-story-cover__title" lang="fr">Le sac bleu<\/span><span class="v2-story-cover__subtitle">The blue bag<\/span><\/span>/);
assert.match(story, /<p class="v2-story-teaser__text">A short A1 story to read, then 6 questions about it.<\/p>/);
assert.match(story, /<a class="v2-link" href="\/app\/library\?tab=stories&amp;story=s1">Start reading →<\/a>/);
const speak = html(<SpeakPrompt meta="3 min" prompt="Describe your street." hint="Answer out loud." focus="Practises le passé composé" action={{ label: 'Record', href: '/app/conversation' }} />);
assert.match(speak, />Say it out loud</);
assert.match(speak, /<a class="v2-button v2-button--secondary v2-button--md v2-button--wide" href="\/app\/conversation"><svg[^>]*aria-hidden="true"[^>]*>.*<\/svg>Record<\/a>/);
assert.match(speak, /v2-tag--primary[^>]*>Practises le passé composé</);

// GlossList: one row per term, French marked.
assert.match(html(<GlossList items={[{ id: '1', term: 'le quartier', gloss: 'neighbourhood' }]} aria-label="Words" />), /<ul class="v2-gloss-list" aria-label="Words"><li class="v2-gloss-list__row"><strong class="v2-gloss-list__term" lang="fr">le quartier<\/strong><span class="v2-gloss-list__gloss">neighbourhood<\/span><\/li><\/ul>/);

// New props on existing components.
assert.match(html(<Button variant="link" href="/app/exam">Hub</Button>), /^<a class="v2-button v2-button--link v2-button--md" href="\/app\/exam">Hub<\/a>$/);
assert.match(html(<Button variant="primary" href="/app/exam">Alias</Button>), /^<a class="v2-button v2-button--solid v2-button--md" href="\/app\/exam">Alias<\/a>$/, 'the deprecated alias renders the solid link');
assert.match(html(<Tag tone="outline" size="lg" icon={Flame}>6-day streak</Tag>), /class="v2-tag v2-tag--outline v2-tag--lg"><svg[^>]*width="16"/);
assert.match(html(<Meter label="Topic" value={40} tone="inverse" hideLabel />), /class="v2-meter v2-meter--inverse v2-meter--md"/);
assert.match(html(<SectionHeader title="Got more time?" size="sm" />), /class="v2-section-header v2-section-header--sm"/);
const header = html(<PageHeader eyebrow="Tuesday 8 December" title="Bonjour, Lina" lede="Your 10 minutes are ready." aside={<Tag>x</Tag>} />);
assert.match(header, /^<header class="v2-page-header"><div class="v2-page-header__text"><p class="v2-page-header__eyebrow">Tuesday 8 December<\/p><h1 class="v2-page-header__title">Bonjour, Lina<\/h1>/);
assert.match(header, /<div class="v2-page-header__aside"><span class="v2-tag/);
assert.match(html(<PageHeader title="Plain" />), /^<header class="v2-page-header"><div class="v2-page-header__text"><h1 class="v2-page-header__title">Plain<\/h1><\/div><\/header>$/);

console.log('today cards: ok (grid, plan step, countdown, agenda, continue, phrase, story, speak, gloss list, new props)');
