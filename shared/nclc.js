// FRA-269: exam section scores to NCLC (Niveaux de compétence linguistique
// canadiens), from IRCC's published equivalency charts.
//
// Source: IRCC, "Language requirements" → "Language test equivalency charts".
// https://www.canada.ca/en/immigration-refugees-citizenship/corporate/publications-manuals/operational-bulletins-manuals/standard-requirements/language-requirements.html
// Every row below was read from that page on 2026-12-09 (NCLC_SOURCE.checked).
// Re-check before changing a number; the page, not a converter site, is the
// source of truth.
//
// TEF Canada: IRCC publishes three charts. For Express Entry the language
// level comes from chart A, "tests taken before September 30, 2019" (the
// "Équivalence ancien score" column), whatever the test date. Charts B and C
// ("Score /699") are NOT compatible with Express Entry and can give a wrong
// NCLC, so they are deliberately absent from this module.
//
// TCF Canada has a single chart: reading and listening on /699, writing and
// speaking on /20.

export const NCLC_SOURCE = Object.freeze({
  label: 'IRCC language test equivalency charts',
  url: 'https://www.canada.ca/en/immigration-refugees-citizenship/corporate/publications-manuals/operational-bulletins-manuals/standard-requirements/language-requirements.html',
  checked: '2026-12-09',
});

// Exam sections, in the order the exams run them.
export const NCLC_SKILLS = ['ecouter', 'lire', 'ecrire', 'parler'];
export const NCLC_EXAMS = ['tcf_canada', 'tef_canada'];
export const NCLC_MIN = 4;
export const NCLC_MAX = 10;

// [nclc, min score, max score], highest NCLC first, as IRCC prints them.
// The NCLC 10 row is "10 and above" on the TCF chart.
const TCF_CANADA = {
  lire: [[10, 549, 699], [9, 524, 548], [8, 499, 523], [7, 453, 498], [6, 406, 452], [5, 375, 405], [4, 342, 374]],
  ecrire: [[10, 16, 20], [9, 14, 15], [8, 12, 13], [7, 10, 11], [6, 7, 9], [5, 6, 6], [4, 4, 5]],
  ecouter: [[10, 549, 699], [9, 523, 548], [8, 503, 522], [7, 458, 502], [6, 398, 457], [5, 369, 397], [4, 331, 368]],
  parler: [[10, 16, 20], [9, 14, 15], [8, 12, 13], [7, 10, 11], [6, 7, 9], [5, 6, 6], [4, 4, 5]],
};

// Chart A: TEF Canada tests taken before September 30, 2019.
const TEF_CANADA_CHART_A = {
  lire: [[10, 263, 300], [9, 248, 262], [8, 233, 247], [7, 207, 232], [6, 181, 206], [5, 151, 180], [4, 121, 150]],
  ecrire: [[10, 393, 450], [9, 371, 392], [8, 349, 370], [7, 310, 348], [6, 271, 309], [5, 226, 270], [4, 181, 225]],
  ecouter: [[10, 316, 360], [9, 298, 315], [8, 280, 297], [7, 249, 279], [6, 217, 248], [5, 181, 216], [4, 145, 180]],
  parler: [[10, 393, 450], [9, 371, 392], [8, 349, 370], [7, 310, 348], [6, 271, 309], [5, 226, 270], [4, 181, 225]],
};

const TABLES = { tcf_canada: TCF_CANADA, tef_canada: TEF_CANADA_CHART_A };

/** The rows for one exam and skill: [[nclc, min, max], …], highest NCLC first. Null for an unknown exam or skill. */
export function nclcRows(exam, skill) {
  const rows = TABLES[exam]?.[skill];
  return rows ? rows.map(row => [...row]) : null;
}

/** The highest score the chart covers for the section (the top of NCLC 10). */
export function nclcMaxScore(exam, skill) {
  const rows = TABLES[exam]?.[skill];
  return rows ? rows[0][2] : null;
}

/** The lowest score the chart maps to NCLC 4. */
export function nclc4MinScore(exam, skill) {
  const rows = TABLES[exam]?.[skill];
  return rows ? rows[rows.length - 1][1] : null;
}

/**
 * NCLC for one section score.
 *  - 4–10: the level IRCC's chart gives.
 *  - 'below_4': a valid score under the NCLC 4 row (IRCC prints no level there).
 *  - null: unknown exam or skill, or a score that is not a whole number on the
 *    exam's scale (negative, or above the top of NCLC 10). Never guessed.
 * Scores between two printed rows are impossible for whole-number scores
 * because the rows are contiguous; a gap would return null.
 */
export function nclcFromScore(exam, skill, score) {
  const rows = TABLES[exam]?.[skill];
  if (!rows || !Number.isInteger(score) || score < 0 || score > rows[0][2]) return null;
  for (const [nclc, min, max] of rows) if (score >= min && score <= max) return nclc;
  return score < rows[rows.length - 1][1] ? 'below_4' : null;
}
