import { validateBatch, validateContentRevision } from '../server/content-contract.js';

const base = { schema_version: 'content.v1', batch_id: 'contract-test-1', idempotency_key: 'contract-test-key-1', source: { id: 'test-source', name: 'Contract tests', url: 'https://example.com/source', license: 'CC0', attribution: 'Franco tests' } };
const item = (type, response = { answer: 'answer' }, evaluation = { mode: 'exact' }, extra = {}) => ({ external_id: `test-${type}`, type, cefr: { level: 'A1', method: 'human_review', confidence: 1 }, prompt: `Test ${type}`, response, evaluation, ...extra });
const items = [
  item('multiple_choice', { choices: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], answer: 'a' }, { mode: 'choice' }),
  item('cloze'), item('free_text', { example: 'Je parle de mon quartier.' }, { mode: 'rubric' }),
  item('reading', { choices: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], answer: 'a' }, { mode: 'choice' }),
  item('word_order', { tokens: ['Je', 'suis'] }, { mode: 'token_order' }),
  item('listening', { choices: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], answer: 'b' }, { mode: 'choice' }, { media: [{ kind: 'audio', url: 'https://example.com/a.mp3' }] }),
  item('speaking', undefined, { mode: 'rubric' }, { media: [{ kind: 'audio', url: 'https://example.com/a.mp3' }] }),
  item('speaking_prompt', { expected: 'Test speaking_prompt' }, { mode: 'external' }),
  item('listen_repeat', { answer: 'Bonjour' }, { mode: 'normalized_text' }, { media: [{ kind: 'audio', url: 'https://example.com/a.mp3' }] }),
  item('vocabulary')
];
const valid = validateBatch({ ...base, items });
if (!valid.valid) throw new Error(`Expected valid contract: ${JSON.stringify(valid.errors)}`);
for (const invalid of [
  { ...base, items: [{ ...items[0], unknown: true }] },
  { ...base, schema_version: 'content.v2', items },
  { ...base, items: [{ ...items[0], cefr: { level: 'D1', method: 'human_review' } }] },
  { ...base, items: [{ ...items[0], response: { choices: [{ id: 'a', text: 'A' }], answer: 'a' } }] },
  // FRA-301: a reading item with nothing to pick.
  { ...base, items: [item('reading', { answer: 'En 1935, il devient militant.' }, { mode: 'exact' })] },
  // FRA-301: a reading card with choices but no answer, so every pick grades wrong.
  { ...base, items: [item('reading', { choices: [{ id: 'a', text: 'Oui' }, { id: 'b', text: 'Non' }] }, { mode: 'choice' })] },
  // FRA-301: a reading card graded by another evaluator never accepts a pick.
  { ...base, items: [item('reading', { choices: [{ id: 'a', text: 'Oui' }, { id: 'b', text: 'Non' }], answer: 'a' }, { mode: 'exact' })] },
  // FRA-301: listening renders as a choice card, so it needs choices.
  { ...base, items: [item('listening', { answer: 'bonjour' }, { mode: 'normalized_text' }, { media: [{ kind: 'audio', url: 'https://example.com/a.mp3' }] })] },
  // FRA-301: a clip the player can't load is no clip: blank, relative, or alongside a good one.
  // FRA-301: nor is a URL new URL() can't parse, or one that isn't http(s).
  ...['', '   ', 'clip.mp3', 'http://%', 'http://', 'https://a.com:99999/a.mp3', 'http://999.1.1.1/a.mp3', 'ftp://example.com/a.mp3'].map(url => ({ ...base, items: [item('listening', { choices: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], answer: 'b' }, { mode: 'choice' }, { media: [{ kind: 'audio', url }] })] })),
  { ...base, items: [item('listen_repeat', { answer: 'Bonjour' }, { mode: 'normalized_text' }, { media: [{ kind: 'audio', url: 'https://example.com/a.mp3' }, { kind: 'audio', url: '' }] })] },
  { ...base, items: [{ ...items[0], media: [{ kind: 'image', url: ' ' }] }] },
  // FRA-301: a choice with no text is never shown, leaving one option.
  { ...base, items: [item('multiple_choice', { choices: [{ id: 'a', text: 'Oui' }, { id: 'b', text: ' ' }], answer: 'a' }, { mode: 'choice' })] },
  // FRA-301: Practice shows a cloze as a typing card, so it can't be graded by choice, even with good choices.
  { ...base, items: [item('cloze', { choices: [{ id: 'a', text: 'parle' }, { id: 'b', text: 'parles' }], answer: 'a' }, { mode: 'choice' })] },
  { ...base, items: [item('cloze', { answer: 'parle' }, { mode: 'choice' })] },
  // FRA-300: a typed answer needs something to grade against.
  { ...base, items: [item('cloze', {}, { mode: 'exact' })] },
  { ...base, items: [item('vocabulary', { answer: '  ' }, { mode: 'normalized_text' })] },
  // FRA-300: the word bank is missing the number in the answer.
  { ...base, items: [item('word_order', { tokens: ['est', 'fêté', 'Il', 'le', 'mai'], answer: 'Il est fêté le 22 mai.' }, { mode: 'token_order' })] }
]) if (validateBatch(invalid).valid) throw new Error('Expected invalid contract to be rejected');
// auto_publish is an allowed opt-in flag (boolean); anything else is rejected.
const trusted = validateBatch({ ...base, auto_publish: true, items });
if (!trusted.valid) throw new Error(`Expected auto_publish:true to validate: ${JSON.stringify(trusted.errors)}`);
if (validateBatch({ ...base, auto_publish: 'yes', items }).valid) throw new Error('Expected non-boolean auto_publish to be rejected');
// FRA-301: a review edit of a listen-and-repeat item carries no media (it keeps
// the stored clip), so the edit alone validates.
const listenRepeatEdit = validateContentRevision({ external_id: 'test-listen_repeat', type: 'listen_repeat', cefr: { level: 'A1', method: 'human_review' },
  prompt: 'Répétez.', response: { answer: 'Bonjour' }, evaluation: { mode: 'normalized_text' } });
if (!listenRepeatEdit.valid) throw new Error(`Expected a listen_repeat edit without media to validate: ${JSON.stringify(listenRepeatEdit.errors)}`);
console.log('content.v1 contract checks passed');

for (const tag of ['shared', 'france', 'quebec']) {
  const tagged = validateBatch({ ...base, items: [item('cloze', undefined, undefined, { tags: [tag] })] });
  if (!tagged.valid) throw new Error(`Dialect tag ${tag} must use content.v1: ${JSON.stringify(tagged.errors)}`);
}
