import { RAIDER, TOWER } from '../config';
import {
  CORPSE_SECONDS,
  GLINT_SECONDS,
  IDEAL,
  IMPACT_SECONDS,
  heightOf,
  isRisen,
  standing,
  towerDeck,
  type Battle,
  type Cell,
  type Home,
  type Raider,
  type Shot,
  type Tower,
} from '../session';
import { CHIP_FRAMES, CLIPS, FRAMES, GRAVE, GROUND, PADS, TILE, TOWER_SPRITE, WALL_SPRITES, WORLD_PER_HD, type Clip } from '../wall-art';

import { clamp01, easeOutBack, sprite, spriteTop, type WallArt } from './art';

/** Past the baked valley the screen is filled with the woods' own deep green. */
const GROUND_FILL = '#3f6a1e';
const GUARD_SCALE = 1.45;
const GRAVE_SCALE = 0.7;

/** Image px of the baked ground's woods corner the endless woods are made from: as large as stays clear of the meadow. */
const WOODS_TILE = 300;
const woodsTiles = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
/** Endless woods past the baked ground: a corner of the ground's own woods, mirrored into a 2 x 2 tile. */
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
  const k = 1 / GROUND.res;
  pattern?.setTransform(new DOMMatrix([k, 0, 0, k, GROUND.x, GROUND.y]));
  return pattern;
};

export const drawGround = (c: CanvasRenderingContext2D, art: WallArt) => {
  c.fillStyle = (art.ground && woodsPattern(c, art.ground)) || GROUND_FILL;
  c.fillRect(GROUND.x - 3000, GROUND.y - 3000, GROUND.width + 6000, GROUND.height + 6000);
  if (art.ground) c.drawImage(art.ground, GROUND.x, GROUND.y, GROUND.width, GROUND.height);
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

/** The game's packed-earth splat under the town's buildings and the towers. */
export const drawPads = (c: CanvasRenderingContext2D, s: Battle, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  const pad = (x: number, y: number, tiles: number) => {
    const name = tiles >= 5 ? PADS[2] : tiles >= 3 ? PADS[1] : PADS[0];
    const size = tiles >= 5 ? 6 : tiles >= 3 ? 3 : 2;
    sprite(c, sheet, name, x, y, tiles / size);
  };
  for (const h of s.homes) pad(h.x, h.y, h.footprint + 0.6);
  for (const t of s.towers) pad(t.x, t.y, 2 * TOWER.scale + 0.6);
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

/** Before the first stroke: a glowing dashed line across the pass, where the wall should go. */
export const drawGuide = (c: CanvasRenderingContext2D, s: Battle) => {
  if (s.scene !== 'hook' || s.strokes || s.ghosts.length || s.time < 0.6) return;
  const appear = clamp01((s.time - 0.6) / 0.4);
  const pulse = 0.55 + 0.45 * Math.sin(s.time * 5);
  c.save();
  c.globalAlpha = appear;
  c.lineCap = 'round';
  c.setLineDash([16, 14]);
  c.lineDashOffset = -s.time * 40;
  c.shadowColor = 'rgba(255, 230, 120, 0.9)';
  c.shadowBlur = 14;
  c.strokeStyle = `rgba(255, 238, 150, ${0.55 + 0.4 * pulse})`;
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(IDEAL.from.x, IDEAL.from.y);
  c.lineTo(IDEAL.to.x, IDEAL.to.y);
  c.stroke();
  c.restore();
};

/** The stroke under the finger: each claimed tile glows on the grass, the newest brightest. */
export const drawGhosts = (c: CanvasRenderingContext2D, s: Battle) => {
  if (!s.ghosts.length) return;
  c.save();
  s.ghosts.forEach((g) => {
    const pop = easeOutBack(clamp01((s.time - g.at) / 0.18));
    diamond(c, g.x, g.y, 0.95 * pop);
    c.fillStyle = 'rgba(150, 255, 110, 0.38)';
    c.fill();
    c.lineWidth = 2.5;
    c.strokeStyle = 'rgba(225, 255, 200, 0.95)';
    c.stroke();
  });
  // The line the finger has drawn, joining the tiles.
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = 'rgba(255, 246, 190, 0.85)';
  c.lineWidth = 4;
  c.beginPath();
  s.ghosts.forEach((g, i) => (i ? c.lineTo(g.x, g.y) : c.moveTo(g.x, g.y)));
  c.stroke();
  c.restore();
};

export const drawGraves = (c: CanvasRenderingContext2D, s: Battle, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  for (const g of s.graves) {
    const rise = clamp01((s.time - g.at) / 0.25);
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

const bar = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, share: number, fill: string) => {
  c.fillStyle = 'rgba(10, 6, 4, 0.85)';
  c.fillRect(x - 1, y - 1, w + 2, h + 2);
  c.fillStyle = fill;
  c.fillRect(x, y, w * clamp01(share), h);
  c.fillStyle = 'rgba(255, 255, 255, 0.35)';
  c.fillRect(x, y, w * clamp01(share), h * 0.4);
};

const raiderFrame = (s: Battle, r: Raider) => {
  const clips = CLIPS[r.kind];
  const pick = (action: string) => clips[`${action}_${r.heading}`] ?? clips[`${action}_se`] ?? clips[`${action}_e`];
  const idle = clips.idle_se ?? clips.idle_e;
  if (r.diedAt !== null) return frameOf(idle, 0);
  const attack = pick('attack');
  const swinging = attack && r.attackAt >= 0 && s.time - r.attackAt < attack.frames.length / attack.fps;
  if (swinging) return frameOf(attack, s.time - r.attackAt, false);
  if (r.state === 'march' || (r.state === 'town' && r.attackAt < 0)) return frameOf(pick('walk'), s.time + r.id * 0.37);
  return frameOf(idle, s.time + r.id * 0.37);
};

const drawRaider = (c: CanvasRenderingContext2D, s: Battle, r: Raider, sheet: HTMLImageElement) => {
  const dying = r.diedAt === null ? 0 : clamp01((s.time - r.diedAt) / CORPSE_SECONDS);
  const frame = raiderFrame(s, r);
  const scale = RAIDER[r.kind].scale;
  c.globalAlpha = 1 - dying * dying;
  shadow(c, r.x, r.y, r.kind === 'cavalry' ? 14 : 9);
  sprite(c, sheet, frame, r.x, r.y + dying * 4, scale, r.facing < 0);
  c.globalAlpha = 1;
  if (!dying && r.hp < r.maxHp) bar(c, r.x - 12, r.y - spriteTop(frame, scale) - 6, 24, 4, r.hp / r.maxHp, '#e0322b');
};

/** The tower's crossbowman watches the pass, then turns and looses at whatever the tower shot at. */
const drawGuard = (c: CanvasRenderingContext2D, s: Battle, t: Tower, sheet: HTMLImageElement) => {
  const at = towerDeck(t);
  const since = s.time - t.shotAt;
  const dx = t.aim ? t.aim.x - at.x : 0.3;
  const dy = t.aim ? t.aim.y - at.y : -1;
  const slope = Math.atan2(dy, Math.abs(dx));
  const heading = slope < -0.3 ? 'ne' : slope > 0.3 ? 'se' : 'e';
  const attack = CLIPS.guard[`attack_${heading}`];
  const shooting = t.shotAt >= 0 && attack && since < attack.frames.length / attack.fps;
  const clip = shooting ? attack : (CLIPS.guard[`idle_${heading}`] ?? CLIPS.guard.idle_se);
  sprite(c, sheet, frameOf(clip, shooting ? since : s.time), at.x, at.y, GUARD_SCALE, dx < 0);
};

/** Flames licking up a burning building, over its roof. */
const drawFire = (c: CanvasRenderingContext2D, s: Battle, h: Home, sheet: HTMLImageElement) => {
  if (h.burningAt === null) return;
  const grow = clamp01((s.time - h.burningAt) / 0.6);
  const top = heightOf(h.sprite) * 0.62;
  const spread = h.footprint * 7;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    const phase = (s.time * 1.6 + i * 0.27) % 1;
    const x = h.x + (i - 1.5) * spread * 0.6 + Math.sin(s.time * 3 + i) * 3;
    const y = h.y - top - phase * 26;
    c.globalAlpha = grow * Math.sin(Math.PI * phase) * 0.95;
    flat(c, sheet, 'flame', x, y, (26 + h.footprint * 5) * (1 - phase * 0.4), Math.sin(s.time * 5 + i) * 0.2, 0.75);
  }
  c.restore();
};

/** A building trembles as it is struck and darkens as it burns. */
const drawHome = (c: CanvasRenderingContext2D, s: Battle, h: Home, sheet: HTMLImageElement) => {
  const shake = h.hitAt === null ? 0 : Math.sin((s.time - h.hitAt) * 50) * Math.exp(-(s.time - h.hitAt) * 9) * 2;
  sprite(c, sheet, h.sprite, h.x + shake, h.y, 1, h.flip);
  if (h.burningAt !== null) {
    c.save();
    c.globalAlpha = 0.35 * clamp01((s.time - h.burningAt) / 1.5);
    c.globalCompositeOperation = 'multiply';
    sprite(c, sheet, h.sprite, h.x + shake, h.y, 1, h.flip);
    c.restore();
    drawFire(c, s, h, sheet);
  }
};

const drawTower = (c: CanvasRenderingContext2D, s: Battle, t: Tower, sheet: HTMLImageElement) => {
  sprite(c, sheet, TOWER_SPRITE, t.x, t.y, TOWER.scale);
  drawGuard(c, s, t, sheet);
};

/**
 * One tile of the wall, as the game draws its walls: the run back to its neighbour at c-1 or r-1 when
 * that one stands, else its post. It rises out of the ground, shudders at each blow, and once broken
 * lies in a heap of stones.
 */
const drawCell = (c: CanvasRenderingContext2D, s: Battle, cell: Cell, sheet: HTMLImageElement, joined: (dc: number, dr: number) => boolean) => {
  if (cell.brokenAt !== null) {
    const t = clamp01((s.time - cell.brokenAt) / 0.3);
    c.globalAlpha = t;
    for (const [dx, dy, size, angle] of [[-9, 2, 26, 0.3], [8, 4, 22, -0.5], [0, -3, 18, 1.1]] as const) flat(c, sheet, 'rubble', cell.x + dx, cell.y + dy, size, angle);
    c.globalAlpha = 1;
    return;
  }
  const rise = easeOutBack(clamp01((s.time - cell.at) / 0.22));
  const hit = cell.hitAt === null ? 0 : Math.exp(-(s.time - cell.hitAt) * 10);
  const shake = Math.sin(s.time * 70) * 1.6 * hit;
  const pieces: string[] = [];
  if (joined(-1, 0)) pieces.push(WALL_SPRITES.c);
  if (joined(0, -1)) pieces.push(WALL_SPRITES.r);
  if (!pieces.length) pieces.push(WALL_SPRITES.post);
  c.save();
  c.globalAlpha = clamp01((s.time - cell.at) / 0.08);
  c.translate(cell.x + shake, cell.y + (1 - rise) * 14);
  c.scale(1, 0.4 + 0.6 * rise);
  for (const p of pieces) sprite(c, sheet, p, 0, 0);
  // Cracks show as the tile weakens: it darkens towards red.
  const worn = 1 - cell.hp / 260;
  if (worn > 0.3 || hit > 0.2) {
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = hit * 0.35;
    for (const p of pieces) sprite(c, sheet, p, 0, 0);
  }
  c.restore();
};

type SceneItem = { depth: number; draw: () => void };

/** Everything standing on the ground in one pass, farthest first, so each stands in front of what is behind it. */
export const drawScene = (c: CanvasRenderingContext2D, s: Battle, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  const items: SceneItem[] = [];
  for (const h of s.homes) items.push({ depth: h.y, draw: () => drawHome(c, s, h, sheet) });
  for (const t of s.towers) items.push({ depth: t.y, draw: () => drawTower(c, s, t, sheet) });
  const up = new Map(s.walls.filter((w) => standing(s, w)).map((w) => [`${w.c},${w.r}`, w]));
  for (const w of s.walls) {
    if (!isRisen(s, w)) continue;
    const joined = (dc: number, dr: number) => up.has(`${w.c + dc},${w.r + dr}`);
    items.push({ depth: w.y - 1, draw: () => drawCell(c, s, w, sheet, joined) });
  }
  for (const r of s.raiders) items.push({ depth: r.y, draw: () => drawRaider(c, s, r, sheet) });
  items.sort((a, b) => a.depth - b.depth).forEach((item) => item.draw());
};

/** Stone chips tumbling off the wall, with a small shadow under each. */
export const drawChips = (c: CanvasRenderingContext2D, s: Battle, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  for (const b of s.chips) {
    const fade = clamp01((b.life - b.age) / 0.35);
    if (fade <= 0) continue;
    c.globalAlpha = fade * 0.25 * clamp01(1 - b.z / 80);
    c.fillStyle = '#1d2a08';
    c.beginPath();
    c.ellipse(b.x, b.y, 2.6, 1.1, 0, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = fade;
    flat(c, sheet, `chip${Math.floor(Math.abs(b.turn)) % CHIP_FRAMES}`, b.x, b.y - b.z, 10);
  }
  c.globalAlpha = 1;
};

const shotPosition = (shot: Shot, t: number) => ({
  x: shot.x0 + (shot.x1 - shot.x0) * t,
  y: shot.y0 + (shot.y1 - shot.y0) * t - shot.arc * Math.sin(Math.PI * t),
});

const drawShot = (c: CanvasRenderingContext2D, shot: Shot) => {
  if (shot.age < 0) return;
  const t = Math.min(1, shot.age / shot.duration);
  const head = shotPosition(shot, t);
  const tail = shotPosition(shot, Math.max(0, t - 0.06));
  const angle = Math.atan2(head.y - tail.y, head.x - tail.x);
  const length = 11;
  c.save();
  c.translate(head.x, head.y);
  c.rotate(angle);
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
  c.beginPath();
  c.moveTo(2.5, 0);
  c.lineTo(-1, -1.9);
  c.lineTo(-1, 1.9);
  c.closePath();
  c.fill();
  c.restore();
};

export const drawShots = (c: CanvasRenderingContext2D, s: Battle) => s.shots.forEach((shot) => drawShot(c, shot));

/** Where a volley arrow struck: a quick flash and a ring in the dust. */
export const drawImpacts = (c: CanvasRenderingContext2D, s: Battle) => {
  for (const i of s.impacts) {
    const t = (s.time - i.at) / IMPACT_SECONDS;
    c.save();
    c.globalAlpha = (1 - t) * 0.8;
    c.strokeStyle = '#fff1c4';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(i.x, i.y, 4 + t * 14, (4 + t * 14) * 0.45, 0, 0, Math.PI * 2);
    c.stroke();
    // The arrow stands in the ground where it landed.
    c.globalAlpha = 1 - t * t;
    c.strokeStyle = '#3b2412';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(i.x, i.y);
    c.lineTo(i.x - 3, i.y - 9);
    c.stroke();
    c.restore();
  }
};

/** The game's own smoke puff, swelling and fading; burning buildings' smoke is dark. */
export const drawPuffs = (c: CanvasRenderingContext2D, s: Battle, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  for (const p of s.puffs) {
    if (p.age < 0) continue;
    const life = p.age / p.life;
    c.globalAlpha = p.alpha * (1 - life * life) * clamp01(p.age * 10);
    flat(c, sheet, p.dark ? 'fireSmoke' : 'puff', p.x, p.y, p.size * 2);
  }
  c.globalAlpha = 1;
};

/** Sparkles flaring where the wall goes up and over the saved town. */
export const drawGlints = (c: CanvasRenderingContext2D, s: Battle, sheet: HTMLImageElement | undefined) => {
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

/** A flash at the crossbowman's bow as the tower looses. */
export const drawMuzzles = (c: CanvasRenderingContext2D, s: Battle) => {
  for (const t of s.towers) {
    if (t.shotAt < 0) continue;
    const age = s.time - t.shotAt;
    if (age > 0.15) continue;
    const at = towerDeck(t);
    const glow = c.createRadialGradient(at.x, at.y - 10, 0, at.x, at.y - 10, 14);
    glow.addColorStop(0, `rgba(255, 246, 200, ${0.8 * (1 - age / 0.15)})`);
    glow.addColorStop(1, 'rgba(255, 220, 140, 0)');
    c.fillStyle = glow;
    c.fillRect(at.x - 14, at.y - 24, 28, 28);
  }
};

export { WORLD_PER_HD };
