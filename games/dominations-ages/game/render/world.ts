import { AGES, FORTRESS, GATE, SQUAD } from '../config';
import {
  BLAST_SECONDS,
  MORPH_SECONDS,
  bomberPoints,
  fortressWall,
  keepPoint,
  towerPoints,
  type Enemy,
  type Row,
  type Run,
  type Shot,
  type Squad,
  type Troop,
} from '../session';
import { AGE_CLIPS, BOMBER_CLIP, CAMP, ENEMY_TOWER, FRAMES, GROUND, HORDE_CLIPS, PADS, ROAD, RUIN, STRONGHOLD, TILE, WALL_SPRITES, type Clip } from '../ages-art';

import { clamp01, easeOutBack, INK, SERIF, sprite, type AgesArt } from './art';

/** Past the baked stretch the screen is filled with the woods' own deep green. */
const GROUND_FILL = '#3f6a1e';

const groundPatterns = new WeakMap<HTMLImageElement, CanvasPattern | null>();

/** The road repeats up the screen as far as the army marches; the woods go on either side. */
export const drawGround = (c: CanvasRenderingContext2D, s: Run, art: AgesArt) => {
  const top = s.camera.y - 2400;
  if (!art.ground) {
    c.fillStyle = GROUND_FILL;
    c.fillRect(-4000, top, 8000, 4800);
    return;
  }
  let pattern = groundPatterns.get(art.ground);
  if (pattern === undefined) {
    pattern = c.createPattern(art.ground, 'repeat');
    groundPatterns.set(art.ground, pattern);
  }
  if (!pattern) return;
  const k = 1 / GROUND.res;
  pattern.setTransform(new DOMMatrix([k, 0, 0, k, -GROUND.x, 0]));
  c.fillStyle = pattern;
  c.fillRect(-4000, top, 8000, 4800);
};

/** A world-sized frame of the effects in the atlas, centred on (x, y). */
const flat = (c: CanvasRenderingContext2D, sheet: HTMLImageElement, name: string, x: number, y: number, size: number, angle = 0) => {
  const frame = FRAMES[name];
  if (!frame) return;
  const [fx, fy, fw, fh] = frame;
  const k = size / Math.max(fw, fh);
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.drawImage(sheet, fx, fy, fw, fh, (-fw * k) / 2, (-fh * k) / 2, fw * k, fh * k);
  c.restore();
};

const frameOf = (clip: Clip, seconds: number, loop = true) => {
  const i = Math.floor(Math.max(0, seconds) * clip.fps);
  return clip.frames[loop ? i % clip.frames.length : Math.min(clip.frames.length - 1, i)];
};

const shadow = (c: CanvasRenderingContext2D, x: number, y: number, rx: number, alpha = 0.35) => {
  c.fillStyle = `rgba(20, 30, 8, ${alpha})`;
  c.beginPath();
  c.ellipse(x, y, rx, rx * 0.4, 0, 0, Math.PI * 2);
  c.fill();
};

// ---------- the camp and the stronghold ----------

/** The Stone Age camp the army marches out of, on the game's packed-earth splats. */
export const drawCamp = (c: CanvasRenderingContext2D, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  for (const b of CAMP) sprite(c, sheet, PADS[b.sprite.startsWith('TownCenter') ? 1 : 0], b.x, b.y, b.sprite.startsWith('TownCenter') ? 0.75 : 0.85);
  for (const b of [...CAMP].sort((a, z) => a.y - z.y)) sprite(c, sheet, b.sprite, b.x, b.y, b.sprite.startsWith('TownCenter') ? 1.15 : 1);
};

/** The horde's stronghold: its keep, a tower either side, and a stone wall across the road; in ruins and burning once bombed. */
export const drawFortress = (c: CanvasRenderingContext2D, s: Run, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  const keep = keepPoint();
  const wall = fortressWall();
  if (keep.y - s.camera.y > 1600 || keep.y - s.camera.y < -1600) return;
  const broken = s.fortress.brokenAt;
  sprite(c, sheet, PADS[1], keep.x, keep.y, 1.6);
  if (broken === null) {
    for (const t of towerPoints()) sprite(c, sheet, ENEMY_TOWER, t.x, t.y, FORTRESS.towerScale);
    sprite(c, sheet, STRONGHOLD, keep.x, keep.y, FORTRESS.keepScale);
    drawWall(c, sheet, wall);
    return;
  }
  const since = s.time - broken;
  // The keep sinks into its own dust as the ruins take its place.
  sprite(c, sheet, RUIN, keep.x, keep.y + 10, 1.1);
  if (since < 0.6) {
    c.save();
    c.globalAlpha = 1 - since / 0.6;
    sprite(c, sheet, STRONGHOLD, keep.x, keep.y + since * 60, FORTRESS.keepScale);
    c.restore();
  }
  drawFires(c, s, sheet, [keep, ...towerPoints(), { x: -150, y: wall }, { x: 140, y: wall + 6 }], since);
};

/** A wall straight across the road, zig-zagging along the game's grid: each step joins the last. */
const drawWall = (c: CanvasRenderingContext2D, sheet: HTMLImageElement, y: number) => {
  const half = FORTRESS.wallHalf;
  const step = TILE.width / 2;
  for (let x = -half, i = 0; x <= half; x += step, i++) {
    // Alternate runs down-left and up-left make a level line of crenellated stone.
    const up = i % 2 === 0;
    const at = { x, y: y + (up ? 0 : TILE.height / 2) };
    sprite(c, sheet, i === 0 ? WALL_SPRITES.post : up ? WALL_SPRITES.r : WALL_SPRITES.c, at.x, at.y, 1.05);
  }
};

const drawFires = (c: CanvasRenderingContext2D, s: Run, sheet: HTMLImageElement, at: { x: number; y: number }[], since: number) => {
  const grow = clamp01(since / 0.5);
  c.save();
  c.globalCompositeOperation = 'lighter';
  at.forEach((p, n) => {
    for (let i = 0; i < 3; i++) {
      const phase = (s.time * 1.5 + i * 0.33 + n * 0.21) % 1;
      c.globalAlpha = grow * Math.sin(Math.PI * phase) * 0.9;
      flat(c, sheet, 'flame', p.x + (i - 1) * 16 + Math.sin(s.time * 3 + i + n) * 3, p.y - 30 - phase * 34, 46 * (1 - phase * 0.4), Math.sin(s.time * 5 + i) * 0.2);
    }
  });
  c.restore();
};

// ---------- the gates ----------

const GOOD = ['rgba(70, 150, 255, 0.58)', 'rgba(30, 90, 220, 0.42)'];
const BAD = ['rgba(255, 90, 70, 0.6)', 'rgba(200, 30, 20, 0.45)'];
const AGE = ['rgba(255, 214, 90, 0.66)', 'rgba(220, 140, 20, 0.5)'];

const roundRect = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
};

const worldText = (c: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, fill: string | CanvasGradient) => {
  c.font = `${size}px ${SERIF}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.2;
  c.strokeStyle = INK;
  c.strokeText(value, x, y);
  c.fillStyle = fill;
  c.fillText(value, x, y);
};

/**
 * One gate: a glassy panel standing across half the road, blue for more troops, red for fewer, gold for
 * the next age (with the troop it turns the army into). It flares and bursts when the army goes through.
 */
const drawGate = (c: CanvasRenderingContext2D, s: Run, row: Row, side: 0 | 1, sheet: HTMLImageElement, ages: readonly string[], ageUp: string) => {
  const gate = row.gates[side];
  const x0 = side ? GATE.inset / 2 : -ROAD.half + GATE.inset;
  const x1 = side ? ROAD.half - GATE.inset : -GATE.inset / 2;
  const w = x1 - x0;
  const h = GATE.height;
  const y = row.y - h;
  const taken = row.taken === side;
  const gone = row.passedAt === null ? 0 : clamp01((s.time - row.passedAt) / (taken ? 0.35 : 0.5));
  if (gone >= 1) return;
  const colors = gate.kind === 'sub' ? BAD : gate.kind === 'age' ? AGE : GOOD;
  const pulse = 0.5 + 0.5 * Math.sin(s.time * 4 + side * 1.7);
  c.save();
  c.globalAlpha = 1 - gone;
  if (taken) {
    c.translate(x0 + w / 2, row.y - h / 2);
    c.scale(1 + gone * 0.35, 1 + gone * 0.35);
    c.translate(-(x0 + w / 2), -(row.y - h / 2));
  }
  // The panel's shadow on the road, then the glass.
  c.fillStyle = 'rgba(10, 20, 6, 0.22)';
  c.fillRect(x0 + 4, row.y - 4, w, 12);
  const g = c.createLinearGradient(0, y, 0, row.y);
  g.addColorStop(0, colors[0]);
  g.addColorStop(1, colors[1]);
  roundRect(c, x0, y, w, h, 10);
  c.fillStyle = g;
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = gate.kind === 'age' ? `rgba(255, 246, 200, ${0.75 + 0.25 * pulse})` : 'rgba(255, 255, 255, 0.85)';
  c.shadowColor = gate.kind === 'sub' ? 'rgba(255, 80, 60, 0.9)' : gate.kind === 'age' ? 'rgba(255, 220, 110, 1)' : 'rgba(120, 190, 255, 0.9)';
  c.shadowBlur = 10 + 8 * pulse;
  c.stroke();
  c.shadowBlur = 0;
  // A sheen across the glass.
  c.globalAlpha *= 0.35;
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(x0 + w * 0.12, y + 6);
  c.lineTo(x0 + w * 0.3, y + 6);
  c.lineTo(x0 + w * 0.16, row.y - 6);
  c.lineTo(x0 + w * 0.02, row.y - 6);
  c.closePath();
  c.fill();
  c.globalAlpha = 1 - gone;
  if (gate.kind === 'age') {
    const next = Math.min(AGES.length - 1, s.army.age + (row.passedAt === null ? 1 : 0));
    const clip = AGE_CLIPS[next].walk;
    const bob = Math.sin(s.time * 6) * 2;
    sprite(c, sheet, frameOf(clip, s.time), x0 + w * 0.22, row.y - 14 + bob, next === AGES.length - 1 ? 0.75 : 1.25);
    const gold = c.createLinearGradient(0, y + 20, 0, y + 50);
    gold.addColorStop(0, '#fff6c8');
    gold.addColorStop(1, '#f1b93a');
    worldText(c, ageUp, x0 + w * 0.6, y + 36, 30, gold);
    worldText(c, ages[next].toUpperCase(), x0 + w * 0.6, y + 72, 17, '#fff2c8');
  } else {
    const label = gate.kind === 'add' ? `+${gate.n}` : gate.kind === 'mul' ? `×${gate.n}` : `−${gate.n}`;
    worldText(c, label, x0 + w / 2, y + h / 2 + 2, 54, gate.kind === 'sub' ? '#ffd9d0' : '#ffffff');
  }
  c.restore();
};

/** The stone posts the gates hang between. */
const drawPosts = (c: CanvasRenderingContext2D, s: Run, row: Row, sheet: HTMLImageElement) => {
  const fade = row.passedAt === null ? 1 : 1 - clamp01((s.time - row.passedAt) / 0.5);
  if (fade <= 0) return;
  c.globalAlpha = fade;
  for (const x of [-ROAD.half + GATE.inset - 4, 0, ROAD.half - GATE.inset + 4]) sprite(c, sheet, WALL_SPRITES.post, x, row.y + 6, 1.2);
  c.globalAlpha = 1;
};

export const drawRows = (c: CanvasRenderingContext2D, s: Run, sheet: HTMLImageElement | undefined, ages: readonly string[], ageUp: string) => {
  if (!sheet) return;
  for (const row of s.rows) {
    if (row.y - s.camera.y < -1500 || row.y - s.camera.y > 900) continue;
    drawGate(c, s, row, 0, sheet, ages, ageUp);
    drawGate(c, s, row, 1, sheet, ages, ageUp);
    drawPosts(c, s, row, sheet);
  }
};

// ---------- the troops ----------

type Item = { depth: number; draw: () => void };

const troopFrame = (s: Run, t: Troop, fighting: boolean) => {
  const clips = AGE_CLIPS[t.age];
  const seconds = s.time + t.id * 0.37;
  // Only the tanks fire their own clip: the infantry's swings trail white streaks the team colour would stain.
  if (fighting && t.age === AGES.length - 1) return frameOf(clips.attack, seconds);
  return frameOf(clips.walk, fighting ? seconds * 1.4 : seconds);
};

/** One troop of the army: it pops in when it joins, flashes as it turns into the next age, fades as it falls. */
const drawTroop = (c: CanvasRenderingContext2D, s: Run, t: Troop, sheet: HTMLImageElement, fighting: boolean) => {
  const dead = t.diedAt !== null;
  const x = dead ? t.wx : s.army.x + t.x;
  const y = dead ? t.wy : s.army.y + t.y;
  const age = AGES[t.age];
  const tank = t.age === AGES.length - 1;
  const born = easeOutBack(clamp01((s.time - t.bornAt) / 0.3));
  if (born <= 0) return;
  let alpha = 1;
  let scale = age.scale * born;
  if (dead) {
    const k = clamp01((s.time - (t.diedAt ?? 0)) / 0.6);
    alpha = 1 - k;
    if (t.merged) scale *= 1 - k * 0.6;
  }
  // Infantry face up the road, half to the left and half to the right, and all lean into a turn.
  const lean = s.army.target - s.army.x;
  const flip = tank ? false : Math.abs(lean) > 24 ? lean < 0 : t.id % 2 === 0;
  c.globalAlpha = alpha;
  shadow(c, x, y, tank ? 26 : t.age === 2 ? 13 : 9, 0.3);
  sprite(c, sheet, troopFrame(s, t, fighting), x, y, scale, flip);
  c.globalAlpha = 1;
  // The flash of the age up, over the troop as it changes.
  const since = s.time - s.army.ageAt;
  if (since >= 0 && since < 1.1) {
    const k = 1 - since / 1.1;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = k * (0.6 + 0.4 * Math.sin(since * 20));
    flat(c, sheet, 'starglow', x, y - 22, (tank ? 120 : 60) * (0.8 + since));
    c.restore();
  }
  if (t.morphAt !== null && t.morphAt - s.time < MORPH_SECONDS) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 1 - (t.morphAt - s.time) / MORPH_SECONDS;
    sprite(c, sheet, troopFrame(s, t, fighting), x, y, scale, flip);
    c.restore();
  }
};

const enemyFrame = (s: Run, e: Enemy, fighting: boolean) => {
  if (fighting) return frameOf(HORDE_CLIPS.attack, s.time + e.id * 0.29);
  return frameOf(HORDE_CLIPS.idle, s.time * 0.6 + e.id * 0.37);
};

const drawEnemy = (c: CanvasRenderingContext2D, s: Run, e: Enemy, sheet: HTMLImageElement, fighting: boolean) => {
  const k = e.diedAt === null ? 0 : clamp01((s.time - e.diedAt) / 0.5);
  if (k >= 1) return;
  c.globalAlpha = 1 - k;
  shadow(c, e.x, e.y, 9, 0.3);
  sprite(c, sheet, enemyFrame(s, e, fighting), e.x, e.y + k * 5, SQUAD.scale, e.flip);
  c.globalAlpha = 1;
};

/** The army and the horde in one pass, farthest first. */
export const drawTroops = (c: CanvasRenderingContext2D, s: Run, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  const items: Item[] = [];
  const fighting = s.clash !== null;
  for (const t of s.troops) items.push({ depth: (t.diedAt === null ? s.army.y + t.y : t.wy) - 0.5, draw: () => drawTroop(c, s, t, sheet, fighting) });
  const squads: Squad[] = [...s.squads, s.fortress.defenders];
  for (const q of squads) {
    if (q.y - s.camera.y < -1500 || q.y - s.camera.y > 900) continue;
    const clashing = s.clash?.squad === q;
    for (const e of q.enemies) items.push({ depth: e.y, draw: () => drawEnemy(c, s, e, sheet, clashing) });
  }
  items.sort((a, b) => a.depth - b.depth).forEach((item) => item.draw());
};

// ---------- the air strike ----------

/** The bombers' shadows race over the ground ahead of them. */
export const drawBomberShadows = (c: CanvasRenderingContext2D, s: Run) => {
  for (const p of bomberPoints(s)) {
    c.fillStyle = 'rgba(10, 20, 6, 0.28)';
    c.beginPath();
    c.ellipse(p.x + 50, p.y + 160, 70, 24, 0, 0, Math.PI * 2);
    c.fill();
  }
};

export const drawBombers = (c: CanvasRenderingContext2D, s: Run, sheet: HTMLImageElement | undefined) => {
  if (!sheet || s.bombersAt === null) return;
  bomberPoints(s).forEach((p, i) => sprite(c, sheet, frameOf(BOMBER_CLIP, s.time + i * 0.2), p.x, p.y, 1.25 * (i === 1 ? 1.12 : 1)));
};

// ---------- effects ----------

export const drawBlasts = (c: CanvasRenderingContext2D, s: Run, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const b of s.blasts) {
    const t = (s.time - b.at) / BLAST_SECONDS;
    c.globalAlpha = 1 - t * t;
    flat(c, sheet, 'blast', b.x, b.y - b.size * 0.3, b.size * (0.6 + 0.6 * easeOutBack(clamp01(t * 2))), t * 0.6);
  }
  c.restore();
};

const shotAt = (shot: Shot, t: number) => ({
  x: shot.x0 + (shot.x1 - shot.x0) * t,
  y: shot.y0 + (shot.y1 - shot.y0) * t - shot.arc * Math.hypot(shot.x1 - shot.x0, shot.y1 - shot.y0) * Math.sin(Math.PI * t),
});

/** Tank shells as bright streaks; the towers' arrows as dark darts. */
export const drawShots = (c: CanvasRenderingContext2D, s: Run) => {
  c.save();
  c.lineCap = 'round';
  for (const shot of s.shots) {
    const t = Math.min(1, shot.age / shot.duration);
    const head = shotAt(shot, t);
    const tail = shotAt(shot, Math.max(0, t - (shot.shell ? 0.35 : 0.08)));
    c.strokeStyle = shot.shell ? 'rgba(255, 230, 150, 0.95)' : '#3b2412';
    c.lineWidth = shot.shell ? 4 : 2;
    c.beginPath();
    c.moveTo(tail.x, tail.y);
    c.lineTo(head.x, head.y);
    c.stroke();
    if (shot.shell && shot.age < 0.06) {
      const glow = c.createRadialGradient(shot.x0, shot.y0, 0, shot.x0, shot.y0, 26);
      glow.addColorStop(0, 'rgba(255, 246, 200, 0.95)');
      glow.addColorStop(1, 'rgba(255, 200, 100, 0)');
      c.fillStyle = glow;
      c.fillRect(shot.x0 - 26, shot.y0 - 26, 52, 52);
    }
  }
  c.restore();
};

export const drawPuffs = (c: CanvasRenderingContext2D, s: Run, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  for (const p of s.puffs) {
    if (p.age < 0) continue;
    const life = p.age / p.life;
    c.globalAlpha = p.alpha * (1 - life * life) * clamp01(p.age * 10);
    flat(c, sheet, p.dark ? 'fireSmoke' : 'puff', p.x, p.y, p.size * 2);
  }
  c.globalAlpha = 1;
};

/** God rays turning behind the army as it enters a new age. */
export const drawAgeRays = (c: CanvasRenderingContext2D, s: Run, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  const since = s.time - s.army.ageAt;
  if (since < 0 || since > 1.6) return;
  const strength = Math.sin(Math.PI * clamp01(since / 1.6));
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const [turn, size] of [[0.6, 520], [-0.4, 400]] as const) {
    c.save();
    c.globalAlpha = strength * 0.8;
    c.translate(s.army.x, s.army.y - 20);
    c.rotate(s.time * turn);
    flat(c, sheet, 'godray', 0, 0, size);
    c.restore();
  }
  c.restore();
};
