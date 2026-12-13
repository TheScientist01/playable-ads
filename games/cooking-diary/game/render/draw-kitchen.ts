import { roundRectPath } from '../../../../runtime/canvas-text';
import { clamp01 } from '../../../../runtime/easing';

import { KITCHEN, TIMING } from '../config';
import { DISHES, type StationKind } from '../dishes';
import { applianceRect, isFrontStation, slotCenter } from '../layout';
import { type ApplianceImages, drawAppliance } from './draw-appliance';
import { type DishImages, drawDish } from './draw-dish';
import { COLORS } from './theme';

import type { Rect } from '../layout';
import type { SlotState, Station } from '../types';

const SLOT_DISH_SIZE = 62;
const RING_WIDTH = 5;
const COOKING_ALPHA = 0.8;
const BOUNCE_SCALE = 0.07;
const FLAME_SPEED = 14;
const STEAM_PUFFS = 3;
const STEAM_SPEED = 0.7;
const STEAM_RISE = 40;
const SMOKE_SPEED = 0.8;
const BURN_WARNING_SHARE = 0.4;
const WARNING_PULSE = 12;
const SPARKLE_SPEED = 3;
const DONUT_SIZE = 40;
const BLADE_SPEED = 30;
const OUTLINE_WIDTH = 2.5;

type ApplianceDrawer = (
  context: CanvasRenderingContext2D,
  rect: Rect,
  station: Station,
  stationIndex: number,
  clock: number,
  images: DishImages,
) => void;

const isCooking = (station: Station) =>
  station.slots.some((slot) => slot.status === 'cooking');

const outline = (context: CanvasRenderingContext2D) => {
  context.lineWidth = OUTLINE_WIDTH;
  context.strokeStyle = COLORS.outline;
  context.stroke();
};

const shadowUnder = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radiusX: number,
) => {
  context.beginPath();
  context.ellipse(x, y, radiusX, radiusX * 0.22, 0, 0, Math.PI * 2);
  context.fillStyle = COLORS.floorShadow;
  context.fill();
};

/** Blender with the game's green base: glass jar of juice that churns while it blends. */
const drawJuiceMachine: ApplianceDrawer = (
  context,
  rect,
  station,
  _stationIndex,
  clock,
) => {
  const centerX = rect.x + rect.width / 2;
  const baseTop = rect.y + 92;
  const bottom = rect.y + rect.height;
  shadowUnder(context, centerX, bottom, 64);

  const base = context.createLinearGradient(centerX - 56, 0, centerX + 56, 0);
  base.addColorStop(0, COLORS.blenderBaseDark);
  base.addColorStop(0.45, COLORS.blenderBase);
  base.addColorStop(1, COLORS.blenderBaseDark);
  context.beginPath();
  context.moveTo(centerX - 44, baseTop);
  context.lineTo(centerX + 44, baseTop);
  context.lineTo(centerX + 58, bottom);
  context.lineTo(centerX - 58, bottom);
  context.closePath();
  context.fillStyle = base;
  context.fill();
  outline(context);
  context.beginPath();
  context.arc(centerX, baseTop + 26, 11, 0, Math.PI * 2);
  context.fillStyle = COLORS.chrome;
  context.fill();
  outline(context);
  context.beginPath();
  context.arc(centerX + 34, baseTop + 30, 4, 0, Math.PI * 2);
  context.fillStyle = isCooking(station) ? COLORS.knob : COLORS.chromeDark;
  context.fill();

  const jarTop = rect.y + 12;
  context.beginPath();
  context.moveTo(centerX - 46, jarTop);
  context.lineTo(centerX + 46, jarTop);
  context.lineTo(centerX + 34, baseTop);
  context.lineTo(centerX - 34, baseTop);
  context.closePath();
  context.fillStyle = COLORS.jarGlass;
  context.fill();
  const level = isCooking(station) ? 0.62 + Math.sin(clock * 9) * 0.06 : 0.72;
  const juiceTop = baseTop - (baseTop - jarTop) * level;
  const juice = context.createLinearGradient(0, juiceTop, 0, baseTop);
  juice.addColorStop(0, COLORS.juiceLight);
  juice.addColorStop(1, COLORS.juice);
  context.save();
  context.clip();
  context.fillStyle = juice;
  context.fillRect(centerX - 50, juiceTop, 100, baseTop - juiceTop);
  if (isCooking(station)) {
    const angle = clock * BLADE_SPEED;
    context.strokeStyle = COLORS.blade;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(centerX - Math.cos(angle) * 22, baseTop - 10);
    context.lineTo(centerX + Math.cos(angle) * 22, baseTop - 10);
    context.stroke();
    context.fillStyle = COLORS.steam;
    for (let bubble = 0; bubble < 5; bubble += 1) {
      const phase = (clock * 1.4 + bubble / 5) % 1;
      context.beginPath();
      context.arc(
        centerX - 20 + bubble * 10,
        baseTop - 8 - phase * (baseTop - juiceTop),
        3,
        0,
        Math.PI * 2,
      );
      context.fill();
    }
  }
  context.restore();
  context.beginPath();
  context.moveTo(centerX - 46, jarTop);
  context.lineTo(centerX + 46, jarTop);
  context.lineTo(centerX + 34, baseTop);
  context.lineTo(centerX - 34, baseTop);
  context.closePath();
  context.lineWidth = OUTLINE_WIDTH;
  context.strokeStyle = COLORS.glassEdge;
  context.stroke();
  context.fillStyle = 'rgba(255, 255, 255, 0.55)';
  roundRectPath(context, centerX - 36, jarTop + 8, 7, 48, 3.5);
  context.fill();
  roundRectPath(context, centerX - 50, jarTop - 12, 100, 14, 7);
  context.fillStyle = COLORS.blenderBase;
  context.fill();
  outline(context);
  context.beginPath();
  context.moveTo(centerX + 46, jarTop + 10);
  context.quadraticCurveTo(
    centerX + 70,
    jarTop + 30,
    centerX + 40,
    baseTop - 14,
  );
  context.lineWidth = 7;
  context.strokeStyle = COLORS.glassEdge;
  context.stroke();
};

/** Stove: dark top with grates, red knobs along the front, flames under the busy pans. */
const drawGrill: ApplianceDrawer = (
  context,
  rect,
  station,
  stationIndex,
  clock,
) => {
  shadowUnder(context, rect.x + rect.width / 2, rect.y + rect.height, 86);
  const body = context.createLinearGradient(0, rect.y, 0, rect.y + rect.height);
  body.addColorStop(0, COLORS.stove);
  body.addColorStop(1, COLORS.stoveEdge);
  roundRectPath(context, rect.x, rect.y, rect.width, rect.height, 14);
  context.fillStyle = body;
  context.fill();
  outline(context);
  roundRectPath(context, rect.x + 4, rect.y + 4, rect.width - 8, 6, 3);
  context.fillStyle = 'rgba(255, 255, 255, 0.18)';
  context.fill();

  station.slots.forEach((slot, slotIndex) => {
    const center = slotCenter(stationIndex, slotIndex);
    context.beginPath();
    context.arc(center.x, center.y, KITCHEN.slotRadius - 2, 0, Math.PI * 2);
    context.fillStyle = COLORS.burner;
    context.fill();
    context.strokeStyle = COLORS.grate;
    context.lineWidth = 3;
    for (let bar = 0; bar < 4; bar += 1) {
      const angle = (bar * Math.PI) / 4;
      context.beginPath();
      context.moveTo(
        center.x - Math.cos(angle) * 30,
        center.y - Math.sin(angle) * 30,
      );
      context.lineTo(
        center.x + Math.cos(angle) * 30,
        center.y + Math.sin(angle) * 30,
      );
      context.stroke();
    }
    if (slot.status !== 'cooking') return;
    for (let flame = 0; flame < 8; flame += 1) {
      const angle = (flame / 8) * Math.PI * 2;
      const flicker = 5 + Math.sin(clock * FLAME_SPEED + flame * 1.7) * 2.5;
      context.beginPath();
      context.arc(
        center.x + Math.cos(angle) * 26,
        center.y + Math.sin(angle) * 26,
        flicker,
        0,
        Math.PI * 2,
      );
      context.fillStyle =
        flame % 2 === 0 ? COLORS.flameOuter : COLORS.flameInner;
      context.fill();
    }
  });

  const knobY = rect.y + rect.height - 10;
  [0.2, 0.4, 0.6, 0.8].forEach((share) => {
    context.beginPath();
    context.arc(rect.x + rect.width * share, knobY, 5, 0, Math.PI * 2);
    context.fillStyle = COLORS.knob;
    context.fill();
    context.lineWidth = 1.5;
    context.strokeStyle = COLORS.outline;
    context.stroke();
  });
};

/** Cutting board with a loaf, tomato slices, lettuce and a knife. */
const drawBoard: ApplianceDrawer = (context, rect) => {
  const { x, y, width, height } = rect;
  shadowUnder(context, x + width / 2, y + height, 82);
  const wood = context.createLinearGradient(0, y, 0, y + height);
  wood.addColorStop(0, COLORS.wood);
  wood.addColorStop(1, COLORS.woodDark);
  roundRectPath(context, x, y, width, height, 18);
  context.fillStyle = wood;
  context.fill();
  outline(context);
  context.strokeStyle = COLORS.woodGrain;
  context.lineWidth = 1.5;
  for (let line = 1; line < 4; line += 1) {
    context.beginPath();
    context.moveTo(x + 14, y + (height * line) / 4);
    context.bezierCurveTo(
      x + width * 0.4,
      y + (height * line) / 4 - 6,
      x + width * 0.6,
      y + (height * line) / 4 + 6,
      x + width - 14,
      y + (height * line) / 4,
    );
    context.stroke();
  }
  roundRectPath(context, x + 18, y + 12, 70, 40, 18);
  context.fillStyle = COLORS.bread;
  context.fill();
  outline(context);
  context.strokeStyle = COLORS.breadEdge;
  context.lineWidth = 2;
  [36, 52, 68].forEach((offset) => {
    context.beginPath();
    context.moveTo(x + offset, y + 16);
    context.lineTo(x + offset + 6, y + 48);
    context.stroke();
  });
  [
    [x + 108, y + 24],
    [x + 128, y + 36],
  ].forEach(([tomatoX = 0, tomatoY = 0]) => {
    context.beginPath();
    context.arc(tomatoX, tomatoY, 11, 0, Math.PI * 2);
    context.fillStyle = COLORS.tomato;
    context.fill();
    context.beginPath();
    context.arc(tomatoX, tomatoY, 6, 0, Math.PI * 2);
    context.fillStyle = COLORS.tomatoLight;
    context.fill();
  });
  context.beginPath();
  context.ellipse(x + 136, y + 56, 20, 10, -0.3, 0, Math.PI * 2);
  context.fillStyle = COLORS.lettuce;
  context.fill();
  roundRectPath(context, x + 40, y + height - 16, 56, 8, 4);
  context.fillStyle = COLORS.blade;
  context.fill();
  roundRectPath(context, x + 94, y + height - 17, 28, 10, 5);
  context.fillStyle = COLORS.woodDark;
  context.fill();
};

/** The open pink bakery box of the webshop's own donuts. */
const drawTray: ApplianceDrawer = (
  context,
  rect,
  _station,
  _stationIndex,
  _clock,
  images,
) => {
  const { x, y, width, height } = rect;
  shadowUnder(context, x + width / 2, y + height, 82);
  context.beginPath();
  context.moveTo(x + 10, y + 34);
  context.lineTo(x + width - 10, y + 34);
  context.lineTo(x + width - 22, y);
  context.lineTo(x + 22, y);
  context.closePath();
  context.fillStyle = COLORS.boxLid;
  context.fill();
  outline(context);
  const box = context.createLinearGradient(0, y + 30, 0, y + height);
  box.addColorStop(0, COLORS.box);
  box.addColorStop(1, COLORS.boxEdge);
  roundRectPath(context, x, y + 30, width, height - 30, 12);
  context.fillStyle = box;
  context.fill();
  outline(context);
  [0.22, 0.5, 0.78].forEach((share) =>
    drawDish(context, 'donut', x + width * share, y + 44, DONUT_SIZE, images),
  );
  roundRectPath(context, x, y + height - 22, width, 9, 4);
  context.fillStyle = COLORS.boxRibbon;
  context.fill();
};

const APPLIANCES: Record<StationKind, ApplianceDrawer> = {
  machine: drawJuiceMachine,
  grill: drawGrill,
  board: drawBoard,
  tray: drawTray,
};

const drawRing = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  share: number,
  color: string,
) => {
  const radius = KITCHEN.slotRadius;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.lineWidth = RING_WIDTH + 3;
  context.strokeStyle = COLORS.white;
  context.stroke();
  context.lineWidth = RING_WIDTH;
  context.strokeStyle = COLORS.ringTrack;
  context.stroke();
  context.beginPath();
  context.arc(
    x,
    y,
    radius,
    -Math.PI / 2,
    -Math.PI / 2 + clamp01(share) * Math.PI * 2,
  );
  context.strokeStyle = color;
  context.lineCap = 'round';
  context.stroke();
  context.lineCap = 'butt';
};

const drawPuffs = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  clock: number,
  color: string,
  speed: number,
) => {
  for (let puff = 0; puff < STEAM_PUFFS; puff += 1) {
    const phase = (clock * speed + puff / STEAM_PUFFS) % 1;
    context.globalAlpha = 1 - phase;
    context.beginPath();
    context.arc(
      x + Math.sin(phase * 6 + puff) * 8,
      y - 18 - phase * STEAM_RISE,
      6 + phase * 9,
      0,
      Math.PI * 2,
    );
    context.fillStyle = color;
    context.fill();
  }
  context.globalAlpha = 1;
};

const drawSparkle = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  clock: number,
) => {
  const size = 5 + Math.abs(Math.sin(clock * SPARKLE_SPEED)) * 5;
  context.fillStyle = COLORS.sparkle;
  context.beginPath();
  context.moveTo(x, y - size);
  context.lineTo(x + size * 0.3, y);
  context.lineTo(x, y + size);
  context.lineTo(x - size * 0.3, y);
  context.closePath();
  context.moveTo(x - size, y);
  context.lineTo(x, y + size * 0.3);
  context.lineTo(x + size, y);
  context.lineTo(x, y - size * 0.3);
  context.closePath();
  context.fill();
};

/** A white plate with a rim, or (on the grill) a cast-iron pan with a handle. */
const drawPlate = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  panSide: 'left' | 'right' | null,
) => {
  const radius = KITCHEN.slotRadius;
  if (panSide) {
    context.save();
    context.translate(x, y);
    context.rotate(panSide === 'left' ? -2.3 : -0.84);
    roundRectPath(context, radius - 7, -5, 32, 10, 5);
    context.fillStyle = COLORS.panRim;
    context.fill();
    context.restore();
    context.beginPath();
    context.arc(x, y, radius - 4, 0, Math.PI * 2);
    context.fillStyle = COLORS.pan;
    context.fill();
    context.lineWidth = 3;
    context.strokeStyle = COLORS.panRim;
    context.stroke();
    return;
  }
  const oval = (dy: number, width: number, fill: string | CanvasGradient) => {
    context.beginPath();
    context.ellipse(x, y + dy, width, width * 0.65, 0, 0, Math.PI * 2);
    context.fillStyle = fill;
    context.fill();
  };
  oval(7, radius, COLORS.floorShadow);
  oval(4, radius - 1, '#899ba4');
  oval(2, radius, COLORS.plateRim);
  const glaze = context.createLinearGradient(x - 18, y - 18, x + 12, y + 18);
  glaze.addColorStop(0, COLORS.plate);
  glaze.addColorStop(0.55, '#d1dee1');
  glaze.addColorStop(1, '#fffcef');
  oval(0, radius, glaze);
  oval(0, radius - 3, '#ca914e');
  oval(0, radius - 5, glaze);
  const inset = context.createLinearGradient(x, y - 14, x, y + 14);
  inset.addColorStop(0, '#a2b6bd');
  inset.addColorStop(0.4, '#f5f6ee');
  inset.addColorStop(1, COLORS.plate);
  oval(0, radius - 10, inset);
};

const drawSlot = (
  context: CanvasRenderingContext2D,
  station: Station,
  stationIndex: number,
  slot: SlotState,
  slotIndex: number,
  clock: number,
  images: DishImages,
) => {
  const spec = DISHES[station.dish];
  if (spec.station === 'grill' && slot.status === 'empty') return;
  const { x, y } = slotCenter(stationIndex, slotIndex);
  const panSide = slotIndex === 0 ? 'left' : 'right';
  drawPlate(context, x, y, spec.station === 'grill' ? panSide : null);
  if (slot.status === 'empty') return;

  if (slot.status === 'cooking') {
    const share = slot.progress / spec.cookSeconds;
    context.globalAlpha = COOKING_ALPHA;
    drawDish(
      context,
      station.dish,
      x,
      y - 4,
      SLOT_DISH_SIZE * (0.6 + 0.4 * share),
      images,
    );
    context.globalAlpha = 1;
    drawRing(context, x, y, share, COLORS.cookRing);
    drawPuffs(context, x, y - 10, clock, COLORS.steam, STEAM_SPEED);
    return;
  }

  drawDish(context, station.dish, x, y - 4, SLOT_DISH_SIZE, images);
  if (slot.status === 'burnt') {
    context.beginPath();
    context.arc(x, y - 4, SLOT_DISH_SIZE * 0.44, 0, Math.PI * 2);
    context.fillStyle = COLORS.burnt;
    context.fill();
    drawPuffs(context, x, y - 10, clock, COLORS.smoke, SMOKE_SPEED);
    return;
  }
  drawSparkle(context, x + 24, y - 26, clock + x);
  if (spec.burnSeconds === null) return;
  const left = 1 - slot.age / spec.burnSeconds;
  const isWarning =
    left < BURN_WARNING_SHARE && Math.sin(clock * WARNING_PULSE) > 0;
  drawRing(context, x, y, left, isWarning ? COLORS.angry : COLORS.burnRing);
};

/** The stations of one counter: back (behind the chef) or front (in front of him). */
export const drawStations = (
  context: CanvasRenderingContext2D,
  stations: readonly Station[],
  clock: number,
  images: DishImages,
  isFront: boolean,
  appliances: ApplianceImages,
) => {
  stations.forEach((station, stationIndex) => {
    if (isFrontStation(stationIndex) !== isFront) return;
    const rect = applianceRect(stationIndex);
    const bounce =
      station.tapAge < TIMING.tapBounceSeconds
        ? 1 -
          BOUNCE_SCALE *
            Math.sin((station.tapAge / TIMING.tapBounceSeconds) * Math.PI)
        : 1;
    const pivotX = rect.x + rect.width / 2;
    const pivotY = rect.y + rect.height;
    context.save();
    context.translate(pivotX, pivotY);
    context.scale(bounce, 2 - bounce);
    context.translate(-pivotX, -pivotY);
    const kind = DISHES[station.dish].station;
    const art = appliances[kind];
    if (art) drawAppliance(context, art, rect, station, stationIndex, clock);
    else APPLIANCES[kind](context, rect, station, stationIndex, clock, images);
    context.restore();

    station.slots.forEach((slot, slotIndex) => {
      drawSlot(context, station, stationIndex, slot, slotIndex, clock, images);
    });
  });
};
