import {
  drawOutlinedText,
  roundRectPath,
} from '../../../../runtime/canvas-text';
import { clamp01, easeOutBack } from '../../../../runtime/easing';
import { drawTapHint } from '../../../../runtime/tutorial-hand';

import { ROOM, STAGE } from '../config';
import { COLORS, FONT_FAMILY, OUTLINE } from './theme';

import type { GameState } from '../types';

/** Toca Boca World's look: flat pastels, thick dark outlines, chunky white pills, the logo. */
export type CardCopy = {
  title: string;
  subtitle: string;
  play: string;
  done: string;
  /** Written under the photo of the room. */
  caption: string;
  cta: string;
};

export type CardArt = {
  logo: HTMLImageElement | undefined;
  friend: HTMLImageElement | undefined;
};

const POLAROID = {
  x: 70,
  y: 196,
  width: 400,
  height: 420,
  border: 18,
  bottom: 64,
} as const;
const PILL = { x: 110, y: 830, width: 320, height: 70 } as const;
const LOGO_SIZE = 96;
const POP_SECONDS = 0.5;
const TILT = -0.05;
const HAND_STYLE = {
  fill: COLORS.white,
  outline: COLORS.ink,
  ripple: COLORS.white,
};

let snapshot: HTMLCanvasElement | null = null;

/**
 * Copies the decorated room out of the frame drawn so far, once per finished round, so the end card
 * can show it as a photo — Toca World's camera moment.
 */
const takeSnapshot = (context: CanvasRenderingContext2D, state: GameState) => {
  if (typeof document === 'undefined') return null;
  const ratio = context.getTransform().a || 1;
  const key = `${state.options.seed}:${state.placed.length}:${state.wallpaper}`;
  if (snapshot?.dataset.key === key) return snapshot;
  const width = ROOM.right - ROOM.left;
  const height = ROOM.bottom - ROOM.top;
  const copy = document.createElement('canvas');
  copy.width = Math.round(width * ratio);
  copy.height = Math.round(height * ratio);
  copy
    .getContext('2d')
    ?.drawImage(
      context.canvas,
      ROOM.left * ratio,
      ROOM.top * ratio,
      width * ratio,
      height * ratio,
      0,
      0,
      copy.width,
      copy.height,
    );
  copy.dataset.key = key;
  snapshot = copy;
  return copy;
};

const drawPill = (
  context: CanvasRenderingContext2D,
  label: string,
  fill: string,
  textColor: string,
  clock: number,
) => {
  const pulse = 1 + Math.sin(clock * 5) * 0.03;
  const centerX = PILL.x + PILL.width / 2;
  const centerY = PILL.y + PILL.height / 2;
  context.save();
  context.translate(centerX, centerY);
  context.scale(pulse, pulse);
  roundRectPath(
    context,
    -PILL.width / 2,
    -PILL.height / 2 + 5,
    PILL.width,
    PILL.height,
    PILL.height / 2,
  );
  context.fillStyle = COLORS.ink;
  context.fill();
  roundRectPath(
    context,
    -PILL.width / 2,
    -PILL.height / 2,
    PILL.width,
    PILL.height,
    PILL.height / 2,
  );
  context.fillStyle = fill;
  context.fill();
  context.lineWidth = OUTLINE.thin;
  context.strokeStyle = COLORS.ink;
  context.stroke();
  context.font = `800 28px ${FONT_FAMILY}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = textColor;
  context.fillText(label, 0, 1, PILL.width - 40);
  context.restore();
  drawTapHint(context, { x: centerX + 110, y: centerY + 8 }, clock, HAND_STYLE);
};

const drawLogo = (
  context: CanvasRenderingContext2D,
  logo: HTMLImageElement | undefined,
  y: number,
) => {
  if (!logo) return;
  const x = (STAGE.width - LOGO_SIZE) / 2;
  context.save();
  roundRectPath(context, x, y, LOGO_SIZE, LOGO_SIZE, 22);
  context.clip();
  context.drawImage(logo, x, y, LOGO_SIZE, LOGO_SIZE);
  context.restore();
  roundRectPath(context, x, y, LOGO_SIZE, LOGO_SIZE, 22);
  context.lineWidth = OUTLINE.thin;
  context.strokeStyle = COLORS.ink;
  context.stroke();
};

const drawTitle = (
  context: CanvasRenderingContext2D,
  label: string,
  y: number,
) =>
  drawOutlinedText(context, label, {
    x: STAGE.width / 2,
    y,
    size: 44,
    fontFamily: FONT_FAMILY,
    weight: 800,
    fill: COLORS.white,
    stroke: COLORS.ink,
    strokeWidth: OUTLINE.heavy,
    dropOffset: 4,
    maxWidth: STAGE.width - 60,
  });

/** The room is done: it comes back as a tilted photo, the logo, and the pill that opens the store. */
export const drawEndCard = (
  context: CanvasRenderingContext2D,
  state: GameState,
  copy: CardCopy,
  art: CardArt,
) => {
  if (state.phase !== 'done') return;
  const photo = takeSnapshot(context, state);
  context.fillStyle = 'rgba(31, 31, 39, 0.55)';
  context.fillRect(0, 0, STAGE.width, STAGE.height);

  drawLogo(context, art.logo, 40);
  drawTitle(context, copy.done, 164);

  const pop = Math.max(
    0.2,
    easeOutBack(clamp01(state.phaseTime / POP_SECONDS)),
  );
  const centerX = POLAROID.x + POLAROID.width / 2;
  const centerY = POLAROID.y + POLAROID.height / 2 + 30;
  context.save();
  context.translate(centerX, centerY);
  context.rotate(TILT);
  context.scale(pop, pop);
  context.translate(-POLAROID.width / 2, -POLAROID.height / 2);
  roundRectPath(context, 0, 6, POLAROID.width, POLAROID.height, 8);
  context.fillStyle = 'rgba(31, 31, 39, 0.35)';
  context.fill();
  roundRectPath(context, 0, 0, POLAROID.width, POLAROID.height, 8);
  context.fillStyle = COLORS.white;
  context.fill();
  context.lineWidth = OUTLINE.thin;
  context.strokeStyle = COLORS.ink;
  context.stroke();
  const inner = POLAROID.width - POLAROID.border * 2;
  const innerHeight = POLAROID.height - POLAROID.border - POLAROID.bottom;
  if (photo) {
    context.drawImage(
      photo,
      POLAROID.border,
      POLAROID.border,
      inner,
      innerHeight,
    );
  }
  context.strokeRect(POLAROID.border, POLAROID.border, inner, innerHeight);
  context.font = `800 26px ${FONT_FAMILY}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = COLORS.ink;
  context.fillText(
    copy.caption,
    POLAROID.width / 2,
    POLAROID.height - POLAROID.bottom / 2,
    inner,
  );
  context.restore();

  if (art.friend) {
    const height = 230;
    const width = (height * art.friend.naturalWidth) / art.friend.naturalHeight;
    const hop = Math.abs(Math.sin(state.clock * 6)) * 14;
    context.drawImage(
      art.friend,
      STAGE.width - width - 6,
      600 - hop,
      width,
      height,
    );
  }
  drawPill(context, copy.cta, COLORS.check, COLORS.white, state.clock);
};

/** Before the round: the logo, the invitation, and a white pill to start decorating. */
export const drawStartCard = (
  context: CanvasRenderingContext2D,
  state: GameState,
  copy: CardCopy,
  art: CardArt,
) => {
  if (state.phase !== 'ready') return;
  context.fillStyle = 'rgba(31, 31, 39, 0.45)';
  context.fillRect(0, 0, STAGE.width, STAGE.height);
  drawLogo(context, art.logo, 150);
  drawTitle(context, copy.title, 320);
  context.font = `700 22px ${FONT_FAMILY}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = COLORS.white;
  context.fillText(copy.subtitle, STAGE.width / 2, 376, STAGE.width - 80);
  drawPill(context, copy.play, COLORS.white, COLORS.ink, state.clock);
};
