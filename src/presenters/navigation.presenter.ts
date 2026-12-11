import type { ViewId } from '../types';

// The app's primary navigation (FRA-245). One config for the sidebar and the
// phone tab bar; the shell adds icons and paths.
export type NavId = 'home' | 'path' | 'practice' | 'library' | 'play' | 'exam' | 'progress';

export type NavEntry = {
  id: NavId;
  label: string;
  // Shown in the phone tab bar as well as the sidebar.
  phone: boolean;
  // Shown only to learners with this goal.
  goal?: string;
};

export const NAV_ENTRIES: readonly NavEntry[] = [
  { id: 'home', label: 'Today', phone: true },
  { id: 'path', label: 'My path', phone: true },
  { id: 'practice', label: 'Practice', phone: true },
  { id: 'library', label: 'Library', phone: true },
  { id: 'play', label: 'Play', phone: true },
  { id: 'exam', label: 'Exam prep', phone: false, goal: 'exam' },
  { id: 'progress', label: 'Progress', phone: true },
];

// Entries for this learner. `goal` is the learner's learning goal; null (not
// chosen yet) hides goal-gated entries.
export function visibleNavEntries(entries: readonly NavEntry[], goal: string | null): NavEntry[] {
  return entries.filter(entry => entry.goal === undefined || entry.goal === goal);
}

// The nav entry a view sits under: Conversation is Practice's speaking
// partner, a practice session is Practice, a race is Play. Views outside the
// primary nav (profile, placement, internal pages) highlight nothing.
export function activeNavId(view: ViewId): NavId | null {
  switch (view) {
    case 'home':
    case 'path':
    case 'practice':
    case 'library':
    case 'play':
    case 'exam':
    case 'progress':
      return view;
    case 'conversation':
    case 'session':
      return 'practice';
    case 'race':
      return 'play';
    default:
      return null;
  }
}
