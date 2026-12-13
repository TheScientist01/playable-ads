import { roundRectPath } from '../../../../runtime/canvas-text';

import { TABS, type TabId, WALLPAPER_IDS } from '../catalog';
import { PANEL } from '../config';
import { cardRect, piecesOfTab, tabCenter } from '../layout';
import { isPlaced, pieceSize } from '../room';
import { drawWallpaper } from './draw-room';
import { COLORS, OUTLINE, WALLPAPERS } from './theme';

import type { GameState } from '../types';
import type { PieceImages } from './draw-pieces';

export type TabImages = Partial<Record<TabId, HTMLImageElement>>;

const PANEL_RADIUS = 26;
const CARD_RADIUS = 18;
const CARD_PADDING = 10;
const TAB_ICON = 34;
const CHECK_RADIUS = 13;
const SWATCH_SCALE = 0.45;

const drawTab = (
  context: CanvasRenderingContext2D,
  tab: TabId,
  isActive: boolean,
  icon: HTMLImageElement | undefined,
) => {
  const { x, y } = tabCenter(tab);
  context.beginPath();
  context.arc(x, y + 3, PANEL.tabRadius, 0, Math.PI * 2);
  context.fillStyle = isActive ? COLORS.tabActiveDark : COLORS.cardEdge;
  context.fill();
  context.beginPath();
  context.arc(x, y, PANEL.tabRadius, 0, Math.PI * 2);
  context.fillStyle = isActive ? COLORS.tabActive : COLORS.tab;
  context.fill();
  context.lineWidth = OUTLINE.thin;
  context.strokeStyle = COLORS.ink;
  context.stroke();
  if (!icon) return;
  const scale = TAB_ICON / Math.max(icon.naturalWidth, icon.naturalHeight);
  const width = icon.naturalWidth * scale;
  const height = icon.naturalHeight * scale;
  // The tab icons are grey silhouettes; on the active tab they read white.
  context.globalAlpha = isActive ? 1 : 0.85;
  context.filter = isActive ? 'brightness(2.2)' : 'none';
  context.drawImage(icon, x - width / 2, y - height / 2, width, height);
  context.filter = 'none';
  context.globalAlpha = 1;
};

const drawCheck = (context: CanvasRenderingContext2D, x: number, y: number) => {
  context.beginPath();
  context.arc(x, y, CHECK_RADIUS, 0, Math.PI * 2);
  context.fillStyle = COLORS.check;
  context.fill();
  context.lineWidth = 2.5;
  context.strokeStyle = COLORS.ink;
  context.stroke();
  context.beginPath();
  context.moveTo(x - 6, y);
  context.lineTo(x - 1.5, y + 5);
  context.lineTo(x + 7, y - 5);
  context.lineWidth = 3;
  context.strokeStyle = COLORS.white;
  context.stroke();
};

const drawCardBase = (
  context: CanvasRenderingContext2D,
  index: number,
  isSelected: boolean,
) => {
  const rect = cardRect(index);
  roundRectPath(context, rect.x, rect.y, rect.width, rect.height, CARD_RADIUS);
  context.fillStyle = COLORS.card;
  context.fill();
  context.lineWidth = isSelected ? OUTLINE.regular : 2;
  context.strokeStyle = isSelected ? COLORS.tabActive : COLORS.cardEdge;
  context.stroke();
  return rect;
};

const drawPieceCards = (
  context: CanvasRenderingContext2D,
  state: GameState,
  images: PieceImages,
) => {
  piecesOfTab(state.tab).forEach((piece, index) => {
    const rect = drawCardBase(context, index, false);
    const image = images[piece];
    const used = isPlaced(state, piece) || state.drag?.piece === piece;
    if (image) {
      const { width, height } = pieceSize(piece);
      const fit = (rect.width - CARD_PADDING * 2) / Math.max(width, height);
      context.drawImage(
        image,
        rect.x + rect.width / 2 - (width * fit) / 2,
        rect.y + rect.height / 2 - (height * fit) / 2,
        width * fit,
        height * fit,
      );
    }
    if (!used) return;
    roundRectPath(
      context,
      rect.x,
      rect.y,
      rect.width,
      rect.height,
      CARD_RADIUS,
    );
    context.fillStyle = COLORS.cardUsed;
    context.fill();
    drawCheck(context, rect.x + rect.width - 16, rect.y + 16);
  });
};

const drawSwatches = (context: CanvasRenderingContext2D, state: GameState) => {
  WALLPAPER_IDS.forEach((wallpaper, index) => {
    const rect = drawCardBase(context, index, wallpaper === state.wallpaper);
    context.save();
    roundRectPath(
      context,
      rect.x + 8,
      rect.y + 8,
      rect.width - 16,
      rect.height - 16,
      CARD_RADIUS - 6,
    );
    context.clip();
    drawWallpaper(
      context,
      WALLPAPERS[wallpaper],
      rect.x,
      rect.y,
      rect.width,
      rect.height,
      SWATCH_SCALE,
    );
    context.restore();
  });
};

/** The cream inventory panel: round category tabs on its edge, a grid of cards or swatches. */
export const drawPanel = (
  context: CanvasRenderingContext2D,
  state: GameState,
  pieceImages: PieceImages,
  tabImages: TabImages,
) => {
  const width = PANEL.right - PANEL.left;
  const height = PANEL.bottom - PANEL.top;
  roundRectPath(
    context,
    PANEL.left,
    PANEL.top + 5,
    width,
    height,
    PANEL_RADIUS,
  );
  context.fillStyle = COLORS.cardEdge;
  context.fill();
  roundRectPath(context, PANEL.left, PANEL.top, width, height, PANEL_RADIUS);
  context.fillStyle = COLORS.panel;
  context.fill();
  context.lineWidth = OUTLINE.thin;
  context.strokeStyle = COLORS.panelEdge;
  context.stroke();

  if (state.tab === 'paint') drawSwatches(context, state);
  else drawPieceCards(context, state, pieceImages);
  TABS.forEach((tab) =>
    drawTab(context, tab, tab === state.tab, tabImages[tab]),
  );
};
