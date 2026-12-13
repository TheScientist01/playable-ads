import { roundRectPath } from '../../../../runtime/canvas-text';

import { COUNTER, KITCHEN, STAGE } from '../config';
import { COLORS } from './theme';

/**
 * The static scene, drawn once into three offscreen layers so customers and the chef can stand
 * between them: the restaurant wall (behind the customers), the dining counter + kitchen (in front
 * of the customers, behind the chef) and the front kitchen counter (in front of the chef).
 */
export type SceneLayers = {
  wall: HTMLCanvasElement;
  kitchen: HTMLCanvasElement;
  island: HTMLCanvasElement;
};

const MOLDING_Y = 100;
const MOLDING_HEIGHT = 10;
const STRIPE = 22;
const WINDOW = { x: 196, y: 128, width: 148, height: 132 } as const;
const SHELF_Y = 262;
const WAINSCOT_TOP = 300;
const PANEL_WIDTH = 36;
const TILE = 30;
const FLOOR_TILE = 48;
const PLANK = 34;
const DOOR_COUNT = 6;
const JAR_SPACING = 46;

const CLOUDS = [
  { x: WINDOW.x + 40, y: WINDOW.y + 40, radius: 22 },
  { x: WINDOW.x + 62, y: WINDOW.y + 34, radius: 18 },
  { x: WINDOW.x + 110, y: WINDOW.y + 78, radius: 16 },
] as const;

const MARBLE_VEINS = [60, 210, 330, 470] as const;

const createLayer = (pixelRatio: number) => {
  const layer = document.createElement('canvas');
  layer.width = Math.round(STAGE.width * pixelRatio);
  layer.height = Math.round(STAGE.height * pixelRatio);
  const context = layer.getContext('2d');
  context?.scale(layer.width / STAGE.width, layer.height / STAGE.height);
  return { layer, context };
};

const drawWallpaper = (context: CanvasRenderingContext2D) => {
  context.fillStyle = COLORS.wallpaper;
  context.fillRect(0, MOLDING_Y, STAGE.width, COUNTER.top - MOLDING_Y);
  context.fillStyle = COLORS.wallpaperStripe;
  for (let x = 0; x < STAGE.width; x += STRIPE * 2) {
    context.fillRect(x, MOLDING_Y, STRIPE, WAINSCOT_TOP - MOLDING_Y);
  }
  context.fillStyle = COLORS.wallpaperDot;
  for (let x = STRIPE * 1.5; x < STAGE.width; x += STRIPE * 2) {
    for (let y = MOLDING_Y + 20; y < WAINSCOT_TOP; y += 28) {
      context.beginPath();
      context.arc(x, y, 2.2, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.fillStyle = COLORS.molding;
  context.fillRect(0, MOLDING_Y, STAGE.width, MOLDING_HEIGHT);
  context.fillStyle = COLORS.moldingDark;
  context.fillRect(0, MOLDING_Y + MOLDING_HEIGHT, STAGE.width, 3);
};

const drawCurtain = (context: CanvasRenderingContext2D, side: number) => {
  const { x, y, width, height } = WINDOW;
  const edge = side < 0 ? x - 10 : x + width + 10;
  const curtain = context.createLinearGradient(edge - 24, 0, edge + 24, 0);
  curtain.addColorStop(0, COLORS.curtain);
  curtain.addColorStop(0.5, COLORS.curtainLight);
  curtain.addColorStop(1, COLORS.curtain);
  context.fillStyle = curtain;
  context.beginPath();
  context.moveTo(edge - 22, y - 12);
  context.lineTo(edge + 22, y - 12);
  context.quadraticCurveTo(
    edge - side * 30,
    y + height * 0.6,
    edge + side * 8,
    y + height + 10,
  );
  context.lineTo(edge - side * 20, y + height + 10);
  context.quadraticCurveTo(
    edge - side * 34,
    y + height * 0.5,
    edge - 22,
    y - 12,
  );
  context.fill();
};

const drawWindow = (context: CanvasRenderingContext2D) => {
  const { x, y, width, height } = WINDOW;
  const sky = context.createLinearGradient(0, y, 0, y + height);
  sky.addColorStop(0, COLORS.windowSky);
  sky.addColorStop(1, COLORS.windowSkyLow);
  roundRectPath(context, x, y, width, height, 12);
  context.fillStyle = sky;
  context.fill();
  context.fillStyle = COLORS.windowCloud;
  CLOUDS.forEach((cloud) => {
    context.beginPath();
    context.arc(cloud.x, cloud.y, cloud.radius, 0, Math.PI * 2);
    context.fill();
  });
  context.lineWidth = 7;
  context.strokeStyle = COLORS.windowFrame;
  roundRectPath(context, x, y, width, height, 12);
  context.stroke();
  context.beginPath();
  context.moveTo(x + width / 2, y);
  context.lineTo(x + width / 2, y + height);
  context.moveTo(x, y + height / 2);
  context.lineTo(x + width, y + height / 2);
  context.lineWidth = 5;
  context.stroke();
  drawCurtain(context, -1);
  drawCurtain(context, 1);
};

/** A long wooden shelf with jars of preserves, peeking out between the customers. */
const drawShelf = (context: CanvasRenderingContext2D) => {
  context.fillStyle = COLORS.shelfTop;
  context.fillRect(0, SHELF_Y, STAGE.width, 6);
  context.fillStyle = COLORS.shelf;
  context.fillRect(0, SHELF_Y + 6, STAGE.width, 8);
  for (let x = 14; x < STAGE.width; x += JAR_SPACING) {
    const index = Math.floor(x / JAR_SPACING);
    const fill =
      COLORS.jarFills[index % COLORS.jarFills.length] ?? COLORS.juice;
    const height = 24 + ((index * 7) % 12);
    roundRectPath(context, x, SHELF_Y - height, 24, height, 6);
    context.fillStyle = COLORS.jarGlass;
    context.fill();
    roundRectPath(
      context,
      x + 3,
      SHELF_Y - height * 0.7,
      18,
      height * 0.7 - 2,
      4,
    );
    context.fillStyle = fill;
    context.fill();
    roundRectPath(context, x - 1, SHELF_Y - height - 6, 26, 7, 3);
    context.fillStyle = COLORS.jarLid;
    context.fill();
  }
};

const drawLamp = (context: CanvasRenderingContext2D, x: number) => {
  const glow = context.createRadialGradient(x, 176, 4, x, 176, 70);
  glow.addColorStop(0, COLORS.lampGlow);
  glow.addColorStop(1, 'rgba(255, 236, 170, 0)');
  context.fillStyle = glow;
  context.fillRect(x - 70, 110, 140, 140);
  context.strokeStyle = COLORS.lampCord;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x, MOLDING_Y + MOLDING_HEIGHT);
  context.lineTo(x, 150);
  context.stroke();
  const shade = context.createLinearGradient(x - 26, 0, x + 26, 0);
  shade.addColorStop(0, COLORS.lampShade);
  shade.addColorStop(0.45, COLORS.lampShadeLight);
  shade.addColorStop(1, COLORS.lampShade);
  context.fillStyle = shade;
  context.beginPath();
  context.moveTo(x - 10, 150);
  context.lineTo(x + 10, 150);
  context.lineTo(x + 26, 172);
  context.lineTo(x - 26, 172);
  context.closePath();
  context.fill();
  context.lineWidth = 2;
  context.strokeStyle = COLORS.outline;
  context.stroke();
};

const drawPlant = (context: CanvasRenderingContext2D, x: number) => {
  for (let leaf = 0; leaf < 6; leaf += 1) {
    context.save();
    context.translate(x, 288);
    context.rotate((leaf - 2.5) * 0.35);
    context.beginPath();
    context.ellipse(0, -32, 10, 30, 0, 0, Math.PI * 2);
    context.fillStyle =
      leaf % 2 === 0 ? COLORS.plantLeaf : COLORS.plantLeafLight;
    context.fill();
    context.restore();
  }
  roundRectPath(context, x - 20, 284, 40, 34, 6);
  context.fillStyle = COLORS.plantPot;
  context.fill();
};

const drawWainscot = (context: CanvasRenderingContext2D) => {
  context.fillStyle = COLORS.wainscot;
  context.fillRect(0, WAINSCOT_TOP, STAGE.width, COUNTER.top - WAINSCOT_TOP);
  context.strokeStyle = COLORS.wainscotLine;
  context.lineWidth = 2;
  for (let x = PANEL_WIDTH / 2; x < STAGE.width; x += PANEL_WIDTH) {
    context.beginPath();
    context.moveTo(x, WAINSCOT_TOP + 8);
    context.lineTo(x, COUNTER.top);
    context.stroke();
  }
  context.fillStyle = COLORS.wainscotLine;
  context.fillRect(0, WAINSCOT_TOP, STAGE.width, 6);
};

const drawCover = (
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
) => {
  const scale = Math.max(
    STAGE.width / image.naturalWidth,
    COUNTER.top / image.naturalHeight,
  );
  const width = image.naturalWidth * scale;
  context.drawImage(
    image,
    (STAGE.width - width) / 2,
    0,
    width,
    image.naturalHeight * scale,
  );
};

const drawWallLayer = (
  context: CanvasRenderingContext2D,
  backdrop: HTMLImageElement | undefined,
) => {
  const sky = context.createLinearGradient(0, 0, 0, MOLDING_Y);
  sky.addColorStop(0, COLORS.wallTop);
  sky.addColorStop(1, COLORS.wallBottom);
  context.fillStyle = sky;
  context.fillRect(0, 0, STAGE.width, MOLDING_Y);
  if (backdrop) {
    drawCover(context, backdrop);
    return;
  }
  drawWallpaper(context);
  drawWindow(context);
  drawWainscot(context);
  drawShelf(context);
  drawLamp(context, 182);
  drawLamp(context, 358);
  drawPlant(context, 18);
  drawPlant(context, STAGE.width - 18);
};

const drawPlanks = (
  context: CanvasRenderingContext2D,
  top: number,
  bottom: number,
) => {
  context.strokeStyle = COLORS.counterPlank;
  context.lineWidth = 2;
  for (let x = PLANK; x < STAGE.width; x += PLANK) {
    context.beginPath();
    context.moveTo(x, top);
    context.lineTo(x, bottom);
    context.stroke();
  }
};

const drawDiningCounter = (context: CanvasRenderingContext2D) => {
  const top = COUNTER.top;
  const front = context.createLinearGradient(0, top, 0, top + COUNTER.height);
  front.addColorStop(0, COLORS.counterLight);
  front.addColorStop(1, COLORS.counterDark);
  context.fillStyle = front;
  context.fillRect(0, top, STAGE.width, COUNTER.height);
  drawPlanks(context, top + 16, top + COUNTER.height);
  context.fillStyle = COLORS.counterSlab;
  context.fillRect(0, top, STAGE.width, 14);
  context.fillStyle = 'rgba(255, 255, 255, 0.45)';
  context.fillRect(0, top + 2, STAGE.width, 3);
  context.fillStyle = COLORS.counterDark;
  context.fillRect(0, top + 14, STAGE.width, 3);
};

const drawBacksplash = (context: CanvasRenderingContext2D) => {
  const { top, bottom } = KITCHEN.backsplash;
  context.fillStyle = COLORS.grout;
  context.fillRect(0, top, STAGE.width, bottom - top);
  for (let y = top; y < bottom; y += TILE) {
    for (let x = 0; x < STAGE.width; x += TILE) {
      const isAlt =
        (Math.floor(x / TILE) + Math.floor((y - top) / TILE)) % 2 === 1;
      roundRectPath(context, x + 1.5, y + 1.5, TILE - 3, TILE - 3, 3);
      context.fillStyle = isAlt ? COLORS.tileAlt : COLORS.tile;
      context.fill();
    }
  }
};

const drawBackCounter = (context: CanvasRenderingContext2D) => {
  const { top, front, bottom } = KITCHEN.backCounter;
  const marble = context.createLinearGradient(0, top, 0, front);
  marble.addColorStop(0, COLORS.marble);
  marble.addColorStop(1, COLORS.marbleShade);
  context.fillStyle = marble;
  context.fillRect(0, top, STAGE.width, front - top);
  context.strokeStyle = COLORS.marbleVein;
  context.lineWidth = 1.5;
  MARBLE_VEINS.forEach((x) => {
    context.beginPath();
    context.moveTo(x, top + 8);
    context.bezierCurveTo(
      x + 30,
      top + 40,
      x - 20,
      top + 70,
      x + 24,
      front - 6,
    );
    context.stroke();
  });
  context.fillStyle = COLORS.islandEdge;
  context.fillRect(0, front, STAGE.width, 8);

  const doorWidth = STAGE.width / DOOR_COUNT;
  for (let door = 0; door < DOOR_COUNT; door += 1) {
    roundRectPath(
      context,
      door * doorWidth + 4,
      front + 12,
      doorWidth - 8,
      bottom - front - 18,
      6,
    );
    context.fillStyle = COLORS.cabinetDoor;
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = COLORS.cabinetEdge;
    context.stroke();
    roundRectPath(
      context,
      door * doorWidth + doorWidth / 2 - 12,
      front + 20,
      24,
      5,
      2.5,
    );
    context.fillStyle = COLORS.cabinetHandle;
    context.fill();
  }
  context.fillStyle = COLORS.toeKick;
  context.fillRect(0, bottom - 6, STAGE.width, 6);
};

const drawFloor = (context: CanvasRenderingContext2D) => {
  const top = KITCHEN.backCounter.bottom;
  for (let y = top; y < STAGE.height; y += FLOOR_TILE) {
    for (let x = 0; x < STAGE.width; x += FLOOR_TILE) {
      const isDark =
        (Math.floor(x / FLOOR_TILE) + Math.floor((y - top) / FLOOR_TILE)) %
          2 ===
        1;
      context.fillStyle = isDark ? COLORS.floorDark : COLORS.floorLight;
      context.fillRect(x, y, FLOOR_TILE, FLOOR_TILE);
    }
  }
  context.strokeStyle = COLORS.floorGrout;
  context.lineWidth = 1;
  for (let x = 0; x <= STAGE.width; x += FLOOR_TILE) {
    context.beginPath();
    context.moveTo(x, top);
    context.lineTo(x, STAGE.height);
    context.stroke();
  }
  const shadow = context.createLinearGradient(0, top, 0, top + 40);
  shadow.addColorStop(0, COLORS.floorShadow);
  shadow.addColorStop(1, 'rgba(60, 42, 18, 0)');
  context.fillStyle = shadow;
  context.fillRect(0, top, STAGE.width, 40);
};

const drawIsland = (context: CanvasRenderingContext2D) => {
  const { top, front } = KITCHEN.island;
  context.fillStyle = COLORS.floorShadow;
  context.fillRect(0, top - 8, STAGE.width, 10);
  const surface = context.createLinearGradient(0, top, 0, front);
  surface.addColorStop(0, COLORS.islandTop);
  surface.addColorStop(1, COLORS.islandEdge);
  context.fillStyle = surface;
  context.fillRect(0, top, STAGE.width, front - top);
  context.fillStyle = 'rgba(255, 255, 255, 0.4)';
  context.fillRect(0, top + 2, STAGE.width, 3);

  const panel = context.createLinearGradient(0, front, 0, STAGE.height);
  panel.addColorStop(0, COLORS.islandFront);
  panel.addColorStop(1, COLORS.islandFrontDark);
  context.fillStyle = panel;
  context.fillRect(0, front, STAGE.width, STAGE.height - front);
  drawPlanks(context, front + 8, STAGE.height);
  context.fillStyle = COLORS.woodDark;
  context.fillRect(0, front, STAGE.width, 6);
};

export const createSceneLayers = (
  backdrop: HTMLImageElement | undefined,
  pixelRatio: number,
  terrace: HTMLImageElement | undefined,
): SceneLayers | null => {
  if (typeof document === 'undefined') return null;
  const wall = createLayer(pixelRatio);
  const kitchen = createLayer(pixelRatio);
  const island = createLayer(pixelRatio);
  if (!wall.context || !kitchen.context || !island.context) return null;

  if (terrace) {
    // The painting is registered to the logical stage. Each counter masks
    // the lower half of the character behind it, even with a custom wall.
    const slice = (
      context: CanvasRenderingContext2D,
      top: number,
      bottom: number,
    ) => {
      const height = bottom - top;
      context.drawImage(
        terrace,
        0,
        top,
        STAGE.width,
        height,
        0,
        top,
        STAGE.width,
        height,
      );
    };
    slice(wall.context, 0, STAGE.height);
    if (backdrop) drawWallLayer(wall.context, backdrop);
    slice(kitchen.context, COUNTER.top, KITCHEN.island.top + 1);
    // Only this lip masks the chef. Leave the lower planks to the full-bleed painting.
    slice(island.context, KITCHEN.island.top, KITCHEN.island.front);
  } else {
    drawWallLayer(wall.context, backdrop);
    drawDiningCounter(kitchen.context);
    drawBacksplash(kitchen.context);
    drawBackCounter(kitchen.context);
    drawFloor(kitchen.context);
    drawIsland(island.context);
    wall.context.drawImage(kitchen.layer, 0, 0, STAGE.width, STAGE.height);
    wall.context.drawImage(island.layer, 0, 0, STAGE.width, STAGE.height);
  }
  return { wall: wall.layer, kitchen: kitchen.layer, island: island.layer };
};
