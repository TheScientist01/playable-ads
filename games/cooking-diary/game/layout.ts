import { CUSTOMERS, HUD, KITCHEN, STATION_LAYOUTS } from './config';

import type { Point } from '../../../runtime/types';

const HALF = 2;
const HEARTS_COLUMN_WIDTH = 28;
const BUBBLE_TAIL = 12;

export type Rect = { x: number; y: number; width: number; height: number };

export const isInRect = (point: Point, rect: Rect) =>
  point.x >= rect.x &&
  point.x <= rect.x + rect.width &&
  point.y >= rect.y &&
  point.y <= rect.y + rect.height;

const ORIGIN_RECT: Rect = { x: 0, y: 0, width: 0, height: 0 };
const ORIGIN: Point = { x: 0, y: 0 };

/** Where a tap starts cooking: the appliance drawn on its counter. */
export const applianceRect = (index: number): Rect =>
  STATION_LAYOUTS[index]?.appliance ?? ORIGIN_RECT;

export const applianceCenter = (index: number): Point => {
  const rect = applianceRect(index);
  return { x: rect.x + rect.width / HALF, y: rect.y + rect.height / HALF };
};

/** The two plates (or the grill's pans) where finished dishes wait. */
export const slotCenter = (stationIndex: number, slotIndex: number): Point =>
  STATION_LAYOUTS[stationIndex]?.slots[slotIndex] ?? ORIGIN;

export const isFrontStation = (index: number) =>
  STATION_LAYOUTS[index]?.isFront ?? false;

export const slotAt = (
  point: Point,
  stationCount: number,
): { station: number; slot: number } | null => {
  for (let station = 0; station < stationCount; station += 1) {
    const slots = STATION_LAYOUTS[station]?.slots ?? [];
    for (let slot = 0; slot < slots.length; slot += 1) {
      const center = slotCenter(station, slot);
      if (
        Math.hypot(point.x - center.x, point.y - center.y) <=
        KITCHEN.slotHitRadius
      ) {
        return { station, slot };
      }
    }
  }
  return null;
};

export const applianceAt = (point: Point, stationCount: number) => {
  for (let station = 0; station < stationCount; station += 1) {
    if (isInRect(point, applianceRect(station))) return station;
  }
  return null;
};

/** A customer's head (coins fly from here). */
export const customerCenter = (slot: number): Point => ({
  x: CUSTOMERS.slotCenters[slot] ?? 0,
  y: CUSTOMERS.headTop + CUSTOMERS.bubble.height / HALF,
});

/** The order bubble floats above the customer's head, its tail pointing down at them. */
export const bubbleRect = (slot: number): Rect => ({
  x: (CUSTOMERS.slotCenters[slot] ?? 0) - CUSTOMERS.bubble.width / HALF,
  y: CUSTOMERS.bubble.top,
  width: CUSTOMERS.bubble.width,
  height: CUSTOMERS.bubble.height,
});

export const bubbleTail = BUBBLE_TAIL;

/** Centre of the n-th dish icon of an order with `count` dishes, right of the hearts column. */
export const orderDishCenter = (
  slot: number,
  index: number,
  count: number,
): Point => {
  const bubble = bubbleRect(slot);
  const areaLeft = bubble.x + HEARTS_COLUMN_WIDTH;
  const areaWidth = bubble.width - HEARTS_COLUMN_WIDTH;
  const step = areaWidth / count;
  return {
    x: areaLeft + step * index + step / HALF,
    y: bubble.y + bubble.height / HALF,
  };
};

export const heartsColumnX = (slot: number) =>
  bubbleRect(slot).x + HEARTS_COLUMN_WIDTH / HALF + 2;

export const coinBarCenter: Point = {
  x: HUD.coinBar.x + HUD.coinBar.width / HALF,
  y: HUD.coinBar.y + HUD.coinBar.height / HALF,
};

export const coinIconCenter: Point = { x: HUD.coinIcon.x, y: HUD.coinIcon.y };
