import { clamp01, easeOutBack, easeOutCubic } from '../../../../runtime/easing';
import { SPRITES, type Frame, type SpriteName } from '../atlas';
import { ATLAS_TO_WORLD, BASE_FRAMES, FIRE_FRAMES, GRAVE, RUBBLE_SPRITES, TILE, TROOP_CLIPS } from '../base-art';
import { TROOPS, WORLD } from '../config';
import {
  BLAST_SECONDS,
  CORPSE_SECONDS,
  LOOT_FLIGHT,
  counterPoint,
  lens,
  standing,
  toScreen,
  toWorld,
  type Battle,
  type Building,
  type Fx,
  type Unit,
} from '../session';

import { baseSprite, sprite, text, WHITE, type BattleArt, type BattleCopy } from './art';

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

/** Puts the world under the camera: the lens's world point lands on its screen point, scaled. */
export const applyCamera = (c: CanvasRenderingContext2D, s: Battle) => {
  const { world, screen, scale } = lens(s);
  c.translate(screen.x, screen.y);
  c.scale(scale, scale);
  c.translate(-world.x, -world.y);
};

/** The baked ground, mirrored past its edges for screens wider than 16:9. */
export const drawGround = (c: CanvasRenderingContext2D, s: Battle, image: HTMLImageElement | undefined) => {
  const { width: w, height: h } = WORLD;
  if (!image) {
    c.fillStyle = '#4f7a2a';
    c.fillRect(-400, -400, w + 800, h + 800);
    return;
  }
  const { x: left, y: top } = toWorld(s, { x: s.view.left, y: s.view.top });
  const { x: right, y: bottom } = toWorld(s, { x: s.view.right, y: s.view.bottom });
  for (const [fx, fy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    if ((fx < 0 && left >= 0) || (fx > 0 && right <= w) || (fy < 0 && top >= 0) || (fy > 0 && bottom <= h)) continue;
    c.save();
    c.translate(fx < 0 ? 0 : fx > 0 ? 2 * w : 0, fy < 0 ? 0 : fy > 0 ? 2 * h : 0);
    c.scale(fx ? -1 : 1, fy ? -1 : 1);
    c.drawImage(image, 0, 0, w, h);
    c.restore();
  }
};

/** The game's scorch marks, sized to the fallen building's footprint; broken walls leave a small one. */
export const drawRubble = (c: CanvasRenderingContext2D, s: Battle, image: HTMLImageElement | undefined) => {
  for (const b of s.buildings) {
    if (b.destroyedAt === null) continue;
    const age = s.time - b.destroyedAt;
    if (age < 0.08) continue;
    const across = (b.rx / 0.8) * 2;
    const name = RUBBLE_SPRITES[across < TILE.width * 1.6 ? 0 : across < TILE.width * 2.6 ? 1 : 2];
    c.globalAlpha = clamp01((age - 0.08) / 0.15);
    baseSprite(c, image, name, b.anchor.x, b.anchor.y, { scale: (across * 0.95) / (BASE_FRAMES[name][2] * ATLAS_TO_WORLD) });
  }
  for (const w of s.walls) {
    if (w.brokenAt === null) continue;
    c.globalAlpha = clamp01((s.time - w.brokenAt) / 0.15);
    baseSprite(c, image, RUBBLE_SPRITES[0], w.x, w.y, { scale: 0.8 });
  }
  c.globalAlpha = 1;
};

const TRAP_SPRITES = { ambush: 'Trap_Ambush_6_Sprung', spikes: 'Trap_Caltrops_6_Sprung' } as const;

/** Sprung traps, as the game draws them once they have gone off. */
export const drawTraps = (c: CanvasRenderingContext2D, s: Battle, image: HTMLImageElement | undefined) => {
  for (const trap of s.traps) {
    const grow = easeOutBack(clamp01((s.time - trap.at) / 0.25));
    baseSprite(c, image, TRAP_SPRITES[trap.kind], trap.x, trap.y, { scale: grow });
  }
};

// ---------- buildings, walls and troops ----------

/** The frame a troop shows: its walk, attack or idle clip for its heading, mirrored for the west. */
const troopFrame = (u: Unit, t: number) => {
  const clips = TROOP_CLIPS[u.kind];
  const sinceAttack = t - u.attackAt;
  const state = u.moving ? 'walk' : sinceAttack < TROOPS[u.kind].cooldown * 1.6 ? 'attack' : 'idle';
  const clip = clips[`${state}_${u.heading}`] ?? clips[`${state}_se`];
  const n = clip.frames.length;
  if (state === 'attack') {
    // The swing fits inside the cooldown, so every hit plays a whole stroke.
    const rate = Math.max(1, n / clip.fps / TROOPS[u.kind].cooldown);
    return clip.frames[Math.min(n - 1, Math.floor(sinceAttack * clip.fps * rate))];
  }
  return clip.frames[Math.floor(t * clip.fps * u.pace + u.id * 0.37 * n) % n];
};

const drawTroop = (c: CanvasRenderingContext2D, s: Battle, u: Unit, image: HTMLImageElement | undefined) => {
  c.save();
  if (u.diedAt !== null) c.globalAlpha = clamp01(1 - (s.time - u.diedAt) / CORPSE_SECONDS) * 0.8;
  else if (s.time - u.bornAt < 0.12) c.globalAlpha = clamp01((s.time - u.bornAt) / 0.12);
  c.fillStyle = 'rgba(0, 0, 0, 0.28)';
  c.beginPath();
  c.ellipse(u.x, u.y, 6, 2.6, 0, 0, Math.PI * 2);
  c.fill();
  baseSprite(c, image, troopFrame(u, s.time), u.x, u.y, { flip: u.facing < 0 });
  c.restore();
};

/** Everything standing on the ground, drawn back to front so troops pass behind and in front of buildings. */
export const drawScene = (c: CanvasRenderingContext2D, s: Battle, image: HTMLImageElement | undefined) => {
  const items: { y: number; draw: () => void }[] = [];
  for (const b of s.buildings) {
    if (!standing(b)) continue;
    // A hit jolts the building a pixel sideways.
    const jolt = s.time - b.hitAt < 0.06 ? 1 : 0;
    items.push({ y: b.anchor.y, draw: () => baseSprite(c, image, b.sprite, b.anchor.x + jolt, b.anchor.y) });
  }
  for (const w of s.walls) {
    if (w.brokenAt === null) items.push({ y: w.y, draw: () => baseSprite(c, image, w.sprite, w.x, w.y) });
  }
  for (const u of s.units) items.push({ y: u.y, draw: () => drawTroop(c, s, u, image) });
  for (const g of s.graves) {
    const age = s.time - g.at - CORPSE_SECONDS * 0.5;
    if (age < 0) continue;
    items.push({ y: g.y, draw: () => baseSprite(c, image, GRAVE, g.x, g.y, { scale: 0.7 * easeOutBack(clamp01(age / 0.25)) }) });
  }
  items.sort((a, b) => a.y - b.y).forEach((item) => item.draw());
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
        c.save();
        c.globalCompositeOperation = 'lighter';
        const glow = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, 22);
        glow.addColorStop(0, 'rgba(255, 170, 60, 0.45)');
        glow.addColorStop(1, 'rgba(255, 120, 20, 0)');
        c.fillStyle = glow;
        c.fillRect(p.x - 22, p.y - 22, 44, 44);
        c.restore();
        const frame = FIRE_FRAMES[Math.floor(s.time * 14 + i * 3 + b.anchor.x) % FIRE_FRAMES.length];
        baseSprite(c, art.base, frame, p.x, p.y + 8);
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
