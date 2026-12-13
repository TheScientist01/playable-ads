/**
 * The menu. Dish art is the real Cooking Diary food art (the webshop's donut and cut-outs of the
 * "Chef Store" share image), replaceable in settings; prices and timings are the mini-game's own,
 * tuned in `test/balance.test.ts`.
 */

export const DISH_IDS = ['juice', 'donut', 'sandwich', 'chicken'] as const;

export type DishId = (typeof DISH_IDS)[number];

export type StationKind = 'machine' | 'tray' | 'board' | 'grill';

export type DishSpec = {
  station: StationKind;
  price: number;
  /** 0 = ready the moment the station is tapped. */
  cookSeconds: number;
  /** Seconds a ready dish survives before it burns; `null` never burns. */
  burnSeconds: number | null;
  /** Customers served before this dish appears in orders. */
  unlockAfterServed: number;
};

export const DISHES: Record<DishId, DishSpec> = {
  juice: {
    station: 'machine',
    price: 10,
    cookSeconds: 2,
    burnSeconds: null,
    unlockAfterServed: 0,
  },
  donut: {
    station: 'tray',
    price: 8,
    cookSeconds: 0,
    burnSeconds: null,
    unlockAfterServed: 0,
  },
  sandwich: {
    station: 'board',
    price: 14,
    cookSeconds: 1.4,
    burnSeconds: null,
    unlockAfterServed: 2,
  },
  chicken: {
    station: 'grill',
    price: 20,
    cookSeconds: 3,
    burnSeconds: 5,
    unlockAfterServed: 3,
  },
};

/** Station order on the 2×2 kitchen grid: top-left, top-right, bottom-left, bottom-right. */
export const STATION_ORDER: readonly DishId[] = [
  'juice',
  'chicken',
  'sandwich',
  'donut',
];

/** The first customers' orders are scripted so the tutorial teaches one thing at a time. */
export const SCRIPTED_ORDERS: readonly (readonly DishId[])[] = [
  ['juice'],
  ['donut'],
  ['juice', 'donut'],
];
