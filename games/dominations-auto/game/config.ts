import { LAYOUT } from './base-art';

import type { Point } from '../../../runtime/types';

/**
 * "Flood the Field": DomiNations' raid screen as a 23-second playable. Landscape 16:9, laid out
 * at 1280×720 like the recording it is rebuilt from. The battlefield is the game's own art (its
 * ground, buildings, walls and troops, decoded from its asset bundles) at the recording's scale
 * (1 world px = 1 stage px), and the camera pans over it.
 */
export const STAGE = { width: 1280, height: 720 };
export const WORLD = { width: 1720, height: 960 };

/** Beats 1–3 frame the Colosseum; beat 4 eases over until the Town Center sits near (0.55, 0.65). */
export const CAMERA = { start: { x: 0, y: 0 }, end: { x: 311, y: 187 } };

/**
 * Portrait screens get their own stage: `width` world px across (the meadow and the Colosseum share
 * the first frame), never more than the battlefield is tall, and the camera follows the raid from
 * the deploy meadow to the Town Center and the final surge (world px).
 */
export const PORTRAIT_STAGE = { width: 720, height: 1280 };
export const PORTRAIT_CAMERA = { startX: 380, startY: 440, endX: 1040, endY: 580, width: 480 };

export type TroopKind = 'pikeman' | 'longbow';
export const TROOP_KINDS: TroopKind[] = ['pikeman', 'longbow'];

export type TroopSpec = {
  stock: number;
  /** Troops per tap (the recording drops ~4–5; the ad drops a visible burst). */
  squad: number;
  hp: number;
  speed: number;
  /** How far from a building's edge it stops to fight. */
  reach: number;
  cooldown: number;
};

export const TROOPS: Record<TroopKind, TroopSpec> = {
  pikeman: { stock: 50, squad: 10, hp: 3, speed: 66, reach: 4, cooldown: 0.55 },
  longbow: { stock: 15, squad: 5, hp: 2, speed: 60, reach: 110, cooldown: 0.6 },
};

/** Ad clock, in seconds. Every input has an idle fallback so the win always lands on time. */
export const TIMELINE = {
  /** The tutorial hand starts tapping the grass. */
  handFrom: 0.3,
  /** The hand comes back after this much idle time. */
  handIdle: 1.5,
  /** Scouting: "Battle starts in: 3s"; the first deploy starts the battle. */
  scoutSeconds: 3,
  /** Beat 1: no tap by 1.2 s → the hand taps by itself every 0.5 s; leftovers drop at 3.6 s. */
  autoTapAfter: 1.2,
  autoTapEvery: 0.5,
  dumpPikemenAt: 3.6,
  /** Beat 2: Longbowmen drop by themselves from 5.0 s, all out by 6.8 s. */
  autoArchersFrom: 5.0,
  dumpArchersAt: 6.8,
  /** Beat 3: the rally card lights once every troop is out and this long after the first drop. */
  rallyAfterFirstDrop: 5.6,
  autoRallyAt: 8.5,
  /** Holding a finger on the grass drops another squad this often. */
  holdEvery: 0.3,
};

/** Battle clock: "2m 59s" at the first drop, "1m 48s" as the Town Center falls, "0s" on the final surge. */
export const BATTLE_CLOCK = { start: 179, tickRate: 1.6, atCenter: 108 };

/** What happens after the rally, in seconds after it fired. */
export const AFTER_RALLY = {
  boost: 1.5,
  boostSpeed: 1.3,
  /** Rally cooldown on the card: 19s → 0s, shown sped up. */
  cooldown: 20,
  cooldownShown: 7.5,
  panFrom: 1.5,
  panTo: 5.6,
  /** Troops march faster while the camera follows the sweep (the recording is sped up here). */
  timelapse: 2.4,
  timelapseFrom: 1.5,
  ambush: 3.5,
  spikes: 5.0,
  centerFalls: 7.5,
  bannerHold: 1.1,
  surgeFrom: 8.5,
  silverStar: 8.9,
  /** The final surge ends: 85%, timer at 0s. */
  final: 9.35,
  hudFade: 9.15,
  victory: 9.5,
};

/** On the result card, seconds after it opened. */
export const RESULT = {
  overlay: 0.3,
  stars: [0.4, 0.65, 0.9],
  lootFrom: 1.0,
  lootTo: 2.2,
  extras: 2.2,
  /** Go Home opens the store once it is on screen. */
  storeFrom: 0.6,
  endCard: 3.5,
  endCardFade: 0.45,
};

export type BuildingKind = 'house' | 'gold' | 'farm' | 'tower' | 'colosseum' | 'center';

export type BuildingSpec = {
  key: string;
  kind: BuildingKind;
  /** The game's sprite for it, in base.webp. */
  sprite: string;
  /** World px: the middle of its footprint, where the sprite is anchored. */
  x: number;
  y: number;
  /** Footprint, in grid tiles across. */
  footprint: number;
};

/** Every building the raid can level, placed on the game's grid by art/build.py. */
export const BUILDINGS: readonly BuildingSpec[] = LAYOUT;

/** Towers, the Colosseum's archers and the Town Center shoot back. */
export const DEFENSE: Partial<Record<BuildingKind, { range: number; cooldown: number; damage: number }>> = {
  tower: { range: 250, cooldown: 0.9, damage: 1 },
  colosseum: { range: 320, cooldown: 1.0, damage: 1 },
  center: { range: 230, cooldown: 1.1, damage: 1 },
};

export type Fall = { key: string; at: number; percent: number };

/**
 * Before the rally the army levels whatever stands nearest; these are the moments (seconds after
 * the first drop) and the Destruction readout each fall sets: 1% → 4% → 6% → 8%.
 */
export const OPENING_FALLS: readonly { at: number; percent: number }[] = [
  { at: 1.8, percent: 1 },
  { at: 3.4, percent: 4 },
  { at: 4.4, percent: 6 },
  { at: 5.4, percent: 8 },
];
/** What the opening falls may pick from: the buildings around the deploy meadow. */
export const OPENING_POOL = ['forge', 'house-a', 'barracks', 'observatory', 'stall', 'house-b', 'house-c', 'palace'];

/**
 * After the rally (seconds after it fired): the Colosseum goes in a big flash at 10%, then the
 * sweep to the Town Center (55%, the 50% and Town Center stars), then the final surge to 85%.
 */
export const SWEEP: readonly Fall[] = [
  { key: 'colosseum', at: 1.0, percent: 10 },
  { key: 'house-b', at: 2.0, percent: 24 },
  { key: 'house-c', at: 2.5, percent: 27 },
  { key: 'tower-a', at: 3.0, percent: 32 },
  { key: 'red-hall', at: 3.6, percent: 38 },
  { key: 'tower-b', at: 4.1, percent: 40 },
  { key: 'stone-house', at: 4.5, percent: 42 },
  { key: 'house-f', at: 5.0, percent: 44 },
  { key: 'gold-a', at: 5.4, percent: 46 },
  { key: 'house-d', at: 5.9, percent: 47 },
  { key: 'tower-c', at: 6.6, percent: 49 },
  { key: 'center', at: AFTER_RALLY.centerFalls, percent: 55 },
  { key: 'tower-d', at: 8.55, percent: 62 },
  { key: 'siege', at: 8.72, percent: 70 },
  { key: 'house-e', at: 8.88, percent: 75 },
  { key: 'tower-e', at: 9.05, percent: 79 },
  { key: 'palace', at: 9.2, percent: 82 },
  { key: 'observatory', at: 9.3, percent: 85 },
];
export const FINAL_PERCENT = 85;

/** Buildings big enough to punch the camera in on their fall. */
export const BIG_BLASTS = new Set(['colosseum', 'center', 'palace', 'red-hall']);

export const LOOT = {
  gold: 373916,
  food: 652660,
  /** Taken over the raid: the totals end at 418,506 and 658,702. */
  goldTaken: 44590,
  foodTaken: 6042,
  available: { gold: 40717, food: 7195, foodLeft: 1440, medals: 12 },
  goldBonus: 2000,
  defeatMedals: -17,
  medals: 7,
  nextMatch: 250,
};

/** A fictional defender, in the recording's format. */
export const ENEMY = { tag: '[K1_7]', name: 'KAIROS', nation: 'Chinese - Medieval Age', alliance: 'Jade Ravens', rank: 49 };

/** Where the tutorial hand taps the grass (world px; the camera is still at the start). */
export const HAND_POINT: Point = { x: 192, y: 410 };
export const HAND_POINT_ARCHERS: Point = { x: 172, y: 452 };
