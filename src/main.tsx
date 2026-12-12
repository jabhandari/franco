import { MockExam } from './views/MockExam.js';
import { ExamReports } from './views/ExamReports';
import React from 'react';
import { createRoot } from 'react-dom/client';
import {
  BookOpen,
  ChartLine,
  ChevronRight,
  Gamepad2,
  GraduationCap,
  Library as LibraryIcon,
  Lock,
  Mail,
  Route,
  Sunrise,
  UserRound,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import './styles.css';
import { authViewFromPath, authPaths, viewFromPath, navigateHref, navigateView, viewPaths } from './routing';
import { ApiError, apiGet, apiPost, getErrorMessage } from './api/client.js';
import type { AuthResponse, LearnerProfile, MeResponse } from './api/client.js';
import type { AuthMode, UserPayload, ViewId } from './types';
import { ThemeProvider, useTheme } from 'next-themes';
import { StreakRewards } from './components/StreakRewards';
import { AppMain, AppNav, AppShell, Button, GameRun, LoadingScreen, PageSkeleton, PronunciationSpikePanel, Text } from './components/ui';
import type { AppNavItem } from './components/ui';
import { NAV_ENTRIES, activeNavId, visibleNavEntries } from './presenters/navigation.presenter';
import type { NavId } from './presenters/navigation.presenter';
import { Today } from './views/Today';
import { Onboarding } from './views/Onboarding';
import { onboardingStage } from './presenters/onboarding.presenter';
import { Session } from './views/Session.js';
import { MyPath } from './views/MyPath';
import { Practice } from './views/Practice';
import { Progress } from './views/Progress.js';
import { Conversation } from './views/Conversation.js';
import { Placement } from './views/Placement.js';
import { ReviewQueue } from './views/ReviewQueue.js';
import { AuthScreen } from './views/Auth';

import { LanguageTools } from './components/LanguageTools';
import { NotebookProvider } from './hooks/useNotebook';
import { Profile } from './views/Profile.js';
import { QuestionTypes } from './views/QuestionTypes.js';
import { Puzzles } from './views/Puzzles.js';
import { Library } from './views/Library';
import { ExamPrep } from './views/ExamPrep';

const Race = React.lazy(() => import('./views/Race.js').then(({ Race: RaceView }) => ({ default: RaceView })));

// next-themes ships its own types, but this repo has no @types/react, so
// `React.PropsWithChildren` in its ThemeProviderProps resolves to nothing
// and the `children` prop is missing from the declared props. Re-declare it
// via module augmentation (not an assertion) so the <ThemeProvider> wrapper
// below typechecks, using the same `React.ReactNode` children type as the
// component library (the repo's no-`unknown` rule forbids an escape hatch
// here). Remove when @types/react lands (migration closeout) —
// PropsWithChildren will supply children then, making this redundant.
declare module 'next-themes' {
  interface ThemeProviderProps {
    children?: React.ReactNode;
  }
}


const TOKEN_KEY = 'franco_auth_token';
const googleCallback=new URLSearchParams(window.location.hash.slice(1));
const returnedCode=googleCallback.get('auth_code');
const returnedState=googleCallback.get('auth_state');
const expectedState=sessionStorage.getItem('franco_oauth_return_state');
const matchesCallback=Boolean(expectedState && returnedState===expectedState);
// Single-use 60s handoff code: only accepted when this tab initiated the
// flow. The URL is scrubbed immediately so the code never lingers in the
// address bar or history; the session token itself never appears in a URL.
const pendingGoogleDialect=matchesCallback ? sessionStorage.getItem('franco_oauth_dialect_variant') : null;
if(matchesCallback) sessionStorage.removeItem('franco_oauth_dialect_variant');
const pendingGoogleCode=matchesCallback && !googleCallback.get('auth_error') ? returnedCode : null;
const googleError=googleCallback.get('auth_error') || (returnedCode && !matchesCallback ? 'google_failed' : null);
if(matchesCallback) sessionStorage.removeItem('franco_oauth_return_state');
if(returnedCode || googleError || returnedState) window.history.replaceState({},'',window.location.pathname+window.location.search);


// FRA-245 navigation: entries and order come from the navigation presenter.
const NAV_ICONS: Record<NavId, LucideIcon> = {
  home: Sunrise, path: Route, practice: BookOpen, library: LibraryIcon, play: Gamepad2, exam: GraduationCap, progress: ChartLine,
};
// Goal-gated entries (Exam prep) follow the learner's saved goal (FRA-268).
function navItemsFor(goal: string | null): AppNavItem[] {
  return visibleNavEntries(NAV_ENTRIES, goal).map(entry => ({
    id: entry.id, label: entry.label, icon: NAV_ICONS[entry.id], href: viewPaths[entry.id], phone: entry.phone,
  }));
}
const NAV_VIEWS: ReadonlySet<string> = new Set<ViewId>([...NAV_ENTRIES.map(entry => entry.id), 'profile']);
function isNavView(id: string): id is NavId | 'profile' { return NAV_VIEWS.has(id); }

function App(): React.JSX.Element {
  const [authView, setAuthMode] = React.useState<AuthMode>(authViewFromPath);
  const [session, setSession] = React.useState<UserPayload | null>(null);
  const [authToken, setAuthToken] = React.useState<string | null>(() => sessionStorage.getItem(TOKEN_KEY));
  const [userData, setUserData] = React.useState<MeResponse | AuthResponse | null>(null);
  const latestAuthToken=React.useRef(authToken);
  const latestMeRequest=React.useRef(0);
  const profileRevision=React.useRef(0);
  const latestSavedProfile=React.useRef<UserPayload|null>(null);
  React.useLayoutEffect(()=>{latestAuthToken.current=authToken;},[authToken]);
  const [view, setView] = React.useState<ViewId>(() => viewFromPath(window.location.pathname));
  React.useLayoutEffect(()=>{
    const examMode=view==='mock-exam';
    document.documentElement.lang=examMode?'fr':'en';
    document.title=examMode?'Franco — Examen blanc':'Franco - French Learning MVP';
  },[view]);
  const [sessionLevel, setSessionLevel] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState<boolean>(Boolean(authToken) || Boolean(pendingGoogleCode));
  const [error, setError] = React.useState<string>(googleError==='google_cancelled' ? 'Google sign-in was cancelled. Please try again or use email.' : googleError==='email_taken' ? 'An account with this email already exists. Please log in with your password instead.' : googleError ? 'Google sign-in could not be completed. Please try again or use email.' : '');
  const { resolvedTheme: theme, setTheme } = useTheme();
  function navigate(nextView: ViewId, replace = false, params?: URLSearchParams): void {
    setView(nextView);
    navigateView(nextView, replace, params);
  }

  React.useEffect(() => {
    const onPopState = () => { setView(viewFromPath(window.location.pathname)); setAuthMode(authViewFromPath()); };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  React.useEffect(() => {
    if (session && [authPaths.login, authPaths.signup].includes(window.location.pathname.replace(/\/$/, ''))) navigate('home', true);
  }, [session, authView]);

  // FRA-57: exchange the single-use Google handoff code for a session token.
  // The session is fetched by the existing [authToken] effect once set.
  React.useEffect(() => {
    if (!pendingGoogleCode) return;
    let active = true;
    setLoading(true);
    apiPost<{token: string}>('/api/auth/google/exchange', { code: pendingGoogleCode, ...(pendingGoogleDialect ? {dialect_variant: pendingGoogleDialect} : {}) })
      .then(({ token }) => {
        if (!active) return;
        sessionStorage.setItem(TOKEN_KEY, token);
        latestAuthToken.current = token;
        setAuthToken(token);
      })
      .catch(() => {
        if (active) setError('Google sign-in could not be completed. Please try again or use email.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  // Page navigation refreshes the shared learner snapshot after any exercise
  // surface records attempts, so Home/Profile never retain pre-practice data.
  React.useEffect(() => {
    if (!authToken || !session) return;
    let cancelled = false;
    const request = ++latestMeRequest.current;
    const revision = profileRevision.current;
    apiGet<MeResponse>('/api/me', authToken).then(payload => {
      if (!cancelled) applyUserSnapshot(payload, request, revision, authToken);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [view, authToken]);

  function applyUserSnapshot(payload:MeResponse,request:number,revision:number,token:string):void {
    if(token!==latestAuthToken.current || request!==latestMeRequest.current) return;
    const savedUser=latestSavedProfile.current;
    const user=revision!==profileRevision.current && savedUser?.id===payload.user.id ? savedUser : payload.user;
    setSession(user);
    setUserData({...payload,user});
    setError('');
  }

  function refreshUserData(): void {
    if (!authToken || authToken!==latestAuthToken.current) return;
    const request=++latestMeRequest.current,revision=profileRevision.current;
    apiGet<MeResponse>('/api/me', authToken)
      .then((payload) => {
        applyUserSnapshot(payload,request,revision,authToken);
      })
      .catch(() => {
        if(authToken!==latestAuthToken.current || request!==latestMeRequest.current) return;
        latestAuthToken.current=null;
        sessionStorage.removeItem(TOKEN_KEY);
        setAuthToken(null);
        setSession(null);
        setUserData(null);
      });
  }

  React.useEffect(() => {
    if (!authToken) return;
    let cancelled = false;
    const request=++latestMeRequest.current,revision=profileRevision.current;
    setLoading(true);
    apiGet<MeResponse>('/api/me', authToken)
      .then((payload) => {
        if (cancelled) return;
        applyUserSnapshot(payload,request,revision,authToken);
      })
      .catch(() => {
        if (cancelled || authToken!==latestAuthToken.current || request!==latestMeRequest.current) return;
        latestAuthToken.current=null;
        sessionStorage.removeItem(TOKEN_KEY);
        setAuthToken(null);
        setSession(null);
        setUserData(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authToken]);


  async function handleAuthSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const email = formData.get('email')?.toString().trim() ?? '';
    const firstName = formData.get('first_name')?.toString().trim() ?? '';
    const lastName = formData.get('last_name')?.toString().trim() ?? '';
    const password = formData.get('password')?.toString() || '';

    setError('');
    if (authView === 'signup' && (!firstName || !lastName)) {
      setError('Please enter your first and last name.');
      return;
    }

    setLoading(true);

    try {
      if (authView === 'signup') {
        await apiPost<{message:string}>('/api/auth/signup', { email, first_name: firstName, last_name: lastName, password, dialect_variant: formData.get('dialect_variant')?.toString() || 'both' });
        setAuthMode('check-email');
        return;
      }
      const payload = await apiPost<AuthResponse>('/api/auth/login', { email, password });
      sessionStorage.setItem(TOKEN_KEY, payload.token);
      latestAuthToken.current=payload.token;
      setAuthToken(payload.token);
      setSession(payload.user);
      setUserData(payload);
      navigate('home', true);
    } catch (requestError) {
      // Type boundary: narrow the unknown catch value before reading it.
      if (requestError instanceof ApiError && ['email_not_verified','verification_email_failed'].includes(requestError.code || '')) setAuthMode('unverified');
      setError(requestError instanceof Error ? getErrorMessage(requestError) : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  // Today's cards link by href. A session started from there runs at the
  // learner's level, as Home's session button did.
  function openHref(href: string): void {
    if (new URL(href, window.location.origin).pathname === viewPaths.session) setSessionLevel(userData?.profile?.current_level || 'A1');
    navigateHref(href);
  }

  function logout(): void {
    latestAuthToken.current=null;latestMeRequest.current++;latestSavedProfile.current=null;profileRevision.current++;
    setSession(null);
    setAuthToken(null);
    setUserData(null);
    sessionStorage.removeItem(TOKEN_KEY);
    setAuthMode('login');
    navigate('home', true);
  }

  function handleProfileSaved(user: UserPayload): void {
    if(!authToken || authToken!==latestAuthToken.current) return;
    latestSavedProfile.current=user;profileRevision.current++;
    setSession(user);
    setUserData((prev) => (prev ? { ...prev, user } : prev));
    const request=++latestMeRequest.current, revision=profileRevision.current;
    apiGet<MeResponse>('/api/me', authToken)
      .then(payload => applyUserSnapshot(payload,request,revision,authToken))
      .catch(() => {});
  }

  // A profile row saved by onboarding or My path's accent picker. In-flight
  // /api/me snapshots predate it, so they are dropped rather than undo it.
  // Guard the originating token like handleProfileSaved: a save started
  // under a previous session must not overwrite the next account's profile
  // (or bump latestMeRequest and discard its pending /api/me read) when its
  // response lands after a logout + sign-in.
  function handleLearnerProfile(profile: LearnerProfile): void {
    if(!authToken || authToken!==latestAuthToken.current) return;
    latestMeRequest.current++;
    setUserData(prev => (prev && !('token' in prev) ? { ...prev, profile } : prev));
  }

  function handlePasswordReset(): void {
    latestAuthToken.current=null;latestMeRequest.current++;
    setSession(null);setAuthToken(null);setUserData(null);
    sessionStorage.removeItem(TOKEN_KEY);
    setAuthMode('login');setError('');
    window.history.replaceState({},'','/app');
  }

  // FRA-292: the streak reward host goes beside every signed-in surface —
  // a race, a mock exam, onboarding and the shell — because a reward event
  // is not replayed: a completion with no host mounted would go unseen.
  const streakRewards = session ? <StreakRewards key={session.id} learnerId={session.id} /> : null;

  if (view === 'race') {
    const code = window.location.pathname.match(/^\/app\/race\/([A-Za-z0-9]{8})\/?$/)?.[1] ?? null;
    return <>{streakRewards}<React.Suspense fallback={<GameRun standalone onBack={() => navigate('play')}><PageSkeleton label="Loading the race…" layout="list" count={2} /></GameRun>}><Race code={code} token={authToken} onExit={() => navigate('play')} /></React.Suspense></>;
  }

  if (view === 'mock-exam') {
    return authToken ? <>{streakRewards}<MockExam token={authToken} onExit={() => navigate('home')} /></> : <AppMain><Text>Veuillez vous reconnecter pour retrouver votre examen. Le chronomètre continue pendant votre absence.</Text><Button onClick={() => navigate('home')}>Revenir à l’accueil</Button></AppMain>;
  }

  if (loading && authToken && !session) {
    return <LoadingScreen />;
  }

  if (!session || ['forgot','reset','verify'].includes(authView)) {
    return <AuthScreen mode={authView} onModeChange={(mode) => {setAuthMode(mode);setError(''); const path = authPaths[mode]; window.history.pushState({},'',path); }} onSubmit={handleAuthSubmit} loading={loading} error={error} onPasswordReset={handlePasswordReset} />;
  }

  // FRA-250: onboarding stands in for the shell until it is done. The login
  // payload (it carries the token) has no profile, so wait for /api/me.
  const learner = userData && !('token' in userData) ? userData : null;
  if (!learner) return <LoadingScreen />;
  if (onboardingStage(learner.profile) !== 'done') {
    return <>{streakRewards}<Onboarding token={authToken} profile={learner.profile} onProfile={handleLearnerProfile} onDone={() => navigate('home', true)} onLogout={logout} /></>;
  }

  return (
    <NotebookProvider key={session.id} userId={session.id} token={authToken}>
    <AppShell>
      <LanguageTools token={authToken} page={view}/>
      {streakRewards}
      <AppNav
        items={navItemsFor(learner.profile?.learning_goal ?? null)}
        activeId={activeNavId(view)}
        onNavigate={id => { if (isNavView(id)) navigate(id); }}
        homeHref={viewPaths.home}
        user={{ name: session.name, level: userData?.profile?.current_level }}
        profileHref={viewPaths.profile}
        profileActive={view === 'profile'}
        theme={theme === 'dark' ? 'dark' : 'light'}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        onLogout={logout}
      />

      <AppMain>
        {view === 'home' && <Today token={authToken} placementPending={userData?.profile?.placement_status === 'not_started'} onNavigate={openHref} />}
        {view === 'path' && <MyPath token={authToken} profile={learner.profile} onProfile={handleLearnerProfile} />}
        {view === 'placement' && <Placement token={authToken} onPlaced={() => refreshUserData()} />}
        {view === 'session' && <Session key={sessionLevel || 'default'} token={authToken} initialLevel={sessionLevel} />}
        {view === 'practice' && <Practice token={authToken} onNavigate={openHref} onLocation={(params, replace) => navigate('practice', replace, params)} />}
        {view === 'exam-reports' && <ExamReports token={authToken} />}
        {view === 'progress' && <Progress token={authToken} onNavigate={openHref} />}
        {view === 'conversation' && <Conversation token={authToken} onNavigate={openHref} />}
        {view === 'review' && <ReviewQueue reviewerName={session.name} />}
        {view === 'profile' && <Profile token={authToken} user={session} profile={learner.profile} onSaved={handleProfileSaved} onProfile={handleLearnerProfile} onNavigate={openHref} onLogout={logout} />}
        {view === 'question-types' && <QuestionTypes token={authToken} />}
        {view === 'play' && <Puzzles token={authToken} onNavigate={openHref} />}
        {view === 'library' && <Library token={authToken} onLocation={params => navigate('library', false, params)} />}
        {view === 'exam' && <ExamPrep token={authToken} goal={learner.profile?.learning_goal ?? null} onNavigate={openHref} onLocation={(params, replace) => navigate('exam', replace, params)} />}
        {view === 'pronunciation-spike' && <PronunciationSpikePanel />}
      </AppMain>
    </AppShell>
    </NotebookProvider>
  );
}

createRoot(document.getElementById('root')).render(
  <ThemeProvider attribute="data-theme" defaultTheme="system" enableSystem storageKey="franco_theme">
    <App />
  </ThemeProvider>
);
