import type { Difficulty } from './types';

/**
 * Every tunable of the restaurant that is not a block setting. Layout is in the stage's logical
 * pixels (540×960, a 9:16 phone screen) and follows the real Cooking Diary level screen: the
 * alarm-clock timer and the coin-goal bar on top, customers with order bubbles and patience hearts
 * at the counter, the cooking stations below.
 */

export const STAGE = { width: 540, height: 960 } as const;

export const AD = {
  roundSeconds: 24,
  customers: 3,
  patienceSeconds: 9,
  arrivalDelay: 0.65,
  idleHintSeconds: 1.25,
} as const;

/**
 * The top-right corner (72 px) is left free: ad networks draw their close button there.
 */
export const HUD = {
  clock: { x: 66, y: 64, radius: 42 },
  served: { x: 120, y: 44, width: 84, height: 40 },
  coinBar: { x: 236, y: 46, width: 196, height: 34 },
  coinIcon: { x: 232, y: 63, radius: 22 },
  star: { x: 450, y: 63, radius: 17 },
  combo: { x: 252, y: 88, width: 176, height: 8 },
} as const;

export const CUSTOMERS = {
  slotCount: 3,
  slotCenters: [95, 270, 445],
  /** Every customer's head top lines up here; the counter hides them below the waist. */
  headTop: 206,
  bubble: { top: 112, width: 158, height: 80 },
  heartSize: 13,
  heartGap: 2,
  dishSize: 50,
} as const;

/** The dining counter customers stand behind. */
export const COUNTER = { top: 372, height: 68 } as const;

/**
 * The kitchen seen from the front, like the real level: a tiled backsplash, the back counter
 * (drink machine and grill), the floor where Grandpa chef stands, and the front counter
 * (sandwich board and donut box).
 */
export const KITCHEN = {
  backsplash: { top: 440, bottom: 500 },
  backCounter: { top: 500, front: 612, bottom: 672 },
  island: { top: 800, front: 900 },
  chef: { x: 270, top: 556, height: 262 },
  slotRadius: 36,
  /** Taps this close to a plate's centre hit it. */
  slotHitRadius: 42,
} as const;

export type StationLayout = {
  appliance: { x: number; y: number; width: number; height: number };
  slots: readonly [{ x: number; y: number }, { x: number; y: number }];
  /** Back-counter stations are drawn behind the chef, front-counter ones in front of him. */
  isFront: boolean;
};

/** Station order matches `STATION_ORDER` in `dishes.ts`: juice, chicken, sandwich, donut. */
export const STATION_LAYOUTS: readonly StationLayout[] = [
  {
    appliance: { x: 46, y: 410, width: 124, height: 156 },
    slots: [
      { x: 72, y: 588 },
      { x: 148, y: 588 },
    ],
    isFront: false,
  },
  {
    appliance: { x: 335, y: 457, width: 196, height: 126 },
    slots: [
      { x: 388, y: 511 },
      { x: 470, y: 511 },
    ],
    isFront: false,
  },
  {
    appliance: { x: 22, y: 718, width: 174, height: 121 },
    slots: [
      { x: 70, y: 868 },
      { x: 148, y: 868 },
    ],
    isFront: true,
  },
  {
    appliance: { x: 354, y: 704, width: 156, height: 139 },
    slots: [
      { x: 392, y: 868 },
      { x: 470, y: 868 },
    ],
    isFront: true,
  },
];

export const TIMING = {
  roundSeconds: 60,
  /** Customers walk in over this long. */
  popSeconds: 0.55,
  leaveSeconds: 0.55,
  arrivalDelaySeconds: 1.6,
  firstArrivalSeconds: 0.4,
  dishFlightSeconds: 0.35,
  coinFlightSeconds: 0.65,
  /** A customer served within this many seconds of the previous one continues the combo. */
  comboWindowSeconds: 7,
  comboBurstSeconds: 0.9,
  finishSeconds: 1.6,
  idleHintSeconds: 3,
  tapBounceSeconds: 0.18,
} as const;

export const ECONOMY = {
  tipPerHeart: 2,
  comboBonusPerStep: 3,
  /** The combo bonus stops growing after this many steps. */
  maxComboBonusSteps: 4,
} as const;

export const PATIENCE = {
  hearts: 5,
} as const;

export type DifficultySettings = {
  /** Coins to earn before the clock runs out. */
  goal: number;
  /** Seconds from 5 hearts to a customer walking out. */
  patienceSeconds: number;
  /** Chance an order has two dishes instead of one. */
  doubleOrderChance: number;
};

export const DIFFICULTY: Record<Difficulty, DifficultySettings> = {
  easy: { goal: 300, patienceSeconds: 28, doubleOrderChance: 0.4 },
  normal: { goal: 450, patienceSeconds: 22, doubleOrderChance: 0.55 },
  hard: { goal: 600, patienceSeconds: 17, doubleOrderChance: 0.7 },
};

/** Bounds for the numeric block settings, so a typo in the editor cannot break the round. */
const SETTINGS_LIMITS = {
  minRoundSeconds: 20,
  maxRoundSeconds: 180,
} as const;

export const clampRoundSeconds = (value: number) =>
  Number.isFinite(value)
    ? Math.min(
        SETTINGS_LIMITS.maxRoundSeconds,
        Math.max(SETTINGS_LIMITS.minRoundSeconds, Math.round(value)),
      )
    : TIMING.roundSeconds;
