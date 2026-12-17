import { BASE_OUTLINE, FOREST_OUTLINES, TARGET_LAYOUT, WALL_CORNERS } from './base-art';

import type { Point } from '../../../runtime/types';

/** Landscape, like the game itself. */
export const STAGE = { width: 960, height: 540 };
/**
 * Portrait phones see a 600-wide window over the meadow and the base, with the battlefield drawn
 * smaller inside it about `pivot`, so the field from x 262 to 944 fits across and sits between the
 * HUD along the top and the tray along the bottom.
 */
export const PORTRAIT = { stage: { width: 600, height: 540, x: 303 }, zoom: 0.88, pivot: { x: 603, y: 667 } };
/** The battlefield is laid out on a 1280×720 plate; the stage shows it at this scale. */
export const PLATE_SCALE = 0.75;
export const ROUND_SECONDS = 90;
/** Seconds each mid-raid banner holds the band; a star banner's medals then fly down to the Destruction badges. */
export const BANNER = { stars: 3.2, gold: 2.4, flight: 0.55 };
/** The battle ends this long after the Town Center medal lands among the badges. */
export const VICTORY_PAUSE = 0.5;
/** The order a star banner lists what was just earned: damage first, then Town Center and Quick Victory. */
export const BANNER_ORDER = [2, 3, 4, 0, 1];
export const DEFEAT_DELAY = 1.5;
export const RESULT_REVEAL = 0.55;
/** A viewer who never taps still sees the raid: squads march in on their own. */
export const AUTO_DEPLOY_AFTER = 4.5;
export const QUICK_VICTORY_SECONDS = 60;
export const TRAY_HEIGHT = 112;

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

/** Troops leave the deploy point one at a time, this many seconds apart, so a squad marches in file. */
export const STREAM_GAP: Record<UnitKind, number> = { infantry: 0.3, archer: 0.3, rider: 0.36 };

export type TargetKind = 'tower' | 'house' | 'market' | 'farm' | 'center';

export type TargetSpec = {
  key: string;
  kind: TargetKind;
  /** The game sprite the building is drawn with. */
  sprite: string;
  /** Plate pixels: the middle of the building's footprint, where the sprite stands. */
  anchor: readonly [number, number];
  /** Plate pixels: the sprite's bounds, x0, y0, x1, y1. */
  plate: readonly [number, number, number, number];
  /** Grid tiles across the footprint. */
  footprint: number;
};

export const TARGET_SPECS: readonly TargetSpec[] = TARGET_LAYOUT;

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

const fromPlate = (points: readonly (readonly [number, number])[]): Point[] =>
  points.map(([x, y]) => ({ x: x * PLATE_SCALE, y: y * PLATE_SCALE }));

/** The walled base, traced just outside its walls and on past the far edge of the screen. */
export const BASE = fromPlate(BASE_OUTLINE);
/** Woods at the edges of the meadow; nobody lands in them. */
export const FORESTS = FOREST_OUTLINES.map(fromPlate);
/** The outer wall along the middle of its footprint, where troops collide with it. */
export const WALL_LINE = fromPlate(WALL_CORNERS);
/** Inside the wall: its line closed off past the far edge of the screen. */
export const INTERIOR = [...WALL_LINE, BASE[3], BASE[0]];
/** Wall edges that run through a tower: that span stands until the tower falls. */
export const WALL_TOWERS: Readonly<Record<number, string>> = { 2: 'tower-left', 5: 'tower-right' };
export const WALL_SECTION = 52;
export const WALL_HP = 650;
/** Hidden traps just inside each tower's breach, sprung by the first troop through. */
export const TRAPS: Readonly<Record<string, 'spikes' | 'caltrops'>> = { 'tower-left': 'spikes', 'tower-right': 'caltrops' };
export const TRAP = { depth: 30, trigger: 16, reach: 30, damage: 34 };
/** Troops may only land this far outside the walls. */
export const DEPLOY_MARGIN = 30;
export const FIRST_DEPLOY_HINT: Point = { x: 390, y: 420 };

export const ENEMY = { name: 'Leonidas300', nation: 'Greek - Classical Age', alliance: 'Hoplite League', level: 41 };
/** Medals at stake: a win pays the base plus a share per star, a defeat costs the penalty. */
export const MEDALS = { base: 1, perStar: 2, defeat: 5 };
export const REWARD_CROWNS = 250;
/** Battle bonus for destroying every gold building, as the game pays it. */
export const GOLD_BONUS = 2000;
