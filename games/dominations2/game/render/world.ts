import {
  BASE_FRAMES,
  CALTROPS,
  FIRE_FRAMES,
  GRAVE,
  GROUND_ORIGIN,
  GUARD_CLIPS,
  HD_TO_PLATE,
  RUBBLE_SPRITES,
  SPIKE_FRAMES,
  TILE,
  TROOP_CLIPS,
  WALL_PIECES,
  type Clip,
} from '../base-art';
import { PLATE_SCALE, UNITS, WALL_LINE, WALL_TOWERS, type UnitKind } from '../config';
import {
  BLAST_SECONDS,
  burn,
  DEBRIS_SECONDS,
  firePoints,
  isOpen,
  LOOT_FLIGHT,
  lootIcon,
  toScreen,
  toWorld,
  towerGuard,
  type Battle,
  type Blast,
  type Shot,
  type Target,
  type Trap,
  type Unit,
  type WallSection,
} from '../session';

import { text, type BattleArt, type BattleCopy } from './art';

/** Stage px per HD sprite px: the scale every building, wall and effect is drawn at. */
const HD = HD_TO_PLATE * PLATE_SCALE;
/**
 * Troops stand a little larger than the game's own scale, so a squad reads on a phone. The game's
 * Longbowman is drawn far smaller than its Pikeman; here he stands as tall, or he is lost in the crowd.
 */
const TROOP_SCALE: Record<UnitKind, number> = { infantry: 1.3, archer: 1.75, rider: 1.3 };
/** The rubble shows under the blast's first flash, so the building seems to vanish in it. */
const RUBBLE_FADE = 0.12;
/** Past the baked ground the screen is filled with its edge colour. */
const GROUND_FILL = '#55722a';

/** Draws one atlas frame standing on (x, y), the point the game anchors it on. */
const sprite = (c: CanvasRenderingContext2D, sheet: HTMLImageElement, name: string, x: number, y: number, scale = 1, flip = false) => {
  const frame = BASE_FRAMES[name];
  if (!frame) return;
  const [fx, fy, fw, fh, ox, oy, k] = frame;
  const s = (HD * scale) / k;
  if (!flip) {
    c.drawImage(sheet, fx, fy, fw, fh, x - ox * s, y - oy * s, fw * s, fh * s);
    return;
  }
  c.save();
  c.translate(x, y);
  c.scale(-1, 1);
  c.drawImage(sheet, fx, fy, fw, fh, -ox * s, -oy * s, fw * s, fh * s);
  c.restore();
};

/** How far a frame reaches above the point it stands on, in stage px. */
const spriteTop = (name: string, scale = 1) => {
  const frame = BASE_FRAMES[name];
  return frame ? (frame[5] * HD * scale) / frame[6] : 20;
};

/** The meadow and woods, baked from the game's own tiles, with their edge colour beyond. */
/**
 * Ground-image px boxes that tile cleanly when mirrored: open meadow, clear of the base's plinths,
 * and the dense woods in the top-left corner.
 */
const MEADOW_TILE = { x: 870, y: 600, w: 490, h: 420 };
const WOODS_TILE = { x: 0, y: 0, w: 520, h: 520 };
/** Above the ground the meadow runs on this far, in ground px, then fades into woods over `fade`. */
const SKY = { height: 1000, meadow: 260, fade: 300 };
/** Below the ground its own last rows, mirrored: the meadow's channel between the woods, plinth-free. */
const MIRROR_ROWS = 440;

/** A box of the image with its mirror images beside and below it: a tile without seams. */
const mirrorTile = (image: HTMLImageElement, box: { x: number; y: number; w: number; h: number }) => {
  const tile = document.createElement('canvas');
  tile.width = box.w * 2;
  tile.height = box.h * 2;
  const t = tile.getContext('2d');
  if (!t) return tile;
  for (const [fx, fy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    t.setTransform(fx, 0, 0, fy, fx > 0 ? 0 : box.w * 2, fy > 0 ? 0 : box.h * 2);
    t.drawImage(image, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
  }
  return tile;
};

const skies = new WeakMap<HTMLImageElement, HTMLCanvasElement>();

/** What lies past the top of the ground, which only a portrait screen reaches: meadow, then woods. */
const skyFor = (image: HTMLImageElement) => {
  const cached = skies.get(image);
  if (cached) return cached;
  const sky = document.createElement('canvas');
  sky.width = image.width;
  sky.height = SKY.height;
  const g = sky.getContext('2d');
  const woods = document.createElement('canvas');
  woods.width = sky.width;
  woods.height = sky.height;
  const w = woods.getContext('2d');
  if (g && w) {
    g.fillStyle = g.createPattern(mirrorTile(image, MEADOW_TILE), 'repeat') ?? GROUND_FILL;
    g.fillRect(0, 0, sky.width, sky.height);
    w.fillStyle = w.createPattern(mirrorTile(image, WOODS_TILE), 'repeat') ?? GROUND_FILL;
    w.fillRect(0, 0, woods.width, woods.height);
    const edge = SKY.height - SKY.meadow;
    const fade = w.createLinearGradient(0, edge - SKY.fade, 0, edge);
    fade.addColorStop(0, 'rgba(0, 0, 0, 1)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    w.globalCompositeOperation = 'destination-in';
    w.fillStyle = fade;
    w.fillRect(0, 0, woods.width, woods.height);
    g.drawImage(woods, 0, 0);
  }
  skies.set(image, sky);
  return sky;
};

/** The baked battlefield, carried on past its edges for screens that reach beyond it. */
export const drawGround = (c: CanvasRenderingContext2D, image: HTMLImageElement | undefined, s: Battle) => {
  const top = toWorld(s, { x: s.view.left, y: s.view.top });
  const bottom = toWorld(s, { x: s.view.right, y: s.view.bottom });
  c.fillStyle = GROUND_FILL;
  c.fillRect(top.x, top.y, bottom.x - top.x, bottom.y - top.y);
  if (!image) return;
  const k = PLATE_SCALE;
  const x = GROUND_ORIGIN.x * k;
  const y = GROUND_ORIGIN.y * k;
  const w = image.width * k;
  const h = image.height * k;
  if (top.y < y) c.drawImage(skyFor(image), x, y - SKY.height * k, w, SKY.height * k);
  c.drawImage(image, x, y, w, h);
  if (bottom.y > y + h) {
    c.save();
    c.translate(x, y + h + image.height * k);
    c.scale(k, -k);
    c.drawImage(image, 0, image.height - MIRROR_ROWS, image.width, MIRROR_ROWS, 0, image.height - MIRROR_ROWS, image.width, MIRROR_ROWS);
    c.restore();
  }
};

/** The game's scorched ground for a footprint of `tiles` across: the 1, 2 or 3 tile patch, stretched to fit. */
const scorch = (c: CanvasRenderingContext2D, sheet: HTMLImageElement, x: number, y: number, tiles: number) => {
  const size = Math.max(1, Math.min(RUBBLE_SPRITES.length, Math.round(tiles)));
  sprite(c, sheet, RUBBLE_SPRITES[size - 1], x, y, tiles / size);
};

/** A fallen building leaves scorched earth on its footprint; a broken wall section, a patch of it. */
export const drawRubble = (c: CanvasRenderingContext2D, s: Battle, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  for (const t of s.targets) {
    if (t.destroyedAt === null) continue;
    c.globalAlpha = Math.min(1, (s.time - t.destroyedAt) / RUBBLE_FADE);
    scorch(c, sheet, t.anchor.x, t.anchor.y, t.footprint);
  }
  for (const w of s.walls) {
    if (w.tower || w.destroyedAt === null) continue;
    c.globalAlpha = Math.min(1, (s.time - w.destroyedAt) / 0.25);
    scorch(c, sheet, (w.a.x + w.b.x) / 2, (w.a.y + w.b.y) / 2, 1.3);
  }
  c.globalAlpha = 1;
};

const GRAVE_SCALE = 0.75;

/** Where a troop fell, the game's gravestone rises out of the ground. */
export const drawGraves = (c: CanvasRenderingContext2D, s: Battle, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  for (const g of s.graves) {
    const rise = clamp01((s.time - g.at) / 0.25);
    c.globalAlpha = rise;
    sprite(c, sheet, GRAVE, g.x, g.y + (1 - rise) * 4, GRAVE_SCALE * (0.8 + 0.2 * rise));
  }
  c.globalAlpha = 1;
};

/** Seconds per frame of the spike pit springing open. */
const SPIKE_FRAME = 0.06;
const CALTROPS_SCALE = 0.6;

/** A sprung trap stays where it went off: the spike pit opens frame by frame, or caltrops lie strewn. */
export const drawTraps = (c: CanvasRenderingContext2D, s: Battle, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  for (const trap of s.traps) {
    if (trap.firedAt === null) continue;
    const age = s.time - trap.firedAt;
    if (trap.kind === 'spikes') {
      sprite(c, sheet, SPIKE_FRAMES[Math.min(SPIKE_FRAMES.length - 1, Math.floor(age / SPIKE_FRAME))], trap.at.x, trap.at.y);
    } else {
      c.globalAlpha = clamp01(age / 0.1);
      sprite(c, sheet, CALTROPS, trap.at.x, trap.at.y, CALTROPS_SCALE);
      c.globalAlpha = 1;
    }
  }
};

const TRAP_LABEL = { hold: 2.6, fade: 0.45, size: 19, lift: 28, drift: 4, near: 120, stack: { x: 20, y: 21 } };
const TRAP_FLASH = 0.3;

/** Earlier callouts still up close by when this trap fired: the game lists the new one under them. */
const stackedUnder = (s: Battle, trap: Trap) =>
  s.traps.filter(
    (other, i) =>
      other !== trap &&
      other.firedAt !== null &&
      trap.firedAt !== null &&
      trap.firedAt - other.firedAt < TRAP_LABEL.hold &&
      (other.firedAt < trap.firedAt || (other.firedAt === trap.firedAt && i < s.traps.indexOf(trap))) &&
      Math.hypot(other.at.x - trap.at.x, other.at.y - trap.at.y) < TRAP_LABEL.near,
  );

/** A sprung trap flashes, then its name hangs over the spot in white italics until it fades, as in the game. */
export const drawTrapLabels = (c: CanvasRenderingContext2D, s: Battle, copy: BattleCopy) => {
  for (const trap of s.traps) {
    if (trap.firedAt === null) continue;
    const age = s.time - trap.firedAt;
    if (age > TRAP_LABEL.hold + TRAP_LABEL.fade) continue;
    c.save();
    if (age < TRAP_FLASH) {
      const t = age / TRAP_FLASH;
      const r = 14 + 22 * t;
      const flash = c.createRadialGradient(trap.at.x, trap.at.y - 4, 0, trap.at.x, trap.at.y - 4, r);
      flash.addColorStop(0, `rgba(255, 250, 220, ${1 - t})`);
      flash.addColorStop(0.4, `rgba(255, 190, 80, ${0.8 * (1 - t)})`);
      flash.addColorStop(1, 'rgba(255, 120, 30, 0)');
      c.fillStyle = flash;
      c.beginPath();
      c.arc(trap.at.x, trap.at.y - 4, r, 0, Math.PI * 2);
      c.fill();
    }
    const under = stackedUnder(s, trap);
    const anchor = under.length ? under.reduce((a, b) => ((a.firedAt ?? 0) <= (b.firedAt ?? 0) ? a : b)).at : trap.at;
    const pop = 1 + 0.35 * clamp01(1 - age / 0.14);
    c.globalAlpha = clamp01(age / 0.08) * clamp01((TRAP_LABEL.hold + TRAP_LABEL.fade - age) / TRAP_LABEL.fade);
    const x = anchor.x + under.length * TRAP_LABEL.stack.x;
    const y = anchor.y - TRAP_LABEL.lift + under.length * TRAP_LABEL.stack.y - age * TRAP_LABEL.drift;
    text(c, trap.kind === 'spikes' ? copy.trapSpikes : copy.trapCaltrops, x, y, {
      size: TRAP_LABEL.size * pop,
      fill: '#ffffff',
      italic: true,
      stroke: 0.11,
      shadow: true,
      align: 'center',
    });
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
  for (const w of s.walls) {
    if (w.tower || isOpen(s, w) || w.hp >= w.maxHp || s.time - w.hitAt > 3) continue;
    bar(c, (w.a.x + w.b.x) / 2 - 16, (w.a.y + w.b.y) / 2 - 40, 32, 5, w.hp / w.maxHp, '#e0322b');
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

const GALLOP_HZ = 2.2;

/** Dust kicked up behind a galloping mount. */
const drawHoofDust = (c: CanvasRenderingContext2D, s: Battle, u: Unit) => {
  if (!u.moving || u.diedAt !== null) return;
  for (let k = 0; k < 3; k++) {
    const age = (s.time * GALLOP_HZ + u.id * 0.37 + k / 3) % 1;
    const r = 2.5 + age * 6;
    c.fillStyle = `rgba(214, 196, 150, ${0.42 * (1 - age)})`;
    c.beginPath();
    c.ellipse(u.x - u.facing * (5 + age * 14), u.y - 1 - age * 5, r, r * 0.6, 0, 0, Math.PI * 2);
    c.fill();
  }
};

/**
 * The troop's clip right now: walking, swinging or loosing, or standing at ease; dead troops hold
 * still, and once the Town Center falls the survivors raise an arm to cheer, as in the game.
 */
const troopFrame = (s: Battle, u: Unit) => {
  const clips = TROOP_CLIPS[u.kind];
  if (s.centerDownAt !== null && u.diedAt === null && clips.wave) return clips.wave.frames[0];
  const pick = (action: string): Clip | undefined => clips[`${action}_${u.heading}`] ?? clips[`${action}_e`];
  const fighting = !u.moving && u.attackAt >= 0 && s.time - u.attackAt < UNITS[u.kind].cooldown * 1.6;
  const action = u.diedAt === null && u.moving ? 'walk' : u.diedAt === null && fighting ? 'attack' : 'idle';
  const clip = pick(action) ?? clips.idle_se;
  const since = action === 'attack' ? s.time - u.attackAt : s.time + u.id * 0.37;
  const at = u.diedAt === null ? since : u.diedAt - u.bornAt;
  return clip.frames[Math.floor(Math.max(0, at) * clip.fps) % clip.frames.length];
};

const drawUnit = (c: CanvasRenderingContext2D, s: Battle, u: Unit, sheet: HTMLImageElement) => {
  const age = s.time - u.bornAt;
  const pop = Math.min(1, age / 0.22);
  const scale = TROOP_SCALE[u.kind] * (0.55 + 0.45 * pop + 0.12 * Math.sin(Math.min(1, age / 0.3) * Math.PI));
  const dying = u.diedAt === null ? 0 : Math.min(1, (s.time - u.diedAt) / 1.3);
  const frame = troopFrame(s, u);

  if (u.kind === 'rider') drawHoofDust(c, s, u);
  c.globalAlpha = 1 - dying * dying;
  c.fillStyle = 'rgba(20, 30, 8, 0.35)';
  c.beginPath();
  c.ellipse(u.x, u.y, u.kind === 'rider' ? 13 : 8, u.kind === 'rider' ? 4.5 : 3.2, 0, 0, Math.PI * 2);
  c.fill();
  sprite(c, sheet, frame, u.x, u.y + dying * 4, scale, u.facing < 0);
  c.globalAlpha = 1;

  if (!dying && u.hp < u.maxHp) bar(c, u.x - 10, u.y - spriteTop(frame, TROOP_SCALE[u.kind]) - 6, 20, 3.5, u.hp / u.maxHp, '#3c9cff');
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

const FIRE_FPS = 14;
/** How tall the game's flame frame stands next to a `size` of 1. */
const FLAME_HEIGHT = 3.6;

/** One looping flame from the game's fire frames, standing on (x, y), with a warm glow on what it burns. */
const drawFlame = (c: CanvasRenderingContext2D, sheet: HTMLImageElement, x: number, y: number, size: number, time: number, seed: number) => {
  const glowRadius = size * 3.2;
  c.save();
  c.globalCompositeOperation = 'lighter';
  const glow = c.createRadialGradient(x, y - size * 1.2, 0, x, y - size * 1.2, glowRadius);
  glow.addColorStop(0, `rgba(255, 130, 40, ${0.26 + 0.06 * Math.sin(time * 17 + seed)})`);
  glow.addColorStop(1, 'rgba(255, 90, 20, 0)');
  c.fillStyle = glow;
  c.fillRect(x - glowRadius, y - size * 1.2 - glowRadius, glowRadius * 2, glowRadius * 2);
  c.restore();

  const name = FIRE_FRAMES[Math.floor(time * FIRE_FPS + hash(seed) * FIRE_FRAMES.length) % FIRE_FRAMES.length];
  const scale = (size * FLAME_HEIGHT) / spriteTop(name);
  sprite(c, sheet, name, x, y, scale, hash(seed * 7.7) > 0.5);
};

const drawTargetFires = (c: CanvasRenderingContext2D, s: Battle, t: Target, index: number, sheet: HTMLImageElement) => {
  const heat = burn(s, t);
  if (heat <= 0) return;
  const scale = t.kind === 'center' ? 1.3 : t.kind === 'tower' ? 0.9 : 1;
  firePoints(t).forEach((p, i) => {
    const seed = index * 3.1 + i * 1.7 + 1;
    drawFlame(c, sheet, p.x, p.y, (6 + 6 * heat) * scale * (0.75 + 0.45 * hash(seed * 4.1)), s.time, seed);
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

export const hash = (n: number) => {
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

const BLOOM = { snap: 0.06, hold: 0.3, fade: 1.1, reach: 1.75, rays: 16, rayLife: 0.28, ringLife: 0.75, tongues: 14 };

/** A thin additive ray from the blast's heart, the light that spikes out in the game's first frames. */
const ray = (c: CanvasRenderingContext2D, x: number, y: number, angle: number, length: number, width: number, alpha: number) => {
  const tip = { x: x + Math.cos(angle) * length, y: y + Math.sin(angle) * length * 0.8 };
  const gradient = c.createLinearGradient(x, y, tip.x, tip.y);
  gradient.addColorStop(0, `rgba(255, 255, 235, ${alpha})`);
  gradient.addColorStop(1, 'rgba(255, 220, 140, 0)');
  c.fillStyle = gradient;
  c.beginPath();
  c.moveTo(x + Math.cos(angle + Math.PI / 2) * width, y + Math.sin(angle + Math.PI / 2) * width);
  c.lineTo(tip.x, tip.y);
  c.lineTo(x + Math.cos(angle - Math.PI / 2) * width, y + Math.sin(angle - Math.PI / 2) * width);
  c.closePath();
  c.fill();
};

/** Fire licking up round the footprint: a hot ring on the ground and a crown of flame tongues. */
const drawGroundFire = (c: CanvasRenderingContext2D, b: Blast, life: number) => {
  const rx = b.size * (0.85 + 0.35 * (1 - life));
  const ry = rx * 0.45;
  c.save();
  c.translate(b.x, b.ground);
  c.scale(1, ry / rx);
  const ring = c.createRadialGradient(0, 0, rx * 0.35, 0, 0, rx);
  ring.addColorStop(0, `rgba(255, 210, 120, ${0.35 * life})`);
  ring.addColorStop(0.75, `rgba(255, 128, 34, ${0.85 * life})`);
  ring.addColorStop(1, 'rgba(255, 90, 20, 0)');
  c.fillStyle = ring;
  c.beginPath();
  c.arc(0, 0, rx, 0, Math.PI * 2);
  c.fill();
  c.restore();
  for (let i = 0; i < BLOOM.tongues; i++) {
    const angle = b.seed + (i / BLOOM.tongues) * Math.PI * 2;
    const x = b.x + Math.cos(angle) * rx * 0.88;
    const y = b.ground + Math.sin(angle) * ry * 0.88;
    const tall = b.size * (0.22 + 0.25 * hash(b.seed + i * 5.3)) * life;
    const wide = b.size * 0.07;
    const flame = c.createLinearGradient(0, y, 0, y - tall);
    flame.addColorStop(0, `rgba(255, 236, 160, ${life})`);
    flame.addColorStop(0.5, `rgba(255, 150, 40, ${0.85 * life})`);
    flame.addColorStop(1, 'rgba(230, 70, 20, 0)');
    c.fillStyle = flame;
    c.beginPath();
    c.moveTo(x - wide, y);
    c.quadraticCurveTo(x - wide * 0.6, y - tall * 0.55, x + wide * 0.3 * Math.sin(angle * 3), y - tall);
    c.quadraticCurveTo(x + wide * 0.6, y - tall * 0.55, x + wide, y);
    c.closePath();
    c.fill();
  }
};

/**
 * The game's building blast: a white-hot bloom that swallows the building in a frame, thin rays and
 * a ring of ground fire round its footprint, then a big yellow glow that cools to an orange haze.
 */
const drawBlast = (c: CanvasRenderingContext2D, b: Blast) => {
  const t = b.age;
  const grow = 1 - Math.exp(-t * 5.5);
  const dustAlpha = 0.45 * clamp01(1 - t / BLAST_SECONDS) * clamp01(t * 6);
  const dustX = b.size * (0.8 + 1.4 * grow);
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

  c.save();
  c.globalCompositeOperation = 'lighter';
  const ringLife = clamp01(1 - t / BLOOM.ringLife);
  if (ringLife > 0) drawGroundFire(c, b, ringLife);
  const strength = t < BLOOM.hold ? 1 : clamp01(1 - (t - BLOOM.hold) / BLOOM.fade);
  const white = clamp01(1 - t / 0.4);
  const reach = b.size * BLOOM.reach * (0.65 + 0.35 * clamp01(t / BLOOM.snap)) * (1 + 0.2 * grow);
  const cy = b.y + (b.ground - b.y) * 0.35;
  const g = Math.round(200 + 55 * white);
  const bl = Math.round(90 + 150 * white);
  const bloom = c.createRadialGradient(b.x, cy, 0, b.x, cy, reach);
  bloom.addColorStop(0, `rgba(255, 255, ${Math.round(200 + 50 * white)}, ${strength})`);
  bloom.addColorStop(0.3, `rgba(255, ${g}, ${bl}, ${0.85 * strength})`);
  bloom.addColorStop(0.62, `rgba(255, ${Math.round(150 + 60 * white)}, 60, ${0.45 * strength})`);
  bloom.addColorStop(1, 'rgba(255, 120, 30, 0)');
  c.fillStyle = bloom;
  c.beginPath();
  c.arc(b.x, cy, reach, 0, Math.PI * 2);
  c.fill();
  if (t < BLOOM.rayLife) {
    const fade = 1 - t / BLOOM.rayLife;
    for (let i = 0; i < BLOOM.rays; i++) {
      const angle = b.seed * 1.3 + (i / BLOOM.rays) * Math.PI * 2 + hash(b.seed + i) * 0.3;
      const length = reach * (0.9 + 0.6 * hash(b.seed * 2 + i * 1.9));
      ray(c, b.x, cy, angle, length, b.size * 0.035, 0.8 * fade);
    }
  }
  c.restore();
  if (t < 0.12) {
    const core = 1 - t / 0.12;
    puff(c, b.x, cy, b.size * 1.1, [
      [0, `rgba(255, 255, 248, ${core})`],
      [0.55, `rgba(255, 250, 220, ${0.85 * core})`],
      [1, 'rgba(255, 240, 190, 0)'],
    ]);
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

const WALL_PIECES_ON_STAGE = WALL_PIECES.map((p) => ({ sprite: p.sprite, x: p.x * PLATE_SCALE, y: p.y * PLATE_SCALE, tower: p.tower }));

const segmentDistance = (p: { x: number; y: number }, w: WallSection) => {
  const dx = w.b.x - w.a.x;
  const dy = w.b.y - w.a.y;
  const t = clamp01(((p.x - w.a.x) * dx + (p.y - w.a.y) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(p.x - (w.a.x + dx * t), p.y - (w.a.y + dy * t));
};

/** The wall section each drawn wall piece belongs to, so a breach takes its pieces down with it. */
const pieceSections = new WeakMap<readonly WallSection[], (WallSection | undefined)[]>();
const sectionsOf = (walls: readonly WallSection[]) => {
  let sections = pieceSections.get(walls);
  if (!sections) {
    const plain = walls.filter((w) => !w.tower);
    sections = WALL_PIECES_ON_STAGE.map((p) =>
      p.tower
        ? walls.find((w) => w.tower === p.tower)
        : plain.reduce<WallSection | undefined>((best, w) => (!best || segmentDistance(p, w) < segmentDistance(p, best) ? w : best), undefined),
    );
    pieceSections.set(walls, sections);
  }
  return sections;
};

/** Within this distance of a wall line, a troop is drawn strictly behind or in front of the wall's pieces. */
const WALL_NEAR = 60;
/** How far a wall piece can reach past the wall line where a troop stands, in depth. */
const WALL_DEPTH = TILE.height * PLATE_SCALE * 0.5 + 16;

/**
 * Depth to sort a troop by. Wall pieces sort by their own middle, so next to a wall the troop's feet
 * alone can land it on the wrong side of a piece; there it is pushed clear of the wall line instead.
 */
const unitDepth = (u: Unit) => {
  let lo = -Infinity;
  let hi = Infinity;
  for (let i = 0; i < WALL_LINE.length - 1; i++) {
    if (WALL_TOWERS[i]) continue;
    const a = WALL_LINE[i];
    const b = WALL_LINE[i + 1];
    if (u.x < Math.min(a.x, b.x) || u.x > Math.max(a.x, b.x)) continue;
    const line = a.y + ((b.y - a.y) * (u.x - a.x)) / (b.x - a.x || 1);
    const gap = line - u.y;
    if (Math.abs(gap) > WALL_NEAR) continue;
    if (gap > 0) hi = Math.min(hi, line - WALL_DEPTH);
    else lo = Math.max(lo, line + WALL_DEPTH);
  }
  return lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, u.y));
};

/** The tower's crossbowman, drawn at the troops' scale so he reads as one of them. */
const GUARD_SCALE = 1.5;

/** He keeps watch over the meadow, then turns and looses at whoever his tower last shot at. */
const drawGuard = (c: CanvasRenderingContext2D, s: Battle, t: Target, sheet: HTMLImageElement) => {
  const at = towerGuard(t);
  const since = s.time - t.shotAt;
  const dx = t.aim ? t.aim.x - at.x : -1;
  const dy = t.aim ? t.aim.y - at.y : 1;
  const slope = Math.atan2(dy, Math.abs(dx));
  const heading = slope < -0.3 ? 'ne' : slope > 0.3 ? 'se' : 'e';
  const attack = GUARD_CLIPS[`attack_${heading}`];
  const shooting = t.shotAt >= 0 && attack && since < attack.frames.length / attack.fps;
  const clip = shooting ? attack : (GUARD_CLIPS[`idle_${heading}`] ?? GUARD_CLIPS.idle_se);
  const frame = clip.frames[Math.floor((shooting ? since : s.time) * clip.fps) % clip.frames.length];
  sprite(c, sheet, frame, at.x, at.y, GUARD_SCALE, dx < 0);
};

type SceneItem = { depth: number; draw: () => void };

/** Buildings, wall pieces and troops in one pass, farthest first, so each stands in front of what is behind it. */
export const drawScene = (c: CanvasRenderingContext2D, s: Battle, art: BattleArt) => {
  const sheet = art.base;
  if (!sheet) return;
  const items: SceneItem[] = [];
  s.targets.forEach((t, index) => {
    const standing = t.destroyedAt === null ? 1 : 1 - (s.time - t.destroyedAt) / RUBBLE_FADE;
    if (standing <= 0 && burn(s, t) <= 0) return;
    items.push({
      depth: t.anchor.y,
      draw: () => {
        if (standing > 0) {
          c.globalAlpha = standing;
          sprite(c, sheet, t.sprite, t.anchor.x, t.anchor.y);
          if (t.kind === 'tower') drawGuard(c, s, t, sheet);
          c.globalAlpha = 1;
        }
        drawTargetFires(c, s, t, index, sheet);
      },
    });
  });
  const sections = sectionsOf(s.walls);
  WALL_PIECES_ON_STAGE.forEach((p, i) => {
    const w = sections[i];
    if (w && isOpen(s, w)) return;
    const tower = p.tower ? s.targets.find((t) => t.key === p.tower) : undefined;
    items.push({ depth: tower ? tower.anchor.y - 0.5 : p.y, draw: () => sprite(c, sheet, p.sprite, p.x, p.y) });
  });
  for (const u of s.units) items.push({ depth: unitDepth(u), draw: () => drawUnit(c, s, u, sheet) });
  items.sort((a, b) => a.depth - b.depth).forEach((item) => item.draw());
};

export const drawShots = (c: CanvasRenderingContext2D, s: Battle) => s.shots.forEach((shot) => drawShot(c, shot));

/** Loot arcs from the building into the counters in the corner. */
export const drawLoot = (c: CanvasRenderingContext2D, s: Battle, art: BattleArt) => {
  for (const l of s.loot) {
    const t = Math.min(1, l.age / LOOT_FLIGHT);
    const ease = t * t * (3 - 2 * t);
    const goal = lootIcon(s, l.kind);
    const from = toScreen(s, l);
    const x = from.x + (goal.x - from.x) * ease;
    const y = from.y + (goal.y - from.y) * ease - 70 * Math.sin(Math.PI * t);
    const size = 22 - 6 * t;
    const image = l.kind === 'gold' ? art.icons.gold : art.icons.food;
    if (image) c.drawImage(image, x - size / 2, y - size / 2, size, size);
  }
};
