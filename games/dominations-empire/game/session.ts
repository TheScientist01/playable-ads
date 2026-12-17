import { easeInOutQuad } from '../../../runtime/easing';
import { spawnBurst, spawnFloater, stepEffectsLayer, type EffectsLayer } from '../../../runtime/effects';
import { createRandom, type Random } from '../../../runtime/random';
import {
  AUTO,
  CREW,
  DEFENSE,
  ECONOMY,
  FELLING,
  MEDIEVAL,
  OPENING_SECONDS,
  PEON,
  PORTRAIT,
  RAID_BANDS,
  RAID_SETTLE,
  RAID_TOWERS,
  RAIDER,
  RESULT_REVEAL,
  RISING,
  SHOTS,
  STAGE,
  STAR_DROP,
  TAP_REACH,
  TOWER_SCALE,
  VICTORY_STARS,
  type Shot as CameraShot,
} from './config';
import {
  AGES,
  DECOR,
  FOREST,
  FRAMES,
  HOMES,
  MEDIEVAL_TOWERS,
  PALISADE_PIECES,
  STONE_TOWERS,
  THICKET_COUNT,
  TILE,
  TOWER_DECK,
  TOWER_SLOTS,
  WALL_PIECES,
  WORLD_PER_HD,
  type Building,
  type Placed,
} from './village-art';

import type { SoundCue } from '../../../runtime/sound';
import type { GamePointerEvent, MiniGamePhase, Point } from '../../../runtime/types';

/**
 * The story: a tribe's camp boxed in by forest (`hook`) clears it (`clearing`), rises to the Stone Age
 * (`ageUp`, then `rising`), beats off a barbarian raid from new towers (`raid`), rises to the Medieval
 * Age and spreads into a walled town (`ageUp`, `rising`), and wins (`victory`).
 */
export type Scene = 'hook' | 'clearing' | 'ageUp' | 'rising' | 'raid' | 'victory';
/** 0 the camp, 1 the Stone Age, 2 the Medieval Age. */
export type Age = 0 | 1 | 2;

export type Rect = { x: number; y: number; w: number; h: number };
export type View = { left: number; top: number; right: number; bottom: number };
export type Heading = 'e' | 'ne' | 'se';
export type PeonKind = 'male' | 'female';
export type Resource = 'gold' | 'food';

export type Peon = {
  kind: PeonKind;
  x: number;
  y: number;
  action: 'walk' | 'run' | 'chop' | 'celebrate' | 'idle' | 'talk';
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
/** A tree, rock or ruin on the ground until `goneAt`. */
export type Prop = Placed & { goneAt: number | null };
/**
 * A tree of the forest, or a thicket of them. Each blow that lands shakes it, the viewer's with a
 * flash (`struckAt`); the last one fells it: a tree topples away from the blow (`fall` is its side),
 * a thicket sinks into its dust.
 */
export type Tree = Prop & {
  thicket: boolean;
  hits: number;
  claimed: boolean;
  hitAt: number | null;
  struckAt: number | null;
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
  /** When it goes up, and when it gives way to the next age's; scheduled buildings wait for their moment. */
  at: number;
  goneAt: number | null;
  /** Lies on the ground, like the camp's clearing round its fire: everything stands in front of it. */
  flat: boolean;
  tower?: string;
  slot?: number;
  cooldown: number;
  shotAt: number;
  aim: Point | null;
};
export type WallPiece = { sprite: string; x: number; y: number; at: number; goneAt: number | null };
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
/** Loot flying into a counter; stage px, fixed when it set off. */
export type Coin = { kind: Resource; x: number; y: number; age: number; delay: number };
export type Grave = { x: number; y: number; at: number; goneAt: number | null };
/** A sparkle flaring where something new went up, world px. */
export type Glint = { x: number; y: number; at: number; size: number };
/** The ring a tap leaves on the glass, stage px. */
export type Ripple = { x: number; y: number; at: number };
export type Band = { from: Point; left: number; next: number };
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
  age: Age;
  /** When the last age-up began: its flash, god rays and banner run off it. */
  ageAt: number | null;
  clearingAt: number | null;
  clearedAt: number | null;
  raidAt: number | null;
  raidWonAt: number | null;
  /** The tribe, round its fire until the first tap; then the woodcutters. */
  peons: Peon[];
  trees: Tree[];
  decor: Prop[];
  bits: Bit[];
  buildings: Built[];
  roadsAt: number | null;
  walls: WallPiece[];
  /** Towers the viewer has built in the raid. */
  towers: number;
  lastTowerAt: number | null;
  raiders: Raider[];
  bands: Band[];
  shots: Shot[];
  graves: Grave[];
  puffs: Puff[];
  coins: Coin[];
  glints: Glint[];
  ripples: Ripple[];
  kills: number;
  gold: number;
  food: number;
  shown: Record<Resource, number>;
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
  /** The visible area clear of notches and system bars, where the HUD goes. */
  safe: View;
};

const CUE_GAP: Partial<Record<SoundCue, number>> = { hit: 0.12, whoosh: 0.09, coin: 0.1, pop: 0.06, boom: 0.15 };
export const COIN_FLIGHT = 0.7;
export const CORPSE_SECONDS = 1.1;
export const GLINT_SECONDS = 0.6;
export const RIPPLE_SECONDS = 0.45;
/** The game's chop clip is 12 frames at 12 fps, one swing a second; played `chopRate` times as fast. */
const CHOP_SWING = 1 / PEON.chopRate;
/** A tile's height over its width: the grid's squash on screen. */
const ISO = TILE.height / TILE.width;
export const RAIDERS_TOTAL = RAID_BANDS.reduce((sum, n) => sum + n, 0);
/** Where the camp's fire burns, which the tribe stands round. */
const FIRE: Point = { x: 0, y: 8 };

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const inside = (p: Point, r: Rect) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/** The camp's and the Stone Age's Town Centers are clearings with huts at their corners: they lie flat. */
const FLAT = new Set(['TownCenter_0m', 'TownCenter_1m_1']);

const built = (b: Building, at: number, kind?: Built['kind'], tower?: string, slot?: number): Built => ({
  sprite: b.sprite,
  x: b.x,
  y: b.y,
  flip: b.flip,
  footprint: b.footprint,
  kind: kind ?? (b.sprite.startsWith('TownCenter') || b.footprint >= 3 ? 'core' : 'home'),
  at,
  goneAt: null,
  flat: FLAT.has(b.sprite),
  tower,
  slot,
  cooldown: 0.4,
  shotAt: -1,
  aim: null,
});

const tribe = (): Peon[] =>
  CREW.map((at, i) => {
    const facing: 1 | -1 = at.x <= FIRE.x ? 1 : -1;
    return {
      kind: i % 2 ? 'female' : 'male',
      x: at.x,
      y: at.y,
      action: i % 3 === 0 ? 'idle' : 'talk',
      heading: at.y < FIRE.y ? 'se' : 'e',
      facing,
      since: -i * 0.37,
      goal: null,
      bornAt: -10,
      goneAt: null,
      tree: null,
      hits: 0,
    };
  });

export const createVillage = (seed: number): Village => ({
  phase: 'playing',
  scene: 'hook',
  sceneAt: 0,
  time: 0,
  idle: 0,
  camera: { ...SHOTS.hook },
  cameraFrom: { ...SHOTS.hook },
  cameraTo: { ...SHOTS.forest },
  cameraAt: 0,
  cameraSeconds: OPENING_SECONDS,
  age: 0,
  ageAt: null,
  clearingAt: null,
  clearedAt: null,
  raidAt: null,
  raidWonAt: null,
  peons: tribe(),
  trees: FOREST.map((t, i) => ({
    ...t,
    goneAt: null,
    thicket: i < THICKET_COUNT,
    hits: i < THICKET_COUNT ? FELLING.thicketHits : FELLING.treeHits,
    claimed: false,
    hitAt: null,
    struckAt: null,
    fellAt: null,
    fall: 1,
  })),
  decor: DECOR.map((t) => ({ ...t, goneAt: null })),
  bits: [],
  buildings: AGES.camp.map((b) => built(b, -10)),
  roadsAt: null,
  walls: [],
  towers: 0,
  lastTowerAt: null,
  raiders: [],
  bands: [],
  shots: [],
  graves: [],
  puffs: [],
  coins: [],
  glints: [],
  ripples: [],
  kills: 0,
  gold: 0,
  food: 0,
  shown: { gold: 0, food: 0 },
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
/**
 * Where a call-out that sits `y` px down a landscape screen goes: on an upright phone, in the band
 * between the HUD and the town, so it covers neither.
 */
export const bandY = (s: Village, y: number) => (isPortrait(s) ? y - 92 + s.safe.top + (STAGE.height / 2 - s.safe.top) * 0.42 : y);
export const screenMiddle = (s: Village) => (Math.max(s.view.left, -240) + Math.min(s.view.right, STAGE.width + 240)) / 2;
export const RESOURCES: Resource[] = ['gold', 'food'];
/** The counters along the top left: gold, then food, each led by its icon. */
export const counterIcon = (s: Village, kind: Resource): Point => ({ x: hudLeft(s) + 18 + RESOURCES.indexOf(kind) * 140, y: hudTop(s) + 22 });

export const PANEL = { width: 440, height: 54 };
/** The parchment prompt along the bottom, centred on the screen. */
export const panelRect = (s: Village): Rect => {
  const middle = screenMiddle(s);
  return { x: middle - PANEL.width / 2, y: hudBottom(s) - PANEL.height - 16, w: PANEL.width, h: PANEL.height };
};

/** The green AGE UP button, centred at the bottom while the next age waits. */
export const ageButton = (s: Village): Rect => {
  const w = 250;
  const h = 58;
  return { x: screenMiddle(s) - w / 2, y: hudBottom(s) - h - 34, w, h };
};

export const finished = (s: Village) => s.phase === 'won' || s.phase === 'lost';
export const resultVisible = (s: Village) => finished(s) && s.endTime >= RESULT_REVEAL;
export const isStoreTarget = (s: Village) => resultVisible(s) && s.endTime >= RESULT_REVEAL + 0.6;
export const isUp = (s: Village, b: { at: number }) => b.at <= s.time;
export const aliveRaiders = (s: Village) => s.raiders.filter((r) => r.diedAt === null);
export const standingTrees = (s: Village) => s.trees.filter((t) => t.fellAt === null);

/** How far the town is on its way to the next age: the forest felled, then the raiders beaten. */
export const ageProgress = (s: Village) => {
  if (s.scene === 'ageUp' || s.age >= 2) return 1;
  if (s.age === 0) return 1 - standingTrees(s).length / s.trees.length;
  return s.kills / RAIDERS_TOTAL;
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

/** The middle of a tree's crown, where a tap means it. */
export const treeMiddle = (t: Placed): Point => ({ x: t.x, y: t.y - heightOf(t.sprite) * 0.4 });

/** The tree the hand points at on the first frame: the nearest on the camp's right, in plain view. */
const HOOK_AIM: Point = { x: 150, y: 40 };
/** The tree the hand points at while the forest falls: the standing one nearest the camp. */
const nextTree = (s: Village, from: Point) => {
  let best: Tree | null = null;
  let nearest = Infinity;
  for (const t of standingTrees(s)) {
    const d = distance(from, t);
    if (d < nearest) [best, nearest] = [t, d];
  }
  return best;
};

/** The first raid plot without a tower, or null once they all stand. */
export const nextPlot = (s: Village): number | null => {
  for (let i = 0; i < RAID_TOWERS; i++) if (!towerOn(s, i)) return i;
  return null;
};
export const towerOn = (s: Village, slot: number) => s.buildings.find((b) => b.kind === 'tower' && b.slot === slot && b.goneAt === null) ?? null;
export const plotsOpen = (s: Village) => s.scene === 'raid' && s.towers < RAID_TOWERS;

/** Where the tutorial hand taps for the current step, on the stage; null when nothing waits on a tap. */
export const hintPoint = (s: Village): Point | null => {
  switch (s.scene) {
    case 'hook': {
      const tree = nextTree(s, HOOK_AIM);
      return tree ? toScreen(s, treeMiddle(tree)) : null;
    }
    case 'clearing': {
      const tree = nextTree(s, FIRE);
      return tree ? toScreen(s, treeMiddle(tree)) : null;
    }
    case 'ageUp': {
      if (s.time - s.sceneAt < AGE_UP_ARMED) return null;
      const r = ageButton(s);
      return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    }
    case 'raid': {
      const slot = nextPlot(s);
      return slot === null ? null : toScreen(s, TOWER_SLOTS[slot]);
    }
    default:
      return null;
  }
};
/** The AGE UP screen takes a tap once it has risen in, so the tap that ended the step before cannot skip it. */
export const AGE_UP_ARMED = 0.4;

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

const glints = (s: Village, at: Point, count: number, spread: number, size = 30) => {
  for (let i = 0; i < count; i++) {
    s.glints.push({
      x: at.x + s.random.between(-spread, spread),
      y: at.y + s.random.between(-spread, spread) * 0.6,
      at: s.time + s.random.between(0, 0.3),
      size: size * s.random.between(0.7, 1.25),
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

/** `label` is the size of the "+amount" that floats up where it was won; 0 for none. */
const earn = (s: Village, kind: Resource, amount: number, from: Point, coins: number, label = 22) => {
  s[kind] += amount;
  fly(s, kind, from, coins);
  if (!label || amount <= 0) return;
  const at = toScreen(s, from);
  const color = kind === 'gold' ? '#ffe066' : '#ffb78a';
  spawnFloater(s, { x: at.x + (kind === 'food' ? 18 : 0), y: at.y - (kind === 'gold' ? 22 : 4), text: `+${amount.toLocaleString('en-US')}`, color, size: label, lifetime: 1 });
};

const startMusic = (s: Village) => {
  if (s.musicOn) return;
  s.musicOn = true;
  cue(s, 'music');
};

// ---------- the forest ----------

/** The first tap: the whole tribe takes up its axes, and the tree tapped takes the first blow. */
const startClearing = (s: Village, tap: Point | null) => {
  enter(s, 'clearing');
  s.clearingAt = s.time;
  startMusic(s);
  cue(s, 'tap');
  s.peons.forEach((p) => claimTree(s, p));
  if (tap) strike(s, tap);
};

/** Where a woodcutter stands to fell `tree`: at its front, on the side it comes from. */
const chopSpot = (tree: Tree, side: 1 | -1): Point => {
  const spot = tree.thicket ? FELLING.thicket : FELLING.tree;
  return { x: tree.x - side * spot.x, y: tree.y + spot.y };
};

/** The woodcutter takes the nearest tree nobody has taken yet and runs for it. */
const claimTree = (s: Village, p: Peon) => {
  let best: Tree | null = null;
  let nearest = Infinity;
  for (const t of s.trees) {
    if (t.claimed || t.fellAt !== null) continue;
    const d = distance(p, chopSpot(t, p.x <= t.x ? 1 : -1));
    if (d < nearest) [best, nearest] = [t, d];
  }
  if (!best) {
    p.tree = null;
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

const chips = (s: Village, at: Point, count: number, side: 1 | -1, power = 1) => {
  for (let i = 0; i < count; i++) {
    s.bits.push({
      kind: 'chip',
      x: at.x,
      y: at.y,
      z: s.random.between(6, 14),
      vx: (-side * s.random.between(14, 62) + s.random.between(-22, 22)) * power,
      vy: s.random.between(-14, 22) * power,
      vz: s.random.between(100, 180) * Math.sqrt(power),
      spin: s.random.between(10, 22),
      turn: s.random.between(0, 16),
      age: 0,
      life: s.random.between(1, 1.5),
      resting: false,
    });
  }
};

/** Leaves shaken loose from the crown of `tree`, drifting down. */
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

/** A blow lands on `tree` from `side`: chips fly off the trunk, the tree shudders and sheds leaves. */
const blow = (s: Village, tree: Tree, at: Point, side: 1 | -1, power: number) => {
  tree.hitAt = s.time;
  tree.hits--;
  chips(s, at, Math.round((tree.thicket ? 7 : 6) * power), side, power);
  leaves(s, tree, Math.round((tree.thicket ? 8 : 5) * power));
  cue(s, 'hit');
  if (tree.hits <= 0) fell(s, tree);
};

/** A woodcutter's swing lands. */
const hitTree = (s: Village, p: Peon, tree: Tree) => {
  p.hits++;
  const at = tree.thicket ? { x: p.x + p.facing * 15, y: p.y - 4 } : { x: tree.x - p.facing * 3, y: tree.y - 2 };
  blow(s, tree, at, p.facing, 1);
};

/** The viewer's own blow: the standing tree nearest the tap takes a heavier hit, with a flash. */
const strike = (s: Village, tap: Point) => {
  let best: Tree | null = null;
  let nearest = TAP_REACH;
  for (const t of standingTrees(s)) {
    const d = distance(tap, treeMiddle(t));
    if (d < nearest) [best, nearest] = [t, d];
  }
  if (!best) return;
  const side: 1 | -1 = tap.x <= best.x ? 1 : -1;
  if (!best.claimed) best.fall = side;
  best.struckAt = s.time;
  spawnBurst(s, s.random, best.x, best.y - heightOf(best.sprite) * 0.3, '#fff1b0', { count: 10, speed: 130, size: 2.6, lifetime: 0.4 });
  blow(s, best, { x: best.x - side * 4, y: best.y - 4 }, side, 1.5);
};

const fell = (s: Village, tree: Tree) => {
  tree.fellAt = s.time;
  tree.claimed = true;
  earn(s, 'gold', tree.thicket ? ECONOMY.thicket : ECONOMY.tree, { x: tree.x, y: tree.y - heightOf(tree.sprite) * 0.5 }, tree.thicket ? 3 : 2, tree.thicket ? 21 : 16);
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

/** Every tree is down: the tribe cheers, and the next age is within reach. */
const cleared = (s: Village) => {
  s.clearedAt = s.time;
  cue(s, 'sparkle');
  s.peons.forEach((p) => Object.assign(p, { action: 'celebrate', since: s.time + s.random.between(0, 0.25), goal: null, tree: null }));
  later(s, 0.9, readyToAgeUp);
};

// ---------- the ages ----------

const readyToAgeUp = (s: Village) => {
  enter(s, 'ageUp');
  cue(s, 'sparkle');
};

const ageUp = (s: Village) => {
  s.age = s.age === 0 ? 1 : 2;
  s.ageAt = s.time;
  enter(s, 'rising');
  cue(s, 'boom');
  cue(s, 'merge');
  if (s.age === 1) riseToStone(s);
  else riseToMedieval(s);
};

/** A building of the age before goes in a puff of dust. */
const pull = (s: Village, b: Built, delay: number) => {
  b.goneAt = s.time + delay;
  later(s, delay, (state) => puffs(state, { x: b.x, y: b.y - 12 }, b.flat ? 5 : 2, b.flat ? 40 : 28, b.footprint * 12, 0.6));
};

/** A building of the new age drops in with dust and sparkle. */
const raise = (s: Village, b: Built, sound: SoundCue = 'pop') => {
  s.buildings.push(b);
  later(s, b.at - s.time, (state) => {
    const big = b.kind === 'core' && b.sprite.startsWith('TownCenter');
    puffs(state, { x: b.x, y: b.y - 10 }, big ? 5 : 3, big ? 44 : 28, b.footprint * 12, 0.65);
    glints(state, { x: b.x, y: b.y - heightOf(b.sprite) * 0.5 }, big ? 7 : 3, b.footprint * 14, big ? 40 : 28);
    spawnBurst(state, state.random, b.x, b.y, '#d9c79b', { count: big ? 18 : 10, speed: 90, size: 3, lifetime: 0.5 });
    cue(state, sound);
  });
};

/** The camp becomes a Stone Age village: its Town Center, huts round it, a palisade round them. */
const riseToStone = (s: Village) => {
  lookAt(s, SHOTS.stone, 1.2);
  s.buildings.forEach((b) => pull(s, b, 0.05));
  s.peons.forEach((p) => {
    const goal = { x: FIRE.x + s.random.between(-30, 30), y: FIRE.y + s.random.between(-14, 14) };
    Object.assign(p, { action: 'run', since: s.time + s.random.between(0, 0.2), goal, tree: null });
  });
  AGES.stone.forEach((b, i) => {
    const delay = i === 0 ? RISING.center : RISING.first + (i - 1) * RISING.gap;
    raise(s, built(b, s.time + delay), i === 0 ? 'boom' : 'pop');
  });
  PALISADE_PIECES.forEach((p, i) => {
    s.walls.push({ sprite: p.sprite, x: p.x, y: p.y, at: s.time + RISING.wallAt + i / RISING.wallRate, goneAt: null });
  });
  later(s, RISING.wallAt, (state) => cue(state, 'merge'));
  later(s, RISING.raidAt, startRaid);
};

/** Barbarians come out of the woods at each plot, and the plots light up for towers. */
const startRaid = (s: Village) => {
  enter(s, 'raid');
  s.raidAt = s.time;
  cue(s, 'boom');
  lookAt(s, SHOTS.raid, 1);
  RAID_BANDS.forEach((count, i) => {
    const slot = TOWER_SLOTS[i];
    const length = Math.hypot(slot.x, slot.y / ISO) || 1;
    const from = { x: (slot.x / length) * RAIDER.spawnDistance, y: (slot.y / ISO / length) * RAIDER.spawnDistance * ISO };
    s.bands.push({ from, left: count, next: s.time + 0.4 + i * RAIDER.bandGap });
  });
};

const placeTower = (s: Village, slot: number) => {
  if (s.scene !== 'raid' || slot >= RAID_TOWERS || towerOn(s, slot)) return;
  const at = TOWER_SLOTS[slot];
  const tower = STONE_TOWERS[slot % STONE_TOWERS.length];
  raise(s, built({ ...at, sprite: tower.sprite, footprint: 2 }, s.time, 'tower', tower.key, slot));
  s.towers++;
  s.lastTowerAt = s.time;
  s.idle = 0;
};

/** The town spreads to the Medieval Age: a palace and its square, new towers, a road, homes, a stone wall. */
const riseToMedieval = (s: Village) => {
  const t = MEDIEVAL;
  later(s, 0.3, (state) => lookAt(state, SHOTS.medieval, 2.2));
  const old = s.buildings.filter((b) => b.goneAt === null);
  old.filter((b) => b.kind !== 'tower').forEach((b, i) => pull(s, b, b.flat ? 0.08 : 0.3 + i * 0.05));
  AGES.medieval.forEach((b, i) => {
    const delay = i === 0 ? t.center : t.sides + (i - 1) * t.sideGap;
    raise(s, built(b, s.time + delay), i === 0 ? 'boom' : 'pop');
  });
  MEDIEVAL_TOWERS.forEach((tower, slot) => {
    const delay = t.towers + slot * t.towerGap;
    const before = towerOn(s, slot);
    if (before) pull(s, before, delay);
    raise(s, built({ ...TOWER_SLOTS[slot], sprite: tower.sprite, footprint: 2 }, s.time + delay + 0.05, 'tower', tower.key, slot));
  });
  s.walls.forEach((w, i) => (w.goneAt = s.time + t.palisade + i / 200));
  s.roadsAt = s.time + t.roads;
  s.graves.forEach((g) => (g.goneAt = s.time + t.decor));
  s.decor.forEach((d, i) => {
    later(s, t.decor + i * 0.06, (state) => {
      d.goneAt = state.time;
      puffs(state, { x: d.x, y: d.y - 20 }, 2, 30, 20, 0.7);
    });
  });
  const remaining = { gold: ECONOMY.final.gold - s.gold, food: ECONOMY.final.food - s.food };
  const share = (total: number, i: number) => Math.floor((total * (i + 1)) / HOMES.length) - Math.floor((total * i) / HOMES.length);
  HOMES.forEach((h, i) => {
    const delay = t.homes + i * t.homeGap;
    s.buildings.push(built(h, s.time + delay, 'home'));
    later(s, delay, (state) => {
      puffs(state, { x: h.x, y: h.y - 10 }, 2, 28, h.footprint * 10, 0.7);
      if (i % 3 === 0) glints(state, { x: h.x, y: h.y - 30 }, 1, 12, 26);
      cue(state, 'pop');
      earn(state, 'gold', share(remaining.gold, i), { x: h.x, y: h.y - 30 }, 1, 0);
      earn(state, 'food', share(remaining.food, i), { x: h.x + 8, y: h.y - 24 }, 1, 0);
    });
  });
  WALL_PIECES.forEach((p, i) => {
    s.walls.push({ sprite: p.sprite, x: p.x, y: p.y, at: s.time + t.walls + i / t.wallRate, goneAt: null });
  });
  const wallEnd = t.walls + WALL_PIECES.length / t.wallRate;
  later(s, t.walls, (state) => cue(state, 'merge'));
  later(s, wallEnd + t.hold, finish);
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

/** The raid plot nearest a tap, if the tap is on or near one still empty. */
const plotAt = (s: Village, world: Point): number | null => {
  let best: number | null = null;
  let nearest = 100;
  for (let i = 0; i < RAID_TOWERS; i++) {
    if (towerOn(s, i)) continue;
    const d = distance(world, TOWER_SLOTS[i]);
    if (d < nearest) [best, nearest] = [i, d];
  }
  return best;
};

export const handlePointer = (s: Village, e: GamePointerEvent) => {
  if (e.phase !== 'down' || finished(s)) return;
  s.idle = 0;
  const world = toWorld(s, e);
  if (s.scene !== 'rising') s.ripples.push({ x: e.x, y: e.y, at: s.time });
  switch (s.scene) {
    case 'hook':
      startClearing(s, world);
      return;
    case 'clearing':
      startMusic(s);
      strike(s, world);
      return;
    case 'ageUp':
      if (s.time - s.sceneAt >= AGE_UP_ARMED) ageUp(s);
      return;
    case 'raid': {
      const slot = plotAt(s, world);
      if (slot !== null) placeTower(s, slot);
      return;
    }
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
  if ((p.action !== 'walk' && p.action !== 'run') || !p.goal || s.time < p.since) return;
  // Someone else felled the tree it was running for: on to the next.
  if (p.tree && p.tree.fellAt !== null && s.scene === 'clearing') {
    claimTree(s, p);
    if (!p.goal) return;
  }
  const goal = p.goal;
  const dx = goal.x - p.x;
  const dy = goal.y - p.y;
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
      if (s.age >= 1) p.goneAt ??= s.time;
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
  if (s.scene !== 'clearing' || s.clearedAt !== null) return;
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

const spawnRaider = (s: Village, band: Band) => {
  const side = { x: -band.from.y / ISO, y: band.from.x * ISO };
  const length = Math.hypot(side.x, side.y) || 1;
  const offset = s.random.between(-70, 70);
  s.raiders.push({
    id: s.nextId++,
    x: band.from.x + (side.x / length) * offset,
    y: band.from.y + (side.y / length) * offset,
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

const stepBands = (s: Village) => {
  for (const band of s.bands) {
    while (band.left > 0 && s.time >= band.next) {
      spawnRaider(s, band);
      band.left--;
      band.next += RAIDER.gap;
    }
  }
  s.bands = s.bands.filter((b) => b.left > 0);
};

/** Raiders march on the palisade and hack at it until a tower brings them down. */
const stepRaiders = (s: Village, dt: number) => {
  for (const r of aliveRaiders(s)) {
    const reach = Math.hypot(r.x, r.y / ISO);
    r.moving = reach > RAIDER.halt;
    r.facing = r.x <= 0 ? 1 : -1;
    r.heading = headingOf(-r.x, -r.y);
    if (!r.moving) {
      if (s.time - r.attackAt > 0.9) {
        r.attackAt = s.time;
        const k = (reach - 24) / (reach || 1);
        later(s, 0.35, (state) => {
          if (r.diedAt !== null) return;
          puffs(state, { x: r.x * k, y: r.y * k - 6 }, 1, 12, 6, 0.55);
          cue(state, 'hit');
        });
      }
      continue;
    }
    const step = Math.min(reach - RAIDER.halt, RAIDER.speed * dt);
    r.x -= (r.x / (reach || 1)) * step;
    r.y -= ((r.y / ISO / (reach || 1)) * step) * ISO;
  }
  s.raiders = s.raiders.filter((r) => {
    if (r.diedAt === null || s.time - r.diedAt < CORPSE_SECONDS) return true;
    s.graves.push({ x: r.x, y: r.y, at: s.time, goneAt: null });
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
    if (t.kind !== 'tower' || !t.tower || !isUp(s, t) || t.goneAt !== null) continue;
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
  s.glints = s.glints.filter((g) => s.time - g.at < GLINT_SECONDS);
  s.ripples = s.ripples.filter((r) => s.time - r.at < RIPPLE_SECONDS);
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
  switch (s.scene) {
    case 'hook':
      if (s.idle >= AUTO.hook) startClearing(s, null);
      return;
    case 'ageUp':
      if (s.idle >= AUTO.ageUp) ageUp(s);
      return;
    case 'raid': {
      const plot = nextPlot(s);
      if (plot !== null && s.idle >= AUTO.tower) placeTower(s, plot);
      if (s.raidWonAt === null && s.towers >= RAID_TOWERS && !s.bands.length && s.kills >= RAIDERS_TOTAL) {
        s.raidWonAt = s.time;
        cue(s, 'sparkle');
      }
      if (s.raidWonAt !== null && s.time - s.raidWonAt >= RAID_SETTLE) readyToAgeUp(s);
      return;
    }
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
  stepBands(s);
  stepRaiders(s, dt);
  stepTowers(s, dt);
  stepShots(s, dt);
  stepScene(s);
};
