/**
 * Every tunable of the home designer that is not a block setting. Layout is in the stage's logical
 * pixels (540×960, a 9:16 phone screen) and follows Toca Boca World's Home Designer: the room on
 * top, the inventory panel with round category tabs below, the green check button to finish.
 */

export const STAGE = { width: 540, height: 960 } as const;

export const ROOM = {
  left: 14,
  right: 526,
  top: 96,
  /** Where the wall meets the baseboard. */
  wallBottom: 430,
  floorTop: 444,
  bottom: 604,
  /** A dropped piece stands with its feet between these two lines. */
  standMin: 500,
  standMax: 598,
  rug: { x: 270, y: 548, radiusX: 150, radiusY: 40 },
} as const;

export const HUD = {
  done: { x: 52, y: 50, radius: 30 },
  progress: { x: 270, y: 50, width: 150, height: 44 },
} as const;

const PANEL_TOP = 632;

export const PANEL = {
  left: 14,
  right: 526,
  top: PANEL_TOP,
  bottom: 946,
  /** Round category tabs sit on the panel's top edge. */
  tabY: PANEL_TOP - 4,
  tabRadius: 30,
  tabStartX: 62,
  tabGap: 74,
  grid: { columns: 4, rows: 2, top: PANEL_TOP + 44, cardSize: 114, gap: 12 },
} as const;

export const TIMING = {
  dropSeconds: 0.4,
  poofSeconds: 0.4,
  bannerSeconds: 1.6,
  finishSeconds: 2.2,
  idleHintSeconds: 4,
  confettiSeconds: 2.4,
} as const;

export const REVEAL = {
  panelSeconds: 0.45,
  sweepStart: 0.8,
  sweepSeconds: 1.25,
  finishSeconds: 3,
} as const;

export const GOAL = {
  /** Furniture sets to place before the room counts as cozy. */
  sets: 4,
  /** Pieces (sets or friends) needed before the check button finishes the round. */
  minToFinish: 2,
} as const;

/** A piece dragged this far over the panel is taken back out of the room. */
export const REMOVE_ZONE_TOP = PANEL_TOP - 20;
