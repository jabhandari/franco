import assert from 'node:assert/strict';
import type { PublicGuide } from '../types';
import { checkedAgainst, guideAuthorities, guideDate, guideShortTitle, guideSources, joinNames } from './public-guide.presenter';

const source = (href: string, label = href) => ({ href, label });
const ircc = source('https://www.canada.ca/en/immigration-refugees-citizenship/x.html', 'IRCC page');
const fei = source('https://www.france-education-international.fr/test/tcf-canada', 'FEI TCF');
const centre = source('https://www.uca.fr/delf-dalf', 'Exam centre fees');
const quebec = source('https://cdn-contenu.quebec.ca/table.pdf', 'Québec table');
const guide: PublicGuide = {
  path: '/guides/test', title: 'Test | Franco', description: 'Test guide.', heading: 'What is this test?', region: 'Canada', reviewed: '2026-11-28',
  answer: { text: 'Answer.', sources: [fei] },
  facts: [{ label: 'Questions', value: '39' }],
  practice: { href: '/app/practice', label: 'Practise', text: 'Free practice.' },
  sections: [{
    id: 'one', question: 'One?',
    paragraphs: [{ text: 'P', sources: [ircc, fei] }],
    list: [{ text: 'L', sources: [centre] }],
    table: { caption: 'T', headers: ['A'], rows: [['1']], sources: [quebec] },
    sample: { title: 'S', lang: 'fr-CA', basis: { text: 'B', sources: [source('https://ircc.canada.ca/help')] }, prompt: [], answerLabel: 'A', answer: [], notes: [] },
  }],
  faq: [{ question: 'Q?', answer: { text: 'A', sources: [ircc] } }],
};

// Sources: reading order (answer, sections incl. lists, tables and samples, FAQ), each URL once.
assert.deepEqual(guideSources(guide).map(item => item.href), [fei.href, ircc.href, centre.href, quebec.href, 'https://ircc.canada.ca/help']);

// Authorities: named once each, in reading order; an exam centre is not an authority.
assert.deepEqual(guideAuthorities(guide), ['France Éducation international', 'IRCC', 'the Québec government']);
assert.equal(checkedAgainst(guide), 'Checked against France Éducation international, IRCC and the Québec government on');
const centreOnly = { ...guide, answer: { text: 'A', sources: [centre] }, sections: [], faq: [] };
assert.equal(checkedAgainst(centreOnly), 'Checked against official sources on');

assert.equal(joinNames([]), '');
assert.equal(joinNames(['IRCC']), 'IRCC');
assert.equal(joinNames(['IRCC', 'FEI']), 'IRCC and FEI');
assert.equal(joinNames(['IRCC', 'FEI', 'CCI']), 'IRCC, FEI and CCI');

// Dates: day month year in English, the same in every time zone.
assert.equal(guideDate('2026-11-28'), '28 November 2026');
assert.equal(guideDate('2026-01-01'), '1 January 2026');

// Short titles: the topic before the colon, without the site suffix (landing cards and footer links).
assert.equal(guideShortTitle({ ...guide, title: 'TEF Canada speaking: Sections A and B explained | Franco' }), 'TEF Canada speaking');
assert.equal(guideShortTitle({ ...guide, title: 'CLB 7 / NCLC 7: exact TEF and TCF Canada scores | Franco' }), 'CLB 7 / NCLC 7');
assert.equal(guideShortTitle({ ...guide, title: 'French exam guides | Franco' }), 'French exam guides');
console.log('PASS: public guide presenter (sources in reading order, authorities, review line, name lists, dates, short titles)');
