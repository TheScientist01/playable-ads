import { drawParticles } from '../../../../runtime/effects';

import { PANEL, ROOM, STAGE } from '../config';
import { revealFrame } from '../reveal';
import { currentHint, type HintKind } from '../tutorial';
import {
  type CardArt,
  type CardCopy,
  drawEndCard,
  drawStartCard,
} from './draw-cards';
import {
  drawCelebration,
  drawCozyBanner,
  drawHint,
  drawPoofs,
} from './draw-fx';
import { drawHud } from './draw-hud';
import { drawPanel, type TabImages } from './draw-panel';
import {
  drawDraggedPiece,
  drawPlacementGuide,
  drawPlacedPieces,
  drawRoomPreview,
  type PieceImages,
} from './draw-pieces';
import { createRoomLayer, drawBackdrop } from './draw-room';
import { COLORS, WALLPAPERS } from './theme';

import type { WallpaperId } from '../catalog';
import type { GameState } from '../types';

/** Every string the canvas draws, already resolved from the block's translations. */
export type GameCopy = {
  cozy: string;
  hints: Record<HintKind, string>;
  cards: CardCopy;
};

export type RenderInput = {
  copy: GameCopy;
  pieceImages: PieceImages;
  tabImages: TabImages;
  heart: HTMLImageElement | undefined;
  star: HTMLImageElement | undefined;
  cardArt: CardArt;
};

const drawSweep = (
  context: CanvasRenderingContext2D,
  x: number,
  state: GameState,
  input: RenderInput,
) => {
  context.save();
  const glow = context.createLinearGradient(x - 34, 0, x + 34, 0);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0)');
  glow.addColorStop(0.5, COLORS.sparkle);
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.fillStyle = glow;
  context.fillRect(x - 34, ROOM.top, 68, ROOM.bottom - ROOM.top);
  context.fillStyle = COLORS.white;
  context.fillRect(x - 2, ROOM.top, 4, ROOM.bottom - ROOM.top);
  for (let i = 0; i < 7; i += 1) {
    const sprite = i % 2 ? input.heart : input.star;
    if (!sprite) continue;
    const phase = state.clock * 8 + i * 2;
    const size = 32 + Math.sin(phase) * 10;
    const y = ROOM.top + (ROOM.bottom - ROOM.top) * ((i + 0.5) / 7);
    context.drawImage(
      sprite,
      x - size / 2 + Math.cos(phase) * 14,
      y - size / 2,
      size,
      size,
    );
  }
  context.restore();
};

/**
 * Draws a frame of the home designer: the room (cached per wallpaper), the placed pieces back to
 * front, the panel, the HUD, then the piece under the finger and the effects on top.
 */
export const createRenderer = () => {
  const rooms = new Map<WallpaperId, HTMLCanvasElement | null>();
  let lastRatio = 0;

  const roomLayer = (wallpaper: WallpaperId, pixelRatio: number) => {
    if (lastRatio !== pixelRatio) {
      rooms.clear();
      lastRatio = pixelRatio;
    }
    if (!rooms.has(wallpaper)) {
      rooms.set(wallpaper, createRoomLayer(WALLPAPERS[wallpaper], pixelRatio));
    }
    return rooms.get(wallpaper) ?? null;
  };

  const drawFrame = (
    context: CanvasRenderingContext2D,
    state: GameState,
    input: RenderInput,
  ) => {
    const pixelRatio = context.getTransform().a || 1;
    const room = roomLayer(state.wallpaper, pixelRatio);
    drawBackdrop(context);
    const drawLayout = () => {
      if (room) context.drawImage(room, 0, 0, STAGE.width, STAGE.height);
      drawPlacedPieces(context, state, input.pieceImages);
    };
    const reveal = revealFrame(state);
    if (reveal) {
      const before = roomLayer(state.options.wallpaper, pixelRatio);
      if (before) context.drawImage(before, 0, 0, STAGE.width, STAGE.height);
      context.save();
      if (reveal.panelExit < 1) {
        context.globalAlpha = 1 - reveal.panelExit;
        drawLayout();
        context.translate(
          0,
          (STAGE.height - PANEL.top + PANEL.tabRadius + 10) * reveal.panelExit,
        );
        drawPanel(context, state, input.pieceImages, input.tabImages);
      } else {
        const x = STAGE.width * reveal.sweep;
        context.beginPath();
        context.rect(0, 0, x, STAGE.height);
        context.clip();
        drawLayout();
      }
      context.restore();
      if (reveal.sweep > 0 && reveal.sweep < 1) {
        drawSweep(context, STAGE.width * reveal.sweep, state, input);
      }
      drawParticles(context, state.particles);
      return;
    }

    drawLayout();
    if (state.options.isAd && state.phase === 'ready') {
      drawRoomPreview(context, input.pieceImages, state.clock);
      return;
    }
    const hint = currentHint(state);
    if (state.options.isAd)
      drawPlacementGuide(context, state, input.pieceImages, hint);
    drawPoofs(context, state);
    drawPanel(context, state, input.pieceImages, input.tabImages);
    drawHud(context, state, input.heart);
    drawDraggedPiece(context, state, input.pieceImages);
    drawParticles(context, state.particles);
    drawCelebration(context, state, input.heart, input.star);
    drawCozyBanner(context, state, input.copy.cozy);
    drawHint(context, state, hint, input.copy.hints);
  };

  return (
    context: CanvasRenderingContext2D,
    state: GameState,
    input: RenderInput,
  ) => {
    drawFrame(context, state, input);
    drawStartCard(context, state, input.copy.cards, input.cardArt);
    drawEndCard(context, state, input.copy.cards, input.cardArt);
  };
};

export type Renderer = ReturnType<typeof createRenderer>;
