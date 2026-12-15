import { roundRectPath } from '../../../../runtime/canvas-text';
import { clamp01, easeOutBack } from '../../../../runtime/easing';
import { drawTapHint } from '../../../../runtime/tutorial-hand';
import { AFTER_RALLY, ENEMY, LOOT, STAGE, type TroopKind } from '../config';
import {
  CARD_SLOTS,
  beat,
  cardRect,
  cardTop,
  clockLeft,
  counterPoint,
  endButton,
  formatClock,
  handPoint,
  hudBottom,
  hudRight,
  hudTop,
  living,
  lootShare,
  nextMatchButton,
  portrait,
  rallyCooldown,
  rallyReady,
  scoutLeft,
  scouting,
  showHand,
  sinceRally,
  stageOf,
  starRowY,
  type Battle,
  type Rect,
} from '../session';

import { baseImage, button, formatNumber, hintLine, measure, PALE, sprite, text, WHITE, type RenderInput } from './art';

import type { SpriteName } from '../atlas';

/** The whole HUD bows out as the final surge ends. */
export const hudAlpha = (s: Battle) => {
  const since = sinceRally(s);
  if (since === null) return 1;
  return 1 - clamp01((since - AFTER_RALLY.hudFade) / 0.35);
};

/** Counters roll toward the loot taken so far. */
const shown = (s: Battle) => {
  const share = lootShare(s);
  return {
    gold: LOOT.gold + LOOT.goldTaken * share,
    food: LOOT.food + LOOT.foodTaken * share,
    availableGold: LOOT.available.gold * (1 - share),
    availableFood: LOOT.available.food - (LOOT.available.food - LOOT.available.foodLeft) * share,
  };
};

const bar = (c: CanvasRenderingContext2D, x: number, y: number, w: number, share: number, top: string, bottom: string) => {
  roundRectPath(c, x - 1, y - 1, w + 2, 7, 3);
  c.fillStyle = 'rgba(12, 8, 4, 0.8)';
  c.fill();
  const g = c.createLinearGradient(0, y, 0, y + 5);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  roundRectPath(c, x, y, Math.max(2, w * share), 5, 2.5);
  c.fillStyle = g;
  c.fill();
};

/** Top left: gold and food totals with their storage bars, End Battle, and the clock. */
const drawLeft = (c: CanvasRenderingContext2D, s: Battle, { art, copy }: RenderInput) => {
  const values = shown(s);
  const gold = counterPoint(s, 'gold');
  const food = counterPoint(s, 'food');
  sprite(c, art.sprites, 'gold', gold.x, gold.y, 36);
  text(c, formatNumber(values.gold), gold.x + 24, gold.y - 2, { size: 27 });
  bar(c, gold.x + 26, gold.y + 16, 122, 0.62, '#fff27a', '#d9a514');
  sprite(c, art.sprites, 'food', food.x, food.y, 34);
  text(c, formatNumber(values.food), food.x + 24, food.y - 2, { size: 27 });
  bar(c, food.x + 26, food.y + 16, 122, 0.78, '#ffb070', '#d0461c');
  const b = endButton(s);
  const home = s.centerDownAt !== null;
  button(c, art.sprites, home ? copy.returnHome : copy.endBattle, b.x, b.y, b.w, b.h, home ? 'green' : 'red', 22);
  const cx = b.x + 88;
  if (scouting(s)) {
    text(c, copy.battleStarts, cx, b.y + 65, { size: 17, italic: true, align: 'center', fill: PALE });
    text(c, `${scoutLeft(s)}s`, cx, b.y + 90, { size: 28, align: 'center' });
  } else {
    text(c, copy.timeRemaining, cx, b.y + 65, { size: 17, italic: true, align: 'center', fill: PALE });
    text(c, formatClock(clockLeft(s)), cx, b.y + 90, { size: 28, align: 'center' });
  }
};

const STAR_ROW = { gap: 41, size: 34 };
/** HUD slots fill left to right in the order the stars were earned. */
const earned = (s: Battle): { at: number; medal: SpriteName }[] => {
  const list: { at: number; medal: SpriteName; order: number }[] = [];
  if (s.stars[0] !== null) list.push({ at: s.stars[0], medal: 'starBronze', order: 0 });
  if (s.stars[2] !== null) list.push({ at: s.stars[2], medal: 'starGold', order: 1 });
  if (s.stars[1] !== null) list.push({ at: s.stars[1], medal: 'starSilver', order: 2 });
  return list.sort((a, b) => a.at - b.at || a.order - b.order);
};

/** Top centre: five star slots, "Destruction:" and the share destroyed, popping on each change. */
const drawCenter = (c: CanvasRenderingContext2D, s: Battle, { art, copy }: RenderInput) => {
  if (scouting(s)) return;
  const row = { x: stageOf(s).width / 2, y: starRowY(s) };
  for (let i = 0; i < 5; i++) sprite(c, art.sprites, 'starEmpty', row.x + (i - 2) * STAR_ROW.gap, row.y, STAR_ROW.size);
  earned(s).forEach((star, i) => {
    const age = s.time - star.at;
    const x = row.x + (i - 2) * STAR_ROW.gap;
    const flash = clamp01(1 - age / 0.5);
    if (flash > 0) {
      c.save();
      c.globalAlpha = flash;
      sprite(c, art.sprites, 'burst', x, row.y, STAR_ROW.size * (1.2 + flash * 1.2));
      c.restore();
    }
    sprite(c, art.sprites, star.medal, x, row.y, STAR_ROW.size * (1.1 + 0.6 * flash));
  });
  text(c, copy.destruction, row.x, row.y + 28, { size: 17, italic: true, align: 'center', fill: PALE });
  const pop = 1 + 0.15 * clamp01(1 - (s.time - s.percentAt) / 0.25);
  text(c, `${s.percent}%`, row.x, row.y + 54, { size: 30 * pop, align: 'center', fill: '#fff4d6' });
};

const rankStar = (c: CanvasRenderingContext2D, { art }: RenderInput, x: number, y: number) => {
  sprite(c, art.sprites, 'rank', x, y, 34);
  text(c, String(ENEMY.rank), x + 1, y + 2, { size: 15, align: 'center', fill: '#ffe14a', stroke: 0.12 });
};

/** Top right: the defender, the loot at stake, the medals a defeat would cost and the trade goods. */
const drawRight = (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  const { art, copy } = input;
  const r = hudRight(s) - 12;
  const t = hudTop(s);
  const values = shown(s);
  rankStar(c, input, r - 14, t + 22);
  text(c, `${ENEMY.tag} ${ENEMY.name}`, r - 34, t + 20, { size: 25, align: 'right' });
  text(c, ENEMY.nation, r - 34, t + 42, { size: 15, italic: true, align: 'right', fill: '#d8d0e6' });
  text(c, ENEMY.alliance, r - 34, t + 61, { size: 16, align: 'right' });
  sprite(c, art.sprites, 'clan', r - 34 - measure(c, ENEMY.alliance, 16) - 14, t + 60, 20);
  text(c, copy.availableLoot, r, t + 90, { size: 16, italic: true, align: 'right', fill: PALE });
  const rows: [string, SpriteName, number][] = [
    [formatNumber(values.availableGold), 'gold', 117],
    [formatNumber(values.availableFood), 'food', 152],
    [String(LOOT.available.medals), 'medalSmall', 186],
  ];
  for (const [value, icon, y] of rows) {
    text(c, value, r - 26, t + y, { size: 26, align: 'right' });
    sprite(c, art.sprites, icon, r - 10, t + y, 22);
  }
  text(c, copy.defeat, r, t + 230, { size: 16, italic: true, align: 'right', fill: PALE });
  text(c, String(LOOT.defeatMedals), r - 26, t + 258, { size: 24, align: 'right', fill: '#ff3b2a' });
  sprite(c, art.sprites, 'medalSmall', r - 10, t + 258, 22);
  text(c, copy.chanceAt, r, t + 298, { size: 16, italic: true, align: 'right', fill: PALE });
  const goods: SpriteName[] = ['purpleGem', 'gem', 'crate', 'berries', 'shardC', 'flag'];
  goods.slice(0, 5).forEach((name, i) => sprite(c, art.sprites, name, r - 48 + (i % 2) * 38, t + 326 + Math.floor(i / 2) * 30, 22));
};

/** Scouting only: the green "Next Match 250" button, sliding out on the first drop. */
const drawNextMatch = (c: CanvasRenderingContext2D, s: Battle, { art, copy }: RenderInput) => {
  const out = s.firstDropAt === null ? 0 : clamp01((s.time - s.firstDropAt) / 0.35);
  if (out >= 1) return;
  const b = nextMatchButton(s);
  const x = b.x + out * out * 260;
  button(c, art.sprites, '', x, b.y, b.w, b.h, 'green', 20);
  text(c, copy.nextMatch, x + b.w / 2, b.y + 17, { size: 21, align: 'center' });
  text(c, String(LOOT.nextMatch), x + b.w / 2 - 6, b.y + 39, { size: 21, align: 'center' });
  sprite(c, art.sprites, 'gold', x + b.w / 2 + 26, b.y + 39, 20);
};

const CARD_ART: Record<Exclude<(typeof CARD_SLOTS)[number], TroopKind>, SpriteName> = {
  rally: 'rally',
  tower: 'tower',
  hero: 'hero',
  spell: 'spell',
};

const drawCardArt = (c: CanvasRenderingContext2D, r: Rect, name: SpriteName, { art }: RenderInput) => {
  c.save();
  roundRectPath(c, r.x, r.y, r.w, r.h, 6);
  c.clip();
  sprite(c, art.sprites, name, r.x + r.w / 2, r.y + r.h / 2, r.w, r.h);
  c.restore();
};

const glowBorder = (c: CanvasRenderingContext2D, r: Rect, color: string, blur: number) => {
  c.save();
  c.shadowColor = color;
  c.shadowBlur = blur;
  roundRectPath(c, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 8);
  c.lineWidth = 3.5;
  c.strokeStyle = '#effcff';
  c.stroke();
  c.restore();
};

/** Bottom left: Rally · Pikeman · King's Longbowman · tower · hero · spell, then empty slots. */
const drawCards = (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  const { art } = input;
  const edge = Math.min(s.safe.right, STAGE.width + 200) - 6;
  for (let i = CARD_SLOTS.length; ; i++) {
    const r = cardRect(s, i);
    if (r.x + r.w > edge) break;
    c.save();
    c.globalAlpha = 0.55;
    sprite(c, art.sprites, 'slot', r.x + r.w / 2, r.y + r.h / 2, r.w, r.h);
    c.restore();
  }
  // Rally: red until used, then dark with its cooldown; it pulses when it is the next move.
  const rally = cardRect(s, 'rally');
  const cooldown = rallyCooldown(s);
  const ready = rallyReady(s);
  const pulse = ready ? 1 + 0.06 * Math.sin(s.time * 8) : 1;
  c.save();
  c.translate(rally.x + rally.w / 2, rally.y + rally.h / 2);
  c.scale(pulse, pulse);
  c.translate(-(rally.x + rally.w / 2), -(rally.y + rally.h / 2));
  if (ready) glowBorder(c, rally, `rgba(255, 220, 120, ${0.7 + 0.3 * Math.sin(s.time * 8)})`, 22);
  const flash = clamp01(1 - (s.time - s.rallyMarkAt) / 0.3);
  drawCardArt(c, rally, CARD_ART.rally, input);
  if (cooldown > 0) {
    roundRectPath(c, rally.x, rally.y, rally.w, rally.h, 6);
    c.fillStyle = 'rgba(16, 10, 8, 0.62)';
    c.fill();
    text(c, `${Math.ceil(cooldown - 0.001)}s`, rally.x + rally.w / 2, rally.y + rally.h - 20, { size: 26, align: 'center' });
  }
  if (flash > 0) {
    roundRectPath(c, rally.x, rally.y, rally.w, rally.h, 6);
    c.fillStyle = `rgba(255, 250, 220, ${flash * 0.7})`;
    c.fill();
  }
  c.restore();
  for (const kind of ['pikeman', 'longbow'] as TroopKind[]) {
    const r = cardRect(s, kind);
    const empty = s.stock[kind] <= 0;
    const selected = !empty && s.selected === kind && s.rallyAt === null;
    if (selected) glowBorder(c, r, '#7fe8ff', 14);
    c.save();
    roundRectPath(c, r.x, r.y, r.w, r.h, 6);
    c.clip();
    baseImage(c, input.art.base, empty ? `card-${kind}-grey` : `card-${kind}`, r.x + r.w / 2, r.y + r.h / 2, r.w, r.h);
    c.restore();
    // Spent cards count the troops still alive.
    const count = empty ? living(s, kind) : s.stock[kind];
    text(c, String(count), r.x + r.w - 6, r.y + r.h - 18, { size: 27, align: 'right', fill: WHITE });
  }
  for (const slot of ['tower', 'hero', 'spell'] as const) {
    const r = cardRect(s, slot);
    drawCardArt(c, r, CARD_ART[slot], input);
    text(c, '1', r.x + r.w - 7, r.y + r.h - 18, { size: 27, align: 'right' });
  }
};

/** The instruction line under the cards. */
const hintFor = (s: Battle, { copy }: RenderInput) => {
  if (s.archersDoneAt !== null && s.time - s.archersDoneAt < 0.9 && s.rallyAt === null) return copy.hintLongbowDone;
  if (beat(s) >= 3) return copy.hintRally;
  if (s.pikemenDoneAt !== null && s.time - s.pikemenDoneAt < 0.9) return copy.hintPikemenDone;
  return s.selected === 'longbow' || s.stock.pikeman <= 0 ? copy.hintDeployLongbow : copy.hintDeployPikeman;
};

/** Portrait shades from the screen's very edge (behind the notch too) and deeper, over the star row. */
const drawTopShade = (c: CanvasRenderingContext2D, s: Battle) => {
  const tall = portrait(s);
  const from = tall ? s.view.top : 0;
  const to = hudTop(s) + (tall ? 260 : 150);
  const g = c.createLinearGradient(0, from, 0, to);
  g.addColorStop(0, `rgba(8, 6, 4, ${tall ? 0.55 : 0.42})`);
  g.addColorStop(1, 'rgba(8, 6, 4, 0)');
  c.fillStyle = g;
  c.fillRect(s.view.left, from, s.view.right - s.view.left, to - from);
};

const drawBottomShade = (c: CanvasRenderingContext2D, s: Battle) => {
  const from = cardTop(s) - 30;
  const to = portrait(s) ? s.view.bottom : STAGE.height;
  const g = c.createLinearGradient(0, from, 0, to);
  g.addColorStop(0, 'rgba(8, 6, 4, 0)');
  g.addColorStop(1, 'rgba(8, 6, 4, 0.5)');
  c.fillStyle = g;
  c.fillRect(s.view.left, from, s.view.right - s.view.left, to - from);
};

export const drawHud = (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  const alpha = hudAlpha(s);
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha;
  drawTopShade(c, s);
  drawBottomShade(c, s);
  drawLeft(c, s, input);
  drawCenter(c, s, input);
  drawRight(c, s, input);
  drawNextMatch(c, s, input);
  drawCards(c, s, input);
  hintLine(c, hintFor(s, input), stageOf(s).width / 2, hudBottom(s) - 30, 22);
  c.restore();
};

/** The tutorial hand: on the grass in beats 1–2, on the rally card in beat 3. */
export const drawHand = (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  if (!showHand(s)) return;
  const at = handPoint(s);
  const onCard = rallyReady(s);
  if (!onCard) {
    // A pulsing ring under the finger, on the grass.
    const t = (s.time * 1.2) % 1;
    c.save();
    c.globalAlpha = 0.8 * (1 - t);
    sprite(c, input.art.sprites, 'tapRing', at.x, at.y, 40 + 50 * t, (40 + 50 * t) * 0.55);
    c.restore();
  }
  drawTapHint(c, at, s.time, onCard ? 'button' : 'standard');
};

/** "50% Damage / Town Center / … receives a major Peace Treaty!" over a dark strip, its gold star above. */
export const drawBanner = (c: CanvasRenderingContext2D, s: Battle, { art, copy }: RenderInput) => {
  if (s.bannerAt === null) return;
  const age = s.time - s.bannerAt;
  const hold = AFTER_RALLY.bannerHold;
  if (age < 0 || age > hold + 0.25) return;
  const alpha = clamp01(age / 0.12) * clamp01((hold + 0.25 - age) / 0.25);
  const slide = 1 - easeOutBack(clamp01(age / 0.3));
  c.save();
  c.globalAlpha = alpha;
  // Laid out for the 16:9 frame; portrait centres it on the screen's middle.
  const cx = stageOf(s).width / 2;
  c.translate(slide * -80, portrait(s) ? (s.view.top + s.view.bottom) / 2 - 420 : 0);
  const top = 396;
  const h = 94;
  const g = c.createLinearGradient(0, top, 0, top + h);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.35)');
  g.addColorStop(0.2, 'rgba(0, 0, 0, 0.62)');
  g.addColorStop(0.8, 'rgba(0, 0, 0, 0.62)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
  c.fillStyle = g;
  c.fillRect(s.view.left - 100, top, s.view.right - s.view.left + 200, h);
  const pop = easeOutBack(clamp01(age / 0.35));
  c.save();
  c.translate(cx, 344);
  c.rotate(age * 0.8);
  c.globalAlpha = alpha * 0.9;
  sprite(c, art.sprites, 'flash', 0, 0, 190 * pop);
  c.restore();
  sprite(c, art.sprites, 'burst', cx, 344, 120 * pop);
  sprite(c, art.sprites, 'starGold', cx, 344, 84 * pop);
  const lines = [copy.banner50, copy.bannerCenter, copy.bannerTreaty.replace('{name}', ENEMY.name)];
  lines.forEach((line, i) => text(c, line, cx, 418 + i * 27, { size: 25, align: 'center', stroke: 0.08 }));
  c.restore();
};
