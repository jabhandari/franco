import React from 'react';
import QRCode from 'qrcode';
import { ArrowRight, Check, CheckCircle2, Clock3, Copy, Heart, LockKeyhole, QrCode, RotateCcw, Share2, Sparkles, Trophy, Users } from 'lucide-react';
import {
  AudioPlayer, Box, Button, Callout, CardGrid, ChipGroup, EmptyState, ErrorMessage, ExerciseShell, Feedback, Field, GameIntro, GameResult, GameRun,
  GlossList, LivesLeft, OptionList, PageHeader, PageSkeleton, Panel, RaceInviteCode, RaceLineup, RaceStandings, SectionHeader, SettingRow,
  SettingsSection, SplitLayout, StatTile, Tag, Text, WordBank,
} from '../components/ui';
import type { GameFact, RaceSeat, RaceStanding, TagTone } from '../components/ui';
import { useRaceRealtime } from '../hooks/useRaceRealtime';
import { ApiError, apiRequest } from '../api/client.js';
import { canStartWithSavedRules, createRaceConfigSaver } from '../race/configSaver';

type RaceConfig = {
  source: 'lesson_exercises';
  level: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
  question_count: number;
  lives: 1 | 3 | 5 | null;
  timer_seconds: number | null;
};
type RaceRoom = {
  code: string;
  status: 'lobby' | 'live' | 'finished' | 'expired';
  config: RaceConfig;
  started_at: string | null;
  ends_at: string | null;
  expires_at: string;
  server_now: string;
  winner_seat?: number | 'tie' | null;
  winner_seats?: number[];
};
type RacePlayer = {
  seat: number | string;
  display_name: string;
  current_index: number;
  correct_count: number;
  lives_left: number | null;
  finished_at: string | null;
  final_score: number | null;
  review?: RaceReview[];
};
type RaceQuestion = {
  id: string;
  kind: 'choice' | 'word_order';
  prompt: string;
  context?: string | null;
  level?: string;
  audio_url?: string | null;
  choices?: { id: string; text: string }[];
  tokens?: { id: string; text: string }[];
};
type RaceReview = {
  question_id: string;
  prompt: string;
  correct: boolean;
  answer?: string | null;
  reveal?: string | null;
};
type RaceState = {
  room: RaceRoom;
  me?: RacePlayer | null;
  opponent?: RacePlayer | null;
  players?: RacePlayer[];
  you?: RacePlayer | null;
  question?: RaceQuestion | null;
  review?: RaceReview[];
  player_token?: string;
};
type RaceAnswer = RaceState & { correct?: boolean; reveal?: string | null; selected?: string | null };
type Props = { code: string | null; token: string | null; onExit: () => void };
type Answered = { correct: boolean; reveal: string; question: RaceQuestion; selected: string };
type HostedRoom = {
  code: string;
  status: 'lobby' | 'live';
  created_at: string;
  expires_at: string;
  config: RaceConfig;
  player_count: number;
};

const DEFAULT_CONFIG: RaceConfig = { source: 'lesson_exercises', level: 'A1', question_count: 10, lives: 3, timer_seconds: 300 };
const LEVELS: RaceConfig['level'][] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const SOURCES: { id: RaceConfig['source']; label: string }[] = [{ id: 'lesson_exercises', label: 'Lesson exercises' }];
const LIFE_OPTIONS: RaceConfig['lives'][] = [1, 3, 5, null];
const TIME_OPTIONS: { seconds: number | null; label: string }[] = [{ seconds: 180, label: '3 min' }, { seconds: 300, label: '5 min' }, { seconds: null, label: 'No limit' }];
const livesValue = (lives: RaceConfig['lives']) => lives === null ? 'unlimited' : String(lives);
const timerValue = (seconds: number | null) => seconds === null ? 'none' : String(seconds);
const SOURCE_CHOICES = SOURCES.map((item) => ({ value: item.id, label: item.label }));
const LEVEL_CHOICES = LEVELS.map((level) => ({ value: level, label: level }));
const COUNT_CHOICES = [10, 20, 30].map((count) => ({ value: String(count), label: String(count) }));
const LIFE_CHOICES = LIFE_OPTIONS.map((lives) => ({ value: livesValue(lives), label: lives === null ? 'Unlimited' : String(lives) }));
const TIME_CHOICES = TIME_OPTIONS.map((item) => ({ value: timerValue(item.seconds), label: item.label }));
const INTRO_FACTS: GameFact[] = [{ icon: Users, label: '2–5 players' }, { icon: Clock3, label: 'Your pace' }, { icon: Trophy, label: 'Best score wins' }];
function ordinal(place: number) {
  return `${place}${place === 1 ? 'st' : place === 2 ? 'nd' : place === 3 ? 'rd' : 'th'}`;
}

function tokenKey(code: string) { return `franco_race_player_${code}`; }
function timeLabel(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
function errorText(error: string | Error) { return error instanceof Error ? error.message : error; }
function roomSummary(config: RaceConfig) {
  return `Lesson exercises · ${config.level} · ${config.question_count} questions`;
}
function ageLabel(iso: string) {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

async function raceRequest<T>(path: string, method: 'GET' | 'POST' | 'PATCH', session: string | null, player: string | null, body?: object): Promise<T> {
  try {
    return await apiRequest<T>(path, method, body, session, { racePlayerToken: player });
  } catch (error) {
    if (error instanceof ApiError && !error.serverMessage) {
      const message = error.status === 404 ? 'This race link was not found.'
        : error.status === 410 ? 'This race link has expired.'
        : error.status === 409 ? 'This race is full or has already started.'
        : 'The race could not be updated. Please try again.';
      throw new Error(message);
    }
    throw error;
  }
}

export function Race({ code, token, onExit }: Props) {
  const [roomCode, setRoomCode] = React.useState(code ?? null);
  const [state, setState] = React.useState<RaceState | null>(null);
  const [playerToken, setPlayerToken] = React.useState(() => code ? localStorage.getItem(tokenKey(code)) : null);
  const [displayName, setDisplayName] = React.useState('');
  const [config, setConfig] = React.useState<RaceConfig>(DEFAULT_CONFIG);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [feedback, setFeedback] = React.useState<Answered | null>(null);
  const [selectedTokens, setSelectedTokens] = React.useState<string[]>([]);
  const [now, setNow] = React.useState(Date.now());
  const [clockOffset, setClockOffset] = React.useState(0);
  const [qrImage, setQrImage] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [hostedRooms, setHostedRooms] = React.useState<HostedRoom[]>([]);
  const [closingCode, setClosingCode] = React.useState<string | null>(null);
  const [hostedLoadError, setHostedLoadError] = React.useState('');
  // False until the hosted-rooms list has answered once, so an empty list is not shown as "no rooms" while it loads.
  const [hostedLoaded, setHostedLoaded] = React.useState(false);
  const polling = React.useRef(false);
  const mutationVersion = React.useRef(0);
  const mounted = React.useRef(true);
  const configLoaded = React.useRef<string | null>(null);
  const configSaver = React.useRef<{ room: string; saver: ReturnType<typeof createRaceConfigSaver<RaceConfig>> } | null>(null);
  const roomCodeRef = React.useRef(roomCode);
  roomCodeRef.current = roomCode;
  const [savingRules, setSavingRules] = React.useState(false);
  const [rulesError, setRulesError] = React.useState('');
  const refreshNow = React.useRef<() => void>(() => {});
  const me = state?.me ?? state?.you ?? null;
  const players = state?.players ?? [];
  const realtime = useRaceRealtime(roomCode, () => refreshNow.current(), me?.display_name ?? null);

  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  React.useEffect(() => {
    if (code === roomCode) return;
    setRoomCode(code ?? null);
    setPlayerToken(code ? localStorage.getItem(tokenKey(code)) : null);
    setState(null); setFeedback(null); setError(''); setRulesError(''); setSavingRules(false); configLoaded.current = null; configSaver.current = null;
  }, [code]);
  React.useEffect(() => {
    const syncPath = () => {
      const nextCode = window.location.pathname.match(/^\/app\/race\/([A-Za-z0-9]{8})\/?$/)?.[1] ?? null;
      setRoomCode(nextCode);
      setPlayerToken(nextCode ? localStorage.getItem(tokenKey(nextCode)) : null);
      setState(null); setFeedback(null); setError(''); setRulesError(''); setSavingRules(false); configLoaded.current = null; configSaver.current = null;
    };
    window.addEventListener('popstate', syncPath);
    return () => window.removeEventListener('popstate', syncPath);
  }, []);

  const inviteUrl = roomCode ? `${window.location.origin}/app/race/${encodeURIComponent(roomCode)}` : '';
  React.useEffect(() => {
    if (!inviteUrl) { setQrImage(null); return; }
    let active = true;
    void QRCode.toDataURL(inviteUrl, { width: 440, margin: 2, color: { dark: '#10283b', light: '#ffffff' } })
      .then((image) => { if (active) setQrImage(image); })
      .catch(() => { if (active) setQrImage(null); });
    return () => { active = false; };
  }, [inviteUrl]);

  React.useEffect(() => {
    if (!roomCode) return;
    let active = true;
    async function refresh() {
      if (polling.current || !roomCode) return;
      polling.current = true;
      const version = mutationVersion.current;
      try {
        const next = await raceRequest<RaceState>(`/api/races/${encodeURIComponent(roomCode)}`, 'GET', token, playerToken);
        if (!active || version !== mutationVersion.current) return;
        setState(next); setError('');
        setClockOffset(Date.parse(next.room.server_now) - Date.now());
        if (configLoaded.current !== roomCode) { setConfig(next.room.config); configLoaded.current = roomCode; }
        else if (!configSaver.current || configSaver.current.room !== roomCode
          || !configSaver.current.saver.state().saving && !configSaver.current.saver.state().pending && !rulesError) setConfig(next.room.config);
      } catch (caught) {
        if (active) setError(errorText(caught instanceof Error ? caught : 'Could not load the race.'));
      } finally { polling.current = false; }
    }
    refreshNow.current = () => { void refresh(); };
    void refresh();
    const timer = window.setInterval(() => void refresh(), realtime.connected ? 15000 : 2000);
    const onFocus = () => void refresh();
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; refreshNow.current = () => {}; window.clearInterval(timer); window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onVisible); };
  }, [roomCode, token, playerToken, realtime.connected, rulesError]);

  React.useEffect(() => {
    if (state?.room.status !== 'live') return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [state?.room.status]);

  React.useEffect(() => {
    if (!token || roomCode) { setHostedRooms([]); setHostedLoadError(''); setHostedLoaded(false); return; }
    void refreshHosted();
  }, [token, roomCode]);

  async function act<T extends RaceState>(path: string, body?: object): Promise<T | null> {
    if (!roomCode || busy) return null;
    mutationVersion.current += 1;
    setBusy(true); setError('');
    try {
      const next = await raceRequest<T>(`/api/races/${encodeURIComponent(roomCode)}${path}`, 'POST', token, playerToken, body ?? {});
      if (mounted.current) {
        mutationVersion.current += 1;
        setState(next); setClockOffset(Date.parse(next.room.server_now) - Date.now());
        setNow(Date.now());
        realtime.broadcast();
      }
      return next;
    } catch (caught) { if (mounted.current) setError(errorText(caught instanceof Error ? caught : 'The race could not be updated.')); return null; }
    finally { if (mounted.current) setBusy(false); }
  }

  async function persistRules(nextConfig: RaceConfig) {
    if (!roomCode) return;
    setConfig(nextConfig);
    if (!configSaver.current || configSaver.current.room !== roomCode) {
      const savingRoom = roomCode;
      configSaver.current = { room: savingRoom, saver: createRaceConfigSaver<RaceConfig>(async (draft) => {
        mutationVersion.current += 1;
        const next = await raceRequest<RaceState>(`/api/races/${encodeURIComponent(savingRoom)}/config`, 'PATCH', token, playerToken, draft);
        if (mounted.current && roomCodeRef.current === savingRoom) {
          mutationVersion.current += 1;
          setState(next);
          realtime.broadcast();
        }
      }, (saveState) => {
        if (mounted.current && roomCodeRef.current === savingRoom) {
          setSavingRules(saveState.saving);
          setRulesError(saveState.error ?? '');
        }
      }) };
    }
    await configSaver.current.saver.enqueue(nextConfig);
  }

  async function create() {
    if (!token || busy) return;
    mutationVersion.current += 1;
    setBusy(true); setError('');
    try {
      const next = await raceRequest<RaceState>('/api/races', 'POST', token, null, {});
      if (!mounted.current) return;
      mutationVersion.current += 1;
      setState(next); setRoomCode(next.room.code); setConfig(next.room.config); setClockOffset(Date.parse(next.room.server_now) - Date.now());
      configLoaded.current = next.room.code;
      window.history.pushState({}, '', `/app/race/${encodeURIComponent(next.room.code)}`);
      void refreshHosted();
    } catch (caught) { if (mounted.current) setError(errorText(caught instanceof Error ? caught : 'Could not create the race.')); }
    finally { if (mounted.current) setBusy(false); }
  }

  async function refreshHosted() {
    if (!token) { if (mounted.current) { setHostedRooms([]); setHostedLoadError(''); } return; }
    try {
      const data = await raceRequest<{ rooms: HostedRoom[] }>('/api/races/hosted', 'GET', token, null);
      if (mounted.current) { setHostedRooms(data.rooms); setClosingCode(null); setHostedLoadError(''); setHostedLoaded(true); }
    } catch (caught) {
      if (mounted.current) { setHostedLoadError(errorText(caught instanceof Error ? caught : 'Could not load your open races.')); setHostedLoaded(true); }
    }
  }

  async function closeLobby(targetCode: string) {
    if (!token || busy) return;
    if (closingCode !== targetCode) { setClosingCode(targetCode); return; }
    setClosingCode(null);
    setBusy(true); setError('');
    try {
      await raceRequest<{ code: string; status: string }>(`/api/races/${encodeURIComponent(targetCode)}/close`, 'POST', token, null, {});
      if (mounted.current) await refreshHosted();
    } catch (caught) { if (mounted.current) setError(errorText(caught instanceof Error ? caught : 'Could not close the race.')); }
    finally { if (mounted.current) setBusy(false); }
  }

  function openHosted(targetCode: string) {
    setRoomCode(targetCode);
    setPlayerToken(localStorage.getItem(tokenKey(targetCode)));
    setState(null); setFeedback(null); setError(''); setRulesError(''); setSavingRules(false); configLoaded.current = null; configSaver.current = null;
    window.history.pushState({}, '', `/app/race/${encodeURIComponent(targetCode)}`);
  }

  async function join() {
    if (!roomCode || !displayName.trim() || busy) return;
    mutationVersion.current += 1;
    setBusy(true); setError('');
    try {
      const next = await raceRequest<RaceState>(`/api/races/${encodeURIComponent(roomCode)}/join`, 'POST', token, playerToken, { display_name: displayName.trim() });
      if (!mounted.current) return;
      mutationVersion.current += 1;
      if (next.player_token) {
        localStorage.setItem(tokenKey(roomCode), next.player_token);
        setPlayerToken(next.player_token);
      }
      setState(next); setClockOffset(Date.parse(next.room.server_now) - Date.now());
      realtime.broadcast();
    } catch (caught) {
      if (mounted.current) setError(errorText(caught instanceof Error ? caught : 'Could not join the race.'));
    }
    finally { if (mounted.current) setBusy(false); }
  }

  async function answer(question: RaceQuestion, response: string | string[], selected: string) {
    if (feedback || busy) return;
    const next = await act<RaceAnswer>('/answer', { question_id: question.id, response, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    if (next && typeof next.correct === 'boolean') {
      setFeedback({ correct: next.correct, reveal: next.reveal || '', question, selected });
      setSelectedTokens([]);
    }
  }

  async function copyInvite() {
    try { await navigator.clipboard.writeText(inviteUrl); setCopied(true); window.setTimeout(() => setCopied(false), 2500); }
    catch { setError('Copy failed. Select and copy the invitation link above.'); }
  }

  async function shareInvite() {
    if (!navigator.share) { await copyInvite(); return; }
    try { await navigator.share({ title: 'Race me in French on Franco', text: 'Join my French question race!', url: inviteUrl }); }
    catch { /* Dismissing the share sheet is not an error. */ }
  }

  const room = state?.room ?? null;
  const isHost = me?.seat === 1 || me?.seat === 'host';
  const rulesUnsaved = Boolean(room && JSON.stringify(config) !== JSON.stringify(room.config));
  const canJoin = Boolean(roomCode && room && !me && room.status === 'lobby' && players.length < 5);
  const isLobby = room?.status === 'lobby';
  const isOver = room && ['finished', 'expired'].includes(room.status);
  const remaining = room?.ends_at ? Math.max(0, Date.parse(room.ends_at) - now - clockOffset) : null;
  const shownQuestion = feedback?.question ?? state?.question ?? null;
  const answered = me?.current_index ?? 0;
  const maxQuestions = room?.config.question_count ?? config.question_count;

  const roleOf = (player: RacePlayer) => player.seat === me?.seat ? 'You' : Number(player.seat) === 1 ? 'Host' : `Player ${player.seat}`;
  const pointsOf = (player: RacePlayer) => player.final_score ?? player.correct_count;
  const progressOf = (player: RacePlayer) => `${Math.min(player.current_index, maxQuestions)} of ${maxQuestions} answered · ${player.lives_left === null ? '∞ lives' : `${player.lives_left} ${player.lives_left === 1 ? 'life' : 'lives'}`}`;
  const winners = room?.winner_seats ?? [];
  const ranked = [...players].sort((a, b) => pointsOf(b) - pointsOf(a) || Number(a.seat) - Number(b.seat));
  const liveRows: RaceStanding[] = players.map((player) => ({ key: String(player.seat), role: roleOf(player), name: player.display_name, line: progressOf(player), points: pointsOf(player), you: player.seat === me?.seat }));
  const finalRows: RaceStanding[] = ranked.map((player) => {
    const won = winners.includes(Number(player.seat));
    return { key: String(player.seat), role: player.seat === me?.seat ? 'You' : won ? winners.length > 1 ? 'Joint winner' : 'Winner' : `Player ${player.seat}`,
      name: player.display_name, line: progressOf(player), points: pointsOf(player), you: player.seat === me?.seat, winner: won };
  });
  const seats: RaceSeat[] = Array.from({ length: 5 }, (_, index) => {
    const player = players.find((entry) => Number(entry.seat) === index + 1) ?? null;
    return { key: String(index + 1), role: player && player.seat === me?.seat ? 'You' : index === 0 ? 'Host' : `Player ${index + 1}`,
      name: player?.display_name ?? null, line: player ? `${maxQuestions} questions ahead` : 'Waiting for a challenger' };
  });
  const review = state?.review ?? me?.review ?? [];
  const place = me ? 1 + players.filter((player) => pointsOf(player) > pointsOf(me)).length : 0;
  const placed = shownQuestion?.kind === 'word_order' ? selectedTokens.map((id) => shownQuestion.tokens?.findIndex((item) => item.id === id) ?? -1) : [];
  const statusTag: { tone: TagTone; label: string } | null = !room ? null : isOver ? { tone: 'lime', label: room.status === 'expired' ? 'Expired' : 'Finished' }
    : room.status === 'live' ? { tone: 'coral', label: 'Live race' } : { tone: 'outline', label: 'Waiting room' };
  const saveStatus = rulesError ? 'Rules not saved' : savingRules || rulesUnsaved ? 'Saving changes…' : 'Rules saved automatically';
  const canStart = canStartWithSavedRules(players.length, !rulesUnsaved, configSaver.current?.saver.state() ?? { saving: savingRules, pending: rulesUnsaved, error: rulesError || null });

  const lobbyMain = room && isLobby ? <Box display="flex" direction="column" gap="lg">
    {canJoin && <Panel tone="plain">
      <SectionHeader eyebrow="You’re invited" title="Enter your name to join" meta="Choose the name your friend will see, then select Join race. You won’t have a seat until you join." />
      <Field variant="v2" label="Your display name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Your display name" autoComplete="nickname"
        onKeyDown={(event) => { if (event.key === 'Enter') void join(); }} />
      <Box display="flex" gap="md" wrap>
        <Button variant="solid" icon={ArrowRight} iconPosition="after" disabled={busy || !displayName.trim()} onClick={() => void join()}>{busy ? 'Joining…' : error ? 'Retry joining' : 'Join race'}</Button>
      </Box>
    </Panel>}
    <Panel tone="plain">
      <SectionHeader eyebrow={`On your marks · ${players.length} of 5 players`} title={me ? 'You’re in the starting line-up.' : 'Join the starting line-up.'} />
      <RaceLineup label="Starting line-up" seats={seats} />
      {me && players.length >= 2 && <Callout tone="info" icon={CheckCircle2}>{players.length} players are here. The host can start {players.length === 5 ? 'now.' : 'now or wait for more.'}</Callout>}
    </Panel>
    {isHost && <Panel tone="plain">
      <SectionHeader eyebrow="Race rules" title="Choose your challenge." meta="Each choice saves as you select it. At least two people must join before you start." />
      <RaceRules value={config} onChange={(next) => void persistRules(next)} disabled={busy} />
      <Box display="flex" gap="md" align="center" justify="space-between" wrap>
        <Text variant="muted" role="status">{saveStatus}</Text>
        <Button variant="solid" icon={ArrowRight} iconPosition="after" disabled={busy || !canStart} onClick={() => void act('/start')}>{busy ? 'Starting…' : 'Start race'}</Button>
      </Box>
      {rulesError && <Box display="flex" gap="md" align="center" wrap>
        <ErrorMessage message={rulesError} />
        <Button variant="ghost" onClick={() => void configSaver.current?.saver.retry()}>Retry saving</Button>
      </Box>}
    </Panel>}
    {!isHost && <Panel tone="plain">
      <SectionHeader eyebrow="Race rules" title="Your challenge." meta="The host can update the rules until the race starts." />
      <Box display="flex" gap="sm" wrap>
        <Tag>Lesson exercises · {room.config.level}</Tag>
        <Tag>{room.config.question_count} questions</Tag>
        <Tag icon={Heart}>{room.config.lives === null ? 'Unlimited lives' : `${room.config.lives} ${room.config.lives === 1 ? 'life' : 'lives'}`}</Tag>
        <Tag icon={Clock3}>{room.config.timer_seconds === null ? 'No time limit' : `${Math.round(room.config.timer_seconds / 60)} min`}</Tag>
      </Box>
    </Panel>}
    {!me && !canJoin && <EmptyState icon={LockKeyhole} title="This room is full." text="Five players have joined. Ask the host to create another race for you." />}
    {!isHost && me && <EmptyState icon={Clock3} title="You’re in. Waiting for the host." text="This page will update when the race begins." />}
  </Box> : null;

  const invitePanel = <Panel tone="plain">
    <SectionHeader eyebrow="Invite" title="Invite your friends" meta={`Share this link with up to four friends. ${5 - players.length} ${5 - players.length === 1 ? 'seat remains' : 'seats remain'}.`} />
    <RaceInviteCode image={qrImage} url={inviteUrl} />
    <Box display="flex" gap="md" wrap>
      <Button variant="solid" icon={copied ? Check : Copy} onClick={() => void copyInvite()}>{copied ? 'Copied!' : 'Copy link'}</Button>
      <Button variant="ghost" icon={Share2} onClick={() => void shareInvite()}>Share</Button>
    </Box>
    <Text variant="note">The link expires if no race begins. Share it only with people you want in this room.</Text>
  </Panel>;

  return <GameRun onBack={onExit} standalone>
    {!roomCode && <>
      <GameIntro eyebrow="New · Race with friends" icon={Sparkles} title="Your crew. One finish line."
        line="Create a room, send a private link, then choose the rules together before the race starts. Every answer moves you closer to the finish."
        facts={INTRO_FACTS} art="race"
        actions={token ? <Button variant="solid" icon={ArrowRight} iconPosition="after" disabled={busy} onClick={() => void create()}>{busy ? 'Creating race…' : 'Create invite link'}</Button> : null}
        note={token ? 'Your invite link appears immediately. Set the level, question pool, lives and clock in the lobby before you start.'
          : <Callout tone="neutral" icon={LockKeyhole}>Sign in to create a race. Friends can join your link without an account.</Callout>} />
      {error && <ErrorMessage message={error} />}
      {token && <SettingsSection title="Rooms you’re hosting" description="Pick up a race or close a lobby you no longer need. You can host three open rooms at a time.">
        {hostedLoadError && <Box display="flex" gap="md" align="center" wrap>
          <ErrorMessage message={hostedLoadError} />
          <Button variant="ghost" onClick={() => void refreshHosted()}>Try again</Button>
        </Box>}
        {!hostedLoadError && !hostedLoaded && <PageSkeleton label="Loading your rooms…" layout="rows" count={2} />}
        {!hostedLoadError && hostedLoaded && hostedRooms.length === 0 && <Text variant="muted">No open rooms yet. Create an invite to get started.</Text>}
        {hostedRooms.map((hosted) => <SettingRow key={hosted.code} label={`Room ${hosted.code}`}
          value={`${roomSummary(hosted.config)} · ${hosted.player_count} of 5 players · opened ${ageLabel(hosted.created_at)}`}
          control={<Box display="flex" gap="sm" wrap>
            <Button variant="secondary" size="sm" onClick={() => openHosted(hosted.code)}>{hosted.status === 'live' ? 'Resume race' : 'Open lobby'}</Button>
            {hosted.status === 'lobby' && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void closeLobby(hosted.code)}>{closingCode === hosted.code ? 'Confirm close' : 'Close'}</Button>}
          </Box>} />)}
      </SettingsSection>}
    </>}

    {roomCode && !room && !error && <PageSkeleton label="Finding your race…" layout="list" count={2} />}
    {roomCode && !room && error && <EmptyState icon={QrCode} title="Race unavailable" text={error} action={<Button variant="solid" onClick={onExit}>Browse games</Button>} />}

    {room && <>
      <PageHeader variant="v2" eyebrow={`Friend race · Room ${room.code}`}
        title={isOver ? 'A race to remember.' : room.status === 'live' ? 'The race is on.' : 'The starting line.'}
        lede={isOver ? 'Review the result below.' : room.status === 'live' ? 'The same questions. Your own pace.' : !me && canJoin ? 'Enter your name to join. The host can start with at least two players.' : isHost ? 'Share the link with up to four friends. Start whenever two or more are here.' : me ? 'You’ve joined the race. Wait for the host to start.' : 'You’ve been invited to this race.'}
        aside={statusTag && <Tag tone={statusTag.tone} size="lg">{statusTag.label}</Tag>} />

      {lobbyMain && (isHost ? <SplitLayout main={lobbyMain} aside={invitePanel} asideLabel="Invite your friends" /> : lobbyMain)}

      {(room.status === 'live' || Boolean(feedback)) && <>
        {me && <CardGrid min="xs" aria-label="Your race">
          <StatTile label="Question" value={`${Math.min(maxQuestions, answered + (feedback ? 0 : 1))} of ${maxQuestions}`} />
          <StatTile label="Lives left" value={me.lives_left === null || room.config.lives === null ? '∞' : <LivesLeft left={me.lives_left} total={room.config.lives} />} />
          <StatTile label="Time left" value={remaining === null ? '∞' : timeLabel(remaining)} tone={remaining !== null && remaining < 30000 ? 'alert' : 'plain'} />
        </CardGrid>}
        {me && shownQuestion && (!me.finished_at || Boolean(feedback)) && <ExerciseShell eyebrow={`Question ${Math.min(maxQuestions, answered + (feedback ? 0 : 1))} of ${maxQuestions} · ${shownQuestion.level || room.config.level}`}>
          <Text as="h2">{shownQuestion.prompt}</Text>
          {shownQuestion.context && <Text variant="muted">{shownQuestion.context}</Text>}
          {shownQuestion.audio_url && <AudioPlayer src={shownQuestion.audio_url} />}
          {shownQuestion.kind === 'choice' && <OptionList options={(shownQuestion.choices ?? []).map((choice) => ({ key: choice.id, label: choice.text }))}
            selectedKey={feedback?.selected} answered={Boolean(feedback)} correct={feedback?.correct ?? false}
            disabled={busy || Boolean(feedback)} onSelect={(choiceId) => void answer(shownQuestion, choiceId, choiceId)} />}
          {shownQuestion.kind === 'word_order' && <>
            <WordBank tokens={(shownQuestion.tokens ?? []).map((item) => item.text)} placed={placed}
              onPlace={(index) => { const id = shownQuestion.tokens?.[index]?.id; if (id && !busy && !feedback) setSelectedTokens((previous) => [...previous, id]); }}
              onRemove={(index) => { const id = shownQuestion.tokens?.[index]?.id; if (id && !busy && !feedback) setSelectedTokens((previous) => previous.filter((candidate) => candidate !== id)); }}
              state={feedback ? feedback.correct ? 'correct' : 'incorrect' : 'idle'} hint="Tap words to build your answer." />
            {!feedback && <Box display="flex" gap="md" wrap>
              <Button variant="solid" disabled={busy || selectedTokens.length !== shownQuestion.tokens?.length}
                onClick={() => void answer(shownQuestion, selectedTokens.map((id) => shownQuestion.tokens?.find((item) => item.id === id)?.text || ''), selectedTokens.join(','))}>Check answer</Button>
            </Box>}
          </>}
          {feedback && <Feedback tone={feedback.correct ? 'correct' : 'incorrect'} title={feedback.correct ? 'Nicely done. Keep moving!' : 'Not this time. Keep racing!'}
            revealLabel="Answer:" reveal={feedback.reveal || undefined}
            action={<Button variant="solid" icon={ArrowRight} iconPosition="after" onClick={() => setFeedback(null)}>Continue</Button>} />}
        </ExerciseShell>}
        {me?.finished_at && !feedback && room.status === 'live' && <EmptyState icon={Trophy} title="You crossed the finish line."
          text={`Your score is in. Waiting for the others to finish…${room.config.timer_seconds === null ? ' If another player disconnects, the race ends after 10 minutes of inactivity.' : ''}`} />}
        {!me && <EmptyState icon={LockKeyhole} title="This race has started." text="Only players who joined before the start can race. Ask for a new invite if you missed it." />}
        {me && !shownQuestion && !me.finished_at && <PageSkeleton label="Loading your next question…" layout="list" count={1} />}
        {players.length > 0 && <Panel tone="plain">
          <SectionHeader level={2} size="sm" title="Live standings" />
          <RaceStandings label="Live standings" rows={liveRows} />
        </Panel>}
        {me && !me.finished_at && !feedback && room.status === 'live' && <Box display="flex" justify="center">
          <Button variant="ghost" onClick={() => void act('/finish')} disabled={busy}>Finish my race early</Button>
        </Box>}
      </>}

      {room.status === 'expired' && <EmptyState icon={Clock3} title="This invite has expired." text="Race links last 24 hours. Start a fresh room to play again." action={<Button variant="solid" onClick={onExit}>Browse games</Button>} />}
      {room.status === 'finished' && !me && <EmptyState icon={LockKeyhole} title="This race has ended." text="Only its participants can review the results. Ask for a new invite to play." action={<Button variant="solid" onClick={onExit}>Browse games</Button>} />}
      {room.status === 'finished' && me && !feedback && <GameResult eyebrow="Race complete"
        title={winners.includes(Number(me.seat)) ? winners.length > 1 ? 'You tied for first!' : 'You won the race!' : winners.length === 1 ? `${players.find((player) => Number(player.seat) === winners[0])?.display_name ?? 'Another player'} won this one.` : 'The leaders tied for first.'}
        line="Same questions. Different journeys. Ready for a rematch?"
        score={pointsOf(me)} scoreLabel="correct answers"
        stats={[
          { label: 'Place', value: `${ordinal(place)} of ${players.length}` },
          { label: 'Answered', value: `${Math.min(me.current_index, maxQuestions)} of ${maxQuestions}` },
          { label: 'Lives left', value: me.lives_left === null ? '∞' : me.lives_left },
        ]}
        actions={<Button variant="solid" icon={RotateCcw} onClick={onExit}>Play another game</Button>}>
        <SectionHeader level={2} size="sm" title="Final standings" />
        <RaceStandings label="Final standings" rows={finalRows} />
        {review.length > 0 && <>
          <SectionHeader level={2} size="sm" title="Your question review" />
          <GlossList aria-label="Your question review" items={review.map((item, index) => ({ id: `${item.question_id}-${index}`, term: item.prompt, gloss: item.reveal || item.answer || '', result: item.correct ? 'correct' : 'incorrect' }))} />
        </>}
      </GameResult>}
    </>}
    {room && error && <ErrorMessage message={error} />}
  </GameRun>;
}

// The host's rules: one chip row per setting; each choice saves at once.
function RaceRules({ value, onChange, disabled }: { value: RaceConfig; onChange: (next: RaceConfig) => void; disabled: boolean }) {
  return <Box display="flex" direction="column" gap="md">
    <ChipGroup label="Question pool" showLabel options={SOURCE_CHOICES} value={value.source} disabled={disabled} onChange={(source) => onChange({ ...value, source })} />
    <ChipGroup label="Starting level" showLabel options={LEVEL_CHOICES} value={value.level} disabled={disabled} onChange={(level) => onChange({ ...value, level })} />
    <ChipGroup label="Questions" showLabel options={COUNT_CHOICES} value={String(value.question_count)} disabled={disabled} onChange={(count) => onChange({ ...value, question_count: Number(count) })} />
    <ChipGroup label="Lives" showLabel options={LIFE_CHOICES} value={livesValue(value.lives)} disabled={disabled}
      onChange={(next) => { const lives = LIFE_OPTIONS.find((option) => livesValue(option) === next); if (lives !== undefined) onChange({ ...value, lives }); }} />
    <ChipGroup label="Clock" showLabel options={TIME_CHOICES} value={timerValue(value.timer_seconds)} disabled={disabled}
      onChange={(next) => { const option = TIME_OPTIONS.find((item) => timerValue(item.seconds) === next); if (option) onChange({ ...value, timer_seconds: option.seconds }); }} />
  </Box>;
}
