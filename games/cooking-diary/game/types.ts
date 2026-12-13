import type { CustomerLook } from './customers';
import type { DishId } from './dishes';
import type { Floater, Particle } from '../../../runtime/effects';
import type { Random } from '../../../runtime/random';
import type { SoundCue } from '../../../runtime/sound';

export type Difficulty = 'easy' | 'normal' | 'hard';

export type OrderItem = {
  dish: DishId;
  isServed: boolean;
};

export type Customer = {
  id: number;
  slot: number;
  look: CustomerLook;
  items: OrderItem[];
  /** Seconds of patience left; 5 hearts are spread evenly over the full patience. */
  patience: number;
  maxPatience: number;
  /** Seconds since it arrived (pop-in). */
  age: number;
  /** Set when it starts walking away. */
  leaving: 'happy' | 'angry' | null;
  leaveAge: number;
};

export type SlotState =
  | { status: 'empty' }
  | { status: 'cooking'; progress: number }
  | { status: 'ready'; age: number }
  | { status: 'burnt'; age: number };

export type Station = {
  dish: DishId;
  slots: SlotState[];
  /** Seconds since it was last tapped (bounce). */
  tapAge: number;
};

export type DishFlight = {
  dish: DishId;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  age: number;
};

export type CoinFlight = {
  fromX: number;
  fromY: number;
  amount: number;
  age: number;
  isCredited: boolean;
};

export type Phase = 'ready' | 'playing' | 'finishing' | 'won' | 'lost';

/** `cook` → first tap on the juice machine; `serve` → first serve; `free` → on your own. */
export type TutorialStep = 'cook' | 'wait' | 'serve' | 'free';

export type GameOptions = {
  isAd?: boolean;
  difficulty: Difficulty;
  roundSeconds: number;
  seed: number;
};

export type GameState = {
  /** Sounds raised since the last frame; the shell drains and plays them. */
  cues: SoundCue[];
  options: GameOptions;
  random: Random;
  goal: number;
  clock: number;
  phase: Phase;
  phaseTime: number;
  timeLeft: number;
  coins: number;
  customers: Customer[];
  /** Seconds until the next customer may arrive in a free slot. */
  arrivalCooldown: number;
  stations: Station[];
  dishFlights: DishFlight[];
  coinFlights: CoinFlight[];
  floaters: Floater[];
  particles: Particle[];
  tutorial: TutorialStep;
  idleTime: number;
  nextId: number;
  customersArrived: number;
  servedCount: number;
  angryCount: number;
  combo: number;
  bestCombo: number;
  /** Seconds since the last customer was fully served (combo window). */
  sinceLastServed: number;
  comboBurstAge: number;
};
