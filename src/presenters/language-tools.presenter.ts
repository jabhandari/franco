// FRA-200 presenter: pure language-tools helpers moved verbatim from
// src/components/ui/LanguageTools.tsx. No JSX, no hooks, no side effects.
import type { TranslationResult } from '../types';

/**
 * The text Pronounce should speak for a translation result.
 * FRA-200: the learner is learning French, so Pronounce always speaks
 * the French side — the original for fr→en, the translation for en→fr.
 * It used to speak result.translation in the target language, which
 * played English for every French lookup.
 */
export function frenchText(result: TranslationResult): string {
  return result.source === 'fr' ? result.text : result.translation;
}
