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
  intro: { x: 10, y: -30, zoom: 1.3 },
  forest: { x: 0, y: -6, zoom: 1.12 },
  clearing: { x: 0, y: 4, zoom: 1.22 },
  village: { x: 70, y: 0, zoom: 1.15 },
  defense: { x: 20, y: 0, zoom: 0.85 },
  town: { x: 0, y: -14, zoom: 0.6 },
} satisfies Record<string, Shot>;
export const CAMERA_SECONDS = { short: 1, long: 1.9 };

/** Seconds a viewer may sit still before the step does itself; the ad goes on without them. */
export const AUTO = { intro: 5, forest: 5, confirm: 4, collect: 3, pickVillage: 5, tower: 2.5 };
/** Seconds idle before the hand shows where to tap. */
export const HINT_AFTER = 1.6;

export const TRAVEL_SECONDS = 1.3;
/**
 * The woodcutters: the picked peon walks in from the south-west, the rest of the crew from all round the
 * forest (world px), and each fells the nearest tree still standing until the forest is gone. They play
 * the game's chop clip `chopRate` times as fast; every swing lands halfway through.
 */
export const PEON = { scale: 1.8, speed: 150, run: 200, start: { x: -440, y: 130 }, chopRate: 2 };
export const CREW: readonly { x: number; y: number }[] = [
  { x: 60, y: -300 },
  { x: 470, y: -110 },
  { x: 470, y: 150 },
  { x: 120, y: 310 },
  { x: -280, y: 290 },
  { x: -470, y: -150 },
];
/**
 * Swings a tree or a thicket takes, how long a tree takes to topple, and where a woodcutter stands to
 * fell it: so far to its side and in front, world px.
 */
export const FELLING = { treeHits: 2, thicketHits: 2, fall: 0.5, tree: { x: 17, y: 9 }, thicket: { x: 30, y: 34 } };
export const FOUNDING = { first: 0.35, gap: 0.22, settle: 1.5 };
export const GROWING = { decor: 0.25, homes: 0.7, homeGap: 0.13, wallRate: 70, hold: 1.2 };
export const RESULT_REVEAL = 0.5;
/** The crowns the end card promises alongside the gold and food. */
export const REWARD_CROWNS = 100;
/** Seconds after the victory screen shows when each star drops into the medal, and how long it falls. */
export const VICTORY_STARS = [0.55, 0.8, 1.05];
export const STAR_DROP = 0.28;

/** What each step pays or costs. The town ends on the loot the game's own ad shows. */
export const ECONOMY = {
  forestGold: 15000,
  forestSpeed: 15,
  villageCost: 10000,
  villageSpeed: 10,
  towerSpeed: 2,
  raiderGold: [420, 380, 460, 350, 440, 400, 390, 430, 410, 370],
  raiderFood: [640, 580, 700, 560, 660, 610, 590, 680, 620, 600],
  final: { gold: 12293, food: 10408, speed: 50 },
};

export const TOWER_COUNT = 4;
/** Towers stand a little larger than the game draws them, so they read next to the Town Center. */
export const TOWER_SCALE = 1.2;
/** Raiders that come at each tower as it goes up, from the woods beyond it. */
export const WAVES = [3, 2, 3, 2];
export const RAIDER = { scale: 1.4, hp: 52, speed: 55, spawnDistance: 600, gap: 0.45, halt: 330 };
export const DEFENSE: Record<string, { range: number; damage: number; cooldown: number; speed: number; arc: number }> = {
  archer: { range: 160, damage: 30, cooldown: 0.6, speed: 420, arc: 0.18 },
  fire: { range: 180, damage: 44, cooldown: 1.05, speed: 460, arc: 0.12 },
  garrison: { range: 160, damage: 20, cooldown: 0.55, speed: 400, arc: 0.2 },
};
/** The grow phase waits for the last raider, and at least this long after the last tower. */
export const DEFENSE_SETTLE = 1.6;

export const STORE_LINKS = {
  appStore: 'https://apps.apple.com/app/id922558758',
  googlePlay: 'https://play.google.com/store/apps/details?id=com.nexonm.dominations.adk',
};
