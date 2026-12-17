import { PLATE_SCALE, RUBBLE_ATLAS, STAGE, WALL_BAND } from '../config';
import {
  BLAST_SECONDS,
  burn,
  DEBRIS_SECONDS,
  firePoints,
  isOpen,
  LOOT_FLIGHT,
  isPortrait,
  lootIcon,
  toScreen,
  toWorld,
  type Battle,
  type Blast,
  type Shot,
  type Target,
  type Trap,
  type Unit,
  type View,
  type WallSection,
} from '../session';

import { text, type BattleArt, type BattleCopy } from './art';

const SPRITE_SCALE = 0.5;
/** The rubble shows under the blast's first flash, so the building seems to vanish in it. */
const RUBBLE_FADE = 0.12;

/** Below the wall's shadow the painting's bottom band is only meadow and woods. */
const BOTTOM_STRIP = 70;

/** Painting px: a patch of the woods in its top-left corner, stamped over and over to grow a forest. */
const WOODS_PATCH = { x: 0, y: 0, w: 235, h: 150 };
/** The grown forest's tile, in painting px; stamps wrap round its edges so it repeats without seams. */
const FOREST = { w: 960, h: 600, across: 118, down: 64, jitter: 26, floor: '#2f4a1d' };
/** Portrait only: the woods over the painting's top edge fade out across this many stage px. */
const CANOPY_FADE = 46;
/** Portrait only: below the painting its last rows mirror on, then fade into the woods; painting px. */
const SKIRT = { rows: 110, solid: 40, fade: 150 };

const forests = new WeakMap<HTMLImageElement, { forest: HTMLCanvasElement; skirt: HTMLCanvasElement }>();

/** A stable pseudo-random number in [0, 1) for a stamp's place and flip. */
const noise = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

const canvas = (w: number, h: number) => {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  return el;
};

/**
 * The woods round a portrait screen's battlefield: the painting's own trees, stamped with soft edges
 * at shuffled spots and flips, and the painting's bottom rows mirrored on into them.
 */
const forestFor = (image: HTMLImageElement) => {
  const cached = forests.get(image);
  if (cached) return cached;
  const k = (image.width * PLATE_SCALE) / STAGE.width;
  const patch = canvas(WOODS_PATCH.w, WOODS_PATCH.h);
  const p = patch.getContext('2d');
  if (p) {
    p.drawImage(image, WOODS_PATCH.x * k, WOODS_PATCH.y * k, WOODS_PATCH.w * k, WOODS_PATCH.h * k, 0, 0, WOODS_PATCH.w, WOODS_PATCH.h);
    p.globalCompositeOperation = 'destination-in';
    p.translate(WOODS_PATCH.w / 2, WOODS_PATCH.h / 2);
    p.scale(1, WOODS_PATCH.h / WOODS_PATCH.w);
    const soft = p.createRadialGradient(0, 0, 0, 0, 0, WOODS_PATCH.w / 2);
    soft.addColorStop(0.5, 'rgba(0, 0, 0, 1)');
    soft.addColorStop(1, 'rgba(0, 0, 0, 0)');
    p.fillStyle = soft;
    p.fillRect(-WOODS_PATCH.w / 2, -WOODS_PATCH.w / 2, WOODS_PATCH.w, WOODS_PATCH.w);
  }
  const forest = canvas(FOREST.w, FOREST.h);
  const f = forest.getContext('2d');
  if (f) {
    f.fillStyle = FOREST.floor;
    f.fillRect(0, 0, FOREST.w, FOREST.h);
    let n = 0;
    for (let row = 0; row * FOREST.down < FOREST.h; row++) {
      for (let col = 0; col * FOREST.across < FOREST.w; col++) {
        n++;
        const x = col * FOREST.across + (row % 2) * FOREST.across * 0.5 + (noise(n) - 0.5) * 2 * FOREST.jitter;
        const y = row * FOREST.down + (noise(n + 0.5) - 0.5) * 2 * FOREST.jitter;
        const flip = noise(n + 0.25) < 0.5;
        for (const dx of [-FOREST.w, 0, FOREST.w]) {
          for (const dy of [-FOREST.h, 0, FOREST.h]) {
            f.save();
            f.translate(x + dx, y + dy);
            if (flip) f.scale(-1, 1);
            f.drawImage(patch, -WOODS_PATCH.w / 2, -WOODS_PATCH.h / 2);
            f.restore();
          }
        }
      }
    }
  }
  const rows = SKIRT.rows * k;
  const skirt = canvas(image.width, Math.ceil((SKIRT.solid + SKIRT.fade) * k));
  const g = skirt.getContext('2d');
  if (g) {
    for (let band = 0; band * rows < skirt.height; band++) {
      g.save();
      g.translate(0, band * rows + (band % 2 === 0 ? rows : 0));
      g.scale(1, band % 2 === 0 ? -1 : 1);
      g.drawImage(image, 0, image.height - rows, image.width, rows, 0, 0, image.width, rows);
      g.restore();
    }
    g.globalCompositeOperation = 'destination-in';
    const fade = g.createLinearGradient(0, SKIRT.solid * k, 0, skirt.height);
    fade.addColorStop(0, 'rgba(0, 0, 0, 1)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, skirt.width, skirt.height);
  }
  const made = { forest, skirt };
  forests.set(image, made);
  return made;
};

/** Portrait: the painting framed in woods, its base running up under the HUD and its meadow down into the trees. */
const drawFramed = (c: CanvasRenderingContext2D, image: HTMLImageElement, v: View) => {
  const { width: w, height: h } = STAGE;
  const { forest, skirt } = forestFor(image);
  const woods = c.createPattern(forest, 'repeat');
  if (woods) {
    woods.setTransform(new DOMMatrix([PLATE_SCALE, 0, 0, PLATE_SCALE, 0, 0]));
    c.fillStyle = woods;
    c.fillRect(v.left, v.top, v.right - v.left, v.bottom - v.top);
  }
  c.drawImage(image, 0, 0, w, h);
  // A pixel's overlap: the mirrored rows start with the painting's last, and no woods show at the seam.
  c.drawImage(skirt, 0, h - 1, w, (skirt.height / image.height) * h);
  if (woods) {
    c.save();
    c.fillStyle = woods;
    for (let y = 0; y < CANOPY_FADE; y += 2) {
      c.globalAlpha = 1 - y / CANOPY_FADE;
      c.fillRect(v.left, y, v.right - v.left, 2);
    }
    c.restore();
  }
};

/**
 * The painting fills the stage. Mirrored copies cover the screen past its sides and top; below,
 * its bottom band repeats back and forth so the base is never reflected under the meadow. A
 * portrait screen, which reaches far past its top and bottom, sees it framed in woods instead.
 */
export const drawBattlefield = (c: CanvasRenderingContext2D, image: HTMLImageElement | undefined, s: Battle) => {
  const { width: w, height: h } = STAGE;
  const a = toWorld(s, { x: s.view.left, y: s.view.top });
  const b = toWorld(s, { x: s.view.right, y: s.view.bottom });
  const v: View = { left: a.x, top: a.y, right: b.x, bottom: b.y };
  if (!image) {
    c.fillStyle = '#5d7a2f';
    c.fillRect(v.left, v.top, v.right - v.left, v.bottom - v.top);
    return;
  }
  if (isPortrait(s)) {
    drawFramed(c, image, v);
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

/** A fallen building's tile: the building gone, a patch of earth and wreckage where it stood. */
export const drawRubble = (c: CanvasRenderingContext2D, s: Battle, image: HTMLImageElement | undefined) => {
  if (!image) return;
  for (const t of s.targets) {
    const tile = RUBBLE_ATLAS[t.key];
    if (t.destroyedAt === null || !tile) continue;
    const [ax, ay, px, py, w, h] = tile;
    c.save();
    c.globalAlpha = Math.min(1, (s.time - t.destroyedAt) / RUBBLE_FADE);
    c.drawImage(image, ax, ay, w, h, px * PLATE_SCALE, py * PLATE_SCALE, w * PLATE_SCALE, h * PLATE_SCALE);
    c.restore();
  }
};

/** Sprung traps stay where they went off: a cluster of spikes, or caltrops strewn on the ground. */
const TRAP_PIT = { spikes: [[0, 0, 13]], caltrops: [[-9, -2, 6], [7, -3, 5.5], [0, 4, 6.5]] } as const;

/** A sprung trap leaves a black pit in churned earth: one deep hole for spikes, a scatter of small ones for caltrops. */
export const drawTraps = (c: CanvasRenderingContext2D, s: Battle) => {
  for (const trap of s.traps) {
    if (trap.firedAt === null) continue;
    const open = clamp01((s.time - trap.firedAt) / 0.1);
    const { x, y } = trap.at;
    c.save();
    c.fillStyle = 'rgba(86, 64, 36, 0.5)';
    c.beginPath();
    c.ellipse(x, y + 1, 19 * open, 9 * open, 0, 0, Math.PI * 2);
    c.fill();
    for (const [dx, dy, r] of TRAP_PIT[trap.kind]) {
      const px = x + dx;
      const py = y + dy;
      c.fillStyle = 'rgba(150, 124, 84, 0.7)';
      c.beginPath();
      c.ellipse(px, py + 1.2, (r + 2) * open, (r + 2) * 0.5 * open, 0, 0, Math.PI * 2);
      c.fill();
      const pit = c.createRadialGradient(px, py, 0, px, py, r * open + 0.01);
      pit.addColorStop(0, '#030201');
      pit.addColorStop(0.75, '#140d07');
      pit.addColorStop(1, 'rgba(30, 20, 10, 0.6)');
      c.fillStyle = pit;
      c.beginPath();
      c.ellipse(px, py, r * open, r * 0.5 * open, 0, 0, Math.PI * 2);
      c.fill();
    }
    if (trap.kind === 'spikes') {
      c.fillStyle = '#b9b2a4';
      for (let i = 0; i < 5; i++) {
        const px = x - 8 + i * 4;
        const tall = (3 + 2 * hash(i + x)) * open;
        c.beginPath();
        c.moveTo(px - 1, y + 1);
        c.lineTo(px, y + 1 - tall);
        c.lineTo(px + 1, y + 1);
        c.fill();
      }
    }
    c.restore();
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

/** Copies a plate-registered overlay onto one wall section's band, and only that band. */
const drawBand = (c: CanvasRenderingContext2D, image: HTMLImageElement, w: WallSection) => {
  const x0 = Math.max(0, Math.floor(Math.min(w.a.x, w.b.x)));
  const x1 = Math.min(STAGE.width, Math.ceil(Math.max(w.a.x, w.b.x)));
  const y0 = Math.max(0, Math.floor(Math.min(w.a.y, w.b.y) - WALL_BAND.above));
  const y1 = Math.min(STAGE.height, Math.ceil(Math.max(w.a.y, w.b.y) + WALL_BAND.below));
  if (x1 <= x0 || y1 <= y0) return;
  const k = image.width / STAGE.width;
  c.save();
  c.beginPath();
  c.moveTo(w.a.x, w.a.y - WALL_BAND.above);
  c.lineTo(w.b.x, w.b.y - WALL_BAND.above);
  c.lineTo(w.b.x, w.b.y + WALL_BAND.below);
  c.lineTo(w.a.x, w.a.y + WALL_BAND.below);
  c.closePath();
  c.clip();
  c.drawImage(image, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, x0, y0, x1 - x0, y1 - y0);
  c.restore();
};

/** Broken wall sections show the collapsed-wall overlay, clipped to the section's band. */
export const drawWallRubble = (c: CanvasRenderingContext2D, s: Battle, image: HTMLImageElement | undefined) => {
  if (!image) return;
  for (const w of s.walls) {
    if (w.tower || w.destroyedAt === null) continue;
    c.save();
    c.globalAlpha = Math.min(1, (s.time - w.destroyedAt) / 0.25);
    drawBand(c, image, w);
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

/**
 * A galloping mount from one still: the legs below the hip are two slices that tuck and swing
 * out of step, while the body above rocks and lifts on each stride.
 */
const drawMount = (c: CanvasRenderingContext2D, image: HTMLImageElement, hip: number, u: Unit, s: Battle) => {
  const { width: w, height: h } = image;
  const hipY = Math.round(h * hip);
  const top = -h + 2;
  const stride = u.moving ? s.time * GALLOP_HZ * Math.PI * 2 + u.id * 1.3 : 0;
  const recoil = Math.max(0, 1 - (s.time - u.attackAt) / 0.3);
  const lift = u.moving ? -Math.pow(Math.max(0, Math.sin(stride)), 0.8) * 8 : Math.sin(s.time * 2.4 + u.id) * 0.6;
  const pitch = u.moving ? Math.sin(stride + 0.9) * 0.09 : -recoil * 0.1;
  const sideways = w / h > 0.7;
  [0, 1].forEach((side) => {
    const phase = stride + side * Math.PI * 0.7;
    const tuck = u.moving ? (sideways ? 0.3 : 0.42) * Math.max(0, Math.sin(phase)) : 0;
    const reach = u.moving ? (sideways ? 0.55 : 0.2) * Math.cos(phase) : 0;
    const sx = side ? Math.floor(w / 2) : 0;
    const sw = side ? w - sx : Math.ceil(w / 2);
    c.save();
    c.translate(0, top + hipY + lift);
    c.transform(1, 0, reach, 1 - tuck, 0, 0);
    c.drawImage(image, sx, hipY - 1, sw, h - hipY + 1, -w / 2 + sx, -1, sw, h - hipY + 1);
    c.restore();
  });
  c.save();
  c.translate(0, top + hipY + lift);
  c.rotate(pitch);
  c.drawImage(image, 0, 0, w, hipY + 3, -w / 2, -hipY, w, hipY + 3);
  c.restore();
};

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

const drawUnit = (c: CanvasRenderingContext2D, s: Battle, u: Unit, art: BattleArt) => {
  const sprites = art.troops[u.kind];
  const sprite = sprites[u.variant % sprites.length];
  const image = sprite?.image;
  const age = s.time - u.bornAt;
  const pop = Math.min(1, age / 0.22);
  const scale = SPRITE_SCALE * (0.55 + 0.45 * pop + 0.12 * Math.sin(Math.min(1, age / 0.3) * Math.PI));
  const dying = u.diedAt === null ? 0 : Math.min(1, (s.time - u.diedAt) / 1.3);
  const mounted = image && sprite.hip !== undefined && !dying;
  const phase = s.time * 11 + u.id * 1.7;
  const bob = u.moving && !dying && !mounted ? -Math.abs(Math.sin(phase)) * 2.4 : 0;
  const strike = s.time - u.attackAt < 0.16 && !mounted ? (u.kind === 'infantry' ? 3 : -1.5) * u.facing : 0;

  if (mounted) drawHoofDust(c, s, u);
  c.save();
  c.globalAlpha = 1 - dying * dying;
  c.fillStyle = 'rgba(20, 30, 8, 0.35)';
  c.beginPath();
  c.ellipse(u.x, u.y, u.kind === 'rider' ? 13 : 8, u.kind === 'rider' ? 4.5 : 3.2, 0, 0, Math.PI * 2);
  c.fill();
  c.translate(u.x + strike, u.y + bob + dying * 4);
  if (dying) c.rotate(u.facing * dying * 1.25);
  else if (u.moving && !mounted) c.rotate(Math.sin(phase) * 0.05);
  if (image) {
    const flip = sprite.facesRight ? u.facing < 0 : u.facing > 0;
    c.scale(flip ? -scale : scale, scale);
    if (mounted) drawMount(c, image, sprite.hip ?? 1, u, s);
    else c.drawImage(image, -image.width / 2, -image.height + 2);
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

/** The fire flipbook: CGHEVEN's "Large Campfire Loop" (CC0), 6x6 frames cropped to the flame. */
const FIRE = { columns: 6, frames: 36, fps: 24, width: 68, height: 112, base: 104 } as const;

/** One looping flame, standing on (x, y), with a warm glow on what it burns. */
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

  const frame = Math.floor(time * FIRE.fps + hash(seed) * FIRE.frames) % FIRE.frames;
  const sx = (frame % FIRE.columns) * FIRE.width;
  const sy = Math.floor(frame / FIRE.columns) * FIRE.height;
  const height = size * 5;
  const k = height / FIRE.height;
  c.save();
  c.translate(x, y);
  if (hash(seed * 7.7) > 0.5) c.scale(-1, 1);
  c.drawImage(sheet, sx, sy, FIRE.width, FIRE.height, (-FIRE.width / 2) * k, -FIRE.base * k, FIRE.width * k, height);
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = 0.45;
  c.drawImage(sheet, sx, sy, FIRE.width, FIRE.height, (-FIRE.width / 2) * k, -FIRE.base * k, FIRE.width * k, height);
  c.restore();
};

export const drawFires = (c: CanvasRenderingContext2D, s: Battle, sheet: HTMLImageElement | undefined) => {
  if (!sheet) return;
  s.targets.forEach((t: Target, index) => {
    const heat = burn(s, t);
    if (heat <= 0) return;
    const scale = t.kind === 'center' ? 1.3 : t.kind === 'tower' ? 0.9 : 1;
    firePoints(t).forEach((p, i) => {
      const seed = index * 3.1 + i * 1.7 + 1;
      drawFlame(c, sheet, p.x, p.y, (6 + 6 * heat) * scale * (0.75 + 0.45 * hash(seed * 4.1)), s.time, seed);
    });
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

/** Within this distance behind a standing wall section, the wall hides a troop's lower half. */
const WALL_SHADOW = 70;

const standing = (s: Battle) => s.walls.filter((w) => !w.tower && !isOpen(s, w));

/** True when the troop stands on the far side of a standing wall, so the wall should cover it. */
const behindWall = (walls: readonly WallSection[], u: Unit) =>
  walls.some((w) => {
    const lo = Math.min(w.a.x, w.b.x) - 8;
    const hi = Math.max(w.a.x, w.b.x) + 8;
    if (u.x < lo || u.x > hi) return false;
    const t = Math.max(0, Math.min(1, (u.x - w.a.x) / (w.b.x - w.a.x || 1)));
    const gap = w.a.y + (w.b.y - w.a.y) * t - u.y;
    return gap > 0 && gap < WALL_SHADOW;
  });


/** Troops behind the wall first, then the standing wall over them, then everyone in front. */
export const drawUnits = (c: CanvasRenderingContext2D, s: Battle, art: BattleArt) => {
  const walls = standing(s);
  const ordered = [...s.units].sort((a, b) => a.y - b.y);
  const behind = ordered.filter((u) => behindWall(walls, u));
  behind.forEach((u) => drawUnit(c, s, u, art));
  const cutout = art.wallCutout;
  if (cutout) walls.filter((w) => behind.some((u) => behindWall([w], u))).forEach((w) => drawBand(c, cutout, w));
  ordered.filter((u) => !behind.includes(u)).forEach((u) => drawUnit(c, s, u, art));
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
