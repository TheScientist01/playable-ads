import {
  drawFloaters,
  drawParticles,
} from '../../../../runtime/effects';
import { drawScenery } from '../../../../runtime/scenery';

import { COUNTER, KITCHEN, STAGE, TIMING } from '../config';
import { demandFor } from '../customers';
import { DISHES } from '../dishes';
import { applianceRect, slotCenter } from '../layout';
import { currentHint, type HintKind } from '../tutorial';
import { createSceneLayers, type SceneLayers } from './draw-backdrop';
import {
  type CardArt,
  type CardCopy,
  drawEndCard,
  drawStartCard,
} from './draw-cards';
import {
  drawCustomerFigures,
  drawOrderBubbles,
  drawReactions,
} from './draw-customers';
import {
  drawCoinFlights,
  drawComboBurst,
  drawDishFlights,
  drawFinishBanner,
  drawHint,
} from './draw-fx';
import { drawHud } from './draw-hud';
import { drawStations } from './draw-kitchen';
import { COLORS, FONT_FAMILY, FONT_WEIGHT, OUTLINE } from './theme';

import type { ApplianceImages } from './draw-appliance';
import type { CustomerImages, DishImages } from './draw-dish';
import type { GameState } from '../types';

const FLOATER_RISE = 40;
const CHEF_SWAY_SPEED = 1.3;
const CHEF_SWAY = 0.025;
const CHEF_HOP = 10;

/** Every string the canvas draws, already resolved from the block's translations. */
export type GameCopy = {
  combo: string;
  goalReached: string;
  timeUp: string;
  hints: Record<HintKind, string>;
  cards: CardCopy;
};

/** Scene art that is not a dish or a customer. */
export type SceneImages = {
  chef: HTMLImageElement | undefined;
  fairy: HTMLImageElement | undefined;
  terrace: HTMLImageElement | undefined;
  appliances: ApplianceImages;
};

export type RenderInput = {
  copy: GameCopy;
  dishImages: DishImages;
  customerImages: CustomerImages;
  sceneImages: SceneImages;
  backdropImage: HTMLImageElement | undefined;
  cardArt: CardArt;
};

/** Grandpa chef stands between the counters; he sways, and hops when you tap a station. */
const drawChef = (
  context: CanvasRenderingContext2D,
  state: GameState,
  image: HTMLImageElement | undefined,
) => {
  if (!image) return;
  const { x, top, height } = KITCHEN.chef;
  const width = (image.naturalWidth / image.naturalHeight) * height;
  const lastTap = Math.min(...state.stations.map((station) => station.tapAge));
  const hop =
    lastTap < TIMING.tapBounceSeconds * 2
      ? Math.sin((lastTap / (TIMING.tapBounceSeconds * 2)) * Math.PI) * CHEF_HOP
      : 0;
  context.save();
  context.translate(x, top + height - hop);
  context.rotate(Math.sin(state.clock * CHEF_SWAY_SPEED) * CHEF_SWAY);
  context.drawImage(image, -width / 2, -height, width, height);
  context.restore();
};

/** Mark outstanding dishes at the counter where the next tap will count. */
const drawStationCues = (
  context: CanvasRenderingContext2D,
  state: GameState,
) => {
  context.save();
  const pulse = Math.sin(state.clock * 6);
  context.lineCap = 'round';
  state.stations.forEach((station, index) => {
    const demand = demandFor(state, station.dish);
    if (!demand) return;
    const active = station.slots.filter(
      (slot) => slot.status === 'ready' || slot.status === 'cooking',
    );
    if (
      active.length < demand &&
      station.slots.some((slot) => slot.status === 'empty')
    ) {
      const rect = applianceRect(index);
      const x = rect.x + rect.width / 2;
      const y = rect.y - 12 + 5 * pulse;
      context.beginPath();
      context.moveTo(x - 13, y - 8);
      context.lineTo(x + 13, y - 8);
      context.lineTo(x, y + 7);
      context.closePath();
      context.lineJoin = 'round';
      context.lineWidth = 4;
      context.strokeStyle = COLORS.brown;
      context.stroke();
      context.fillStyle = COLORS.coinLight;
      context.fill();
    }
    station.slots.forEach((slot, slotIndex) => {
      if (slot.status !== 'ready') return;
      const { x, y } = slotCenter(index, slotIndex);
      // Leave the burn countdown visible on the grill.
      if (DISHES[station.dish].burnSeconds !== null) {
        context.beginPath();
        context.arc(x + 26, y - 27, 12, 0, Math.PI * 2);
        context.fillStyle = COLORS.check;
        context.fill();
        context.beginPath();
        context.moveTo(x + 20, y - 27);
        context.lineTo(x + 25, y - 22);
        context.lineTo(x + 32, y - 32);
        context.lineWidth = 4;
        context.strokeStyle = COLORS.white;
        context.stroke();
        return;
      }
      context.beginPath();
      context.arc(x, y, KITCHEN.slotRadius + 3 + pulse * 2, 0, Math.PI * 2);
      context.lineWidth = 5;
      context.strokeStyle = COLORS.check;
      context.stroke();
    });
  });
  context.restore();
};

/**
 * Draws a frame of the restaurant, back to front: the wall, the customers, the counter and
 * kitchen, the back stations, the chef, the front counter and its stations, then the order
 * bubbles, effects and HUD. The static scene is cached and rebuilt only when the backdrop art or
 * the canvas pixel ratio changes.
 */
export const createRenderer = () => {
  let layers: SceneLayers | null = null;
  let lastWall: HTMLImageElement | undefined;
  let lastTerrace: HTMLImageElement | undefined;
  let lastRatio = 0;

  const ensureLayers = (
    image: HTMLImageElement | undefined,
    terrace: HTMLImageElement | undefined,
    pixelRatio: number,
  ) => {
    if (
      layers &&
      lastRatio === pixelRatio &&
      lastWall === image &&
      lastTerrace === terrace
    )
      return layers;
    layers = createSceneLayers(image, pixelRatio, terrace);
    lastRatio = pixelRatio;
    lastWall = image;
    lastTerrace = terrace;
    return layers;
  };

  return (
    context: CanvasRenderingContext2D,
    state: GameState,
    input: RenderInput,
  ) => {
    const pixelRatio = context.getTransform().a || 1;
    const { appliances, terrace } = input.sceneImages;
    const scene = ensureLayers(input.backdropImage, terrace, pixelRatio);
    const blit = (layer: HTMLCanvasElement | undefined) => {
      if (layer) context.drawImage(layer, 0, 0, STAGE.width, STAGE.height);
    };
    if (scene) {
      drawScenery(context, scene.wall, STAGE, STAGE.height - KITCHEN.island.front, COUNTER.top);
    }
    drawCustomerFigures(
      context,
      state.customers,
      input.customerImages,
      state.clock,
    );
    blit(scene?.kitchen);
    drawStations(
      context,
      state.stations,
      state.clock,
      input.dishImages,
      false,
      appliances,
    );
    drawChef(context, state, input.sceneImages.chef);
    blit(scene?.island);
    drawStations(
      context,
      state.stations,
      state.clock,
      input.dishImages,
      true,
      appliances,
    );
    drawOrderBubbles(context, state.customers, input.dishImages, state.clock);
    if (state.options.isAd) {
      drawReactions(context, state.customers);
      if (state.phase === 'playing') drawStationCues(context, state);
    }

    drawParticles(context, state.particles);
    drawDishFlights(context, state, input.dishImages);
    drawHud(context, state, input.sceneImages.fairy);
    drawCoinFlights(context, state);
    drawFloaters(context, state.floaters, {
      fontFamily: FONT_FAMILY,
      weight: FONT_WEIGHT,
      stroke: COLORS.brown,
      strokeWidth: OUTLINE.regular,
      rise: FLOATER_RISE,
    });
    drawComboBurst(context, state, input.copy.combo);
    drawFinishBanner(context, state, {
      won: input.copy.goalReached,
      lost: input.copy.timeUp,
    });
    drawHint(context, state, currentHint(state), input.copy.hints);
    drawStartCard(context, state, input.copy.cards, input.cardArt);
    drawEndCard(context, state, input.copy.cards, input.cardArt);
  };
};

export type Renderer = ReturnType<typeof createRenderer>;
