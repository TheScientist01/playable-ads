import {
  drawOutlinedText,
  roundRectPath,
} from '../../../../runtime/canvas-text';
import { clamp01, easeOutBack } from '../../../../runtime/easing';
import { fillViewport } from '../../../../runtime/stage-fit';
import { drawTapHint } from '../../../../runtime/tutorial-hand';

import { HUD, STAGE } from '../config';
import { drawHeart, type MatchIcons } from './match-icons';
import { COLORS, FONT_FAMILY, OUTLINE } from './theme';
import { BUTTON_POINTER, POINTER } from './tutorial-pointer';

import type { GameState, Side } from '../types';

/** The start and end screens of the real game, laid out from its iPhone captures. */
export type CardCopy = {
  title: string;
  subtitle: string;
  tapToPlay: string;
  victory: string;
  defeat: string;
  cta: string;
  level: string;
};

export type CardArt = {
  icons: MatchIcons;
  king: HTMLImageElement | undefined;
  emblem: HTMLImageElement | undefined;
  avatarPlayer: HTMLImageElement | undefined;
  avatarRival: HTMLImageElement | undefined;
  /** Five hero portraits for the deck rows. */
  roster: readonly (HTMLImageElement | undefined)[];
};

const PANEL = { left: 35, width: 482, height: 99, radius: 10 } as const;
const DECK = {
  left: 41,
  width: 457,
  height: 145,
  cardWidth: 82,
  cardHeight: 102,
  gap: 6.4,
} as const;
const RIVAL_TOP = 152;
const PLAYER_TOP = 690;
const AVATAR = 88;
const EMBLEM = { x: 88, y: 448, width: 377 } as const;
const BANNER = { x: 152, y: 562, width: 236, height: 62 } as const;
const BUTTON = { x: 187, y: 1046, width: 166, height: 54 } as const;
const BUBBLE = { x: 32, y: 300, width: 479, height: 74 } as const;
const KING = { x: 8, y: 100, height: 204 } as const;
const HEART = 24;
const POP_SECONDS = 0.5;
const PANEL_COLORS: Record<Side, readonly [string, string, string]> = {
  enemy: ['#e0324f', '#a3122f', '#5e0a1d'],
  player: ['#3a8ff0', '#1f5fc8', '#0f2f72'],
};

const drawImageCover = (
  context: CanvasRenderingContext2D,
  image: HTMLImageElement | undefined,
  x: number,
  y: number,
  width: number,
  height: number,
) => {
  if (!image) return;
  const scale = Math.max(
    width / image.naturalWidth,
    height / image.naturalHeight,
  );
  const sourceWidth = width / scale;
  const sourceHeight = height / scale;
  context.drawImage(
    image,
    (image.naturalWidth - sourceWidth) / 2,
    (image.naturalHeight - sourceHeight) / 2,
    sourceWidth,
    sourceHeight,
    x,
    y,
    width,
    height,
  );
};

const drawRibbonPanel = (
  context: CanvasRenderingContext2D,
  side: Side,
  top: number,
  name: string,
  hearts: number,
  avatar: HTMLImageElement | undefined,
  icons: MatchIcons,
) => {
  const [light, dark, edge] = PANEL_COLORS[side];
  const fill = context.createLinearGradient(0, top, 0, top + PANEL.height);
  fill.addColorStop(0, light);
  fill.addColorStop(1, dark);
  // The ribbon's folded tails, then the band.
  context.fillStyle = edge;
  [PANEL.left - 8, PANEL.left + PANEL.width - 8].forEach((x) => {
    context.beginPath();
    context.moveTo(x, top + 14);
    context.lineTo(x + 16, top + 14);
    context.lineTo(x + 16, top + PANEL.height - 6);
    context.lineTo(x + 8, top + PANEL.height + 6);
    context.lineTo(x, top + PANEL.height - 6);
    context.fill();
  });
  roundRectPath(
    context,
    PANEL.left,
    top,
    PANEL.width,
    PANEL.height,
    PANEL.radius,
  );
  context.fillStyle = fill;
  context.fill();
  context.lineWidth = 3;
  context.strokeStyle = edge;
  context.stroke();

  const avatarX = PANEL.left + 18;
  const avatarY = top - 4;
  roundRectPath(context, avatarX - 3, avatarY - 3, AVATAR + 6, AVATAR + 6, 12);
  context.fillStyle = COLORS.white;
  context.fill();
  context.save();
  roundRectPath(context, avatarX, avatarY, AVATAR, AVATAR, 10);
  context.clip();
  drawImageCover(context, avatar, avatarX, avatarY, AVATAR, AVATAR);
  context.restore();

  const textX = avatarX + AVATAR + 18;
  drawOutlinedText(context, name, {
    x: textX,
    y: top + 30,
    size: 24,
    fontFamily: FONT_FAMILY,
    fill: COLORS.white,
    stroke: COLORS.ink,
    strokeWidth: OUTLINE.thin,
    align: 'left',
    maxWidth: 250,
  });
  for (let index = 0; index < HUD.heartCount; index += 1) {
    drawHeart(
      context,
      icons,
      textX + HEART / 2 + index * (HEART + 6),
      top + 68,
      HEART,
      index < hearts,
    );
  }
};

const drawDeck = (
  context: CanvasRenderingContext2D,
  top: number,
  roster: CardArt['roster'],
  level: string,
) => {
  roundRectPath(context, DECK.left, top, DECK.width, DECK.height, 6);
  context.fillStyle = '#f2f4fb';
  context.fill();
  const rowWidth =
    roster.length * DECK.cardWidth + (roster.length - 1) * DECK.gap;
  const startX = DECK.left + (DECK.width - rowWidth) / 2;
  roster.forEach((portrait, index) => {
    const x = startX + index * (DECK.cardWidth + DECK.gap);
    const y = top + (DECK.height - DECK.cardHeight) / 2;
    roundRectPath(context, x, y, DECK.cardWidth, DECK.cardHeight, 8);
    context.fillStyle = '#4cb43a';
    context.fill();
    context.save();
    roundRectPath(
      context,
      x + 4,
      y + 4,
      DECK.cardWidth - 8,
      DECK.cardHeight - 8,
      6,
    );
    context.clip();
    drawImageCover(
      context,
      portrait,
      x + 4,
      y + 4,
      DECK.cardWidth - 8,
      DECK.cardHeight - 8,
    );
    context.fillStyle = 'rgba(20, 70, 20, 0.78)';
    context.fillRect(x + 4, y + DECK.cardHeight - 26, DECK.cardWidth - 8, 22);
    context.restore();
    drawOutlinedText(context, level, {
      x: x + DECK.cardWidth / 2,
      y: y + DECK.cardHeight - 15,
      size: 15,
      fontFamily: FONT_FAMILY,
      fill: COLORS.white,
      stroke: COLORS.ink,
      strokeWidth: 3,
    });
  });
};

const drawGreenButton = (
  context: CanvasRenderingContext2D,
  label: string,
  clock: number,
) => {
  const pulse = 1 + Math.sin(clock * 5) * 0.03;
  const centerX = BUTTON.x + BUTTON.width / 2;
  const centerY = BUTTON.y + BUTTON.height / 2;
  context.save();
  context.translate(centerX, centerY);
  context.scale(pulse, pulse);
  roundRectPath(
    context,
    -BUTTON.width / 2,
    -BUTTON.height / 2 + 5,
    BUTTON.width,
    BUTTON.height,
    10,
  );
  context.fillStyle = '#2c7a1d';
  context.fill();
  const fill = context.createLinearGradient(
    0,
    -BUTTON.height / 2,
    0,
    BUTTON.height / 2,
  );
  fill.addColorStop(0, '#7fe04a');
  fill.addColorStop(1, '#3ea52b');
  roundRectPath(
    context,
    -BUTTON.width / 2,
    -BUTTON.height / 2,
    BUTTON.width,
    BUTTON.height,
    10,
  );
  context.fillStyle = fill;
  context.fill();
  context.lineWidth = 2.5;
  context.strokeStyle = '#1c5512';
  context.stroke();
  drawOutlinedText(context, label, {
    x: 0,
    y: 1,
    size: 26,
    fontFamily: FONT_FAMILY,
    fill: COLORS.white,
    stroke: '#1c5512',
    strokeWidth: OUTLINE.regular,
    maxWidth: BUTTON.width - 20,
  });
  context.restore();
  drawTapHint(
    context,
    { x: centerX + 65, y: centerY - 6 },
    clock,
    BUTTON_POINTER,
  );
};

const drawBanner = (
  context: CanvasRenderingContext2D,
  label: string,
  isWon: boolean,
  emblem: HTMLImageElement | undefined,
  age: number,
) => {
  const pop = Math.max(0.2, easeOutBack(clamp01(age / POP_SECONDS)));
  const centerX = STAGE.width / 2;
  context.save();
  context.translate(centerX, BANNER.y);
  context.scale(pop, pop);
  context.translate(-centerX, -BANNER.y);
  if (emblem) {
    const height = (EMBLEM.width * emblem.naturalHeight) / emblem.naturalWidth;
    context.filter = isWon ? 'none' : 'grayscale(1) brightness(0.75)';
    context.drawImage(emblem, EMBLEM.x, EMBLEM.y, EMBLEM.width, height);
    context.filter = 'none';
  }
  const fill = context.createLinearGradient(
    0,
    BANNER.y,
    0,
    BANNER.y + BANNER.height,
  );
  fill.addColorStop(0, isWon ? '#8a3fd6' : '#5b5b68');
  fill.addColorStop(1, isWon ? '#5a1fa3' : '#3a3a44');
  context.beginPath();
  context.moveTo(BANNER.x + 16, BANNER.y);
  context.lineTo(BANNER.x + BANNER.width - 16, BANNER.y);
  context.lineTo(BANNER.x + BANNER.width, BANNER.y + BANNER.height / 2);
  context.lineTo(BANNER.x + BANNER.width - 16, BANNER.y + BANNER.height);
  context.lineTo(BANNER.x + 16, BANNER.y + BANNER.height);
  context.lineTo(BANNER.x, BANNER.y + BANNER.height / 2);
  context.closePath();
  context.fillStyle = fill;
  context.fill();
  context.lineWidth = 4;
  context.strokeStyle = isWon ? '#f5c431' : '#9a9aa6';
  context.stroke();
  drawOutlinedText(context, label, {
    x: centerX,
    y: BANNER.y + BANNER.height / 2 + 1,
    size: 34,
    fontFamily: FONT_FAMILY,
    fill: COLORS.white,
    stroke: COLORS.ink,
    strokeWidth: OUTLINE.regular,
    maxWidth: BANNER.width - 40,
  });
  context.restore();
};

/** The result screen of a match: both decks, the shield emblem, Victory / Defeat, Continue. */
export const drawEndCard = (
  context: CanvasRenderingContext2D,
  state: GameState,
  copy: CardCopy,
  names: { player: string; rival: string },
  art: CardArt,
) => {
  if (state.phase !== 'won' && state.phase !== 'lost') return;
  const isWon = state.phase === 'won';
  context.fillStyle = 'rgba(8, 6, 20, 0.62)';
  fillViewport(context);
  drawRibbonPanel(
    context,
    'enemy',
    RIVAL_TOP,
    names.rival,
    state.enemyHearts,
    art.avatarRival,
    art.icons,
  );
  drawDeck(context, RIVAL_TOP + PANEL.height + 1, art.roster, copy.level);
  drawBanner(
    context,
    isWon ? copy.victory : copy.defeat,
    isWon,
    art.emblem,
    state.phaseTime,
  );
  drawRibbonPanel(
    context,
    'player',
    PLAYER_TOP,
    names.player,
    state.playerHearts,
    art.avatarPlayer,
    art.icons,
  );
  drawDeck(context, PLAYER_TOP + PANEL.height + 1, art.roster, copy.level);
  drawGreenButton(context, copy.cta, state.clock);
};

/** Before the round: the king of the arena greets the player, as the game's own tutorial does. */
export const drawStartCard = (
  context: CanvasRenderingContext2D,
  state: GameState,
  copy: CardCopy,
  art: CardArt,
) => {
  if (state.phase !== 'ready') return;
  context.fillStyle = 'rgba(8, 6, 20, 0.5)';
  fillViewport(context);
  if (art.king) {
    const width =
      (KING.height * art.king.naturalWidth) / art.king.naturalHeight;
    context.drawImage(art.king, KING.x, KING.y, width, KING.height);
  }
  context.save();
  context.shadowColor = 'rgba(0, 0, 0, 0.35)';
  context.shadowOffsetY = 4;
  roundRectPath(context, BUBBLE.x, BUBBLE.y, BUBBLE.width, BUBBLE.height, 12);
  context.fillStyle = '#f7f9ff';
  context.fill();
  context.restore();
  context.font = `700 20px ${FONT_FAMILY}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#2a3566';
  context.fillText(
    copy.title,
    STAGE.width / 2,
    BUBBLE.y + 26,
    BUBBLE.width - 30,
  );
  context.font = `700 15px ${FONT_FAMILY}`;
  context.fillStyle = '#5b6593';
  context.fillText(
    copy.subtitle,
    STAGE.width / 2,
    BUBBLE.y + 52,
    BUBBLE.width - 30,
  );

  const pulse = 1 + Math.sin(state.clock * 4) * 0.05;
  context.save();
  context.translate(STAGE.width / 2, 700);
  context.scale(pulse, pulse);
  drawOutlinedText(context, copy.tapToPlay, {
    x: 0,
    y: 0,
    size: 36,
    fontFamily: FONT_FAMILY,
    fill: COLORS.white,
    stroke: COLORS.ink,
    strokeWidth: OUTLINE.regular,
  });
  context.restore();
  drawTapHint(
    context,
    { x: STAGE.width / 2 + 40, y: 760 },
    state.clock,
    POINTER,
  );
};
