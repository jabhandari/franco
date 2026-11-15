import type { SkillId } from '../types';
// Unit checks for the FRA-47 learn presenter.
import {
  SKILL_TABS,
  SKILL_ITEM_TYPES,
  skillForItemType,
  itemBelongsToSkill,
  practiceItemsUrl,
  countsForSkill,
  levelMastery,
  MASTERED_THRESHOLD,
  practiceFilters,
  practiceFilterTypes,
  examQuestionMatchesFilter,
} from './learn.presenter.ts';

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(`FAIL: ${message}`);
  console.log(`ok - ${message}`);
}

assert(
  SKILL_TABS.map((t) => t.id).join(',') === 'ecouter,lire,ecrire,parler',
  'SKILL_TABS: four skill tabs in Écouter/Lire/Écrire/Parler order'
);
assert(
  SKILL_TABS.every((t) => t.label && t.gloss),
  'SKILL_TABS: every tab has a French label and an English gloss'
);

// Listen & repeat builds both listening and speaking, so it appears in both tabs.
{
  const allTypes = Object.values(SKILL_ITEM_TYPES).flat();
  assert(allTypes.length > 0, 'SKILL_ITEM_TYPES: tabs map to item types');
  assert(allTypes.length - new Set(allTypes).size === 2, 'SKILL_ITEM_TYPES: listen_repeat and free_text span two tabs');
  assert(SKILL_ITEM_TYPES.ecouter.includes('listen_repeat') && SKILL_ITEM_TYPES.parler.includes('listen_repeat'), 'SKILL_ITEM_TYPES: listen_repeat spans listening and speaking');
}

assert(skillForItemType('listen_repeat') === 'ecouter', "skillForItemType: listen_repeat -> ecouter");
assert(skillForItemType('reading') === 'lire', "skillForItemType: reading -> lire");
assert(skillForItemType('multiple_choice') === 'lire', "skillForItemType: multiple_choice -> lire");
assert(skillForItemType('writing_prompt') === 'ecrire', "skillForItemType: writing_prompt -> ecrire");
assert(skillForItemType('word_order') === 'ecrire', "skillForItemType: word_order -> ecrire");
assert(skillForItemType('speaking_prompt') === 'parler', "skillForItemType: speaking_prompt -> parler");
assert(skillForItemType('unknown_future_type') === null, 'skillForItemType: unknown types return null');
assert(skillForItemType(null) === null, 'skillForItemType: null-safe');
assert(itemBelongsToSkill('listen_repeat', 'ecouter') && itemBelongsToSkill('listen_repeat', 'parler'), 'Listen & Repeat appears in Listening and Speaking inventories');
assert(itemBelongsToSkill('free_text', 'ecrire') && itemBelongsToSkill('free_text', 'parler'), 'Free Text appears in Writing and Speaking inventories');
assert(!itemBelongsToSkill('reading', 'parler') && !itemBelongsToSkill(null, 'parler'), 'Speaking excludes unrelated and missing types');

// FRA-224: every chip is exactly one subtype of the selected skill.
const expectedTypes: Record<SkillId, string[]> = {
  lire: ['reading', 'multiple_choice', 'grammar_focus'],
  ecouter: ['listening', 'listen_repeat'],
  ecrire: ['writing_prompt', 'spelling', 'cloze', 'free_text', 'word_order'],
  parler: ['speaking_prompt', 'listen_repeat', 'free_text'],
};
const examSkills: Record<SkillId, string[]> = {
  lire: ['reading', 'grammar', 'language structures'],
  ecouter: ['listening'], ecrire: ['writing'], parler: ['speaking'],
};
for (const { id: skill } of SKILL_TABS) {
  const chips = practiceFilters(skill);
  assert(chips.map(chip => chip.id).join(',') === expectedTypes[skill].join(','), `${skill}: exact subtype chips and order`);
  assert(chips.map(chip => chip.id).join(',') === SKILL_ITEM_TYPES[skill].join(','), `${skill}: chips derive from taxonomy`);
  assert(practiceFilterTypes([], skill) === null, `${skill}: All requests full skill list`);
  assert(practiceFilterTypes(chips.map(chip => chip.id), skill).join(',') === expectedTypes[skill].join(','), `${skill}: multi-select preserves taxonomy order`);
  for (const chip of chips) {
    assert(chip.label && !chip.label.includes('_'), `${skill}/${chip.id}: readable label`);
    assert(practiceFilterTypes([chip.id], skill).join(',') === chip.id, `${skill}/${chip.id}: one chip requests exactly its own type`);
    assert(practiceItemsUrl(skill, 'A1', 40, 40, [chip.id]).includes(`types=${chip.id}&limit=40&offset=40`), `${skill}/${chip.id}: narrowed paginated request`);
    for (const examSkill of Object.values(examSkills).flat()) {
      assert(examQuestionMatchesFilter(examSkill, [chip.id], skill) === examSkills[skill].includes(examSkill), `${skill}/${chip.id}: exam ${examSkill} follows skill`);
    }
  }
  for (const examSkill of examSkills[skill]) {
    assert(examQuestionMatchesFilter(examSkill, [], skill), `${skill}: All includes exam ${examSkill}`);
  }
  assert(!examQuestionMatchesFilter(null, [], skill) && !examQuestionMatchesFilter('future', [], skill), `${skill}: excludes missing/unrecognized exam skills`);
}
assert(!practiceFilters('lire').some(chip => chip.id === 'writing_prompt'), 'Lire never offers writing');
assert(!practiceFilters('ecouter').some(chip => chip.id === 'speaking_prompt'), 'Ecouter never offers speaking');
assert(practiceFilters('lire')[0].label === 'Reading passages', 'Reading subtype label differs from skill name');
const sharedTypeCases: [string, SkillId[], string][] = [
  ['listen_repeat', ['ecouter', 'parler'], 'Listen & repeat'],
  ['free_text', ['ecrire', 'parler'], 'Free text'],
];
for (const [type, skills, label] of sharedTypeCases) {
  for (const skill of skills) {
    assert(practiceFilters(skill).find(chip => chip.id === type)?.label === label, `${skill}: shared ${type} label`);
    assert(practiceFilterTypes([type], skill).join(',') === type, `${skill}: shared ${type} narrows exactly`);
  }
}
assert(practiceFilterTypes(['writing_prompt'], 'lire').length === 0, 'Foreign selection retains defensive empty-request guard');
assert(!examQuestionMatchesFilter('reading', ['writing_prompt'], 'lire'), 'Foreign selection cannot reveal exam questions');
assert(examQuestionMatchesFilter(' LANGUAGE STRUCTURES ', ['grammar_focus'], 'lire'), 'Exam skill normalization preserved');
assert(practiceFilterTypes(['grammar_focus', 'multiple_choice', 'grammar_focus'], 'lire').join(',') === 'multiple_choice,grammar_focus', 'Multi-select unions types without duplicates');
assert(practiceItemsUrl('parler', 'B1').includes('types=speaking_prompt%2Clisten_repeat%2Cfree_text&limit=40&offset=0'), 'Practice queries only Speaking types in a bounded first page');
assert(practiceItemsUrl('lire', 'B2', 40).endsWith('&limit=40&offset=40'), 'Practice can request the next page without reloading the level');

assert(
  countsForSkill({ listen_repeat: 8, reading: 7 }, 'ecouter') === 8,
  'countsForSkill: sums the skill tab\'s item types'
);
assert(countsForSkill({}, 'lire') === 0, 'countsForSkill: missing data -> 0');
assert(countsForSkill(null, 'ecouter') === 0, 'countsForSkill: null payload -> 0');
assert(countsForSkill({ reading: 4 }, 'nope') === 0, 'countsForSkill: unknown skill -> 0');

{
  const concepts = [
    { id: 'c1', level_code: 'A1' },
    { id: 'c2', level_code: 'A1' },
    { id: 'c3', level_code: 'B2' },
  ];
  const masteryDefaults = { user_id: 'learner', confidence: 1, evidence_count: 1, model_version: 'test', updated_at: '2026-01-01', total_attempts: 1, correct_attempts: 1, consecutive_correct: 1, consecutive_incorrect: 0, last_practiced_at: null, last_correct_at: null, last_incorrect_at: null };
  const mastery = [
    { ...masteryDefaults, concept_id: 'c1', mastery: 0.9 },
    { ...masteryDefaults, concept_id: 'c2', mastery: 0.4 },
  ];
  const summary = levelMastery(concepts, mastery, ['A1', 'B2', 'C2']);
  assert(summary.A1.total === 2 && summary.A1.mastered === 1, 'levelMastery: A1 counts total + mastered');
  assert(Math.abs(summary.A1.avgMastery - 0.65) < 1e-9, 'levelMastery: A1 avgMastery is the mean (0.9+0.4)/2');
  assert(summary.B2.total === 1 && summary.B2.mastered === 0 && summary.B2.avgMastery === 0, 'levelMastery: B2 with no mastery rows -> zeros');
  assert(summary.C2.total === 0 && summary.C2.mastered === 0, 'levelMastery: empty level -> zeros, not 100%');
  assert(MASTERED_THRESHOLD === 0.8, 'MASTERED_THRESHOLD: 0.8');
}

console.log('learn.presenter checks passed');
