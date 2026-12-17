/** Landscape, like the game itself; upright phones get their own window onto the valley. */
export const STAGE = { width: 960, height: 540 };
/**
 * A phone held upright: the middle 600 px of the stage, as tall as the screen allows. The valley runs
 * up the screen, so an upright phone shows the horde, the pass and the town all at once.
 */
export const PORTRAIT = { stage: { width: 600, height: 540, x: 180 } };

export type Shot = { x: number; y: number; zoom: number };

/** Where the camera looks (world px) and how close, scene by scene, for a wide screen and an upright one. */
export const SHOTS = {
  landscape: {
    hook: { x: 0, y: -200, zoom: 0.7 },
    battle: { x: 0, y: -40, zoom: 0.82 },
    saved: { x: 0, y: 150, zoom: 0.8 },
  },
  portrait: {
    hook: { x: 0, y: -70, zoom: 1 },
    battle: { x: 0, y: -50, zoom: 1 },
    saved: { x: 0, y: 10, zoom: 1 },
  },
} satisfies Record<string, Record<string, Shot>>;
export type ShotName = keyof typeof SHOTS.landscape;

/**
 * The wall: stone for this many tiles (the pass takes about 19), how fast the tiles go up after the
 * stroke, and how much a tile takes before it breaks. Tiles can only go between the horde and the town.
 */
export const WALL = { stone: 32, rise: 0.035, hp: 260, top: -330, bottom: 150 };
/** A drag this far (stage px) is drawing; less is a tap. */
export const DRAG_START = 12;

/** Seconds a viewer may sit still before the step does itself; the ad goes on without them. */
export const AUTO = { draw: 4.2, drawSeconds: 1.1, volley: 2.1 };
/** Seconds idle before the hand shows what to do. */
export const HINT_AFTER = { draw: 0.9, volley: 1.2 };
/** How long after the first stroke the horde charges. */
export const CHARGE_AFTER = 0.9;

export type RaiderKind = 'soldier' | 'cavalry';
/** The horde: its ranks at the head of the valley, front rank first (world px). */
export const HORDE = {
  ranks: [
    { y: -335, kinds: ['cavalry', 'cavalry', 'cavalry', 'cavalry', 'cavalry', 'cavalry'] },
    { y: -372, kinds: ['soldier', 'soldier', 'soldier', 'soldier', 'soldier', 'soldier', 'soldier'] },
    { y: -409, kinds: ['soldier', 'soldier', 'soldier', 'soldier', 'soldier', 'soldier'] },
    { y: -446, kinds: ['cavalry', 'soldier', 'soldier', 'soldier', 'soldier', 'cavalry'] },
  ] as { y: number; kinds: RaiderKind[] }[],
  width: 330,
};
export const RAIDER: Record<RaiderKind, { hp: number; speed: number; damage: number; cooldown: number; scale: number; gold: number; food: number }> = {
  soldier: { hp: 70, speed: 62, damage: 13, cooldown: 1, scale: 1.75, gold: 380, food: 520 },
  cavalry: { hp: 115, speed: 96, damage: 18, cooldown: 1.1, scale: 1.65, gold: 620, food: 740 },
};
/** Past this line (world y) a raider who got through goes for the town. */
export const TOWN_LINE = 190;
/** What a raider in the town does to a building, and a building's strength. */
export const BUILDING_HP = 240;

/** The archer towers: their reach, their sting and their pace. */
export const TOWER = { range: 300, damage: 22, cooldown: 0.75, speed: 430, arc: 0.22, scale: 1.25 };
/**
 * The viewer's volley: arrows from both towers that rain round the tap, each hurting whoever stands
 * within `reach` of where it lands. The towers can loose one every `gap` seconds.
 */
export const VOLLEY = { arrows: 9, spread: 52, reach: 22, damage: 36, flight: 0.55, gap: 0.22 };

/** The town is saved this long after the last raider falls; then the victory screen. */
export const SAVED_HOLD = 2.2;
export const RESULT_REVEAL = 0.5;
/** The crowns the end card promises alongside the gold and food. */
export const REWARD_CROWNS = 100;
export const VICTORY_STARS = [0.55, 0.8, 1.05];
export const STAR_DROP = 0.28;

export const STORE_LINKS = {
  appStore: 'https://apps.apple.com/app/id922558758',
  googlePlay: 'https://play.google.com/store/apps/details?id=com.nexonm.dominations.adk',
};
