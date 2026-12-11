// Render tests for the FRA-273 review studio components and the v2 variants
// of CollapsibleSection and Textarea. Static markup only (react-dom/server).
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
// Direct imports: the barrel also exports components that load the API client.
import { CollapsibleSection } from './CollapsibleSection';
import { Textarea } from './Field';
import { ReviewEntry, ReviewFixDiff, ReviewNoteList, ReviewPipeline, ReviewQuestionList, ReviewReports } from './ReviewStudio';

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);

// Pipeline: a named ordered list, one item per stage.
const pipeline = html(<ReviewPipeline label="Review stages" steps={[{ label: 'Incoming' }, { label: 'Live' }]} />);
assert.equal(pipeline, '<ol class="v2-review-pipeline" aria-label="Review stages"><li class="v2-review-pipeline__step">Incoming</li><li class="v2-review-pipeline__step">Live</li></ol>');

// Entry: an article labelled by its h2, the action in the heading row, footer meta and actions.
const entry = html(<ReviewEntry kicker="Practice question · A1" title="Choisissez." titleLang="fr" meta="Version 1 · pending review" action={<span>select</span>} actions={<span>return</span>}><p>body</p></ReviewEntry>);
const id = entry.match(/^<article class="v2-review-entry" aria-labelledby="([^"]+)">/)?.[1];
assert.ok(id, 'a labelled article');
assert.match(entry, new RegExp(`<h2 id="${id}" class="v2-review-entry__title" lang="fr">Choisissez.</h2></div><span>select</span></div><p>body</p>`));
assert.match(entry, /<p class="v2-review-entry__meta">Version 1 · pending review<\/p><div class="v2-review-entry__actions"><span>return<\/span><\/div><\/div><\/article>$/);
// No actions: no empty actions row.
assert.doesNotMatch(html(<ReviewEntry kicker="k" title="t" meta="m" />), /v2-review-entry__actions/);

// Questions: French by default, choices listed, a missing answer says so (in English).
const questions = html(<ReviewQuestionList heading="Question and answer" questions={[{ id: 'q', prompt: 'Bonjour ?', choices: ['a. Oui'], answer: '' }]} />);
assert.match(questions, /<h3 class="v2-review-section__title">Question and answer<\/h3>/);
assert.match(questions, /<p class="v2-review-card__title" lang="fr">Bonjour \?<\/p><ul class="v2-review-questions__choices" lang="fr"><li>a. Oui<\/li><\/ul>/);
assert.match(questions, /Answer: <strong>No keyed answer<\/strong>/);
assert.doesNotMatch(questions, /v2-review-card__muted/, 'no context line without context');

// Reports: findings, or the empty line.
const reports = html(<ReviewReports reports={[{ id: '1', title: 'AI reviewer 1 · approve', lines: [], empty: 'No issues reported.' }, { id: '2', title: 'AI reviewer 2 · reject', lines: ['Issue: reason'], empty: 'x' }]} />);
assert.match(reports, /AI reviewer 1 · approve<\/p><p class="v2-review-card__muted">No issues reported.<\/p>/);
assert.match(reports, /AI reviewer 2 · reject<\/p><p>Issue: reason<\/p>/);

// Notes: a section with a heading, or the bare list inside another section.
assert.match(html(<ReviewNoteList heading="Review history" notes={[{ id: '0', title: 'Published · Sam', meta: 'today', lines: ['ok'] }]} />), /^<section class="v2-review-section"><h3[^>]*>Review history<\/h3><ul class="v2-review-notes">/);
assert.match(html(<ReviewNoteList notes={[]} />), /^<ul class="v2-review-notes"><\/ul>$/);

// Fix diff: a definition list, before and after in pre.
assert.match(html(<ReviewFixDiff changes={[{ field: 'prompt', before: 'a\nb', after: 'c' }]} />), /<dt class="v2-review-card__title">prompt<\/dt><dd class="v2-review-diff__sides">.*<pre class="v2-review-diff__value">a\nb<\/pre>.*<pre class="v2-review-diff__value">c<\/pre>/s);

// v2 variants; the legacy forms are unchanged.
const disclosure = html(<CollapsibleSection variant="v2" title="Force publish"><p>x</p></CollapsibleSection>);
assert.match(disclosure, /^<details class="v2-disclosure"><summary class="v2-disclosure__summary"><span class="v2-disclosure__title">Force publish<\/span><svg[^>]*class="lucide lucide-chevron-down v2-disclosure__chevron"[^>]*aria-hidden="true"/);
assert.match(disclosure, /<\/summary><div class="v2-disclosure__body"><p>x<\/p><\/div><\/details>$/);
assert.match(html(<CollapsibleSection title="Old" />), /^<details class="content-module"><summary><span>Old<\/span><\/summary><\/details>$/);
assert.match(html(<Textarea variant="v2-code" rows={4} />), /^<textarea class="v2-input v2-textarea v2-textarea--code" rows="4"><\/textarea>$/);
assert.match(html(<Textarea />), /^<textarea class="free-text-input" rows="3"><\/textarea>$/);
console.log('review studio component tests passed');
