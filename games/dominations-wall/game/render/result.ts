import { drawTapHint } from '../../../../runtime/tutorial-hand';
import { RESULT_REVEAL, REWARD_CROWNS, STAGE, STAR_DROP, VICTORY_STARS } from '../config';
import { homesSaved, isPortrait, stonesLaid, type Battle } from '../session';
import { CLIPS, FRAMES, MEDAL_SLOTS, TOWN, WALL_SPRITES } from '../wall-art';

import { clamp01, drawGameButton, easeOutBack, formatNumber, ftueHand, icon, piece, SERIF, SERIF_ITALIC, text, wrap, type RenderInput } from './art';

type Column = { x: number; title: number; stats: number; labels: number; loot: number; login: number; note: number };
type Sign = { x: number; medalY: number; ribbonY: number; medal: number; ribbon: number };
type Box = { x: number; y: number; w: number; h: number };
/** The rewards row: each icon's height, the space between icon and number, and between rewards. */
const LOOT = { icon: 38, size: 28, pad: 8, gap: 30 };
/** The three feats across the column: what each is drawn with, and where. */
const STATS = [
  { dx: -150, sprite: WALL_SPRITES.c, width: 46 },
  { dx: 0, sprite: 'raider', width: 0 },
  { dx: 150, sprite: TOWN[0].sprite, width: 92 },
];

const goldFill = (c: CanvasRenderingContext2D, top: number, bottom: number) => {
  const g = c.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, '#fff3c0');
  g.addColorStop(0.5, '#f1c75a');
  g.addColorStop(1, '#b8801e');
  return g;
};

/** How tall the upright end card stands, from the medal's top to the button's bottom. */
const PORTRAIT_HEIGHT = 724;
/** The ribbon's front band, from the ribbon's middle: the text sits on its middle, clear of the curls. */
const BAND = { y: 36, width: 176 };

/**
 * Where everything stands (stage px). Landscape: the victory sign on the left, the feats, the loot and
 * the pitch in a column on the right. On an upright phone: one column down the middle.
 */
const layout = (s: Battle): { SIGN: Sign; COLUMN: Column; CTA: Box; LOGO: { left: number; bottom: number; size: number } } => {
  if (!isPortrait(s)) {
    return {
      SIGN: { x: 244, medalY: 184, ribbonY: 292, medal: 1.12, ribbon: 480 },
      COLUMN: { x: 712, title: 64, stats: 150, labels: 214, loot: 266, login: 322, note: 358 },
      CTA: { x: 600, y: 444, w: 230, h: 44 },
      LOGO: { left: Math.max(s.safe.left, -240) + 58, bottom: Math.min(s.safe.bottom, STAGE.height + 60), size: 170 },
    };
  }
  const x = (s.view.left + s.view.right) / 2;
  const top = Math.max(s.safe.top + 8, s.safe.top + (s.safe.bottom - s.safe.top - PORTRAIT_HEIGHT) / 2);
  return {
    SIGN: { x, medalY: top + 100, ribbonY: top + 200, medal: 1, ribbon: 480 },
    COLUMN: { x, title: top + 320, stats: top + 404, labels: top + 470, loot: top + 522, login: top + 580, note: top + 616 },
    CTA: { x: x - 115, y: top + 676, w: 230, h: 44 },
    LOGO: { left: Math.min(s.safe.right, STAGE.width + 240) - 104, bottom: s.safe.top + 90, size: 96 },
  };
};

/** The game's god rays, turning slowly behind the medal. */
const drawRays = (c: CanvasRenderingContext2D, SIGN: Sign, sheet: HTMLImageElement | undefined, time: number, strength: number) => {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const [turn, size, alpha] of [[0.2, 600, 1], [-0.13, 500, 0.85], [0.07, 420, 0.7]] as const) {
    c.save();
    c.globalAlpha = alpha * strength;
    c.translate(SIGN.x, SIGN.medalY);
    c.rotate(time * turn);
    piece(c, sheet, 'godray', 0, 0, size);
    c.restore();
  }
  c.restore();
};

const drawSparkles = (c: CanvasRenderingContext2D, SIGN: Sign, sheet: HTMLImageElement | undefined, time: number, strength: number) => {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const phase = (time * 0.9 + i * 0.37) % 1;
    const angle = i * 2.4 + Math.floor(time * 0.9 + i * 0.37) * 1.7;
    const reach = 118 + ((i * 53) % 40);
    c.globalAlpha = strength * Math.sin(Math.PI * phase);
    piece(c, sheet, 'sparkle', SIGN.x + Math.cos(angle) * reach, SIGN.medalY + Math.sin(angle) * reach * 0.8, 26 + 18 * Math.sin(Math.PI * phase));
  }
  c.restore();
};

/** Each star drops into its slot in the medal and flares as it lands. */
const drawStars = (c: CanvasRenderingContext2D, SIGN: Sign, sheet: HTMLImageElement | undefined, t: number) => {
  MEDAL_SLOTS.forEach((slot, i) => {
    const since = t - VICTORY_STARS[i];
    if (since <= 0) return;
    const drop = clamp01(since / STAR_DROP);
    const scale = 1 + 1.6 * (1 - easeOutBack(drop));
    const x = SIGN.x + slot.x * SIGN.medal;
    const y = SIGN.medalY + slot.y * SIGN.medal;
    const width = ((slot.size * 134) / 124) * SIGN.medal * scale;
    c.save();
    c.globalAlpha = clamp01(drop * 3);
    piece(c, sheet, 'star', x, y, width);
    c.restore();
    const flare = since - STAR_DROP;
    if (flare > 0 && flare < 0.45) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 1 - flare / 0.45;
      piece(c, sheet, 'starglow', x, y + 2, slot.size * SIGN.medal * (1.3 + flare * 1.6));
      c.restore();
    }
  });
};

/** The middle feat's picture: one of the horde's own soldiers. */
const RAIDER_POSE = CLIPS.soldier.idle_se?.frames[0] ?? Object.values(CLIPS.soldier)[0]?.frames[0];

/** Stones laid, raiders defeated, homes saved: each pops in with its number counting up. */
const drawStats = (c: CanvasRenderingContext2D, COLUMN: Column, s: Battle, input: RenderInput, t: number) => {
  const { art, copy } = input;
  const values = [stonesLaid(s), s.kills, homesSaved(s)];
  const labels = [copy.stones, copy.defeated, copy.homes];
  STATS.forEach((stat, i) => {
    const since = t - 0.45 - i * 0.28;
    if (since <= 0) return;
    const pop = easeOutBack(clamp01(since / 0.35));
    const x = COLUMN.x + stat.dx;
    const y = COLUMN.stats;
    c.save();
    c.translate(x, y);
    c.scale(pop, pop);
    if (stat.sprite === 'raider') {
      if (RAIDER_POSE) piece(c, art.sprites, RAIDER_POSE, -8, -4, 58);
      piece(c, art.sprites, 'blast', 18, -10, 46);
    } else if (stat.sprite === WALL_SPRITES.c) {
      // A short run of the wall itself: three joined stretches stepping down the slope, back to front.
      for (let k = -1; k <= 1; k++) piece(c, art.sprites, stat.sprite, k * stat.width * 0.42, -6 + k * stat.width * 0.3, stat.width);
    } else {
      piece(c, art.sprites, stat.sprite, 0, -6, stat.width);
    }
    c.restore();
    c.save();
    c.globalAlpha *= clamp01(since / 0.3);
    const count = Math.round(values[i] * clamp01(since / 0.6));
    text(c, formatNumber(count), x, y + 34, { size: 26, align: 'center', fill: '#ffe27a', stroke: 0.14 });
    text(c, labels[i], x, COLUMN.labels + 16, { size: 15, align: 'center', fill: '#f4ead0', stroke: 0.14, maxWidth: 140 });
    c.restore();
  });
};

/** Gold, food and crowns in one row, laid out on their final numbers so nothing shifts as they count up. */
const drawLoot = (c: CanvasRenderingContext2D, COLUMN: Column, s: Battle, input: RenderInput, t: number, count: number) => {
  const sheet = input.art.sprites;
  const rewards = [
    { icon: 'coin_icon', total: s.gold },
    { icon: 'food_icon', total: s.food },
    { icon: 'crown_icon', total: REWARD_CROWNS },
  ];
  c.save();
  c.font = `${LOOT.size}px ${SERIF}`;
  const widths = rewards.map((r) => LOOT.icon + LOOT.pad + c.measureText(formatNumber(r.total)).width);
  c.restore();
  let x = COLUMN.x - (widths.reduce((a, b) => a + b, 0) + LOOT.gap * (rewards.length - 1)) / 2;
  rewards.forEach((r, i) => {
    c.save();
    c.globalAlpha = clamp01((t - 1.15 - i * 0.12) / 0.25);
    icon(c, sheet, r.icon, x + LOOT.icon / 2, COLUMN.loot, LOOT.icon);
    text(c, formatNumber(r.total * count), x + LOOT.icon + LOOT.pad, COLUMN.loot + 2, { size: LOOT.size, stroke: 0.12 });
    c.restore();
    x += widths[i] + LOOT.gap;
  });
};

/** The game's victory screen over the dimmed valley. */
export const drawResult = (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  const t = s.endTime - RESULT_REVEAL;
  if (t < 0) return;
  const { art, copy } = input;
  const { SIGN, COLUMN, CTA, LOGO } = layout(s);
  const v = s.view;
  const fade = clamp01(t / 0.35);
  c.save();
  c.fillStyle = `rgba(4, 8, 2, ${0.58 * fade})`;
  c.fillRect(v.left, v.top, v.right - v.left, v.bottom - v.top);

  const sheet = art.sprites;
  drawRays(c, SIGN, sheet, s.time, fade * (0.55 + 0.45 * clamp01((t - VICTORY_STARS[2] - STAR_DROP) / 0.4)));
  const ribbonIn = easeOutBack(clamp01((t - 0.12) / 0.4));
  if (ribbonIn > 0) {
    c.save();
    c.translate(SIGN.x, SIGN.ribbonY);
    c.scale(ribbonIn, ribbonIn);
    piece(c, sheet, 'ribbon', 0, 0, SIGN.ribbon);
    text(c, copy.victory, 0, BAND.y, { size: 38, align: 'center', fill: goldFill(c, BAND.y - 22, BAND.y + 22), stroke: 0.09, maxWidth: BAND.width });
    c.restore();
  }
  const medalIn = easeOutBack(clamp01(t / 0.45));
  c.save();
  c.globalAlpha = fade;
  c.translate(SIGN.x, SIGN.medalY);
  c.scale(medalIn, medalIn);
  c.translate(-SIGN.x, -SIGN.medalY);
  const medal = FRAMES.medal;
  if (medal) piece(c, sheet, 'medal', SIGN.x, SIGN.medalY, medal[2] * SIGN.medal);
  c.restore();
  drawStars(c, SIGN, sheet, t);
  drawSparkles(c, SIGN, sheet, s.time, clamp01((t - VICTORY_STARS[2] - STAR_DROP) / 0.3));

  c.globalAlpha = clamp01((t - 0.3) / 0.3);
  text(c, copy.title, COLUMN.x, COLUMN.title, { size: 36, italic: true, align: 'center', fill: goldFill(c, COLUMN.title - 18, COLUMN.title + 18), stroke: 0.1, maxWidth: 420 });
  const rule = c.createLinearGradient(COLUMN.x - 150, 0, COLUMN.x + 150, 0);
  rule.addColorStop(0, 'rgba(232, 196, 110, 0)');
  rule.addColorStop(0.5, 'rgba(240, 206, 120, 0.9)');
  rule.addColorStop(1, 'rgba(232, 196, 110, 0)');
  c.fillStyle = rule;
  c.fillRect(COLUMN.x - 150, COLUMN.title + 24, 300, 2);
  c.globalAlpha = 1;
  drawStats(c, COLUMN, s, input, t);
  drawLoot(c, COLUMN, s, input, t, clamp01((t - 1.2) / 0.9));

  c.globalAlpha = clamp01((t - 1.4) / 0.3);
  text(c, copy.loginToSave, COLUMN.x, COLUMN.login, { size: 32, italic: true, align: 'center', fill: goldFill(c, COLUMN.login - 16, COLUMN.login + 16), stroke: 0.1 });
  c.font = `20px ${SERIF_ITALIC}`;
  wrap(c, copy.loginNote, 340).forEach((line, i) => {
    text(c, line, COLUMN.x, COLUMN.note + i * 25, { size: 20, italic: true, align: 'center', fill: '#ffffff', stroke: 0.12 });
  });

  if (art.logo) {
    c.globalAlpha = fade;
    c.drawImage(art.logo, LOGO.left, LOGO.bottom - LOGO.size * 0.86, LOGO.size, LOGO.size);
  }

  const ctaIn = clamp01((t - 1.5) / 0.3);
  if (ctaIn > 0) {
    const pulse = 1 + 0.035 * Math.sin(s.time * 5);
    c.globalAlpha = ctaIn;
    c.save();
    c.translate(CTA.x + CTA.w / 2, CTA.y + CTA.h / 2);
    c.scale(pulse, pulse);
    drawGameButton(c, art.sprites, copy.cta, -CTA.w / 2, -CTA.h / 2, CTA.w, CTA.h, 24);
    c.restore();
    c.globalAlpha = 1;
    if (t > 2.1) drawTapHint(c, { x: CTA.x + CTA.w * 0.9, y: CTA.y + CTA.h * 0.62 }, s.time, 'button', ftueHand(art.sprites));
  }
  c.restore();
};
