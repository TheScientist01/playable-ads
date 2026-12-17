import { easeInOutQuad } from '../../../runtime/easing';
import { spawnBurst, spawnFloater, stepEffectsLayer, type EffectsLayer } from '../../../runtime/effects';
import { createRandom, type Random } from '../../../runtime/random';
import {
  AUTO,
  CAMERA_SECONDS,
  CREW,
  DEFENSE,
  DEFENSE_SETTLE,
  ECONOMY,
  FELLING,
  FOUNDING,
  GROWING,
  PEON,
  PORTRAIT,
  RAIDER,
  RESULT_REVEAL,
  SHOTS,
  STAGE,
  STAR_DROP,
  TOWER_COUNT,
  TOWER_SCALE,
  TRAVEL_SECONDS,
  VICTORY_STARS,
  WAVES,
  type Shot as CameraShot,
} from './config';
import {
  DECOR,
  FOREST,
  FRAMES,
  HOMES,
  LOOT,
  TEASER,
  THICKET_COUNT,
  TILE,
  TOWER_DECK,
  TOWER_KINDS,
  TOWER_SLOTS,
  VILLAGES,
  WALL_PIECES,
  WORLD_PER_HD,
  type Building,
  type Placed,
} from './village-art';

import type { SoundCue } from '../../../runtime/sound';
import type { GamePointerEvent, MiniGamePhase, Point } from '../../../runtime/types';

export type Scene =
  | 'intro'
  | 'travel'
  | 'forest'
  | 'confirm'
  | 'clearing'
  | 'collect'
  | 'pickVillage'
  | 'founding'
  | 'defense'
  | 'growing'
  | 'victory';

export type Rect = { x: number; y: number; w: number; h: number };
export type View = { left: number; top: number; right: number; bottom: number };
export type Heading = 'e' | 'ne' | 'se';
export type PeonKind = 'male' | 'female';
export type Resource = 'gold' | 'food' | 'speed';

export type Peon = {
  kind: PeonKind;
  x: number;
  y: number;
  action: 'walk' | 'run' | 'chop' | 'celebrate' | 'idle';
  heading: Heading;
  facing: 1 | -1;
  since: number;
  goal: Point | null;
  bornAt: number;
  goneAt: number | null;
  /** The tree it is felling, and the swings it has landed on it. */
  tree: Tree | null;
  hits: number;
};
/** A tree, rock or pile on the ground until `goneAt`. */
export type Prop = Placed & { goneAt: number | null };
/**
 * A tree of the forest, or a thicket of them. Each swing that lands shakes it; the last one fells it:
 * a tree topples away from the woodcutter (`fall` is its side), a thicket sinks into its dust.
 */
export type Tree = Prop & {
  thicket: boolean;
  hits: number;
  claimed: boolean;
  hitAt: number | null;
  fellAt: number | null;
  fall: 1 | -1;
};
/** A wood chip or a leaf knocked loose, in world px, `z` its height off the ground. */
export type Bit = {
  kind: 'chip' | 'leaf';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  turn: number;
  age: number;
  life: number;
  resting: boolean;
};
export type Built = Building & {
  kind: 'core' | 'tower' | 'home';
  /** When it goes up; scheduled buildings wait for their moment. */
  at: number;
  tower?: string;
  cooldown: number;
  shotAt: number;
  aim: Point | null;
};
export type WallPiece = { sprite: string; x: number; y: number; at: number };
export type Raider = {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  heading: Heading;
  facing: 1 | -1;
  bornAt: number;
  diedAt: number | null;
  attackAt: number;
  moving: boolean;
};
export type Shot = { x0: number; y0: number; x1: number; y1: number; age: number; duration: number; arc: number; raider: number; damage: number; fire: boolean };
export type Puff = { x: number; y: number; vx: number; vy: number; size: number; grow: number; age: number; life: number; alpha: number };
/** Loot flying into a counter; screen px, fixed when it set off. */
export type Coin = { kind: Resource; x: number; y: number; age: number; delay: number };
export type Grave = { x: number; y: number; at: number };
export type Wave = { from: Point; left: number; next: number };
type Event = { at: number; run: (s: Village) => void };

export type Village = EffectsLayer & {
  phase: MiniGamePhase;
  scene: Scene;
  sceneAt: number;
  time: number;
  idle: number;
  camera: CameraShot;
  cameraFrom: CameraShot;
  cameraTo: CameraShot;
  cameraAt: number;
  cameraSeconds: number;
  /** The finished town shows under the intro, then gives way to the forest. */
  teaser: boolean;
  peonKind: PeonKind | null;
  pickedAt: number | null;
  /** The woodcutters, the picked peon first; the rest of the crew goes home once the forest is down. */
  peons: Peon[];
  trees: Tree[];
  piles: Prop[];
  decor: Prop[];
  bits: Bit[];
  clearedAt: number | null;
  collectedAt: number | null;
  village: number | null;
  buildings: Built[];
  roadsAt: number | null;
  walls: WallPiece[];
  towers: number;
  lastTowerAt: number | null;
  raiders: Raider[];
  waves: Wave[];
  shots: Shot[];
  graves: Grave[];
  puffs: Puff[];
  coins: Coin[];
  kills: number;
  gold: number;
  food: number;
  speed: number;
  shown: Record<Resource, number>;
  /** When the village cost came off the gold, for the counter's red flash. */
  spentAt: number | null;
  doneAt: number | null;
  endTime: number;
  timeline: Event[];
  musicOn: boolean;
  cues: SoundCue[];
  cueAt: Partial<Record<SoundCue, number>>;
  random: Random;
  nextId: number;
  /** The visible stage area, written by the renderer. */
  view: View;
  /** The visible area clear of notches and system bars, where the HUD and tray go. */
  safe: View;
};

const CUE_GAP: Partial<Record<SoundCue, number>> = { hit: 0.2, whoosh: 0.09, coin: 0.1, pop: 0.06, boom: 0.15 };
export const COIN_FLIGHT = 0.7;
export const CORPSE_SECONDS = 1.1;
/** The game's chop clip is 12 frames at 12 fps, one swing a second; played `chopRate` times as fast. */
const CHOP_SWING = 1 / PEON.chopRate;
/** A tile's height over its width: the grid's squash on screen. */
const ISO = TILE.height / TILE.width;

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const inside = (p: Point, r: Rect) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

const built = (b: Building, kind: Built['kind'], at: number, tower?: string): Built => ({
  sprite: b.sprite,
  x: b.x,
  y: b.y,
  footprint: b.footprint,
  kind,
  at,
  tower,
  cooldown: 0.4,
  shotAt: -1,
  aim: null,
});

const teaserTown = (): Built[] => [
  ...VILLAGES[TEASER].buildings.map((b) => built(b, 'core', -10)),
  ...TOWER_SLOTS.map((slot, i) => {
    const kind = TOWER_KINDS[i % TOWER_KINDS.length];
    return built({ ...slot, sprite: kind.sprite, footprint: 2 }, 'tower', -10, kind.key);
  }),
  ...HOMES.map((h) => built(h, 'home', -10)),
];

export const createVillage = (seed: number): Village => ({
  phase: 'playing',
  scene: 'intro',
  sceneAt: 0,
  time: 0,
  idle: 0,
  camera: { ...SHOTS.intro },
  cameraFrom: { ...SHOTS.intro },
  cameraTo: { ...SHOTS.intro },
  cameraAt: 0,
  cameraSeconds: 0,
  teaser: true,
  peonKind: null,
  pickedAt: null,
  peons: [],
  trees: [],
  piles: [],
  decor: [],
  bits: [],
  clearedAt: null,
  collectedAt: null,
  village: null,
  buildings: teaserTown(),
  roadsAt: -10,
  walls: WALL_PIECES.map((p) => ({ sprite: p.sprite, x: p.x, y: p.y, at: -10 })),
  towers: 0,
  lastTowerAt: null,
  raiders: [],
  waves: [],
  shots: [],
  graves: [],
  puffs: [],
  coins: [],
  kills: 0,
  gold: 0,
  food: 0,
  speed: 0,
  shown: { gold: 0, food: 0, speed: 0 },
  spentAt: null,
  doneAt: null,
  endTime: 0,
  timeline: [],
  musicOn: false,
  cues: [],
  cueAt: {},
  random: createRandom(seed),
  nextId: 1,
  particles: [],
  floaters: [],
  view: { left: 0, top: 0, right: STAGE.width, bottom: STAGE.height },
  safe: { left: 0, top: 0, right: STAGE.width, bottom: STAGE.height },
});

export const startVillage = (s: Village) => {
  s.phase = 'playing';
};

const cue = (s: Village, sound: SoundCue) => {
  const gap = CUE_GAP[sound] ?? 0;
  const last = s.cueAt[sound];
  if (last !== undefined && s.time - last < gap) return;
  s.cueAt[sound] = s.time;
  s.cues.push(sound);
};

const enter = (s: Village, scene: Scene) => {
  s.scene = scene;
  s.sceneAt = s.time;
  s.idle = 0;
};

const later = (s: Village, delay: number, run: (s: Village) => void) => s.timeline.push({ at: s.time + delay, run });

// ---------- camera ----------

const lookAt = (s: Village, shot: CameraShot, seconds: number) => {
  s.cameraFrom = { ...s.camera };
  s.cameraTo = { ...shot };
  s.cameraAt = s.time;
  s.cameraSeconds = seconds;
  if (seconds <= 0) s.camera = { ...shot };
};

const stepCamera = (s: Village) => {
  if (s.cameraSeconds <= 0) return;
  const t = easeInOutQuad(clamp01((s.time - s.cameraAt) / s.cameraSeconds));
  const { cameraFrom: a, cameraTo: b } = s;
  // Zoom eases in log space, so pulling far back feels as even as pushing in.
  const zoom = Math.exp(Math.log(a.zoom) + (Math.log(b.zoom) - Math.log(a.zoom)) * t);
  s.camera = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, zoom };
};

/** A phone held upright: the view is taller than it is wide. */
export const isPortrait = (s: Village) => s.view.bottom - s.view.top > s.view.right - s.view.left;
/** The camera's zoom on screen: pulled back on an upright phone so the town fits across it. */
export const lensZoom = (s: Village) => s.camera.zoom * (isPortrait(s) ? PORTRAIT.zoom : 1);

/** World px to stage px through the camera, which looks at the middle of the stage. */
export const toScreen = (s: Village, p: Point): Point => ({
  x: STAGE.width / 2 + (p.x - s.camera.x) * lensZoom(s),
  y: STAGE.height / 2 + (p.y - s.camera.y) * lensZoom(s),
});

export const toWorld = (s: Village, p: Point): Point => ({
  x: s.camera.x + (p.x - STAGE.width / 2) / lensZoom(s),
  y: s.camera.y + (p.y - STAGE.height / 2) / lensZoom(s),
});

// ---------- layout shared with the renderer ----------

/** The HUD follows the screen's edges, not the stage's; on an upright phone, the phone's top and bottom. */
export const hudLeft = (s: Village) => Math.max(s.safe.left, -240) + 10;
export const hudRight = (s: Village) => Math.min(s.safe.right, STAGE.width + 240) - 10;
export const hudTop = (s: Village) => (isPortrait(s) ? s.safe.top : 0);
export const hudBottom = (s: Village) => (isPortrait(s) ? s.safe.bottom : Math.min(s.safe.bottom, STAGE.height + 60));
export const RESOURCES: Resource[] = ['gold', 'food', 'speed'];
/** The counters along the top: gold, food, then speed-ups, each led by its icon. */
export const counterIcon = (s: Village, kind: Resource): Point => ({ x: hudLeft(s) + 18 + RESOURCES.indexOf(kind) * 140, y: hudTop(s) + 22 });

export const TRAY = { card: 82, villageStep: 116, towerStep: 102, top: 62 };
export const trayVisible = (s: Village) => s.scene === 'pickVillage' || (s.scene === 'defense' && s.towers < TOWER_COUNT);
/** The build menu: down the right edge, or on an upright phone a row of three over the prompt. */
export const trayCard = (s: Village, index: number): Rect => {
  const step = s.scene === 'defense' ? TRAY.towerStep : TRAY.villageStep;
  if (isPortrait(s)) {
    const middle = (s.view.left + s.view.right) / 2;
    // Room under each card for its price, then the prompt.
    const y = hudBottom(s) - PANEL.height - 16 - 34 - TRAY.card;
    return { x: middle + (index - 1) * step - TRAY.card / 2, y, w: TRAY.card, h: TRAY.card };
  }
  const top = Math.max(TRAY.top, (s.safe.top + s.safe.bottom) / 2 - step * 1.5 + 4);
  return { x: hudRight(s) - TRAY.card - 4, y: top + index * step, w: TRAY.card, h: TRAY.card };
};

export const PANEL = { width: 440, height: 54 };
/** The parchment prompt along the bottom, centred on the screen. */
export const panelRect = (s: Village): Rect => {
  const middle = (Math.max(s.view.left, -240) + Math.min(s.view.right, STAGE.width + 240)) / 2;
  const width = s.scene === 'confirm' ? 330 : PANEL.width;
  return { x: middle - width / 2, y: hudBottom(s) - PANEL.height - 16, w: width, h: PANEL.height };
};
export const CHECK_RADIUS = 21;
/** The green tick at the panel's right end, inside its gold frame; a little high, so its lip clears the frame too. */
export const checkButton = (s: Village): Point => {
  const p = panelRect(s);
  return { x: p.x + p.w - 40, y: p.y + p.h / 2 - 3 };
};

/** The two peasants to pick from, side by side under the intro's prompt: a portrait over a tick. */
export const peonChoice = (kind: PeonKind): Rect => {
  const x = STAGE.width / 2 + (kind === 'male' ? -90 : 90) - 60;
  return { x, y: 160, w: 120, h: 170 };
};
export const peonPortrait = (kind: PeonKind): Point => {
  const r = peonChoice(kind);
  return { x: r.x + r.w / 2, y: r.y + 58 };
};
export const peonCheck = (kind: PeonKind): Point => {
  const r = peonChoice(kind);
  return { x: r.x + r.w / 2, y: r.y + r.h - 26 };
};

const FOREST_BOX = (() => {
  const xs = FOREST.map((t) => t.x);
  const ys = FOREST.map((t) => t.y);
  return { x: Math.min(...xs) - 70, y: Math.min(...ys) - 130, w: Math.max(...xs) - Math.min(...xs) + 140, h: Math.max(...ys) - Math.min(...ys) + 170 };
})();
export const FOREST_TOP: Point = { x: FOREST_BOX.x + FOREST_BOX.w / 2, y: FOREST_BOX.y + FOREST_BOX.h * 0.3 };
export const FOREST_MIDDLE: Point = { x: FOREST_BOX.x + FOREST_BOX.w / 2, y: FOREST_BOX.y + FOREST_BOX.h / 2 };
/** Half the forest's width, world px, for the glow round it. */
export const FOREST_REACH = FOREST_BOX.w / 2;

export const finished = (s: Village) => s.phase === 'won' || s.phase === 'lost';
export const resultVisible = (s: Village) => finished(s) && s.endTime >= RESULT_REVEAL;
export const isStoreTarget = (s: Village) => resultVisible(s) && s.endTime >= RESULT_REVEAL + 0.6;
export const isUp = (s: Village, b: { at: number }) => b.at <= s.time;
export const aliveRaiders = (s: Village) => s.raiders.filter((r) => r.diedAt === null);

/** Where the tutorial hand taps for the current step, on the stage; null when nothing waits on a tap. */
export const hintPoint = (s: Village): Point | null => {
  switch (s.scene) {
    case 'intro':
      return s.pickedAt === null ? peonCheck('male') : null;
    case 'forest':
      return toScreen(s, FOREST_MIDDLE);
    case 'confirm':
      return checkButton(s);
    case 'collect':
      return s.collectedAt === null ? toScreen(s, s.piles[0] ?? FOREST_MIDDLE) : null;
    case 'pickVillage': {
      const r = trayCard(s, 1);
      return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    }
    case 'defense': {
      if (s.towers >= TOWER_COUNT) return null;
      const r = trayCard(s, s.towers % TOWER_KINDS.length);
      return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    }
    default:
      return null;
  }
};

// ---------- effects ----------

const puffs = (s: Village, at: Point, count: number, size: number, spread: number, alpha = 0.85) => {
  for (let i = 0; i < count; i++) {
    const angle = s.random.between(0, Math.PI * 2);
    const reach = s.random.between(0.2, 1) * spread;
    s.puffs.push({
      x: at.x + Math.cos(angle) * reach,
      y: at.y + Math.sin(angle) * reach * 0.6,
      vx: Math.cos(angle) * s.random.between(6, 22),
      vy: -s.random.between(6, 18),
      size: size * s.random.between(0.7, 1.15),
      grow: size * 0.9,
      age: -s.random.between(0, 0.12),
      life: s.random.between(0.9, 1.4),
      alpha,
    });
  }
};

/** Loot leaves `from` (world px) for its counter; the counter itself is credited at once and eases up. */
const fly = (s: Village, kind: Resource, from: Point, count: number) => {
  const at = toScreen(s, from);
  for (let i = 0; i < count; i++) {
    s.coins.push({ kind, x: at.x + s.random.between(-16, 16), y: at.y + s.random.between(-12, 8), age: 0, delay: i * 0.06 });
  }
};

const earn = (s: Village, kind: Resource, amount: number, from: Point, coins: number, label = true) => {
  s[kind] += amount;
  fly(s, kind, from, coins);
  if (!label || amount <= 0) return;
  const at = toScreen(s, from);
  const color = kind === 'gold' ? '#ffe066' : kind === 'food' ? '#ffb78a' : '#9cf06a';
  spawnFloater(s, { x: at.x + (kind === 'food' ? 18 : 0), y: at.y - (kind === 'gold' ? 22 : 4), text: `+${amount.toLocaleString('en-US')}`, color, size: 22, lifetime: 1.1 });
};

// ---------- the steps ----------

const pick = (s: Village, kind: PeonKind) => {
  s.peonKind = kind;
  s.pickedAt = s.time;
  cue(s, 'pop');
  startMusic(s);
};

const startMusic = (s: Village) => {
  if (s.musicOn) return;
  s.musicOn = true;
  cue(s, 'music');
};

/** Halfway through the clouds: the town is gone and the forest it grew from stands in the meadow. */
const toForest = (s: Village) => {
  s.teaser = false;
  s.buildings = [];
  s.walls = [];
  s.roadsAt = null;
  s.trees = FOREST.map((t, i) => ({
    ...t,
    goneAt: null,
    thicket: i < THICKET_COUNT,
    hits: i < THICKET_COUNT ? FELLING.thicketHits : FELLING.treeHits,
    claimed: false,
    hitAt: null,
    fellAt: null,
    fall: 1,
  }));
  s.piles = LOOT.map((t) => ({ ...t, goneAt: null }));
  s.decor = DECOR.map((t) => ({ ...t, goneAt: null }));
  lookAt(s, SHOTS.forest, 0);
};

const confirmForest = (s: Village) => {
  enter(s, 'confirm');
  cue(s, 'tap');
};

const peon = (s: Village, kind: PeonKind, at: Point): Peon => ({
  kind,
  x: at.x,
  y: at.y,
  action: 'idle',
  heading: 'e',
  facing: 1,
  since: s.time,
  goal: null,
  bornAt: s.time,
  goneAt: null,
  tree: null,
  hits: 0,
});

/** The picked peon walks in, and the rest of the crew comes running from all round the forest. */
const startClearing = (s: Village) => {
  enter(s, 'clearing');
  cue(s, 'tap');
  lookAt(s, SHOTS.clearing, CAMERA_SECONDS.long);
  const picked = s.peonKind ?? 'male';
  const other: PeonKind = picked === 'male' ? 'female' : 'male';
  s.peons = [peon(s, picked, PEON.start), ...CREW.map((at, i) => peon(s, i % 2 ? picked : other, at))];
  s.peons.forEach((p) => claimTree(s, p));
};

/** How far a frame reaches above the point it stands on, and how wide it is, world px. */
const heightOf = (sprite: string) => {
  const frame = FRAMES[sprite];
  return frame ? (frame[5] / frame[6]) * WORLD_PER_HD : 40;
};
const widthOf = (sprite: string) => {
  const frame = FRAMES[sprite];
  return frame ? (frame[2] / frame[6]) * WORLD_PER_HD : 40;
};

/** Where a woodcutter stands to fell `tree`: at its front, on the side it comes from. */
const chopSpot = (tree: Tree, side: 1 | -1): Point => {
  const spot = tree.thicket ? FELLING.thicket : FELLING.tree;
  return { x: tree.x - side * spot.x, y: tree.y + spot.y };
};

/** The woodcutter takes the nearest tree nobody has taken yet and heads for it. */
const claimTree = (s: Village, p: Peon) => {
  let best: Tree | null = null;
  let nearest = Infinity;
  for (const t of s.trees) {
    if (t.claimed) continue;
    const d = distance(p, chopSpot(t, p.x <= t.x ? 1 : -1));
    if (d < nearest) [best, nearest] = [t, d];
  }
  if (!best) {
    if (p.action !== 'celebrate') Object.assign(p, { action: 'idle', since: s.time, goal: null });
    return;
  }
  best.claimed = true;
  p.tree = best;
  p.hits = 0;
  const side: 1 | -1 = p.x <= best.x ? 1 : -1;
  best.fall = side;
  Object.assign(p, { action: 'run', since: s.time, goal: chopSpot(best, side) });
};

const chips = (s: Village, at: Point, count: number, side: 1 | -1) => {
  for (let i = 0; i < count; i++) {
    s.bits.push({
      kind: 'chip',
      x: at.x,
      y: at.y,
      z: s.random.between(6, 14),
      vx: -side * s.random.between(14, 62) + s.random.between(-22, 22),
      vy: s.random.between(-14, 22),
      vz: s.random.between(100, 180),
      spin: s.random.between(10, 22),
      turn: s.random.between(0, 16),
      age: 0,
      life: s.random.between(1, 1.5),
      resting: false,
    });
  }
};

/** Leaves shaken loose from the canopy of `tree`, drifting down. */
const leaves = (s: Village, tree: Tree, count: number, spread = 1) => {
  const width = widthOf(tree.sprite) * (tree.thicket ? 0.6 : 0.4) * spread;
  const height = heightOf(tree.sprite);
  for (let i = 0; i < count; i++) {
    s.bits.push({
      kind: 'leaf',
      x: tree.x + s.random.between(-width, width) / 2,
      y: tree.y + s.random.between(-6, 10),
      z: height * s.random.between(0.45, 0.85),
      vx: s.random.between(-14, 14),
      vy: 0,
      vz: -s.random.between(26, 46),
      spin: s.random.between(2.5, 5),
      turn: s.random.between(0, Math.PI * 2),
      age: 0,
      life: s.random.between(1.6, 2.3),
      resting: false,
    });
  }
};

/** An axe blow lands: chips fly off the trunk, the tree shudders and sheds leaves. */
const hitTree = (s: Village, p: Peon, tree: Tree) => {
  tree.hitAt = s.time;
  tree.hits--;
  p.hits++;
  const at = tree.thicket ? { x: p.x + p.facing * 15, y: p.y - 4 } : { x: tree.x - p.facing * 3, y: tree.y - 2 };
  chips(s, at, tree.thicket ? 7 : 6, p.facing);
  leaves(s, tree, tree.thicket ? 8 : 5);
  cue(s, 'hit');
  if (tree.hits <= 0) fell(s, tree);
};

const fell = (s: Village, tree: Tree) => {
  tree.fellAt = s.time;
  if (tree.thicket) {
    later(s, 0.12, (state) => {
      tree.goneAt = state.time;
      puffs(state, { x: tree.x, y: tree.y - 12 }, 3, 30, 46, 0.6);
      leaves(state, tree, 18, 1.3);
      cue(state, 'whoosh');
    });
    return;
  }
  cue(s, 'whoosh');
  later(s, FELLING.fall, (state) => {
    tree.goneAt = state.time;
    const reach = heightOf(tree.sprite) * 0.7;
    const land = { x: tree.x + tree.fall * reach, y: tree.y + 2 };
    puffs(state, land, 2, 14, reach * 0.3, 0.5);
    leaves(state, { ...tree, x: land.x }, 10, 1.2);
    chips(state, land, 3, tree.fall === 1 ? -1 : 1);
    cue(state, 'hit');
  });
};

/** Every tree is down: the crew cheers, then the gold the forest hid is there to take. */
const cleared = (s: Village) => {
  s.clearedAt = s.time;
  cue(s, 'sparkle');
  s.peons.forEach((p) => Object.assign(p, { action: 'celebrate', since: s.time + s.random.between(0, 0.25), goal: null, tree: null }));
  later(s, 1.1, (state) => enter(state, 'collect'));
};

const collect = (s: Village) => {
  s.collectedAt = s.time;
  const share = Math.round(ECONOMY.forestGold / s.piles.length);
  s.piles.forEach((pile, i) => {
    const amount = i === s.piles.length - 1 ? ECONOMY.forestGold - share * i : share;
    earn(s, 'gold', amount, { x: pile.x, y: pile.y - 16 }, 5, false);
    pile.goneAt = s.time + 0.35;
    puffs(s, { x: pile.x, y: pile.y - 10 }, 2, 24, 12);
  });
  const middle = s.piles[0] ?? FOREST_MIDDLE;
  const at = toScreen(s, middle);
  spawnFloater(s, { x: at.x, y: at.y - 40, text: `+${ECONOMY.forestGold.toLocaleString('en-US')}`, color: '#ffe066', size: 30, lifetime: 1.3 });
  earn(s, 'speed', ECONOMY.forestSpeed, middle, 3, false);
  cue(s, 'coin');
  later(s, 1.3, (state) => {
    enter(state, 'pickVillage');
    lookAt(state, SHOTS.village, CAMERA_SECONDS.short);
    const camp = state.decor[0] ?? { x: -300, y: 0 };
    state.peons.forEach((p, i) => {
      const goal = i === 0 ? { x: -250, y: 150 } : { x: camp.x + state.random.between(-30, 30), y: camp.y + state.random.between(4, 22) };
      Object.assign(p, { action: 'walk', since: state.time, goal });
    });
  });
};

const found = (s: Village, index: number) => {
  enter(s, 'founding');
  s.village = index;
  s.gold -= ECONOMY.villageCost;
  s.spentAt = s.time;
  const counter = counterIcon(s, 'gold');
  spawnFloater(s, { x: counter.x + 70, y: counter.y + 26, text: `-${ECONOMY.villageCost.toLocaleString('en-US')}`, color: '#ff6a4a', size: 20, lifetime: 1.2 });
  cue(s, 'tap');
  puffs(s, { x: 0, y: 0 }, 14, 70, 150);
  VILLAGES[index].buildings.forEach((b, i) => {
    const delay = FOUNDING.first + i * FOUNDING.gap;
    s.buildings.push(built(b, 'core', s.time + delay));
    later(s, delay, (state) => {
      puffs(state, { x: b.x, y: b.y - 10 }, i ? 4 : 8, i ? 40 : 60, b.footprint * 12);
      spawnBurst(state, state.random, b.x, b.y, '#d9c79b', { count: 12, speed: 90, size: 3, lifetime: 0.5 });
      cue(state, i ? 'pop' : 'boom');
    });
  });
  const done = FOUNDING.first + VILLAGES[index].buildings.length * FOUNDING.gap;
  later(s, done, (state) => {
    earn(state, 'speed', ECONOMY.villageSpeed, { x: 0, y: -60 }, 3);
    cue(state, 'merge');
  });
  later(s, done + FOUNDING.settle, (state) => {
    enter(state, 'defense');
    state.peons.forEach((p) => (p.goneAt ??= state.time));
  });
};

const placeTower = (s: Village, kind: number) => {
  if (s.towers >= TOWER_COUNT) return;
  const slot = TOWER_SLOTS[s.towers];
  const tower = TOWER_KINDS[kind];
  s.buildings.push(built({ ...slot, sprite: tower.sprite, footprint: 2 }, 'tower', s.time, tower.key));
  puffs(s, { x: slot.x, y: slot.y - 10 }, 5, 40, 24);
  spawnBurst(s, s.random, slot.x, slot.y, '#d9c79b', { count: 12, speed: 90, size: 3, lifetime: 0.5 });
  cue(s, 'pop');
  if (s.roadsAt === null) {
    s.roadsAt = s.time;
    lookAt(s, SHOTS.defense, CAMERA_SECONDS.short);
  }
  const length = Math.hypot(slot.x, slot.y / ISO) || 1;
  const from = { x: (slot.x / length) * RAIDER.spawnDistance, y: ((slot.y / ISO / length) * RAIDER.spawnDistance) * ISO };
  s.waves.push({ from, left: WAVES[s.towers], next: s.time + 0.9 });
  earn(s, 'speed', ECONOMY.towerSpeed, { x: slot.x, y: slot.y - 40 }, 1);
  s.towers++;
  s.lastTowerAt = s.time;
  s.idle = 0;
};

const startGrowing = (s: Village) => {
  enter(s, 'growing');
  lookAt(s, SHOTS.town, CAMERA_SECONDS.long);
  s.decor.forEach((d, i) => {
    later(s, GROWING.decor + i * 0.08, (state) => {
      d.goneAt = state.time;
      puffs(state, { x: d.x, y: d.y - 20 }, 3, 34, 20);
    });
  });
  const remaining = { gold: ECONOMY.final.gold - s.gold, food: ECONOMY.final.food - s.food, speed: ECONOMY.final.speed - s.speed };
  const share = (total: number, i: number) => Math.floor((total * (i + 1)) / HOMES.length) - Math.floor((total * i) / HOMES.length);
  HOMES.forEach((h, i) => {
    const delay = GROWING.homes + i * GROWING.homeGap;
    s.buildings.push(built(h, 'home', s.time + delay));
    later(s, delay, (state) => {
      puffs(state, { x: h.x, y: h.y - 10 }, 3, 36, h.footprint * 10);
      cue(state, 'pop');
      earn(state, 'gold', share(remaining.gold, i), { x: h.x, y: h.y - 30 }, 1, false);
      earn(state, 'food', share(remaining.food, i), { x: h.x + 8, y: h.y - 24 }, 1, false);
      earn(state, 'speed', share(remaining.speed, i), { x: h.x, y: h.y - 30 }, 0, false);
    });
  });
  const wallStart = GROWING.homes + HOMES.length * GROWING.homeGap + 0.2;
  WALL_PIECES.forEach((p, i) => {
    s.walls.push({ sprite: p.sprite, x: p.x, y: p.y, at: s.time + wallStart + i / GROWING.wallRate });
  });
  const wallEnd = wallStart + WALL_PIECES.length / GROWING.wallRate;
  later(s, wallStart, (state) => cue(state, 'merge'));
  later(s, wallEnd + GROWING.hold, finish);
};

/** The victory screen's stars land in the medal one after another, each with its sound. */
const stepVictory = (s: Village, before: number) => {
  VICTORY_STARS.forEach((at, i) => {
    const landing = RESULT_REVEAL + at + STAR_DROP;
    if (before < landing && s.endTime >= landing) cue(s, i === VICTORY_STARS.length - 1 ? 'sparkle' : 'pop');
  });
};

const finish = (s: Village) => {
  s.phase = 'won';
  enter(s, 'victory');
  s.doneAt = s.time;
  s.endTime = 0;
  cue(s, 'win');
};

// ---------- input ----------

export const handlePointer = (s: Village, e: GamePointerEvent) => {
  if (e.phase !== 'down' || finished(s)) return;
  s.idle = 0;
  const world = toWorld(s, e);
  switch (s.scene) {
    case 'intro':
      if (s.pickedAt !== null) return;
      for (const kind of ['male', 'female'] as const) if (inside(e, peonChoice(kind))) pick(s, kind);
      return;
    case 'forest':
      startMusic(s);
      if (inside(world, FOREST_BOX) || inside(e, panelRect(s))) confirmForest(s);
      return;
    case 'confirm':
      if (distance(e, checkButton(s)) <= CHECK_RADIUS + 12 || inside(world, FOREST_BOX)) startClearing(s);
      return;
    case 'collect':
      if (s.collectedAt === null) collect(s);
      return;
    case 'pickVillage':
      for (let i = 0; i < VILLAGES.length; i++) if (inside(e, trayCard(s, i))) found(s, i);
      return;
    case 'defense':
      for (let i = 0; i < TOWER_KINDS.length; i++) if (inside(e, trayCard(s, i))) placeTower(s, i);
      return;
    default:
  }
};

// ---------- the simulation ----------

/** Steeper than this (radians off the horizontal) and a walker is drawn going up or down the diagonal. */
const DIAGONAL = 0.3;
const headingOf = (dx: number, dy: number): Heading => {
  const slope = Math.atan2(dy, Math.abs(dx));
  return slope < -DIAGONAL ? 'ne' : slope > DIAGONAL ? 'se' : 'e';
};

const stepPeon = (s: Village, p: Peon, dt: number) => {
  if ((p.action !== 'walk' && p.action !== 'run') || !p.goal) return;
  const dx = p.goal.x - p.x;
  const dy = p.goal.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) {
    p.goal = null;
    p.since = s.time;
    if (p.tree && s.scene === 'clearing') {
      p.action = 'chop';
      p.facing = p.tree.fall;
      p.heading = 'ne';
    } else {
      p.action = 'idle';
      if (s.scene !== 'clearing' && p !== s.peons[0]) p.goneAt ??= s.time;
    }
    return;
  }
  const stride = Math.min(d, (p.action === 'run' ? PEON.run : PEON.speed) * dt);
  p.x += (dx / d) * stride;
  p.y += (dy / d) * stride;
  p.facing = dx >= 0 ? 1 : -1;
  p.heading = headingOf(dx, dy);
};

/** Each swing lands halfway through the clip; the last one a tree needs fells it, and the woodcutter moves on. */
const stepChopping = (s: Village, p: Peon) => {
  if (p.action !== 'chop' || !p.tree) return;
  const landed = Math.floor((s.time - p.since) / CHOP_SWING + 0.5);
  if (landed > p.hits && p.tree.hits > 0) hitTree(s, p, p.tree);
  if (p.tree.hits > 0) return;
  // Finish the follow-through, then go for the next tree.
  if (s.time - p.since < (p.hits - 0.5) * CHOP_SWING + 0.22) return;
  p.tree = null;
  claimTree(s, p);
};

const stepCrew = (s: Village, dt: number) => {
  for (const p of s.peons) {
    stepPeon(s, p, dt);
    stepChopping(s, p);
  }
  if (s.scene !== 'clearing' || s.clearedAt !== null || !s.trees.length) return;
  if (s.trees.every((t) => t.goneAt !== null && s.time - t.goneAt >= 0.15)) cleared(s);
};

const GRAVITY = 560;

const stepBits = (s: Village, dt: number) => {
  for (const b of s.bits) {
    b.age += dt;
    if (b.resting) continue;
    if (b.kind === 'chip') {
      b.vz -= GRAVITY * dt;
      b.turn += b.spin * dt;
    } else {
      b.vx += Math.sin(b.age * 3.2 + b.turn) * 40 * dt;
      b.vx *= 1 - Math.min(1, dt * 1.5);
      b.turn += b.spin * dt;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (b.z > 0) continue;
    b.z = 0;
    if (b.kind === 'chip' && b.vz < -60) {
      b.vz *= -0.3;
      b.vx *= 0.45;
      b.vy *= 0.45;
      continue;
    }
    b.resting = true;
  }
  s.bits = s.bits.filter((b) => b.age < b.life);
};

const spawnRaider = (s: Village, wave: Wave) => {
  const side = { x: -wave.from.y / ISO, y: wave.from.x * ISO };
  const length = Math.hypot(side.x, side.y) || 1;
  const offset = s.random.between(-70, 70);
  s.raiders.push({
    id: s.nextId++,
    x: wave.from.x + (side.x / length) * offset,
    y: wave.from.y + (side.y / length) * offset,
    hp: RAIDER.hp,
    maxHp: RAIDER.hp,
    heading: 'e',
    facing: 1,
    bornAt: s.time,
    diedAt: null,
    attackAt: -1,
    moving: true,
  });
};

const stepWaves = (s: Village) => {
  for (const wave of s.waves) {
    while (wave.left > 0 && s.time >= wave.next) {
      spawnRaider(s, wave);
      wave.left--;
      wave.next += RAIDER.gap;
    }
  }
  s.waves = s.waves.filter((w) => w.left > 0);
};

const stepRaiders = (s: Village, dt: number) => {
  for (const r of aliveRaiders(s)) {
    const reach = Math.hypot(r.x, r.y / ISO);
    r.moving = reach > RAIDER.halt;
    r.facing = r.x <= 0 ? 1 : -1;
    r.heading = headingOf(-r.x, -r.y);
    if (!r.moving) {
      if (s.time - r.attackAt > 0.9) r.attackAt = s.time;
      continue;
    }
    const step = Math.min(reach - RAIDER.halt, RAIDER.speed * dt);
    r.x -= (r.x / (reach || 1)) * step;
    r.y -= ((r.y / ISO / (reach || 1)) * step) * ISO;
  }
  s.raiders = s.raiders.filter((r) => {
    if (r.diedAt === null || s.time - r.diedAt < CORPSE_SECONDS) return true;
    s.graves.push({ x: r.x, y: r.y, at: s.time });
    return false;
  });
};

/** Where an archer tower's crossbowman stands on its deck, world px. */
export const towerDeck = (t: Point): Point => ({
  x: t.x + TOWER_DECK.x * WORLD_PER_HD * TOWER_SCALE,
  y: t.y + TOWER_DECK.y * WORLD_PER_HD * TOWER_SCALE,
});

/** Where an archer tower's crossbowman stands, and the top of any other tower: where shots leave from. */
export const towerMuzzle = (t: Built): Point => {
  if (t.tower === 'archer') {
    const deck = towerDeck(t);
    return { x: deck.x, y: deck.y - 10 };
  }
  return { x: t.x, y: t.y - heightOf(t.sprite) * TOWER_SCALE * 0.78 };
};

const stepTowers = (s: Village, dt: number) => {
  const alive = aliveRaiders(s);
  for (const t of s.buildings) {
    if (t.kind !== 'tower' || !t.tower || !isUp(s, t) || s.teaser) continue;
    const spec = DEFENSE[t.tower];
    t.cooldown -= dt;
    if (t.cooldown > 0) continue;
    let victim: Raider | null = null;
    let nearest = spec.range;
    for (const r of alive) {
      const d = distance(t, r);
      if (d <= nearest) [victim, nearest] = [r, d];
    }
    if (!victim) continue;
    t.cooldown = spec.cooldown;
    t.shotAt = s.time;
    t.aim = { x: victim.x, y: victim.y };
    const from = towerMuzzle(t);
    const d = distance(from, victim);
    s.shots.push({
      x0: from.x, y0: from.y, x1: victim.x, y1: victim.y - 12, age: 0,
      duration: d / spec.speed, arc: d * spec.arc, raider: victim.id, damage: spec.damage, fire: t.tower === 'fire',
    });
    cue(s, 'whoosh');
  }
};

const killed = (s: Village, r: Raider) => {
  r.diedAt = s.time;
  const i = s.kills++ % ECONOMY.raiderGold.length;
  earn(s, 'gold', ECONOMY.raiderGold[i], { x: r.x, y: r.y - 30 }, 3);
  earn(s, 'food', ECONOMY.raiderFood[i], { x: r.x, y: r.y - 30 }, 3);
  spawnBurst(s, s.random, r.x, r.y - 14, '#ffe08a', { count: 10, speed: 110, size: 2.4, lifetime: 0.6, hasGravity: true });
  cue(s, 'coin');
};

const stepShots = (s: Village, dt: number) => {
  for (const shot of s.shots) {
    shot.age += dt;
    const r = s.raiders.find((raider) => raider.id === shot.raider);
    if (r && r.diedAt === null) {
      shot.x1 = r.x;
      shot.y1 = r.y - 12;
    }
    if (shot.age < shot.duration || !r || r.diedAt !== null) continue;
    r.hp -= shot.damage;
    cue(s, 'hit');
    spawnBurst(s, s.random, r.x, r.y - 12, '#d8c19a', { count: 4, speed: 50, size: 2, lifetime: 0.3 });
    if (r.hp <= 0) killed(s, r);
  }
  s.shots = s.shots.filter((shot) => shot.age < shot.duration);
};

const stepPuffs = (s: Village, dt: number) => {
  for (const p of s.puffs) {
    p.age += dt;
    if (p.age < 0) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.size += p.grow * dt;
  }
  s.puffs = s.puffs.filter((p) => p.age < p.life);
};

const stepCoins = (s: Village, dt: number) => {
  for (const c of s.coins) {
    c.age += dt;
    if (c.age - c.delay >= COIN_FLIGHT && c.age - c.delay - dt < COIN_FLIGHT) cue(s, 'coin');
  }
  s.coins = s.coins.filter((c) => c.age - c.delay < COIN_FLIGHT);
  const ease = Math.min(1, dt * 4);
  for (const kind of RESOURCES) {
    s.shown[kind] += (s[kind] - s.shown[kind]) * ease;
    if (Math.abs(s[kind] - s.shown[kind]) < 1) s.shown[kind] = s[kind];
  }
};

const runTimeline = (s: Village) => {
  while (true) {
    const due = s.timeline.filter((e) => e.at <= s.time).sort((a, b) => a.at - b.at)[0];
    if (!due) return;
    s.timeline.splice(s.timeline.indexOf(due), 1);
    due.run(s);
  }
};

const stepScene = (s: Village) => {
  const since = s.time - s.sceneAt;
  switch (s.scene) {
    case 'intro':
      if (s.pickedAt === null && s.idle >= AUTO.intro) pick(s, 'male');
      if (s.pickedAt !== null && s.time - s.pickedAt >= 0.9) enter(s, 'travel');
      return;
    case 'travel':
      if (s.teaser && since >= TRAVEL_SECONDS / 2) toForest(s);
      if (since >= TRAVEL_SECONDS) enter(s, 'forest');
      return;
    case 'forest':
      if (s.idle >= AUTO.forest) confirmForest(s);
      return;
    case 'confirm':
      if (s.idle >= AUTO.confirm) startClearing(s);
      return;
    case 'collect':
      if (s.collectedAt === null && s.idle >= AUTO.collect) collect(s);
      return;
    case 'pickVillage':
      if (s.idle >= AUTO.pickVillage) found(s, 1);
      return;
    case 'defense':
      if (s.towers < TOWER_COUNT && s.idle >= AUTO.tower) placeTower(s, s.towers % TOWER_KINDS.length);
      if (
        s.towers >= TOWER_COUNT &&
        !s.waves.length &&
        !aliveRaiders(s).length &&
        s.lastTowerAt !== null &&
        s.time - s.lastTowerAt >= DEFENSE_SETTLE
      ) {
        startGrowing(s);
      }
      return;
    default:
  }
};

export const step = (s: Village, dt: number) => {
  s.time += dt;
  stepEffectsLayer(s, dt);
  stepCamera(s);
  stepPuffs(s, dt);
  stepCoins(s, dt);
  stepBits(s, dt);
  if (finished(s)) {
    const before = s.endTime;
    s.endTime += dt;
    stepVictory(s, before);
    return;
  }
  s.idle += dt;
  runTimeline(s);
  stepCrew(s, dt);
  stepWaves(s);
  stepRaiders(s, dt);
  stepTowers(s, dt);
  stepShots(s, dt);
  stepScene(s);
};
