import { stepEffectsLayer, type EffectsLayer } from '../../../runtime/effects';
import { clamp01, easeInOutQuad, lerp } from '../../../runtime/easing';
import { createRandom, type Random } from '../../../runtime/random';
import { ATLAS_TO_WORLD, BASE_FRAMES, TILE, WALLS } from './base-art';
import {
  AFTER_RALLY,
  BATTLE_CLOCK,
  BIG_BLASTS,
  BUILDINGS,
  CAMERA,
  DEFENSE,
  FINAL_PERCENT,
  HAND_POINT,
  HAND_POINT_ARCHERS,
  OPENING_FALLS,
  OPENING_POOL,
  PORTRAIT_CAMERA,
  PORTRAIT_STAGE,
  RESULT,
  STAGE,
  SWEEP,
  TIMELINE,
  TROOP_KINDS,
  TROOPS,
  WORLD,
  type BuildingKind,
  type TroopKind,
} from './config';

import type { SoundCue } from '../../../runtime/sound';
import type { GamePointerEvent, MiniGamePhase, Point } from '../../../runtime/types';

export type Rect = { x: number; y: number; w: number; h: number };
export type View = { left: number; top: number; right: number; bottom: number };

export type Building = {
  key: string;
  kind: BuildingKind;
  sprite: string;
  /** The sprite's bounds in world px. */
  rect: Rect;
  /** Where troops aim: the middle of the footprint. */
  anchor: Point;
  /** Footprint as an ellipse: troops stand on its rim. */
  rx: number;
  ry: number;
  /** 1 = untouched, 0 = gone. */
  hp: number;
  /** When troops started hitting it; its health runs down from there to its fall. */
  engagedAt: number | null;
  fallAt: number | null;
  destroyedAt: number | null;
  hitAt: number;
  cooldown: number;
};

export type Unit = {
  id: number;
  kind: TroopKind;
  x: number;
  y: number;
  hp: number;
  target: string | null;
  /** Where around the target this unit stands (radians around the footprint). */
  angle: number;
  cooldown: number;
  attackAt: number;
  facing: 1 | -1;
  /** Which of the game's three drawn headings it shows; west is east mirrored by `facing`. */
  heading: Heading;
  diedAt: number | null;
  bornAt: number;
  moving: boolean;
  /** The 0.2 s scatter out of the drop point. */
  scatter: Point;
  /** A personal stride, so a block does not march in lockstep. */
  pace: number;
};

export type Shot = {
  kind: 'arrow' | 'bolt';
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  age: number;
  duration: number;
  arc: number;
  unitId?: number;
};

export type FxKind = 'blast' | 'flag' | 'puff' | 'spark' | 'muzzle' | 'crack' | 'smoke' | 'motion' | 'dust';
export type Fx = { kind: FxKind; x: number; y: number; age: number; life: number; size: number; seed: number; vx?: number; vy?: number };
export type Shard = { x: number; y: number; vx: number; vy: number; z: number; vz: number; spin: number; angle: number; size: number; sprite: 0 | 1 | 2; age: number; life: number };
export type LootFly = { kind: 'gold' | 'food'; x: number; y: number; age: number; delay: number };
export type Trap = { kind: 'ambush' | 'spikes'; x: number; y: number; at: number };
export type Heading = 'e' | 'ne' | 'se';
/** One wall segment; it crumbles when the army walks into it. */
export type Wall = { sprite: string; x: number; y: number; brokenAt: number | null };
export type Hold = { at: Point; next: number };

export type Battle = EffectsLayer & {
  phase: MiniGamePhase;
  time: number;
  /** Time since the result card opened. */
  endTime: number;
  buildings: Building[];
  walls: Wall[];
  /** Where troops fell: the game marks each with a gravestone. */
  graves: { x: number; y: number; at: number }[];
  units: Unit[];
  shots: Shot[];
  fx: Fx[];
  shards: Shard[];
  loot: LootFly[];
  traps: Trap[];
  stock: Record<TroopKind, number>;
  deployed: Record<TroopKind, number>;
  selected: TroopKind;
  /** When the first squad landed: the battle clock starts there. */
  firstDropAt: number | null;
  pikemenDoneAt: number | null;
  archersDoneAt: number | null;
  rallyAt: number | null;
  rallyTarget: string | null;
  rallyMarkAt: number;
  /** A second rally once the card recharges. */
  rallies: number;
  /** Seconds since the viewer last touched the game. */
  idle: number;
  userTaps: number;
  nextAuto: number;
  hold: Hold | null;
  /** Falls queued before the rally, in order. */
  opening: number;
  sweep: number;
  percent: number;
  percentAt: number;
  /** When each star lit: 50% Damage, 75% Damage, Town Center. */
  stars: [number | null, number | null, number | null];
  bannerAt: number | null;
  centerDownAt: number | null;
  zoomAt: number;
  zoomPower: number;
  shake: number;
  cues: SoundCue[];
  cueAt: Partial<Record<SoundCue, number>>;
  random: Random;
  nextId: number;
  /** Written by the renderer: the visible stage area and the part clear of notches. */
  view: View;
  safe: View;
};

const CUE_GAP: Partial<Record<SoundCue, number>> = { hit: 0.09, whoosh: 0.08, coin: 0.1, boom: 0.12, tap: 0.06 };
const SEPARATION = 9;
export const CORPSE_SECONDS = 0.7;
export const BLAST_SECONDS = 1.1;
const SHOT_ARROW_SPEED = 520;
const SHOT_BOLT_SPEED = 620;
/** How long troops chip at a building before it falls, at most. */
const SIEGE_SECONDS = 1.6;
const RALLY_RETARGET_SECONDS = 3;

/** How close (world px) a troop gets before a wall segment gives way. */
const WALL_REACH = 20;

const spriteRect = (name: string, x: number, y: number): Rect => {
  const [, , w, h, ox, oy] = BASE_FRAMES[name];
  return { x: x - ox * ATLAS_TO_WORLD, y: y - oy * ATLAS_TO_WORLD, w: w * ATLAS_TO_WORLD, h: h * ATLAS_TO_WORLD };
};

export const createBattle = (seed: number): Battle => ({
  phase: 'playing',
  time: 0,
  endTime: 0,
  buildings: BUILDINGS.map((spec) => ({
    key: spec.key,
    kind: spec.kind,
    sprite: spec.sprite,
    rect: spriteRect(spec.sprite, spec.x, spec.y),
    anchor: { x: spec.x, y: spec.y },
    rx: (spec.footprint * TILE.width) / 2 * 0.8,
    ry: (spec.footprint * TILE.height) / 2 * 0.8,
    hp: 1,
    engagedAt: null,
    fallAt: null,
    destroyedAt: null,
    hitAt: -1,
    cooldown: 0.5,
  })),
  walls: WALLS.map((w) => ({ sprite: w.sprite, x: w.x, y: w.y, brokenAt: null })),
  graves: [],
  units: [],
  shots: [],
  fx: [],
  shards: [],
  loot: [],
  traps: [],
  stock: { pikeman: TROOPS.pikeman.stock, longbow: TROOPS.longbow.stock },
  deployed: { pikeman: 0, longbow: 0 },
  selected: 'pikeman',
  firstDropAt: null,
  pikemenDoneAt: null,
  archersDoneAt: null,
  rallyAt: null,
  rallyTarget: null,
  rallyMarkAt: -10,
  rallies: 0,
  idle: 0,
  userTaps: 0,
  nextAuto: 0,
  hold: null,
  opening: 0,
  sweep: 0,
  percent: 0,
  percentAt: -10,
  stars: [null, null, null],
  bannerAt: null,
  centerDownAt: null,
  zoomAt: -10,
  zoomPower: 0,
  shake: 0,
  cues: [],
  cueAt: {},
  random: createRandom(seed),
  nextId: 1,
  particles: [],
  floaters: [],
  view: { left: 0, top: 0, right: STAGE.width, bottom: STAGE.height },
  safe: { left: 0, top: 0, right: STAGE.width, bottom: STAGE.height },
});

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
const inside = (p: Point, r: Rect) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

// ---------- clock and beats ----------

export const finished = (s: Battle) => s.phase === 'won' || s.phase === 'lost';
export const building = (s: Battle, key: string) => s.buildings.find((b) => b.key === key);
export const standing = (b: Building) => b.destroyedAt === null;
export const aliveUnits = (s: Battle) => s.units.filter((u) => u.diedAt === null);
export const living = (s: Battle, kind: TroopKind) => s.units.filter((u) => u.kind === kind && u.diedAt === null).length;
export const allDeployed = (s: Battle) => TROOP_KINDS.every((kind) => s.stock[kind] <= 0);
/** Seconds since the rally fired, or null before it. */
export const sinceRally = (s: Battle) => (s.rallyAt === null ? null : s.time - s.rallyAt);

export const rallyReady = (s: Battle) =>
  s.rallyAt === null && allDeployed(s) && s.firstDropAt !== null && s.time >= s.firstDropAt + TIMELINE.rallyAfterFirstDrop;

/** The rally card recharges (19s → 0s on its face, sped up like the rest of the sweep). */
export const rallyCooldown = (s: Battle) => {
  const since = sinceRally(s);
  if (since === null) return 0;
  return Math.max(0, AFTER_RALLY.cooldown * (1 - since / AFTER_RALLY.cooldownShown));
};

/** The beat the ad is in: 1 drop Pikemen, 2 add archers, 3 charge, 4 sweep, 5 win. */
export const beat = (s: Battle) => {
  if (finished(s)) return 5;
  const since = sinceRally(s);
  if (since !== null) return since >= AFTER_RALLY.surgeFrom ? 5 : 4;
  if (allDeployed(s)) return 3;
  return s.stock.pikeman > 0 ? 1 : 2;
};

/** "3s", "2s" while scouting; then the battle clock in seconds, run fast through the sweep to 0. */
export const scouting = (s: Battle) => s.firstDropAt === null;
export const scoutLeft = (s: Battle) => Math.max(1, TIMELINE.scoutSeconds - Math.floor(s.time));
export const clockLeft = (s: Battle) => {
  if (s.firstDropAt === null) return BATTLE_CLOCK.start;
  const atRally = (t: number) => BATTLE_CLOCK.start - (t - (s.firstDropAt ?? 0)) * BATTLE_CLOCK.tickRate;
  const since = sinceRally(s);
  if (since === null || s.rallyAt === null) return atRally(s.time);
  const start = atRally(s.rallyAt);
  if (since < AFTER_RALLY.centerFalls) return lerp(start, BATTLE_CLOCK.atCenter, since / AFTER_RALLY.centerFalls);
  const t = clamp01((since - AFTER_RALLY.centerFalls) / (AFTER_RALLY.final - AFTER_RALLY.centerFalls));
  return lerp(BATTLE_CLOCK.atCenter, 0, t);
};

export const formatClock = (seconds: number) => {
  const left = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(left / 60);
  return minutes > 0 ? `${minutes}m ${left % 60}s` : `${left}s`;
};

/** Gold and food taken so far, as a share of the raid's total (it follows the Destruction readout). */
export const lootShare = (s: Battle) => clamp01(s.percent / FINAL_PERCENT);

// ---------- camera ----------

/** Taller than wide: the renderer is drawing on the portrait stage. */
export const portrait = (s: Battle) => s.view.bottom - s.view.top > s.view.right - s.view.left;
export const stageOf = (s: Battle) => (portrait(s) ? PORTRAIT_STAGE : STAGE);

const panProgress = (s: Battle) => {
  const since = sinceRally(s);
  if (since === null) return 0;
  return easeInOutQuad(clamp01((since - AFTER_RALLY.panFrom) / (AFTER_RALLY.panTo - AFTER_RALLY.panFrom)));
};

/** Landscape: the world px at the 16:9 frame's top-left corner. */
export const camera = (s: Battle): Point => {
  const t = panProgress(s);
  return { x: lerp(CAMERA.start.x, CAMERA.end.x, t), y: lerp(CAMERA.start.y, CAMERA.end.y, t) };
};

/** A light 1.05× punch-in on the big explosions. */
export const zoom = (s: Battle) => {
  const age = s.time - s.zoomAt;
  if (age < 0 || age > 0.6) return 1;
  return 1 + s.zoomPower * Math.sin((age / 0.6) * Math.PI);
};

/** The world point under the screen point `screen`, and how many stage px one world px spans. */
export type Lens = { world: Point; screen: Point; scale: number };

export const lens = (s: Battle): Lens => {
  const z = zoom(s);
  if (portrait(s)) {
    const { left, right, top, bottom } = s.view;
    const base = Math.max((bottom - top) / WORLD.height, (right - left) / PORTRAIT_CAMERA.width);
    const half = (bottom - top) / base / 2;
    const t = panProgress(s);
    const y = Math.max(half, Math.min(WORLD.height - half, lerp(PORTRAIT_CAMERA.startY, PORTRAIT_CAMERA.endY, t)));
    return {
      world: { x: lerp(PORTRAIT_CAMERA.startX, PORTRAIT_CAMERA.endX, t), y },
      screen: { x: (left + right) / 2, y: (top + bottom) / 2 },
      scale: base * z,
    };
  }
  const cam = camera(s);
  const half = { x: STAGE.width / 2, y: STAGE.height / 2 };
  return { world: { x: cam.x + half.x, y: cam.y + half.y }, screen: half, scale: z };
};

export const toWorld = (s: Battle, p: Point): Point => {
  const { world, screen, scale } = lens(s);
  return { x: world.x + (p.x - screen.x) / scale, y: world.y + (p.y - screen.y) / scale };
};

export const toScreen = (s: Battle, p: Point): Point => {
  const { world, screen, scale } = lens(s);
  return { x: screen.x + (p.x - world.x) * scale, y: screen.y + (p.y - world.y) * scale };
};

// ---------- layout (stage px) ----------

/** The HUD keeps to the 16:9 frame, sliding out to the screen's edges on wider phones. */
export const hudLeft = (s: Battle) => Math.max(s.safe.left, -200);
export const hudRight = (s: Battle) => Math.min(s.safe.right, STAGE.width + 200);
/** Portrait pins the HUD to the screen's top and bottom edges instead of the 16:9 frame. */
export const hudTop = (s: Battle) => (portrait(s) ? s.safe.top : 0);
export const hudBottom = (s: Battle) => (portrait(s) ? s.safe.bottom : STAGE.height);

export const CARD = { width: 88, height: 106, gap: 8 };
export const CARD_SLOTS = ['rally', 'pikeman', 'longbow', 'tower', 'hero', 'spell'] as const;
export type CardSlot = (typeof CARD_SLOTS)[number];

/** The card row's top edge: 52 px of instruction line below it. */
export const cardTop = (s: Battle) => hudBottom(s) - CARD.height - 52;

export const cardRect = (s: Battle, slot: CardSlot | number): Rect => {
  const index = typeof slot === 'number' ? slot : CARD_SLOTS.indexOf(slot);
  return { x: hudLeft(s) + 18 + index * (CARD.width + CARD.gap), y: cardTop(s), w: CARD.width, h: CARD.height };
};
export const endButton = (s: Battle): Rect => ({ x: hudLeft(s) + 12, y: hudTop(s) + 52, w: 178, h: 40 });
export const nextMatchButton = (s: Battle): Rect => ({ x: hudRight(s) - 182, y: cardTop(s) - 86, w: 168, h: 56 });
/** Portrait moves the star row and Destruction below the counters, clear of the food total. */
export const starRowY = (s: Battle) => hudTop(s) + (portrait(s) ? 172 : 22);

/** How tall the portrait result card is, from its title to Go Home. */
const RESULT_HEIGHT = 800;

/**
 * The result card is laid out at 1280×720; portrait restacks its columns around the screen's
 * middle. `top` is where the card's y = 0 lands.
 */
export const resultFrame = (s: Battle) => {
  if (!portrait(s)) return { cx: STAGE.width / 2, top: 0, portrait: false };
  return { cx: PORTRAIT_STAGE.width / 2, top: s.safe.top + Math.max(0, (s.safe.bottom - s.safe.top - RESULT_HEIGHT) / 2), portrait: true };
};

export const goHomeButton = (s: Battle): Rect => {
  const { cx, top, portrait: tall } = resultFrame(s);
  return { x: cx - 153, y: top + (tall ? 720 : 612), w: 306, h: 52 };
};
export const playNowButton = (s: Battle): Rect => {
  const { cx, top, portrait: tall } = resultFrame(s);
  return { x: cx - 150, y: top + (tall ? 560 : 484), w: 300, h: 70 };
};
/** Where the counters sit, for the loot that flies into them. */
export const counterPoint = (s: Battle, kind: 'gold' | 'food'): Point => ({ x: hudLeft(s) + (kind === 'gold' ? 30 : 210), y: hudTop(s) + 22 });

/** Taps on the HUD never drop troops. */
const onHud = (s: Battle, p: Point) => {
  const top = hudTop(s);
  const panel = top + (portrait(s) ? 360 : 420);
  return p.y >= cardTop(s) - 8 || inside(p, endButton(s)) || p.y < top + 30 || (p.x > hudRight(s) - 150 && p.y < panel);
};

// ---------- deploying ----------

/** Snaps a drop to open ground: inside the battlefield and off every standing building. */
export const deployPoint = (s: Battle, p: Point): Point => {
  let at = { x: Math.max(30, Math.min(WORLD.width - 30, p.x)), y: Math.max(60, Math.min(WORLD.height - 40, p.y)) };
  for (let pass = 0; pass < 3; pass++) {
    for (const b of s.buildings) {
      if (!standing(b)) continue;
      const dx = (at.x - b.anchor.x) / (b.rx + 12);
      const dy = (at.y - b.anchor.y) / (b.ry + 12);
      const d = Math.hypot(dx, dy);
      if (d >= 1) continue;
      const k = d < 0.01 ? 1 : 1 / d;
      at = { x: b.anchor.x + (d < 0.01 ? -(b.rx + 12) : dx * k * (b.rx + 12)), y: b.anchor.y + dy * k * (b.ry + 12) };
    }
  }
  return at;
};

/** Where the tutorial hand points, in stage px. */
export const handPoint = (s: Battle): Point => {
  if (rallyReady(s)) {
    const r = cardRect(s, 'rally');
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }
  return toScreen(s, s.stock.pikeman > 0 ? HAND_POINT : HAND_POINT_ARCHERS);
};

/** The hand shows from 0.3 s until the first tap, then after 1.5 s idle while there is something to do. */
export const showHand = (s: Battle) => {
  if (finished(s) || s.time < TIMELINE.handFrom) return false;
  if (s.hold) return false;
  // Beat 3: the hand sits on the pulsing rally card.
  if (rallyReady(s)) return s.idle >= 0.6;
  if (allDeployed(s)) return false;
  if (s.userTaps === 0) return true;
  return s.idle >= TIMELINE.handIdle;
};

const selectNext = (s: Battle) => {
  if (s.stock[s.selected] > 0) return;
  const next = TROOP_KINDS.find((kind) => s.stock[kind] > 0);
  if (next) s.selected = next;
};

/** Drops one squad of the selected card at `p` (world px): it pours out in a quick scatter. */
export const deploy = (s: Battle, p: Point, count?: number) => {
  selectNext(s);
  const kind = s.selected;
  const n = Math.min(count ?? TROOPS[kind].squad, s.stock[kind]);
  if (n <= 0) return 0;
  const at = deployPoint(s, p);
  for (let i = 0; i < n; i++) {
    const ring = Math.sqrt((i + 0.5) / n) * (kind === 'pikeman' ? 26 : 20);
    const a = i * 2.4 + s.random.between(-0.3, 0.3);
    s.units.push({
      id: s.nextId++,
      kind,
      x: at.x,
      y: at.y,
      hp: TROOPS[kind].hp,
      target: null,
      angle: s.random.between(-1, 1),
      cooldown: s.random.between(0.1, 0.5),
      attackAt: -1,
      facing: 1,
      heading: 'se',
      diedAt: null,
      bornAt: s.time,
      moving: false,
      scatter: { x: Math.cos(a) * ring, y: Math.sin(a) * ring * 0.6 },
      pace: s.random.between(0.9, 1.1),
    });
  }
  s.stock[kind] -= n;
  s.deployed[kind] += n;
  if (s.firstDropAt === null) s.firstDropAt = s.time;
  if (kind === 'pikeman' && s.stock.pikeman <= 0) s.pikemenDoneAt = s.time;
  if (kind === 'longbow' && s.stock.longbow <= 0) s.archersDoneAt = s.time;
  selectNext(s);
  s.fx.push({ kind: 'puff', x: at.x, y: at.y, age: 0, life: 0.6, size: 70, seed: s.random.next() });
  s.fx.push({ kind: 'flag', x: at.x, y: at.y, age: 0, life: 0.4, size: 1, seed: 0 });
  cue(s, 'tap');
  return n;
};

/** The rally: every unit turns on one building, with a short burst of speed. */
export const fireRally = (s: Battle, target?: string) => {
  if (s.rallyAt === null) {
    if (!rallyReady(s)) return false;
    s.rallyAt = s.time;
  } else if (rallyCooldown(s) > 0) {
    return false;
  }
  s.rallies++;
  s.rallyMarkAt = s.time;
  const pick = target ?? nextSweepTarget(s) ?? null;
  s.rallyTarget = pick;
  for (const u of aliveUnits(s)) {
    u.target = pick;
    s.fx.push({ kind: 'motion', x: u.x, y: u.y, age: 0, life: 0.5, size: 1, seed: s.random.next() });
  }
  cue(s, 'merge');
  cue(s, 'whoosh');
  return true;
};

const nextSweepTarget = (s: Battle) => {
  for (let i = s.sweep; i < SWEEP.length; i++) {
    const b = building(s, SWEEP[i].key);
    if (b && standing(b)) return b.key;
  }
  return null;
};

// ---------- input ----------

const release = (s: Battle) => {
  s.hold = null;
};

export const handlePointer = (s: Battle, e: GamePointerEvent) => {
  if (e.phase === 'move') {
    if (s.hold) s.hold.at = toWorld(s, e);
    return;
  }
  if (e.phase !== 'down') {
    release(s);
    return;
  }
  if (finished(s)) return;
  s.idle = 0;
  s.userTaps++;
  if (inside(e, endButton(s))) {
    // "Return Home" after the Town Center: skip ahead to the result.
    if (s.centerDownAt !== null) finish(s);
    return;
  }
  if (inside(e, cardRect(s, 'rally'))) {
    fireRally(s);
    return;
  }
  for (const kind of TROOP_KINDS) {
    if (!inside(e, cardRect(s, kind))) continue;
    if (s.stock[kind] > 0 && s.selected !== kind) {
      s.selected = kind;
      cue(s, 'pop');
    }
    return;
  }
  if (onHud(s, e)) return;
  const world = toWorld(s, e);
  // After the rally, a tap on a building points the army at it.
  if (s.rallyAt !== null && s.time - s.rallyMarkAt < RALLY_RETARGET_SECONDS + 4) {
    const hit = s.buildings.find((b) => standing(b) && inside(world, b.rect));
    if (hit) {
      s.rallyTarget = hit.key;
      s.rallyMarkAt = s.time;
      for (const u of aliveUnits(s)) u.target = hit.key;
      cue(s, 'pop');
      return;
    }
  }
  if (allDeployed(s)) return;
  deploy(s, world);
  s.hold = { at: world, next: s.time + TIMELINE.holdEvery };
};

// ---------- the fight ----------

/** Units go for the building the director has lined up next, else the nearest one standing. */
const objective = (s: Battle, u: Unit): Building | null => {
  if (s.rallyTarget && s.time - s.rallyMarkAt < RALLY_RETARGET_SECONDS) {
    const b = building(s, s.rallyTarget);
    if (b && standing(b)) return b;
  }
  if (s.rallyAt !== null) {
    // Two objectives at a time, so the flood splits into blocks.
    const ahead: Building[] = [];
    for (let i = s.sweep; i < SWEEP.length && ahead.length < 2; i++) {
      const b = building(s, SWEEP[i].key);
      if (b && standing(b)) ahead.push(b);
    }
    if (ahead.length) return ahead[u.id % 3 === 0 && ahead.length > 1 ? 1 : 0];
  }
  if (u.target) {
    const b = building(s, u.target);
    if (b && standing(b)) return b;
  }
  const pool = s.rallyAt === null ? s.buildings.filter((b) => OPENING_POOL.includes(b.key)) : s.buildings;
  let best: Building | null = null;
  let bestD = Infinity;
  for (const b of pool) {
    if (!standing(b)) continue;
    const d = distance(u, b.anchor);
    if (d < bestD) [best, bestD] = [b, d];
  }
  return best;
};

/** Where a unit stands to fight `b`: on the footprint's rim (pikes), or a bowshot back (archers). */
const post = (u: Unit, b: Building): Point => {
  const spec = TROOPS[u.kind];
  const base = Math.atan2((u.y - b.anchor.y) / b.ry, (u.x - b.anchor.x) / b.rx);
  const a = base + u.angle * 0.35;
  const reach = spec.reach;
  return { x: b.anchor.x + Math.cos(a) * (b.rx + reach), y: b.anchor.y + Math.sin(a) * (b.ry + reach * 0.6) };
};

const speedFactor = (s: Battle) => {
  const since = sinceRally(s);
  if (since === null) return 1;
  let f = since < AFTER_RALLY.boost ? AFTER_RALLY.boostSpeed : 1;
  if (since >= AFTER_RALLY.timelapseFrom) f *= AFTER_RALLY.timelapse;
  return f;
};

const engage = (s: Battle, b: Building) => {
  if (b.engagedAt === null) b.engagedAt = s.time;
};

/** Turns a unit toward (dx, dy): east, or diagonally up or down the grid, mirrored for the west. */
const face = (u: Unit, dx: number, dy: number) => {
  u.facing = dx >= 0 ? 1 : -1;
  const slope = Math.atan2(dy, Math.abs(dx));
  u.heading = slope < -0.3 ? 'ne' : slope > 0.3 ? 'se' : 'e';
};

const stepUnit = (s: Battle, u: Unit, dt: number) => {
  const age = s.time - u.bornAt;
  if (age < 0.2) {
    // The squad fans out of the drop point.
    const k = dt / 0.2;
    u.x += u.scatter.x * k;
    u.y += u.scatter.y * k;
    return;
  }
  u.cooldown -= dt;
  const b = objective(s, u);
  if (!b) {
    u.moving = false;
    return;
  }
  const goal = post(u, b);
  const dx = goal.x - u.x;
  const dy = goal.y - u.y;
  const d = Math.hypot(dx, dy);
  const speed = TROOPS[u.kind].speed * u.pace * speedFactor(s);
  if (d > 6) {
    const step = Math.min(d, speed * dt);
    u.x += (dx / d) * step;
    u.y += (dy / d) * step;
    face(u, dx, dy);
    u.moving = true;
  } else {
    u.moving = false;
  }
  // Archers loose from range; pikes stab once at the wall of the building.
  const inRange = u.kind === 'longbow' ? d < 40 || distance(u, b.anchor) < b.rx + 140 : d < 14;
  if (!inRange || u.cooldown > 0) return;
  u.cooldown = TROOPS[u.kind].cooldown * s.random.between(0.85, 1.15);
  u.attackAt = s.time;
  face(u, b.anchor.x - u.x, b.anchor.y - u.y);
  engage(s, b);
  b.hitAt = s.time;
  if (u.kind === 'longbow') {
    const tx = b.anchor.x + s.random.between(-b.rx, b.rx) * 0.5;
    const ty = b.anchor.y - b.rect.h * 0.25 + s.random.between(-8, 8);
    const length = Math.hypot(tx - u.x, ty - u.y);
    s.shots.push({ kind: 'arrow', x0: u.x, y0: u.y - 14, x1: tx, y1: ty, age: 0, duration: Math.max(0.18, length / SHOT_ARROW_SPEED), arc: Math.min(60, length * 0.22) });
    cue(s, 'whoosh');
  } else {
    if (s.random.next() < 0.35) {
      const sx = u.x + u.facing * 8;
      s.fx.push({ kind: 'spark', x: sx, y: u.y - 10, age: 0, life: 0.25, size: 14, seed: s.random.next() });
    }
    cue(s, 'hit');
  }
};

const separate = (units: Unit[]) => {
  for (let i = 0; i < units.length; i++) {
    for (let j = i + 1; j < units.length; j++) {
      const a = units[i];
      const b = units[j];
      const dx = b.x - a.x;
      const dy = (b.y - a.y) * 1.6;
      const d = Math.hypot(dx, dy);
      if (d >= SEPARATION || d < 0.001) continue;
      const push = (SEPARATION - d) / 2 / d;
      a.x -= dx * push;
      a.y -= (dy * push) / 1.6;
      b.x += dx * push;
      b.y += (dy * push) / 1.6;
    }
  }
};

const kill = (s: Battle, u: Unit) => {
  if (u.diedAt !== null) return;
  u.diedAt = s.time;
  u.hp = 0;
  s.graves.push({ x: u.x, y: u.y, at: s.time });
  s.fx.push({ kind: 'puff', x: u.x, y: u.y - 6, age: 0, life: 0.5, size: 26, seed: s.random.next() });
};

/** Towers, the Colosseum's archers and the Town Center pick off troops in range. */
const stepDefenses = (s: Battle, dt: number) => {
  const alive = aliveUnits(s);
  for (const b of s.buildings) {
    const defense = DEFENSE[b.kind];
    if (!defense || !standing(b)) continue;
    b.cooldown -= dt;
    if (b.cooldown > 0) continue;
    const top = { x: b.anchor.x, y: b.rect.y + b.rect.h * 0.25 };
    let target: Unit | null = null;
    let best = defense.range;
    for (const u of alive) {
      const d = distance(u, b.anchor);
      if (d < best) [target, best] = [u, d];
    }
    if (!target) continue;
    b.cooldown = defense.cooldown * s.random.between(0.85, 1.2);
    const length = distance(top, target);
    s.shots.push({ kind: 'bolt', x0: top.x, y0: top.y, x1: target.x, y1: target.y - 8, age: 0, duration: Math.max(0.15, length / SHOT_BOLT_SPEED), arc: Math.min(40, length * 0.15), unitId: target.id });
    s.fx.push({ kind: 'muzzle', x: top.x, y: top.y, age: 0, life: 0.3, size: 1, seed: s.random.next() });
  }
};

const stepShots = (s: Battle, dt: number) => {
  for (const shot of s.shots) {
    shot.age += dt;
    if (shot.age < shot.duration || shot.unitId === undefined) continue;
    const u = s.units.find((x) => x.id === shot.unitId);
    if (u && u.diedAt === null) {
      u.hp -= 1;
      if (u.hp <= 0) kill(s, u);
    }
    shot.unitId = undefined;
  }
  s.shots = s.shots.filter((shot) => shot.age < shot.duration);
};

// ---------- destruction director ----------

const debrisBurst = (s: Battle, b: Building) => {
  const size = Math.max(b.rect.w, b.rect.h);
  const count = Math.round(10 + size / 10);
  for (let i = 0; i < count; i++) {
    const a = s.random.between(0, Math.PI * 2);
    const v = s.random.between(60, 170) * (0.6 + size / 300);
    s.shards.push({
      x: b.anchor.x + s.random.between(-b.rx, b.rx) * 0.4,
      y: b.anchor.y - b.rect.h * 0.2,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v * 0.5,
      z: 0,
      vz: s.random.between(120, 300),
      spin: s.random.between(-9, 9),
      angle: s.random.between(0, 6),
      size: s.random.between(7, 14),
      sprite: s.random.integer(0, 3) as 0 | 1 | 2,
      age: 0,
      life: s.random.between(0.7, 1.2),
    });
  }
};

/** A building goes in a white-hot bloom, shards and dust, and leaves its rubble behind. */
const collapse = (s: Battle, b: Building) => {
  if (!standing(b)) return;
  b.destroyedAt = s.time;
  b.hp = 0;
  const size = Math.max(150, Math.max(b.rect.w, b.rect.h) * 0.9);
  s.fx.push({ kind: 'blast', x: b.anchor.x, y: b.anchor.y - b.rect.h * 0.15, age: 0, life: BLAST_SECONDS, size, seed: s.random.next() });
  s.fx.push({ kind: 'dust', x: b.anchor.x, y: b.anchor.y, age: 0, life: 1.6, size: size * 0.9, seed: s.random.next() });
  debrisBurst(s, b);
  s.shake = Math.max(s.shake, 0.15);
  if (BIG_BLASTS.has(b.key)) {
    s.zoomAt = s.time;
    s.zoomPower = 0.05;
  }
  cue(s, 'boom');
  if (b.kind !== 'tower') {
    const coins = b.kind === 'gold' || b.kind === 'center' ? 5 : 3;
    for (let i = 0; i < coins; i++) {
      s.loot.push({ kind: b.kind === 'farm' || (i % 3 === 2 && b.kind !== 'gold') ? 'food' : 'gold', x: b.anchor.x + s.random.between(-20, 20), y: b.anchor.y - b.rect.h * 0.3, age: 0, delay: i * 0.07 });
    }
  }
};

const setPercent = (s: Battle, percent: number) => {
  if (percent <= s.percent) return;
  s.percent = percent;
  s.percentAt = s.time;
  if (percent >= 50 && s.stars[0] === null) {
    s.stars[0] = s.time;
    cue(s, 'sparkle');
  }
  if (percent >= 75 && s.stars[1] === null) {
    s.stars[1] = s.time;
    cue(s, 'sparkle');
  }
};

/** A substitute for a scheduled building that already fell: whatever stands nearest to it. */
const substitute = (s: Battle, key: string) => {
  const planned = building(s, key);
  if (!planned) return null;
  let best: Building | null = null;
  let bestD = 260;
  for (const b of s.buildings) {
    if (!standing(b) || b.key === 'center') continue;
    if (SWEEP.slice(s.sweep + 1).some((f) => f.key === b.key)) continue;
    const d = distance(b.anchor, planned.anchor);
    if (d < bestD) [best, bestD] = [b, d];
  }
  return best;
};

/** Health runs down from the first hit to the scheduled fall. */
const stepHealth = (s: Battle) => {
  for (const b of s.buildings) {
    if (!standing(b) || b.engagedAt === null) continue;
    const fallAt = b.fallAt ?? b.engagedAt + 30;
    const start = Math.max(b.engagedAt, fallAt - SIEGE_SECONDS * 3);
    const t = clamp01((s.time - start) / Math.max(0.3, fallAt - start));
    b.hp = Math.min(b.hp, Math.max(0.05, 1 - t * 0.95));
  }
};

const centroid = (s: Battle): Point | null => {
  const alive = aliveUnits(s);
  if (!alive.length) return null;
  return { x: alive.reduce((sum, u) => sum + u.x, 0) / alive.length, y: alive.reduce((sum, u) => sum + u.y, 0) / alive.length };
};

const stepDirector = (s: Battle) => {
  if (s.firstDropAt !== null && s.rallyAt === null) {
    // Opening falls: whichever pool building the army has been hitting longest goes next.
    while (s.opening < OPENING_FALLS.length && s.time >= s.firstDropAt + OPENING_FALLS[s.opening].at) {
      const candidates = s.buildings.filter((b) => standing(b) && OPENING_POOL.includes(b.key));
      const army = centroid(s) ?? HAND_POINT;
      const pick = candidates.sort((a, b) => (a.engagedAt ?? Infinity) - (b.engagedAt ?? Infinity) || distance(a.anchor, army) - distance(b.anchor, army))[0];
      if (pick) collapse(s, pick);
      setPercent(s, OPENING_FALLS[s.opening].percent);
      s.opening++;
    }
    // Mark the next opening fall so its health bar runs down.
    const next = OPENING_FALLS[s.opening];
    if (next) {
      const engaged = s.buildings.filter((b) => standing(b) && b.engagedAt !== null && OPENING_POOL.includes(b.key));
      engaged.sort((a, b) => (a.engagedAt ?? 0) - (b.engagedAt ?? 0));
      if (engaged[0]) engaged[0].fallAt = s.firstDropAt + next.at;
    }
  }
  const since = sinceRally(s);
  if (since === null) return;
  for (let i = s.sweep; i < SWEEP.length; i++) {
    const b = building(s, SWEEP[i].key);
    if (b && standing(b)) b.fallAt = (s.rallyAt ?? 0) + SWEEP[i].at;
  }
  while (s.sweep < SWEEP.length && since >= SWEEP[s.sweep].at) {
    const fall = SWEEP[s.sweep];
    const planned = building(s, fall.key);
    const b = planned && standing(planned) ? planned : substitute(s, fall.key);
    if (b) collapse(s, b);
    setPercent(s, fall.percent);
    if (fall.key === 'center') {
      s.centerDownAt = s.time;
      s.stars[2] = s.time;
      s.bannerAt = s.time;
      cue(s, 'win');
    }
    s.sweep++;
  }
  // Long-standing engagement: the next scheduled building is under attack from the moment troops arrive.
  for (const b of s.buildings) {
    if (standing(b) && b.fallAt !== null && b.engagedAt === null && s.time > b.fallAt - SIEGE_SECONDS) b.engagedAt = b.fallAt - SIEGE_SECONDS;
  }
};

/** Hidden traps spring under the flood: "Ambush Trap!", then "Spike Trap! / Caltrops!". */
const stepTraps = (s: Battle) => {
  const since = sinceRally(s);
  if (since === null) return;
  const plan: { kind: Trap['kind']; at: number }[] = [
    { kind: 'ambush', at: AFTER_RALLY.ambush },
    { kind: 'spikes', at: AFTER_RALLY.spikes },
  ];
  for (const p of plan) {
    if (since < p.at || s.traps.some((t) => t.kind === p.kind)) continue;
    const pikes = aliveUnits(s).filter((u) => u.kind === 'pikeman');
    const goal = building(s, nextSweepTarget(s) ?? 'center');
    const lead = pikes.sort((a, b) => (goal ? distance(a, goal.anchor) - distance(b, goal.anchor) : 0))[Math.min(3, Math.max(0, pikes.length - 1))];
    const at = lead ? { x: lead.x, y: lead.y } : goal ? { x: goal.anchor.x - 60, y: goal.anchor.y + 40 } : { x: 800, y: 600 };
    s.traps.push({ kind: p.kind, x: at.x, y: at.y, at: s.time });
    s.fx.push({ kind: 'crack', x: at.x, y: at.y, age: 0, life: 0.8, size: 90, seed: s.random.next() });
    s.fx.push({ kind: 'dust', x: at.x, y: at.y, age: 0, life: 1.0, size: 80, seed: s.random.next() });
    const victims = pikes.sort((a, b) => distance(a, at) - distance(b, at)).slice(0, p.kind === 'ambush' ? 4 : 3);
    victims.forEach((u) => kill(s, u));
    if (p.kind === 'spikes') {
      for (const u of aliveUnits(s)) if (distance(u, at) < 60) u.hp = Math.max(1, u.hp - 1);
    }
    cue(s, 'hit');
    cue(s, 'boom');
  }
};

/** Wall segments the army walks into crumble to rubble. */
const stepWalls = (s: Battle) => {
  const alive = aliveUnits(s);
  for (const w of s.walls) {
    if (w.brokenAt !== null) continue;
    if (!alive.some((u) => Math.abs(u.x - w.x) < WALL_REACH && Math.abs(u.y - w.y) < WALL_REACH * 0.7)) continue;
    w.brokenAt = s.time;
    s.fx.push({ kind: 'dust', x: w.x, y: w.y, age: 0, life: 0.9, size: 46, seed: s.random.next() });
    for (let i = 0; i < 4; i++) {
      const a = s.random.between(0, Math.PI * 2);
      const v = s.random.between(40, 90);
      s.shards.push({ x: w.x, y: w.y - 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5, z: 0, vz: s.random.between(90, 180), spin: s.random.between(-9, 9), angle: 0, size: s.random.between(5, 9), sprite: 2, age: 0, life: 0.7 });
    }
    cue(s, 'hit');
  }
};

const stepFx = (s: Battle, dt: number) => {
  for (const f of s.fx) {
    f.age += dt;
    if (f.vx !== undefined) f.x += f.vx * dt;
    if (f.vy !== undefined) f.y += f.vy * dt;
  }
  s.fx = s.fx.filter((f) => f.age < f.life);
  for (const d of s.shards) {
    d.age += dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vz -= 700 * dt;
    d.z = Math.max(0, d.z + d.vz * dt);
    d.angle += d.spin * dt;
  }
  s.shards = s.shards.filter((d) => d.age < d.life);
  // Burning buildings breathe smoke.
  for (const b of s.buildings) {
    const burning = (standing(b) && b.hp < 0.7) || (b.destroyedAt !== null && s.time - b.destroyedAt < 2.5);
    if (!burning || s.random.next() > dt * 7) continue;
    s.fx.push({ kind: 'smoke', x: b.anchor.x + s.random.between(-b.rx, b.rx) * 0.4, y: b.anchor.y - b.rect.h * 0.3, age: 0, life: 1.6, size: 26 + b.rect.w * 0.12, seed: s.random.next(), vx: 8, vy: -34 });
  }
};

export const LOOT_FLIGHT = 0.7;

const stepLoot = (s: Battle, dt: number) => {
  for (const l of s.loot) {
    const before = l.age;
    l.age += dt;
    if (before < l.delay + LOOT_FLIGHT && l.age >= l.delay + LOOT_FLIGHT) cue(s, 'coin');
  }
  s.loot = s.loot.filter((l) => l.age < l.delay + LOOT_FLIGHT);
};

/** The 85% surge ends, the HUD bows out and the result card opens. */
const finish = (s: Battle) => {
  if (finished(s)) return;
  for (let i = s.sweep; i < SWEEP.length; i++) {
    const b = building(s, SWEEP[i].key);
    if (b && standing(b) && SWEEP[i].key !== 'center') collapse(s, b);
    setPercent(s, SWEEP[i].percent);
  }
  if (s.centerDownAt === null) {
    s.centerDownAt = s.time;
    s.stars[2] = s.time;
  }
  s.sweep = SWEEP.length;
  s.phase = 'won';
  s.endTime = 0;
  s.hold = null;
  cue(s, 'win');
};

/** Seconds since the result card opened (negative before). */
export const resultAge = (s: Battle) => (finished(s) ? s.endTime : -1);
export const endCardVisible = (s: Battle) => finished(s) && s.endTime >= RESULT.endCard;
export const isStoreTarget = (s: Battle, p?: Point) => {
  if (!finished(s)) return false;
  if (endCardVisible(s)) return true;
  return s.endTime >= RESULT.storeFrom && p !== undefined && inside(p, goHomeButton(s));
};

// ---------- the clock ----------

const autoplay = (s: Battle) => {
  const t = s.time;
  if (s.stock.pikeman > 0) {
    if (t >= TIMELINE.dumpPikemenAt) {
      s.selected = 'pikeman';
      deploy(s, HAND_POINT, s.stock.pikeman);
      return;
    }
    if (s.idle >= TIMELINE.autoTapAfter && t >= TIMELINE.autoTapAfter && t >= s.nextAuto) {
      s.selected = 'pikeman';
      deploy(s, HAND_POINT);
      s.nextAuto = t + TIMELINE.autoTapEvery;
    }
    return;
  }
  if (s.stock.longbow > 0) {
    s.selected = 'longbow';
    if (t >= TIMELINE.dumpArchersAt) {
      deploy(s, HAND_POINT_ARCHERS, s.stock.longbow);
      return;
    }
    if (t >= TIMELINE.autoArchersFrom && s.idle >= 0.9 && t >= s.nextAuto) {
      deploy(s, HAND_POINT_ARCHERS);
      s.nextAuto = t + TIMELINE.autoTapEvery;
    }
    return;
  }
  if (s.rallyAt === null && rallyReady(s) && t >= TIMELINE.autoRallyAt) fireRally(s);
};

export const step = (s: Battle, dt: number) => {
  s.time += dt;
  stepEffectsLayer(s, dt);
  s.shake = Math.max(0, s.shake - dt);
  stepFx(s, dt);
  stepLoot(s, dt);
  stepShots(s, dt);
  if (finished(s)) {
    const before = s.endTime;
    s.endTime += dt;
    const crossed = (at: number) => before < at && s.endTime >= at;
    RESULT.stars.forEach((at) => crossed(at) && cue(s, 'sparkle'));
    if (s.endTime > RESULT.lootFrom && before < RESULT.lootTo && Math.floor(before / 0.12) !== Math.floor(s.endTime / 0.12)) cue(s, 'coin');
    if (crossed(RESULT.endCard)) cue(s, 'pop');
    return;
  }
  s.idle += dt;
  if (s.hold) {
    s.idle = 0;
    if (allDeployed(s)) s.hold = null;
    else if (s.time >= s.hold.next) {
      deploy(s, s.hold.at);
      s.hold.next = s.time + TIMELINE.holdEvery;
    }
  }
  autoplay(s);
  const alive = aliveUnits(s);
  alive.forEach((u) => stepUnit(s, u, dt));
  separate(alive);
  stepWalls(s);
  stepDefenses(s, dt);
  stepDirector(s);
  stepHealth(s);
  stepTraps(s);
  s.units = s.units.filter((u) => u.diedAt === null || s.time - u.diedAt < CORPSE_SECONDS);
  const since = sinceRally(s);
  if (since !== null && since >= AFTER_RALLY.victory) finish(s);
};
