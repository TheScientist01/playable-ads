import type { HeroId } from './heroes';
import type { Floater, Particle } from '../../../runtime/effects';
import type { Random } from '../../../runtime/random';
import type { SoundCue } from '../../../runtime/sound';

export type Side = 'player' | 'enemy';

export type Cell = {
  column: number;
  row: number;
};

export type Unit = {
  id: number;
  hero: HeroId;
  side: Side;
  level: number;
  /** Where it stands during preparation. */
  cell: Cell;
  /** Where it is drawn (logical px); free-moving during the battle. */
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  energy: number;
  cooldown: number;
  isAlive: boolean;
  /** Seconds since it appeared (spawn pop) or merged (merge pop). */
  popAge: number;
  hitFlash: number;
  /** Target direction in radians. Unset during preparation. */
  facing?: number;
  walking?: boolean;
  strike?: { at: number; angle: number; isSkill: boolean };
  deathAge: number;
  /** Desynchronises idle bobbing between units. */
  bobPhase: number;
};

export type Rock = {
  id: number;
  cell: Cell;
  /** Merges next to it still needed to break it; drawn as "-N". */
  counter: number;
  shake: number;
  isBroken: boolean;
  breakAge: number;
};

export type Projectile = {
  id: number;
  x: number;
  y: number;
  targetId: number;
  damage: number;
  color: string;
  isSkill: boolean;
};

export type CoinFlight = {
  fromX: number;
  fromY: number;
  age: number;
  amount: number;
  isCredited: boolean;
};

export type Drag = {
  unitId: number;
  x: number;
  y: number;
};

export type Phase = 'ready' | 'prep' | 'battle' | 'finishing' | 'won' | 'lost';

/** `summon` → first tap; `merge` → first drag; `free` → the player is on their own. */
export type TutorialStep = 'summon' | 'merge' | 'free';

export type Difficulty = 'easy' | 'normal' | 'hard';

export type GameOptions = {
  isAd?: boolean;
  difficulty: Difficulty;
  startCoins: number;
  prepSeconds: number;
  seed: number;
};

export type GameState = {
  /** Sounds raised since the last frame; the shell drains and plays them. */
  cues: SoundCue[];
  nextImpactSoundAt: number;
  options: GameOptions;
  random: Random;
  /** Seconds since the state was created; drives idle animation. */
  clock: number;
  phase: Phase;
  /** Seconds in the current phase. */
  phaseTime: number;
  battleSpeed: 1 | 2;
  showNumbers: boolean;
  prepRemaining: number;
  coins: number;
  units: Unit[];
  rocks: Rock[];
  projectiles: Projectile[];
  floaters: (Floater & { damage?: { unitId: number; amount: number } })[];
  particles: Particle[];
  coinFlights: CoinFlight[];
  drag: Drag | null;
  tutorial: TutorialStep;
  /** Seconds since the last player input (drives the hint hand). */
  idleTime: number;
  /** Seconds the "merge next to rocks" line has been shown. */
  rockHintAge: number;
  nextId: number;
  summonCount: number;
  mergeCount: number;
  rocksBroken: number;
  playerHearts: number;
  enemyHearts: number;
  /** Which side's heart is shattering during `finishing`. */
  heartLoser: Side | null;
  screenShake: number;
  /** Seconds since the Summon / Battle button was last pressed (press animation). */
  summonPressAge: number;
  battlePressAge: number;
};
