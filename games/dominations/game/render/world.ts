import { PLATE_SCALE, STAGE, TARGET_SPECS } from '../config';
import {
  BLAST_SECONDS,
  burn,
  DEBRIS_SECONDS,
  firePoints,
  LOOT_FLIGHT,
  lootIcon,
  type Battle,
  type Blast,
  type Shot,
  type Target,
  type Unit,
  type View,
} from '../session';

import type { BattleArt } from './art';

const SPRITE_SCALE = 0.5;
const RUIN_FADE = 0.3;

/** Below the wall's shadow the painting's bottom band is only meadow and woods. */
const BOTTOM_STRIP = 70;

/**
 * The painting fills the stage. Mirrored copies cover the screen past its sides and top; below,
 * its bottom band repeats back and forth so the base is never reflected under the meadow.
 */
export const drawBattlefield = (c: CanvasRenderingContext2D, image: HTMLImageElement | undefined, v: View) => {
  const { width: w, height: h } = STAGE;
  if (!image) {
    c.fillStyle = '#5d7a2f';
    c.fillRect(v.left, v.top, v.right - v.left, v.bottom - v.top);
    return;
  }
  const pad = 16;
  const strip = BOTTOM_STRIP;
  const stripSource = (strip / h) * image.height;
  for (let tx = Math.floor((v.left - pad) / w); tx <= Math.floor((v.right + pad) / w); tx++) {
    const flipX = Math.abs(tx) % 2 === 1;
    c.save();
    c.translate(tx * w + (flipX ? w : 0), 0);
    c.scale(flipX ? -1 : 1, 1);
    for (let ty = Math.floor((v.top - pad) / h); ty < 0; ty++) {
      const flipY = Math.abs(ty) % 2 === 1;
      c.save();
      c.translate(0, ty * h + (flipY ? h : 0));
      c.scale(1, flipY ? -1 : 1);
      c.drawImage(image, 0, 0, w, h);
      c.restore();
    }
    c.drawImage(image, 0, 0, w, h);
    for (let k = 0; h + k * strip < v.bottom + pad; k++) {
      const flipY = k % 2 === 0;
      c.save();
      c.translate(0, h + k * strip + (flipY ? strip : 0));
      c.scale(1, flipY ? -1 : 1);
      c.drawImage(image, 0, image.height - stripSource, image.width, stripSource, 0, 0, w, strip);
      c.restore();
    }
    c.restore();
  }
};

export const drawRuins = (c: CanvasRenderingContext2D, s: Battle, image: HTMLImageElement | undefined) => {
  if (!image) return;
  for (const t of s.targets) {
    if (t.destroyedAt === null) continue;
    const spec = TARGET_SPECS.find((entry) => entry.key === t.key);
    if (!spec) continue;
    const [x0, y0, x1, y1] = spec.plate;
    const pad = 10;
    const sx = Math.max(0, x0 - pad);
    const sy = Math.max(0, y0 - pad);
    const sw = Math.min(image.width, x1 + pad) - sx;
    const sh = Math.min(image.height, y1 + pad) - sy;
    if (sw <= 0 || sh <= 0) continue;
    c.save();
    c.globalAlpha = Math.min(1, (s.time - t.destroyedAt) / RUIN_FADE);
    c.drawImage(image, sx, sy, sw, sh, sx * PLATE_SCALE, sy * PLATE_SCALE, sw * PLATE_SCALE, sh * PLATE_SCALE);
    c.restore();
  }
};

const bar = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, share: number, fill: string) => {
  c.fillStyle = 'rgba(10, 6, 4, 0.85)';
  c.fillRect(x - 1, y - 1, w + 2, h + 2);
  c.fillStyle = fill;
  c.fillRect(x, y, w * Math.max(0, Math.min(1, share)), h);
  c.fillStyle = 'rgba(255, 255, 255, 0.35)';
  c.fillRect(x, y, w * Math.max(0, Math.min(1, share)), h * 0.4);
};

export const drawBuildingBars = (c: CanvasRenderingContext2D, s: Battle) => {
  for (const t of s.targets) {
    if (t.destroyedAt !== null || t.hp >= t.maxHp || s.time - t.hitAt > 3) continue;
    const w = t.kind === 'center' ? 64 : 42;
    bar(c, t.anchor.x - w / 2, t.rect.y + t.rect.h * 0.12, w, 6, t.hp / t.maxHp, '#e0322b');
  }
};

/** A bobbing red marker over the Town Center until the raid is well under way. */
export const drawGoalMarker = (c: CanvasRenderingContext2D, s: Battle) => {
  const center = s.targets.find((t) => t.kind === 'center');
  if (!center || center.destroyedAt !== null || s.elapsed > 7) return;
  const x = center.anchor.x;
  const y = center.rect.y + center.rect.h * 0.18 + Math.sin(s.time * 5) * 5;
  c.save();
  c.globalAlpha = Math.min(1, (7 - s.elapsed) * 1.5);
  c.beginPath();
  c.moveTo(x, y + 16);
  c.lineTo(x - 14, y - 4);
  c.lineTo(x - 6, y - 4);
  c.lineTo(x - 6, y - 18);
  c.lineTo(x + 6, y - 18);
  c.lineTo(x + 6, y - 4);
  c.lineTo(x + 14, y - 4);
  c.closePath();
  c.fillStyle = '#e8342a';
  c.strokeStyle = '#2a0c06';
  c.lineWidth = 3;
  c.lineJoin = 'round';
  c.stroke();
  c.fill();
  c.restore();
};

const drawUnit = (c: CanvasRenderingContext2D, s: Battle, u: Unit, art: BattleArt) => {
  const sprites = art.troops[u.kind];
  const sprite = sprites[u.variant % sprites.length];
  const image = sprite?.image;
  const age = s.time - u.bornAt;
  const pop = Math.min(1, age / 0.22);
  const scale = SPRITE_SCALE * (0.55 + 0.45 * pop + 0.12 * Math.sin(Math.min(1, age / 0.3) * Math.PI));
  const dying = u.diedAt === null ? 0 : Math.min(1, (s.time - u.diedAt) / 1.3);
  const phase = s.time * 11 + u.id * 1.7;
  const bob = u.moving && !dying ? -Math.abs(Math.sin(phase)) * 2.4 : 0;
  const strike = s.time - u.attackAt < 0.16 ? (u.kind === 'infantry' ? 3 : -1.5) * u.facing : 0;

  c.save();
  c.globalAlpha = 1 - dying * dying;
  c.fillStyle = 'rgba(20, 30, 8, 0.35)';
  c.beginPath();
  c.ellipse(u.x, u.y, u.kind === 'rider' ? 13 : 8, u.kind === 'rider' ? 4.5 : 3.2, 0, 0, Math.PI * 2);
  c.fill();
  c.translate(u.x + strike, u.y + bob + dying * 4);
  if (dying) c.rotate(u.facing * dying * 1.25);
  else if (u.moving) c.rotate(Math.sin(phase) * 0.05);
  if (image) {
    const flip = sprite.facesRight ? u.facing < 0 : u.facing > 0;
    c.scale(flip ? -scale : scale, scale);
    c.drawImage(image, -image.width / 2, -image.height + 2);
  } else {
    c.fillStyle = '#2f6fd6';
    c.fillRect(-5, -18, 10, 18);
  }
  c.restore();

  if (!dying && u.hp < u.maxHp) {
    const h = image ? image.height * SPRITE_SCALE : 20;
    bar(c, u.x - 10, u.y - h - 6, 20, 3.5, u.hp / u.maxHp, '#3c9cff');
  }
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
  const length = shot.arc < 8 ? 9 : 12;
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
  c.fillStyle = shot.hostile ? '#c9332a' : '#f4f1e8';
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
  c.lineTo(-1, -1.8);
  c.lineTo(-1, 1.8);
  c.closePath();
  c.fill();
  c.restore();
};

const tongue = (c: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, sway: number, color: string) => {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x - width, y);
  c.bezierCurveTo(x - width * 1.25, y - height * 0.35, x - width * 0.3 + sway * 0.4, y - height * 0.7, x + sway, y - height);
  c.bezierCurveTo(x + width * 0.3 + sway * 0.4, y - height * 0.7, x + width * 1.25, y - height * 0.35, x + width, y);
  c.quadraticCurveTo(x, y + width * 0.5, x - width, y);
  c.fill();
};

/** Licking flame tongues: a red outer layer, an orange body and a pale core, each flickering. */
const drawFlame = (c: CanvasRenderingContext2D, x: number, y: number, size: number, time: number, seed: number) => {
  c.save();
  c.globalCompositeOperation = 'lighter';
  puff(c, x, y - size * 0.5, size * 1.8, [
    [0, 'rgba(255, 150, 50, 0.32)'],
    [1, 'rgba(255, 90, 20, 0)'],
  ]);
  c.restore();
  for (let i = 0; i < 3; i++) {
    const side = i - 1;
    const phase = time * (9 + i * 2.3) + seed + i * 1.9;
    const height = size * (1.7 - Math.abs(side) * 0.5) * (1 + 0.16 * Math.sin(phase) + 0.08 * Math.sin(phase * 2.7));
    const width = size * (0.5 - Math.abs(side) * 0.1);
    const sway = Math.sin(time * 4.2 + seed + i) * size * 0.25;
    const base = x + side * size * 0.38;
    tongue(c, base, y, width, height, sway, 'rgba(206, 52, 20, 0.78)');
    tongue(c, base, y, width * 0.7, height * 0.74, sway * 0.8, 'rgba(255, 140, 34, 0.9)');
    tongue(c, base, y, width * 0.4, height * 0.45, sway * 0.6, 'rgba(255, 238, 168, 0.95)');
  }
};

export const drawFires = (c: CanvasRenderingContext2D, s: Battle) => {
  s.targets.forEach((t: Target, index) => {
    const heat = burn(s, t);
    if (heat <= 0) return;
    const scale = t.kind === 'center' ? 1.3 : t.kind === 'tower' ? 0.9 : 1;
    firePoints(t).forEach((p, i) => drawFlame(c, p.x, p.y, (6 + 7 * heat) * scale, s.time, index * 3.1 + i * 1.7));
  });
};

export const drawSmoke = (c: CanvasRenderingContext2D, s: Battle) => {
  for (const p of s.smoke) {
    const life = p.age / p.life;
    const alpha = 0.55 * (1 - life) * Math.min(1, p.age * 4);
    const shade = Math.round(36 + p.tone * 90);
    const gradient = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
    gradient.addColorStop(0, `rgba(${shade}, ${shade - 6}, ${shade - 12}, ${alpha})`);
    gradient.addColorStop(1, `rgba(${shade}, ${shade - 6}, ${shade - 12}, 0)`);
    c.fillStyle = gradient;
    c.beginPath();
    c.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    c.fill();
  }
};

const hash = (n: number) => {
  const x = Math.sin(n) * 43758.5453;
  return x - Math.floor(x);
};

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

const puff = (c: CanvasRenderingContext2D, x: number, y: number, r: number, stops: [number, string][]) => {
  const gradient = c.createRadialGradient(x, y - r * 0.15, 0, x, y, r);
  stops.forEach(([at, color]) => gradient.addColorStop(at, color));
  c.fillStyle = gradient;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
};

/**
 * A building going up: a brief flash, a cluster of fireballs that roll upward and cool into
 * dark smoke, and a dust cloud spreading along the ground at its base.
 */
const drawBlast = (c: CanvasRenderingContext2D, b: Blast) => {
  const t = b.age;
  const grow = 1 - Math.exp(-t * 5.5);
  const dustAlpha = 0.55 * clamp01(1 - t / BLAST_SECONDS) * clamp01(t * 6);
  const dustX = b.size * (0.7 + 1.5 * grow);
  const dust = c.createRadialGradient(b.x, b.ground, 0, b.x, b.ground, dustX);
  dust.addColorStop(0, `rgba(196, 176, 138, ${dustAlpha})`);
  dust.addColorStop(0.6, `rgba(176, 156, 120, ${dustAlpha * 0.6})`);
  dust.addColorStop(1, 'rgba(160, 140, 110, 0)');
  c.save();
  c.translate(b.x, b.ground);
  c.scale(1, 0.38);
  c.translate(-b.x, -b.ground);
  c.fillStyle = dust;
  c.beginPath();
  c.arc(b.x, b.ground, dustX, 0, Math.PI * 2);
  c.fill();
  c.restore();

  const count = b.size > 60 ? 13 : 9;
  const heat = clamp01(1 - t / 0.55);
  const fade = clamp01(1 - (t - 0.55) / (BLAST_SECONDS - 0.55));
  for (let i = 0; i < count; i++) {
    const angle = b.seed + i * 2.399;
    const reach = b.size * (0.12 + 0.5 * hash(b.seed + i * 7.1));
    const spread = 0.5 + grow * 0.9;
    const x = b.x + Math.cos(angle) * reach * spread;
    const y = b.y + Math.sin(angle) * reach * 0.55 * spread - t * b.size * (0.35 + 0.4 * hash(i + b.seed));
    const r = b.size * (0.28 + 0.2 * hash(b.seed - i * 3.3)) * (0.45 + grow * 0.95);
    const smoke = 0.8 * fade * clamp01(t * 5);
    puff(c, x, y, r * 1.12, [
      [0, `rgba(78, 68, 60, ${smoke})`],
      [0.65, `rgba(62, 54, 48, ${smoke * 0.75})`],
      [1, 'rgba(50, 44, 40, 0)'],
    ]);
    if (heat > 0) {
      const core = heat * (0.75 + 0.25 * hash(i * 1.7 + b.seed));
      puff(c, x, y, r, [
        [0, `rgba(255, 250, 214, ${core})`],
        [0.3, `rgba(255, 200, 84, ${core * 0.95})`],
        [0.68, `rgba(236, 98, 30, ${core * 0.8})`],
        [1, 'rgba(170, 44, 16, 0)'],
      ]);
    }
  }

  if (t < 0.16) {
    const flash = 1 - t / 0.16;
    c.save();
    c.globalCompositeOperation = 'lighter';
    puff(c, b.x, b.y, b.size * (0.9 + t * 3), [
      [0, `rgba(255, 246, 210, ${0.85 * flash})`],
      [0.5, `rgba(255, 190, 90, ${0.35 * flash})`],
      [1, 'rgba(255, 140, 40, 0)'],
    ]);
    c.restore();
  }
};

export const drawBlasts = (c: CanvasRenderingContext2D, s: Battle) => s.blasts.forEach((b) => drawBlast(c, b));

/** Chunks of roof, timber and stone that tumble out of a collapse and settle on the ground. */
export const drawDebris = (c: CanvasRenderingContext2D, s: Battle) => {
  for (const d of s.debris) {
    c.save();
    c.globalAlpha = clamp01((DEBRIS_SECONDS - d.age) / 0.5);
    c.translate(d.x, d.y);
    c.rotate(d.angle);
    c.fillStyle = d.color;
    c.fillRect(-d.size, -d.size * 0.6, d.size * 2, d.size * 1.2);
    c.strokeStyle = 'rgba(20, 12, 6, 0.7)';
    c.lineWidth = 0.8;
    c.strokeRect(-d.size, -d.size * 0.6, d.size * 2, d.size * 1.2);
    c.restore();
  }
};

export const drawUnits = (c: CanvasRenderingContext2D, s: Battle, art: BattleArt) => {
  const ordered = [...s.units].sort((a, b) => a.y - b.y);
  ordered.forEach((u) => drawUnit(c, s, u, art));
};

export const drawShots = (c: CanvasRenderingContext2D, s: Battle) => s.shots.forEach((shot) => drawShot(c, shot));

/** Loot arcs from the building into the counters in the corner. */
export const drawLoot = (c: CanvasRenderingContext2D, s: Battle, art: BattleArt) => {
  for (const l of s.loot) {
    const t = Math.min(1, l.age / LOOT_FLIGHT);
    const ease = t * t * (3 - 2 * t);
    const goal = lootIcon(s, l.kind);
    const x = l.x + (goal.x - l.x) * ease;
    const y = l.y + (goal.y - l.y) * ease - 70 * Math.sin(Math.PI * t);
    const size = 22 - 6 * t;
    const image = l.kind === 'gold' ? art.icons.gold : art.icons.food;
    if (image) c.drawImage(image, x - size / 2, y - size / 2, size, size);
  }
};
