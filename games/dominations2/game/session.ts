import { spawnBurst, spawnFloater, stepEffectsLayer, type EffectsLayer } from '../../../runtime/effects';
import { createRandom, type Random } from '../../../runtime/random';
import {
  AUTO_DEPLOY_AFTER,
  BANNER,
  BANNER_ORDER,
  BUILDING,
  DEFEAT_DELAY,
  DEFENSE,
  BASE,
  DEPLOY_MARGIN,
  FIRST_DEPLOY_HINT,
  GOLD_BONUS,
  FORESTS,
  INTERIOR,
  PLATE_SCALE,
  PORTRAIT,
  QUICK_VICTORY_SECONDS,
  RESULT_REVEAL,
  ROUND_SECONDS,
  STAGE,
  STREAM_GAP,
  TARGET_SPECS,
  TRAP,
  TRAPS,
  TRAY_HEIGHT,
  UNIT_KINDS,
  UNITS,
  VICTORY_PAUSE,
  WALL_HP,
  WALL_LINE,
  WALL_SECTION,
  WALL_TOWERS,
  type TargetKind,
  type UnitKind,
} from './config';
import { HD_TO_PLATE, TILE, TOWER_DECK } from './base-art';

import type { SoundCue } from '../../../runtime/sound';
import type { GamePointerEvent, MiniGamePhase, Point } from '../../../runtime/types';

export type Rect = { x: number; y: number; w: number; h: number };
export type Heading = 'e' | 'ne' | 'se';

export type Target = {
  key: string;
  kind: TargetKind;
  sprite: string;
  footprint: number;
  /** The sprite's bounds on the stage. */
  rect: Rect;
  /** Where troops aim: the middle of the footprint. */
  anchor: Point;
  radius: number;
  hp: number;
  maxHp: number;
  gold: number;
  food: number;
  goldTotal: number;
  foodTotal: number;
  destroyedAt: number | null;
  hitAt: number;
  cooldown: number;
  /** When a defence last shot, and at where the troop stood. */
  shotAt: number;
  aim: Point | null;
};

export type Unit = {
  id: number;
  kind: UnitKind;
  variant: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  target: string | null;
  /** Waypoints through a gap in the wall, walked before heading for the target. */
  route: Point[];
  /** The wall section this unit is breaking, if a wall stopped it. */
  wall: string | null;
  cooldown: number;
  attackAt: number;
  facing: 1 | -1;
  /** Which of the game's three drawn directions the troop faces; west is east mirrored by `facing`. */
  heading: Heading;
  diedAt: number | null;
  /** Fans a squad around its target instead of stacking it on one spot. */
  spread: number;
  bornAt: number;
  moving: boolean;
};

export type Shot = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  age: number;
  duration: number;
  arc: number;
  hostile: boolean;
  unitId?: number;
  targetKey?: string;
  damage: number;
};

export type Smoke = { x: number; y: number; vx: number; vy: number; size: number; age: number; life: number; tone: number };
export type Blast = { x: number; y: number; ground: number; size: number; age: number; seed: number };
export type Debris = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  size: number;
  color: string;
  land: number;
  age: number;
};
export type WallSection = {
  key: string;
  a: Point;
  b: Point;
  hp: number;
  maxHp: number;
  /** A span that runs through a tower stands exactly as long as the tower. */
  tower: string | null;
  destroyedAt: number | null;
  hitAt: number;
};
export type LootFly = { kind: 'gold' | 'food'; x: number; y: number; age: number };
/** Troops still to leave one deploy point; `held` while the finger stays down, which keeps them coming. */
export type Stream = { kind: UnitKind; at: Point; left: number; index: number; next: number; held: boolean };
export type Trap = { kind: 'spikes' | 'caltrops'; at: Point; firedAt: number | null };
export type Grave = { x: number; y: number; at: number };
/** A star banner names the badges one blast earned, its medals rising from the building at `from`. */
export type Banner = { kind: 'stars'; at: number; badges: number[]; from: Point } | { kind: 'gold'; at: number };
export type View = { left: number; top: number; right: number; bottom: number };

export type Battle = EffectsLayer & {
  phase: MiniGamePhase;
  time: number;
  elapsed: number;
  units: Unit[];
  targets: Target[];
  walls: WallSection[];
  shots: Shot[];
  smoke: Smoke[];
  blasts: Blast[];
  debris: Debris[];
  loot: LootFly[];
  streams: Stream[];
  holding: Stream | null;
  traps: Trap[];
  /** Where troops fell: the game leaves a gravestone on the spot. */
  graves: Grave[];
  banners: Banner[];
  lost: Record<UnitKind, number>;
  selected: UnitKind;
  stock: Record<UnitKind, number>;
  gold: number;
  food: number;
  shownGold: number;
  shownFood: number;
  idle: number;
  shake: number;
  deploys: number;
  /** Battle time each badge was earned: Town Center, Quick Victory, 50%, 75%, 100%. */
  badges: (number | null)[];
  centerDownAt: number | null;
  wipedAt: number | null;
  endTime: number;
  cues: SoundCue[];
  cueAt: Partial<Record<SoundCue, number>>;
  random: Random;
  nextId: number;
  /** The visible stage area, written by the renderer so the tray can sit on the screen's edge. */
  view: View;
  /** The visible area clear of notches and system bars, where the HUD and tray go. */
  safe: View;
};

const CUE_GAP: Partial<Record<SoundCue, number>> = { hit: 0.11, whoosh: 0.09, coin: 0.12, boom: 0.15 };
const ARROW_SPEED = 380;
const BOLT_SPEED = 460;
const SEPARATION = 13;
/** Troops stop this far short of an intact wall; farther on its far side, so they show above it. */
const WALL_CLEARANCE = 6;
const WALL_CLEARANCE_BEHIND = 16;
/** How much farther troops will walk to use a gap instead of breaking through: a squad takes seconds on a wall. */
const WALL_PENALTY = 240;
/** A troop stopped by the wall walks to an open gap this close instead of starting on the wall. */
const GAP_REACH = 220;
const WALL_DEBRIS = ['#8d8a82', '#a9a397', '#bdb6a6', '#77726a', '#5f5a52'];
const CORPSE_SECONDS = 1.3;
export const BLAST_SECONDS = 1.6;
export const DEBRIS_SECONDS = 2.2;
const DEBRIS_GRAVITY = 560;
const DEBRIS_COLORS = ['#5b3a24', '#7a4a2a', '#8d8a82', '#a9a397', '#b4532f', '#c4672f', '#3b2a1f'];
const BLAST_SIZE: Record<TargetKind, number> = { tower: 44, house: 34, market: 42, farm: 36, center: 70 };
/** A portrait phone: the screen is taller than it is wide. */
export const isPortrait = (s: Battle) => s.view.bottom - s.view.top > s.view.right - s.view.left;
/** How much smaller the battlefield is drawn than the stage: 1 in landscape. */
export const lensZoom = (s: Battle) => (isPortrait(s) ? PORTRAIT.zoom : 1);
/** A battlefield point on screen, and back; the same point in landscape. */
export const toScreen = (s: Battle, p: Point): Point => {
  const z = lensZoom(s);
  const { pivot } = PORTRAIT;
  return z === 1 ? p : { x: pivot.x + (p.x - pivot.x) * z, y: pivot.y + (p.y - pivot.y) * z };
};
export const toWorld = (s: Battle, p: Point): Point => {
  const z = lensZoom(s);
  const { pivot } = PORTRAIT;
  return z === 1 ? { x: p.x, y: p.y } : { x: pivot.x + (p.x - pivot.x) / z, y: pivot.y + (p.y - pivot.y) / z };
};
/** The HUD hangs from the top of the screen in portrait; landscape keeps it on the stage's top edge. */
export const hudTop = (s: Battle) => (isPortrait(s) ? s.safe.top : 0);
/** The middle of the screen across. */
export const hudMiddle = (s: Battle) => (isPortrait(s) ? (s.view.left + s.view.right) / 2 : STAGE.width / 2);
/** The left HUD column follows the screen's left edge, not the stage's. */
export const hudLeft = (s: Battle) => Math.max(s.safe.left, -240) + 12;
export const hudRight = (s: Battle) => Math.min(s.safe.right, STAGE.width) - 12;
/** The game's top-left counters sit side by side, gold then food; portrait stacks them to clear the stars. */
export const lootIcon = (s: Battle, kind: 'gold' | 'food'): Point =>
  isPortrait(s)
    ? { x: hudLeft(s) + 14, y: hudTop(s) + (kind === 'gold' ? 18 : 48) }
    : { x: hudLeft(s) + (kind === 'gold' ? 14 : 134), y: 18 };

/** A tile's height over its width: the grid's squash on screen. */
const ISO = TILE.height / TILE.width;
/**
 * A building's reach, as a share of its footprint's half-width. Measured with `footDistance`, the
 * diamond's sides lie at 0.71 and its corners at 1, so troops stop at its edge, not on its roof.
 */
const FOOTPRINT_FILL = 0.9;
/** Distance to a building on the ground, unsquashing the grid so its footprint's reach is round. */
const footDistance = (p: Point, t: Target) => Math.hypot(p.x - t.anchor.x, (p.y - t.anchor.y) / ISO);

const toRect = ([x0, y0, x1, y1]: readonly [number, number, number, number]): Rect => ({
  x: x0 * PLATE_SCALE,
  y: y0 * PLATE_SCALE,
  w: (x1 - x0) * PLATE_SCALE,
  h: (y1 - y0) * PLATE_SCALE,
});

const createTargets = (): Target[] =>
  TARGET_SPECS.map((spec) => {
    const rect = toRect(spec.plate);
    const building = BUILDING[spec.kind];
    return {
      key: spec.key,
      kind: spec.kind,
      sprite: spec.sprite,
      footprint: spec.footprint,
      rect,
      anchor: { x: spec.anchor[0] * PLATE_SCALE, y: spec.anchor[1] * PLATE_SCALE },
      radius: spec.footprint * TILE.width * PLATE_SCALE * 0.5 * FOOTPRINT_FILL,
      hp: building.hp,
      maxHp: building.hp,
      gold: building.gold,
      food: building.food,
      goldTotal: building.gold,
      foodTotal: building.food,
      destroyedAt: null,
      hitAt: -1,
      cooldown: 0.6,
      shotAt: -1,
      aim: null,
    };
  });

const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

const createWalls = (): WallSection[] => {
  const walls: WallSection[] = [];
  for (let i = 0; i < WALL_LINE.length - 1; i++) {
    const a = WALL_LINE[i];
    const b = WALL_LINE[i + 1];
    const tower = WALL_TOWERS[i] ?? null;
    const pieces = tower ? 1 : Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / WALL_SECTION));
    for (let k = 0; k < pieces; k++) {
      walls.push({
        key: `wall-${walls.length}`,
        a: lerp(a, b, k / pieces),
        b: lerp(a, b, (k + 1) / pieces),
        hp: WALL_HP,
        maxHp: WALL_HP,
        tower,
        destroyedAt: null,
        hitAt: -1,
      });
    }
  }
  return walls;
};

const inward = (w: WallSection, depth: number): Point => {
  const length = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
  const mid = lerp(w.a, w.b, 0.5);
  return { x: mid.x + ((w.b.y - w.a.y) / length) * depth, y: mid.y - ((w.b.x - w.a.x) / length) * depth };
};

const createTraps = (walls: WallSection[]): Trap[] =>
  walls.flatMap((w) => (w.tower && TRAPS[w.tower] ? [{ kind: TRAPS[w.tower], at: inward(w, TRAP.depth), firedAt: null }] : []));

export const createBattle = (seed: number): Battle => {
  const walls = createWalls();
  return {
    phase: 'playing',
    time: 0,
    elapsed: 0,
    units: [],
    targets: createTargets(),
    walls,
    shots: [],
    smoke: [],
    blasts: [],
    debris: [],
    loot: [],
    streams: [],
    holding: null,
    traps: createTraps(walls),
    graves: [],
    banners: [],
    lost: { infantry: 0, archer: 0, rider: 0 },
    selected: 'infantry',
    stock: { infantry: UNITS.infantry.stock, archer: UNITS.archer.stock, rider: UNITS.rider.stock },
    gold: 0,
    food: 0,
    shownGold: 0,
    shownFood: 0,
    idle: 0,
    shake: 0,
    deploys: 0,
    badges: [null, null, null, null, null],
    centerDownAt: null,
    wipedAt: null,
    endTime: 0,
    cues: [],
    cueAt: {},
    random: createRandom(seed),
    nextId: 1,
    particles: [],
    floaters: [],
    view: { left: 0, top: 0, right: STAGE.width, bottom: STAGE.height },
    safe: { left: 0, top: 0, right: STAGE.width, bottom: STAGE.height },
  };
};

export const startBattle = (s: Battle) => {
  s.phase = 'playing';
};

const cue = (s: Battle, sound: SoundCue) => {
  const gap = CUE_GAP[sound] ?? 0;
  const last = s.cueAt[sound];
  if (last !== undefined && s.time - last < gap) return;
  s.cueAt[sound] = s.time;
  s.cues.push(sound);
};

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

const insidePolygon = (p: Point, polygon: readonly Point[]) => {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
};

const nearestOnPolygon = (p: Point, polygon: readonly Point[]) => {
  let best = polygon[0];
  let bestDistance = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j];
    const b = polygon[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    const q = { x: a.x + dx * t, y: a.y + dy * t };
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d < bestDistance) [best, bestDistance] = [q, d];
  }
  return { point: best, distance: bestDistance };
};

/** Moves a point out of a polygon until it is at least `margin` clear of its edge. */
const pushOut = (p: Point, polygon: readonly Point[], margin: number): Point => {
  const inside = insidePolygon(p, polygon);
  const { point, distance: d } = nearestOnPolygon(p, polygon);
  if (!inside && d >= margin) return p;
  const center = polygon.reduce((sum, q) => ({ x: sum.x + q.x / polygon.length, y: sum.y + q.y / polygon.length }), { x: 0, y: 0 });
  let nx = inside ? point.x - p.x : p.x - point.x;
  let ny = inside ? point.y - p.y : p.y - point.y;
  if (Math.hypot(nx, ny) < 0.01) [nx, ny] = [point.x - center.x, point.y - center.y];
  const n = Math.hypot(nx, ny) || 1;
  return { x: point.x + (nx / n) * margin, y: point.y + (ny / n) * margin };
};

export const isOutside = (p: Point) => !insidePolygon(p, BASE);
export const inWoods = (p: Point) => FORESTS.some((forest) => insidePolygon(p, forest));

/** The tray hugs the bottom of the screen; very tall landscape screens keep it near the meadow. */
export const trayTop = (s: Battle) => (isPortrait(s) ? s.safe.bottom : Math.min(s.safe.bottom, STAGE.height + 120)) - TRAY_HEIGHT;

export const CARD = { width: 64, height: 79, gap: 11 };

/** The n-th slot of the tray, counted from the left edge; the troop cards take the first ones. */
export const traySlot = (s: Battle, index: number): Rect => ({
  x: hudLeft(s) + 2 + index * (CARD.width + CARD.gap),
  y: trayTop(s) + 7,
  w: CARD.width,
  h: CARD.height,
});

export const cardRect = (s: Battle, kind: UnitKind): Rect => traySlot(s, UNIT_KINDS.indexOf(kind));

export const endButton = (s: Battle): Rect => ({ x: hudLeft(s), y: hudTop(s) + (isPortrait(s) ? 70 : 38), w: 124, h: 26 });

const inside = (p: Point, r: Rect) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/** Snaps a tap to the nearest open spot in the meadow: outside the walls and out of the woods. */
export const deployPoint = (s: Battle, p: Point): Point => {
  const bottom = Math.min(trayTop(s), STAGE.height + 8) - 10;
  const left = Math.max(24, toWorld(s, { x: s.view.left, y: 0 }).x + 24);
  const right = Math.min(STAGE.width, toWorld(s, { x: s.view.right, y: 0 }).x) - 24;
  let at = p;
  for (let pass = 0; pass < 3; pass++) {
    at = { x: Math.max(left, Math.min(right, at.x)), y: Math.max(24, Math.min(bottom, at.y)) };
    at = pushOut(at, BASE, DEPLOY_MARGIN);
    for (const forest of FORESTS) at = pushOut(at, forest, 14);
  }
  return at;
};

export const finished = (s: Battle) => s.phase === 'won' || s.phase === 'lost';
export const resultVisible = (s: Battle) => finished(s) && s.endTime >= RESULT_REVEAL;
export const isStoreTarget = (s: Battle) => resultVisible(s) && s.endTime >= RESULT_REVEAL + 0.45;
export const aliveUnits = (s: Battle) => s.units.filter((u) => u.diedAt === null);
export const destruction = (s: Battle) =>
  Math.round((100 * s.targets.filter((t) => t.destroyedAt !== null).length) / s.targets.length);
export const quickVictoryLeft = (s: Battle) =>
  s.centerDownAt !== null ? 0 : Math.max(0, 1 - s.elapsed / QUICK_VICTORY_SECONDS);
export const availableLoot = (s: Battle) => ({
  gold: s.targets.reduce((sum, t) => sum + t.gold, 0),
  food: s.targets.reduce((sum, t) => sum + t.food, 0),
});

const nextKind = (s: Battle, from: UnitKind) =>
  [from, ...UNIT_KINDS].find((kind) => s.stock[kind] > 0) ?? null;

export const hintPoint = (s: Battle): Point => {
  if (!s.deploys) return FIRST_DEPLOY_HINT;
  const tower = s.targets.find((t) => t.kind === 'tower' && t.destroyedAt === null);
  const breach = tower ?? s.targets.find((t) => t.kind === 'tower');
  if (!breach) return FIRST_DEPLOY_HINT;
  return deployPoint(s, { x: breach.anchor.x - 95, y: breach.anchor.y + 70 });
};

export const INTRO_SECONDS = 2.8;
export const introVisible = (s: Battle) => s.time < INTRO_SECONDS + 0.4 && s.deploys <= 1;

export const hasTroops = (s: Battle) => UNIT_KINDS.some((kind) => s.stock[kind] > 0);

export const showHint = (s: Battle) =>
  s.phase === 'playing' && s.centerDownAt === null && hasTroops(s) && (s.deploys === 0 || s.idle > 2.4);

const spawn = (s: Battle, stream: Stream) => {
  const spec = UNITS[stream.kind];
  const i = stream.index++;
  s.units.push({
    id: s.nextId++,
    kind: stream.kind,
    variant: s.random.integer(0, 3),
    x: stream.at.x + s.random.between(-4, 4),
    y: stream.at.y + s.random.between(-3, 3),
    hp: spec.hp,
    maxHp: spec.hp,
    target: null,
    route: [],
    wall: null,
    cooldown: s.random.between(0.1, 0.4),
    attackAt: -1,
    facing: 1,
    heading: 'se',
    diedAt: null,
    spread: ((i % spec.squad) - (spec.squad - 1) / 2) / Math.max(1, spec.squad - 1),
    bornAt: s.time,
    moving: false,
  });
  s.stock[stream.kind]--;
  if (s.stock[stream.kind] <= 0) s.selected = nextKind(s, stream.kind) ?? stream.kind;
  spawnBurst(s, s.random, stream.at.x, stream.at.y, '#d9c79b', { count: 5, speed: 50, size: 3, lifetime: 0.35 });
};

/** Lets the next troop out of every deploy point that is due; a held finger keeps the stream going. */
const stepStreams = (s: Battle) => {
  for (const stream of s.streams) {
    while (stream.left > 0 && s.time >= stream.next) {
      if (s.stock[stream.kind] <= 0) {
        stream.left = 0;
        break;
      }
      spawn(s, stream);
      stream.left--;
      stream.next += STREAM_GAP[stream.kind];
      if (!stream.left && stream.held && s.stock[stream.kind] > 0) stream.left = 1;
    }
  }
  s.streams = s.streams.filter((stream) => stream.left > 0);
};

/** Sends a squad of the selected card from `at`; its troops come out one after another. */
export const deploy = (s: Battle, at: Point, auto = false) => {
  const kind = nextKind(s, s.selected);
  if (!kind) return null;
  const stream: Stream = {
    kind,
    at: deployPoint(s, at),
    left: Math.min(UNITS[kind].squad, s.stock[kind]),
    index: 0,
    next: s.time,
    held: false,
  };
  s.streams.push(stream);
  stepStreams(s);
  spawnBurst(s, s.random, stream.at.x, stream.at.y, '#d9c79b', { count: 12, speed: 70, size: 4, lifetime: 0.5 });
  if (!s.deploys) cue(s, 'music');
  s.deploys++;
  if (!auto) s.idle = 0;
  s.wipedAt = null;
  cue(s, 'tap');
  return stream;
};

const finish = (s: Battle, outcome: 'won' | 'lost') => {
  s.phase = outcome;
  s.endTime = 0;
  cue(s, outcome === 'won' ? 'win' : 'lose');
};

const release = (s: Battle) => {
  if (s.holding) s.holding.held = false;
  s.holding = null;
};

export const handlePointer = (s: Battle, e: GamePointerEvent) => {
  if (e.phase === 'move') {
    if (s.holding && !finished(s)) s.holding.at = deployPoint(s, toWorld(s, e));
    return;
  }
  if (e.phase !== 'down') {
    release(s);
    return;
  }
  if (finished(s)) return;
  if (inside(e, endButton(s))) {
    finish(s, s.badges.some((b) => b !== null) ? 'won' : 'lost');
    return;
  }
  for (const kind of UNIT_KINDS) {
    if (!inside(e, cardRect(s, kind))) continue;
    if (s.stock[kind] > 0 && s.selected !== kind) {
      s.selected = kind;
      cue(s, 'pop');
    }
    s.idle = 0;
    return;
  }
  release(s);
  const stream = deploy(s, toWorld(s, e));
  if (!stream) return;
  stream.held = true;
  s.holding = stream;
};

const awardBadge = (s: Battle, index: number) => {
  if (s.badges[index] !== null) return false;
  s.badges[index] = s.time;
  cue(s, 'merge');
  return true;
};

export const bannerHold = (banner: Banner) => (banner.kind === 'stars' ? BANNER.stars : BANNER.gold);

/** Banners share one band, so each waits for the one before it to finish. */
const showBanner = (s: Battle, banner: Banner) => {
  const last = s.banners[s.banners.length - 1];
  s.banners.push({ ...banner, at: last ? Math.max(s.time, last.at + bannerHold(last)) : s.time });
};

/** When a badge's medal reaches its slot by the Destruction readout; null while it is unearned. */
export const badgeLanding = (s: Battle, index: number) => {
  const banner = s.banners.find((b) => b.kind === 'stars' && b.badges.includes(index));
  if (banner) return banner.at + BANNER.stars + BANNER.flight;
  return s.badges[index];
};

const grantLoot = (s: Battle, t: Target, share: number) => {
  const gold = Math.min(t.gold, Math.round(t.goldTotal * share));
  const food = Math.min(t.food, Math.round(t.foodTotal * share));
  t.gold -= gold;
  t.food -= food;
  s.gold += gold;
  s.food += food;
  const from = { x: t.anchor.x + s.random.between(-14, 14), y: t.rect.y + t.rect.h * 0.35 };
  if (gold > 0) s.loot.push({ kind: 'gold', ...from, age: 0 });
  if (food > 0) s.loot.push({ kind: 'food', x: from.x + 10, y: from.y + 6, age: 0 });
};

const destroy = (s: Battle, t: Target) => {
  t.hp = 0;
  t.destroyedAt = s.time;
  const gold = t.gold;
  const food = t.food;
  grantLoot(s, t, 1);
  const top = { x: t.anchor.x, y: t.rect.y + t.rect.h * 0.45 };
  const size = BLAST_SIZE[t.kind];
  const ground = t.rect.y + t.rect.h * 0.82;
  s.blasts.push({ ...top, ground, size, age: 0, seed: s.random.between(0, 1000) });
  const chunks = t.kind === 'center' ? 30 : 16;
  for (let i = 0; i < chunks; i++) {
    const push = s.random.between(-1, 1);
    s.debris.push({
      x: top.x + push * size * 0.3,
      y: top.y + s.random.between(-8, 8),
      vx: push * s.random.between(60, 170) * (size / 44),
      vy: -s.random.between(240, 500),
      angle: s.random.between(0, Math.PI),
      spin: s.random.between(-14, 14),
      size: s.random.between(2.2, 5) * (0.6 + size / 110),
      color: DEBRIS_COLORS[s.random.integer(0, DEBRIS_COLORS.length)],
      land: ground + s.random.between(-14, 16),
      age: 0,
    });
  }
  spawnBurst(s, s.random, top.x, top.y, '#ffcf5a', { count: 16, speed: 170, size: 2.2, lifetime: 0.7, hasGravity: true });
  if (gold > 0) spawnFloater(s, { x: top.x, y: top.y - 18, text: `+${gold.toLocaleString('en-US')}`, color: '#ffe066', size: 22 });
  if (food > 0) spawnFloater(s, { x: top.x, y: top.y + 6, text: `+${food.toLocaleString('en-US')}`, color: '#ffb78a', size: 20 });
  s.shake = Math.max(s.shake, t.kind === 'center' ? 0.7 : 0.35);
  cue(s, 'boom');
  const percent = destruction(s);
  if (t.kind === 'market' && s.targets.every((other) => other.kind !== 'market' || other.destroyedAt !== null)) {
    showBanner(s, { kind: 'gold', at: s.time });
    s.gold += GOLD_BONUS;
  }
  const center = t.kind === 'center';
  if (center) s.centerDownAt = s.time;
  if (t.kind === 'tower') replan(s);
  const reached = [center, center && s.elapsed <= QUICK_VICTORY_SECONDS, percent >= 50, percent >= 75, percent >= 100];
  const earned = BANNER_ORDER.filter((index) => reached[index] && awardBadge(s, index));
  if (earned.length) showBanner(s, { kind: 'stars', at: s.time, badges: earned, from: top });
};

const damage = (s: Battle, t: Target, amount: number) => {
  if (t.destroyedAt !== null) return;
  const dealt = Math.min(amount, t.hp);
  t.hp -= dealt;
  t.hitAt = s.time;
  if (t.hp <= 0) destroy(s, t);
  else grantLoot(s, t, dealt / t.maxHp);
};

const targetOf = (s: Battle, key: string | null) => s.targets.find((t) => t.key === key) ?? null;
const wallOf = (s: Battle, key: string | null) => s.walls.find((w) => w.key === key) ?? null;

export const isOpen = (s: Battle, w: WallSection) =>
  w.tower ? targetOf(s, w.tower)?.destroyedAt !== null : w.destroyedAt !== null;

const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
/** From side `from` of a line to side `to`: over it, or onto it from off it. */
const crosses = (from: number, to: number) => from * to < 0 || (to === 0 && from !== 0);

/**
 * The first standing wall section the straight line from `p` to `q` would pass through. Ending on
 * the line counts: a troop let onto it could step off on either side.
 */
export const wallBetween = (s: Battle, p: Point, q: Point, ignoreTower?: string) =>
  s.walls.find(
    (w) =>
      w.tower !== (ignoreTower ?? '') &&
      crosses(cross(w.a, w.b, p), cross(w.a, w.b, q)) &&
      cross(p, q, w.a) * cross(p, q, w.b) <= 0 &&
      !isOpen(s, w),
  ) ?? null;

/** Ways through the wall: just outside and just inside every open section. */
const gapsOf = (s: Battle) =>
  s.walls
    .filter((w) => isOpen(s, w))
    .map((w) => {
      const length = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
      const out = { x: -(w.b.y - w.a.y) / length, y: (w.b.x - w.a.x) / length };
      const mid = lerp(w.a, w.b, 0.5);
      return { outside: { x: mid.x + out.x * 18, y: mid.y + out.y * 18 }, inside: { x: mid.x - out.x * 18, y: mid.y - out.y * 18 } };
    });

/**
 * The nearest building, counting the walk: through a gap if there is one nearby, otherwise
 * straight at the wall to break it. Archers in range simply shoot over it.
 */
const pickTarget = (s: Battle, u: Unit) => {
  const spec = UNITS[u.kind];
  const gaps = gapsOf(s);
  let best: Target | null = null;
  let route: Point[] = [];
  let bestCost = Infinity;
  for (const t of s.targets) {
    if (t.destroyedAt !== null) continue;
    const direct = distance(u, t.anchor);
    let cost = direct;
    let path: Point[] = [];
    const overWall = spec.ranged && footDistance(u, t) <= t.radius + spec.range;
    if (!overWall && wallBetween(s, u, t.anchor, t.key)) {
      cost = direct + WALL_PENALTY;
      for (const g of gaps) {
        const walk = distance(u, g.outside) + distance(g.outside, g.inside) + distance(g.inside, t.anchor);
        if (walk < cost && !wallBetween(s, u, g.outside) && !wallBetween(s, g.inside, t.anchor, t.key)) {
          [cost, path] = [walk, [g.outside, g.inside]];
        }
      }
    }
    if (cost < bestCost) [best, route, bestCost] = [t, path, cost];
  }
  u.target = best?.key ?? null;
  u.route = route;
};

/** A troop pressed against the wall, closer to its line than this, is still outside it. */
const ON_THE_WALL = 1;

const segmentDistance = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
};

/** True once a troop is through the wall: inside walls are only ever broken from outside. */
export const insideWalls = (p: Point) =>
  insidePolygon(p, INTERIOR) && WALL_LINE.every((b, i) => i === 0 || segmentDistance(p, WALL_LINE[i - 1], b) > ON_THE_WALL);

/** A new gap in the wall: every troop still outside drops the wall it was hacking at and looks again. */
const replan = (s: Battle) => {
  for (const u of s.units) {
    if (u.diedAt !== null || insideWalls(u)) continue;
    u.target = null;
    u.wall = null;
    u.route = [];
  }
};

/** The way in through the nearest open gap within a short walk, if the troop can reach it. */
const nearbyGap = (s: Battle, u: Unit) => {
  let best: ReturnType<typeof gapsOf>[number] | null = null;
  let nearest = GAP_REACH;
  for (const g of gapsOf(s)) {
    const d = distance(u, g.outside);
    if (d < nearest && !wallBetween(s, u, g.outside)) [best, nearest] = [g, d];
  }
  return best;
};

const damageWall = (s: Battle, w: WallSection, amount: number) => {
  if (w.destroyedAt !== null) return;
  w.hp -= amount;
  w.hitAt = s.time;
  if (w.hp > 0) return;
  w.hp = 0;
  w.destroyedAt = s.time;
  const mid = lerp(w.a, w.b, 0.5);
  s.blasts.push({ x: mid.x, y: mid.y - 22, ground: mid.y, size: 24, age: 0.3, seed: s.random.between(0, 1000) });
  for (let i = 0; i < 12; i++) {
    const along = lerp(w.a, w.b, s.random.between(0.1, 0.9));
    s.debris.push({
      x: along.x,
      y: along.y - s.random.between(14, 30),
      vx: s.random.between(-70, 70),
      vy: -s.random.between(90, 200),
      angle: s.random.between(0, Math.PI),
      spin: s.random.between(-12, 12),
      size: s.random.between(1.6, 3),
      color: WALL_DEBRIS[s.random.integer(0, WALL_DEBRIS.length)],
      land: along.y + s.random.between(-8, 8),
      age: 0,
    });
  }
  s.shake = Math.max(s.shake, 0.2);
  cue(s, 'boom');
  replan(s);
};

const hitKey = (s: Battle, key: string, amount: number) => {
  const t = targetOf(s, key);
  if (t) damage(s, t, amount);
  const w = wallOf(s, key);
  if (w) damageWall(s, w, amount);
};

/** Steeper than this (radians off the horizontal) and the troop is drawn walking up or down the diagonal. */
const DIAGONAL = 0.3;
const headingOf = (dx: number, dy: number): Heading => {
  const slope = Math.atan2(dy, Math.abs(dx));
  return slope < -DIAGONAL ? 'ne' : slope > DIAGONAL ? 'se' : 'e';
};

const face = (u: Unit, dx: number, dy: number) => {
  u.facing = dx >= 0 ? 1 : -1;
  u.heading = headingOf(dx, dy);
};

/** Swings or looses at whatever stands at `aim`: a building or a wall section. */
const attack = (s: Battle, u: Unit, key: string, aim: Point) => {
  const spec = UNITS[u.kind];
  face(u, aim.x - u.x, aim.y - u.y);
  if (u.cooldown > 0) return;
  u.cooldown = spec.cooldown * s.random.between(0.85, 1.15);
  u.attackAt = s.time;
  if (spec.ranged) {
    const from = { x: u.x, y: u.y - (u.kind === 'rider' ? 30 : 18) };
    const d = distance(from, aim);
    s.shots.push({
      x0: from.x, y0: from.y, x1: aim.x, y1: aim.y, age: 0,
      duration: d / (u.kind === 'rider' ? BOLT_SPEED : ARROW_SPEED),
      arc: u.kind === 'rider' ? d * 0.06 : d * 0.2,
      hostile: false, targetKey: key, damage: spec.damage,
    });
    cue(s, 'whoosh');
    return;
  }
  hitKey(s, key, spec.damage);
  spawnBurst(s, s.random, (u.x + aim.x) / 2, (u.y + aim.y) / 2 - 6, '#fff3c2', { count: 4, speed: 80, size: 2, lifetime: 0.25 });
  cue(s, 'hit');
};

/** How far a point stands behind (above, on screen) a wall section's line, if it is within its span. */
const behindBy = (w: WallSection, p: Point) => {
  if (p.x < Math.min(w.a.x, w.b.x) || p.x > Math.max(w.a.x, w.b.x)) return null;
  return w.a.y + ((w.b.y - w.a.y) * (p.x - w.a.x)) / (w.b.x - w.a.x || 1) - p.y;
};

/** A standing section the troop, coming from behind it, would walk too close to. */
const wallAhead = (s: Battle, from: Point, to: Point) =>
  s.walls.find((w) => {
    const now = behindBy(w, from);
    const next = behindBy(w, to);
    return now !== null && next !== null && now > 0 && next < WALL_CLEARANCE_BEHIND && next < now && !isOpen(s, w);
  }) ?? null;

const wallAim = (u: Unit, w: WallSection): Point => {
  const dx = w.b.x - w.a.x;
  const dy = w.b.y - w.a.y;
  const t = Math.max(0.1, Math.min(0.9, ((u.x - w.a.x) * dx + (u.y - w.a.y) * dy) / (dx * dx + dy * dy || 1)));
  const on = lerp(w.a, w.b, t);
  return { x: on.x, y: on.y - 16 };
};

const stepUnit = (s: Battle, u: Unit, dt: number) => {
  const spec = UNITS[u.kind];
  u.cooldown -= dt;
  const breaking = wallOf(s, u.wall);
  if (breaking && isOpen(s, breaking)) {
    u.wall = null;
    u.target = null;
  }
  let t = targetOf(s, u.target);
  if (!t || t.destroyedAt !== null) {
    pickTarget(s, u);
    t = targetOf(s, u.target);
  }
  u.moving = false;
  if (!t || s.centerDownAt !== null) return;
  const reach = t.radius + spec.range;
  const inReach = footDistance(u, t) <= reach + 3 && (spec.ranged || !wallBetween(s, u, t.anchor, t.key));
  if (!u.route.length && inReach) {
    const aim = { x: t.anchor.x + s.random.between(-t.radius, t.radius) * 0.5, y: t.anchor.y - t.rect.h * 0.18 };
    attack(s, u, t.key, aim);
    return;
  }
  const inside = insideWalls(u);
  let goal: Point;
  if (u.route.length && distance(u, u.route[0]) < 9) u.route.shift();
  if (u.route.length) {
    goal = u.route[0];
  } else {
    const angle = Math.atan2((u.y - t.anchor.y) / ISO, u.x - t.anchor.x) + u.spread * 0.9;
    const stand = t.radius + Math.max(4, spec.range * 0.85);
    goal = { x: t.anchor.x + Math.cos(angle) * stand, y: t.anchor.y + Math.sin(angle) * stand * ISO };
    // Inside, a spot to shoot from past the wall would be reached by breaking it from within; close in instead.
    if (inside && !insideWalls(goal)) goal = lerp(t.anchor, u, Math.min(1, stand / (footDistance(u, t) || 1)));
  }
  const dx = goal.x - u.x;
  const dy = goal.y - u.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.5) return;
  const stride = Math.min(d, spec.speed * dt);
  const ahead = { x: u.x + (dx / d) * (stride + WALL_CLEARANCE), y: u.y + (dy / d) * (stride + WALL_CLEARANCE) };
  const next = { x: u.x + (dx / d) * stride, y: u.y + (dy / d) * stride };
  if (inside && !insideWalls(next)) return;
  // On the way to a gap the troop hugs the wall, so only an actual crossing stops it.
  const wall = inside ? null : u.route.length ? wallBetween(s, u, next) : (wallBetween(s, u, ahead) ?? wallAhead(s, u, next));
  if (wall) {
    const tower = wall.tower ? targetOf(s, wall.tower) : null;
    const gap = tower || u.route.length ? null : nearbyGap(s, u);
    u.route = [];
    if (tower) {
      attack(s, u, tower.key, { x: tower.anchor.x, y: tower.anchor.y - tower.rect.h * 0.18 });
    } else if (gap) {
      u.wall = null;
      u.route = [gap.outside, gap.inside];
    } else {
      u.wall = wall.key;
      attack(s, u, wall.key, wallAim(u, wall));
    }
    return;
  }
  u.x += (dx / d) * stride;
  u.y += (dy / d) * stride;
  u.moving = true;
  if (Math.abs(dx) > 2) u.facing = dx > 0 ? 1 : -1;
  u.heading = headingOf(dx, dy);
};

const separate = (units: Unit[]) => {
  for (let i = 0; i < units.length; i++) {
    for (let j = i + 1; j < units.length; j++) {
      const a = units[i];
      const b = units[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d >= SEPARATION || d < 0.01) continue;
      const push = (SEPARATION - d) * 0.25;
      a.x -= (dx / d) * push;
      a.y -= (dy / d) * push;
      b.x += (dx / d) * push;
      b.y += (dy / d) * push;
    }
  }
};

const hurt = (s: Battle, u: Unit, amount: number) => {
  u.hp -= amount;
  if (u.hp > 0 || u.diedAt !== null) return;
  u.diedAt = s.time;
  s.lost[u.kind]++;
};

/** Where an archer tower's crossbowman stands on its deck, on the stage. */
export const towerGuard = (t: Target): Point => ({
  x: t.anchor.x + TOWER_DECK.x * HD_TO_PLATE * PLATE_SCALE,
  y: t.anchor.y + TOWER_DECK.y * HD_TO_PLATE * PLATE_SCALE,
});
/** His bolts leave from chest height, this far above his feet. */
const GUARD_CHEST = 12;

const stepDefenses = (s: Battle, dt: number) => {
  if (s.centerDownAt !== null) return;
  const alive = aliveUnits(s);
  for (const t of s.targets) {
    const spec = DEFENSE[t.kind];
    if (!spec || t.destroyedAt !== null) continue;
    t.cooldown -= dt;
    if (t.cooldown > 0) continue;
    const muzzle = t.kind === 'tower' ? towerGuard(t) : { x: t.anchor.x, y: t.rect.y + t.rect.h * 0.3 };
    if (t.kind === 'tower') muzzle.y -= GUARD_CHEST;
    let victim: Unit | null = null;
    let nearest = spec.range;
    for (const u of alive) {
      const d = distance(t.anchor, u);
      if (d <= nearest) [victim, nearest] = [u, d];
    }
    if (!victim) continue;
    t.cooldown = spec.cooldown;
    t.shotAt = s.time;
    t.aim = { x: victim.x, y: victim.y };
    const d = distance(muzzle, victim);
    s.shots.push({
      x0: muzzle.x, y0: muzzle.y, x1: victim.x, y1: victim.y - 10, age: 0,
      duration: d / ARROW_SPEED, arc: d * 0.16, hostile: true, unitId: victim.id, damage: spec.damage,
    });
    cue(s, 'whoosh');
  }
};

const stepShots = (s: Battle, dt: number) => {
  for (const shot of s.shots) {
    shot.age += dt;
    if (shot.hostile) {
      const u = s.units.find((unit) => unit.id === shot.unitId);
      if (u && u.diedAt === null) {
        shot.x1 = u.x;
        shot.y1 = u.y - 10;
      }
    }
    if (shot.age < shot.duration) continue;
    if (shot.hostile) {
      const u = s.units.find((unit) => unit.id === shot.unitId);
      if (u && u.diedAt === null) {
        hurt(s, u, shot.damage);
      }
    } else {
      if (shot.targetKey) hitKey(s, shot.targetKey, shot.damage);
      spawnBurst(s, s.random, shot.x1, shot.y1, '#d8c19a', { count: 3, speed: 50, size: 2, lifetime: 0.3 });
    }
  }
  s.shots = s.shots.filter((shot) => shot.age < shot.duration);
};

export const RUBBLE_BURN = 4;
const FIRES: Record<TargetKind, number> = { center: 5, market: 3, farm: 3, house: 2, tower: 2 };

/** Where a building burns: spots scattered across its roof, fixed per building. */
export const firePoints = (t: Target): Point[] => {
  const fallen = t.destroyedAt !== null;
  const count = fallen ? Math.ceil(FIRES[t.kind] / 2) : FIRES[t.kind];
  const points: Point[] = [];
  for (let i = 0; i < count; i++) {
    const across = count === 1 ? 0.5 : 0.22 + (0.56 * i) / (count - 1);
    const jitter = Math.sin((i + 1) * 12.9898 + t.rect.x * 0.7) * 0.5;
    const lift = fallen ? 0.8 + 0.06 * jitter : (t.kind === 'tower' ? 0.28 : 0.36) + 0.1 * jitter;
    points.push({ x: t.rect.x + t.rect.w * (across + jitter * 0.08), y: t.rect.y + t.rect.h * lift });
  }
  return points;
};

/** How hard a building burns: from 70% health down; its rubble smoulders out within seconds. */
export const burn = (s: Battle, t: Target) => {
  if (t.destroyedAt !== null) return Math.max(0, 0.8 * (1 - (s.time - t.destroyedAt) / RUBBLE_BURN));
  return Math.max(0, Math.min(1, (0.72 - t.hp / t.maxHp) / 0.5));
};

const stepSmoke = (s: Battle, dt: number) => {
  for (const t of s.targets) {
    const heat = burn(s, t);
    if (heat <= 0) continue;
    for (const p of firePoints(t)) {
      if (s.random.next() > heat * dt * 9) continue;
      s.smoke.push({
        x: p.x + s.random.between(-6, 6),
        y: p.y - 8,
        vx: s.random.between(-5, 5) + 7,
        vy: -s.random.between(20, 32),
        size: s.random.between(6, 10),
        age: 0,
        life: s.random.between(1.8, 2.6),
        tone: t.destroyedAt !== null ? s.random.between(0, 0.4) : s.random.between(0.3, 0.8),
      });
    }
  }
  for (const p of s.smoke) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.size += dt * 13;
  }
  s.smoke = s.smoke.filter((p) => p.age < p.life);
};

const stepLoot = (s: Battle, dt: number) => {
  for (const l of s.loot) {
    l.age += dt;
    if (l.age >= LOOT_FLIGHT && l.age - dt < LOOT_FLIGHT) cue(s, 'coin');
  }
  s.loot = s.loot.filter((l) => l.age < LOOT_FLIGHT);
  const ease = Math.min(1, dt * 5);
  s.shownGold += (s.gold - s.shownGold) * ease;
  s.shownFood += (s.food - s.shownFood) * ease;
  if (Math.abs(s.gold - s.shownGold) < 1) s.shownGold = s.gold;
  if (Math.abs(s.food - s.shownFood) < 1) s.shownFood = s.food;
};

export const LOOT_FLIGHT = 0.75;

/** A troop that walks onto a hidden trap springs it: everyone close by is hurt. */
const stepTraps = (s: Battle, alive: Unit[]) => {
  for (const trap of s.traps) {
    if (trap.firedAt !== null || !alive.some((u) => distance(u, trap.at) <= TRAP.trigger)) continue;
    trap.firedAt = s.time;
    for (const u of alive) {
      if (distance(u, trap.at) > TRAP.reach) continue;
      hurt(s, u, TRAP.damage);
    }
    spawnBurst(s, s.random, trap.at.x, trap.at.y, '#cdbb92', { count: 14, speed: 90, size: 3, lifetime: 0.5 });
    s.shake = Math.max(s.shake, 0.15);
    cue(s, 'hit');
  }
};

const stepDebris = (s: Battle, dt: number) => {
  for (const d of s.debris) {
    d.age += dt;
    if (d.vy === 0 && d.vx === 0) continue;
    d.vy += DEBRIS_GRAVITY * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.angle += d.spin * dt;
    if (d.vy > 0 && d.y >= d.land) {
      d.y = d.land;
      d.vx = 0;
      d.vy = 0;
    }
  }
  s.debris = s.debris.filter((d) => d.age < DEBRIS_SECONDS);
};

export const step = (s: Battle, dt: number) => {
  s.time += dt;
  stepEffectsLayer(s, dt);
  s.shake = Math.max(0, s.shake - dt * 1.6);
  for (const b of s.blasts) b.age += dt;
  s.blasts = s.blasts.filter((b) => b.age < BLAST_SECONDS);
  stepDebris(s, dt);
  stepSmoke(s, dt);
  stepLoot(s, dt);
  if (finished(s)) {
    release(s);
    s.endTime += dt;
    stepShots(s, dt);
    return;
  }
  s.elapsed += dt;
  s.idle += dt;
  if (s.holding) s.idle = 0;
  if (s.idle >= AUTO_DEPLOY_AFTER && s.centerDownAt === null && deploy(s, hintPoint(s), true)) {
    s.idle = AUTO_DEPLOY_AFTER - 3.2;
  }
  if (s.centerDownAt === null) stepStreams(s);
  const alive = aliveUnits(s);
  const start = alive.map((u) => ({ x: u.x, y: u.y }));
  alive.forEach((u) => stepUnit(s, u, dt));
  const before = alive.map((u) => ({ x: u.x, y: u.y }));
  separate(alive);
  alive.forEach((u, i) => {
    if (wallBetween(s, before[i], u)) Object.assign(u, before[i]);
    // A stride and a shove that each stop short of a wall joint can still add up to a crossing.
    if (wallBetween(s, start[i], u)) Object.assign(u, start[i]);
  });
  stepTraps(s, alive);
  stepDefenses(s, dt);
  stepShots(s, dt);
  s.units = s.units.filter((u) => {
    if (u.diedAt === null || s.time - u.diedAt < CORPSE_SECONDS) return true;
    s.graves.push({ x: u.x, y: u.y, at: s.time });
    return false;
  });

  if (s.centerDownAt !== null) {
    if (s.time >= (badgeLanding(s, 0) ?? s.centerDownAt) + VICTORY_PAUSE) finish(s, 'won');
    return;
  }
  const outOfTroops = UNIT_KINDS.every((kind) => s.stock[kind] <= 0) && aliveUnits(s).length === 0;
  if (outOfTroops) {
    s.wipedAt ??= s.time;
    if (s.time - s.wipedAt >= DEFEAT_DELAY) finish(s, s.badges.some((b) => b !== null) ? 'won' : 'lost');
    return;
  }
  if (s.elapsed >= ROUND_SECONDS) finish(s, s.badges.some((b) => b !== null) ? 'won' : 'lost');
};
