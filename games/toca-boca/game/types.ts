import type { PieceId, TabId, WallpaperId } from './catalog';
import type { Floater, Particle } from '../../../runtime/effects';
import type { Random } from '../../../runtime/random';
import type { SoundCue } from '../../../runtime/sound';

export type PlacedPiece = {
  id: number;
  piece: PieceId;
  /** Centre x and the y its feet stand on. */
  x: number;
  y: number;
  /** Seconds since it was dropped (squash-and-bounce). */
  dropAge: number;
};

export type Drag = {
  piece: PieceId;
  /** The placed piece being moved, or `null` for one taken from the panel. */
  placedId: number | null;
  x: number;
  y: number;
};

export type Poof = { x: number; y: number; age: number };

/** `ready` → `playing` → `finishing` (the celebration) → `done`. There is no way to lose. */
export type Phase = 'ready' | 'playing' | 'finishing' | 'done';

export type GameOptions = {
  isAd?: boolean;
  seed: number;
  wallpaper: WallpaperId;
};

export type GameState = {
  /** Sounds raised since the last frame; the shell drains and plays them. */
  cues: SoundCue[];
  options: GameOptions;
  random: Random;
  clock: number;
  phase: Phase;
  phaseTime: number;
  finishSeconds: number;
  tab: TabId;
  wallpaper: WallpaperId;
  repaints: number;
  placed: PlacedPiece[];
  drag: Drag | null;
  poofs: Poof[];
  floaters: Floater[];
  particles: Particle[];
  /** Seconds since the room became cozy (banner); infinite until then. */
  cozyAge: number;
  idleTime: number;
  hasPlacedOnce: boolean;
  nextId: number;
};
