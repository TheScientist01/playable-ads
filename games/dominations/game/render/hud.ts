import { roundRectPath } from '../../../../runtime/canvas-text';
import { drawHintRibbon, drawTapHint } from '../../../../runtime/tutorial-hand';
import { BANNER, BANNER_ORDER, ENEMY, ROUND_SECONDS, STAGE, UNIT_KINDS } from '../config';
import {
  availableLoot,
  badgeLanding,
  bannerHold,
  cardRect,
  destruction,
  endButton,
  hintPoint,
  hudLeft,
  introVisible,
  showHint,
  trayTop,
  type Banner,
  type Battle,
} from '../session';

import {
  BADGE_ICON,
  CREAM,
  drawIcon,
  formatNumber,
  INK,
  LABEL_GOLD,
  SERIF,
  text,
  VICTORY_ICON,
  type BattleArt,
  type BattleCopy,
  type RenderInput,
} from './art';
import { hash } from './world';

import type { Point } from '../../../../runtime/types';

const LOOT_CAPACITY = { gold: 16000, food: 11000 };

const meter = (c: CanvasRenderingContext2D, x: number, y: number, w: number, share: number, top: string, bottom: string) => {
  roundRectPath(c, x - 2, y - 2, w + 4, 10, 5);
  c.fillStyle = 'rgba(16, 10, 6, 0.85)';
  c.fill();
  const fill = Math.max(0, Math.min(1, share)) * w;
  if (fill < 1) return;
  const gradient = c.createLinearGradient(0, y, 0, y + 6);
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom);
  roundRectPath(c, x, y, fill, 6, 3);
  c.fillStyle = gradient;
  c.fill();
};

const icon = (c: CanvasRenderingContext2D, image: HTMLImageElement | undefined, x: number, y: number, size: number) => {
  if (image) c.drawImage(image, x - size / 2, y - size / 2, size, size);
};

const drawResources = (c: CanvasRenderingContext2D, s: Battle, { art }: RenderInput) => {
  const x = hudLeft(s);
  icon(c, art.icons.gold, x + 18, 30, 38);
  text(c, formatNumber(s.shownGold), x + 42, 24, { size: 21 });
  meter(c, x + 42, 39, 104, s.shownGold / LOOT_CAPACITY.gold, '#fff07a', '#d9a514');
  icon(c, art.icons.food, x + 18, 72, 38);
  text(c, formatNumber(s.shownFood), x + 42, 66, { size: 21 });
  meter(c, x + 42, 81, 104, s.shownFood / LOOT_CAPACITY.food, '#ffbd73', '#d8641c');
};

/** Red "End Battle" until the Town Center falls; then, as in the game, a green "Return Home". */
const BUTTON = {
  end: { top: '#f0663a', middle: '#cf3420', bottom: '#9c1d12', edge: '#4a0c05' },
  home: { top: '#8fdc4a', middle: '#4fa82a', bottom: '#2f7418', edge: '#163a08' },
};

const drawEndButton = (c: CanvasRenderingContext2D, s: Battle, { copy }: RenderInput) => {
  const { x, y, w, h } = endButton(s);
  const home = s.centerDownAt !== null;
  const colors = home ? BUTTON.home : BUTTON.end;
  roundRectPath(c, x, y + 2, w, h, 7);
  c.fillStyle = 'rgba(30, 6, 2, 0.6)';
  c.fill();
  const gradient = c.createLinearGradient(0, y, 0, y + h);
  gradient.addColorStop(0, colors.top);
  gradient.addColorStop(0.5, colors.middle);
  gradient.addColorStop(1, colors.bottom);
  roundRectPath(c, x, y, w, h, 7);
  c.fillStyle = gradient;
  c.fill();
  c.strokeStyle = colors.edge;
  c.lineWidth = 2;
  c.stroke();
  roundRectPath(c, x + 4, y + 3, w - 8, h * 0.36, 5);
  c.fillStyle = 'rgba(255, 210, 170, 0.28)';
  c.fill();
  text(c, home ? copy.returnHome : copy.endBattle, x + w / 2, y + h / 2 + 1, { size: 18, align: 'center', maxWidth: w - 14 });
};

const clock = (seconds: number) => {
  const left = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(left / 60)}m ${String(left % 60).padStart(2, '0')}s`;
};

const drawTimer = (c: CanvasRenderingContext2D, s: Battle, { copy }: RenderInput) => {
  const x = hudLeft(s) + 2;
  text(c, copy.timeRemaining, x, 156, { size: 15, italic: true, fill: LABEL_GOLD });
  text(c, clock(ROUND_SECONDS - s.elapsed), x, 180, { size: 22 });
};

const drawEnemy = (c: CanvasRenderingContext2D, s: Battle, { art, copy }: RenderInput) => {
  const right = STAGE.width - 12;
  const levelX = right - 13;
  c.save();
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 ? 7 : 15;
    c.lineTo(levelX + Math.cos(angle) * radius, 26 + Math.sin(angle) * radius);
  }
  c.closePath();
  c.fillStyle = '#3d86d8';
  c.strokeStyle = INK;
  c.lineWidth = 2.5;
  c.stroke();
  c.fill();
  c.restore();
  text(c, String(ENEMY.level), levelX, 27, { size: 12, align: 'center' });
  text(c, ENEMY.name, right - 32, 26, { size: 20, align: 'right' });
  text(c, ENEMY.nation, right, 50, { size: 14, italic: true, align: 'right', fill: LABEL_GOLD });
  const loot = availableLoot(s);
  text(c, copy.availableLoot, right, 80, { size: 15, italic: true, align: 'right', fill: LABEL_GOLD });
  text(c, formatNumber(loot.gold), right - 30, 105, { size: 19, align: 'right' });
  icon(c, art.icons.gold, right - 12, 105, 26);
  text(c, formatNumber(loot.food), right - 30, 133, { size: 19, align: 'right' });
  icon(c, art.icons.food, right - 12, 133, 26);
};

const BADGE_SLOT = { x: 16, gap: 31, y: 98, size: 30 };

/** Earned badges in the order they were won, which is the order their medals land, filling slots from the left. */
const earnedOrder = (s: Battle) =>
  [0, 1, 2, 3, 4]
    .filter((index) => s.badges[index] !== null)
    .sort((a, b) => (s.badges[a] ?? 0) - (s.badges[b] ?? 0) || BANNER_ORDER.indexOf(a) - BANNER_ORDER.indexOf(b));

const slotPoint = (s: Battle, slot: number): Point => ({
  x: hudLeft(s) + BADGE_SLOT.x + slot * BADGE_SLOT.gap,
  y: trayTop(s) + BADGE_SLOT.y,
});

const LANDING_FLASH = 0.35;

const drawDestruction = (c: CanvasRenderingContext2D, s: Battle, { art, copy }: RenderInput) => {
  const top = trayTop(s);
  const gold = c.createLinearGradient(0, top + 20, 0, top + 54);
  gold.addColorStop(0, '#fff3b0');
  gold.addColorStop(1, '#e2a628');
  const x = hudLeft(s);
  text(c, `${destruction(s)}%`, x + 2, top + 38, { size: 36, fill: gold });
  text(c, copy.destruction, x + 2, top + 68, { size: 15, italic: true, fill: LABEL_GOLD });
  for (let slot = 0; slot < 5; slot++) {
    const p = slotPoint(s, slot);
    drawIcon(c, art.victoryIcons, VICTORY_ICON.empty, p.x, p.y, BADGE_SLOT.size * 0.9);
  }
  earnedOrder(s).forEach((badge, slot) => {
    const landed = badgeLanding(s, badge);
    if (landed === null || s.time < landed) return;
    const age = s.time - landed;
    const p = slotPoint(s, slot);
    const flash = clamp01(1 - age / LANDING_FLASH);
    if (flash > 0) glow(c, p.x, p.y, BADGE_SLOT.size * (0.8 + flash), flash);
    drawIcon(c, art.victoryIcons, BADGE_ICON[badge], p.x, p.y, BADGE_SLOT.size * (1 + 0.5 * flash));
  });
};

const drawCards = (c: CanvasRenderingContext2D, s: Battle, { art }: RenderInput) => {
  for (const kind of UNIT_KINDS) {
    const r = cardRect(s, kind);
    const image = art.cards[kind];
    const selected = s.selected === kind && s.stock[kind] > 0;
    const lift = selected ? -6 : 0;
    c.save();
    c.translate(0, lift);
    if (selected) {
      c.shadowColor = '#7ff6ff';
      c.shadowBlur = 18;
      roundRectPath(c, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 9);
      c.fillStyle = '#9ff8ff';
      c.fill();
      c.shadowBlur = 0;
    }
    roundRectPath(c, r.x, r.y, r.w, r.h, 7);
    c.fillStyle = '#5a2216';
    c.fill();
    c.save();
    roundRectPath(c, r.x, r.y, r.w, r.h, 7);
    c.clip();
    if (image) c.drawImage(image, r.x, r.y, r.w, r.h);
    if (s.stock[kind] <= 0) {
      c.fillStyle = 'rgba(20, 16, 14, 0.62)';
      c.fillRect(r.x, r.y, r.w, r.h);
    }
    c.restore();
    roundRectPath(c, r.x, r.y, r.w, r.h, 7);
    c.lineWidth = 2.5;
    c.strokeStyle = selected ? '#e9feff' : '#1e0b05';
    c.stroke();
    text(c, String(s.stock[kind]), r.x + r.w - 8, r.y + r.h - 18, { size: 26, align: 'right' });
    c.restore();
  }
};

const SHADE_DEPTH = 140;

const drawTopShade = (c: CanvasRenderingContext2D, s: Battle) => {
  const gradient = c.createLinearGradient(0, s.view.top, 0, SHADE_DEPTH);
  gradient.addColorStop(0, 'rgba(10, 8, 6, 0.4)');
  gradient.addColorStop(1, 'rgba(10, 8, 6, 0)');
  c.fillStyle = gradient;
  c.fillRect(s.view.left, s.view.top, s.view.right - s.view.left, SHADE_DEPTH - s.view.top);
};

export const HINT_STYLE = {
  fontFamily: SERIF,
  size: 21,
  maxWidth: 380,
  height: 46,
  ribbon: 'rgba(20, 12, 6, 0.78)',
  text: CREAM,
  outline: INK,
  outlineWidth: 4,
};

const drawHint = (c: CanvasRenderingContext2D, s: Battle, { copy }: RenderInput) => {
  if (!showHint(s) || s.banners.some((b) => s.time >= b.at && s.time < b.at + bannerHold(b))) return;
  const point = hintPoint(s);
  const ribbonX = Math.max(HINT_STYLE.maxWidth / 2 + 10, Math.min(STAGE.width - HINT_STYLE.maxWidth / 2 - 10, point.x));
  if (!introVisible(s)) drawHintRibbon(c, s.deploys ? copy.hintMore : copy.hintDeploy, { x: ribbonX, y: point.y - 92 }, HINT_STYLE);
  drawTapHint(c, point, s.time);
};

export const drawHud = (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  drawTopShade(c, s);
  drawResources(c, s, input);
  drawEndButton(c, s, input);
  drawTimer(c, s, input);
  drawEnemy(c, s, input);
  drawDestruction(c, s, input);
  drawCards(c, s, input);
  drawHint(c, s, input);
};

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const easeOutBack = (t: number) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** A white-gold bloom, the light the game's medals pop out of. */
const glow = (c: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number) => {
  const gradient = c.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, `rgba(255, 255, 240, ${alpha})`);
  gradient.addColorStop(0.35, `rgba(255, 226, 130, ${alpha * 0.7})`);
  gradient.addColorStop(1, 'rgba(255, 190, 60, 0)');
  c.fillStyle = gradient;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
};

/** A four-pointed glint, the gold glitter that rains around a new medal. */
const glint = (c: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number) => {
  c.globalAlpha = alpha;
  c.fillStyle = '#fff6c4';
  c.beginPath();
  for (let k = 0; k < 8; k++) {
    const angle = (k * Math.PI) / 4;
    const reach = k % 2 ? r * 0.28 : r;
    c.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
  }
  c.closePath();
  c.fill();
  c.globalAlpha = alpha * 0.8;
  c.fillStyle = '#ffd34a';
  c.beginPath();
  c.arc(x, y, r * 0.3, 0, Math.PI * 2);
  c.fill();
};

const BAND = { height: 28, line: 21, size: 18, fade: 0.12, out: 0.2 };
const MEDAL = { size: 74, gap: 68, pop: 0.45, glitter: 18, glitterSeconds: 1.5 };
const BADGE_LABEL = ['starCenter', 'starQuick', 'star50', 'star75', 'star100'] as const;

const bandY = (s: Battle) => Math.min(STAGE.height * 0.66, trayTop(s) - 22);

/** The game's banner: a dark strip across the screen for the last line, the lines above it over a softer shade. */
const drawBand = (c: CanvasRenderingContext2D, s: Battle, lines: string[]) => {
  const { left, right } = s.view;
  const y = bandY(s);
  const top = y - BAND.height / 2;
  if (lines.length > 1) {
    const reach = (lines.length - 1) * BAND.line + 10;
    const shade = c.createLinearGradient(0, top - reach, 0, top);
    shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    shade.addColorStop(1, 'rgba(0, 0, 0, 0.32)');
    c.fillStyle = shade;
    c.fillRect(left, top - reach, right - left, reach);
  }
  c.fillStyle = 'rgba(0, 0, 0, 0.58)';
  c.fillRect(left, top, right - left, BAND.height);
  lines.forEach((line, i) => {
    const lineY = y - (lines.length - 1 - i) * BAND.line - (i < lines.length - 1 ? 4 : 0);
    text(c, line, STAGE.width / 2, lineY, { size: BAND.size, fill: '#ffffff', stroke: 0.12, align: 'center', maxWidth: 640 });
  });
};

const bannerLines = (banner: Banner, copy: BattleCopy) =>
  banner.kind === 'gold'
    ? [copy.bannerGold]
    : [
        ...banner.badges.map((badge) => copy[BADGE_LABEL[badge]]),
        ...(banner.badges.includes(0) ? [copy.bannerTreaty.replace('{name}', ENEMY.name)] : []),
      ];

/** Each medal pops out of the blast in a burst of light, settles above the banner's lines, then flies down to its badge slot. */
const drawMedals = (c: CanvasRenderingContext2D, s: Battle, banner: Extract<Banner, { kind: 'stars' }>, art: BattleArt) => {
  const age = s.time - banner.at;
  const order = earnedOrder(s);
  const lines = banner.badges.length + (banner.badges.includes(0) ? 1 : 0);
  const ceiling = bandY(s) - BAND.height / 2 - (lines - 1) * BAND.line - MEDAL.size / 2 - 8;
  banner.badges.forEach((badge, i) => {
    const spread = (i - (banner.badges.length - 1) / 2) * MEDAL.gap;
    const home = { x: STAGE.width / 2 + spread, y: Math.max(s.view.top + 60, ceiling) };
    let { x, y } = home;
    let size = MEDAL.size;
    if (age < MEDAL.pop) {
      const t = age / MEDAL.pop;
      x = lerp(banner.from.x, home.x, 1 - Math.pow(1 - t, 3));
      y = lerp(banner.from.y, home.y, 1 - Math.pow(1 - t, 3));
      size *= Math.max(0, easeOutBack(t));
    } else if (age < BANNER.stars) {
      y += Math.sin((age - MEDAL.pop) * 3.2 + i) * 2;
    } else {
      const t = (age - BANNER.stars) / BANNER.flight;
      const slot = slotPoint(s, Math.max(0, order.indexOf(badge)));
      x = lerp(home.x, slot.x, t * t);
      y = lerp(home.y, slot.y, t * t) - Math.sin(Math.PI * t) * 36;
      size = lerp(MEDAL.size, BADGE_SLOT.size, t * t);
    }
    c.save();
    glow(c, x, y, size * (1.6 - 0.6 * clamp01(age / 0.6)), 0.25 + 0.7 * clamp01(1 - age / 0.6));
    for (let k = 0; k < MEDAL.glitter; k++) {
      const life = (age - (k % 3) * 0.12) / MEDAL.glitterSeconds;
      if (life < 0 || life > 1) continue;
      const angle = hash(badge * 31 + k * 7.3) * Math.PI * 2;
      const reach = MEDAL.size * (0.3 + 1.1 * hash(k * 3.9 + badge)) * (1 - Math.pow(1 - life, 2));
      const gx = home.x + Math.cos(angle) * reach;
      const gy = home.y + Math.sin(angle) * reach * 0.8 + life * life * 40;
      glint(c, gx, gy, 3 + 4 * hash(k * 1.7), (1 - life) * (0.6 + 0.4 * Math.sin(age * 22 + k)));
    }
    c.globalAlpha = 1;
    drawIcon(c, art.victoryIcons, BADGE_ICON[badge], x, y, size);
    if (age > MEDAL.pop && age < BANNER.stars) {
      const cycle = ((age - MEDAL.pop) * 0.9 + i * 0.37) % 1;
      const angle = hash(Math.floor((age - MEDAL.pop) * 0.9) + badge * 13) * Math.PI * 2;
      glint(c, x + Math.cos(angle) * size * 0.34, y + Math.sin(angle) * size * 0.3, 7 * Math.sin(Math.PI * cycle), Math.sin(Math.PI * cycle));
    }
    c.restore();
  });
};

/** Mid-raid banners: the stars a blast just earned (with the Peace Treaty line when the Town Center falls) and the gold bonus. */
export const drawBanners = (c: CanvasRenderingContext2D, s: Battle, { art, copy }: RenderInput) => {
  for (const banner of s.banners) {
    const age = s.time - banner.at;
    const hold = bannerHold(banner);
    if (age < 0 || age > hold + BANNER.flight) continue;
    if (age < hold) {
      c.save();
      c.globalAlpha = clamp01(age / BAND.fade) * clamp01((hold - age) / BAND.out);
      drawBand(c, s, bannerLines(banner, copy));
      c.restore();
    }
    if (banner.kind === 'stars') drawMedals(c, s, banner, art);
  }
};
