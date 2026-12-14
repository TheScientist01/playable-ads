import { roundRectPath } from '../../../../runtime/canvas-text';
import { drawHintRibbon, drawTapHint } from '../../../../runtime/tutorial-hand';
import { ENEMY, ROUND_SECONDS, STAGE, UNIT_KINDS } from '../config';
import {
  availableLoot,
  cardRect,
  destruction,
  endButton,
  hintPoint,
  hudLeft,
  introVisible,
  showHint,
  trayTop,
  type Battle,
} from '../session';

import { CREAM, formatNumber, INK, LABEL_GOLD, SERIF, text, type RenderInput } from './art';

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

const drawEndButton = (c: CanvasRenderingContext2D, s: Battle, label: string) => {
  const { x, y, w, h } = endButton(s);
  roundRectPath(c, x, y + 2, w, h, 7);
  c.fillStyle = 'rgba(30, 6, 2, 0.6)';
  c.fill();
  const gradient = c.createLinearGradient(0, y, 0, y + h);
  gradient.addColorStop(0, '#f0663a');
  gradient.addColorStop(0.5, '#cf3420');
  gradient.addColorStop(1, '#9c1d12');
  roundRectPath(c, x, y, w, h, 7);
  c.fillStyle = gradient;
  c.fill();
  c.strokeStyle = '#4a0c05';
  c.lineWidth = 2;
  c.stroke();
  roundRectPath(c, x + 4, y + 3, w - 8, h * 0.36, 5);
  c.fillStyle = 'rgba(255, 210, 170, 0.28)';
  c.fill();
  text(c, label, x + w / 2, y + h / 2 + 1, { size: 18, align: 'center', maxWidth: w - 14 });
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

const BADGE_COLORS = ['#c9402f', '#3e8fe0', '#d9a83a', '#d9a83a', '#d9a83a'];

/** The five DomiNations battle badges: Town Center, Quick Victory, 50%, 75%, 100%. */
export const drawBadge = (c: CanvasRenderingContext2D, x: number, y: number, r: number, index: number, earned: boolean, pop = 1) => {
  c.save();
  c.translate(x, y);
  c.scale(pop, pop);
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  const gradient = c.createRadialGradient(-r * 0.3, -r * 0.4, 0, 0, 0, r);
  gradient.addColorStop(0, earned ? '#fff1b8' : '#6d665c');
  gradient.addColorStop(0.55, earned ? '#e7b84a' : '#4a443d');
  gradient.addColorStop(1, earned ? '#8f5a14' : '#2c2823');
  c.fillStyle = gradient;
  c.fill();
  c.lineWidth = Math.max(1.5, r * 0.14);
  c.strokeStyle = INK;
  c.stroke();
  c.beginPath();
  c.arc(0, 0, r * 0.66, 0, Math.PI * 2);
  c.fillStyle = earned ? BADGE_COLORS[index] : '#3a352f';
  c.fill();
  c.fillStyle = earned ? CREAM : '#77706a';
  c.strokeStyle = earned ? CREAM : '#77706a';
  if (index === 0) {
    c.beginPath();
    c.moveTo(-r * 0.36, r * 0.32);
    c.lineTo(-r * 0.36, -r * 0.08);
    c.lineTo(0, -r * 0.38);
    c.lineTo(r * 0.36, -r * 0.08);
    c.lineTo(r * 0.36, r * 0.32);
    c.closePath();
    c.fill();
  } else if (index === 1) {
    c.lineWidth = r * 0.12;
    c.beginPath();
    c.arc(0, 0, r * 0.38, 0, Math.PI * 2);
    c.moveTo(0, 0);
    c.lineTo(0, -r * 0.28);
    c.moveTo(0, 0);
    c.lineTo(r * 0.2, r * 0.08);
    c.stroke();
  } else {
    c.font = `700 ${r * (index === 4 ? 0.48 : 0.56)}px ${SERIF}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(['', '', '50', '75', '100'][index], 0, r * 0.04);
  }
  c.restore();
};

const drawDestruction = (c: CanvasRenderingContext2D, s: Battle, { copy }: RenderInput) => {
  const top = trayTop(s);
  const gold = c.createLinearGradient(0, top + 20, 0, top + 54);
  gold.addColorStop(0, '#fff3b0');
  gold.addColorStop(1, '#e2a628');
  const x = hudLeft(s);
  text(c, `${destruction(s)}%`, x + 2, top + 38, { size: 36, fill: gold });
  text(c, copy.destruction, x + 2, top + 68, { size: 15, italic: true, fill: LABEL_GOLD });
  s.badges.forEach((earned, index) => {
    const pop = earned === null ? 1 : 1 + 0.5 * Math.max(0, 1 - (s.time - earned) / 0.35);
    drawBadge(c, x + 16 + index * 31, top + 98, 13, index, earned !== null, pop);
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
  if (!showHint(s)) return;
  const point = hintPoint(s);
  const ribbonX = Math.max(HINT_STYLE.maxWidth / 2 + 10, Math.min(STAGE.width - HINT_STYLE.maxWidth / 2 - 10, point.x));
  if (!introVisible(s)) drawHintRibbon(c, s.deploys ? copy.hintMore : copy.hintDeploy, { x: ribbonX, y: point.y - 92 }, HINT_STYLE);
  drawTapHint(c, point, s.time);
};

export const drawHud = (c: CanvasRenderingContext2D, s: Battle, input: RenderInput) => {
  drawTopShade(c, s);
  drawResources(c, s, input);
  drawEndButton(c, s, input.copy.endBattle);
  drawTimer(c, s, input);
  drawEnemy(c, s, input);
  drawDestruction(c, s, input);
  drawCards(c, s, input);
  drawHint(c, s, input);
};
