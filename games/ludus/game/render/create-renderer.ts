import { drawScenery } from '../../../../runtime/scenery';

import { STAGE, TIMING } from '../config';
import { canMerge } from '../prep';
import { currentHint, type HintKind } from '../tutorial';
import { createBackdropLayer } from './draw-backdrop';
import { drawDragHighlights, drawRocks } from './draw-board-pieces';
import {
  type CardArt,
  type CardCopy,
  drawEndCard,
  drawStartCard,
} from './draw-cards';
import {
  type ControlsCopy,
  drawControls,
  drawTeamHealth,
} from './draw-controls';
import {
  drawAttacks,
  drawCoinFlights,
  drawFightBanner,
  drawFloaters,
  drawHint,
  drawParticles,
  drawSkillWaves,
} from './draw-effects';
import { drawHud, type HudCopy } from './draw-hud';
import { drawUnit, type HeroImages } from './draw-unit';

import type { GameState, Unit } from '../types';

const SHAKE_PX = 8;
const SHAKE_SPEED = 70;

/** Every string the canvas draws, already resolved from the block's translations. */
export type GameCopy = HudCopy &
  ControlsCopy & {
    fight: string;
    hints: Record<HintKind, string>;
    cards: CardCopy;
  };

export type RenderInput = {
  copy: GameCopy;
  heroImages: HeroImages;
  pieces: HeroImages & { crystal: HTMLImageElement | undefined };
  templeImage: HTMLImageElement | undefined;
  arenaImage: HTMLImageElement | undefined;
  cardArt: CardArt;
};

const PREP_PHASES = new Set(['ready', 'prep']);

const drawOrderOf = (state: GameState) =>
  [...state.units].sort((first, second) => {
    if (state.drag?.unitId === first.id) return 1;
    if (state.drag?.unitId === second.id) return -1;
    return first.y - second.y;
  });

const unitPosition = (state: GameState, unit: Unit) => {
  if (state.drag?.unitId === unit.id) {
    return { ...unit, x: state.drag.x, y: state.drag.y };
  }
  if (!state.options.isAd || !unit.isAlive) return unit;
  // The lunge is visual only: the simulation still measures range from the unit's feet.
  const age = unit.strike ? state.clock - unit.strike.at : Infinity;
  const angle = unit.strike?.angle ?? 0;
  const reach = age < 0.24 ? 14 * Math.sin(Math.PI * Math.sqrt(age / 0.24)) : 0;
  const recoil =
    (unit.hitFlash / TIMING.hitFlashSeconds) *
    (unit.side === 'player' ? 10 : -10);
  return {
    ...unit,
    x: unit.x + Math.cos(angle) * reach,
    y: unit.y + Math.sin(angle) * reach + recoil,
  };
};

const drawUpgrade = (context: CanvasRenderingContext2D, unit: Unit) => {
  if (unit.popAge >= TIMING.mergeSeconds) return;
  const t = unit.popAge / TIMING.mergeSeconds;
  context.save();
  context.translate(unit.x, unit.y);
  context.globalAlpha = 1 - t;
  const beam = context.createLinearGradient(0, -240, 0, 20);
  beam.addColorStop(0, 'rgba(255,224,82,0)');
  beam.addColorStop(1, unit.level > 1 ? '#72eeff' : '#ffda28');
  context.fillStyle = beam;
  context.fillRect(-26, -240, 52, 260);
  context.fillRect(-6, -240, 12, 260);
  const halo = context.createRadialGradient(0, 0, 10, 0, 0, 80);
  halo.addColorStop(0, '#fffbe1');
  halo.addColorStop(0.5, '#ffcc45');
  halo.addColorStop(1, 'rgba(255,204,69,0)');
  context.fillStyle = halo;
  context.fillRect(-80, -80, 160, 160);
  context.beginPath();
  context.arc(0, 0, 27 + 75 * t, 0, Math.PI * 2);
  context.lineWidth = 7 * (1 - t);
  context.strokeStyle = '#fffad6';
  context.stroke();
  context.restore();
};

export const createRenderer = () => {
  let backdrop: HTMLCanvasElement | null = null;
  let lastImage: HTMLImageElement | undefined;
  let lastRatio = 0;

  const ensureBackdrop = (
    { arenaImage, templeImage }: RenderInput,
    pixelRatio: number,
  ) => {
    const image = arenaImage ?? templeImage;
    if (backdrop && lastImage === image && lastRatio === pixelRatio)
      return backdrop;
    backdrop = createBackdropLayer(arenaImage, pixelRatio, templeImage);
    lastImage = image;
    lastRatio = pixelRatio;
    return backdrop;
  };

  return (
    context: CanvasRenderingContext2D,
    state: GameState,
    input: RenderInput,
  ) => {
    const pixelRatio = context.getTransform().a || 1;
    const isBattle = !PREP_PHASES.has(state.phase);
    const layer = ensureBackdrop(input, pixelRatio);
    if (layer) drawScenery(context, layer, STAGE, 50, 245);
    context.save();
    if (state.screenShake > 0) {
      context.translate(
        Math.sin(state.clock * SHAKE_SPEED) * state.screenShake * SHAKE_PX,
        Math.cos(state.clock * SHAKE_SPEED * 1.3) *
          state.screenShake *
          SHAKE_PX,
      );
      if (layer) context.drawImage(layer, 0, 0, STAGE.width, STAGE.height);
    }
    if (!isBattle) {
      drawDragHighlights(context, state);
      drawRocks(context, state, input.pieces.crystal);
    } else {
      if (state.phase === 'battle' && state.phaseTime < 0.4) {
        context.save();
        context.globalAlpha = 1 - state.phaseTime / 0.4;
        drawRocks(context, state, input.pieces.crystal);
        context.restore();
      }
      drawSkillWaves(context, state);
    }

    if (state.options.isAd)
      state.units.forEach((unit) => drawUpgrade(context, unit));
    const dragged = state.units.find((unit) => unit.id === state.drag?.unitId);
    drawOrderOf(state).forEach((unit) =>
      drawUnit(
        context,
        unitPosition(state, unit),
        input.heroImages[unit.hero],
        {
          clock: state.clock,
          figure: input.pieces[unit.hero],
          isDragged: state.drag?.unitId === unit.id,
          showBars: isBattle,
          isHighlighted: dragged ? canMerge(dragged, unit) : false,
        },
      ),
    );
    drawAttacks(context, state);
    drawParticles(context, state);
    if (state.showNumbers) drawFloaters(context, state);
    context.restore();

    const { icons } = input.cardArt;
    drawHud(context, state, input.copy, input.heroImages, icons);
    if (!isBattle) drawControls(context, state, input.copy, icons);
    else drawTeamHealth(context, state, icons);
    drawCoinFlights(context, state, icons);
    drawFightBanner(context, state, input.copy.fight);
    drawHint(context, state, currentHint(state), input.copy.hints);
    drawStartCard(context, state, input.copy.cards, input.cardArt);
    drawEndCard(
      context,
      state,
      input.copy.cards,
      { player: input.copy.playerName, rival: input.copy.rivalName },
      input.cardArt,
    );
  };
};

export type Renderer = ReturnType<typeof createRenderer>;
