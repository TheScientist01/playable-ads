/**
 * Every tunable of the merge arena that is not a block setting. Layout numbers are in the stage's
 * logical pixels (540×1140); the board follows the supplied match recording:
 * 5 columns, 4 rows per side, the rival's half on top, a gap between the halves.
 */

export const STAGE = { width: 540, height: 1140 } as const;

/**
 * Matched to the training yard from the 1206×2622 iPhone recording:
 * 5 columns, 4 rows per side and one neutral row between the halves. Tiles are wider than tall.
 */
const TILE_WIDTH = 101.5;
const TILE_HEIGHT = 70.4;
const COLUMNS = 5;
const ROWS_PER_SIDE = 4;
const BOARD_LEFT = 16.4;
const BOARD_TOP = 263;

const HALF_HEIGHT = ROWS_PER_SIDE * TILE_HEIGHT;

export const BOARD = {
  columns: COLUMNS,
  rowsPerSide: ROWS_PER_SIDE,
  rows: ROWS_PER_SIDE * 2,
  tileWidth: TILE_WIDTH,
  tileHeight: TILE_HEIGHT,
  /** Kept for the drawn fallback board (no arena art); the real tiles are in the art. */
  tileSize: TILE_HEIGHT,
  tileGap: 0,
  /** Tile width: battle ranges are measured in it. */
  pitch: TILE_WIDTH,
  /** The neutral row between the halves. */
  middleGap: TILE_HEIGHT,
  left: BOARD_LEFT,
  top: BOARD_TOP,
  width: COLUMNS * TILE_WIDTH,
  halfHeight: HALF_HEIGHT,
  height: HALF_HEIGHT * 2 + TILE_HEIGHT,
  framePadding: 10,
} as const;

/** Live overlay above the empty training yard. */
export const HUD = {
  barTop: 94,
  barHeight: 62,
  barInset: 12,
  avatarSize: 47,
  heartsY: 184,
  heartSize: 30,
  heartGap: 4,
  heartCount: 5,
  timerWidth: 116,
  timerHeight: 44,
} as const;

export const CONTROLS = {
  coinsY: 1008,
  summon: { x: 175, y: 1030, width: 190, height: 68 },
  battle: { x: 460, y: 1050, radius: 52 },
  numbers: { x: 369, y: 1070, width: 64, height: 60 },
  speed: { x: 475, y: 1070, width: 94, height: 60 },
  /** The dark band behind the controls starts here (drawn only without arena art). */
  bandTop: 980,
} as const;

export const ECONOMY = {
  summonCost: 3,
  rockReward: 3,
} as const;

export const AD = {
  prepSeconds: 12,
  payoutGraceSeconds: 4,
  battleSeconds: 9,
  combatSpeed: 1.55,
} as const;

export const TIMING = {
  spawnSeconds: 0.35,
  mergeSeconds: 0.45,
  /** No input for this long → the hand pointer shows the next useful move. */
  idleHintSeconds: 4,
  rockHintSeconds: 2.6,
  fightBannerSeconds: 1.1,
  battleMaxSeconds: 30,
  /** The loser's heart shatters during this before the result screen shows. */
  finishSeconds: 1.6,
  deathSeconds: 0.45,
  hitFlashSeconds: 0.22,
  rockShakeSeconds: 0.3,
  coinFlightSeconds: 0.7,
} as const;

export const BATTLE = {
  energyPerAttack: 34,
  energyPerHit: 8,
  maxEnergy: 100,
  projectileSpeed: 620,
  damageVariance: 0.12,
  /** Allies closer than this (in pitches) push apart so they do not stack. */
  separation: 0.62,
  /** Stat multiplier per merge level: a level-2 hero is worth more than the two it ate. */
  levelGrowth: 2.1,
} as const;

/** Match state the round starts in: the final round, one heart from victory. */
export const HEARTS = { player: 3, enemy: 1 } as const;

/** A summon picks, with this chance, a hero that would complete a pair already on the board. */
export const PAIR_BIAS = 0.7;

/** Bounds for the numeric block settings, so a typo in the editor cannot break the round. */
const SETTINGS_LIMITS = {
  maxCoins: 60,
  minPrepSeconds: 10,
  maxPrepSeconds: 120,
} as const;

const clampNumber = (value: number, min: number, max: number) =>
  Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : min;

export const clampSettings = (settings: {
  startCoins: number;
  prepSeconds: number;
}) => ({
  startCoins: clampNumber(
    settings.startCoins,
    ECONOMY.summonCost,
    SETTINGS_LIMITS.maxCoins,
  ),
  prepSeconds: clampNumber(
    settings.prepSeconds,
    SETTINGS_LIMITS.minPrepSeconds,
    SETTINGS_LIMITS.maxPrepSeconds,
  ),
});
