// FRA-286 presenter: the speaking partner as a conversation. Pure functions
// only: no JSX, no hooks, no DOM. Who the partner is for each situation,
// what the composer says, and how the side panel counts.
import { CONVERSATION_SITUATIONS } from '../../shared/conversation-situations.js';
import { CONVERSATION_PARTNERS } from '../../shared/conversation-partners.js';

export type ConversationPartner = {
  name: string;
  // The avatar letter.
  initial: string;
  role: string;
  // The situation in a few words, for the header.
  situation: string;
  // The partner's opening line, in French with its English.
  opener: { french: string; english: string };
};

// One partner per situation, shared with the server (FRA-287), which plays the
// same partner when it writes the replies.
const PARTNERS: readonly ConversationPartner[] = CONVERSATION_PARTNERS;

/** The partner for a scenario pick; any whole number works, negatives included. */
export function conversationPartner(pick: number): ConversationPartner {
  const count = Math.min(PARTNERS.length, CONVERSATION_SITUATIONS.length);
  const index = ((Math.trunc(pick) % count) + count) % count;
  return PARTNERS[index];
}

/** "Your friend in Lyon · Plan a weekend together · B1"; the level is left off when unknown. */
export function partnerMeta(partner: ConversationPartner, level: string | null): string {
  return [partner.role, partner.situation, level].filter(Boolean).join(' · ');
}

/** Time spoken: "45 s", "1 min 20 s", "2 min". */
export function spokenLabel(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  if (!minutes) return `${rest} s`;
  return rest ? `${minutes} min ${rest} s` : `${minutes} min`;
}

export type ComposerPhase = 'idle' | 'requesting' | 'recording' | 'ready' | 'uploading';

/** The composer's status line, read out as it changes. */
export function composerStatus(phase: ComposerPhase, sending: boolean, partnerName: string, elapsed: number, replying = false): string {
  if (phase === 'requesting') return 'Waiting for the microphone…';
  if (phase === 'recording') return `Recording · ${spokenLabel(elapsed)}. Tap again to send.`;
  if (sending) return 'Listening to what you said…';
  if (replying) return `${partnerName} is replying…`;
  return `Your turn: answer ${partnerName}.`;
}

type Goal = { id: string; title: string };
type GoalFeedback = { what_went_well: readonly { point: string; quote: string }[] };

/** The goals a turn's feedback praises by name: their ids, in goal order. */
export function goalsUsed(goals: readonly Goal[], feedback: GoalFeedback | null): string[] {
  if (!feedback) return [];
  const praise = feedback.what_went_well.map(row => `${row.point} ${row.quote}`.toLowerCase());
  return goals.filter(goal => goal.title.trim() && praise.some(text => text.includes(goal.title.trim().toLowerCase()))).map(goal => goal.id);
}

/** "Used: Make an invitation, Give a reason". */
export function usedLabel(goals: readonly Goal[], ids: readonly string[]): string | null {
  const titles = goals.filter(goal => ids.includes(goal.id)).map(goal => goal.title);
  return titles.length ? `Used: ${titles.join(', ')}` : null;
}

// FRA-288: the review after the chat.

// The opener is the same every time; the replies are this conversation's own.
type PartnerLine = { french: string; english?: string | null; opener?: boolean };
export type KeptPhrase = { french: string; english: string | null };
type PhraseCue = { title: string; text?: string; hint?: { sentence?: string } | null };

// Common words that say nothing about a concept.
const STOP_WORDS = new Set(['avec', 'dans', 'pour', 'vous', 'nous', 'elle', 'elles', 'sont', 'cette', 'mais', 'plus', 'tres', 'tout', 'fait', 'etre', 'avoir', 'quoi', 'quel', 'quelle', 'your', 'with', 'that', 'this', 'from']);
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr');
const wordsOf = (text: string) => fold(text).match(/\p{L}+/gu) ?? [];

/**
 * Up to `max` of the partner's short sentences (2 to 10 words) worth keeping,
 * in the order they were said. First those that share words with the
 * scenario's concepts, then the replies' sentences of three words or more
 * over interjections ("Super idée !"); the opener only fills in. A line
 * kept whole keeps its English.
 */
export function phrasesWorthKeeping(lines: readonly PartnerLine[], targets: readonly PhraseCue[], max = 3): KeptPhrase[] {
  const cues = new Set(targets
    .flatMap(target => wordsOf(`${target.title} ${target.text ?? ''} ${target.hint?.sentence ?? ''}`))
    .filter(word => word.length >= 4 && !STOP_WORDS.has(word)));
  const seen = new Set<string>();
  const found: { phrase: KeptPhrase; score: number; order: number }[] = [];
  for (const line of lines) {
    const sentences = line.french.trim().split(/(?<=[.!?…])\s+/u).map(sentence => sentence.trim()).filter(Boolean);
    for (const sentence of sentences) {
      const words = wordsOf(sentence);
      const key = words.join(' ');
      if (words.length < 2 || words.length > 10 || seen.has(key)) continue;
      seen.add(key);
      found.push({
        phrase: { french: sentence, english: sentences.length === 1 ? line.english ?? null : null },
        score: words.filter(word => cues.has(word)).length * 10 + (line.opener ? 0 : 2) + (words.length >= 3 ? 1 : 0),
        order: found.length,
      });
    }
  }
  return found
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, Math.max(0, max))
    .sort((a, b) => a.order - b.order)
    .map(entry => entry.phrase);
}

/** The learner's turns as one answer for feedback: the most recent turns that fit `max` characters, oldest first. */
export function reviewAnswer(texts: readonly string[], max = 3000): string {
  const kept: string[] = [];
  let total = 0;
  for (const text of [...texts].reverse()) {
    const said = text.trim();
    if (!said) continue;
    if (kept.length && total + said.length + 2 > max) break;
    kept.unshift(said.slice(0, max));
    total += said.length + 2;
  }
  return kept.join('\n\n');
}

/** "1 turn", "6 turns". */
export function turnsLabel(count: number): string {
  return count === 1 ? '1 turn' : `${count} turns`;
}
