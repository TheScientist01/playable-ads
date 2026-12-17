/** Landscape, like the game itself; upright phones get their own window onto the road. */
export const STAGE = { width: 960, height: 540 };
/** A phone held upright: the middle 600 px of the stage, as tall as the screen allows. The road runs up the screen. */
export const PORTRAIT = { stage: { width: 600, height: 540, x: 180 } };

/**
 * How the camera rides with the army: its zoom, and how far ahead of the army (world px) it looks, so
 * the army marches in the lower part of the screen with the road ahead in view.
 */
export const CAMERA = {
  landscape: { zoom: 0.7, lead: 190 },
  portrait: { zoom: 1, lead: 250 },
};

/** The ages the army passes through, Stone Age first: how hard each troop hits, how many are drawn, how far apart, how big. */
export const AGES = [
  { key: 'stone', power: 1, cap: 44, spacing: 21, scale: 1.75, per: 1 },
  { key: 'iron', power: 1.5, cap: 44, spacing: 22, scale: 1.7, per: 1 },
  { key: 'medieval', power: 2, cap: 30, spacing: 30, scale: 1.45, per: 1 },
  { key: 'gunpowder', power: 3, cap: 44, spacing: 22, scale: 1.75, per: 1 },
  { key: 'atomic', power: 10, cap: 10, spacing: 64, scale: 1.05, per: 8 },
] as const;

/** World px a second the army marches; how fast it slides across the road after the finger. */
export const MARCH = { speed: 235, steer: 9, drag: 1.35 };
export const START = { count: 8, age: 0 };

export type GateKind = 'add' | 'mul' | 'sub' | 'age';
export type Gate = { kind: GateKind; n?: number };
/** Something on the road, `at` world px north of where the army starts: a pair of gates (left, right), or a war band of the horde. */
export type Stop = { at: number; gates?: readonly [Gate, Gate]; squad?: number };

/**
 * The road. Each pair of gates holds one better choice: the autopilot takes it for a viewer who
 * does not steer, and the totals below follow it. The war bands thin the army by their number
 * divided by the army's power, so every age taken pays off at the next band.
 */
export const TRACK: readonly Stop[] = [
  { at: 560, gates: [{ kind: 'add', n: 12 }, { kind: 'mul', n: 4 }] },
  { at: 940, gates: [{ kind: 'sub', n: 10 }, { kind: 'age' }] },
  { at: 1300, squad: 15 },
  { at: 1660, gates: [{ kind: 'mul', n: 3 }, { kind: 'add', n: 10 }] },
  { at: 2020, gates: [{ kind: 'age' }, { kind: 'add', n: 25 }] },
  { at: 2380, squad: 40 },
  { at: 2740, gates: [{ kind: 'add', n: 30 }, { kind: 'mul', n: 2 }] },
  { at: 3100, gates: [{ kind: 'sub', n: 20 }, { kind: 'age' }] },
  { at: 3460, squad: 60 },
  { at: 3820, gates: [{ kind: 'age' }, { kind: 'mul', n: 2 }] },
];

/**
 * The horde's stronghold at the road's end (`at` world px north of the start): its defenders stand
 * `defenders` world px south of the wall, the stronghold behind the wall, a tower either side.
 */
export const FORTRESS = { at: 4420, defenders: 300, front: 170, wallHalf: 262, keepBack: 120, towerX: 196, towerBack: 46, keepScale: 1.25, towerScale: 1.35 };

/** How a pair of gates stands: half the road each, this tall (world px). */
export const GATE = { height: 104, inset: 18 };
/** A clash lasts this long: a base, and a little more for every enemy. */
export const FIGHT = { base: 0.55, perEnemy: 0.018, max: 1.7, siege: 2.6 };
/** A horde war band: how many are drawn at most, how far apart. */
export const SQUAD = { cap: 30, spacing: 23, scale: 1.75 };
/** The loot each fallen raider leaves. */
export const LOOT = { gold: 25, food: 35 };

/** The viewer who has not touched for this long is shown the swipe, then steered for. */
export const HINT_AFTER = 0.7;
export const AUTO_AFTER = 2.2;
/** The air strike calls itself this long after it is asked for. */
export const STRIKE_AUTO = 2.2;
/** The bombers' pass over the stronghold, seconds. */
export const BOMBERS = { count: 3, flight: 2.4, spread: 150, scale: 1.25 };

/** After the army falls it marches out again this long later. */
export const FALLEN_HOLD = 1.8;
/** The stronghold lies in ruins this long before the victory screen. */
export const CONQUERED_HOLD = 2;
export const RESULT_REVEAL = 0.5;
/** The crowns the end card promises alongside the gold and food. */
export const REWARD_CROWNS = 100;
export const VICTORY_STARS = [0.55, 0.8, 1.05];
export const STAR_DROP = 0.28;

export const STORE_LINKS = {
  appStore: 'https://apps.apple.com/app/id922558758',
  googlePlay: 'https://play.google.com/store/apps/details?id=com.nexonm.dominations.adk',
};
