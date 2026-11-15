import { createHash } from 'node:crypto';

// A question's identity is its task, not its stored ID or answer. A changed
// answer to the same task is especially important to surface as a conflict.
export function normalizeQuestionText(value) {
  return String(value ?? '').normalize('NFKC').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr')
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .replace(/[’‘`´]/g, "'").replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    .replace(/\s+/g, ' ');
}

export function questionSignature(question) {
  const prompt = normalizeQuestionText(question.prompt);
  const context = normalizeQuestionText(question.context);
  const answer = normalizeQuestionText(question.answer);
  const choiceTexts = Array.isArray(question.choices) ? question.choices
    .map(choice => normalizeQuestionText(choice?.text)).filter(Boolean).sort() : [];
  // Short or generic stems are only meaningful together with their options.
  const includeChoices = !context && (prompt.split(' ').length <= 8 || /^(choose|select|choisissez|selectionnez|quelle|which)\b/.test(prompt));
  const task = [prompt, context, includeChoices ? choiceTexts.join(' | ') : ''].filter(Boolean).join(' | ');
  return {
    prompt, context, answer, task,
    exactHash: createHash('sha256').update(task).digest('hex'),
    tokens: [...new Set(task.split(/[^\p{L}\p{N}]+/u).filter(word => word.length >= 3))],
  };
}

export function compareQuestions(left, right) {
  if (left.kind === right.kind && left.id === right.id) return null;
  const a = questionSignature(left);
  const b = questionSignature(right);
  if (!a.prompt || !b.prompt) return null;
  if (a.exactHash === b.exactHash) return {
    kind: a.answer && b.answer && a.answer !== b.answer ? 'answer_conflict' : 'exact',
    similarity: 1,
  };
  const aWords = new Set(a.tokens);
  const bWords = new Set(b.tokens);
  if (!aWords.size || !bWords.size) return null;
  let common = 0;
  for (const word of aWords) if (bWords.has(word)) common++;
  const score = (2 * common) / (aWords.size + bWords.size);
  // A short shared instruction such as "Choose the correct answer" should
  // not be treated as a duplicate of an unrelated passage.
  if (common < 3 || score < 0.82) return null;
  return { kind: 'near', similarity: Math.round(score * 100) / 100 };
}

export function auditQuestionDuplicates(questions) {
  const exact = new Map();
  const postings = new Map();
  const results = [];
  const signatures = questions.map(questionSignature);
  const frequency = new Map();
  for (const signature of signatures) for (const word of signature.tokens) frequency.set(word, (frequency.get(word) ?? 0) + 1);
  questions.forEach((question, index) => {
    const signature = signatures[index];
    if (!signature.prompt) return;
    const candidates = new Set(exact.get(signature.exactHash) ?? []);
    const discriminating = [...signature.tokens].sort((a, b) => frequency.get(a) - frequency.get(b)).slice(0, 5);
    for (const word of discriminating) {
      if (frequency.get(word) > 1000) continue;
      for (const prior of postings.get(word) ?? []) candidates.add(prior);
    }
    for (const prior of candidates) {
      const match = compareQuestions(questions[prior], question);
      if (match) results.push({ left: questions[prior], right: question, ...match });
    }
    if (!exact.has(signature.exactHash)) exact.set(signature.exactHash, []);
    exact.get(signature.exactHash).push(index);
    for (const word of discriminating) {
      if (frequency.get(word) > 1000) continue;
      if (!postings.has(word)) postings.set(word, []);
      postings.get(word).push(index);
    }
  });
  return results;
}
