import { drawTapHint } from '../../../../runtime/tutorial-hand';
import { ECONOMY, HINT_AFTER, STAGE, TOWER_COUNT, TRAVEL_SECONDS } from '../config';
import {
  CHECK_RADIUS,
  checkButton,
  COIN_FLIGHT,
  counterIcon,
  FOREST_TOP,
  hintPoint,
  hudBottom,
  hudTop,
  isPortrait,
  panelRect,
  peonCheck,
  peonPortrait,
  RESOURCES,
  toScreen,
  trayCard,
  trayVisible,
  type PeonKind,
  type Resource,
  type Village,
} from '../session';
import { CARD_PX, FRAMES, VILLAGES } from '../village-art';

import {
  clamp01,
  CREAM,
  drawArrow,
  drawCheckButton,
  drawMedallion,
  drawPanel,
  drawPill,
  drawSocket,
  easeOutBack,
  formatNumber,
  ftueHand,
  icon,
  PANEL_INK,
  text,
  type RenderInput,
  type VillageArt,
} from './art';

const ICON: Record<Resource, string> = { gold: 'coin_icon', food: 'food_icon', speed: 'speedups_gold' };
const COUNTER = { width: 118, height: 26 };

/** Gold, food and speed-ups along the top: each in the game's dark gold-rimmed slot, led by its icon. */
export const drawCounters = (c: CanvasRenderingContext2D, s: Village, art: VillageArt) => {
  for (const kind of RESOURCES) {
    const at = counterIcon(s, kind);
    const x = at.x - 4;
    drawPill(c, art.sprites, x, at.y - COUNTER.height / 2, COUNTER.width, COUNTER.height);
    const spent = kind === 'gold' && s.spentAt !== null && s.time - s.spentAt < 0.8;
    const flash = spent ? 0.5 + 0.5 * Math.sin((s.time - (s.spentAt ?? 0)) * 20) : 0;
    text(c, formatNumber(s.shown[kind]), x + COUNTER.width - 14, at.y + 1, {
      size: 16,
      align: 'right',
      fill: spent && flash > 0.5 ? '#ff6a4a' : CREAM,
      stroke: 0.14,
    });
    icon(c, art.sprites, ICON[kind], at.x, at.y, 32);
  }
};

/** The game's logo in the corner while playing. */
const drawCornerLogo = (c: CanvasRenderingContext2D, s: Village, logo: HTMLImageElement | undefined) => {
  if (!logo) return;
  const size = 96;
  const right = Math.min(s.safe.right, STAGE.width + 240) - 8;
  // Bottom right; on an upright phone the prompt and the build menu need the bottom, so top right.
  const top = isPortrait(s) ? hudTop(s) - 6 : hudBottom(s) - 4 - size * 0.82;
  c.drawImage(logo, right - size, top, size, size);
};

const cardIndex = (s: Village, i: number) => (s.scene === 'defense' ? VILLAGES.length + i : i);

/** A card in the tray: the building on its plot, in the game's gold-framed socket, as its build menu. */
const drawCard = (c: CanvasRenderingContext2D, s: Village, i: number, art: VillageArt, dx: number, dy: number) => {
  const r = { ...trayCard(s, i), y: trayCard(s, i).y + dy };
  const x = r.x + dx;
  drawSocket(c, art.sprites, { x, y: r.y, w: r.w, h: r.h }, (inner) => {
    if (art.cards) c.drawImage(art.cards, cardIndex(s, i) * CARD_PX, 0, CARD_PX, CARD_PX, inner.x, inner.y, inner.w, inner.h);
  });
  if (s.scene === 'pickVillage') {
    const y = r.y + r.h + 15;
    drawPill(c, art.sprites, x + 4, y - 10, r.w - 8, 20);
    text(c, formatNumber(ECONOMY.villageCost), x + r.w - 12, y + 1, { size: 14, align: 'right', stroke: 0.14 });
    icon(c, art.sprites, ICON.gold, x + 14, y, 22);
  }
};

/**
 * The build menu: it slides in from the right edge (on an upright phone, up from the bottom), and
 * a yellow arrow points at the card to take.
 */
const drawTray = (c: CanvasRenderingContext2D, s: Village, art: VillageArt) => {
  if (!trayVisible(s)) return;
  const slide = 1 - easeOutBack(clamp01((s.time - s.sceneAt) / 0.4));
  const upright = isPortrait(s);
  const dx = upright ? 0 : slide * 140;
  const dy = upright ? slide * 200 : 0;
  const count = s.scene === 'defense' ? 3 : VILLAGES.length;
  for (let i = 0; i < count; i++) drawCard(c, s, i, art, dx, dy);
  const pick = s.scene === 'defense' ? s.towers % 3 : 1;
  const r = trayCard(s, pick);
  const bob = Math.sin(s.time * 7) * 5;
  if (upright) drawArrow(c, art.sprites, r.x + r.w / 2, r.y + dy - 8 + bob, 'down', 44);
  else drawArrow(c, art.sprites, r.x + dx - 10 + bob, r.y + r.h / 2, 'right', 44);
};

const prompt = (s: Village, input: RenderInput) => {
  const { copy } = input;
  switch (s.scene) {
    case 'forest':
      return copy.pickForest;
    case 'confirm':
      return copy.clearForest;
    case 'collect':
      return s.collectedAt === null ? copy.collect : null;
    case 'pickVillage':
      return copy.pickVillage;
    case 'defense':
      return s.towers < TOWER_COUNT ? copy.pickDefense : null;
    default:
      return null;
  }
};

/** The parchment prompt along the bottom; it rises in with each new step. */
const drawPrompt = (c: CanvasRenderingContext2D, s: Village, input: RenderInput) => {
  const label = prompt(s, input);
  if (!label) return;
  const r = panelRect(s);
  const rise = 1 - easeOutBack(clamp01((s.time - s.sceneAt) / 0.35));
  c.save();
  c.translate(0, rise * 90);
  drawPanel(c, input.art.sprites, r);
  const confirm = s.scene === 'confirm';
  // Beside the tick, the text centres on the parchment left of it.
  const middle = confirm ? r.x + (r.w - 51) / 2 : r.x + r.w / 2;
  const width = confirm ? r.w - 81 : r.w - 30;
  text(c, label, middle, r.y + r.h / 2 + 1, { size: 20, align: 'center', fill: PANEL_INK, stroke: 0, maxWidth: width });
  if (s.scene === 'defense') {
    for (let i = 0; i < TOWER_COUNT; i++) {
      const x = r.x + r.w / 2 + (i - (TOWER_COUNT - 1) / 2) * 17;
      icon(c, input.art.sprites, 'dotFrame', x, r.y + r.h + 1, 14);
      if (i < s.towers) icon(c, input.art.sprites, 'dot', x, r.y + r.h + 1, 7);
    }
  }
  if (confirm) {
    const at = checkButton(s);
    const pulse = 1 + 0.06 * Math.sin(s.time * 6);
    drawCheckButton(c, input.art.sprites, at.x, at.y, CHECK_RADIUS * pulse);
  }
  c.restore();
};

/** Over the finished town: "Select your peon", with the two peasants to choose from. */
const drawPeonPicker = (c: CanvasRenderingContext2D, s: Village, input: RenderInput) => {
  if (s.scene !== 'intro' && !(s.scene === 'travel' && s.time - s.sceneAt < TRAVEL_SECONDS * 0.3)) return;
  const { art, copy } = input;
  const appear = easeOutBack(clamp01((s.time - 0.15) / 0.45));
  const leave = s.scene === 'travel' ? clamp01((s.time - s.sceneAt) / (TRAVEL_SECONDS * 0.3)) : 0;
  c.save();
  c.globalAlpha = 1 - leave;
  c.translate(STAGE.width / 2, 120);
  c.scale(appear, appear);
  c.translate(-STAGE.width / 2, -120);
  drawPanel(c, art.sprites, { x: STAGE.width / 2 - 190, y: 94, w: 380, h: 52 });
  text(c, copy.pickPeon, STAGE.width / 2, 121, { size: 23, align: 'center', fill: PANEL_INK, stroke: 0 });
  for (const kind of ['male', 'female'] as const) drawPeonChoice(c, s, kind, art);
  c.restore();
};

const PORTRAIT = { radius: 46, head: 84 };
const PORTRAIT_ART: Record<PeonKind, string> = { male: 'workerhead', female: 'workerheadb' };

/** The game's painted worker portrait in a round gold frame; the picked one glows and bobs. */
const drawPeonChoice = (c: CanvasRenderingContext2D, s: Village, kind: PeonKind, art: VillageArt) => {
  const picked = s.peonKind === kind;
  const other = s.peonKind !== null && !picked;
  const { x, y } = peonPortrait(kind);
  const { radius } = PORTRAIT;
  const bob = picked ? Math.abs(Math.sin((s.time - (s.pickedAt ?? 0)) * 9)) * -6 : Math.sin(s.time * 2.4 + (kind === 'male' ? 0 : 1.6)) * 2;
  c.save();
  if (other) c.globalAlpha *= 0.45;
  if (picked) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const glow = c.createRadialGradient(x, y, radius * 0.6, x, y, radius * 1.9);
    glow.addColorStop(0, 'rgba(255, 230, 140, 0.6)');
    glow.addColorStop(1, 'rgba(255, 200, 80, 0)');
    c.fillStyle = glow;
    c.fillRect(x - radius * 2, y - radius * 2, radius * 4, radius * 4);
    c.restore();
  }
  drawMedallion(c, art.sprites, x, y, radius, (inner) => {
    const parchment = FRAMES.parchment;
    if (art.sprites && parchment) {
      c.drawImage(art.sprites, parchment[0], parchment[1], parchment[2] / 2, parchment[3], x - inner, y - inner, inner * 2, inner * 2);
    }
    c.imageSmoothingQuality = 'high';
    icon(c, art.sprites, PORTRAIT_ART[kind], x, y + 8 + bob, PORTRAIT.head);
  });
  const at = peonCheck(kind);
  const pulse = picked ? 1.12 : 1 + 0.05 * Math.sin(s.time * 6 + (kind === 'male' ? 0 : 1.5));
  drawCheckButton(c, art.sprites, at.x, at.y, 23 * pulse);
  c.restore();
};

/** A yellow arrow bobbing over the forest until it is picked. */
const drawForestArrow = (c: CanvasRenderingContext2D, s: Village, sheet: HTMLImageElement | undefined) => {
  if (s.scene !== 'forest') return;
  const at = toScreen(s, FOREST_TOP);
  drawArrow(c, sheet, at.x, at.y - 14 + Math.sin(s.time * 7) * 6, 'down', 56);
};

/** Loot arcs from where it was won into its counter. */
const drawCoins = (c: CanvasRenderingContext2D, s: Village, art: VillageArt) => {
  for (const coin of s.coins) {
    const age = coin.age - coin.delay;
    if (age < 0) continue;
    const t = Math.min(1, age / COIN_FLIGHT);
    const ease = t * t * (3 - 2 * t);
    const goal = counterIcon(s, coin.kind);
    const x = coin.x + (goal.x - coin.x) * ease;
    const y = coin.y + (goal.y - coin.y) * ease - 60 * Math.sin(Math.PI * t);
    icon(c, art.sprites, ICON[coin.kind], x, y, 26 - 8 * t);
  }
};

const drawHint = (c: CanvasRenderingContext2D, s: Village, art: VillageArt) => {
  if (s.idle < HINT_AFTER) return;
  const at = hintPoint(s);
  if (at) drawTapHint(c, at, s.time, 'standard', ftueHand(art.sprites));
};

const CLOUDS = Array.from({ length: 26 }, (_, i) => {
  const a = Math.sin(i * 12.9898) * 43758.5453;
  const b = Math.sin(i * 78.233) * 12345.6789;
  return { u: a - Math.floor(a), v: b - Math.floor(b), r: 0.7 + ((i * 37) % 10) / 20 };
});

/** Between the finished town and the forest it grew from, clouds roll across the screen and part again. */
const drawTravel = (c: CanvasRenderingContext2D, s: Village) => {
  if (s.scene !== 'travel') return;
  const t = clamp01((s.time - s.sceneAt) / TRAVEL_SECONDS);
  const cover = Math.sin(Math.PI * t);
  const v = s.view;
  const w = v.right - v.left;
  const h = v.bottom - v.top;
  c.save();
  c.fillStyle = `rgba(250, 250, 246, ${Math.pow(cover, 3) * 0.95})`;
  c.fillRect(v.left, v.top, w, h);
  for (const cloud of CLOUDS) {
    const drift = (t - 0.5) * 260 * (cloud.u > 0.5 ? 1 : -1);
    const x = v.left + cloud.u * w + drift;
    const y = v.top + cloud.v * h;
    const r = cloud.r * 260 * cover;
    if (r < 1) continue;
    const puff = c.createRadialGradient(x, y - r * 0.15, 0, x, y, r);
    puff.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    puff.addColorStop(0.6, 'rgba(246, 248, 250, 0.8)');
    puff.addColorStop(1, 'rgba(230, 236, 240, 0)');
    c.fillStyle = puff;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
};

export const drawHud = (c: CanvasRenderingContext2D, s: Village, input: RenderInput) => {
  drawTravel(c, s);
  drawForestArrow(c, s, input.art.sprites);
  drawCounters(c, s, input.art);
  drawCornerLogo(c, s, input.art.logo);
  drawTray(c, s, input.art);
  drawPrompt(c, s, input);
  drawPeonPicker(c, s, input);
  drawCoins(c, s, input.art);
  drawHint(c, s, input.art);
};
