/** Landscape, like the game itself; portrait phones get a rotate card. */
export const STAGE = { width: 960, height: 540 };
/**
 * A phone held upright: the middle 600 px of the stage, as tall as the screen allows. The camera
 * pulls back by `zoom` so the town still fits across, and the HUD pins to the phone's own edges.
 */
export const PORTRAIT = { stage: { width: 600, height: 540, x: 180 }, zoom: 0.8 };

export type Shot = { x: number; y: number; zoom: number };

/** Where the camera looks (world px) and how close, scene by scene. */
export const SHOTS = {
  /** Close on the camp round its fire, the first frame. */
  hook: { x: 0, y: 4, zoom: 1.8 },
  forest: { x: 0, y: -16, zoom: 0.98 },
  stone: { x: 0, y: -8, zoom: 1.02 },
  raid: { x: 0, y: -34, zoom: 0.94 },
  medieval: { x: 0, y: -14, zoom: 0.6 },
} satisfies Record<string, Shot>;
/** How long the opening pull-back from the camp to the forest takes. */
export const OPENING_SECONDS = 1.6;

/** Seconds a viewer may sit still before the step does itself; the ad goes on without them. */
export const AUTO = { hook: 2.6, ageUp: 2.4, tower: 1.5 };
/** Seconds idle before the hand shows where to tap: at once on the first frame, then a beat later. */
export const HINT_AFTER = { hook: 0.7, other: 1.3 };

/**
 * The woodcutters: they wait round the camp's fire (world px round the middle) until the first tap,
 * then each fells the nearest tree still standing until the forest is gone. They play the game's chop
 * clip `chopRate` times as fast; every swing lands halfway through.
 */
export const PEON = { scale: 1.8, speed: 150, run: 210, chopRate: 2 };
export const CREW: readonly { x: number; y: number }[] = [
  { x: -46, y: 26 },
  { x: 48, y: 24 },
  { x: -74, y: -4 },
  { x: 76, y: -6 },
  { x: -22, y: 46 },
  { x: 26, y: 48 },
  { x: 2, y: -34 },
];
/**
 * Swings a tree or a thicket takes (the crew's and the viewer's alike), how long a tree takes to
 * topple, and where a woodcutter stands to fell it: so far to its side and in front, world px.
 */
export const FELLING = { treeHits: 2, thicketHits: 3, fall: 0.5, tree: { x: 17, y: 9 }, thicket: { x: 30, y: 34 } };
/** How far from a tap (world px) a tree still takes the viewer's blow. */
export const TAP_REACH = 130;

/** Each age's rebuilding: when the new Town Center lands, the gap between huts, the wall's pace. */
export const RISING = { center: 0.15, first: 0.45, gap: 0.12, wallAt: 1.05, wallRate: 80, raidAt: 2.7 };
export const MEDIEVAL = {
  center: 0.15,
  sides: 0.5,
  sideGap: 0.15,
  towers: 0.75,
  towerGap: 0.12,
  palisade: 0.6,
  roads: 0.9,
  decor: 1.0,
  homes: 1.2,
  homeGap: 0.06,
  walls: 1.6,
  wallRate: 90,
  hold: 1.4,
};
/** How long the flash and the god rays of an age-up last. */
export const AGE_GLOW = 2.6;

export const RESULT_REVEAL = 0.5;
/** The crowns the end card promises alongside the gold and food. */
export const REWARD_CROWNS = 100;
/** Seconds after the victory screen shows when each star drops into the medal, and how long it falls. */
export const VICTORY_STARS = [0.55, 0.8, 1.05];
export const STAR_DROP = 0.28;

/** What each felled tree and fallen raider pays. The town ends on the loot the game's own ad shows. */
export const ECONOMY = {
  tree: 150,
  thicket: 300,
  raiderGold: [420, 380, 460, 350, 440, 400, 390, 430, 410],
  raiderFood: [640, 580, 700, 560, 660, 610, 590, 680, 620],
  final: { gold: 12293, food: 10408 },
};

/** Towers stand a little larger than the game draws them, so they read next to the Town Center. */
export const TOWER_SCALE = 1.2;
/** Plots the viewer builds on in the raid; the Medieval Age adds the last slot. */
export const RAID_TOWERS = 3;
/** Barbarians in each band, one band coming at each plot from the woods beyond it. */
export const RAID_BANDS = [3, 3, 3];
export const RAIDER = { scale: 1.65, hp: 52, speed: 58, spawnDistance: 620, gap: 0.45, halt: 372, bandGap: 0.7 };
export const DEFENSE: Record<string, { range: number; damage: number; cooldown: number; speed: number; arc: number }> = {
  stone: { range: 180, damage: 27, cooldown: 0.5, speed: 420, arc: 0.2 },
  archer: { range: 160, damage: 30, cooldown: 0.6, speed: 420, arc: 0.18 },
  fire: { range: 180, damage: 44, cooldown: 1.05, speed: 460, arc: 0.12 },
  garrison: { range: 160, damage: 20, cooldown: 0.55, speed: 400, arc: 0.2 },
};
/** The raid ends this long after the last barbarian falls. */
export const RAID_SETTLE = 1.1;

export const STORE_LINKS = {
  appStore: 'https://apps.apple.com/app/id922558758',
  googlePlay: 'https://play.google.com/store/apps/details?id=com.nexonm.dominations.adk',
};
