import React from 'react';
import { LogOut } from 'lucide-react';
import { useTheme } from 'next-themes';
import {
  apiPost, saveProfile, type ChangePasswordRequest, type ChangePasswordResponse, type LearnerProfile, type UpdateProfileRequest,
  type UpdateProfileResponse,
} from '../api/client';
import { GoalChoices } from '../components/GoalChoices';
import { Box, Button, DialectPicker, Field, PageHeader, SegmentedControl, SettingRow, SettingsSection } from '../components/ui';
import { getErrorMessage } from '../presenters/format.presenter';
import { draftFromProfile, draftReady, goalRequest, type GoalDraft } from '../presenters/onboarding.presenter';
import {
  EMPTY_PASSWORD, MINUTES_OPTIONS, THEME_OPTIONS, goalValue, headerLede, levelValue, minutesChoice, minutesFromChoice,
  minutesValue, nameError, passwordDraftError, passwordValue, themeChoice, type MinutesChoice, type PasswordDraft,
} from '../presenters/profile.presenter';
import { viewPaths } from '../routing';
import type { DialectVariant, UserPayload } from '../types';

export type ProfileProps = {
  token: string | null;
  user: UserPayload;
  profile: LearnerProfile | null;
  // Saved names, so the shell's sidebar and header update.
  onSaved: (user: UserPayload) => void;
  // A saved profile row: Today's mode and the Exam prep nav item follow the goal.
  onProfile: (profile: LearnerProfile) => void;
  onNavigate: (href: string) => void;
  onLogout: () => void;
  key?: React.Key;
};

type RowKey = 'goal' | 'minutes' | 'accent' | 'name' | 'password';
type RowState = { status: string; error: string };
const IDLE: RowState = { status: '', error: '' };
const errorText = (error: Error | null, fallback: string) => (error ? getErrorMessage(error) : fallback);

// FRA-268: Profile is settings. Your learning (goal, level, daily time,
// accent), account (name, password) and appearance. Progress lives on the
// Progress page. Each setting saves on its own and reports it on its row.
export function Profile({ token, user, profile, onSaved, onProfile, onNavigate, onLogout }: ProfileProps) {
  const { theme, setTheme } = useTheme();
  const [rows, setRows] = React.useState<Partial<Record<RowKey, RowState>>>({});
  const latest = React.useRef<Partial<Record<RowKey, number>>>({});
  const row = (key: RowKey) => rows[key] ?? IDLE;
  const setRow = (key: RowKey, state: RowState) => setRows(current => ({ ...current, [key]: state }));

  const [goalOpen, setGoalOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<GoalDraft>(() => draftFromProfile(profile));
  const [pendingMinutes, setPendingMinutes] = React.useState<MinutesChoice | null>(null);
  const [pendingAccent, setPendingAccent] = React.useState<DialectVariant | null>(null);
  const [firstName, setFirstName] = React.useState(user.first_name ?? '');
  const [lastName, setLastName] = React.useState(user.last_name ?? '');
  const [passwordOpen, setPasswordOpen] = React.useState(false);
  const [password, setPassword] = React.useState<PasswordDraft>(EMPTY_PASSWORD);

  // One POST /api/me/profile per change, serialized with every other
  // profile save (client saveProfile): each response carries the full row,
  // so an older snapshot landing last would overwrite a newer change.
  // Only the latest request of a row reports, so a slow earlier save
  // never overwrites a newer choice on the same row.
  async function saveRow(key: RowKey, body: UpdateProfileRequest): Promise<UpdateProfileResponse | null> {
    if (!token) return null;
    const request = (latest.current[key] ?? 0) + 1;
    latest.current[key] = request;
    setRow(key, { status: 'Saving…', error: '' });
    try {
      const saved = await saveProfile(body, token);
      if (latest.current[key] !== request) return null;
      if (saved.profile) onProfile(saved.profile);
      setRow(key, { status: 'Saved', error: '' });
      return saved;
    } catch (error) {
      if (latest.current[key] === request) setRow(key, { status: '', error: errorText(error instanceof Error ? error : null, 'Could not save. Please try again.') });
      return null;
    }
  }

  function openGoal() {
    setDraft(draftFromProfile(profile));
    setRow('goal', IDLE);
    setGoalOpen(true);
  }
  async function saveGoal() {
    const body = goalRequest(draft);
    if (!body) return;
    if (await saveRow('goal', body)) setGoalOpen(false);
  }
  async function chooseMinutes(choice: MinutesChoice) {
    setPendingMinutes(choice);
    await saveRow('minutes', { daily_minutes: minutesFromChoice(choice) });
    setPendingMinutes(current => (current === choice ? null : current));
  }
  async function chooseAccent(accent: DialectVariant) {
    setPendingAccent(accent);
    await saveRow('accent', { dialect_variant: accent });
    setPendingAccent(current => (current === accent ? null : current));
  }
  async function saveName(event: React.FormEvent) {
    event.preventDefault();
    const invalid = nameError(firstName, lastName);
    if (invalid) { setRow('name', { status: '', error: invalid }); return; }
    const saved = await saveRow('name', { first_name: firstName.trim(), last_name: lastName.trim() });
    if (!saved) return;
    setFirstName(saved.user.first_name ?? '');
    setLastName(saved.user.last_name ?? '');
    onSaved(saved.user);
  }
  async function savePassword(event: React.FormEvent) {
    event.preventDefault();
    const invalid = passwordDraftError(password);
    if (invalid) { setRow('password', { status: '', error: invalid }); return; }
    if (!token) return;
    setRow('password', { status: 'Saving…', error: '' });
    const body: ChangePasswordRequest = { current_password: password.current, new_password: password.next };
    try {
      const changed = await apiPost<ChangePasswordResponse>('/api/me/password', body, token);
      setPassword(EMPTY_PASSWORD);
      setPasswordOpen(false);
      setRow('password', { status: changed.message, error: '' });
    } catch (error) {
      setRow('password', { status: '', error: errorText(error instanceof Error ? error : null, 'Could not change your password. Please try again.') });
    }
  }
  const editPassword = (field: keyof PasswordDraft) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setPassword(current => ({ ...current, [field]: event.target.value }));
    setRow('password', IDLE);
  };

  const saving = (key: RowKey) => row(key).status === 'Saving…';
  return (
    <Box as="section" direction="column" gap="lg" aria-label="Profile">
      <PageHeader variant="v2" avatar={user.name} title={user.name || 'Your profile'} lede={headerLede(user, profile)} />

      <SettingsSection title="Your learning" description="What Today plans for you, and how it sounds.">
        <SettingRow
          label="Goal"
          value={goalValue(profile)}
          control={goalOpen ? null : <Button variant="secondary" size="sm" onClick={openGoal}>Change</Button>}
          status={goalOpen ? '' : row('goal').status}
          error={row('goal').error}
        >
          {goalOpen ? (
            <Box direction="column" gap="md">
              <GoalChoices draft={draft} onDraft={next => { setDraft(next); setRow('goal', IDLE); }} disabled={saving('goal')} />
              <Box direction="row" gap="sm" align="center" wrap>
                <Button variant="solid" disabled={!draftReady(draft) || saving('goal')} onClick={() => void saveGoal()}>Save goal</Button>
                <Button variant="ghost" disabled={saving('goal')} onClick={() => { setGoalOpen(false); setRow('goal', IDLE); }}>Cancel</Button>
              </Box>
            </Box>
          ) : null}
        </SettingRow>
        <SettingRow
          label="Level"
          value={levelValue(profile)}
          control={<Button variant="secondary" size="sm" onClick={() => onNavigate(viewPaths.placement)}>Retake placement</Button>}
        />
        <SettingRow
          label="Daily time"
          value={minutesValue(profile)}
          control={(
            <SegmentedControl
              label="Daily time"
              size="sm"
              options={MINUTES_OPTIONS}
              value={pendingMinutes ?? minutesChoice(profile?.daily_minutes)}
              onChange={choice => void chooseMinutes(choice)}
            />
          )}
          status={row('minutes').status}
          error={row('minutes').error}
        />
        <SettingRow
          label="Accent"
          value="Shared French is always included. Your progress stays together."
          control={<DialectPicker bare label="Accent" value={pendingAccent ?? profile?.dialect_variant ?? 'both'} onChange={accent => void chooseAccent(accent)} />}
          status={row('accent').status}
          error={row('accent').error}
        />
      </SettingsSection>

      <SettingsSection title="Account">
        <SettingRow label="Email" value={user.email} />
        <SettingRow label="Name" status={row('name').status} error={row('name').error}>
          <Box as="form" direction="column" gap="md" onSubmit={saveName}>
            <Box direction="row" gap="md" wrap>
              <Field variant="v2" label="First name" name="first_name" value={firstName} autoComplete="given-name" required
                onChange={event => { setFirstName(event.target.value); setRow('name', IDLE); }} />
              <Field variant="v2" label="Last name" name="last_name" value={lastName} autoComplete="family-name" required
                onChange={event => { setLastName(event.target.value); setRow('name', IDLE); }} />
            </Box>
            <Box direction="row" gap="sm"><Button variant="solid" type="submit" disabled={saving('name')}>Save name</Button></Box>
          </Box>
        </SettingRow>
        <SettingRow
          label="Password"
          value={passwordValue(user)}
          control={user.has_password && !passwordOpen
            ? <Button variant="secondary" size="sm" onClick={() => { setPasswordOpen(true); setRow('password', IDLE); }}>Change password</Button>
            : null}
          status={row('password').status}
          error={row('password').error}
        >
          {passwordOpen ? (
            <Box as="form" direction="column" gap="md" onSubmit={savePassword}>
              <Field variant="v2" type="password" label="Current password" name="current_password" value={password.current}
                autoComplete="current-password" required onChange={editPassword('current')} />
              <Box direction="row" gap="md" wrap>
                <Field variant="v2" type="password" label="New password" name="new_password" value={password.next}
                  autoComplete="new-password" minLength={8} required onChange={editPassword('next')} />
                <Field variant="v2" type="password" label="Repeat new password" name="confirm_password" value={password.confirm}
                  autoComplete="new-password" minLength={8} required onChange={editPassword('confirm')} />
              </Box>
              <Box direction="row" gap="sm" align="center" wrap>
                <Button variant="solid" type="submit" disabled={saving('password')}>Save password</Button>
                <Button variant="ghost" disabled={saving('password')} onClick={() => { setPasswordOpen(false); setPassword(EMPTY_PASSWORD); setRow('password', IDLE); }}>Cancel</Button>
              </Box>
            </Box>
          ) : null}
        </SettingRow>
      </SettingsSection>

      <SettingsSection title="Appearance">
        <SettingRow
          label="Theme"
          value="Match device follows your system setting."
          control={<SegmentedControl label="Theme" size="sm" options={THEME_OPTIONS} value={themeChoice(theme)} onChange={setTheme} />}
        />
      </SettingsSection>

      <Box>
        <Button variant="ghost" icon={LogOut} onClick={onLogout}>Log out</Button>
      </Box>
    </Box>
  );
}
