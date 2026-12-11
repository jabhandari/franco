import type { GuideSource, PublicGuide } from '../types';

// Display logic shared by the static exam guides and the /guides hub (FRA-279),
// and by their structured data (scripts/structured-data.ts).

/** Unique official sources cited anywhere in the guide, in reading order. */
export function guideSources(guide: PublicGuide): GuideSource[] {
  const all = [
    ...guide.answer.sources,
    ...guide.sections.flatMap(section => [
      ...section.paragraphs.flatMap(paragraph => paragraph.sources),
      ...(section.list || []).flatMap(item => item.sources),
      ...(section.table?.sources || []),
      ...(section.sample?.basis.sources || []),
    ]),
    ...guide.faq.flatMap(item => item.answer.sources),
  ];
  return all.filter((source, index) => all.findIndex(other => other.href === source.href) === index);
}

/** The authority behind each official host a guide may cite. Exam centres (e.g. a university's fee page) are not authorities. */
const authorities: { host: RegExp; name: string }[] = [
  { host: /(?:^|\.)canada\.ca$/, name: 'IRCC' },
  { host: /(?:^|\.)france-education-international\.fr$/, name: 'France Éducation international' },
  { host: /(?:^|\.)lefrancaisdesaffaires\.fr$/, name: 'CCI Paris Île-de-France' },
  { host: /(?:^|\.)quebec\.ca$/, name: 'the Québec government' },
  { host: /(?:^|\.)legifrance\.gouv\.fr$/, name: 'Légifrance' },
];

/** Authorities whose pages the guide cites, in the order the reader meets them. */
export function guideAuthorities(guide: PublicGuide): string[] {
  const names = guideSources(guide).map(source => authorities.find(authority => authority.host.test(new URL(source.href).host))?.name);
  return names.filter((name, index): name is string => Boolean(name) && names.indexOf(name) === index);
}

/** "A", "A and B", "A, B and C". */
export function joinNames(names: string[]): string {
  return names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
/** "2026-11-28" → "28 November 2026": unambiguous for an international audience, identical at every build. */
export function guideDate(isoDate: string): string {
  return dateFormat.format(new Date(`${isoDate}T00:00:00Z`));
}

/** The review line's sentence after the reviewer: "Checked against IRCC and France Éducation international on". */
export function checkedAgainst(guide: PublicGuide): string {
  const names = guideAuthorities(guide);
  return names.length ? `Checked against ${joinNames(names)} on` : 'Checked against official sources on';
}

/** The topic before the title's colon, without the site suffix: "TEF Canada speaking: Sections A and B explained | Franco" → "TEF Canada speaking". */
export function guideShortTitle(guide: PublicGuide): string {
  return guide.title.replace(/ \| Franco$/, '').split(':')[0].trim();
}
