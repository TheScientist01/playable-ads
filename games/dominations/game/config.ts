import type { Point } from '../../../runtime/types';

export const STAGE = { width: 540, height: 960 };
/** The battlefield painting is 720×1280; the stage shows it at this scale. */
export const PLATE_SCALE = 0.75;
export const ROUND_SECONDS = 90;
/** The battle ends this long after the Town Center falls, so the last blast plays out. */
export const VICTORY_DELAY = 1.7;
export const DEFEAT_DELAY = 1.5;
export const RESULT_REVEAL = 0.55;
/** A viewer who never taps still sees the raid: squads march in on their own. */
export const AUTO_DEPLOY_AFTER = 4.5;
export const QUICK_VICTORY_SECONDS = 60;
export const TRAY_HEIGHT = 136;

export type UnitKind = 'infantry' | 'archer' | 'rider';
export const UNIT_KINDS: UnitKind[] = ['infantry', 'archer', 'rider'];

export type UnitSpec = {
  squad: number;
  stock: number;
  hp: number;
  speed: number;
  range: number;
  damage: number;
  cooldown: number;
  ranged: boolean;
};

export const UNITS: Record<UnitKind, UnitSpec> = {
  infantry: { squad: 5, stock: 20, hp: 70, speed: 46, range: 6, damage: 16, cooldown: 0.8, ranged: false },
  archer: { squad: 5, stock: 20, hp: 40, speed: 44, range: 92, damage: 10, cooldown: 0.9, ranged: true },
  rider: { squad: 3, stock: 9, hp: 110, speed: 72, range: 62, damage: 18, cooldown: 1, ranged: true },
};

export type TargetKind = 'tower' | 'house' | 'market' | 'farm' | 'center';

export type TargetSpec = {
  key: string;
  kind: TargetKind;
  /** Plate pixels: x0, y0, x1, y1. */
  plate: readonly [number, number, number, number];
};

export const TARGET_SPECS: readonly TargetSpec[] = [
  { key: 'tower-left', kind: 'tower', plate: [66, 488, 192, 668] },
  { key: 'tower-right', kind: 'tower', plate: [520, 488, 652, 672] },
  { key: 'house-front-a', kind: 'house', plate: [172, 434, 266, 536] },
  { key: 'house-front-b', kind: 'house', plate: [264, 500, 366, 604] },
  { key: 'house-front-c', kind: 'house', plate: [334, 532, 424, 636] },
  { key: 'house-left', kind: 'house', plate: [84, 376, 180, 474] },
  { key: 'market-left', kind: 'market', plate: [64, 166, 266, 336] },
  { key: 'market-top', kind: 'market', plate: [232, 40, 424, 216] },
  { key: 'farm', kind: 'farm', plate: [0, 262, 136, 430] },
  { key: 'house-top-a', kind: 'house', plate: [452, 96, 592, 196] },
  { key: 'house-top-b', kind: 'house', plate: [534, 40, 630, 142] },
  { key: 'center', kind: 'center', plate: [252, 176, 592, 498] },
];

export const BUILDING: Record<TargetKind, { hp: number; gold: number; food: number }> = {
  tower: { hp: 4000, gold: 0, food: 0 },
  house: { hp: 120, gold: 450, food: 300 },
  market: { hp: 200, gold: 3800, food: 0 },
  farm: { hp: 150, gold: 0, food: 3200 },
  center: { hp: 620, gold: 5200, food: 4100 },
};

/** Archer towers and the Town Center shoot back. */
export const DEFENSE: Partial<Record<TargetKind, { range: number; damage: number; cooldown: number }>> = {
  tower: { range: 150, damage: 13, cooldown: 1 },
  center: { range: 125, damage: 10, cooldown: 1.3 },
};

/** The outer wall line in stage coordinates, left to right; the base lies above it. */
export const WALL: readonly Point[] = [
  { x: 0, y: 367 },
  { x: 97, y: 450 },
  { x: 277, y: 562 },
  { x: 440, y: 452 },
  { x: 540, y: 375 },
];
/** Troops may only land this far outside the wall. */
export const DEPLOY_MARGIN = 38;
/** Deploy columns between the forest belts that line both edges of the meadow. */
export const DEPLOY_X = { min: 80, max: 460 };
export const FIRST_DEPLOY_HINT: Point = { x: 404, y: 642 };

export const ENEMY = { name: 'Leonidas300', nation: 'Greek - Classical Age', level: 41 };
export const REWARD_CROWNS = 250;
