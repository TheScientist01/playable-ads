import type { Point } from '../../../runtime/types';

/** Landscape, like the game itself. */
export const STAGE = { width: 960, height: 540 };
/**
 * Portrait phones see a 600-wide window over the meadow and the base, with the battlefield drawn
 * smaller inside it so the painting from x 262 to 944 fits across, about the window's middle. Top to
 * bottom it sits midway between the HUD, which reaches `hudDepth` down, and the tray.
 */
export const PORTRAIT = { stage: { width: 600, height: 540, x: 303 }, zoom: 0.88, pivotX: 603, hudDepth: 200 };
/** The battlefield painting is 1280×720; the stage shows it at this scale. */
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
  /** Plate pixels: x0, y0, x1, y1. */
  plate: readonly [number, number, number, number];
};

export const TARGET_SPECS: readonly TargetSpec[] = [
  { key: 'tower-left', kind: 'tower', plate: [606, 362, 716, 500] },
  { key: 'tower-right', kind: 'tower', plate: [1010, 368, 1105, 520] },
  { key: 'house-a', kind: 'house', plate: [600, 262, 690, 352] },
  { key: 'house-b', kind: 'house', plate: [690, 318, 775, 400] },
  { key: 'house-c', kind: 'house', plate: [780, 378, 860, 470] },
  { key: 'house-d', kind: 'house', plate: [845, 408, 920, 500] },
  { key: 'farm', kind: 'farm', plate: [482, 150, 640, 295] },
  { key: 'market-left', kind: 'market', plate: [590, 75, 760, 200] },
  { key: 'market-top', kind: 'market', plate: [720, 0, 910, 75] },
  { key: 'center', kind: 'center', plate: [760, 85, 1080, 360] },
  { key: 'house-top', kind: 'house', plate: [940, 15, 1025, 100] },
  { key: 'house-right', kind: 'house', plate: [1205, 195, 1280, 285] },
];

/**
 * What each building leaves when it falls, one tile per building in `rubble.webp`:
 * atlas x, atlas y, plate x, plate y, width, height (plate pixels).
 */
export const RUBBLE_ATLAS: Readonly<Record<string, readonly [number, number, number, number, number, number]>> = {
  'tower-left': [651, 0, 594, 350, 134, 162],
  'tower-right': [346, 0, 998, 356, 119, 176],
  'house-a': [207, 301, 588, 250, 114, 114],
  'house-b': [523, 301, 678, 306, 109, 106],
  'house-c': [0, 301, 768, 366, 104, 116],
  'house-d': [106, 301, 833, 396, 99, 116],
  farm: [467, 0, 470, 138, 182, 169],
  'market-left': [787, 0, 578, 63, 194, 149],
  'market-top': [634, 301, 708, 0, 214, 87],
  center: [0, 0, 748, 73, 344, 299],
  'house-top': [412, 301, 928, 3, 109, 109],
  'house-right': [323, 301, 1193, 183, 87, 114],
};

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

const fromPlate = (points: readonly [number, number][]): Point[] =>
  points.map(([x, y]) => ({ x: x * PLATE_SCALE, y: y * PLATE_SCALE }));

/** The walled base, traced along the outside of its walls, plus the field beyond its far wall. */
export const BASE = fromPlate([
  [360, 0],
  [1280, 0],
  [1280, 320],
  [1110, 420],
  [1030, 505],
  [900, 585],
  [720, 495],
  [600, 425],
  [380, 228],
]);
/** Woods at the edges of the meadow; nobody lands in them. */
export const FORESTS = [
  fromPlate([
    [0, 0],
    [260, 0],
    [225, 120],
    [140, 210],
    [115, 400],
    [140, 560],
    [290, 720],
    [0, 720],
  ]),
  fromPlate([
    [950, 720],
    [1000, 610],
    [1090, 560],
    [1180, 440],
    [1280, 410],
    [1280, 720],
  ]),
];
/** The outer wall's walkway, traced on the plate; its footprint lies 20–38 px lower. */
const WALL_TOP: readonly [number, number][] = [
  [710, -40],
  [394, 214],
  [622, 404],
  [722, 458],
  [892, 568],
  [1012, 494],
  [1110, 420],
  [1340, 298],
];
/** Troops collide with the middle of the wall's footprint. */
export const WALL_LINE = fromPlate(WALL_TOP.map(([x, y]) => [x, y + 29]));
/** Wall edges that run through a tower: that span stands until the tower falls. */
export const WALL_TOWERS: Readonly<Record<number, string>> = { 2: 'tower-left', 5: 'tower-right' };
export const WALL_SECTION = 52;
export const WALL_HP = 650;
/** How far the painted wall reaches above and below its collision line. */
export const WALL_BAND = { above: 58 * PLATE_SCALE, below: 14 * PLATE_SCALE };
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
