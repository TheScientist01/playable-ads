import { spawnBurst, spawnFloater, stepEffectsLayer, type EffectsLayer } from '../../../runtime/effects';
import { createRandom, type Random } from '../../../runtime/random';
import {
  AUTO,
  BUILDING_HP,
  CHARGE_AFTER,
  DRAG_START,
  HORDE,
  RAIDER,
  RESULT_REVEAL,
  SAVED_HOLD,
  SHOTS,
  STAGE,
  STAR_DROP,
  TOWER,
  TOWN_LINE,
  VICTORY_STARS,
  VOLLEY,
  WALL,
  type RaiderKind,
  type Shot as CameraShot,
  type ShotName,
} from './config';
import { FRAMES, PASS, TILE, TOWER_DECK, TOWERS, TOWN, WORLD_PER_HD, type Building } from './wall-art';

import type { SoundCue } from '../../../runtime/sound';
import type { GamePointerEvent, MiniGamePhase, Point } from '../../../runtime/types';

/**
 * The story: a barbarian horde musters at the head of the valley (`hook`) while the viewer walls the
 * pass; the horde charges and breaks on the wall under the towers' arrows and the viewer's volleys
 * (`battle`); the last raider falls and the town is saved (`saved`); the victory screen (`victory`).
 */
export type Scene = 'hook' | 'battle' | 'saved' | 'victory';

export type Rect = { x: number; y: number; w: number; h: number };
export type View = { left: number; top: number; right: number; bottom: number };
export type Heading = 'e' | 'ne' | 'se';
export type Resource = 'gold' | 'food';

/** One tile of the wall: it rises at `at`, takes blows until its strength runs out, then lies in rubble. */
export type Cell = { c: number; r: number; x: number; y: number; at: number; hp: number; hitAt: number | null; brokenAt: number | null };
/** A tile the stroke under the finger has claimed, not yet built. */
export type Ghost = { c: number; r: number; x: number; y: number; at: number };
export type Raider = {
  id: number;
  kind: RaiderKind;
  x: number;
  y: number;
  /** The line down the valley it keeps to on the charge. */
  lane: number;
  hp: number;
  maxHp: number;
  heading: Heading;
  facing: 1 | -1;
  bornAt: number;
  diedAt: number | null;
  chargeAt: number | null;
  attackAt: number;
  /** muster: waiting at the valley's head; march: charging; wall: hacking at a tile; town: loose among the houses. */
  state: 'muster' | 'march' | 'wall' | 'town';
  /** The tile it hacks at, or the building it goes for. */
  cell: Cell | null;
  home: Home | null;
};
export type Home = Building & { hp: number; burningAt: number | null; hitAt: number | null };
export type Tower = { x: number; y: number; cooldown: number; shotAt: number; aim: Point | null };
/** An arrow in flight: a tower's at its raider, or one of a volley's at the ground. */
export type Shot = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  age: number;
  duration: number;
  arc: number;
  raider: number | null;
  damage: number;
};
/** Where a volley arrow struck the ground: a puff of dust and a flash. */
export type Impact = { x: number; y: number; at: number };
/** A stone chip knocked off the wall, in world px, `z` its height off the ground. */
export type Chip = { x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: number; turn: number; age: number; life: number; resting: boolean };
export type Puff = { x: number; y: number; vx: number; vy: number; size: number; grow: number; age: number; life: number; alpha: number; dark: boolean };
/** Loot flying into a counter; stage px, fixed when it set off. */
export type Coin = { kind: Resource; x: number; y: number; age: number; delay: number };
export type Grave = { x: number; y: number; at: number };
export type Glint = { x: number; y: number; at: number; size: number };
/** The ring a tap leaves on the glass, stage px. */
export type Ripple = { x: number; y: number; at: number };
type Event = { at: number; run: (s: Battle) => void };
/** The finger on the glass: where it went down, and whether it has moved far enough to be drawing. */
type Press = { x: number; y: number; dragging: boolean };

export type Battle = EffectsLayer & {
  phase: MiniGamePhase;
  scene: Scene;
  sceneAt: number;
  time: number;
  idle: number;
  /** How hard the screen shakes, easing off. */
  shake: number;
  camera: CameraShot;
  shot: ShotName;
  /** Which way the camera was framing last frame, so turning the phone cuts rather than drifts. */
  framedPortrait: boolean | null;
  stone: number;
  walls: Cell[];
  ghosts: Ghost[];
  press: Press | null;
  /** The hand drawing the wall for a viewer who never does: when it began. */
  autoDrawAt: number | null;
  strokes: number;
  chargedAt: number | null;
  savedAt: number | null;
  raiders: Raider[];
  homes: Home[];
  towers: Tower[];
  shots: Shot[];
  impacts: Impact[];
  chips: Chip[];
  puffs: Puff[];
  coins: Coin[];
  graves: Grave[];
  glints: Glint[];
  ripples: Ripple[];
  volleyAt: number;
  volleys: number;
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

const CUE_GAP: Partial<Record<SoundCue, number>> = { hit: 0.1, whoosh: 0.08, coin: 0.09, pop: 0.05, boom: 0.2 };
export const COIN_FLIGHT = 0.7;
export const CORPSE_SECONDS = 1.1;
export const GLINT_SECONDS = 0.6;
export const RIPPLE_SECONDS = 0.45;
export const IMPACT_SECONDS = 0.5;
export const RAIDERS_TOTAL = HORDE.ranks.reduce((sum, rank) => sum + rank.kinds.length, 0);

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------- the grid ----------

/** A grid tile's middle in world px. */
export const cellPoint = (c: number, r: number): Point => ({ x: ((c - r) * TILE.width) / 2, y: ((c + r) * TILE.height) / 2 });
/** The grid tile a world point lies in. */
export const cellOf = (p: Point) => {
  const a = p.x / (TILE.width / 2);
  const b = p.y / (TILE.height / 2);
  return { c: Math.round((a + b) / 2), r: Math.round((b - a) / 2) };
};
const key = (c: number, r: number) => `${c},${r}`;

/** The line the hand draws the wall along: straight across the pass, from woods to woods. */
export const IDEAL = { from: { x: -276, y: 6 }, to: { x: 276, y: 6 } };

// ---------- setup ----------

const muster = (): Raider[] => {
  const out: Raider[] = [];
  let id = 1;
  HORDE.ranks.forEach((rank, row) => {
    const n = rank.kinds.length;
    rank.kinds.forEach((kind, i) => {
      const x = (n === 1 ? 0 : -HORDE.width / 2 + (HORDE.width * i) / (n - 1)) + (row % 2 ? 12 : -12);
      const spec = RAIDER[kind];
      out.push({
        id: id++,
        kind,
        x,
        y: rank.y + ((i * 7) % 5) - 2,
        lane: x * 0.82,
        hp: spec.hp,
        maxHp: spec.hp,
        heading: 'se',
        facing: x < 0 ? 1 : -1,
        bornAt: -10,
        diedAt: null,
        chargeAt: null,
        attackAt: -10,
        state: 'muster',
        cell: null,
        home: null,
      });
    });
  });
  return out;
};

export const createBattle = (seed: number): Battle => ({
  phase: 'playing',
  scene: 'hook',
  sceneAt: 0,
  time: 0,
  idle: 0,
  shake: 0,
  camera: { ...SHOTS.landscape.hook },
  shot: 'hook',
  framedPortrait: null,
  stone: WALL.stone,
  walls: [],
  ghosts: [],
  press: null,
  autoDrawAt: null,
  strokes: 0,
  chargedAt: null,
  savedAt: null,
  raiders: muster(),
  homes: TOWN.map((b) => ({ ...b, hp: BUILDING_HP, burningAt: null, hitAt: null })),
  towers: TOWERS.map((t) => ({ x: t.x, y: t.y, cooldown: 0.3, shotAt: -1, aim: null })),
  shots: [],
  impacts: [],
  chips: [],
  puffs: [],
  coins: [],
  graves: [],
  glints: [],
  ripples: [],
  volleyAt: -10,
  volleys: 0,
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
  nextId: RAIDERS_TOTAL + 1,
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

const enter = (s: Battle, scene: Scene) => {
  s.scene = scene;
  s.sceneAt = s.time;
  s.idle = 0;
};

const later = (s: Battle, delay: number, run: (s: Battle) => void) => s.timeline.push({ at: s.time + delay, run });

const startMusic = (s: Battle) => {
  if (s.musicOn) return;
  s.musicOn = true;
  cue(s, 'music');
};

// ---------- camera and layout ----------

/** A phone held upright: the view is taller than it is wide. */
export const isPortrait = (s: Battle) => s.view.bottom - s.view.top > s.view.right - s.view.left;
const target = (s: Battle) => (isPortrait(s) ? SHOTS.portrait : SHOTS.landscape)[s.shot];

/** The camera glides to each scene's framing; turning the phone reframes at once. */
const stepCamera = (s: Battle, dt: number) => {
  const goal = target(s);
  const portrait = isPortrait(s);
  if (s.framedPortrait !== portrait) {
    s.framedPortrait = portrait;
    s.camera = { ...goal };
    return;
  }
  const k = 1 - Math.exp(-dt * 1.8);
  s.camera = {
    x: s.camera.x + (goal.x - s.camera.x) * k,
    y: s.camera.y + (goal.y - s.camera.y) * k,
    zoom: Math.exp(Math.log(s.camera.zoom) + (Math.log(goal.zoom) - Math.log(s.camera.zoom)) * k),
  };
};

/** World px to stage px through the camera, which looks at the middle of the stage. */
export const toScreen = (s: Battle, p: Point): Point => ({
  x: STAGE.width / 2 + (p.x - s.camera.x) * s.camera.zoom,
  y: STAGE.height / 2 + (p.y - s.camera.y) * s.camera.zoom,
});
export const toWorld = (s: Battle, p: Point): Point => ({
  x: s.camera.x + (p.x - STAGE.width / 2) / s.camera.zoom,
  y: s.camera.y + (p.y - STAGE.height / 2) / s.camera.zoom,
});

/** The HUD follows the screen's edges, not the stage's; on an upright phone, the phone's top and bottom. */
export const hudLeft = (s: Battle) => Math.max(s.safe.left, -240) + 10;
export const hudRight = (s: Battle) => Math.min(s.safe.right, STAGE.width + 240) - 10;
export const hudTop = (s: Battle) => (isPortrait(s) ? s.safe.top : 0);
export const hudBottom = (s: Battle) => (isPortrait(s) ? s.safe.bottom : Math.min(s.safe.bottom, STAGE.height + 60));
export const screenMiddle = (s: Battle) => (Math.max(s.view.left, -240) + Math.min(s.view.right, STAGE.width + 240)) / 2;
/** Where the big call-outs go: over the open meadow between the horde and the wall. */
export const bandY = (s: Battle) => (isPortrait(s) ? toScreen(s, { x: 0, y: -170 }).y : Math.max(hudTop(s) + 120, toScreen(s, { x: 0, y: -200 }).y));
export const RESOURCES: Resource[] = ['gold', 'food'];
/** The counters along the top left: gold, food, then the stone left for the wall. */
export const counterIcon = (s: Battle, slot: number): Point => ({ x: hudLeft(s) + 18 + slot * 136, y: hudTop(s) + 22 });

export const PANEL = { width: 440, height: 54 };
/** The parchment prompt along the bottom, centred on the screen. */
export const panelRect = (s: Battle): Rect => {
  const w = Math.min(PANEL.width, s.safe.right - s.safe.left - 40);
  return { x: screenMiddle(s) - w / 2, y: hudBottom(s) - PANEL.height - 16, w, h: PANEL.height };
};

export const finished = (s: Battle) => s.phase === 'won' || s.phase === 'lost';
export const resultVisible = (s: Battle) => finished(s) && s.endTime >= RESULT_REVEAL;
export const isStoreTarget = (s: Battle) => resultVisible(s) && s.endTime >= RESULT_REVEAL + 0.6;
export const aliveRaiders = (s: Battle) => s.raiders.filter((r) => r.diedAt === null);
export const isRisen = (s: Battle, cell: Cell) => cell.at <= s.time;
export const standing = (s: Battle, cell: Cell) => isRisen(s, cell) && cell.brokenAt === null;
export const brokenTiles = (s: Battle) => s.walls.filter((w) => w.brokenAt !== null).length;
export const homesSaved = (s: Battle) => s.homes.filter((h) => h.burningAt === null).length;
export const stonesLaid = (s: Battle) => s.walls.length;

/** How far a frame reaches above the point it stands on, world px. */
export const heightOf = (sprite: string) => {
  const frame = FRAMES[sprite];
  return frame ? (frame[5] / frame[6]) * WORLD_PER_HD : 40;
};

/** What the viewer is asked to do now: draw the wall, rain arrows, or patch a breach. */
export const ask = (s: Battle): 'draw' | 'volley' | 'patch' | null => {
  if (s.scene === 'hook') return s.strokes ? null : 'draw';
  if (s.scene !== 'battle') return null;
  if (brokenTiles(s) > 0 && s.stone >= 2 && aliveRaiders(s).some((r) => r.state !== 'town')) return 'patch';
  return 'volley';
};

/** The thickest knot of raiders on the field: where a volley does most, and where the hand taps. */
export const crowd = (s: Battle): Point | null => {
  let best: Raider | null = null;
  let most = -1;
  const alive = aliveRaiders(s).filter((r) => r.state !== 'muster');
  for (const r of alive) {
    const near = alive.reduce((n, o) => n + (distance(r, o) < 64 ? 1 : 0), 0) + (r.state === 'town' ? 3 : 0);
    if (near > most) [best, most] = [r, near];
  }
  return best ? { x: best.x, y: best.y - 10 } : null;
};

/** Where the hand taps in the battle, on the stage; null when nothing waits on a tap. */
export const hintPoint = (s: Battle): Point | null => {
  if (s.scene !== 'battle') return null;
  const at = crowd(s);
  return at ? toScreen(s, at) : null;
};

/** The broken tile the hand draws over to patch, on the stage. */
export const breachPoint = (s: Battle): Point | null => {
  const broken = s.walls.find((w) => w.brokenAt !== null);
  return broken ? toScreen(s, broken) : null;
};

// ---------- effects ----------

const puffs = (s: Battle, at: Point, count: number, size: number, spread: number, alpha = 0.85, dark = false) => {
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
      dark,
    });
  }
};

const chips = (s: Battle, at: Point, count: number, power = 1) => {
  for (let i = 0; i < count; i++) {
    const angle = s.random.between(0, Math.PI * 2);
    const speed = s.random.between(30, 90) * power;
    s.chips.push({
      x: at.x,
      y: at.y,
      z: s.random.between(8, 30),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.5,
      vz: s.random.between(90, 200) * power,
      spin: s.random.between(-14, 14),
      turn: s.random.between(0, 16),
      age: 0,
      life: s.random.between(1.1, 1.8),
      resting: false,
    });
  }
};

const glints = (s: Battle, at: Point, count: number, spread: number, size = 30) => {
  for (let i = 0; i < count; i++) {
    s.glints.push({
      x: at.x + s.random.between(-spread, spread),
      y: at.y + s.random.between(-spread, spread) * 0.6,
      at: s.time + s.random.between(0, 0.3),
      size: size * s.random.between(0.7, 1.25),
    });
  }
};

/** Loot leaves `from` (world px) for its counter; the counter is credited at once and eases up. */
const earn = (s: Battle, kind: Resource, amount: number, from: Point, coins: number) => {
  s[kind] += amount;
  const at = toScreen(s, from);
  for (let i = 0; i < coins; i++) {
    s.coins.push({ kind, x: at.x + s.random.between(-16, 16), y: at.y + s.random.between(-12, 8), age: 0, delay: i * 0.06 });
  }
};

// ---------- the wall ----------

const wallAt = (s: Battle, c: number, r: number) => s.walls.find((w) => w.c === c && w.r === r) ?? null;
/** Whether a tile still blocks: risen and unbroken. */
const blocks = (s: Battle, c: number, r: number) => {
  const w = wallAt(s, c, r);
  return w !== null && standing(s, w) ? w : null;
};

/** Claims a tile for the stroke under the finger, if the stone holds out and the tile is free and in the valley. */
const claim = (s: Battle, c: number, r: number) => {
  if (s.ghosts.length >= s.stone) return false;
  const p = cellPoint(c, r);
  if (p.y < WALL.top || p.y > WALL.bottom || Math.abs(p.x) > PASS.half + 60) return true;
  const existing = wallAt(s, c, r);
  if (existing && existing.brokenAt === null) return true;
  if (s.ghosts.some((g) => g.c === c && g.r === r)) return true;
  s.ghosts.push({ c, r, x: p.x, y: p.y, at: s.time });
  if (s.ghosts.length % 2) cue(s, 'pop');
  return true;
};

/**
 * Carries the stroke on to the tile under `world`: one tile at a time from the last one claimed, each
 * step along c or r, so the wall it draws is joined all the way, as the game's walls are.
 */
const strokeTo = (s: Battle, world: Point) => {
  const to = cellOf(world);
  const last = s.ghosts[s.ghosts.length - 1];
  if (!last) {
    claim(s, to.c, to.r);
    return;
  }
  let { c, r } = last;
  let alongC = s.ghosts.length > 1 ? s.ghosts[s.ghosts.length - 2].c === c : true;
  for (let guard = 0; guard < 60 && (c !== to.c || r !== to.r); guard++) {
    const dc = to.c - c;
    const dr = to.r - r;
    if (Math.abs(dc) > Math.abs(dr) || (Math.abs(dc) === Math.abs(dr) && alongC)) {
      c += Math.sign(dc);
      alongC = false;
    } else {
      r += Math.sign(dr);
      alongC = true;
    }
    if (!claim(s, c, r)) return;
  }
};

/** The stroke is let go: its tiles rise one after another from where it began, and the horde charges. */
const build = (s: Battle) => {
  const ghosts = s.ghosts.splice(0);
  if (ghosts.length < 2) return false;
  s.strokes++;
  s.stone -= ghosts.length;
  ghosts.forEach((g, i) => {
    const at = s.time + i * WALL.rise;
    const old = wallAt(s, g.c, g.r);
    if (old) s.walls.splice(s.walls.indexOf(old), 1);
    s.walls.push({ c: g.c, r: g.r, x: g.x, y: g.y, at, hp: WALL.hp, hitAt: null, brokenAt: null });
    later(s, i * WALL.rise, (state) => {
      puffs(state, { x: g.x, y: g.y - 6 }, 2, 22, 14, 0.7);
      if (i % 3 === 0) cue(state, 'pop');
    });
  });
  later(s, ghosts.length * WALL.rise, (state) => {
    cue(state, 'merge');
    glints(state, { x: ghosts[ghosts.length >> 1].x, y: ghosts[ghosts.length >> 1].y - 30 }, 3, 120, 30);
  });
  if (s.scene === 'hook' && s.chargedAt === null) later(s, CHARGE_AFTER + ghosts.length * WALL.rise * 0.5, charge);
  s.idle = 0;
  return true;
};

/** The hand draws the wall itself for a viewer who has not: straight across the pass. */
const stepAutoDraw = (s: Battle) => {
  if (s.scene !== 'hook' || s.strokes || s.press) return;
  if (s.autoDrawAt === null) {
    if (s.idle < AUTO.draw) return;
    s.autoDrawAt = s.time;
    s.ghosts = [];
  }
  const t = clamp01((s.time - s.autoDrawAt) / AUTO.drawSeconds);
  strokeTo(s, autoPen(s));
  if (t >= 1) {
    build(s);
    s.autoDrawAt = null;
  }
};

/** Where the hand's pen is while it draws the wall itself, world px. */
export const autoPen = (s: Battle): Point => {
  const t = s.autoDrawAt === null ? 0 : clamp01((s.time - s.autoDrawAt) / AUTO.drawSeconds);
  const e = t * t * (3 - 2 * t);
  return { x: IDEAL.from.x + (IDEAL.to.x - IDEAL.from.x) * e, y: IDEAL.from.y + (IDEAL.to.y - IDEAL.from.y) * e };
};

const breakTile = (s: Battle, cell: Cell) => {
  cell.brokenAt = s.time;
  chips(s, { x: cell.x, y: cell.y - 10 }, 10, 1.3);
  puffs(s, { x: cell.x, y: cell.y - 12 }, 5, 34, 22, 0.85);
  s.shake = Math.max(s.shake, 0.35);
  cue(s, 'boom');
  for (const r of s.raiders) {
    if (r.cell === cell) {
      r.cell = null;
      r.state = 'march';
    }
  }
};

// ---------- the horde ----------

const charge = (s: Battle) => {
  if (s.chargedAt !== null) return;
  s.chargedAt = s.time;
  enter(s, 'battle');
  s.shot = 'battle';
  startMusic(s);
  cue(s, 'boom');
  s.shake = Math.max(s.shake, 0.5);
  for (const r of s.raiders) {
    const rank = HORDE.ranks.findIndex((k) => r.y > k.y - 20);
    r.chargeAt = s.time + Math.max(0, rank) * 0.18 + s.random.between(0, 0.25);
  }
};

/** Steeper than this (radians off the horizontal) and a walker is drawn going up or down the diagonal. */
const DIAGONAL = 0.3;
const headingOf = (dx: number, dy: number): Heading => {
  const slope = Math.atan2(dy, Math.abs(dx));
  return slope < -DIAGONAL ? 'ne' : slope > DIAGONAL ? 'se' : 'e';
};

/** The building a raider in the town goes for: the nearest still unburnt, or else the nearest. */
const nearestHome = (s: Battle, r: Raider) => {
  let best: Home | null = null;
  let nearest = Infinity;
  for (const h of s.homes) {
    const d = distance(r, h) + (h.burningAt !== null ? 400 : 0);
    if (d < nearest) [best, nearest] = [h, d];
  }
  return best;
};

/** How close a raider gets to a building to set about it: the edge of its footprint. */
const reachOf = (h: Home) => h.footprint * TILE.width * 0.34 + 8;

const strikeWall = (s: Battle, r: Raider, cell: Cell) => {
  const spec = RAIDER[r.kind];
  cell.hp -= spec.damage;
  cell.hitAt = s.time;
  chips(s, { x: cell.x + s.random.between(-8, 8), y: cell.y - 14 }, 2, 0.7);
  if (s.random.next() < 0.35) puffs(s, { x: cell.x, y: cell.y - 10 }, 1, 14, 6, 0.55);
  cue(s, 'hit');
  if (cell.hp <= 0 && cell.brokenAt === null) breakTile(s, cell);
};

const strikeHome = (s: Battle, h: Home, r: Raider) => {
  h.hp = Math.max(0, h.hp - RAIDER[r.kind].damage);
  h.hitAt = s.time;
  if (h.burningAt === null && h.hp < BUILDING_HP * 0.75) {
    h.burningAt = s.time;
    puffs(s, { x: h.x, y: h.y - 30 }, 3, 30, 20, 0.7, true);
    cue(s, 'boom');
  }
  cue(s, 'hit');
};

const stepRaider = (s: Battle, r: Raider, dt: number) => {
  const spec = RAIDER[r.kind];
  if (r.state === 'muster') {
    // Shields up and blades out: now and then a raider beats his weapon, waiting for the word.
    if (s.time - r.attackAt > 2.2 + (r.id % 5) * 0.4 && s.random.next() < dt * 0.8) r.attackAt = s.time;
    if (r.chargeAt !== null && s.time >= r.chargeAt) r.state = 'march';
    return;
  }
  if (r.state === 'wall') {
    if (!r.cell || r.cell.brokenAt !== null) {
      r.state = 'march';
      r.cell = null;
      return;
    }
    r.heading = 'se';
    if (s.time - r.attackAt >= spec.cooldown) {
      r.attackAt = s.time;
      const cell = r.cell;
      later(s, 0.3, (state) => {
        if (r.diedAt === null && r.cell === cell) strikeWall(state, r, cell);
      });
    }
    return;
  }
  if (r.state === 'town') {
    if (!r.home || (r.home.hp <= 0 && r.home.burningAt !== null)) r.home = nearestHome(s, r);
    const h = r.home;
    if (!h) return;
    const dx = h.x - r.x;
    const dy = h.y - r.y;
    const d = Math.hypot(dx, dy);
    r.facing = dx >= 0 ? 1 : -1;
    r.heading = headingOf(dx, dy);
    if (d > reachOf(h)) {
      const stride = spec.speed * dt;
      r.x += (dx / d) * stride;
      r.y += (dy / d) * stride;
      r.attackAt = -10;
      return;
    }
    if (s.time - r.attackAt >= spec.cooldown) {
      r.attackAt = s.time;
      later(s, 0.3, (state) => {
        if (r.diedAt === null) strikeHome(state, h, r);
      });
    }
    return;
  }
  // On the charge: down the valley, drifting onto its lane; a standing tile in the way stops it.
  const steer = Math.max(-1, Math.min(1, (r.lane - r.x) / 40));
  const vx = steer * 0.35;
  const vy = 1;
  const len = Math.hypot(vx, vy);
  const nx = r.x + (vx / len) * spec.speed * dt;
  const ny = r.y + (vy / len) * spec.speed * dt;
  const here = cellOf(r);
  const next = cellOf({ x: nx, y: ny });
  const wall = next.c !== here.c || next.r !== here.r ? blocks(s, next.c, next.r) : blocks(s, here.c, here.r);
  if (wall) {
    r.state = 'wall';
    r.cell = wall;
    r.attackAt = s.time - spec.cooldown * s.random.between(0.2, 0.8);
    return;
  }
  r.x = nx;
  r.y = ny;
  r.facing = vx >= 0 ? 1 : -1;
  r.heading = 'se';
  if (r.y > TOWN_LINE) {
    r.state = 'town';
    r.home = nearestHome(s, r);
  }
};

const stepRaiders = (s: Battle, dt: number) => {
  for (const r of aliveRaiders(s)) stepRaider(s, r, dt);
  s.raiders = s.raiders.filter((r) => {
    if (r.diedAt === null || s.time - r.diedAt < CORPSE_SECONDS) return true;
    s.graves.push({ x: r.x, y: r.y, at: s.time });
    return false;
  });
};

const killed = (s: Battle, r: Raider) => {
  r.diedAt = s.time;
  r.cell = null;
  s.kills++;
  const spec = RAIDER[r.kind];
  earn(s, 'gold', spec.gold, { x: r.x, y: r.y - 30 }, 2);
  earn(s, 'food', spec.food, { x: r.x, y: r.y - 30 }, 2);
  const at = toScreen(s, { x: r.x, y: r.y - 34 });
  spawnFloater(s, { x: at.x, y: at.y, text: `+${spec.gold}`, color: '#ffe066', size: 18, lifetime: 0.9 });
  spawnBurst(s, s.random, r.x, r.y - 14, '#ffe08a', { count: 8, speed: 100, size: 2.2, lifetime: 0.55, hasGravity: true });
  cue(s, 'coin');
};

const hurt = (s: Battle, r: Raider, damage: number) => {
  if (r.diedAt !== null) return;
  r.hp -= damage;
  spawnBurst(s, s.random, r.x, r.y - 12, '#d8c19a', { count: 3, speed: 50, size: 2, lifetime: 0.3 });
  if (r.hp <= 0) killed(s, r);
};

// ---------- the towers and the volleys ----------

/** Where an archer tower's crossbowman stands on its deck, world px. */
export const towerDeck = (t: Point): Point => ({
  x: t.x + TOWER_DECK.x * WORLD_PER_HD * TOWER.scale,
  y: t.y + TOWER_DECK.y * WORLD_PER_HD * TOWER.scale,
});
const muzzle = (t: Point): Point => {
  const deck = towerDeck(t);
  return { x: deck.x, y: deck.y - 10 };
};

const stepTowers = (s: Battle, dt: number) => {
  if (s.scene !== 'battle') return;
  const alive = aliveRaiders(s).filter((r) => r.state !== 'muster');
  for (const t of s.towers) {
    t.cooldown -= dt;
    if (t.cooldown > 0) continue;
    let victim: Raider | null = null;
    let best = Infinity;
    for (const r of alive) {
      const d = distance(t, r);
      // Raiders loose in the town come first.
      const score = d - (r.state === 'town' ? 400 : 0);
      if (d <= TOWER.range && score < best) [victim, best] = [r, score];
    }
    if (!victim) continue;
    t.cooldown = TOWER.cooldown;
    t.shotAt = s.time;
    t.aim = { x: victim.x, y: victim.y };
    const from = muzzle(t);
    const d = distance(from, victim);
    s.shots.push({ x0: from.x, y0: from.y, x1: victim.x, y1: victim.y - 12, age: 0, duration: d / TOWER.speed, arc: d * TOWER.arc, raider: victim.id, damage: TOWER.damage });
    cue(s, 'whoosh');
  }
};

/** Both towers loose a volley that rains round `at` (world px). */
const volley = (s: Battle, at: Point) => {
  if (s.time - s.volleyAt < VOLLEY.gap) return;
  s.volleyAt = s.time;
  s.volleys++;
  s.idle = 0;
  for (let i = 0; i < VOLLEY.arrows; i++) {
    const t = s.towers[i % s.towers.length];
    t.shotAt = s.time;
    t.aim = at;
    const from = muzzle(t);
    const angle = s.random.between(0, Math.PI * 2);
    const reach = Math.sqrt(s.random.next()) * VOLLEY.spread;
    const x1 = at.x + Math.cos(angle) * reach;
    const y1 = at.y + Math.sin(angle) * reach * 0.6;
    const d = Math.hypot(x1 - from.x, y1 - from.y);
    s.shots.push({ x0: from.x, y0: from.y, x1, y1, age: -i * 0.025, duration: VOLLEY.flight + s.random.between(-0.05, 0.08), arc: 60 + d * 0.28, raider: null, damage: VOLLEY.damage });
  }
  cue(s, 'whoosh');
};

const stepShots = (s: Battle, dt: number) => {
  for (const shot of s.shots) {
    shot.age += dt;
    if (shot.raider !== null) {
      const r = s.raiders.find((raider) => raider.id === shot.raider);
      if (r && r.diedAt === null) {
        shot.x1 = r.x;
        shot.y1 = r.y - 12;
      }
      if (shot.age >= shot.duration && r) {
        hurt(s, r, shot.damage);
        cue(s, 'hit');
      }
      continue;
    }
    if (shot.age < shot.duration) continue;
    s.impacts.push({ x: shot.x1, y: shot.y1, at: s.time });
    if (s.random.next() < 0.4) puffs(s, { x: shot.x1, y: shot.y1 }, 1, 12, 4, 0.5);
    for (const r of aliveRaiders(s)) {
      if (r.state === 'muster') continue;
      if (Math.hypot(r.x - shot.x1, (r.y - shot.y1) / 0.7) <= VOLLEY.reach) hurt(s, r, shot.damage);
    }
    cue(s, 'hit');
  }
  s.shots = s.shots.filter((shot) => shot.age < shot.duration);
};

// ---------- the rest of the world ----------

const GRAVITY = 620;

const stepChips = (s: Battle, dt: number) => {
  for (const b of s.chips) {
    b.age += dt;
    if (b.resting) continue;
    b.vz -= GRAVITY * dt;
    b.turn += b.spin * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (b.z > 0) continue;
    b.z = 0;
    if (b.vz < -70) {
      b.vz *= -0.3;
      b.vx *= 0.45;
      b.vy *= 0.45;
      continue;
    }
    b.resting = true;
  }
  s.chips = s.chips.filter((b) => b.age < b.life);
};

const stepPuffs = (s: Battle, dt: number) => {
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
  s.impacts = s.impacts.filter((i) => s.time - i.at < IMPACT_SECONDS);
};

/** Burning buildings send up smoke. */
const stepFires = (s: Battle) => {
  for (const h of s.homes) {
    if (h.burningAt === null || s.random.next() > 0.12) continue;
    puffs(s, { x: h.x + s.random.between(-14, 14), y: h.y - heightOf(h.sprite) * 0.7 }, 1, 26, 8, 0.55, true);
  }
};

const stepCoins = (s: Battle, dt: number) => {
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

const runTimeline = (s: Battle) => {
  while (true) {
    const due = s.timeline.filter((e) => e.at <= s.time).sort((a, b) => a.at - b.at)[0];
    if (!due) return;
    s.timeline.splice(s.timeline.indexOf(due), 1);
    due.run(s);
  }
};

const saved = (s: Battle) => {
  enter(s, 'saved');
  s.savedAt = s.time;
  s.shot = 'saved';
  cue(s, 'sparkle');
  for (const h of s.homes) glints(s, { x: h.x, y: h.y - 30 }, 1, 20, 28);
  later(s, SAVED_HOLD, finish);
};

const finish = (s: Battle) => {
  s.phase = 'won';
  enter(s, 'victory');
  s.doneAt = s.time;
  s.endTime = 0;
  cue(s, 'win');
};

const stepScene = (s: Battle) => {
  if (s.scene === 'hook') {
    stepAutoDraw(s);
    return;
  }
  if (s.scene !== 'battle') return;
  if (!s.press && s.idle >= AUTO.volley) {
    const at = crowd(s);
    if (at) volley(s, at);
  }
  if (s.raiders.every((r) => r.diedAt !== null)) saved(s);
};

/** The victory screen's stars land in the medal one after another, each with its sound. */
const stepVictory = (s: Battle, before: number) => {
  VICTORY_STARS.forEach((at, i) => {
    const landing = RESULT_REVEAL + at + STAR_DROP;
    if (before < landing && s.endTime >= landing) cue(s, i === VICTORY_STARS.length - 1 ? 'sparkle' : 'pop');
  });
};

export const step = (s: Battle, dt: number) => {
  s.time += dt;
  s.shake = Math.max(0, s.shake - dt * 1.6);
  stepEffectsLayer(s, dt);
  stepCamera(s, dt);
  stepPuffs(s, dt);
  stepCoins(s, dt);
  stepChips(s, dt);
  if (finished(s)) {
    const before = s.endTime;
    s.endTime += dt;
    stepVictory(s, before);
    return;
  }
  s.idle += dt;
  runTimeline(s);
  stepRaiders(s, dt);
  stepTowers(s, dt);
  stepShots(s, dt);
  stepFires(s);
  stepScene(s);
};

// ---------- input ----------

/** Whether the finger can draw now: before the victory, with stone to spare. */
const canDraw = (s: Battle) => (s.scene === 'hook' || s.scene === 'battle') && s.stone >= 2;

export const handlePointer = (s: Battle, e: GamePointerEvent) => {
  if (finished(s)) return;
  if (e.phase === 'down') {
    s.idle = 0;
    s.press = { x: e.x, y: e.y, dragging: false };
    s.autoDrawAt = null;
    s.ghosts = [];
    startMusic(s);
    return;
  }
  const press = s.press;
  if (!press) return;
  if (e.phase === 'move') {
    s.idle = 0;
    if (!press.dragging && Math.hypot(e.x - press.x, e.y - press.y) >= DRAG_START && canDraw(s)) {
      press.dragging = true;
      strokeTo(s, toWorld(s, press));
    }
    if (press.dragging) strokeTo(s, toWorld(s, e));
    return;
  }
  s.press = null;
  if (e.phase === 'cancel') {
    s.ghosts = [];
    return;
  }
  if (press.dragging) {
    if (build(s)) cue(s, 'tap');
    return;
  }
  s.ghosts = [];
  s.ripples.push({ x: e.x, y: e.y, at: s.time });
  if (s.scene === 'battle') volley(s, toWorld(s, e));
  else cue(s, 'tap');
};
