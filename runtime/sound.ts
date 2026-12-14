/**
 * Web Audio cues, optionally backed by a single embedded audio sprite. Synthesised notes cover
 * missing clips and unsupported codecs. Audio stays silent until the first user gesture.
 */

export type SoundCue =
  | 'tap'
  | 'pop'
  | 'merge'
  | 'coin'
  | 'hit'
  | 'whoosh'
  | 'sparkle'
  | 'win'
  | 'lose'
  | 'boom'
  /** A soundtrack clip; it only plays from a sprite, never synthesised. */
  | 'music';

export type SoundSprite = {
  /** A bundled base64 data URL, so playback never needs a network request. */
  dataUrl: string;
  clips: Partial<
    Record<SoundCue, readonly [offsetSeconds: number, durationSeconds: number]>
  >;
};

export type SoundBank = {
  play: (cue: SoundCue) => void;
  /** Call from a user gesture (pointerdown) to unlock audio on mobile browsers. */
  unlock: () => void;
  setMuted: (isMuted: boolean) => void;
  isMuted: () => boolean;
};

type Note = {
  /** Start frequency and the frequency it glides to (Hz). */
  from: number;
  to: number;
  /** Seconds after the cue starts. */
  at: number;
  duration: number;
  type: OscillatorType;
  volume: number;
};

const NOTES: Record<SoundCue, readonly Note[]> = {
  tap: [
    {
      from: 660,
      to: 520,
      at: 0,
      duration: 0.06,
      type: 'triangle',
      volume: 0.18,
    },
  ],
  pop: [
    { from: 420, to: 880, at: 0, duration: 0.12, type: 'sine', volume: 0.25 },
  ],
  merge: [
    {
      from: 520,
      to: 520,
      at: 0,
      duration: 0.1,
      type: 'triangle',
      volume: 0.22,
    },
    {
      from: 660,
      to: 660,
      at: 0.08,
      duration: 0.1,
      type: 'triangle',
      volume: 0.22,
    },
    {
      from: 880,
      to: 990,
      at: 0.16,
      duration: 0.18,
      type: 'triangle',
      volume: 0.24,
    },
  ],
  coin: [
    { from: 988, to: 988, at: 0, duration: 0.07, type: 'square', volume: 0.08 },
    {
      from: 1319,
      to: 1319,
      at: 0.07,
      duration: 0.16,
      type: 'square',
      volume: 0.08,
    },
  ],
  hit: [
    {
      from: 180,
      to: 60,
      at: 0,
      duration: 0.12,
      type: 'sawtooth',
      volume: 0.12,
    },
  ],
  whoosh: [
    { from: 300, to: 900, at: 0, duration: 0.2, type: 'sine', volume: 0.12 },
  ],
  sparkle: [
    { from: 1568, to: 1568, at: 0, duration: 0.08, type: 'sine', volume: 0.1 },
    {
      from: 2093,
      to: 2093,
      at: 0.06,
      duration: 0.12,
      type: 'sine',
      volume: 0.1,
    },
  ],
  win: [
    {
      from: 523,
      to: 523,
      at: 0,
      duration: 0.14,
      type: 'triangle',
      volume: 0.25,
    },
    {
      from: 659,
      to: 659,
      at: 0.13,
      duration: 0.14,
      type: 'triangle',
      volume: 0.25,
    },
    {
      from: 784,
      to: 784,
      at: 0.26,
      duration: 0.14,
      type: 'triangle',
      volume: 0.25,
    },
    {
      from: 1047,
      to: 1047,
      at: 0.39,
      duration: 0.4,
      type: 'triangle',
      volume: 0.28,
    },
  ],
  lose: [
    {
      from: 392,
      to: 392,
      at: 0,
      duration: 0.2,
      type: 'triangle',
      volume: 0.22,
    },
    {
      from: 330,
      to: 330,
      at: 0.2,
      duration: 0.2,
      type: 'triangle',
      volume: 0.22,
    },
    {
      from: 262,
      to: 220,
      at: 0.4,
      duration: 0.45,
      type: 'triangle',
      volume: 0.22,
    },
  ],
  boom: [
    { from: 110, to: 32, at: 0, duration: 0.6, type: 'sawtooth', volume: 0.2 },
  ],
  music: [],
};

const ATTACK_SECONDS = 0.01;
const SILENCE = 0.0001;

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

const decodeSprite = async (audio: AudioContext, sprite: SoundSprite) => {
  const encoded = sprite.dataUrl.split(',')[1];
  if (!encoded) return null;
  const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
  return audio.decodeAudioData(bytes.buffer);
};

export const createSoundBank = (sprite?: SoundSprite): SoundBank => {
  let context: AudioContext | null = null;
  let samples: Promise<AudioBuffer | null> | undefined;
  const active = new Set<AudioBufferSourceNode>();
  let isMuted = false;

  const ensureContext = () => {
    if (context || typeof window === 'undefined') return context;
    const Context =
      window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
    context = Context ? new Context() : null;
    if (context && sprite) {
      samples = decodeSprite(context, sprite).catch(() => null);
    }
    return context;
  };

  const playNote = (audio: AudioContext, note: Note) => {
    const start = audio.currentTime + note.at;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = note.type;
    oscillator.frequency.setValueAtTime(note.from, start);
    oscillator.frequency.exponentialRampToValueAtTime(
      note.to,
      start + note.duration,
    );
    gain.gain.setValueAtTime(SILENCE, start);
    gain.gain.exponentialRampToValueAtTime(note.volume, start + ATTACK_SECONDS);
    gain.gain.exponentialRampToValueAtTime(SILENCE, start + note.duration);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + note.duration + ATTACK_SECONDS);
  };

  const play = async (cue: SoundCue) => {
    const audio = context;
    if (isMuted || !audio) return;
    const clip = sprite?.clips[cue];
    const buffer = clip && samples ? await samples : null;
    if (isMuted || audio.state !== 'running') return;
    if (!clip || !buffer) {
      NOTES[cue].forEach((note) => playNote(audio, note));
      return;
    }
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    active.add(source);
    source.onended = () => active.delete(source);
    source.start(0, clip[0], clip[1]);
  };

  return {
    play: (cue) => void play(cue),
    unlock: () => {
      const audio = ensureContext();
      if (audio?.state === 'suspended') void audio.resume();
    },
    setMuted: (value) => {
      isMuted = value;
      if (isMuted) {
        active.forEach((source) => source.stop());
        active.clear();
      }
    },
    isMuted: () => isMuted,
  };
};
