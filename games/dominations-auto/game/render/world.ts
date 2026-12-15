import { roundRectPath } from '../../../../runtime/canvas-text';
import { clamp01, easeOutBack, easeOutCubic } from '../../../../runtime/easing';
import { RUBBLE, SPRITES, type Frame, type SpriteName } from '../atlas';
import { STAGE, WORLD } from '../config';
import {
  BLAST_SECONDS,
  CORPSE_SECONDS,
  LOOT_FLIGHT,
  camera,
  counterPoint,
  standing,
  toScreen,
  zoom,
  type Battle,
  type Building,
  type Fx,
  type Unit,
} from '../session';

import { hash, sprite, text, WHITE, type BattleArt, type BattleCopy } from './art';

// ---------- tinted copies of the white effect sprites ----------

const tints = new Map<string, HTMLCanvasElement>();

/** A white effect sprite recoloured once (dust brown, smoke black, glow yellow) and cached. */
const tinted = (sheet: HTMLImageElement, name: SpriteName, color: string) => {
  const key = `${name}:${color}`;
  const cached = tints.get(key);
  if (cached) return cached;
  const [sx, sy, sw, sh] = SPRITES[name] as Frame;
  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const c = canvas.getContext('2d');
  if (c) {
    c.drawImage(sheet, sx, sy, sw, sh, 0, 0, sw, sh);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = color;
    c.globalAlpha = 0.75;
    c.fillRect(0, 0, sw, sh);
  }
  tints.set(key, canvas);
  return canvas;
};

export const drawTinted = (c: CanvasRenderingContext2D, sheet: HTMLImageElement | undefined, name: SpriteName, color: string, x: number, y: number, w: number, angle = 0) => {
  if (!sheet || typeof document === 'undefined') return;
  const image = tinted(sheet, name, color);
  const h = (w * image.height) / image.width;
  c.save();
  c.translate(x, y);
  if (angle) c.rotate(angle);
  c.drawImage(image, -w / 2, -h / 2, w, h);
  c.restore();
};

// ---------- the battlefield ----------

/** Puts the world under the camera: stage px = (world px − camera) around a centre punch-in. */
export const applyCamera = (c: CanvasRenderingContext2D, s: Battle) => {
  const cam = camera(s);
  const z = zoom(s);
  c.translate(STAGE.width / 2, STAGE.height / 2);
  c.scale(z, z);
  c.translate(-cam.x - STAGE.width / 2, -cam.y - STAGE.height / 2);
};

/** The stitched plate, mirrored past its edges for screens wider than 16:9. */
export const drawWorld = (c: CanvasRenderingContext2D, s: Battle, image: HTMLImageElement | undefined) => {
  const { width: w, height: h } = WORLD;
  if (!image) {
    c.fillStyle = '#4f7a2a';
    c.fillRect(-400, -400, w + 800, h + 800);
    return;
  }
  const cam = camera(s);
  const z = zoom(s);
  const half = { x: STAGE.width / 2, y: STAGE.height / 2 };
  const left = cam.x + half.x + (s.view.left - half.x) / z;
  const right = cam.x + half.x + (s.view.right - half.x) / z;
  const top = cam.y + half.y + (s.view.top - half.y) / z;
  const bottom = cam.y + half.y + (s.view.bottom - half.y) / z;
  for (const [fx, fy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    if ((fx < 0 && left >= 0) || (fx > 0 && right <= w) || (fy < 0 && top >= 0) || (fy > 0 && bottom <= h)) continue;
    c.save();
    c.translate(fx < 0 ? 0 : fx > 0 ? 2 * w : 0, fy < 0 ? 0 : fy > 0 ? 2 * h : 0);
    c.scale(fx ? -1 : 1, fy ? -1 : 1);
    c.drawImage(image, 0, 0, w, h);
    c.restore();
  }
};

export const drawRubble = (c: CanvasRenderingContext2D, s: Battle, image: HTMLImageElement | undefined) => {
  if (!image) return;
  for (const b of s.buildings) {
    if (b.destroyedAt === null) continue;
    const entry = RUBBLE[b.key];
    if (!entry) continue;
    const age = s.time - b.destroyedAt;
    if (age < 0.08) continue;
    const [sx, sy, sw, sh] = entry.frame;
    c.globalAlpha = clamp01((age - 0.08) / 0.15);
    c.drawImage(image, sx, sy, sw, sh, entry.at[0], entry.at[1], sw, sh);
  }
  c.globalAlpha = 1;
};

/** Sprung traps leave their pits. */
export const drawTraps = (c: CanvasRenderingContext2D, s: Battle) => {
  for (const trap of s.traps) {
    const grow = clamp01((s.time - trap.at) / 0.25);
    c.fillStyle = 'rgba(30, 20, 12, 0.75)';
    for (let k = 0; k < (trap.kind === 'ambush' ? 1 : 4); k++) {
      const ox = trap.kind === 'ambush' ? 0 : (hash(k * 3.1) - 0.5) * 34;
      const oy = trap.kind === 'ambush' ? 0 : (hash(k * 7.7) - 0.5) * 18;
      const r = (trap.kind === 'ambush' ? 16 : 6) * grow;
      c.beginPath();
      c.ellipse(trap.x + ox, trap.y + oy, r, r * 0.5, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
};

// ---------- troops ----------

const PIKE = { armour: '#a9b1bd', armourDark: '#535b68', shield: '#2f8bd6', shieldEdge: '#153f68', legs: '#2b2e35', shaft: '#5e4026', tip: '#e6edf5' };
const BOW = { tunic: '#9b3b26', tunicLight: '#c9693a', helm: '#a6b0bc', legs: '#3b2a1e', bow: '#8a5a2b', string: '#efe6d0', skin: '#d9a982' };

const drawPikeman = (c: CanvasRenderingContext2D, u: Unit, t: number) => {
  const f = u.facing;
  const walk = u.moving ? Math.sin(t * 13 * u.pace + u.id) : 0;
  const thrust = Math.max(0, 1 - (t - u.attackAt) / 0.25);
  const { x, y } = u;
  c.fillStyle = 'rgba(0, 0, 0, 0.32)';
  c.beginPath();
  c.ellipse(x, y, 6.5, 2.6, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = PIKE.legs;
  c.lineWidth = 2.2;
  c.beginPath();
  c.moveTo(x - 2, y - 7);
  c.lineTo(x - 2 + walk * 2.2, y - 0.5);
  c.moveTo(x + 2, y - 7);
  c.lineTo(x + 2 - walk * 2.2, y - 0.5);
  c.stroke();
  const bob = Math.abs(walk) * 0.8;
  const body = c.createLinearGradient(x - 5, 0, x + 5, 0);
  body.addColorStop(0, f > 0 ? PIKE.armourDark : PIKE.armour);
  body.addColorStop(1, f > 0 ? PIKE.armour : PIKE.armourDark);
  c.fillStyle = body;
  roundRectPath(c, x - 4.6, y - 16 - bob, 9.2, 10, 2.5);
  c.fill();
  // The pike: slanted forward, thrust on a stab.
  const reach = thrust * 5;
  c.strokeStyle = PIKE.shaft;
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(x - f * 3, y - 5 - bob);
  c.lineTo(x + f * (8 + reach), y - 31 - bob + reach * 0.8);
  c.stroke();
  c.fillStyle = PIKE.tip;
  c.beginPath();
  c.arc(x + f * (8 + reach), y - 31 - bob + reach * 0.8, 1.4, 0, Math.PI * 2);
  c.fill();
  // Helmet.
  c.fillStyle = PIKE.armour;
  c.beginPath();
  c.arc(x, y - 19.5 - bob, 3.6, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#2a2d33';
  c.fillRect(x + f * 0.5 - 1.5, y - 20 - bob, 3, 1.2);
  // The blue shield on the front.
  c.fillStyle = PIKE.shield;
  c.strokeStyle = PIKE.shieldEdge;
  c.lineWidth = 0.9;
  roundRectPath(c, x + f * 3.2 - 3, y - 15.5 - bob, 6, 8, 1.6);
  c.fill();
  c.stroke();
};

const drawLongbow = (c: CanvasRenderingContext2D, u: Unit, t: number) => {
  const f = u.facing;
  const walk = u.moving ? Math.sin(t * 12 * u.pace + u.id) : 0;
  const draw = clamp01(1 - (t - u.attackAt) / 0.3);
  const { x, y } = u;
  c.fillStyle = 'rgba(0, 0, 0, 0.3)';
  c.beginPath();
  c.ellipse(x, y, 5.5, 2.3, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = BOW.legs;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x - 1.8, y - 6.5);
  c.lineTo(x - 1.8 + walk * 2, y - 0.5);
  c.moveTo(x + 1.8, y - 6.5);
  c.lineTo(x + 1.8 - walk * 2, y - 0.5);
  c.stroke();
  const body = c.createLinearGradient(0, y - 15, 0, y - 6);
  body.addColorStop(0, BOW.tunicLight);
  body.addColorStop(1, BOW.tunic);
  c.fillStyle = body;
  roundRectPath(c, x - 4, y - 15, 8, 9.5, 2.2);
  c.fill();
  c.fillStyle = '#f1ece2';
  c.fillRect(x - 0.8, y - 14.5, 1.6, 8);
  c.fillStyle = BOW.helm;
  c.beginPath();
  c.arc(x, y - 18, 3.3, Math.PI, 0);
  c.fill();
  c.fillStyle = BOW.skin;
  c.beginPath();
  c.arc(x + f * 0.6, y - 17.3, 2.3, 0, Math.PI);
  c.fill();
  // The longbow, bent on the draw.
  const bx = x + f * 5;
  c.strokeStyle = BOW.bow;
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(bx - f * (3 + draw * 2), y - 12, 9, f > 0 ? -1.1 : Math.PI - 1.1 + 0.0, f > 0 ? 1.1 : Math.PI + 1.1);
  c.stroke();
  c.strokeStyle = BOW.string;
  c.lineWidth = 0.6;
  c.beginPath();
  c.moveTo(bx - f * (3 + draw * 2) + f * 9 * Math.cos(1.1), y - 12 - 9 * Math.sin(1.1));
  c.lineTo(bx - f * (2 + draw * 5), y - 12);
  c.lineTo(bx - f * (3 + draw * 2) + f * 9 * Math.cos(1.1), y - 12 + 9 * Math.sin(1.1));
  c.stroke();
};

export const drawUnits = (c: CanvasRenderingContext2D, s: Battle) => {
  const sorted = [...s.units].sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    c.save();
    if (u.diedAt !== null) c.globalAlpha = clamp01(1 - (s.time - u.diedAt) / CORPSE_SECONDS) * 0.8;
    else if (s.time - u.bornAt < 0.12) c.globalAlpha = clamp01((s.time - u.bornAt) / 0.12);
    if (u.kind === 'pikeman') drawPikeman(c, u, s.time);
    else drawLongbow(c, u, s.time);
    c.restore();
  }
};

// ---------- projectiles, fire, bars ----------

export const drawShots = (c: CanvasRenderingContext2D, s: Battle, art: BattleArt) => {
  for (const shot of s.shots) {
    const t = clamp01(shot.age / shot.duration);
    const x = shot.x0 + (shot.x1 - shot.x0) * t;
    const y = shot.y0 + (shot.y1 - shot.y0) * t - Math.sin(Math.PI * t) * shot.arc;
    const t2 = Math.min(1, t + 0.04);
    const nx = shot.x0 + (shot.x1 - shot.x0) * t2;
    const ny = shot.y0 + (shot.y1 - shot.y0) * t2 - Math.sin(Math.PI * t2) * shot.arc;
    const angle = Math.atan2(ny - y, nx - x);
    // A faint white trail behind every projectile.
    c.save();
    c.strokeStyle = shot.kind === 'arrow' ? 'rgba(255, 255, 255, 0.55)' : 'rgba(255, 230, 170, 0.7)';
    c.lineWidth = shot.kind === 'arrow' ? 1.5 : 2.2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x - Math.cos(angle) * 16, y - Math.sin(angle) * 16);
    c.lineTo(x, y);
    c.stroke();
    c.translate(x, y);
    c.rotate(angle);
    if (shot.kind === 'arrow') sprite(c, art.sprites, 'arrow', 0, 0, 22);
    else sprite(c, art.sprites, 'streak', 0, 0, 26);
    c.restore();
  }
};

const firePoints = (b: Building) => [
  { x: b.anchor.x - b.rx * 0.3, y: b.rect.y + b.rect.h * 0.42 },
  { x: b.anchor.x + b.rx * 0.35, y: b.rect.y + b.rect.h * 0.5 },
  { x: b.anchor.x, y: b.rect.y + b.rect.h * 0.3 },
];

/** Damaged buildings burn; the deeper the damage, the more fires. */
export const drawFires = (c: CanvasRenderingContext2D, s: Battle, art: BattleArt) => {
  for (const b of s.buildings) {
    if (!standing(b) || b.hp > 0.75) continue;
    const count = b.hp < 0.3 ? 3 : b.hp < 0.55 ? 2 : 1;
    firePoints(b)
      .slice(0, count)
      .forEach((p, i) => {
        const flicker = 0.85 + 0.25 * Math.sin(s.time * 19 + i * 2.1 + b.anchor.x);
        c.save();
        c.globalCompositeOperation = 'lighter';
        const glow = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, 22);
        glow.addColorStop(0, 'rgba(255, 170, 60, 0.45)');
        glow.addColorStop(1, 'rgba(255, 120, 20, 0)');
        c.fillStyle = glow;
        c.fillRect(p.x - 22, p.y - 22, 44, 44);
        c.restore();
        sprite(c, art.sprites, 'fire', p.x, p.y - 6 * flicker, 26 * flicker, 28 * (0.9 + 0.3 * Math.sin(s.time * 23 + i)));
      });
  }
};

/** A short bar over a building while it is damaged, red when low, flashing on a hit. */
export const drawBars = (c: CanvasRenderingContext2D, s: Battle) => {
  for (const b of s.buildings) {
    if (!standing(b) || b.hp >= 0.999) continue;
    const w = Math.min(64, Math.max(40, b.rect.w * 0.4));
    const x = b.anchor.x - w / 2;
    const y = b.rect.y + 2;
    c.fillStyle = 'rgba(10, 8, 6, 0.85)';
    c.fillRect(x - 1.5, y - 1.5, w + 3, 8);
    const flash = s.time - b.hitAt < 0.08;
    c.fillStyle = flash ? '#ffffff' : b.hp < 0.35 ? '#e5261b' : b.hp < 0.65 ? '#f2b02a' : '#5fd43a';
    c.fillRect(x, y, w * b.hp, 5);
  }
};

// ---------- effects ----------

const drawBlast = (c: CanvasRenderingContext2D, f: Fx, art: BattleArt) => {
  const t = f.age / f.life;
  const grow = easeOutCubic(clamp01(f.age / 0.4));
  const fade = 1 - clamp01((f.age - 0.25) / (f.life - 0.25));
  const r = f.size * (0.45 + 0.55 * grow);
  c.save();
  c.globalCompositeOperation = 'lighter';
  const glow = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
  glow.addColorStop(0, `rgba(255, 255, 235, ${0.95 * fade})`);
  glow.addColorStop(0.3, `rgba(255, 236, 140, ${0.8 * fade})`);
  glow.addColorStop(0.7, `rgba(255, 180, 60, ${0.35 * fade})`);
  glow.addColorStop(1, 'rgba(255, 140, 20, 0)');
  c.fillStyle = glow;
  c.beginPath();
  c.arc(f.x, f.y, r, 0, Math.PI * 2);
  c.fill();
  c.globalAlpha = clamp01(1 - t * 2.2);
  c.translate(f.x, f.y);
  c.rotate(f.seed * 6 + t * 0.6);
  sprite(c, art.sprites, 'flash', 0, 0, f.size * 1.1 * (0.6 + 0.6 * grow));
  c.restore();
  c.save();
  c.globalAlpha = clamp01(1 - t * 1.8) * 0.8;
  sprite(c, art.sprites, 'ring', f.x, f.y + 6, f.size * 1.4 * grow, f.size * 0.7 * grow);
  c.restore();
};

export const drawGroundFx = (c: CanvasRenderingContext2D, s: Battle, art: BattleArt) => {
  for (const f of s.fx) {
    const t = f.age / f.life;
    if (f.kind === 'crack') {
      c.save();
      c.globalAlpha = 1 - t;
      sprite(c, art.sprites, 'crack', f.x, f.y, f.size * (0.6 + 0.6 * t), f.size * 0.5 * (0.6 + 0.6 * t));
      c.restore();
    } else if (f.kind === 'flag') {
      const pop = easeOutBack(clamp01(f.age / 0.18));
      c.save();
      c.globalAlpha = clamp01((f.life - f.age) / 0.12);
      sprite(c, art.sprites, 'flag', f.x, f.y - 20 * pop, 22 * pop);
      c.restore();
    }
  }
};

export const drawAirFx = (c: CanvasRenderingContext2D, s: Battle, art: BattleArt) => {
  for (const f of s.fx) {
    const t = f.age / f.life;
    c.save();
    switch (f.kind) {
      case 'puff':
        c.globalAlpha = (1 - t) * 0.85;
        drawTinted(c, art.sprites, 'puffA', '#c9b48e', f.x, f.y - 6 - t * 10, f.size * (0.5 + 0.7 * t), f.seed * 6);
        break;
      case 'dust':
        c.globalAlpha = (1 - t) * 0.8;
        drawTinted(c, art.sprites, 'smokeB', '#7b5a3c', f.x, f.y - 20 - t * 50, f.size * (0.6 + 0.8 * t), f.seed * 6);
        drawTinted(c, art.sprites, 'debrisCloud', '#5e4630', f.x, f.y - 10, f.size * (0.7 + 0.5 * t), f.seed * 3);
        break;
      case 'smoke':
        c.globalAlpha = (1 - t) * 0.55;
        drawTinted(c, art.sprites, 'smokeA', '#1d1a18', f.x, f.y, f.size * (0.6 + 0.9 * t), f.seed * 6 + t);
        break;
      case 'spark':
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 1 - t;
        sprite(c, art.sprites, 'sparkle', f.x, f.y, f.size * (0.6 + 0.6 * t));
        break;
      case 'muzzle':
        c.globalAlpha = 1 - t;
        sprite(c, art.sprites, 'muzzle', f.x, f.y - 4, 64 * (0.7 + 0.5 * t));
        break;
      case 'motion':
        c.globalAlpha = (1 - t) * 0.8;
        sprite(c, art.sprites, 'motion', f.x - 12, f.y - 10, 40, 22);
        break;
      case 'blast':
        drawBlast(c, f, art);
        break;
      default:
        break;
    }
    c.restore();
  }
  for (const d of s.shards) {
    const t = d.age / d.life;
    c.save();
    c.globalAlpha = 1 - t * t;
    drawTinted(c, art.sprites, d.sprite === 0 ? 'shardA' : d.sprite === 1 ? 'shardB' : 'shardC', d.sprite === 2 ? '#6b6258' : '#7a5232', d.x, d.y - d.z, d.size, d.angle);
    c.restore();
  }
};

/** The rally's yellow crosshair, pulsing on its target for a second. */
export const drawRallyMark = (c: CanvasRenderingContext2D, s: Battle, art: BattleArt) => {
  const age = s.time - s.rallyMarkAt;
  if (!s.rallyTarget || age > 1.2) return;
  const b = s.buildings.find((x) => x.key === s.rallyTarget);
  if (!b) return;
  const pulse = 1 + 0.15 * Math.sin(age * 14);
  c.save();
  c.globalAlpha = clamp01((1.2 - age) / 0.25);
  sprite(c, art.sprites, 'crosshair', b.anchor.x, b.anchor.y - b.rect.h * 0.15, 58 * pulse);
  c.restore();
};

/** "Ambush Trap!", "Spike Trap! / Caltrops!": white italics rising 36 px over a second. */
export const drawTrapLabels = (c: CanvasRenderingContext2D, s: Battle, copy: BattleCopy) => {
  for (const trap of s.traps) {
    const age = s.time - trap.at;
    if (age < 0 || age > 1.1) continue;
    const lines = trap.kind === 'ambush' ? [copy.trapAmbush] : [copy.trapSpikes, copy.trapCaltrops];
    const p = toScreen(s, { x: trap.x, y: trap.y });
    const alpha = age < 0.7 ? 1 : 1 - (age - 0.7) / 0.4;
    lines.forEach((line, i) => {
      text(c, line, p.x, p.y - 40 - age * 36 + i * 26, { size: 22, italic: true, align: 'center', fill: WHITE, stroke: 0.1, alpha });
    });
  }
};

/** Coins and meat fly from a falling building into the counters top left. */
export const drawLoot = (c: CanvasRenderingContext2D, s: Battle, art: BattleArt) => {
  for (const l of s.loot) {
    const age = l.age - l.delay;
    if (age < 0) continue;
    const t = easeOutCubic(clamp01(age / LOOT_FLIGHT));
    const from = toScreen(s, { x: l.x, y: l.y });
    const to = counterPoint(s, l.kind);
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * 70;
    if (l.kind === 'gold') {
      const frame = Math.floor(age * 30) % 16;
      sprite(c, art.sprites, `coin${frame}` as SpriteName, x, y, 26 - 8 * t);
    } else {
      sprite(c, art.sprites, 'food', x, y, 26 - 6 * t);
    }
  }
};

export const blastActive = (s: Battle) => s.fx.some((f) => f.kind === 'blast' && f.age < BLAST_SECONDS * 0.4);
