// Unit checks for the language-tools presenter: FRA-200 regression cover.
// Pronounce must always speak the French side, never English, in both
// translation directions and in the diary (DiaryEntry extends
// TranslationResult, so the same helper serves all three Pronounce paths).
import { frenchText } from './language-tools.presenter.ts';
import type { TranslationResult, DiaryEntry } from '../types';

function assert(cond: boolean, message: string): void {
  if (!cond) throw new Error(`FAIL: ${message}`);
  console.log(`ok - ${message}`);
}

const frToEn: TranslationResult = { text: 'bonjour', translation: 'hello', source: 'fr', target: 'en' };
assert(
  frenchText(frToEn) === 'bonjour',
  'frenchText: fr→en returns the French original, not the English translation'
);
assert(
  frenchText(frToEn) !== frToEn.translation,
  'frenchText: fr→en never returns the English side'
);

const enToFr: TranslationResult = { text: 'hello', translation: 'bonjour', source: 'en', target: 'fr' };
assert(
  frenchText(enToFr) === 'bonjour',
  'frenchText: en→fr returns the French translation, not the English original'
);
assert(
  frenchText(enToFr) !== enToFr.text,
  'frenchText: en→fr never returns the English side'
);

const diaryFr: DiaryEntry = { id: '1', saved_at: '2026-10-27', text: 'merci', translation: 'thank you', source: 'fr', target: 'en' };
assert(
  frenchText(diaryFr) === 'merci',
  'frenchText: diary fr→en entry returns the French original'
);

const diaryEn: DiaryEntry = { id: '2', saved_at: '2026-10-27', text: 'thank you', translation: 'merci', source: 'en', target: 'fr' };
assert(
  frenchText(diaryEn) === 'merci',
  'frenchText: diary en→fr entry returns the French translation'
);
