import React from 'react';
import { ArrowLeft, Check, Flag, Moon, Monitor, Sparkles, Sun, Volume2, X } from 'lucide-react';
import {
  AccentKeys, AnswerModePicker, Box, Button, Callout, ChipGroup, ChoiceCardGroup, DialectPicker, IconButton, Meter, Panel,
  SectionHeader, SegmentedControl, SkillEstimate, StatTile, Tag, Text, TextInput,
} from './ui';
import type { AnswerMode, ChoiceCardOption, PanelTone, SegmentOption, TagTone } from './ui';
import type { DialectVariant } from '../types';

// Internal gallery of the v2 library (FRA-243): every component in each
// variant. Shown as a tab on the internal question-types page; switch the
// app theme to check dark.

const PANEL_TONES: PanelTone[] = ['plain', 'tinted', 'navy', 'lime', 'coral'];
const TAG_TONES: TagTone[] = ['neutral', 'primary', 'lime', 'coral', 'navy', 'ember'];

type Goal = 'exam' | 'move' | 'work' | 'fun';
type Theme = 'light' | 'dark' | 'system';
type Range = '7d' | '30d' | 'all';

const GOALS: ChoiceCardOption<Goal>[] = [
  { value: 'exam', title: 'Pass the TCF', blurb: 'Timed practice in all four skills, scored on the NCLC scale.', tag: { label: 'Most picked', tone: 'primary' } },
  { value: 'move', title: 'Move to Québec', blurb: 'Everyday Québec French, from the bank to the dépanneur.' },
  { value: 'work', title: 'French for work', blurb: 'Email, meetings and phone calls.' },
  { value: 'fun', title: 'Just for me', blurb: 'Stories, songs and a few minutes a day.', tag: { label: 'New', tone: 'lime' } },
];
const THEMES: SegmentOption<Theme>[] = [{ value: 'light', label: 'Light', icon: Sun }, { value: 'dark', label: 'Dark', icon: Moon }, { value: 'system', label: 'System', icon: Monitor }];
const RANGES: SegmentOption<Range>[] = [{ value: '7d', label: '7 days' }, { value: '30d', label: '30 days' }, { value: 'all', label: 'All time' }];
const MINUTES = [{ value: '5', label: '5 min' }, { value: '10', label: '10 min' }, { value: '15', label: '15 min' }, { value: '30', label: '30 min' }];
const SKILLS = [{ value: 'lire', label: 'Reading' }, { value: 'ecouter', label: 'Listening' }, { value: 'ecrire', label: 'Writing' }, { value: 'parler', label: 'Speaking' }];

// FRA-244 controls, with live state so keyboard behaviour can be tried here.
function ControlsGallery(): React.JSX.Element {
  const [goal, setGoal] = React.useState<Goal | null>('exam');
  const [theme, setTheme] = React.useState<Theme>('system');
  const [range, setRange] = React.useState<Range>('30d');
  const [dialect, setDialect] = React.useState<DialectVariant>('quebec');
  const [mode, setMode] = React.useState<AnswerMode>('typed');
  const [minutes, setMinutes] = React.useState<string | null>('10');
  const [skills, setSkills] = React.useState<string[]>(['ecouter', 'parler']);
  const [answer, setAnswer] = React.useState('Il faut que je fasse mes devoirs a la bibliotheque');
  const answerRef = React.useRef<HTMLInputElement>(null);
  return (
    <Box display="flex" direction="column" gap="xl">
      <Panel tone="plain">
        <SectionHeader eyebrow="Controls" title="SegmentedControl" meta="native radios: Tab in, arrows move, Space or Enter selects" />
        <SegmentedControl label="Theme" showLabel options={THEMES} value={theme} onChange={setTheme} />
        <SegmentedControl label="Range" options={RANGES} value={range} onChange={setRange} size="sm" />
        <DialectPicker value={dialect} onChange={setDialect} />
        <AnswerModePicker value={mode} onChange={setMode} />
        <SegmentedControl label="Disabled example" options={RANGES} value="7d" onChange={setRange} disabled />
      </Panel>
      <Panel tone="plain">
        <SectionHeader eyebrow="Controls" title="ChoiceCardGroup" meta="one Tab stop, arrows select; the follow-up below belongs to the caller" />
        <ChoiceCardGroup label="Your goal" options={GOALS} value={goal} onChange={setGoal} />
        {goal === 'exam' ? <Callout tone="neutral">Follow-up slot: when is your exam?</Callout> : null}
      </Panel>
      <Panel tone="plain">
        <SectionHeader eyebrow="Controls" title="ChipGroup" meta="single and multi-select, 44px targets" />
        <ChipGroup label="Daily minutes" options={MINUTES} value={minutes} onChange={setMinutes} />
        <ChipGroup label="Skills to focus on" multiple options={SKILLS} value={skills} onChange={setSkills} />
      </Panel>
      <Panel tone="plain">
        <SectionHeader eyebrow="Controls" title="AccentKeys" meta="inserts at the caret and keeps focus in the input" />
        <TextInput variant="outlined" ref={answerRef} value={answer} onChange={event => setAnswer(event.target.value)} aria-label="Your answer" />
        <AccentKeys target={answerRef} />
      </Panel>
    </Box>
  );
}

export function LibraryGallery(): React.JSX.Element {
  return (
    <Box display="flex" direction="column" gap="xl">
      <ControlsGallery />
      <Panel tone="plain">
        <SectionHeader eyebrow="Actions" title="Button" meta="solid, secondary, ghost, link · sizes md and sm" />
        <Box display="flex" gap="sm" wrap align="center">
          <Button variant="solid">Continue</Button>
          <Button variant="secondary">Back to My path</Button>
          <Button variant="ghost">Show the answer</Button>
          <Button variant="link">See all</Button>
          <Button variant="secondary" active>Selected</Button>
        </Box>
        <Box display="flex" gap="sm" wrap align="center">
          <Button variant="solid" size="sm">Check</Button>
          <Button variant="secondary" size="sm">Skip</Button>
          <Button variant="solid" disabled>Disabled</Button>
          <Button variant="solid" loading>Checking…</Button>
        </Box>
        <SectionHeader title="IconButton" meta="outline, solid, plain · md and sm" level={3} />
        <Box display="flex" gap="sm" wrap align="center">
          <IconButton icon={X} label="Close lesson" />
          <IconButton icon={ArrowLeft} label="Back" />
          <IconButton icon={Volume2} label="Play audio" variant="solid" />
          <IconButton icon={X} label="Dismiss" variant="plain" />
          <IconButton icon={X} label="Close (small)" size="sm" />
          <IconButton icon={X} label="Close (disabled)" disabled />
        </Box>
      </Panel>

      <Box display="flex" direction="column" gap="md">
        <SectionHeader eyebrow="Surfaces" title="Panel tones" meta="tone, elevation, size" action={{ label: 'See all', href: '#library-v2' }} />
        <Box display="flex" gap="md" wrap>
          {PANEL_TONES.map((tone) => (
            <Panel key={tone} tone={tone} compact>
              <SectionHeader eyebrow={tone} title="Encounter 7 of 10" level={3} />
              <Text as="p">2 lives · combo ×3 · 46 points</Text>
            </Panel>
          ))}
        </Box>
        <Box display="flex" gap="md" wrap>
          <Panel tone="plain" elevation="raised">
            <SectionHeader title="Raised" level={3} />
            <Text as="p">elevation="raised"</Text>
          </Panel>
          <Panel tone="navy" size="hero">
            <SectionHeader eyebrow="Up next · lesson 3 of 5" title="Necessity: il est important que" action={{ label: 'Continue', href: '#library-v2' }} />
          </Panel>
        </Box>
      </Box>

      <Panel tone="plain">
        <SectionHeader eyebrow="Labels" title="Tag" meta="six tones, two sizes, optional icon" />
        <Box display="flex" gap="sm" wrap align="center">
          {TAG_TONES.map((tone) => <Tag key={tone} tone={tone}>{tone}</Tag>)}
        </Box>
        <Box display="flex" gap="sm" wrap align="center">
          <Tag tone="primary" size="sm">B1</Tag>
          <Tag tone="neutral" size="sm">CLB 5–6</Tag>
          <Tag tone="coral">TCF Canada</Tag>
          <Tag tone="navy" icon={Check}>Done</Tag>
          <Tag tone="lime" icon={Sparkles}>New</Tag>
        </Box>
      </Panel>

      <Box display="flex" direction="column" gap="sm">
        <SectionHeader eyebrow="Messages" title="Callout" meta="info, warm, neutral" />
        <Callout icon={Flag} title="Know some of B1 already?" action={{ label: 'Take the checkpoint', href: '#library-v2' }}>
          A 15-minute checkpoint marks the topics you've mastered.
        </Callout>
        <Callout tone="warm" title="12 days left.">Book a full mock this week.</Callout>
        <Callout tone="neutral">Simulated submissions are graded locally; nothing is saved.</Callout>
      </Box>

      <Panel tone="plain">
        <SectionHeader eyebrow="Numbers" title="StatTile and Meter" />
        <Box display="flex" gap="sm" wrap>
          <StatTile label="Answers right" value="29 / 36" />
          <StatTile label="Day streak" value="6" note="Best: 11" />
          <StatTile label="Score" value="34" size="lg" />
        </Box>
        <Meter label="Listening" value={42} valueLabel="NCLC 5" target={58} targetLabel="NCLC 7" tone="ember" />
        <Meter label="Reading" value={58} valueLabel="NCLC 7" target={58} targetLabel="NCLC 7" />
        <Meter label="Topic progress" value={64} tone="lime" />
        <Meter label="Lesson 3 of 5" value={40} size="sm" />
      </Panel>

      <Panel tone="plain">
        <SectionHeader eyebrow="Estimates" title="SkillEstimate" />
        <SkillEstimate
          items={[
            { id: 'ecouter', label: 'Listening', low: 5, high: 6, valueLabel: 'NCLC 5–6', point: 5, note: '42 first tries in 90 days' },
            { id: 'lire', label: 'Reading', low: 6, high: 8, valueLabel: 'NCLC 6–8', point: 7, note: '9 first tries in 90 days · low confidence, small sample' },
            { id: 'ecrire', label: 'Writing', low: null, high: null, valueLabel: 'Not enough practice yet' },
          ]}
          target={7}
          targetLabel="NCLC 7"
          source="Sample numbers."
        />
      </Panel>
    </Box>
  );
}
