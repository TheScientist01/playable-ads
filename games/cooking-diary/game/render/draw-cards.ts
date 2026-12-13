import {
  drawOutlinedText,
  roundRectPath,
} from '../../../../runtime/canvas-text';
import { clamp01, easeOutBack } from '../../../../runtime/easing';
import { fillViewport } from '../../../../runtime/stage-fit';
import { drawTapHint } from '../../../../runtime/tutorial-hand';

import { STAGE } from '../config';
import { drawCoin, starPath } from './draw-hud';
import { COLORS, FONT_FAMILY, FONT_WEIGHT, OUTLINE } from './theme';

import type { GameState } from '../types';

/** Cooking Diary's own level popups: the paper card, the ribbon heading, stars, the green plate. */
export type CardCopy = {
  title: string;
  subtitle: string;
  play: string;
  won: string;
  lost: string;
  cta: string;
};

/** The game's UI art from `@cooking-diary/common` (the same files the webshop uses). */
export type CardArt = {
  paper: HTMLImageElement | undefined;
  ribbonWon: HTMLImageElement | undefined;
  ribbonLost: HTMLImageElement | undefined;
  plate: HTMLImageElement | undefined;
  chef: HTMLImageElement | undefined;
  fairy: HTMLImageElement | undefined;
};

const CARD = { x: 50, y: 262, width: 440, height: 460, radius: 30 } as const;
const RIBBON = { x: 28, y: 214, width: 484, height: 96 } as const;
const PLATE = { x: 145, y: 628, width: 250, height: 76 } as const;
const STAR_SIZES = [38, 50, 38] as const;
const STAR_X = [176, 270, 364] as const;
const STAR_Y = [388, 368, 388] as const;
const STAR_POP_SECONDS = 0.35;
const STAR_DELAY_SECONDS = 0.25;
const MAX_STARS = 3;
const COMBO_FOR_THIRD_STAR = 4;
const HAND_STYLE = {
  fill: COLORS.white,
  outline: COLORS.ink,
  ripple: COLORS.white,
};

const drawPaperCard = (
  context: CanvasRenderingContext2D,
  paper: HTMLImageElement | undefined,
) => {
  context.save();
  context.shadowColor = 'rgba(60, 42, 18, 0.45)';
  context.shadowOffsetY = 10;
  roundRectPath(context, CARD.x, CARD.y, CARD.width, CARD.height, CARD.radius);
  context.fillStyle = COLORS.cream;
  context.fill();
  context.restore();
  if (paper) {
    context.save();
    roundRectPath(
      context,
      CARD.x,
      CARD.y,
      CARD.width,
      CARD.height,
      CARD.radius,
    );
    context.clip();
    context.drawImage(paper, CARD.x, CARD.y, CARD.width, CARD.height);
    context.restore();
  }
  roundRectPath(context, CARD.x, CARD.y, CARD.width, CARD.height, CARD.radius);
  context.lineWidth = 5;
  context.strokeStyle = COLORS.brown;
  context.stroke();
};

const drawRibbon = (
  context: CanvasRenderingContext2D,
  image: HTMLImageElement | undefined,
  label: string,
) => {
  if (image) {
    context.drawImage(image, RIBBON.x, RIBBON.y, RIBBON.width, RIBBON.height);
  } else {
    roundRectPath(
      context,
      RIBBON.x,
      RIBBON.y + 14,
      RIBBON.width,
      RIBBON.height - 28,
      18,
    );
    context.fillStyle = COLORS.comboFill;
    context.fill();
  }
  drawOutlinedText(context, label, {
    x: STAGE.width / 2,
    y: RIBBON.y + RIBBON.height / 2 - 2,
    size: 38,
    fontFamily: FONT_FAMILY,
    weight: FONT_WEIGHT,
    fill: COLORS.white,
    stroke: COLORS.brown,
    strokeWidth: OUTLINE.regular,
    maxWidth: RIBBON.width - 110,
  });
};

const drawPlate = (
  context: CanvasRenderingContext2D,
  plate: HTMLImageElement | undefined,
  label: string,
  clock: number,
) => {
  const pulse = 1 + Math.sin(clock * 5) * 0.03;
  const centerX = PLATE.x + PLATE.width / 2;
  const centerY = PLATE.y + PLATE.height / 2;
  context.save();
  context.translate(centerX, centerY);
  context.scale(pulse, pulse);
  if (plate) {
    context.drawImage(
      plate,
      -PLATE.width / 2,
      -PLATE.height / 2,
      PLATE.width,
      PLATE.height,
    );
  } else {
    roundRectPath(
      context,
      -PLATE.width / 2,
      -PLATE.height / 2,
      PLATE.width,
      PLATE.height,
      24,
    );
    context.fillStyle = COLORS.check;
    context.fill();
  }
  drawOutlinedText(context, label, {
    x: 0,
    y: -3,
    size: 32,
    fontFamily: FONT_FAMILY,
    weight: FONT_WEIGHT,
    fill: COLORS.white,
    stroke: '#2f6e1d',
    strokeWidth: OUTLINE.regular,
    maxWidth: PLATE.width - 40,
  });
  context.restore();
  drawTapHint(context, { x: centerX + 70, y: centerY + 6 }, clock, HAND_STYLE);
};

const progressOf = (state: GameState) =>
  clamp01(
    (state.options.isAd ? state.servedCount : state.coins) /
      Math.max(1, state.goal),
  );

/** Stars as the real level-complete screen gives them: by how well the level went. */
export const starsFor = (state: GameState) => {
  if (state.phase === 'won') {
    return state.bestCombo >= COMBO_FOR_THIRD_STAR ? MAX_STARS : MAX_STARS - 1;
  }
  return progressOf(state) >= 0.5 ? 1 : 0;
};

const drawStars = (context: CanvasRenderingContext2D, state: GameState) => {
  const earned = starsFor(state);
  STAR_X.forEach((x, index) => {
    const age = state.phaseTime - index * STAR_DELAY_SECONDS;
    const isEarned = index < earned;
    const pop = isEarned
      ? Math.max(0, easeOutBack(clamp01(age / STAR_POP_SECONDS)))
      : 1;
    const size = STAR_SIZES[index] ?? 38;
    const y = STAR_Y[index] ?? 388;
    starPath(context, x, y, size + 6);
    context.fillStyle = COLORS.creamEdge;
    context.fill();
    if (pop <= 0) return;
    context.save();
    context.translate(x, y);
    context.scale(pop, pop);
    const fill = context.createLinearGradient(0, -size, 0, size);
    fill.addColorStop(0, isEarned ? COLORS.coinLight : COLORS.starMuted);
    fill.addColorStop(1, isEarned ? COLORS.coinDark : COLORS.creamEdge);
    starPath(context, 0, 0, size);
    context.fillStyle = fill;
    context.fill();
    context.lineWidth = 3;
    context.strokeStyle = isEarned ? COLORS.coinRim : COLORS.creamEdge;
    context.stroke();
    context.restore();
  });
};

const drawStats = (
  context: CanvasRenderingContext2D,
  state: GameState,
  fairy: HTMLImageElement | undefined,
) => {
  const y = 492;
  const text = {
    size: 34,
    fontFamily: FONT_FAMILY,
    weight: FONT_WEIGHT,
    fill: COLORS.brown,
    stroke: COLORS.cream,
    strokeWidth: 3,
    align: 'left' as const,
  };
  drawCoin(context, 150, y, 22);
  drawOutlinedText(context, `${state.coins}`, { ...text, x: 180, y: y + 2 });
  if (fairy) context.drawImage(fairy, 290, y - 24, 46, 46);
  drawOutlinedText(context, `${state.servedCount}`, {
    ...text,
    x: 344,
    y: y + 2,
  });
};

/** Level complete / time's up: the paper card, ribbon, stars, coins and customers, Play now. */
export const drawEndCard = (
  context: CanvasRenderingContext2D,
  state: GameState,
  copy: CardCopy,
  art: CardArt,
) => {
  if (state.phase !== 'won' && state.phase !== 'lost') return;
  const isWon = state.phase === 'won';
  context.fillStyle = 'rgba(60, 42, 18, 0.55)';
  fillViewport(context);
  drawPaperCard(context, art.paper);
  drawRibbon(
    context,
    isWon ? art.ribbonWon : art.ribbonLost,
    isWon ? copy.won : copy.lost,
  );
  drawStars(context, state);
  drawStats(context, state, art.fairy);
  if (art.chef) {
    const height = 230;
    const width = (height * art.chef.naturalWidth) / art.chef.naturalHeight;
    context.drawImage(
      art.chef,
      CARD.x + CARD.width - width * 0.62,
      CARD.y + CARD.height - height + 40,
      width,
      height,
    );
  }
  drawPlate(context, art.plate, copy.cta, state.clock);
};

/** The level-start popup: Level 1, the goal, Play. */
export const drawStartCard = (
  context: CanvasRenderingContext2D,
  state: GameState,
  copy: CardCopy,
  art: CardArt,
) => {
  if (state.phase !== 'ready') return;
  context.fillStyle = 'rgba(60, 42, 18, 0.45)';
  fillViewport(context);
  drawPaperCard(context, art.paper);
  drawRibbon(context, art.ribbonWon, copy.title);
  context.font = `${FONT_WEIGHT} 26px ${FONT_FAMILY}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = COLORS.brown;
  context.fillText(copy.subtitle, STAGE.width / 2, 380, CARD.width - 60);
  drawCoin(context, STAGE.width / 2, 470, 44);
  if (art.chef) {
    const height = 200;
    const width = (height * art.chef.naturalWidth) / art.chef.naturalHeight;
    context.drawImage(
      art.chef,
      CARD.x - 30,
      CARD.y + CARD.height - height + 30,
      width,
      height,
    );
  }
  drawPlate(context, art.plate, copy.play, state.clock);
};
