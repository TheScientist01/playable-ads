import {
  drawOutlinedText,
  roundRectPath,
} from '../../../../runtime/canvas-text';
import { clamp01, pulse } from '../../../../runtime/easing';

import { HUD, STAGE } from '../config';
import { heartCenter, lostHeartIndex } from '../layout';
import { HEART_SHATTER_AT, timerSeconds } from '../session';
import { drawHeart, drawMatchIcon, type MatchIcons } from './match-icons';
import { COLORS, FONT_FAMILY, OUTLINE } from './theme';

import type { GameState, Side } from '../types';
import type { HeroImages } from './draw-unit';

const SECONDS_PER_MINUTE = 60;
const NAME_SIZE = 20;
const LEAGUE_SIZE = 16;
const VERSUS_SIZE = 42;
const TIMER_SIZE = 30;
const AVATAR_RADIUS = 10;
const NAME_MAX_WIDTH = 150;
const HEART_GROW = 0.6;

export type HudCopy = {
  playerName: string;
  playerLeague: string;
  rivalName: string;
  rivalLeague: string;
  versus: string;
};

export const formatClock = (seconds: number) => {
  const whole = Math.ceil(seconds);
  const minutes = Math.floor(whole / SECONDS_PER_MINUTE);
  const rest = whole % SECONDS_PER_MINUTE;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
};

const isHeartFilled = (side: Side, index: number, hearts: number) =>
  side === 'player' ? index >= HUD.heartCount - hearts : index < hearts;

/** The heart being lost grows and flashes until it shatters (`HEART_SHATTER_AT`). */
const drawHearts = (
  context: CanvasRenderingContext2D,
  state: GameState,
  side: Side,
  icons: MatchIcons,
) => {
  const hearts = side === 'player' ? state.playerHearts : state.enemyHearts;
  const isLosing =
    state.phase === 'finishing' &&
    state.heartLoser === side &&
    state.phaseTime < HEART_SHATTER_AT;
  const losingIndex = isLosing ? lostHeartIndex(side, hearts) : -1;
  const growth = pulse(clamp01(state.phaseTime / HEART_SHATTER_AT) / 2);

  for (let index = 0; index < HUD.heartCount; index += 1) {
    const center = heartCenter(side, index);
    const scale = index === losingIndex ? 1 + growth * HEART_GROW : 1;
    drawHeart(
      context,
      icons,
      center.x,
      center.y,
      HUD.heartSize * scale,
      isHeartFilled(side, index, hearts),
    );
  }
};

const drawAvatar = (
  context: CanvasRenderingContext2D,
  x: number,
  image: HTMLImageElement | undefined,
  edge: string,
) => {
  const y = HUD.barTop + (HUD.barHeight - HUD.avatarSize) / 2;
  context.save();
  roundRectPath(context, x, y, HUD.avatarSize, HUD.avatarSize, AVATAR_RADIUS);
  context.fillStyle = COLORS.ink;
  context.fill();
  context.clip();
  if (image) context.drawImage(image, x, y, HUD.avatarSize, HUD.avatarSize);
  context.restore();
  roundRectPath(context, x, y, HUD.avatarSize, HUD.avatarSize, AVATAR_RADIUS);
  context.lineWidth = 3;
  context.strokeStyle = edge;
  context.stroke();
};

const drawTopBar = (
  context: CanvasRenderingContext2D,
  copy: HudCopy,
  images: HeroImages,
  icons: MatchIcons,
) => {
  const left = HUD.barInset;
  const width = STAGE.width - HUD.barInset * 2;
  const bar = context.createLinearGradient(
    0,
    HUD.barTop,
    0,
    HUD.barTop + HUD.barHeight,
  );
  bar.addColorStop(0, COLORS.barTop);
  bar.addColorStop(1, COLORS.barBottom);
  roundRectPath(context, left, HUD.barTop, width, HUD.barHeight, 16);
  context.fillStyle = bar;
  context.fill();
  context.lineWidth = 3;
  context.strokeStyle = COLORS.barEdge;
  context.stroke();

  const avatarInset = left + 10;
  const rivalAvatarX = left + width - 10 - HUD.avatarSize;
  drawAvatar(context, avatarInset, images.alice, COLORS.playerLeague);
  drawAvatar(context, rivalAvatarX, images.volkov, COLORS.rivalLeague);

  const nameY = HUD.barTop + 21;
  const leagueY = HUD.barTop + 45;
  const playerTextX = avatarInset + HUD.avatarSize + 10;
  const rivalTextX = rivalAvatarX - 10;
  const text = {
    fontFamily: FONT_FAMILY,
    stroke: COLORS.ink,
    maxWidth: NAME_MAX_WIDTH,
  };
  drawOutlinedText(context, copy.playerName, {
    ...text,
    x: playerTextX,
    y: nameY,
    size: NAME_SIZE,
    fill: COLORS.white,
    strokeWidth: OUTLINE.thin,
    align: 'left',
  });
  drawOutlinedText(context, copy.playerLeague, {
    ...text,
    x: playerTextX,
    y: leagueY,
    size: LEAGUE_SIZE,
    fill: COLORS.playerLeague,
    strokeWidth: OUTLINE.thin,
    align: 'left',
  });
  drawOutlinedText(context, copy.rivalName, {
    ...text,
    x: rivalTextX,
    y: nameY,
    size: NAME_SIZE,
    fill: COLORS.white,
    strokeWidth: OUTLINE.thin,
    align: 'right',
  });
  drawOutlinedText(context, copy.rivalLeague, {
    ...text,
    x: rivalTextX,
    y: leagueY,
    size: LEAGUE_SIZE,
    fill: COLORS.rivalLeague,
    strokeWidth: OUTLINE.thin,
    align: 'right',
  });

  const versusY = HUD.barTop + HUD.barHeight / 2;
  if (
    copy.versus.toUpperCase() === 'VS' &&
    drawMatchIcon(context, icons, 'versus', STAGE.width / 2, versusY, 49)
  )
    return;
  const versus = context.createLinearGradient(
    0,
    versusY - VERSUS_SIZE / 2,
    0,
    versusY + VERSUS_SIZE / 2,
  );
  versus.addColorStop(0, COLORS.versusLight);
  versus.addColorStop(1, COLORS.versusDark);
  drawOutlinedText(context, copy.versus, {
    x: STAGE.width / 2,
    y: versusY,
    size: VERSUS_SIZE,
    fontFamily: FONT_FAMILY,
    fill: versus,
    stroke: COLORS.versusEdge,
    strokeWidth: OUTLINE.regular,
    maxWidth: 70,
  });
};

const drawTimer = (context: CanvasRenderingContext2D, state: GameState) => {
  const x = (STAGE.width - HUD.timerWidth) / 2;
  const y = HUD.heartsY - HUD.timerHeight / 2;
  roundRectPath(context, x, y, HUD.timerWidth, HUD.timerHeight, 12);
  context.fillStyle = COLORS.timerFill;
  context.fill();
  drawOutlinedText(context, formatClock(timerSeconds(state)), {
    x: STAGE.width / 2,
    y: HUD.heartsY + 1,
    size: TIMER_SIZE,
    maxWidth: HUD.timerWidth - 14,
    fontFamily: FONT_FAMILY,
    fill: COLORS.white,
    stroke: COLORS.ink,
    strokeWidth: OUTLINE.thin,
  });
};

export const drawHud = (
  context: CanvasRenderingContext2D,
  state: GameState,
  copy: HudCopy,
  images: HeroImages,
  icons: MatchIcons,
) => {
  drawTopBar(context, copy, images, icons);
  drawHearts(context, state, 'player', icons);
  drawHearts(context, state, 'enemy', icons);
  drawTimer(context, state);
};
