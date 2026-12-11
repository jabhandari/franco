import { CONVERSATION_SITUATIONS as situations } from '../shared/conversation-situations.js';

// Read-only speaking prompts: suggestions and hints never create mastery,
// completion, scheduling or attempt records.
export function conversationScenario(concepts, pick = 0, personalized = false) {
  const offset = concepts.length ? pick % concepts.length : 0;
  const rotated = concepts.slice(offset).concat(concepts.slice(0,offset));
  const selected = rotated.slice(0,4);
  const targets = selected.map(concept => {
    const metadata = concept.metadata_json || {};
    const example = metadata.examples?.find(row => typeof row?.[0] === 'string' && row[0].trim())?.[0] || null;
    const pointer = metadata.theory?.find(row => row?.[0] === 'tip')?.[1] || concept.description || 'Try this pattern in a sentence of your own.';
    return {id:concept.id,section:concept.level_code || 'A1',title:concept.title,text:concept.description || concept.title,
      hint:{sentence:example,pointer}};
  });
  return {scenario:selected.length ? `${situations[pick % situations.length]} using: ${selected.slice(0,3).map(c=>c.title).join(', ')}` : `${situations[pick % situations.length]}: introduce yourself, where you live and what you do.`,targets,
    message:personalized ? 'Built from your weakest tracked concepts.' : 'Starter concepts for your level. Practice exercises to personalize this.'};
}

// The concepts a scenario practises: the learner's weakest tracked concepts,
// or the first concepts at their level when nothing is tracked yet.
export async function conversationConcepts(query, userId, level) {
  const weak = await query("SELECT c.id,c.slug,c.title,c.description,c.level_code,c.metadata_json,m.mastery FROM learner_concept_mastery m JOIN concepts c ON c.id=m.concept_id WHERE m.user_id=$1 AND m.evidence_count>0 AND c.status='active' ORDER BY m.mastery ASC,c.id LIMIT 8", [userId]);
  if (weak.length) return { concepts: weak, personalized: true };
  const starters = await query("SELECT id,slug,title,description,level_code,metadata_json FROM concepts WHERE level_code=$1 AND status='active' ORDER BY list_order NULLS LAST,title,id LIMIT 8", [level]);
  return { concepts: starters, personalized: false };
}
