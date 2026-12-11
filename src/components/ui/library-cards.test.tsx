// Render tests for the FRA-264 Library components: the v2 tablist, story
// covers and cards, the resume card, the notebook preview and GlossList's
// listen and remove. Static markup only (react-dom/server).
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
// Direct imports: the barrel also exports components that load the API client.
import { CardGrid } from './CardGrid';
import { ContinueReadingCard } from './ContinueReadingCard';
import { ExerciseShell } from './Exercise';
import { GlossList } from './GlossList';
import { PhraseCard } from './PhraseCard';
import { StoryCoverImage } from './StoryCoverImage';
import { StoryPassage } from './StoryPassage';
import { PageHeader } from './Text';
import { NotebookPreview } from './NotebookPreview';
import { StoryCard, StoryCover } from './StoryCard';
import { Tabs } from './Tabs';

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);
const go = (href: string) => { void href; };
const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;

// Tabs v2: a tablist; the selected tab is the one Tab stop and labels the panel.
const tabs = html(
  <Tabs variant="v2" ariaLabel="Library" value="words" onChange={() => undefined} options={[
    { id: 'stories', label: 'Stories', count: 50 },
    { id: 'words', label: 'Words of the day' },
  ]}>
    panel body
  </Tabs>,
);
assert.match(tabs, /<div class="v2-tabs__list" role="tablist" aria-label="Library">/);
assert.equal(count(tabs, /role="tab"/g), 2);
assert.match(tabs, /aria-selected="false"[^>]*tabindex="-1"[^>]*>Stories<span class="v2-tabs__count">50<\/span><\/button>/);
assert.match(tabs, /id="([^"]+)tab-words"[^>]*aria-selected="true"[^>]*tabindex="0"/);
const panel = tabs.match(/<div class="v2-tabs__panel" id="([^"]+)" role="tabpanel" aria-labelledby="([^"]+)">panel body<\/div>/);
assert.ok(panel, 'the panel wraps the children');
assert.match(panel[2], /tab-words$/);
assert.equal(count(tabs, new RegExp(`aria-controls="${panel[1]}"`, 'g')), 2);
// Legacy variants keep their markup.
assert.match(html(<Tabs variant="section" value="a" onChange={() => undefined} options={[{ id: 'a', label: 'A' }]} />), /^<div class="section-tabs" role="group">/);

// CardGrid 2xs: the story-cover grid.
assert.match(html(<CardGrid min="2xs">x</CardGrid>), /^<div class="v2-card-grid v2-card-grid--2xs">/);

// StoryCard: one link; the cover carries the story's picture over the level
// paint, the French title and Done.
const card = html(<StoryCard storyId="story-20" level="B1" title="La photo manquante" titleEn="The missing photograph" meta="6 questions" href="/app/library?tab=stories&story=story-20" onNavigate={go} />);
assert.match(card, /^<a class="v2-story-card" href="\/app\/library\?tab=stories&amp;story=story-20">/);
assert.match(card, /<span class="v2-story-cover v2-story-cover--b1 v2-story-cover--card v2-story-cover--with-art"><img class="v2-story-cover__art" src="\/stories\/story-20.webp" alt="" loading="lazy" decoding="async"\/>/);
assert.match(card, /<span class="v2-story-cover__title" lang="fr">La photo manquante<\/span>/);
assert.match(card, /<strong class="v2-story-card__title">The missing photograph<\/strong><span class="v2-story-card__meta">6 questions<\/span>/);
assert.doesNotMatch(card, /Done/);
assert.match(html(<StoryCard storyId="story-01" level="A1" title="Le sac bleu" titleEn="The blue bag" meta="All 6 questions answered" done href="/x" />), /class="v2-story-cover__done">.*Done<\/span>/);

// ContinueReadingCard: a region named by its heading, the meter and one link.
const resume = html(
  <ContinueReadingCard eyebrow="Continue reading" storyId="story-21" level="B1" title="La clé de l'atelier" titleEn="The workshop key" meta="Chapter 3 · B1 · 6 questions"
    progress={{ value: 67, label: 'Questions: 4 of 6 answered' }} action={{ label: 'Finish the questions', href: '/app/library?tab=stories&story=story-21', onNavigate: go }} />,
);
const headingId = resume.match(/<section class="v2-reading-card" aria-labelledby="([^"]+)">/)?.[1];
assert.ok(headingId, 'the card is a labelled region');
assert.match(resume, new RegExp(`<h2 id="${headingId}" class="v2-reading-card__title"><span lang="fr">La clé de l&#x27;atelier</span> <span class="v2-reading-card__title-en">The workshop key</span></h2>`));
assert.match(resume, /class="v2-story-cover v2-story-cover--b1 v2-story-cover--hero v2-story-cover--with-art"><img class="v2-story-cover__art" src="\/stories\/story-21.webp"/);
assert.match(resume, /role="meter" aria-label="Questions: 4 of 6 answered"/);
assert.match(resume, /href="\/app\/library\?tab=stories&amp;story=story-21"[^>]*>Finish the questions/);
assert.doesNotMatch(html(<ContinueReadingCard eyebrow="Up next" storyId="story-11" level="A2" title="Le vélo" titleEn="The bike" meta="m" action={{ label: 'Start reading', href: '/x' }} />), /role="meter"/);

// NotebookPreview: at most three rows and the link; empty, it says how to fill it.
const rows = ['un atelier', 'déverrouiller', 'la clé', 'la flânerie'].map((term, index) => ({ id: `n${index}`, term, gloss: `gloss ${index}` }));
const preview = html(<NotebookPreview items={rows} action={{ label: 'Open notebook (4) →', href: '/app/library?tab=notebook', onNavigate: go }} />);
assert.match(preview, /^<section class="v2-notebook-preview" aria-labelledby="[^"]+"><h2 id="[^"]+" class="v2-notebook-preview__title">My notebook<\/h2>/);
assert.equal(count(preview, /class="v2-gloss-list__row"/g), 3);
assert.doesNotMatch(preview, /la flânerie/);
assert.match(preview, /<a class="v2-link" href="\/app\/library\?tab=notebook">Open notebook \(4\) →<\/a>/);
const empty = html(<NotebookPreview items={[]} action={{ label: 'Open notebook (0) →', href: '/n' }} />);
assert.match(empty, /Nothing saved yet\./);
assert.doesNotMatch(empty, /v2-gloss-list/);

// GlossList: plain by default; listen and remove for the notebook.
const plain = html(<GlossList items={rows.slice(0, 1)} />);
assert.doesNotMatch(plain, /word-speak|Remove/);
const notebook = html(<GlossList items={rows.slice(0, 2)} listen onRemove={() => undefined} aria-label="Saved words" />);
assert.match(notebook, /^<ul class="v2-gloss-list" aria-label="Saved words">/);
assert.equal(count(notebook, /class="word-speak-button/g), 2);
assert.match(notebook, /aria-label="Remove un atelier"/);
assert.match(notebook, /aria-label="Remove déverrouiller"/);

// The reader (FRA-282). StoryPassage: read aloud over the French text, one
// paragraph each, every sentence its own span so the spoken one can light up.
const passage = html(<StoryPassage text={'Il pleut. Lina lit.\n\nElle sourit.'} />);
assert.match(passage, /^<div class="v2-story-passage"><div class="v2-read-aloud">/);
assert.match(passage, /aria-label="Read story aloud"/);
assert.match(passage, /<div class="v2-story-passage__text" lang="fr"><p>/);
assert.equal(count(passage, /<p>/g), 2);
assert.equal(count(passage, /class="v2-story-passage__sentence"/g), 3);
assert.doesNotMatch(passage, /is-reading/);
assert.equal(html(<StoryPassage text="   " />), '<div class="v2-story-passage"><div class="v2-story-passage__text" lang="fr"></div></div>');

// StoryCoverImage: decorative; the shared cover at 16:10, its picture over
// the level paint.
const art = html(<StoryCoverImage storyId="story-03" level="B1" title="La photo manquante" />);
assert.match(art, /^<span class="v2-story-art" aria-hidden="true"><span class="v2-story-cover v2-story-cover--b1 v2-story-cover--art v2-story-cover--with-art">/);
assert.match(art, /<img class="v2-story-cover__art" src="\/stories\/story-03.webp" alt="" loading="lazy" decoding="async"\/>/);
// Without a picture the cover is the level paint alone.
assert.doesNotMatch(html(<StoryCover level="A1" title="Le sac bleu" />), /<img|with-art/);

// ExerciseShell v2 and PhraseCard's example (words of the day).
assert.match(html(<ExerciseShell variant="v2" eyebrow="Question 1 of 6">x</ExerciseShell>), /^<article class="exercise-preview mcq-card v2-exercise"><span>Question 1 of 6<\/span>x<\/article>$/);
// FRA-285: every card carries the v2 look; 'v2' is the same as the default.
assert.equal(html(<ExerciseShell eyebrow="A1">x</ExerciseShell>), html(<ExerciseShell variant="v2" eyebrow="A1">x</ExerciseShell>));
assert.match(html(<ExerciseShell variant="pronunciation" answered="wrong">x</ExerciseShell>), /^<article class="exercise-preview mcq-card v2-exercise pronunciation-card answered-wrong">/);
const word = html(<PhraseCard label="verb" french="emprunter" english="to borrow" example={{ french: "J'ai emprunté un livre.", english: 'I borrowed a book.' }} />);
assert.match(word, /<span class="v2-phrase-card__example"><span lang="fr">J&#x27;ai emprunté un livre.<\/span><span class="v2-phrase-card__example-en">I borrowed a book.<\/span><\/span>/);
assert.doesNotMatch(html(<PhraseCard french="Bonjour" />), /v2-phrase-card__example/);
// Stacked (narrow word cards): the listen button sits on the label row, so a
// long word gets the card's full width instead of pushing the button out.
const stacked = html(<PhraseCard layout="stacked" label="noun" french="la boulangerie" english="the bakery" />);
assert.match(stacked, /^<div class="v2-phrase-card v2-phrase-card--stacked"><span class="v2-phrase-card__head"><span class="v2-phrase-card__label">noun<\/span><span class="word-speak"><button[^>]*class="word-speak-button/);
assert.match(stacked, /<\/span><span class="v2-phrase-card__french" lang="fr">la boulangerie<\/span>/);
assert.doesNotMatch(stacked, /v2-phrase-card__row/);

// PageHeader v2 marks a French title.
assert.match(html(<PageHeader variant="v2" title="La photo manquante" titleLang="fr" />), /<h1 class="v2-page-header__title" lang="fr">La photo manquante<\/h1>/);

// CardGrid stretch (FRA-290): words of the day share the full width; covers keep auto-fill.
assert.match(renderToStaticMarkup(<CardGrid min="2xs" stretch aria-label="Words" />), /class="v2-card-grid v2-card-grid--2xs v2-card-grid--stretch"/);
assert.match(renderToStaticMarkup(<CardGrid min="2xs" aria-label="Covers" />), /class="v2-card-grid v2-card-grid--2xs"/);
console.log('Library components: tabs, story cards, resume card, notebook preview, gloss list, reader passage, cover art, v2 exercise, phrase example passed.');
