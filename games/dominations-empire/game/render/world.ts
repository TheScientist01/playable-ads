import { AGE_GLOW, FELLING, PEON, RAID_TOWERS, RAIDER, TOWER_SCALE } from '../config';
import {
  towerDeck,
  towerMuzzle,
  towerOn,
  CORPSE_SECONDS,
  GLINT_SECONDS,
  isUp,
  nextPlot,
  plotsOpen,
  type Bit,
  type Built,
  type Peon,
  type Prop,
  type Raider,
  type Shot,
  type Tree,
  type Village,
} from '../session';
import { CHIP_FRAMES, CLIPS, FRAMES, GRAVE, GROUND, PADS, ROADS, TILE, TOWER_SLOTS, WORLD_PER_HD, type Clip } from '../village-art';

import { clamp01, easeOutBack, sprite, spriteTop, type VillageArt } from './art';

/** Past the baked meadow the screen is filled with the woods' own deep green. */
const GROUND_FILL = '#3f6a1e';
const POP = 0.35;
const GUARD_SCALE = 1.4;
const GRAVE_SCALE = 0.7;

/** Image px of the baked ground's woods corner the endless woods are made from: as large as stays clear of the meadow. */
const WOODS_TILE = 380;
const woodsTiles = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
/**
 * Endless woods past the baked ground, which an upright phone shows far more of: a corner of the
 * ground's own woods, mirrored into a 2 x 2 tile so it repeats without seams.
 */
const woodsPattern = (c: CanvasRenderingContext2D, ground: HTMLImageElement) => {
  let tile = woodsTiles.get(ground);
  if (!tile) {
    tile = document.createElement('canvas');
    tile.width = tile.height = WOODS_TILE * 2;
    const t = tile.getContext('2d');
    if (!t) return null;
    for (const [fx, fy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      t.setTransform(fx, 0, 0, fy, fx < 0 ? WOODS_TILE * 2 : 0, fy < 0 ? WOODS_TILE * 2 : 0);
      t.drawImage(ground, 0, 0, WOODS_TILE, WOODS_TILE, 0, 0, WOODS_TILE, WOODS_TILE);
    }
    woodsTiles.set(ground, tile);
  }
  const pattern = c.createPattern(tile, 'repeat');
  // The tile is in the ground image's px; scale it to world px like the ground itself.
  const k = 1 / GROUND.res;
  pattern?.setTransform(new DOMMatrix([k, 0, 0, k, GROUND.x, GROUND.y]));
  return pattern;
};

export const drawGround = (c: CanvasRenderingContext2D, s: Village, art: VillageArt) => {
  c.fillStyle = (art.ground && woodsPattern(c, art.ground)) || GROUND_FILL;
  c.fillRect(GROUND.x - 3000, GROUND.y - 3000, GROUND.width + 6000, GROUND.height + 6000);
  if (art.ground) c.drawImage(art.ground, GROUND.x, GROUND.y, GROUND.width, GROUND.height);
  if (art.roads && s.roadsAt !== null && s.time >= s.roadsAt) {
    c.globalAlpha = clamp01((s.time - s.roadsAt) / 0.6);
    c.drawImage(art.roads, ROADS.x, ROADS.y, ROADS.width, ROADS.height);
    c.globalAlpha = 1;
  }
};

/** The game's packed-earth splat under a footprint of `tiles` across. */
const pad = (c: CanvasRenderingContext2D, sheet: HTMLImageElement, x: number, y: number, tiles: number) => {
  const name = tiles >= 5 ? PADS[2] : tiles >= 3 ? PADS[1] : PADS[0];
  const size = tiles >= 5 ? 6 : tiles >= 3 ? 3 : 2;
  sprite(c, sheet, name, x, y, tiles / size);
};

/** How far a replaced building has gone: 0 standing, 1 gone. */
const goneShare = (s: Village, b: { goneAt: number | null }, seconds = 0.25) => (b.goneAt === null ? 0 : clamp01((s.time - b.goneAt) / seconds));

/** Towers and the Medieval buildings stand on packed earth; huts, homes and the clearings of the first ages do without. */
export const drawPads = (c: CanvasRenderingContext2D, s: Village, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  for (const b of s.buildings) {
    if (b.kind === 'home' || b.flat || !isUp(s, b)) continue;
    const alpha = clamp01((s.time - b.at) / 0.25) * (1 - goneShare(s, b));
    if (alpha <= 0) continue;
    c.globalAlpha = alpha;
    pad(c, sheet, b.x, b.y, b.footprint * (b.kind === 'tower' ? TOWER_SCALE : 1) + 0.6);
  }
  c.globalAlpha = 1;
};

/** A tile diamond `tiles` across, centred on (x, y). */
const diamond = (c: CanvasRenderingContext2D, x: number, y: number, tiles: number) => {
  const hw = (TILE.width * tiles) / 2;
  const hh = (TILE.height * tiles) / 2;
  c.beginPath();
  c.moveTo(x, y - hh);
  c.lineTo(x + hw, y);
  c.lineTo(x, y + hh);
  c.lineTo(x - hw, y);
  c.closePath();
};

/** The raid's empty plots, glowing green as the game marks a placement; the next one brightest. */
export const drawPlots = (c: CanvasRenderingContext2D, s: Village) => {
  if (!plotsOpen(s)) return;
  const next = nextPlot(s);
  const appear = easeOutBack(clamp01((s.time - (s.raidAt ?? s.time)) / 0.4));
  for (let i = 0; i < RAID_TOWERS; i++) {
    if (towerOn(s, i)) continue;
    const slot = TOWER_SLOTS[i];
    const pulse = 0.5 + 0.5 * Math.sin(s.time * 6 + i);
    const strong = i === next ? 1 : 0.65;
    c.save();
    diamond(c, slot.x, slot.y, 2.4 * appear);
    c.fillStyle = `rgba(120, 255, 90, ${(0.18 + 0.14 * pulse) * strong})`;
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = `rgba(210, 255, 180, ${(0.6 + 0.4 * pulse) * strong})`;
    c.stroke();
    c.restore();
  }
};

/** How strongly the forest is lit while the first frame asks for it, pulsing. */
const forestHighlight = (s: Village) => (s.scene === 'hook' ? 0.16 + 0.12 * (0.5 + 0.5 * Math.sin(s.time * 5)) : 0);

/** The game's god rays fanning out behind the Town Center as a new age dawns. */
export const drawAgeRays = (c: CanvasRenderingContext2D, s: Village, sheet: HTMLImageElement | undefined) => {
  if (!sheet || s.ageAt === null) return;
  const t = s.time - s.ageAt;
  if (t < 0 || t > AGE_GLOW) return;
  const strength = clamp01(t / 0.25) * (1 - clamp01((t - AGE_GLOW + 0.8) / 0.8));
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const [turn, size, alpha] of [[0.25, 900, 0.9], [-0.18, 700, 0.7]] as const) {
    c.save();
    c.globalAlpha = alpha * strength;
    c.translate(0, -50);
    c.rotate(s.time * turn);
    flat(c, sheet, 'godray', 0, 0, size);
    c.restore();
  }
  c.restore();
};

export const drawGraves = (c: CanvasRenderingContext2D, s: Village, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  for (const g of s.graves) {
    const rise = clamp01((s.time - g.at) / 0.25) * (1 - goneShare(s, g));
    if (rise <= 0) continue;
    c.globalAlpha = rise;
    sprite(c, sheet, GRAVE, g.x, g.y + (1 - rise) * 4, GRAVE_SCALE * (0.8 + 0.2 * rise));
  }
  c.globalAlpha = 1;
};

const frameOf = (clip: Clip, seconds: number, loop = true) => {
  const i = Math.floor(Math.max(0, seconds) * clip.fps);
  return clip.frames[loop ? i % clip.frames.length : Math.min(clip.frames.length - 1, i)];
};

const shadow = (c: CanvasRenderingContext2D, x: number, y: number, rx: number) => {
  c.fillStyle = 'rgba(20, 30, 8, 0.35)';
  c.beginPath();
  c.ellipse(x, y, rx, rx * 0.4, 0, 0, Math.PI * 2);
  c.fill();
};

const drawPeon = (c: CanvasRenderingContext2D, s: Village, p: Peon, sheet: HTMLImageElement) => {
  const fade = (p.goneAt === null ? 1 : 1 - clamp01((s.time - p.goneAt) / 0.5)) * clamp01((s.time - p.bornAt) / 0.3);
  if (fade <= 0) return;
  const clips = CLIPS[p.kind === 'female' ? 'peonFemale' : 'peonMale'];
  const since = s.time - p.since;
  const moving = p.action === 'walk' || p.action === 'run';
  const clip =
    moving ? (clips[`${p.action}_${p.heading}`] ?? clips[`walk_${p.heading}`] ?? clips.walk_e) :
    p.action === 'chop' ? (clips.chop_ne ?? clips.chop_e) :
    p.action === 'celebrate' ? clips.celebrate :
    p.action === 'talk' ? (clips[`talk_${p.heading}`] ?? clips.talk_e ?? clips.idle_se) :
    (clips[`idle_${p.heading}`] ?? clips.idle_se);
  c.globalAlpha = fade;
  shadow(c, p.x, p.y, 10);
  sprite(c, sheet, frameOf(clip, since * (p.action === 'chop' ? PEON.chopRate : 1)), p.x, p.y, PEON.scale, p.facing < 0);
  c.globalAlpha = 1;
};

const easeIn = (t: number) => t * t;

/**
 * A tree shudders at each blow, round its foot. Felled, a tree topples away from the woodcutter and
 * fades as it lands; a thicket sinks into its dust.
 */
const drawTree = (c: CanvasRenderingContext2D, s: Village, t: Tree, sheet: HTMLImageElement, lit: number) => {
  let angle = 0;
  let squash = 1;
  let alpha = 1;
  if (t.hitAt !== null) {
    const age = s.time - t.hitAt;
    const shake = Math.sin(age * 42) * Math.exp(-age * 7);
    angle += shake * (t.thicket ? 0.025 : 0.07) * t.fall;
    squash -= Math.max(0, shake) * 0.03;
  }
  if (t.fellAt !== null) {
    const age = s.time - t.fellAt;
    if (t.thicket) {
      const sink = clamp01(age / 0.35);
      squash *= 1 - 0.5 * sink;
      alpha = 1 - sink;
    } else {
      angle += t.fall * (Math.PI / 2.15) * easeIn(clamp01(age / FELLING.fall));
      alpha = 1 - clamp01((age - FELLING.fall) / 0.18);
    }
  }
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha;
  c.translate(t.x, t.y);
  c.rotate(angle);
  c.scale(1, squash);
  sprite(c, sheet, t.sprite, 0, 0, 1, t.flip);
  // The viewer's own blow flashes the tree white for a moment.
  const struck = t.struckAt === null ? 0 : 1 - clamp01((s.time - t.struckAt) / 0.18);
  const glow = Math.max(lit * 0.7, struck * 0.85);
  if (glow > 0) {
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = glow * alpha;
    sprite(c, sheet, t.sprite, 0, 0, 1, t.flip);
  }
  c.restore();
};

/** A world-sized frame of the effects in the atlas, centred on (x, y). */
const flat = (c: CanvasRenderingContext2D, sheet: HTMLImageElement, name: string, x: number, y: number, size: number, angle = 0, squeeze = 1) => {
  const frame = FRAMES[name];
  if (!frame) return;
  const [fx, fy, fw, fh] = frame;
  const k = size / Math.max(fw, fh);
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(squeeze, 1);
  c.drawImage(sheet, fx, fy, fw, fh, (-fw * k) / 2, (-fh * k) / 2, fw * k, fh * k);
  c.restore();
};

/** Wood chips tumbling off the trunk and leaves drifting down, with a small shadow under each. */
export const drawBits = (c: CanvasRenderingContext2D, s: Village, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  for (const b of s.bits) {
    const fade = clamp01((b.life - b.age) / 0.35);
    if (fade <= 0) continue;
    c.globalAlpha = fade * 0.25 * clamp01(1 - b.z / 80);
    c.fillStyle = '#1d2a08';
    c.beginPath();
    c.ellipse(b.x, b.y, 2.6, 1.1, 0, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = fade;
    if (b.kind === 'chip') {
      const frame = Math.floor(b.turn) % CHIP_FRAMES;
      flat(c, sheet, `chip${frame}`, b.x, b.y - b.z, 13);
    } else {
      flat(c, sheet, 'leaf', b.x, b.y - b.z, 8, b.resting ? b.turn : Math.sin(b.turn) * 0.9, b.resting ? 1 : 0.35 + 0.65 * Math.abs(Math.cos(b.turn * 0.7)));
    }
  }
  c.globalAlpha = 1;
};

const bar = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, share: number, fill: string) => {
  c.fillStyle = 'rgba(10, 6, 4, 0.85)';
  c.fillRect(x - 1, y - 1, w + 2, h + 2);
  c.fillStyle = fill;
  c.fillRect(x, y, w * clamp01(share), h);
  c.fillStyle = 'rgba(255, 255, 255, 0.35)';
  c.fillRect(x, y, w * clamp01(share), h * 0.4);
};

const raiderFrame = (s: Village, r: Raider) => {
  const clips = CLIPS.raider;
  const pick = (action: string) => clips[`${action}_${r.heading}`] ?? clips[`${action}_e`];
  if (r.diedAt !== null) return frameOf(pick('idle') ?? clips.idle_se, 0);
  if (r.moving) return frameOf(pick('walk') ?? clips.walk_e, s.time - r.bornAt + r.id * 0.37);
  const attack = pick('attack');
  if (attack && r.attackAt >= 0 && s.time - r.attackAt < attack.frames.length / attack.fps) return frameOf(attack, s.time - r.attackAt, false);
  return frameOf(clips.idle_se, s.time + r.id * 0.37);
};

const drawRaider = (c: CanvasRenderingContext2D, s: Village, r: Raider, sheet: HTMLImageElement) => {
  const pop = clamp01((s.time - r.bornAt) / 0.22);
  const dying = r.diedAt === null ? 0 : clamp01((s.time - r.diedAt) / CORPSE_SECONDS);
  const frame = raiderFrame(s, r);
  c.globalAlpha = (1 - dying * dying) * pop;
  shadow(c, r.x, r.y, 9);
  sprite(c, sheet, frame, r.x, r.y + dying * 4, RAIDER.scale, r.facing < 0);
  c.globalAlpha = 1;
  if (!dying && r.hp < r.maxHp) bar(c, r.x - 12, r.y - spriteTop(frame, RAIDER.scale) - 6, 24, 4, r.hp / r.maxHp, '#e0322b');
};

/** The archer tower's crossbowman watches the meadow, then turns and looses at whoever the tower shot at. */
const drawGuard = (c: CanvasRenderingContext2D, s: Village, t: Built, sheet: HTMLImageElement) => {
  const at = towerDeck(t);
  const since = s.time - t.shotAt;
  const dx = t.aim ? t.aim.x - at.x : 1;
  const dy = t.aim ? t.aim.y - at.y : 1;
  const slope = Math.atan2(dy, Math.abs(dx));
  const heading = slope < -0.3 ? 'ne' : slope > 0.3 ? 'se' : 'e';
  const attack = CLIPS.guard[`attack_${heading}`];
  const shooting = t.shotAt >= 0 && attack && since < attack.frames.length / attack.fps;
  const clip = shooting ? attack : (CLIPS.guard[`idle_${heading}`] ?? CLIPS.guard.idle_se);
  sprite(c, sheet, frameOf(clip, shooting ? since : s.time), at.x, at.y, GUARD_SCALE, dx < 0);
};

/**
 * New buildings drop in and bounce, as the game's construction pops; they fade in over the first
 * moment. The age before's shrink into their dust as the new age replaces them.
 */
const drawBuilt = (c: CanvasRenderingContext2D, s: Village, b: Built, sheet: HTMLImageElement) => {
  const age = s.time - b.at;
  const t = clamp01(age / POP);
  const gone = goneShare(s, b);
  if (gone >= 1) return;
  const grow = (0.55 + 0.45 * easeOutBack(t)) * (1 - 0.35 * gone);
  c.save();
  c.globalAlpha = clamp01(age / 0.12) * (1 - gone);
  c.translate(b.x, b.y);
  c.scale(grow, grow);
  sprite(c, sheet, b.sprite, 0, -(1 - t) * 14, b.kind === 'tower' ? TOWER_SCALE : 1, b.flip);
  c.restore();
  if (b.tower === 'archer' && t >= 1 && !gone) drawGuard(c, s, b, sheet);
};

/** Trees, rocks and loot shrink into their puff of dust when they go. */
const drawProp = (c: CanvasRenderingContext2D, s: Village, p: Prop, sheet: HTMLImageElement, appearAt: number | null = null) => {
  const gone = p.goneAt === null ? 0 : clamp01((s.time - p.goneAt) / 0.22);
  if (gone >= 1) return;
  const appear = appearAt === null ? 1 : easeOutBack(clamp01((s.time - appearAt) / 0.3));
  if (appear <= 0) return;
  const scale = appear * (1 - gone * 0.5);
  c.save();
  c.globalAlpha = 1 - gone;
  c.translate(p.x, p.y);
  c.scale(scale, scale);
  sprite(c, sheet, p.sprite, 0, 0, 1, p.flip);
  c.restore();
};

type SceneItem = { depth: number; draw: () => void };

/** Everything standing on the ground in one pass, farthest first, so each stands in front of what is behind it. */
export const drawScene = (c: CanvasRenderingContext2D, s: Village, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  const items: SceneItem[] = [];
  const lit = forestHighlight(s);
  for (const t of s.trees) {
    if (t.goneAt !== null && s.time - t.goneAt > 0.3) continue;
    items.push({ depth: t.y, draw: () => drawTree(c, s, t, sheet, lit) });
  }
  for (const d of s.decor) items.push({ depth: d.y, draw: () => drawProp(c, s, d, sheet) });
  for (const b of s.buildings) {
    if (!isUp(s, b) || goneShare(s, b) >= 1) continue;
    items.push({ depth: b.flat ? -1e6 : b.y, draw: () => drawBuilt(c, s, b, sheet) });
  }
  for (const w of s.walls) {
    if (w.at > s.time || goneShare(s, w, 0.2) >= 1) continue;
    items.push({
      depth: w.y,
      draw: () => {
        const t = clamp01((s.time - w.at) / 0.15);
        const gone = goneShare(s, w, 0.2);
        c.globalAlpha = t * (1 - gone);
        sprite(c, sheet, w.sprite, w.x, w.y - (1 - t) * 10 + gone * 8);
        c.globalAlpha = 1;
      },
    });
  }
  for (const r of s.raiders) items.push({ depth: r.y, draw: () => drawRaider(c, s, r, sheet) });
  for (const p of s.peons) items.push({ depth: p.y + 0.5, draw: () => drawPeon(c, s, p, sheet) });
  items.sort((a, b) => a.depth - b.depth).forEach((item) => item.draw());
};

const shotPosition = (shot: Shot, t: number) => ({
  x: shot.x0 + (shot.x1 - shot.x0) * t,
  y: shot.y0 + (shot.y1 - shot.y0) * t - shot.arc * Math.sin(Math.PI * t),
});

const drawShot = (c: CanvasRenderingContext2D, shot: Shot) => {
  const t = Math.min(1, shot.age / shot.duration);
  const head = shotPosition(shot, t);
  const tail = shotPosition(shot, Math.max(0, t - 0.06));
  const angle = Math.atan2(head.y - tail.y, head.x - tail.x);
  const length = 11;
  c.save();
  c.translate(head.x, head.y);
  c.rotate(angle);
  if (shot.fire) {
    const flame = c.createLinearGradient(-length * 3, 0, 4, 0);
    flame.addColorStop(0, 'rgba(255, 120, 20, 0)');
    flame.addColorStop(0.7, 'rgba(255, 150, 40, 0.55)');
    flame.addColorStop(1, 'rgba(255, 236, 150, 0.95)');
    c.fillStyle = flame;
    c.beginPath();
    c.ellipse(-length, 0, length * 2, 3.4, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = 'rgba(255, 244, 214, 0.35)';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-length * 2.2, 0);
  c.lineTo(-length, 0);
  c.stroke();
  c.strokeStyle = '#3b2412';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(-length, 0);
  c.lineTo(0, 0);
  c.stroke();
  c.fillStyle = '#f4f1e8';
  c.beginPath();
  c.moveTo(-length, 0);
  c.lineTo(-length - 3, -2.2);
  c.lineTo(-length - 1.5, 0);
  c.lineTo(-length - 3, 2.2);
  c.closePath();
  c.fill();
  c.fillStyle = '#d9d4c7';
  const tip = 2.5;
  c.beginPath();
  c.moveTo(tip, 0);
  c.lineTo(-1, -tip * 0.75);
  c.lineTo(-1, tip * 0.75);
  c.closePath();
  c.fill();
  c.restore();
};

export const drawShots = (c: CanvasRenderingContext2D, s: Village) => s.shots.forEach((shot) => drawShot(c, shot));

/** A flash at the tower's top as it looses. */
export const drawMuzzles = (c: CanvasRenderingContext2D, s: Village) => {
  for (const t of s.buildings) {
    if (t.kind !== 'tower' || t.shotAt < 0) continue;
    const age = s.time - t.shotAt;
    if (age > 0.15) continue;
    const at = towerMuzzle(t);
    const glow = c.createRadialGradient(at.x, at.y, 0, at.x, at.y, 14);
    glow.addColorStop(0, `rgba(255, 246, 200, ${0.8 * (1 - age / 0.15)})`);
    glow.addColorStop(1, 'rgba(255, 220, 140, 0)');
    c.fillStyle = glow;
    c.fillRect(at.x - 14, at.y - 14, 28, 28);
  }
};

/** Sparkles flaring where a new age's buildings land. */
export const drawGlints = (c: CanvasRenderingContext2D, s: Village, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const g of s.glints) {
    const t = (s.time - g.at) / GLINT_SECONDS;
    if (t < 0 || t >= 1) continue;
    c.globalAlpha = Math.sin(Math.PI * t);
    flat(c, sheet, 'sparkle', g.x, g.y - t * 10, g.size * (0.6 + 0.6 * Math.sin(Math.PI * t)), t * 1.5);
  }
  c.restore();
};

/** The game's own smoke puff, swelling and fading as the dust of building or felling settles. */
export const drawPuffs = (c: CanvasRenderingContext2D, s: Village, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  for (const p of s.puffs) {
    if (p.age < 0) continue;
    const life = p.age / p.life;
    c.globalAlpha = p.alpha * (1 - life * life) * clamp01(p.age * 10);
    sprite(c, sheet, 'puff', p.x, p.y, (p.size * 2) / (96 * WORLD_PER_HD));
  }
  c.globalAlpha = 1;
};
