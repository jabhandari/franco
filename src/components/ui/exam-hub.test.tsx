// Render tests for the FRA-277 Exam hub components: ExamSwitcher,
// SectionScoreCard, MockHistoryTable, LinkList and ContinueLessonCard without
// progress or a main action. Static markup only (react-dom/server).
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
// Direct imports: the barrel also exports components that load the API client.
import { ContinueLessonCard } from './ContinueLessonCard';
import { ExamSwitcher } from './ExamSwitcher';
import { LinkList } from './LinkList';
import { MockHistoryTable } from './MockHistoryTable';
import { SectionScoreCard } from './SectionScoreCard';

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);
const go = (href: string) => { void href; };
const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;

// ExamSwitcher: one radio group named "Exam", three options, the value checked.
const switcher = html(<ExamSwitcher value="tef_canada" onChange={() => undefined} />);
assert.match(switcher, /<legend[^>]*>Exam<\/legend>/);
assert.equal(count(switcher, /type="radio"/g), 3);
assert.match(switcher, /checked="" value="tef_canada"/);
assert.match(switcher, />TCF Canada</);
assert.match(switcher, />DELF \/ DALF</);

// SectionScoreCard: heading, French name in French, badge, links; timed disabled with its note.
const card = html(<SectionScoreCard title="Listening" frenchTitle="Compréhension orale" badge="NCLC 5–7" badgeTone="coral" format="39 multiple-choice questions · 35 min" last="No mock yet" drillHref="/app/practice?skill=ecouter" timedNote="Not yet." onNavigate={go} />);
assert.match(card, /<h3 id="[^"]+" class="v2-section-card__title">Listening<\/h3>/);
assert.match(card, /<span class="v2-section-card__fr" lang="fr">Compréhension orale<\/span>/);
assert.match(card, /v2-tag--coral[^>]*>NCLC 5–7</);
assert.match(card, /href="\/app\/practice\?skill=ecouter"[^>]*aria-label="Drill by task: Listening"/);
const describedBy = card.match(/disabled="" aria-describedby="([^"]+)"/)?.[1];
assert.ok(describedBy, 'disabled timed button points at its note');
assert.match(card, new RegExp(`<span id="${describedBy}" class="v2-visually-hidden">Not yet.</span>`));
const timed = html(<SectionScoreCard title="Reading" frenchTitle="Compréhension écrite" badge="No attempt" format="x" last="y" drillHref="/d" timedHref="/t" timedNote="Not yet." />);
assert.match(timed, /href="\/t"[^>]*>Timed section</);
assert.doesNotMatch(timed, /disabled|v2-visually-hidden/, 'no note once the section can be timed');
const detailed = html(<SectionScoreCard title="Writing" frenchTitle="Expression écrite" badge="NCLC 6" format="x" detail="40 first tries in 90 days" last="y" drillHref="/d" />);
assert.match(detailed, /<p class="v2-section-card__detail">40 first tries in 90 days<\/p>/);

// MockHistoryTable: caption, header row, row header per section, review link; no NCLC column for DELF.
const rows = [{ id: 's1:CO', date: '5 Dec', section: 'Listening', score: '24 / 39', estimate: 'NCLC 5', href: '/app/exam-reports?session=s1' }];
const table = html(<MockHistoryTable caption="Your mock history" rows={rows} showEstimate emptyText="None" onNavigate={go} />);
assert.match(table, /role="region" aria-label="Your mock history" tabindex="0"/);
assert.match(table, /<caption class="v2-visually-hidden">Your mock history<\/caption>/);
assert.match(table, /<th scope="col">Est. NCLC<\/th>/);
assert.match(table, /<th scope="row" class="v2-mock-history__section">Listening<\/th>/);
assert.match(table, /aria-label="Review answers: Listening, 5 Dec">Review answers</);
const delf = html(<MockHistoryTable caption="History" rows={rows} emptyText="None" />);
assert.doesNotMatch(delf, /Est\. NCLC|NCLC 5/);
assert.equal(html(<MockHistoryTable caption="History" rows={[]} emptyText="No mocks yet." />), '<p class="v2-mock-history__empty">No mocks yet.</p>');

// LinkList: one list item per link, arrow hidden from assistive tech.
const links = html(<LinkList links={[{ label: 'TCF Canada listening', href: '/guides/tcf-canada-listening' }, { label: 'CLB 7', href: '/guides/clb-7-nclc-7' }]} />);
assert.equal(count(links, /<li class="v2-link-list__item">/g), 2);
assert.match(links, /href="\/guides\/tcf-canada-listening"><span>TCF Canada listening<\/span><svg[^>]*aria-hidden="true"/);

// ContinueLessonCard as the next-mock hero: no meter without progress, no CTA without an action.
const hero = html(<ContinueLessonCard eyebrow="TCF Canada · full mock" title="Full TCF Canada mock" description="Not yet." secondaryAction={{ label: 'How scoring works', href: '/guides/clb-7-nclc-7' }} />);
assert.doesNotMatch(hero, /v2-meter|v2-continue__cta/);
assert.match(hero, /v2-continue__more" href="\/guides\/clb-7-nclc-7">How scoring works</);
const bare = html(<ContinueLessonCard eyebrow="E" title="T" />);
assert.doesNotMatch(bare, /v2-continue__actions/);
const resume = html(<ContinueLessonCard eyebrow="E" title="T" progress={40} progressLabel="Lesson 2 of 3" action={{ label: 'Continue', href: '/app/path' }} />);
assert.match(resume, /v2-meter/);
assert.match(resume, /v2-continue__cta" href="\/app\/path">Continue/);

console.log('exam hub components: ok (switcher, section card, timed state, history table, link list, hero without progress)');
