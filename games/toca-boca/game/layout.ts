import {
  FRIEND_IDS,
  FURNITURE_IDS,
  type PieceId,
  TABS,
  type TabId,
  WALLPAPER_IDS,
  type WallpaperId,
} from './catalog';
import { HUD, PANEL } from './config';

import type { Point } from '../../../runtime/types';

const HALF = 2;

export type Rect = { x: number; y: number; width: number; height: number };

export const isInRect = (point: Point, rect: Rect) =>
  point.x >= rect.x &&
  point.x <= rect.x + rect.width &&
  point.y >= rect.y &&
  point.y <= rect.y + rect.height;

export const tabCenter = (tab: TabId): Point => ({
  x: PANEL.tabStartX + TABS.indexOf(tab) * PANEL.tabGap,
  y: PANEL.tabY,
});

export const tabAt = (point: Point): TabId | null =>
  TABS.find((tab) => {
    const center = tabCenter(tab);
    return (
      Math.hypot(point.x - center.x, point.y - center.y) <= PANEL.tabRadius
    );
  }) ?? null;

const gridWidth =
  PANEL.grid.columns * PANEL.grid.cardSize +
  (PANEL.grid.columns - 1) * PANEL.grid.gap;

/** The n-th card of the inventory grid. */
export const cardRect = (index: number): Rect => ({
  x:
    (PANEL.left + PANEL.right - gridWidth) / HALF +
    (index % PANEL.grid.columns) * (PANEL.grid.cardSize + PANEL.grid.gap),
  y:
    PANEL.grid.top +
    Math.floor(index / PANEL.grid.columns) *
      (PANEL.grid.cardSize + PANEL.grid.gap),
  width: PANEL.grid.cardSize,
  height: PANEL.grid.cardSize,
});

export const cardCenter = (index: number): Point => {
  const rect = cardRect(index);
  return { x: rect.x + rect.width / HALF, y: rect.y + rect.height / HALF };
};

/** The pieces a tab's cards show, in order. */
export const piecesOfTab = (tab: TabId): readonly PieceId[] => {
  if (tab === 'furniture') return FURNITURE_IDS;
  if (tab === 'friends') return FRIEND_IDS;
  return [];
};

export const cardAt = (point: Point, count: number) => {
  for (let index = 0; index < count; index += 1) {
    if (isInRect(point, cardRect(index))) return index;
  }
  return null;
};

export const wallpaperAt = (point: Point): WallpaperId | null => {
  const index = cardAt(point, WALLPAPER_IDS.length);
  return index === null ? null : (WALLPAPER_IDS[index] ?? null);
};

export const isOnDoneButton = (point: Point) =>
  Math.hypot(point.x - HUD.done.x, point.y - HUD.done.y) <= HUD.done.radius;
