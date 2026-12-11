import type { AuthMode, ViewId } from './types';
import { legacyLearnUrl } from './presenters/learn-route.presenter';

export const authPaths: Record<AuthMode, string> = { login:'/app/login', signup:'/app/signup', forgot:'/app/forgot-password', reset:'/app/reset-password', verify:'/app/verify-email', 'check-email':'/app/signup', unverified:'/app/login' };
export function authViewFromPath(): AuthMode {
  const path = window.location.pathname.replace(/\/$/, '');
  return path === authPaths.signup ? 'signup' : path === authPaths.reset ? 'reset' : path === authPaths.verify ? 'verify' : path === authPaths.forgot ? 'forgot' : 'login';
}

export const viewPaths: Record<ViewId, string> = {
  'mock-exam': '/app/mock-exam',
  'exam-reports': '/app/exam-reports',
  home: '/app',
  path: '/app/path',
  practice: '/app/practice',
  library: '/app/library',
  play: '/app/play',
  exam: '/app/exam',
  progress: '/app/progress',
  profile: '/app/profile',
  placement: '/app/placement',
  session: '/app/session',
  conversation: '/app/conversation',
  review: '/app/review',
  'question-types': '/app/question-types',
  race: '/app/race',
  'pronunciation-spike': '/app/pronunciation-spike',
};
const VIEW_IDS: ViewId[] = ['mock-exam', 'exam-reports', 'home', 'path', 'practice', 'library', 'play', 'exam', 'progress', 'profile', 'placement', 'session', 'conversation', 'review', 'question-types', 'race', 'pronunciation-spike'];

// FRA-245: app paths that moved, and where they live now. public/_redirects
// mirrors this table (scripts/test-routing.mjs checks both). Sub-paths land
// on the new root; the query string is kept, and `tab` picks a Library tab.
export type LegacyAppPath = { from: string; to: ViewId; tab?: string };
export const legacyAppPaths: readonly LegacyAppPath[] = [
  { from: '/app/learn', to: 'path' },
  { from: '/app/puzzles', to: 'play' },
  { from: '/app/stories', to: 'library', tab: 'stories' },
  { from: '/app/words', to: 'library', tab: 'words' },
];

// Where an old app URL lives now, or null when the path didn't move.
export function legacyAppTarget(pathname: string, search: string): string | null {
  const path = pathname.replace(/\/$/, '');
  if (path === '/app/content') return legacyLearnUrl(search);
  const rule = legacyAppPaths.find(({ from }) => path === from || path.startsWith(`${from}/`));
  if (!rule) return null;
  const query = new URLSearchParams(search);
  if (rule.tab) query.set('tab', rule.tab);
  return `${viewPaths[rule.to]}${query.size ? `?${query}` : ''}`;
}

export function viewFromPath(pathname: string): ViewId {
  const target = legacyAppTarget(pathname, window.location.search);
  // Replace, not push: Back skips the old URL instead of bouncing on it.
  if (target) window.history.replaceState({}, '', target);
  const path = target ? target.split('?')[0] : pathname;
  for (const id of VIEW_IDS) {
    const viewPath = viewPaths[id];
    if (viewPath === path || (viewPath !== '/app' && path.startsWith(`${viewPath}/`))) return id;
  }
  return 'home';
}

export function navigateView(nextView: ViewId, replace = false, params?: URLSearchParams): void {
  window.history[replace ? 'replaceState' : 'pushState']({}, '', `${viewPaths[nextView]}${params?.size ? `?${params}` : ''}`);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

// Navigate to an app href (path and query) without a reload, as the
// browser's Back would: the app shell picks the view from the new path.
export function navigateHref(href: string): void {
  window.history.pushState({}, '', href);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

// Deep-link params (FRA-254): Today's links carry them. A missing or
// invalid value reads as null, so the screen opens as it normally would.
export function queryCount(search: string, name: string): number | null {
  const raw = new URLSearchParams(search).get(name);
  return raw !== null && /^\d{1,15}$/.test(raw) ? Number(raw) : null;
}

// Drop a deep-link param once the learner leaves what it opened, so a
// reload doesn't reopen it. Replace, not push: no extra history entry.
export function dropQueryParam(name: string): void {
  const query = new URLSearchParams(window.location.search);
  if (!query.has(name)) return;
  query.delete(name);
  window.history.replaceState({}, '', `${window.location.pathname}${query.size ? `?${query}` : ''}`);
}
