import { spawnBurst, spawnFloater, stepEffectsLayer, type EffectsLayer } from '../../../runtime/effects';
import { createRandom, type Random } from '../../../runtime/random';
import {
  AGES,
  AUTO_AFTER,
  BOMBERS,
  CAMERA,
  CONQUERED_HOLD,
  FALLEN_HOLD,
  FIGHT,
  FORTRESS,
  LOOT,
  MARCH,
  RESULT_REVEAL,
  SQUAD,
  STAGE,
  STAR_DROP,
  START,
  STRIKE_AUTO,
  TRACK,
  VICTORY_STARS,
  type Gate,
} from './config';
import { ROAD } from './ages-art';

import type { SoundCue } from '../../../runtime/sound';
import type { GamePointerEvent, MiniGamePhase, Point } from '../../../runtime/types';

/**
 * The story: the army marches up the road (`march`), through gates that grow it or carry it into the
 * next age; it clashes with the horde's war bands (`fight`); it storms the defenders before the
 * horde's stronghold (`siege`); the bombers are called in (`strike`) and the stronghold falls
 * (`conquered`); the victory screen (`victory`). An army that falls (`fallen`) marches out again.
 */
export type Scene = 'march' | 'fight' | 'siege' | 'strike' | 'conquered' | 'fallen' | 'victory';
export type Rect = { x: number; y: number; w: number; h: number };
export type View = { left: number; top: number; right: number; bottom: number };
export type Resource = 'gold' | 'food';

/** One drawn troop: its place in the formation (world px from the army's middle), and the age it shows. */
export type Troop = {
  id: number;
  slot: number;
  x: number;
  y: number;
  age: number;
  bornAt: number;
  /** When it turns into the next age's troop, if it is about to. */
  morphAt: number | null;
  /** Where it fell (world px) and when; `merged` when it joined a bigger troop on an age up. */
  diedAt: number | null;
  wx: number;
  wy: number;
  merged: boolean;
};
/** One drawn raider of a war band, world px. */
export type Enemy = { id: number; x: number; y: number; flip: boolean; bornAt: number; diedAt: number | null };
/** A war band of the horde; `cx` is how far it has shifted across the road to meet the army. */
export type Squad = { y: number; cx: number; initial: number; count: number; enemies: Enemy[]; beatenAt: number | null; wide: number };
export type Row = { y: number; gates: readonly [Gate, Gate]; taken: 0 | 1 | null; passedAt: number | null };
type Clash = { squad: Squad; startAt: number; duration: number; armyFrom: number; loss: number; siege: boolean };
export type Blast = { x: number; y: number; at: number; size: number };
export type Puff = { x: number; y: number; vx: number; vy: number; size: number; grow: number; age: number; life: number; alpha: number; dark: boolean };
export type Coin = { kind: Resource; x: number; y: number; age: number; delay: number };
export type Ripple = { x: number; y: number; at: number };
export type Shot = { x0: number; y0: number; x1: number; y1: number; age: number; duration: number; arc: number; shell: boolean };
type Event = { at: number; run: (s: Run) => void };
type Press = { x: number; armyX: number; moved: boolean };

export type Run = EffectsLayer & {
  phase: MiniGamePhase;
  scene: Scene;
  sceneAt: number;
  time: number;
  idle: number;
  /** Whether the viewer has steered at all; until then the prompt and the swipe hint stay up. */
  steered: boolean;
  shake: number;
  camera: { x: number; y: number; zoom: number };
  framedPortrait: boolean | null;
  army: { x: number; y: number; target: number; count: number; age: number; ageAt: number };
  troops: Troop[];
  rows: Row[];
  squads: Squad[];
  fortress: { wall: number; defenders: Squad; brokenAt: number | null };
  clash: Clash | null;
  strikeAt: number | null;
  bombersAt: number | null;
  conqueredAt: number | null;
  fallenAt: number | null;
  retries: number;
  blasts: Blast[];
  puffs: Puff[];
  shots: Shot[];
  coins: Coin[];
  ripples: Ripple[];
  kills: number;
  /** When the last loot number floated up, so they come one at a time. */
  lootAt: number;
  gold: number;
  food: number;
  shown: Record<Resource, number>;
  /** The ages the army reached, for the victory screen. */
  peakAge: number;
  doneAt: number | null;
  endTime: number;
  timeline: Event[];
  press: Press | null;
  musicOn: boolean;
  cues: SoundCue[];
  cueAt: Partial<Record<SoundCue, number>>;
  random: Random;
  nextId: number;
  view: View;
  safe: View;
};

const CUE_GAP: Partial<Record<SoundCue, number>> = { hit: 0.08, coin: 0.09, pop: 0.05, boom: 0.12, tap: 0.05 };
export const COIN_FLIGHT = 0.7;
export const RIPPLE_SECONDS = 0.45;
export const BLAST_SECONDS = 0.55;
export const MORPH_SECONDS = 0.45;
/** The turn of the golden angle: each troop's place in the sunflower the army marches in. */
const GOLDEN = 2.39996;

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

// ---------- the track ----------

/** A stop on the road, `at` world px north of the start, in world y. */
const north = (at: number) => -at;

export const fortressWall = () => north(FORTRESS.at);
export const keepPoint = (): Point => ({ x: 0, y: fortressWall() - FORTRESS.keepBack });
export const towerPoints = (): Point[] => [-1, 1].map((side) => ({ x: side * FORTRESS.towerX, y: fortressWall() - FORTRESS.towerBack }));

const squadEnemies = (s: Run, squad: Squad) => {
  const n = Math.min(SQUAD.cap + (squad.wide > 1 ? 14 : 0), Math.ceil(squad.count));
  squad.enemies = [];
  for (let i = 0; i < n; i++) {
    const r = SQUAD.spacing * Math.sqrt(i) * 0.95;
    const a = i * GOLDEN;
    squad.enemies.push({
      id: s.nextId++,
      x: Math.cos(a) * r * squad.wide + s.random.between(-3, 3),
      y: squad.y + Math.sin(a) * r * 0.62,
      flip: s.random.next() < 0.5,
      bornAt: -10,
      diedAt: null,
    });
  }
};

const makeSquad = (s: Run, y: number, count: number, wide = 1): Squad => {
  const squad: Squad = { y, cx: 0, initial: count, count, enemies: [], beatenAt: null, wide };
  squadEnemies(s, squad);
  return squad;
};

const layTrack = (s: Run) => {
  s.rows = TRACK.filter((stop) => stop.gates).map((stop) => ({ y: north(stop.at), gates: stop.gates!, taken: null, passedAt: null }));
  s.squads = TRACK.filter((stop) => stop.squad).map((stop) => makeSquad(s, north(stop.at), stop.squad!));
  s.fortress = { wall: fortressWall(), defenders: makeSquad(s, fortressWall() + FORTRESS.front, FORTRESS.defenders, 1.9), brokenAt: null };
};

// ---------- setup ----------

const freshArmy = () => ({ x: 0, y: 0, target: 0, count: START.count, age: START.age, ageAt: -10 });

export const createRun = (seed: number): Run => {
  const s: Run = {
    phase: 'playing',
    scene: 'march',
    sceneAt: 0,
    time: 0,
    idle: 0,
    steered: false,
    shake: 0,
    camera: { x: 0, y: -CAMERA.landscape.lead, zoom: CAMERA.landscape.zoom },
    framedPortrait: null,
    army: freshArmy(),
    troops: [],
    rows: [],
    squads: [],
    fortress: { wall: 0, defenders: { y: 0, cx: 0, initial: 0, count: 0, enemies: [], beatenAt: null, wide: 1 }, brokenAt: null },
    clash: null,
    strikeAt: null,
    bombersAt: null,
    conqueredAt: null,
    fallenAt: null,
    retries: 0,
    blasts: [],
    puffs: [],
    shots: [],
    coins: [],
    ripples: [],
    kills: 0,
    lootAt: -10,
    gold: 0,
    food: 0,
    shown: { gold: 0, food: 0 },
    peakAge: START.age,
    doneAt: null,
    endTime: 0,
    timeline: [],
    press: null,
    musicOn: false,
    cues: [],
    cueAt: {},
    random: createRandom(seed),
    nextId: 1,
    particles: [],
    floaters: [],
    view: { left: 0, top: 0, right: STAGE.width, bottom: STAGE.height },
    safe: { left: 0, top: 0, right: STAGE.width, bottom: STAGE.height },
  };
  layTrack(s);
  syncTroops(s, true);
  return s;
};

export const startRun = (s: Run) => {
  s.phase = 'playing';
};

const cue = (s: Run, sound: SoundCue) => {
  const gap = CUE_GAP[sound] ?? 0;
  const last = s.cueAt[sound];
  if (last !== undefined && s.time - last < gap) return;
  s.cueAt[sound] = s.time;
  s.cues.push(sound);
};

const enter = (s: Run, scene: Scene) => {
  s.scene = scene;
  s.sceneAt = s.time;
};

const later = (s: Run, delay: number, run: (s: Run) => void) => s.timeline.push({ at: s.time + delay, run });

const runTimeline = (s: Run) => {
  const due = s.timeline.filter((e) => e.at <= s.time);
  if (!due.length) return;
  s.timeline = s.timeline.filter((e) => e.at > s.time);
  due.forEach((e) => e.run(s));
};

const startMusic = (s: Run) => {
  if (s.musicOn) return;
  s.musicOn = true;
  cue(s, 'music');
};

// ---------- camera and layout ----------

export const isPortrait = (s: Run) => s.view.bottom - s.view.top > s.view.right - s.view.left;

/** At the stronghold the camera pulls back to hold the army, the defenders and the stronghold at once. */
const framing = (s: Run) => {
  const base = isPortrait(s) ? CAMERA.portrait : CAMERA.landscape;
  const atFort = s.scene === 'siege' || s.scene === 'strike' || s.scene === 'conquered' || (s.scene === 'victory' && s.conqueredAt !== null);
  if (!atFort) return { zoom: base.zoom, y: s.army.y - base.lead };
  return isPortrait(s) ? { zoom: 0.95, y: s.army.y - 340 } : { zoom: 0.6, y: s.army.y - 250 };
};

const stepCamera = (s: Run, dt: number) => {
  const goal = framing(s);
  const portrait = isPortrait(s);
  if (s.framedPortrait !== portrait) {
    s.framedPortrait = portrait;
    s.camera = { x: 0, ...goal };
    return;
  }
  const k = 1 - Math.exp(-dt * 5);
  const kz = 1 - Math.exp(-dt * 1.6);
  s.camera.y += (goal.y - s.camera.y) * k;
  s.camera.zoom = Math.exp(Math.log(s.camera.zoom) + (Math.log(goal.zoom) - Math.log(s.camera.zoom)) * kz);
};

export const toScreen = (s: Run, p: Point): Point => ({
  x: STAGE.width / 2 + (p.x - s.camera.x) * s.camera.zoom,
  y: STAGE.height / 2 + (p.y - s.camera.y) * s.camera.zoom,
});
export const toWorld = (s: Run, p: Point): Point => ({
  x: s.camera.x + (p.x - STAGE.width / 2) / s.camera.zoom,
  y: s.camera.y + (p.y - STAGE.height / 2) / s.camera.zoom,
});

export const hudLeft = (s: Run) => Math.max(s.safe.left, -240) + 10;
export const hudRight = (s: Run) => Math.min(s.safe.right, STAGE.width + 240) - 10;
export const hudTop = (s: Run) => (isPortrait(s) ? s.safe.top : 0);
export const hudBottom = (s: Run) => (isPortrait(s) ? s.safe.bottom : Math.min(s.safe.bottom, STAGE.height + 60));
export const screenMiddle = (s: Run) => (Math.max(s.view.left, -240) + Math.min(s.view.right, STAGE.width + 240)) / 2;
/** Where the big call-outs go: the upper middle of the screen, over the road ahead. */
export const bandY = (s: Run) => (isPortrait(s) ? hudTop(s) + (hudBottom(s) - hudTop(s)) * 0.3 : hudTop(s) + 150);
export const RESOURCES: Resource[] = ['gold', 'food'];
export const counterIcon = (s: Run, slot: number): Point => ({ x: hudLeft(s) + 18 + slot * 136, y: hudTop(s) + 22 });

export const PANEL = { width: 440, height: 54 };
export const panelRect = (s: Run): Rect => {
  const w = Math.min(PANEL.width, s.safe.right - s.safe.left - 40);
  return { x: screenMiddle(s) - w / 2, y: hudBottom(s) - PANEL.height - 16, w, h: PANEL.height };
};

export const finished = (s: Run) => s.phase === 'won' || s.phase === 'lost';
export const resultVisible = (s: Run) => finished(s) && s.endTime >= RESULT_REVEAL;
export const isStoreTarget = (s: Run) => resultVisible(s) && s.endTime >= RESULT_REVEAL + 0.6;

/** What the viewer is asked to do now: steer the army through the gates, or call the air strike. */
export const ask = (s: Run): 'steer' | 'strike' | null => {
  if (s.scene === 'strike' && s.bombersAt === null) return 'strike';
  if (s.scene === 'march' && nextRow(s)) return 'steer';
  return null;
};

export const nextRow = (s: Run) => s.rows.find((row) => row.passedAt === null) ?? null;

/** How much stronger the army comes out of a gate: an age counts for more than its numbers, as it should. */
const worth = (s: Run, gate: Gate) => {
  const { count, age } = s.army;
  if (gate.kind === 'add') return count + (gate.n ?? 0);
  if (gate.kind === 'mul') return count * (gate.n ?? 1);
  if (gate.kind === 'sub') return count - (gate.n ?? 0);
  return age + 1 < AGES.length ? count * (AGES[age + 1].power / AGES[age].power) * 1.5 : count + 10;
};
/** The better gate of a pair, as the autopilot takes it. */
export const bestSide = (s: Run, row: Row): 0 | 1 => (worth(s, row.gates[1]) > worth(s, row.gates[0]) ? 1 : 0);
/** The middle of one gate of a pair, world x. */
export const gateX = (side: 0 | 1) => (side ? 1 : -1) * (ROAD.half / 2);

// ---------- the army ----------

export const armyPower = (s: Run) => AGES[s.army.age].power;
const visibleTarget = (s: Run) => (s.army.count <= 0 ? 0 : Math.min(AGES[s.army.age].cap, Math.ceil(s.army.count / AGES[s.army.age].per)));
export const slotPoint = (slot: number, age: number): Point => {
  const r = AGES[age].spacing * Math.sqrt(slot) * 0.95;
  const a = slot * GOLDEN;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.62 };
};
/** How far the army reaches ahead of its middle, world px. */
export const armyReach = (s: Run) => AGES[s.army.age].spacing * Math.sqrt(Math.max(1, visibleTarget(s))) * 0.62 + 10;
export const aliveTroops = (s: Run) => s.troops.filter((t) => t.diedAt === null);

/** Matches the drawn troops to the army's count: new ones pop in at the back, the fallen go from the front. */
const syncTroops = (s: Run, instant = false, merge = false) => {
  const alive = aliveTroops(s);
  const want = visibleTarget(s);
  if (alive.length > want) {
    // In a clash the front rank falls; otherwise the stragglers at the edge go.
    const order = [...alive].sort((a, b) => (s.clash ? a.y - b.y : b.slot - a.slot));
    for (const t of order.slice(0, alive.length - want)) {
      t.diedAt = s.time;
      t.merged = merge;
      t.wx = s.army.x + t.x;
      t.wy = s.army.y + t.y;
      if (!merge) {
        puff(s, { x: t.wx, y: t.wy - 8 }, 1, 20, 6, 0.6);
        spawnBurst(s, s.random, t.wx, t.wy - 14, '#d8c19a', { count: 4, speed: 60, size: 2, lifetime: 0.35 });
      }
    }
  }
  const living = aliveTroops(s).sort((a, b) => a.slot - b.slot);
  living.forEach((t, i) => (t.slot = i));
  for (let i = living.length; i < want; i++) {
    const at = slotPoint(i, s.army.age);
    s.troops.push({
      id: s.nextId++,
      slot: i,
      x: instant ? at.x : at.x * 0.4,
      y: instant ? at.y : at.y * 0.4 - 20,
      age: s.army.age,
      bornAt: instant ? -10 : s.time + s.random.between(0, 0.25),
      morphAt: null,
      diedAt: null,
      wx: 0,
      wy: 0,
      merged: false,
    });
  }
};

const stepTroops = (s: Run, dt: number) => {
  const k = 1 - Math.exp(-dt * 6);
  for (const t of s.troops) {
    if (t.morphAt !== null && s.time >= t.morphAt) {
      t.age = s.army.age;
      t.morphAt = null;
      spawnBurst(s, s.random, s.army.x + t.x, s.army.y + t.y - 20, '#fff2b0', { count: 5, speed: 70, size: 2.2, lifetime: 0.45 });
    }
    if (t.diedAt !== null) continue;
    const goal = slotPoint(t.slot, s.army.age);
    t.x += (goal.x - t.x) * k;
    t.y += (goal.y - t.y) * k;
  }
  s.troops = s.troops.filter((t) => t.diedAt === null || s.time - t.diedAt < 0.6);
};

const setCount = (s: Run, count: number) => {
  s.army.count = Math.max(0, Math.round(count));
  syncTroops(s);
};

const ageUp = (s: Run) => {
  const before = s.army.age;
  if (before + 1 >= AGES.length) {
    setCount(s, s.army.count + 10);
    return;
  }
  s.army.age = before + 1;
  s.army.ageAt = s.time;
  s.peakAge = Math.max(s.peakAge, s.army.age);
  // The front rank changes first and the wave runs back through the army.
  for (const t of aliveTroops(s)) t.morphAt = s.time + 0.08 + clamp01((t.y + 60) / 140) * 0.4;
  later(s, 0.55, (state) => syncTroops(state, false, true));
  cue(s, 'merge');
  later(s, 0.25, (state) => cue(state, 'sparkle'));
  s.shake = Math.max(s.shake, 0.3);
};

// ---------- effects ----------

const puff = (s: Run, at: Point, count: number, size: number, spread: number, alpha = 0.85, dark = false) => {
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

const blast = (s: Run, at: Point, size: number) => {
  s.blasts.push({ x: at.x, y: at.y, at: s.time, size });
  puff(s, { x: at.x, y: at.y - size * 0.2 }, 2, size * 0.6, size * 0.3, 0.8, true);
  cue(s, 'boom');
};

const stepPuffs = (s: Run, dt: number) => {
  for (const p of s.puffs) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  s.puffs = s.puffs.filter((p) => p.age < p.life);
  s.blasts = s.blasts.filter((b) => s.time - b.at < BLAST_SECONDS);
  s.ripples = s.ripples.filter((r) => s.time - r.at < RIPPLE_SECONDS);
  for (const shot of s.shots) shot.age += dt;
  s.shots = s.shots.filter((shot) => shot.age < shot.duration);
};

const earn = (s: Run, kind: Resource, amount: number, from: Point, coins: number) => {
  if (kind === 'gold') s.gold += amount;
  else s.food += amount;
  const at = toScreen(s, from);
  for (let i = 0; i < coins; i++) s.coins.push({ kind, x: at.x + s.random.between(-12, 12), y: at.y + s.random.between(-8, 8), age: 0, delay: i * 0.06 });
};

const stepCoins = (s: Run, dt: number) => {
  for (const coin of s.coins) {
    coin.age += dt;
    if (coin.age - coin.delay >= COIN_FLIGHT) cue(s, 'coin');
  }
  s.coins = s.coins.filter((coin) => coin.age - coin.delay < COIN_FLIGHT);
  for (const kind of RESOURCES) {
    const goal = kind === 'gold' ? s.gold : s.food;
    s.shown[kind] += (goal - s.shown[kind]) * (1 - Math.exp(-dt * 5));
    if (Math.abs(goal - s.shown[kind]) < 1) s.shown[kind] = goal;
  }
};

// ---------- the gates ----------

const gateLabel = (gate: Gate) => (gate.kind === 'add' ? `+${gate.n}` : gate.kind === 'mul' ? `×${gate.n}` : gate.kind === 'sub' ? `−${gate.n}` : '');

const passRow = (s: Run, row: Row) => {
  const side: 0 | 1 = s.army.x < 0 ? 0 : 1;
  row.taken = side;
  row.passedAt = s.time;
  const gate = row.gates[side];
  const at = toScreen(s, { x: gateX(side), y: row.y - 60 });
  spawnBurst(s, s.random, gateX(side), row.y - 40, gate.kind === 'sub' ? '#ff8a6a' : '#fff2b0', { count: 16, speed: 160, size: 3, lifetime: 0.6 });
  if (gate.kind === 'age') {
    ageUp(s);
    return;
  }
  if (gate.kind === 'add') setCount(s, s.army.count + (gate.n ?? 0));
  if (gate.kind === 'mul') setCount(s, s.army.count * (gate.n ?? 1));
  if (gate.kind === 'sub') setCount(s, s.army.count - (gate.n ?? 0));
  spawnFloater(s, { x: at.x, y: at.y, text: gateLabel(gate), color: gate.kind === 'sub' ? '#ff8a6a' : '#fff2a0', size: 34, lifetime: 0.9 });
  cue(s, gate.kind === 'sub' ? 'hit' : 'pop');
  if (s.army.count <= 0) fall(s);
};

// ---------- clashes ----------

const startClash = (s: Run, squad: Squad, siege: boolean) => {
  const duration = siege ? FIGHT.siege : Math.min(FIGHT.max, FIGHT.base + FIGHT.perEnemy * squad.initial);
  s.clash = { squad, startAt: s.time, duration, armyFrom: s.army.count, loss: Math.ceil(squad.initial / armyPower(s)), siege };
  enter(s, siege ? 'siege' : 'fight');
  cue(s, 'hit');
  s.shake = Math.max(s.shake, 0.35);
};

/** Where the two sides meet, world px. */
export const frontLine = (s: Run): Point => ({ x: s.army.x * 0.5, y: s.army.y - armyReach(s) + 4 });

const stepClash = (s: Run, dt: number) => {
  const clash = s.clash;
  if (!clash) return;
  const p = clamp01((s.time - clash.startAt) / clash.duration);
  // The band closes in on the army wherever on the road it meets it.
  const shift = (s.army.x - clash.squad.cx) * (1 - Math.exp(-dt * 5));
  clash.squad.cx += shift;
  for (const e of clash.squad.enemies) e.x += shift;
  const armyLeft = Math.max(0, Math.round(clash.armyFrom - clash.loss * p));
  const enemyLeft = Math.max(0, Math.round(clash.squad.initial * (1 - p)));
  if (armyLeft !== s.army.count) setCount(s, armyLeft);
  const fallen = Math.round(clash.squad.count) - enemyLeft;
  if (fallen > 0) {
    clash.squad.count = enemyLeft;
    s.kills += fallen;
    const visible = Math.min(clash.squad.enemies.filter((e) => e.diedAt === null).length, enemyLeft === 0 ? 999 : Math.ceil((enemyLeft / clash.squad.initial) * clash.squad.enemies.length));
    const living = clash.squad.enemies.filter((e) => e.diedAt === null).sort((a, b) => b.y - a.y);
    const drop = living.length - (enemyLeft === 0 ? 0 : visible);
    living.slice(0, Math.max(0, drop)).forEach((e) => {
      e.diedAt = s.time;
      spawnBurst(s, s.random, e.x, e.y - 14, '#ffe08a', { count: 5, speed: 80, size: 2, lifetime: 0.45, hasGravity: true });
      puff(s, { x: e.x, y: e.y - 8 }, 1, 18, 6, 0.55);
    });
    // Loot flies to the counters a coin at a time, with a number now and then, so the stream stays readable.
    const flying = s.time - s.lootAt > 0.22;
    earn(s, 'gold', LOOT.gold * fallen, { x: frontLine(s).x, y: frontLine(s).y - 30 }, flying ? 1 : 0);
    earn(s, 'food', LOOT.food * fallen, { x: frontLine(s).x, y: frontLine(s).y - 30 }, flying ? 1 : 0);
    if (flying) {
      s.lootAt = s.time;
      const at = toScreen(s, { x: frontLine(s).x + s.random.between(-60, 60), y: frontLine(s).y - 40 });
      spawnFloater(s, { x: at.x, y: at.y, text: `+${LOOT.gold * fallen}`, color: '#ffe066', size: 18, lifetime: 0.8 });
    }
  }
  // The din of the clash: dust and sparks along the front; shells for an army of tanks.
  const front = frontLine(s);
  if (s.random.next() < dt * 14) {
    puff(s, { x: front.x + s.random.between(-90, 90), y: front.y + s.random.between(-14, 6) }, 1, 22, 10, 0.55);
    cue(s, 'hit');
  }
  if (s.army.age === AGES.length - 1 && s.random.next() < dt * 6) shell(s, clash.squad);
  if (clash.siege) towerFire(s, dt);
  if (s.army.count <= 0) {
    s.clash = null;
    fall(s);
    return;
  }
  if (p >= 1) {
    clash.squad.beatenAt = s.time;
    clash.squad.count = 0;
    s.clash = null;
    if (clash.siege) {
      enter(s, 'strike');
      s.strikeAt = s.time;
    } else {
      enter(s, 'march');
      cue(s, 'sparkle');
    }
  }
};

/** A tank fires: a flash at its muzzle, a shell, a blast among the raiders. */
const shell = (s: Run, squad: Squad) => {
  const tanks = aliveTroops(s);
  const living = squad.enemies.filter((e) => e.diedAt === null);
  if (!tanks.length) return;
  const tank = s.random.pick(tanks);
  const from = { x: s.army.x + tank.x, y: s.army.y + tank.y - 40 };
  const to = living.length ? s.random.pick(living) : { x: from.x, y: squad.y };
  s.shots.push({ x0: from.x, y0: from.y, x1: to.x, y1: to.y - 8, age: 0, duration: 0.18, arc: 0.05, shell: true });
  later(s, 0.18, (state) => blast(state, { x: to.x, y: to.y }, 70));
};

/** The stronghold's towers shoot at the army while it storms the defenders. */
const towerFire = (s: Run, dt: number) => {
  if (s.fortress.brokenAt !== null || s.random.next() > dt * 3) return;
  const tower = s.random.pick(towerPoints());
  const troops = aliveTroops(s);
  if (!troops.length) return;
  const t = s.random.pick(troops);
  s.shots.push({ x0: tower.x, y0: tower.y - 70, x1: s.army.x + t.x, y1: s.army.y + t.y - 10, age: 0, duration: 0.5, arc: 0.2, shell: false });
};

// ---------- the fall and the march out again ----------

const fall = (s: Run) => {
  if (s.scene === 'fallen') return;
  enter(s, 'fallen');
  s.fallenAt = s.time;
  cue(s, 'lose');
  later(s, FALLEN_HOLD, (state) => retry(state));
};

const retry = (s: Run) => {
  s.retries++;
  s.army = freshArmy();
  s.troops = [];
  s.clash = null;
  s.gold = 0;
  s.food = 0;
  s.kills = 0;
  s.peakAge = START.age;
  layTrack(s);
  syncTroops(s);
  s.camera.y = framing(s).y;
  s.idle = 0;
  enter(s, 'march');
};

// ---------- the air strike ----------

const callStrike = (s: Run) => {
  if (s.scene !== 'strike' || s.bombersAt !== null) return;
  s.bombersAt = s.time;
  cue(s, 'whoosh');
  const keep = keepPoint();
  // The bombs walk up the stronghold as the bombers pass over it.
  for (let i = 0; i < 18; i++) {
    const t = BOMBERS.flight * (0.32 + (i / 18) * 0.38);
    later(s, t, (state) => {
      const x = state.random.between(-FORTRESS.wallHalf + 20, FORTRESS.wallHalf - 20);
      const y = keep.y + FORTRESS.keepBack + state.random.between(-160, 40);
      blast(state, { x, y }, state.random.between(80, 130));
      state.shake = Math.max(state.shake, 0.4);
    });
  }
  later(s, BOMBERS.flight * 0.55, (state) => {
    state.fortress.brokenAt = state.time;
    blast(state, keep, 220);
    for (const tower of towerPoints()) blast(state, tower, 140);
    puff(state, { x: keep.x, y: keep.y - 40 }, 10, 90, 120, 0.9, true);
    state.shake = 1;
  });
  later(s, BOMBERS.flight, (state) => {
    enter(state, 'conquered');
    state.conqueredAt = state.time;
    cue(state, 'sparkle');
    later(state, CONQUERED_HOLD, finish);
  });
};

/** Where the bombers are, world px: three abreast, from below the screen to past the stronghold. */
export const bomberPoints = (s: Run): Point[] => {
  if (s.bombersAt === null) return [];
  const t = (s.time - s.bombersAt) / BOMBERS.flight;
  if (t > 1.2) return [];
  const from = s.army.y + 700;
  const to = keepPoint().y - 900;
  return Array.from({ length: BOMBERS.count }, (_, i) => {
    const lag = Math.abs(i - (BOMBERS.count - 1) / 2) * 0.06;
    const k = t - lag;
    return { x: (i - (BOMBERS.count - 1) / 2) * BOMBERS.spread, y: from + (to - from) * k };
  });
};

const finish = (s: Run) => {
  if (finished(s)) return;
  s.phase = 'won';
  enter(s, 'victory');
  s.doneAt = s.time;
  s.endTime = 0;
  cue(s, 'win');
};

// ---------- the march ----------

const stepMarch = (s: Run, dt: number) => {
  const row = nextRow(s);
  if (!s.press && s.idle >= AUTO_AFTER && row) s.army.target = gateX(bestSide(s, row));
  // Past the last gates the army forms up in the middle of the road for the stronghold.
  if (!row && s.army.y < s.rows[s.rows.length - 1].y - 60) s.army.target = 0;
  const limit = ROAD.half - 70;
  s.army.target = Math.max(-limit, Math.min(limit, s.army.target));
  s.army.x += (s.army.target - s.army.x) * (1 - Math.exp(-dt * MARCH.steer));
  s.army.y -= MARCH.speed * dt;
  if (row && s.army.y <= row.y) passRow(s, row);
  if (s.scene !== 'march') return;
  const squad = s.squads.find((q) => q.beatenAt === null);
  if (squad && s.army.y - armyReach(s) <= squad.y + 26) {
    startClash(s, squad, false);
    return;
  }
  const defenders = s.fortress.defenders;
  if (!squad && s.army.y - armyReach(s) <= defenders.y + 40) startClash(s, defenders, true);
};

/** The victory screen's stars land in the medal one after another, each with its sound. */
const stepVictory = (s: Run, before: number) => {
  VICTORY_STARS.forEach((at, i) => {
    const landing = RESULT_REVEAL + at + STAR_DROP;
    if (before < landing && s.endTime >= landing) cue(s, i === VICTORY_STARS.length - 1 ? 'sparkle' : 'pop');
  });
};

export const step = (s: Run, dt: number) => {
  s.time += dt;
  s.shake = Math.max(0, s.shake - dt * 1.6);
  stepEffectsLayer(s, dt);
  stepCamera(s, dt);
  stepPuffs(s, dt);
  stepCoins(s, dt);
  stepTroops(s, dt);
  if (finished(s)) {
    const before = s.endTime;
    s.endTime += dt;
    stepVictory(s, before);
    return;
  }
  s.idle += dt;
  runTimeline(s);
  if (s.scene === 'march') stepMarch(s, dt);
  else if (s.scene === 'fight' || s.scene === 'siege') stepClash(s, dt);
  else if (s.scene === 'strike' && s.bombersAt === null && s.time - (s.strikeAt ?? s.time) >= STRIKE_AUTO) callStrike(s);
};

// ---------- input ----------

export const handlePointer = (s: Run, e: GamePointerEvent) => {
  if (finished(s)) return;
  if (e.phase === 'down') {
    s.idle = 0;
    s.press = { x: e.x, armyX: s.army.target, moved: false };
    startMusic(s);
    return;
  }
  const press = s.press;
  if (!press) return;
  if (e.phase === 'move') {
    s.idle = 0;
    const dx = (e.x - press.x) / s.camera.zoom;
    if (Math.abs(dx) > 6) {
      press.moved = true;
      s.steered = true;
    }
    if (s.scene === 'march' || s.scene === 'fight') s.army.target = press.armyX + dx * MARCH.drag;
    return;
  }
  s.press = null;
  if (e.phase === 'cancel' || press.moved) return;
  s.ripples.push({ x: e.x, y: e.y, at: s.time });
  if (s.scene === 'strike') callStrike(s);
  else cue(s, 'tap');
};
