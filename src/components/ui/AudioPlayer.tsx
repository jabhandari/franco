import React from 'react';
import { Pause, Play, Volume2 } from 'lucide-react';
import { Button } from './Button';

export type AudioPlayerProps = {
  src?: string;
  transcript?: string;
  emptyText?: string;
  key?: React.Key;
  examMode?: boolean;
  onExamPlay?: () => Promise<void>;
  // FRA-286: one Play/Pause button instead of the native timeline, for a
  // short clip inside another block (a chat bubble's Listen to yourself).
  compact?: boolean;
  // The compact button's label while paused.
  label?: string;
};

// Audio block: div.audio-player with an <audio> element and an optional
// transcript footnote. Without a src, renders just the fallback paragraph.
export function AudioPlayer({ src, transcript, emptyText, examMode = false, onExamPlay, compact = false, label = 'Listen' }: AudioPlayerProps) {
  if (examMode && src) return <FrenchExamAudio src={src} beforePlay={onExamPlay} />;
  if (compact && src) return <CompactAudio src={src} label={label} />;
  if (!src) {
    return emptyText ? <p className="muted">{emptyText}</p> : null;
  }
  return (
    <div className="audio-player">
      <audio controls src={src} preload="metadata" />
      {transcript ? <p className="muted">{transcript}</p> : null}
    </div>
  );
}

function CompactAudio({ src, label }: { src: string; label: string }) {
  const audioRef = React.useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  async function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) { audio.pause(); return; }
    try { await audio.play(); setFailed(false); } catch { setPlaying(false); setFailed(true); }
  }
  return (
    <span className="audio-player audio-player--compact">
      <audio ref={audioRef} src={src} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onError={() => setFailed(true)} />
      <Button variant="link" size="sm" icon={playing ? Pause : Play} aria-pressed={playing} disabled={failed} onClick={() => void toggle()}>{failed ? 'Can’t play this recording' : playing ? 'Pause' : label}</Button>
    </span>
  );
}

// A one-tap replay control for short clips. The native player remains for
// longer recordings; a one-second word does not need a timeline.
export function ClipPlayer({ src, onPlay }: { src?: string; onPlay?: () => void }) {
  const audioRef = React.useRef<HTMLAudioElement>(null);
  const [played, setPlayed] = React.useState(false);
  const [playing, setPlaying] = React.useState(false);
  const [error, setError] = React.useState(false);

  async function replay() {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    try {
      await audio.play();
      setPlayed(true);
      setError(false);
    } catch {
      setPlaying(false);
      setError(true);
    }
  }

  if (!src) return <p className="clip-error">Audio is unavailable for this activity.</p>;

  return (
    <div className="clip-player">
      <audio ref={audioRef} src={src} preload="none" onPlay={() => { setPlaying(true); onPlay?.(); }} onEnded={() => setPlaying(false)} onPause={() => setPlaying(false)} onError={() => setError(true)} />
      <button type="button" className={`clip-play-button${playing ? ' is-playing' : ''}`} onClick={replay} aria-label={played ? 'Replay pronunciation' : 'Play pronunciation'}>
        <span className="clip-play-icon"><Volume2 size={20} aria-hidden="true" /></span>
        <span>{played ? 'Replay sound' : 'Play sound'}</span>
        <span className="clip-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>
      </button>
      {error && <p className="clip-error">Audio could not play. Try again.</p>}
    </div>
  );
}

// Custom French controls avoid browser-localized native menus during an exam.
function FrenchExamAudio({src,beforePlay}:{src:string;beforePlay?:()=>Promise<void>}) {
  const ref=React.useRef<HTMLAudioElement>(null);
  const [playing,setPlaying]=React.useState(false);
  const [failed,setFailed]=React.useState(false);
  async function play(){setPlaying(true);try{await beforePlay?.();if(ref.current)ref.current.currentTime=0;await ref.current?.play();setFailed(false);}catch{setPlaying(false);setFailed(true);}}
  return <div className="audio-player" lang="fr">
    <audio ref={ref} src={src} preload="metadata" onPlay={()=>setPlaying(true)} onEnded={()=>setPlaying(false)} onError={()=>{setPlaying(false);setFailed(true);}}/>
    <Button disabled={playing} onClick={play}>{playing?'Écoute en cours…':'Écouter le document'}</Button>
    {failed && <p>Lecture indisponible. Deux écoutes maximum par document.</p>}
  </div>;
}
