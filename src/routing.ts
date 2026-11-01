import type { AuthMode, ViewId } from './types';
import { legacyLearnUrl } from './presenters/learn-route.presenter';

export const authPaths: Record<AuthMode, string> = { login:'/app/login', signup:'/app/signup', forgot:'/app/forgot-password', reset:'/app/reset-password', verify:'/app/verify-email', 'check-email':'/app/signup', unverified:'/app/login' };
export function authViewFromPath(): AuthMode {
  const path = window.location.pathname.replace(/\/$/, '');
  return path === authPaths.signup ? 'signup' : path === authPaths.reset ? 'reset' : path === authPaths.verify ? 'verify' : path === authPaths.forgot ? 'forgot' : 'login';
}

export const viewPaths: Record<ViewId, string> = {
  home: '/app',
  practice: '/app/practice',
  learn: '/app/learn',
  placement: '/app/placement',
  session: '/app/session',
  past: '/app/past-questions',
  progress: '/app/progress',
  conversation: '/app/conversation',
  review: '/app/review',
  profile: '/app/profile',
  'question-types': '/app/question-types',
  puzzles: '/app/puzzles',
  stories: '/app/stories',
  race: '/app/race',
  'pronunciation-spike': '/app/pronunciation-spike',
  words: '/app/words',
};
const VIEW_IDS: ViewId[] = ['practice', 'home', 'learn', 'placement', 'session', 'past', 'progress', 'conversation', 'review', 'profile', 'question-types', 'puzzles', 'stories', 'race', 'pronunciation-spike', 'words'];

export function viewFromPath(pathname: string): ViewId {
  if(pathname.replace(/\/$/, '')==='/app/content'){window.history.replaceState({},'',legacyLearnUrl(window.location.search));return 'learn';}
  for (const id of VIEW_IDS) {
    const path = viewPaths[id];
    if (path === pathname || (path !== '/app' && pathname.startsWith(`${path}/`))) return id;
  }
  return 'home';
}

export function navigateView(nextView: ViewId, replace = false, params?: URLSearchParams): void {
  window.history[replace ? 'replaceState' : 'pushState']({}, '', `${viewPaths[nextView]}${params?.size ? `?${params}` : ''}`);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
