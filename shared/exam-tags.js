// FRA-248: the exam tasks a curriculum topic can serve. One fixed vocabulary
// for the content contract (server/curriculum-contract.js), the review flow
// (server/exam-tags.js) and My path's badges (src/presenters/path.presenter.ts).
//
// TCF and TCF Canada: listening and reading are question sets; writing and
// speaking have 3 tasks each (writing: a short message, an experience told in
// an article or letter, two viewpoints compared with your own; speaking: a
// guided interview, questions to get information, a point of view).
// TEF Canada: writing Section A continues a news story, Section B argues in a
// letter; speaking Section A asks about an advertisement (formal), Section B
// convinces a friend (informal). DELF/DALF: one tag per skill, since its
// tasks change with the level.

/** @type {Readonly<Record<string, string>>} tag -> the task, for reviewers. */
export const EXAM_TAGS = Object.freeze({
  tcf_listening: 'TCF listening (compréhension orale)',
  tcf_reading: 'TCF reading (compréhension écrite)',
  tcf_writing_t1: 'TCF writing task 1: a short message (describe, invite, inform)',
  tcf_writing_t2: 'TCF writing task 2: an article, blog post or letter recounting an experience',
  tcf_writing_t3: 'TCF writing task 3: compare two viewpoints and give your own',
  tcf_speaking_t1: 'TCF speaking task 1: guided interview about yourself',
  tcf_speaking_t2: 'TCF speaking task 2: ask questions to get information',
  tcf_speaking_t3: 'TCF speaking task 3: express and defend a point of view',
  tef_listening: 'TEF listening (compréhension orale)',
  tef_reading: 'TEF reading (compréhension écrite)',
  tef_writing_a: 'TEF writing Section A: continue a news story',
  tef_writing_b: 'TEF writing Section B: argue a position in a letter',
  tef_speaking_a: 'TEF speaking Section A: ask about an advertisement (formal)',
  tef_speaking_b: 'TEF speaking Section B: present an advertisement and convince a friend (informal)',
  delf_listening: 'DELF/DALF listening',
  delf_reading: 'DELF/DALF reading',
  delf_writing: 'DELF/DALF writing',
  delf_speaking: 'DELF/DALF speaking',
});

export const EXAM_TAG_IDS = Object.freeze(Object.keys(EXAM_TAGS));

/**
 * What is wrong with a topic's tags: not a list, unknown tags, repeats.
 * An empty list is valid (no exam task applies).
 * @param {readonly string[]} tags
 * @returns {string[]}
 */
export function examTagErrors(tags) {
  if (!Array.isArray(tags)) return ['exam_tags must be a list.'];
  const errors = [];
  const seen = new Set();
  for (const tag of tags) {
    if (typeof tag !== 'string' || !Object.hasOwn(EXAM_TAGS, tag)) errors.push(`Unknown exam tag: ${String(tag)}`);
    else if (seen.has(tag)) errors.push(`Repeated exam tag: ${tag}`);
    seen.add(tag);
  }
  return errors;
}
