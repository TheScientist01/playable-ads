import { roundRectPath } from '../../../../runtime/canvas-text';
import { clamp01, easeOutBack, easeOutCubic } from '../../../../runtime/easing';
import { FINAL_PERCENT, LOOT, RESULT, STAGE } from '../config';
import { endCardVisible, goHomeButton, playNowButton, resultAge, type Battle } from '../session';

import { drawTinted } from './world';
import { button, formatNumber, GOLD, hash, SERIF_ITALIC, sprite, text, type RenderInput } from './art';

import type { SpriteName } from '../atlas';

const GREEN = '#7dff4a';

/** "VICTORY": large gold italics with a dark outline, dropping in with a slight overshoot. */
const title = (c: CanvasRenderingContext2D, value: string, x: number, y: number, size: number) => {
  c.save();
  c.font = `${size}px ${SERIF_ITALIC}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.12;
  c.strokeStyle = '#2a1404';
  c.shadowColor = 'rgba(0, 0, 0, 0.8)';
  c.shadowBlur = size * 0.2;
  c.strokeText(value, x, y);
  c.shadowColor = 'transparent';
  const g = c.createLinearGradient(0, y - size / 2, 0, y + size / 2);
  g.addColorStop(0, '#fff6b8');
  g.addColorStop(0.45, '#ffd84a');
  g.addColorStop(1, '#d89414');
  c.fillStyle = g;
  c.fillText(value, x, y);
  c.restore();
};

const underline = (c: CanvasRenderingContext2D, x: number, y: number, w: number) => {
  const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, 'rgba(230, 200, 120, 0)');
  g.addColorStop(0.2, 'rgba(230, 200, 120, 0.85)');
  g.addColorStop(0.8, 'rgba(230, 200, 120, 0.85)');
  g.addColorStop(1, 'rgba(230, 200, 120, 0)');
  c.fillStyle = g;
  c.fillRect(x - w / 2, y, w, 2);
};

const header = (c: CanvasRenderingContext2D, value: string, x: number, y: number, w: number) => {
  text(c, value, x, y, { size: 25, italic: true, align: 'center', fill: GOLD, stroke: 0.07 });
  underline(c, x, y + 17, w);
};

const STARS = { y: 137, gap: 119, size: 112 };
const MEDALS: SpriteName[] = ['starBronze', 'starSilver', 'starGold'];

/** Gold confetti drifting down the whole time the card is up. */
const confetti = (c: CanvasRenderingContext2D, s: Battle, { art }: RenderInput, age: number) => {
  for (let i = 0; i < 26; i++) {
    const speed = 50 + hash(i * 3.3) * 60;
    const x = hash(i * 1.7) * (s.view.right - s.view.left) + s.view.left + Math.sin(age * 1.3 + i) * 18;
    const y = ((hash(i * 5.1) * 900 + age * speed) % 820) - 60;
    const frame = Math.floor(age * 12 + i) % 9;
    c.save();
    c.globalAlpha = 0.8;
    drawTinted(c, art.sprites, `confetti${frame}` as SpriteName, i % 3 ? '#ffd23a' : '#fff1b0', x, y, 12, age * (1 + hash(i)) + i);
    c.restore();
  }
};

/** The result card: DomiNations' Victory screen over the dimmed battlefield. */
const drawVictory = (c: CanvasRenderingContext2D, s: Battle, input: RenderInput, age: number) => {
  const { art, copy } = input;
  const { left, right, top, bottom } = s.view;
  c.save();
  c.globalAlpha = clamp01(age / RESULT.overlay);
  c.fillStyle = 'rgba(4, 6, 3, 0.58)';
  c.fillRect(left, top, right - left, bottom - top);
  const vignette = c.createRadialGradient(STAGE.width / 2, STAGE.height / 2, STAGE.height * 0.3, STAGE.width / 2, STAGE.height / 2, STAGE.width * 0.75);
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.6)');
  c.fillStyle = vignette;
  c.fillRect(left, top, right - left, bottom - top);
  c.restore();
  if (age < 0.05) return;
  confetti(c, s, input, age);
  const drop = easeOutBack(clamp01(age / 0.4));
  title(c, copy.victory, STAGE.width / 2, -40 + 82 * drop, 62);
  c.save();
  c.globalAlpha = clamp01((age - 0.15) / 0.3);
  text(c, copy.damageDone, 68, 42, { size: 17, italic: true, fill: '#e8dcc0' });
  text(c, `${FINAL_PERCENT}%`, 68, 68, { size: 28, fill: GOLD });
  text(c, copy.medals, 1212, 42, { size: 17, italic: true, align: 'right', fill: '#e8dcc0' });
  text(c, `+${LOOT.medals}`, 1172, 70, { size: 28, align: 'right', fill: GREEN });
  sprite(c, art.sprites, 'medal', 1194, 72, 30);
  c.restore();
  // Five slots; the three earned stars stamp in one by one.
  for (let i = 0; i < 5; i++) {
    const x = STAGE.width / 2 + (i - 2) * STARS.gap;
    const appear = clamp01((age - 0.2) / 0.2);
    c.save();
    c.globalAlpha = appear;
    sprite(c, art.sprites, 'starSlot', x, STARS.y, STARS.size * 0.95);
    c.restore();
    if (i > 2) continue;
    const at = RESULT.stars[i];
    const t = clamp01((age - at) / 0.25);
    if (age < at) continue;
    const burst = clamp01(1 - (age - at) / 0.6);
    if (burst > 0) {
      c.save();
      c.globalAlpha = burst;
      sprite(c, art.sprites, 'burst', x, STARS.y, STARS.size * (1.1 + burst * 0.7));
      c.restore();
    }
    sprite(c, art.sprites, MEDALS[i], x, STARS.y, STARS.size * (1.4 - 0.4 * easeOutCubic(t)));
    text(c, [copy.star50, copy.star75, copy.starCenter][i], x, 197, { size: 16, italic: true, align: 'center', fill: '#e8dcc0', alpha: t });
  }
  underline(c, STAGE.width / 2, 222, 1040);
  const columns = clamp01((age - 0.5) / 0.3);
  c.save();
  c.globalAlpha = columns;
  header(c, copy.bonuses, 327, 254, 230);
  text(c, copy.bonusGold, 327, 286, { size: 18, align: 'center' });
  text(c, `+${formatNumber(LOOT.goldBonus)}`, 318, 309, { size: 24, align: 'center', fill: GREEN });
  sprite(c, art.sprites, 'gold', 372, 309, 20);
  header(c, copy.loot, STAGE.width / 2, 254, 340);
  const count = easeOutCubic(clamp01((age - RESULT.lootFrom) / (RESULT.lootTo - RESULT.lootFrom)));
  sprite(c, art.sprites, 'gold', 584, 291, 32);
  text(c, formatNumber(LOOT.goldTaken * count), 604, 291, { size: 32 });
  sprite(c, art.sprites, 'food', 594, 332, 30);
  text(c, formatNumber(LOOT.foodTaken * count), 612, 332, { size: 32 });
  header(c, copy.tradeGoods, 962, 254, 260);
  c.restore();
  const extras = clamp01((age - RESULT.extras) / 0.3);
  if (extras > 0) {
    c.save();
    c.globalAlpha = extras;
    sprite(c, art.sprites, 'gem', 940, 298, 40);
    text(c, '+1', 962, 300, { size: 26 });
    sprite(c, art.sprites, 'crate', 938, 342, 36);
    text(c, '+1', 962, 344, { size: 26 });
    header(c, copy.troopsLost, STAGE.width / 2, 490, 170);
    sprite(c, art.sprites, 'lost-pikeman', 598, 544, 82);
    sprite(c, art.sprites, 'lost-longbow', 683, 548, 92);
    text(c, '50', 618, 584, { size: 26, align: 'center' });
    text(c, '15', 704, 584, { size: 26, align: 'center' });
    c.restore();
  }
  const b = goHomeButton();
  const pulse = age > 0.6 ? 1 + 0.03 * (1 - Math.cos(age * 6)) : 1;
  c.save();
  c.globalAlpha = clamp01((age - 0.4) / 0.25);
  c.translate(b.x + b.w / 2, b.y + b.h / 2);
  c.scale(pulse, pulse);
  button(c, art.sprites, copy.goHome, -b.w / 2, -b.h / 2, b.w, b.h, 'green', 28);
  c.restore();
};

/** The end card: the scene dims, a large gold Town Center star in a burst, and a pulsing Play Now. */
const drawEndCard = (c: CanvasRenderingContext2D, s: Battle, { art, copy }: RenderInput, age: number) => {
  const { left, right, top, bottom } = s.view;
  const fade = clamp01(age / RESULT.endCardFade);
  c.save();
  c.globalAlpha = fade;
  c.fillStyle = 'rgba(0, 0, 0, 0.6)';
  c.fillRect(left, top, right - left, bottom - top);
  const pop = easeOutBack(clamp01(age / 0.5));
  c.save();
  c.translate(STAGE.width / 2, 300);
  c.rotate(age * 0.5);
  sprite(c, art.sprites, 'flash', 0, 0, 420 * pop);
  c.restore();
  sprite(c, art.sprites, 'burst', STAGE.width / 2, 300, 300 * pop);
  sprite(c, art.sprites, 'starGold', STAGE.width / 2, 300, 230 * pop);
  const b = playNowButton();
  const pulse = 1 + 0.03 * (1 - Math.cos(age * 6));
  c.translate(b.x + b.w / 2, b.y + b.h / 2);
  c.scale(pulse, pulse);
  c.shadowColor = 'rgba(140, 255, 90, 0.6)';
  c.shadowBlur = 24;
  roundRectPath(c, -b.w / 2, -b.h / 2, b.w, b.h, 10);
  c.fillStyle = 'rgba(0, 0, 0, 0.01)';
  c.fill();
  c.shadowColor = 'transparent';
  button(c, art.sprites, copy.playNow, -b.w / 2, -b.h / 2, b.w, b.h, 'green', 36);
  c.restore();
};

export const drawResult = (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  const age = resultAge(s);
  if (age < 0) return;
  drawVictory(c, s, input, age);
  if (endCardVisible(s)) drawEndCard(c, s, input, age - RESULT.endCard);
};
