// Public grammar pages (FRA-280): the snapshot shape, the publish gate and the
// display logic shared by the static pages, their routes and their structured data.
// Types live here, not in src/types.ts, while parallel tickets edit that file
// (AGENTS.md); the closeout ticket can move them.

export type GrammarExample = { french: string; english: string };
export type GrammarMistake = { wrong: string; right: string; why: string };
export type GrammarLesson = { id: string; title: string; example: GrammarExample | null };
export type GrammarChoice = { id: string; text: string };
export type GrammarQuestion = { prompt: string; choices: GrammarChoice[]; correct: string };
export type GrammarTopic = {
  /** Curriculum id, e.g. "B1-09". */
  topicId: string;
  level: string;
  /** Position in the level's curriculum order, and how many topics the level has. */
  position: number;
  of: number;
  title: string;
  outcome: string;
  explanation: string;
  examples: GrammarExample[];
  mistakes: GrammarMistake[];
  lessons: GrammarLesson[];
  question: GrammarQuestion | null;
  /** Published lesson version, and the YYYY-MM-DD it first appeared in the snapshot. */
  version: number;
  updated: string;
};
/** Reviewed, published lessons exported from the public concepts API (scripts/export-public-grammar.ts). */
export type GrammarSnapshot = { topics: GrammarTopic[] };

/** Levels with public grammar pages (B1 pilot FRA-280, all levels FRA-281). Each topic still has to pass the gate. */
export const grammarLevels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/** Enough reviewed content for a page of its own; anything less stays unpublished rather than thin. */
export function grammarTopicErrors(topic: GrammarTopic): string[] {
  const errors: string[] = [];
  if (topic.explanation.trim().length < 200) errors.push('explanation under 200 characters');
  if (topic.examples.length < 2) errors.push('fewer than 2 examples');
  if (topic.mistakes.length < 2) errors.push('fewer than 2 common mistakes');
  if (topic.lessons.filter(lesson => lesson.example).length < 2) errors.push('fewer than 2 lessons with an example');
  const question = topic.question;
  if (!question || question.choices.length < 3 || !question.choices.some(choice => choice.id === question.correct)) errors.push('no answerable question');
  return errors;
}

/** Published topics at public levels that pass the gate, in curriculum order. */
export function publishedGrammarTopics(snapshot: GrammarSnapshot, levels: string[] = grammarLevels): GrammarTopic[] {
  return snapshot.topics
    .filter(topic => levels.includes(topic.level) && grammarTopicErrors(topic).length === 0)
    .sort((a, b) => levels.indexOf(a.level) - levels.indexOf(b.level) || a.position - b.position);
}

/** "Hypotheses & Conditions" → "Hypotheses and Conditions". */
export function grammarTitle(topic: GrammarTopic): string {
  return topic.title.replace(/\s*&\s*/g, ' and ').trim();
}

/** "Introduction to Subjunctive" → "introduction-to-subjunctive". */
export function grammarSlug(topic: GrammarTopic): string {
  return grammarTitle(topic).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export const grammarLevelPath = (level: string) => `/grammar/${level.toLowerCase()}`;
export const grammarTopicPath = (topic: GrammarTopic) => `${grammarLevelPath(topic.level)}/${grammarSlug(topic)}`;

/** Where a lesson opens in the app: My path at that topic and subtopic. */
export function grammarLessonHref(topic: GrammarTopic, lesson?: GrammarLesson): string {
  const query = new URLSearchParams({ level: topic.level, topic: topic.topicId });
  if (lesson) query.set('subtopic', lesson.id);
  return `/app/path?${query}`;
}

/** Sentence case for lesson titles stored lower case ("wishes" → "Wishes"). */
export function lessonTitle(lesson: GrammarLesson): string {
  return lesson.title.charAt(0).toUpperCase() + lesson.title.slice(1);
}

/** Cut at a word boundary to fit `limit` characters, ending with an ellipsis when cut. */
export function clip(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:.]+$/, '')}…`;
}

/** The page's meta description: the explanation's opening, ≤ 160 characters. */
export function grammarDescription(topic: GrammarTopic): string {
  return clip(`${grammarTitle(topic)} in French (${topic.level}): ${topic.explanation}`, 160);
}

/** The <title>: ≤ 60 characters, falling back to a shorter form for long topic names. */
export function grammarPageTitle(topic: GrammarTopic): string {
  const full = `${grammarTitle(topic)}: French ${topic.level} grammar | Franco`;
  return full.length <= 60 ? full : clip(`${grammarTitle(topic)} (${topic.level}) | Franco`, 60);
}

/** "Choose the meaning in this context: Il faut que…" → the instruction and the French sentence. */
export function questionParts(question: GrammarQuestion): { instruction: string; french: string | null } {
  const match = question.prompt.match(/^Choose the meaning in this context:\s*(.+)$/);
  return match ? { instruction: 'What does this mean?', french: match[1] } : { instruction: question.prompt, french: null };
}

/** The topics before and after this one in the published list (same level only). */
export function neighbours(topics: GrammarTopic[], topic: GrammarTopic): { previous: GrammarTopic | null; next: GrammarTopic | null } {
  const level = topics.filter(other => other.level === topic.level);
  const index = level.findIndex(other => other.topicId === topic.topicId);
  return { previous: level[index - 1] || null, next: level[index + 1] || null };
}

/** "Introduction to Subjunctive: French B1 grammar": the h1 and the LearningResource name. */
export function grammarHeading(topic: GrammarTopic): string {
  return `${grammarTitle(topic)}: French ${topic.level} grammar`;
}

export type GrammarCrumb = { name: string; path: string };
/** Home → French grammar → level → topic. The visible breadcrumb and BreadcrumbList JSON-LD both use this trail. */
export function grammarCrumbs(level?: string, topic?: GrammarTopic): GrammarCrumb[] {
  return [
    { name: 'Home', path: '/' },
    { name: 'French grammar', path: '/grammar' },
    ...(level ? [{ name: `${level} grammar`, path: grammarLevelPath(level) }] : []),
    ...(topic ? [{ name: grammarTitle(topic), path: grammarTopicPath(topic) }] : []),
  ];
}

export type GrammarLevelGroup = { level: string; topics: GrammarTopic[] };
/** Published topics grouped by level, in level order: the /grammar hub's sections and its ItemList. */
export function grammarLevelGroups(topics: GrammarTopic[]): GrammarLevelGroup[] {
  const groups: GrammarLevelGroup[] = [];
  for (const topic of topics) {
    const group = groups.find(item => item.level === topic.level);
    if (group) group.topics.push(topic);
    else groups.push({ level: topic.level, topics: [topic] });
  }
  return groups;
}
