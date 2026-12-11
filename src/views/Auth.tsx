import React from 'react';
import { apiGet, apiPost, getErrorMessage, startGoogleSignIn } from '../api/client';
import {
  AuthLayout, Box, Button, DialectPicker, Divider, ErrorMessage, Field, FieldRow, GoogleButton, PageHeader,
  SegmentedControl, SuccessMessage, Text,
} from '../components/ui';
import type { SegmentOption } from '../components/ui';
import { AUTH_WORD_LEVEL, FALLBACK_WORD_OF_DAY, wordOfTheDay } from '../presenters/daily-words.presenter';
import type { BankWord, WordOfDayView } from '../presenters/daily-words.presenter';
import type { AuthMode, DialectVariant } from '../types';

type AuthScreenProps = {mode:AuthMode;onModeChange:(mode:AuthMode)=>void;onSubmit:(event:React.FormEvent<HTMLFormElement>)=>void;loading:boolean;error:string;onPasswordReset:()=>void};
type EntryMode = 'signup' | 'login';
type VocabWordsResponse = { level: string; words: BankWord[] };

const linkToken = new URLSearchParams(window.location.search).get('token');
if (linkToken && ['/app/verify-email','/app/reset-password'].includes(window.location.pathname.replace(/\/$/, ''))) window.history.replaceState({},'',window.location.pathname);

const ENTRY_OPTIONS: SegmentOption<EntryMode>[] = [{ value: 'signup', label: 'Sign up' }, { value: 'login', label: 'Log in' }];
const ASIDE_LINE = 'One clear plan, whether you’re aiming for NCLC 7 or your first conversation in French.';
const HEADINGS: Record<AuthMode, { title: string; lede: string }> = {
  signup: { title: 'Start learning, free', lede: 'Create your account. It takes under a minute.' },
  login: { title: 'Bon retour !', lede: 'Welcome back. Your plan for today is waiting.' },
  forgot: { title: 'Reset your password', lede: 'We’ll email you a secure link if the address has an account.' },
  reset: { title: 'Choose a new password', lede: 'At least 8 characters.' },
  verify: { title: 'Verify your email', lede: 'Confirming your email address.' },
  'check-email': { title: 'Check your email', lede: 'We sent you a link to confirm your address. Open it, then log in.' },
  unverified: { title: 'Verify your email to continue', lede: 'Confirm your address first. We can send the link again.' },
};

// "YYYY-MM-DD" in the visitor's own time zone.
function localDate(): string {
  return new Date().toLocaleDateString('en-CA');
}

// FRA-271: sign up and log in on one page (FRA-250 onboarding follows the
// first log-in), plus forgot, reset, verify and the check-email states.
export function AuthScreen({mode,onModeChange,onSubmit,loading,error,onPasswordReset}:AuthScreenProps) {
  const signup=mode==='signup';
  const entry=mode==='login'||signup;
  const [dialectVariant,setDialectVariant]=React.useState<DialectVariant>('both');
  const [email,setEmail]=React.useState('');
  const [password,setPassword]=React.useState('');
  const [confirm,setConfirm]=React.useState('');
  const [localError,setLocalError]=React.useState('');
  const [notice,setNotice]=React.useState('');
  const [working,setWorking]=React.useState(false);
  const [googleLoading,setGoogleLoading]=React.useState(false);
  const [word,setWord]=React.useState<WordOfDayView>(FALLBACK_WORD_OF_DAY);
  const switchMode=(next:AuthMode)=>{setLocalError('');setNotice('');onModeChange(next);};

  // The "Mot du jour" comes from the published word bank; the board's word
  // stays if the bank can't be reached.
  React.useEffect(()=>{
    let active=true;
    apiGet<VocabWordsResponse>(`/api/content/v1/vocab-words?level=${AUTH_WORD_LEVEL}`)
      .then(result=>{if(active && Array.isArray(result.words)) setWord(wordOfTheDay(result.words,localDate()));})
      .catch(()=>{});
    return ()=>{active=false;};
  },[]);

  React.useEffect(()=>{
    if(mode!=='verify') return;
    if(!linkToken) {setLocalError('This verification link is invalid or expired.');return;}
    let active=true;
    setWorking(true);
    apiPost<{message:string}>('/api/auth/verify-email',{token:linkToken})
      .then(result=>{if(active) setNotice(result.message);})
      .catch(failure=>{if(active) setLocalError(getErrorMessage(failure));})
      .finally(()=>{if(active) setWorking(false);});
    return ()=>{active=false;};
  },[mode]);

  function submit(event:React.FormEvent<HTMLFormElement>) {
    setLocalError('');setNotice('');
    if(signup && password.length<8) {
      event.preventDefault();setLocalError('Choose a password with at least 8 characters.');return;
    }
    onSubmit(event);
  }
  async function secondarySubmit(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();setLocalError('');setNotice('');
    if(mode==='reset' && password!==confirm) {setLocalError('Your passwords do not match.');return;}
    setWorking(true);
    try {
      if(mode==='forgot' || mode==='unverified' || mode==='check-email') {
        const path=mode==='forgot'?'/api/auth/forgot-password':'/api/auth/resend-verification';
        const result=await apiPost<{message:string}>(path,{email});setNotice(result.message);
      } else if(mode==='reset') {
        const result=await apiPost<{message:string}>('/api/auth/reset-password',{token:linkToken,password});
        setPassword('');setConfirm('');setNotice(result.message);onPasswordReset();
      }
    } catch(failure) {setLocalError(getErrorMessage(failure));}
    finally {setWorking(false);}
  }
  async function google() {
    setLocalError('');setGoogleLoading(true);
    try {
      const status=await apiGet<{available:boolean}>('/api/auth/google/status');
      if(status.available) startGoogleSignIn(signup ? dialectVariant : undefined);
      else setLocalError('Google sign-in is not available yet. Please use email and password.');
    } catch {setLocalError('Google sign-in is not available yet. Please use email and password.');}
    finally {setGoogleLoading(false);}
  }

  const verified=mode==='verify' && Boolean(notice);
  const heading=verified ? { title: 'Email verified', lede: 'Your address is confirmed. You can now log in.' }
    : mode==='verify' && localError ? { title: HEADINGS.verify.title, lede: 'We could not confirm your email address.' }
    : HEADINGS[mode];
  const shownError=localError || (!notice ? error : '');

  return <AuthLayout word={word} line={ASIDE_LINE}>
    {entry && <SegmentedControl label="Account" options={ENTRY_OPTIONS} value={signup ? 'signup' : 'login'} onChange={next=>switchMode(next)} disabled={loading}/>}
    <PageHeader variant="v2" title={heading.title} lede={heading.lede} titleLang={mode==='login' ? 'fr' : undefined}/>
    {mode==='login' && notice && <SuccessMessage message={notice}/>}

    {entry && <>
      <GoogleButton label="Continue with Google" onClick={google} disabled={loading} loading={googleLoading}/>
      <Divider label="or with email"/>
      <Box as="form" display="flex" direction="column" gap="md" onSubmit={submit}>
        {signup && <FieldRow>
          <Field variant="v2" label="First name" name="first_name" autoComplete="given-name" required/>
          <Field variant="v2" label="Last name" name="last_name" autoComplete="family-name" required/>
        </FieldRow>}
        <Field variant="v2" label="Email" name="email" type="email" value={email} onChange={event=>setEmail(event.target.value)} autoComplete="email" required/>
        <Field
          variant="v2" label="Password" name="password" type="password" value={password} onChange={event=>setPassword(event.target.value)}
          autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 8 : undefined} required
          hint={signup ? 'At least 8 characters.' : undefined}
          action={signup ? undefined : <Button variant="link" size="sm" onClick={()=>switchMode('forgot')}>Forgot password?</Button>}
        />
        {signup && <DialectPicker label="Which French do you want to hear?" hint="" value={dialectVariant} onChange={setDialectVariant} disabled={loading || googleLoading}/>}
        {shownError && <ErrorMessage message={shownError}/>}
        <Button variant="solid" wide type="submit" loading={loading}>{loading ? 'Connecting…' : signup ? 'Create my account' : 'Log in'}</Button>
      </Box>
      {signup && <Text variant="note">Next, you’ll pick your goal and level.</Text>}
    </>}

    {(mode==='forgot'||mode==='unverified'||mode==='check-email'||mode==='reset') && <Box as="form" display="flex" direction="column" gap="md" onSubmit={secondarySubmit}>
      {mode!=='reset' && <Field variant="v2" label="Email" type="email" value={email} onChange={event=>setEmail(event.target.value)} autoComplete="email" required/>}
      {mode==='reset' && <>
        <Field variant="v2" label="New password" type="password" value={password} onChange={event=>setPassword(event.target.value)} autoComplete="new-password" minLength={8} required/>
        <Field variant="v2" label="Confirm new password" type="password" value={confirm} onChange={event=>setConfirm(event.target.value)} autoComplete="new-password" minLength={8} required/>
      </>}
      {notice && <SuccessMessage message={notice}/>}
      {shownError && <ErrorMessage message={shownError}/>}
      {mode==='reset' && localError.includes('invalid or expired') && <Button variant="link" size="sm" onClick={()=>switchMode('forgot')}>Request a new reset link</Button>}
      <Button variant="solid" wide type="submit" loading={working} disabled={mode==='reset' && !linkToken}>{working?'Please wait…':mode==='reset'?'Reset password':mode==='forgot'?'Send reset link':'Resend verification email'}</Button>
    </Box>}

    {mode==='verify' && notice && <SuccessMessage message={notice}/>}
    {mode==='verify' && working && <Text variant="muted" role="status">Verifying…</Text>}
    {mode==='verify' && localError && <ErrorMessage message={localError}/>}
    {!entry && <Button variant="link" size="sm" onClick={()=>switchMode('login')}>Back to log in</Button>}
  </AuthLayout>;
}
