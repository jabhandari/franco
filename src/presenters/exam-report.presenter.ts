import type { CefrLevel, ExamReport, ReportCriterion, ReportSection, SkillId } from '../types';
import { viewPaths } from '../routing';

// Original short teaching paraphrases of the Council of Europe self-assessment
// grid (2001). Targets only, not validated score bands. Source in docs/exam-reports.md.
const targets: Record<CefrLevel, Record<SkillId, string>> = {
  A1: { ecouter: 'Reconnaître des mots familiers prononcés lentement.', lire: 'Repérer des mots et phrases très simples.', ecrire: 'Rédiger un bref message personnel.', parler: 'Décrire simplement son entourage.' },
  A2: { ecouter: 'Comprendre des annonces courtes et claires.', lire: 'Trouver une information dans un texte courant.', ecrire: 'Écrire des notes et messages simples.', parler: 'Présenter son quotidien en phrases simples.' },
  B1: { ecouter: 'Suivre les points essentiels sur un sujet familier.', lire: 'Comprendre des récits et textes courants.', ecrire: 'Relier ses idées dans un texte personnel.', parler: 'Raconter une expérience et expliquer son avis.' },
  B2: { ecouter: 'Suivre une argumentation sur un sujet connu.', lire: 'Comprendre des articles exprimant des points de vue.', ecrire: 'Développer un point de vue argumenté.', parler: 'Expliquer et défendre un point de vue.' },
  C1: { ecouter: 'Comprendre les implicites d’un discours prolongé.', lire: 'Comprendre des textes complexes et leurs styles.', ecrire: 'Structurer un texte complexe selon son destinataire.', parler: 'Organiser une présentation complexe avec précision.' },
  C2: { ecouter: 'Comprendre aisément un débit naturel rapide.', lire: 'Comprendre des textes abstraits et spécialisés.', ecrire: 'Rédiger avec fluidité, précision et nuance.', parler: 'Présenter une argumentation fluide et nuancée.' },
};
export function reportTarget(report: ExamReport, section: ReportSection): string {
  if (report.mapping === 'CLB') return 'CLB/NCLC : correspondance indisponible sans barème validé propre à cette épreuve. Aucune conversion CEFR automatique.';
  return `Objectif ${report.targetLevel} : ${targets[report.targetLevel]?.[section.skill] || 'Descripteur indisponible.'} Ce score d’entraînement ne certifie pas cet objectif.`;
}
export function reportScore(row: { score: number | null; max: number | null }): string {
  return row.score === null || row.max === null ? 'Non noté' : `${row.score} / ${row.max}`;
}
export function criterionStatus(criterion: ReportCriterion): string {
  return { graded: criterion.weak ? 'À travailler' : 'Retour disponible', missing: 'Correction manquante', pending: 'Correction en attente', low_confidence: 'Confiance insuffisante · à confirmer' }[criterion.status];
}
// Practice opens on the skill and level with the exercise type preselected as
// a question-type chip, which the learner can change or clear.
export function remediationUrl(report: ExamReport, section: ReportSection, criterion: ReportCriterion): string {
  return `${viewPaths.practice}?${new URLSearchParams({ skill: section.skill, level: report.targetLevel, type: remediationType(section.skill, criterion.id) })}`;
}

// Existing exercise types; these are practice suggestions, never rubric grading.
export function remediationType(skill: SkillId, criterionId: string): string {
  const id = criterionId.split(':').at(-1);
  if (skill === 'ecrire') {
    if (id === 'spelling' || id === 'lexicon_spelling') return 'spelling';
    if (id === 'grammar' || id === 'tenses') return 'cloze';
    if (id === 'sentences' || id === 'cohesion') return 'word_order';
    return 'writing_prompt';
  }
  if (skill === 'parler') return id === 'pronunciation' ? 'listen_repeat' : 'speaking_prompt';
  return skill === 'ecouter' ? 'listening' : 'reading';
}
