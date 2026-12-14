import { roundRectPath } from '../../../../runtime/canvas-text';
import { drawTapHint } from '../../../../runtime/tutorial-hand';
import { BANNER, BANNER_ORDER, ENEMY, MEDALS, ROUND_SECONDS, STAGE, UNIT_KINDS, type UnitKind } from '../config';
import {
  availableLoot,
  badgeLanding,
  bannerHold,
  cardRect,
  destruction,
  endButton,
  hasTroops,
  hintPoint,
  lootIcon,
  showHint,
  traySlot,
  trayTop,
  type Banner,
  type Battle,
} from '../session';

import {
  BADGE_ICON,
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
  roundRectPath(c, x - 1.5, y - 1.5, w + 3, 8, 4);
  c.fillStyle = 'rgba(16, 10, 6, 0.85)';
  c.fill();
  const fill = Math.max(0, Math.min(1, share)) * w;
  if (fill < 1) return;
  const gradient = c.createLinearGradient(0, y, 0, y + 5);
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom);
  roundRectPath(c, x, y, fill, 5, 2.5);
  c.fillStyle = gradient;
  c.fill();
};

const icon = (c: CanvasRenderingContext2D, image: HTMLImageElement | undefined, x: number, y: number, size: number) => {
  if (image) c.drawImage(image, x - size / 2, y - size / 2, size, size);
};

/** Gold and food side by side along the top, each with its storage bar, as in the game. */
const drawResources = (c: CanvasRenderingContext2D, s: Battle, { art }: RenderInput) => {
  for (const kind of ['gold', 'food'] as const) {
    const at = lootIcon(s, kind);
    const shown = kind === 'gold' ? s.shownGold : s.shownFood;
    icon(c, art.icons[kind], at.x, at.y, 29);
    text(c, formatNumber(shown), at.x + 18, 12, { size: 17 });
    const [top, bottom] = kind === 'gold' ? ['#fff07a', '#d9a514'] : ['#ffbd73', '#d8641c'];
    meter(c, at.x + 18, 23, 80, shown / LOOT_CAPACITY[kind], top, bottom);
  }
};

/** Red "End Battle" until the Town Center falls; then, as in the game, a green "Return Home". */
const BUTTON = {
  end: { top: '#ff7c40', middle: '#ec4a1e', bottom: '#bf2a10', edge: '#5c1405' },
  home: { top: '#a8ec5c', middle: '#62bf2e', bottom: '#3c8f1c', edge: '#1f4d0c' },
};

const drawEndButton = (c: CanvasRenderingContext2D, s: Battle, { copy }: RenderInput) => {
  const { x, y, w, h } = endButton(s);
  const home = s.centerDownAt !== null;
  const colors = home ? BUTTON.home : BUTTON.end;
  roundRectPath(c, x, y + 2, w, h, 4);
  c.fillStyle = 'rgba(0, 0, 0, 0.45)';
  c.fill();
  const gradient = c.createLinearGradient(0, y, 0, y + h);
  gradient.addColorStop(0, colors.top);
  gradient.addColorStop(0.55, colors.middle);
  gradient.addColorStop(1, colors.bottom);
  roundRectPath(c, x, y, w, h, 4);
  c.fillStyle = gradient;
  c.fill();
  c.strokeStyle = colors.edge;
  c.lineWidth = 1.5;
  c.stroke();
  roundRectPath(c, x + 2, y + 2, w - 4, h * 0.42, 3);
  c.fillStyle = 'rgba(255, 236, 210, 0.3)';
  c.fill();
  text(c, home ? copy.returnHome : copy.endBattle, x + w / 2, y + h / 2 + 1, {
    size: 15.5,
    fill: '#fffbe8',
    stroke: 0.14,
    align: 'center',
    maxWidth: w - 12,
  });
};

const clock = (seconds: number) => {
  const left = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(left / 60)}m ${left % 60}s`;
};

const drawTimer = (c: CanvasRenderingContext2D, s: Battle, { copy }: RenderInput) => {
  const button = endButton(s);
  const x = button.x + button.w / 2;
  text(c, copy.timeRemaining, x, button.y + button.h + 14, { size: 12.5, italic: true, align: 'center', fill: LABEL_GOLD });
  text(c, clock(ROUND_SECONDS - s.elapsed), x, button.y + button.h + 31, { size: 18, align: 'center' });
};

/** The defender's level: a blue star with the number in gold, tucked right of the name. */
const drawLevelStar = (c: CanvasRenderingContext2D, x: number, y: number) => {
  c.save();
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 ? 7.5 : 16;
    c.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  c.closePath();
  const fill = c.createLinearGradient(0, y - 16, 0, y + 14);
  fill.addColorStop(0, '#8fd0ff');
  fill.addColorStop(0.5, '#3d8fe6');
  fill.addColorStop(1, '#1d56b4');
  c.lineJoin = 'round';
  c.strokeStyle = INK;
  c.lineWidth = 2.5;
  c.stroke();
  c.fillStyle = fill;
  c.fill();
  c.restore();
  text(c, String(ENEMY.level), x, y + 1, { size: 13, align: 'center', fill: '#ffe14a' });
};

/** A small alliance shield beside the alliance name. */
const drawShield = (c: CanvasRenderingContext2D, x: number, y: number) => {
  c.save();
  c.beginPath();
  c.moveTo(x - 5, y - 6);
  c.lineTo(x + 5, y - 6);
  c.lineTo(x + 5, y);
  c.quadraticCurveTo(x + 4, y + 5, x, y + 7);
  c.quadraticCurveTo(x - 4, y + 5, x - 5, y);
  c.closePath();
  c.fillStyle = '#4c9a2e';
  c.strokeStyle = '#e8c45a';
  c.lineWidth = 1.5;
  c.fill();
  c.stroke();
  c.restore();
};

const ENEMY_X = STAGE.width - 12;

/** Top right, as in the game: the defender's name and level, nation and alliance, then the loot and medals at stake. */
const drawEnemy = (c: CanvasRenderingContext2D, s: Battle, { art, copy }: RenderInput) => {
  const right = ENEMY_X;
  const nameRight = right - 34;
  drawLevelStar(c, right - 15, 21);
  text(c, ENEMY.name, nameRight, 16, { size: 18, align: 'right' });
  text(c, ENEMY.nation, nameRight, 34, { size: 11.5, italic: true, align: 'right', fill: LABEL_GOLD });
  text(c, ENEMY.alliance, nameRight, 49, { size: 11.5, italic: true, align: 'right' });
  c.font = `italic 700 11.5px ${SERIF}`;
  drawShield(c, nameRight - c.measureText(ENEMY.alliance).width - 10, 49);
  const loot = availableLoot(s);
  const rows = [
    { value: formatNumber(loot.gold), draw: (y: number) => icon(c, art.icons.gold, right - 11, y, 21) },
    { value: formatNumber(loot.food), draw: (y: number) => icon(c, art.icons.food, right - 11, y, 22) },
    {
      value: String(MEDALS.base + 5 * MEDALS.perStar),
      draw: (y: number) => drawIcon(c, art.victoryIcons, VICTORY_ICON.medal, right - 11, y, 24),
    },
  ];
  text(c, copy.availableLoot, right, 73, { size: 12.5, italic: true, align: 'right', fill: LABEL_GOLD });
  rows.forEach((row, i) => {
    const y = 94 + i * 24;
    text(c, row.value, right - 26, y, { size: 17, align: 'right' });
    row.draw(y);
  });
  text(c, copy.defeatLoss, right, 169, { size: 12.5, italic: true, align: 'right', fill: LABEL_GOLD });
  text(c, `-${MEDALS.defeat}`, right - 26, 190, { size: 17, align: 'right', fill: '#ff5038' });
  drawIcon(c, art.victoryIcons, VICTORY_ICON.medal, right - 11, 190, 24);
};

const STARS_ROW = { y: 19, gap: 34, size: 29 };

/** Earned badges in the order they were won, which is the order their medals land, filling slots from the left. */
const earnedOrder = (s: Battle) =>
  [0, 1, 2, 3, 4]
    .filter((index) => s.badges[index] !== null)
    .sort((a, b) => (s.badges[a] ?? 0) - (s.badges[b] ?? 0) || BANNER_ORDER.indexOf(a) - BANNER_ORDER.indexOf(b));

const slotPoint = (slot: number): Point => ({ x: STAGE.width / 2 + (slot - 2) * STARS_ROW.gap, y: STARS_ROW.y });

const LANDING_FLASH = 0.35;

/** Top centre, as in the game: the row of five stars, "Destruction:" and the share destroyed. */
const drawDestruction = (c: CanvasRenderingContext2D, s: Battle, { art, copy }: RenderInput) => {
  for (let slot = 0; slot < 5; slot++) {
    const p = slotPoint(slot);
    drawIcon(c, art.victoryIcons, VICTORY_ICON.empty, p.x, p.y, STARS_ROW.size);
  }
  earnedOrder(s).forEach((badge, slot) => {
    const landed = badgeLanding(s, badge);
    if (landed === null || s.time < landed) return;
    const age = s.time - landed;
    const p = slotPoint(slot);
    const flash = clamp01(1 - age / LANDING_FLASH);
    if (flash > 0) glow(c, p.x, p.y, STARS_ROW.size * (0.8 + flash), flash);
    drawIcon(c, art.victoryIcons, BADGE_ICON[badge], p.x, p.y, STARS_ROW.size * (1.05 + 0.5 * flash));
  });
  text(c, copy.destruction, STAGE.width / 2, 41, { size: 12.5, italic: true, align: 'center', fill: LABEL_GOLD });
  text(c, `${destruction(s)}%`, STAGE.width / 2, 60, { size: 20, align: 'center' });
};

const CARD_RADIUS = 5;
/** Card art is a tall portrait; the game's cards are nearly square, so it shows from the head down. */
const CARD_CROP = { top: 0.04 };

const drawCard = (c: CanvasRenderingContext2D, s: Battle, kind: UnitKind, image: HTMLImageElement | undefined) => {
  const r = cardRect(s, kind);
  const selected = s.selected === kind && s.stock[kind] > 0;
  c.save();
  if (selected) {
    c.shadowColor = '#8ff4ff';
    c.shadowBlur = 12;
    roundRectPath(c, r.x - 2.5, r.y - 2.5, r.w + 5, r.h + 5, CARD_RADIUS + 2);
    c.fillStyle = '#c4f8ff';
    c.fill();
    c.shadowBlur = 0;
  }
  roundRectPath(c, r.x, r.y, r.w, r.h, CARD_RADIUS);
  c.fillStyle = '#4a3a32';
  c.fill();
  c.save();
  roundRectPath(c, r.x, r.y, r.w, r.h, CARD_RADIUS);
  c.clip();
  if (image) {
    const sh = (image.width * r.h) / r.w;
    c.drawImage(image, 0, image.height * CARD_CROP.top, image.width, sh, r.x, r.y, r.w, r.h);
  }
  const bevel = c.createLinearGradient(0, r.y, 0, r.y + r.h);
  bevel.addColorStop(0, 'rgba(255, 240, 220, 0.22)');
  bevel.addColorStop(0.12, 'rgba(255, 240, 220, 0)');
  bevel.addColorStop(0.75, 'rgba(0, 0, 0, 0)');
  bevel.addColorStop(1, 'rgba(0, 0, 0, 0.4)');
  c.fillStyle = bevel;
  c.fillRect(r.x, r.y, r.w, r.h);
  if (s.stock[kind] <= 0) {
    c.fillStyle = 'rgba(20, 16, 14, 0.62)';
    c.fillRect(r.x, r.y, r.w, r.h);
  }
  c.restore();
  roundRectPath(c, r.x, r.y, r.w, r.h, CARD_RADIUS);
  c.lineWidth = 1.5;
  c.strokeStyle = selected ? '#effdff' : '#16100c';
  c.stroke();
  text(c, String(s.stock[kind]), r.x + r.w - 5, r.y + r.h - 11, { size: 18, align: 'right', fill: '#ffe23f' });
  c.restore();
};

/** The tray runs along the bottom from the left: the troop cards, then empty slots out to the edge. */
const drawTray = (c: CanvasRenderingContext2D, s: Battle, { art }: RenderInput) => {
  const edge = Math.min(s.view.right, STAGE.width + 240) - 8;
  for (let index = UNIT_KINDS.length; ; index++) {
    const r = traySlot(s, index);
    if (r.x + r.w > edge) break;
    roundRectPath(c, r.x, r.y, r.w, r.h, CARD_RADIUS);
    c.fillStyle = 'rgba(16, 38, 36, 0.3)';
    c.fill();
    c.strokeStyle = 'rgba(176, 214, 204, 0.32)';
    c.lineWidth = 1;
    c.stroke();
  }
  for (const kind of UNIT_KINDS) drawCard(c, s, kind, art.cards[kind]);
};

const SHADE_DEPTH = 140;

const drawTopShade = (c: CanvasRenderingContext2D, s: Battle) => {
  const gradient = c.createLinearGradient(0, s.view.top, 0, SHADE_DEPTH);
  gradient.addColorStop(0, 'rgba(10, 8, 6, 0.4)');
  gradient.addColorStop(1, 'rgba(10, 8, 6, 0)');
  c.fillStyle = gradient;
  c.fillRect(s.view.left, s.view.top, s.view.right - s.view.left, SHADE_DEPTH - s.view.top);
};

const drawBottomShade = (c: CanvasRenderingContext2D, s: Battle) => {
  const top = trayTop(s) - 10;
  const bottom = Math.min(s.view.bottom, STAGE.height + 120);
  const gradient = c.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, 'rgba(10, 8, 6, 0)');
  gradient.addColorStop(1, 'rgba(10, 8, 6, 0.55)');
  c.fillStyle = gradient;
  c.fillRect(s.view.left, top, s.view.right - s.view.left, bottom - top);
};

/** The instruction under the tray: white italics, with the words between asterisks picked out in gold. */
const drawInstruction = (c: CanvasRenderingContext2D, value: string, x: number, y: number) => {
  const size = 13.5;
  const parts = value.split('*');
  c.font = `italic 700 ${size}px ${SERIF}`;
  const widths = parts.map((part) => c.measureText(part).width);
  let left = x - widths.reduce((sum, w) => sum + w, 0) / 2;
  parts.forEach((part, i) => {
    if (part) text(c, part, left, y, { size, italic: true, fill: i % 2 ? '#ffc93a' : '#ffffff', stroke: 0.14 });
    left += widths[i];
  });
};

const drawHint = (c: CanvasRenderingContext2D, s: Battle, { copy }: RenderInput) => {
  if (s.phase !== 'playing' || !hasTroops(s)) return;
  const nudge = showHint(s) && s.deploys > 0;
  drawInstruction(c, nudge ? copy.hintMore : copy.hintDeploy, STAGE.width / 2, trayTop(s) + 99);
  if (!showHint(s) || s.banners.some((b) => s.time >= b.at && s.time < b.at + bannerHold(b))) return;
  drawTapHint(c, hintPoint(s), s.time);
};

export const drawHud = (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  drawTopShade(c, s);
  drawResources(c, s, input);
  drawEndButton(c, s, input);
  drawTimer(c, s, input);
  drawEnemy(c, s, input);
  drawDestruction(c, s, input);
  drawBottomShade(c, s);
  drawTray(c, s, input);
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
      const slot = slotPoint(Math.max(0, order.indexOf(badge)));
      x = lerp(home.x, slot.x, t * t);
      y = lerp(home.y, slot.y, t * t) - Math.sin(Math.PI * t) * 36;
      size = lerp(MEDAL.size, STARS_ROW.size, t * t);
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
