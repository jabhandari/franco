// FRA-250: the placement quiz, shared by onboarding step 2 and the
// /app/placement retake. Ten questions, A1 to B2; the score picks the
// starting level sent to POST /api/me/placement. Pure data and scoring.

export type PlacementChoice = { key: string; text: string };
export type PlacementQuestion = { prompt: string; choices: PlacementChoice[]; answer: string };
export type PlacementLevel = 'A1' | 'A2' | 'B1' | 'B2';
export type PlacementResult = { score: number; total: number; level: PlacementLevel };

export const PLACEMENT_QUESTIONS: readonly PlacementQuestion[] = [
  { prompt: '___ livre est sur la table.', choices: [{ key: 'A', text: 'Le' }, { key: 'B', text: 'La' }, { key: 'C', text: 'Les' }, { key: 'D', text: 'Des' }], answer: 'A' },
  { prompt: '___ suis fatigué aujourd’hui.', choices: [{ key: 'A', text: 'Je' }, { key: 'B', text: 'Tu' }, { key: 'C', text: 'Il' }, { key: 'D', text: 'Nous' }], answer: 'A' },
  { prompt: 'Elle ___ à Paris.', choices: [{ key: 'A', text: 'habite' }, { key: 'B', text: 'habites' }, { key: 'C', text: 'habitent' }, { key: 'D', text: 'habiter' }], answer: 'A' },
  { prompt: 'Hier, nous ___ au cinéma.', choices: [{ key: 'A', text: 'allons' }, { key: 'B', text: 'sommes allés' }, { key: 'C', text: 'irons' }, { key: 'D', text: 'aller' }], answer: 'B' },
  { prompt: 'Je ne ___ pas.', choices: [{ key: 'A', text: 'comprends' }, { key: 'B', text: 'comprendre' }, { key: 'C', text: 'compris' }, { key: 'D', text: 'comprend' }], answer: 'A' },
  { prompt: 'C’est le livre ___ je t’ai parlé.', choices: [{ key: 'A', text: 'que' }, { key: 'B', text: 'qui' }, { key: 'C', text: 'dont' }, { key: 'D', text: 'où' }], answer: 'C' },
  { prompt: 'Si j’avais su, je ___ venu.', choices: [{ key: 'A', text: 'serais' }, { key: 'B', text: 'étais' }, { key: 'C', text: 'suis' }, { key: 'D', text: 'viendrais' }], answer: 'A' },
  { prompt: 'Il faut que tu ___ tes devoirs.', choices: [{ key: 'A', text: 'fais' }, { key: 'B', text: 'fasses' }, { key: 'C', text: 'faire' }, { key: 'D', text: 'fait' }], answer: 'B' },
  { prompt: 'Bien qu’il ___ tard, il a continué.', choices: [{ key: 'A', text: 'est' }, { key: 'B', text: 'soit' }, { key: 'C', text: 'était' }, { key: 'D', text: 'sera' }], answer: 'B' },
  { prompt: '___ d’efforts, il a réussi.', choices: [{ key: 'A', text: 'À force' }, { key: 'B', text: 'Par force' }, { key: 'C', text: 'Avec force' }, { key: 'D', text: 'En force' }], answer: 'A' },
];

export function levelForScore(score: number): PlacementLevel {
  if (score <= 3) return 'A1';
  if (score <= 5) return 'A2';
  if (score <= 7) return 'B1';
  return 'B2';
}

/** Score answers (choice keys, in question order) against the quiz. */
export function placementResult(answers: readonly string[], questions: readonly PlacementQuestion[] = PLACEMENT_QUESTIONS): PlacementResult {
  const score = questions.filter((question, index) => answers[index] === question.answer).length;
  return { score, total: questions.length, level: levelForScore(score) };
}

/** "Question 3 of 10". */
export function questionLabel(index: number, total: number = PLACEMENT_QUESTIONS.length): string {
  return `Question ${index + 1} of ${total}`;
}
