import {
  drawOutlinedText,
  roundRectPath,
} from '../../../../runtime/canvas-text';

import { CONTROLS, ECONOMY, STAGE } from '../config';
import { coinCounterCenter, summonButtonCenter } from '../layout';
import { canSummon } from '../prep';
import { isOutOfMoves } from '../tutorial';
import { drawMatchIcon, type MatchIcons } from './match-icons';
import { COLORS, FONT_FAMILY, OUTLINE } from './theme';

import type { GameState } from '../types';

const PRESS_SECONDS = 0.14;
const PRESS_SCALE = 0.92;
const COIN_RADIUS = 20;
const COIN_TEXT = 25;
const SUMMON_TEXT = 26;
const BATTLE_TEXT = 25;
const CAPTION_STRETCH = 1.22;
const BATTLE_PULSE_SPEED = 7;
const BATTLE_PULSE = 0.06;
const COIN_TEXT_GAP = 10;

export type ControlsCopy = {
  summon: string;
  battle: string;
};

/** The blue crown coin of the summon counter. */
export const drawCoin = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  icons: MatchIcons,
) => {
  if (drawMatchIcon(context, icons, 'coin', x, y, radius * 2)) return;
  const coin = context.createLinearGradient(0, y - radius, 0, y + radius);
  coin.addColorStop(0, COLORS.coinLight);
  coin.addColorStop(1, COLORS.coinDark);
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = coin;
  context.fill();
  context.lineWidth = radius * 0.22;
  context.strokeStyle = COLORS.coinRim;
  context.stroke();

  const crown = radius * 0.55;
  context.beginPath();
  context.moveTo(x - crown, y + crown * 0.5);
  context.lineTo(x - crown, y - crown * 0.4);
  context.lineTo(x - crown * 0.45, y + crown * 0.05);
  context.lineTo(x, y - crown * 0.65);
  context.lineTo(x + crown * 0.45, y + crown * 0.05);
  context.lineTo(x + crown, y - crown * 0.4);
  context.lineTo(x + crown, y + crown * 0.5);
  context.closePath();
  context.fillStyle = COLORS.coinRim;
  context.fill();
};

const pressScale = (pressAge: number) =>
  pressAge < PRESS_SECONDS ? PRESS_SCALE : 1;

const drawCoinCounter = (
  context: CanvasRenderingContext2D,
  state: GameState,
  icons: MatchIcons,
) => {
  const label = `${state.coins}`;
  roundRectPath(
    context,
    coinCounterCenter.x - 65,
    coinCounterCenter.y - 22,
    130,
    60,
    14,
  );
  context.fillStyle = 'rgba(13,14,9,0.7)';
  context.fill();
  context.font = `700 ${COIN_TEXT}px ${FONT_FAMILY}`;
  const width =
    COIN_RADIUS * 2 + COIN_TEXT_GAP + context.measureText(label).width;
  const left = coinCounterCenter.x - width / 2;
  drawCoin(
    context,
    left + COIN_RADIUS,
    coinCounterCenter.y,
    COIN_RADIUS,
    icons,
  );
  drawOutlinedText(context, label, {
    x: left + COIN_RADIUS * 2 + COIN_TEXT_GAP,
    y: coinCounterCenter.y + 1,
    size: COIN_TEXT,
    fontFamily: FONT_FAMILY,
    fill: COLORS.white,
    stroke: COLORS.ink,
    strokeWidth: OUTLINE.thin,
    dropOffset: 2,
    align: 'left',
  });
};

const drawSummonBase = (
  context: CanvasRenderingContext2D,
  icons: MatchIcons,
  enabled: boolean,
) => {
  const button = CONTROLS.summon;
  if (drawMatchIcon(context, icons, 'summon', 0, 0, button.width + 4)) return;
  const left = -button.width / 2;
  const top = -button.height / 2;

  roundRectPath(context, left, top + 5, button.width, button.height, 14);
  context.fillStyle = COLORS.buttonEdge;
  context.fill();
  const fill = context.createLinearGradient(0, top, 0, top + button.height);
  fill.addColorStop(0, enabled ? '#ccff61' : '#89d64d');
  fill.addColorStop(0.17, '#52bb35');
  fill.addColorStop(0.86, '#38a63b');
  fill.addColorStop(1, '#82db3e');
  roundRectPath(context, left, top, button.width, button.height, 14);
  context.fillStyle = fill;
  context.fill();
  context.lineWidth = 3;
  context.strokeStyle = '#194220';
  context.stroke();
};

/** The button lettering in the match is wider than the counter digits. */
const drawCaption = (
  context: CanvasRenderingContext2D,
  label: string,
  y: number,
  size: number,
  maxWidth: number,
) => {
  context.save();
  context.scale(CAPTION_STRETCH, 1);
  drawOutlinedText(context, label, {
    x: 0,
    y,
    size,
    fontFamily: FONT_FAMILY,
    fill: COLORS.white,
    stroke: COLORS.ink,
    strokeWidth: OUTLINE.thin,
    dropOffset: 2,
    maxWidth: maxWidth / CAPTION_STRETCH,
  });
  context.restore();
};

const drawSummonButton = (
  context: CanvasRenderingContext2D,
  state: GameState,
  label: string,
  icons: MatchIcons,
) => {
  const button = CONTROLS.summon;
  const scale = pressScale(state.summonPressAge);
  context.save();
  const enabled = canSummon(state);
  context.translate(summonButtonCenter.x, summonButtonCenter.y);
  context.scale(scale, scale);
  drawSummonBase(context, icons, enabled);
  drawCaption(context, label, -16, SUMMON_TEXT, button.width - 24);
  drawCoin(context, -13, 14, 17, icons);
  drawOutlinedText(context, `${ECONOMY.summonCost}`, {
    x: 17,
    y: 15,
    size: 25,
    fontFamily: FONT_FAMILY,
    fill: enabled ? COLORS.white : '#ff4260',
    stroke: COLORS.ink,
    strokeWidth: OUTLINE.thin,
    dropOffset: 2,
  });
  context.restore();
};

const drawSword = (
  context: CanvasRenderingContext2D,
  angle: number,
  hilt: string,
) => {
  context.save();
  context.rotate(angle);
  context.lineWidth = 2.5;
  context.strokeStyle = COLORS.bladeEdge;
  context.beginPath();
  context.moveTo(-4, 8);
  context.lineTo(-4, -26);
  context.lineTo(0, -32);
  context.lineTo(4, -26);
  context.lineTo(4, 8);
  context.closePath();
  context.fillStyle = COLORS.blade;
  context.fill();
  context.stroke();
  roundRectPath(context, -11, 8, 22, 6, 3);
  context.fillStyle = hilt;
  context.fill();
  context.stroke();
  roundRectPath(context, -3, 14, 6, 11, 3);
  context.fill();
  context.stroke();
  context.restore();
};

const drawBattleMedal = (
  context: CanvasRenderingContext2D,
  icons: MatchIcons,
) => {
  const button = CONTROLS.battle;
  if (drawMatchIcon(context, icons, 'battle', 0, 0, button.radius * 2.1))
    return;

  const fill = context.createLinearGradient(
    0,
    -button.radius,
    0,
    button.radius,
  );
  fill.addColorStop(0, COLORS.battleLight);
  fill.addColorStop(1, COLORS.battleDark);
  context.beginPath();
  context.arc(0, 0, button.radius, 0, Math.PI * 2);
  context.fillStyle = fill;
  context.fill();
  context.lineWidth = 4;
  context.strokeStyle = COLORS.battleEdge;
  context.stroke();
  context.beginPath();
  context.arc(0, 0, button.radius - 7, 0, Math.PI * 2);
  context.lineWidth = 2;
  context.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  context.stroke();

  context.save();
  context.translate(0, -8);
  context.scale(1.45, 1.45);
  drawSword(context, -Math.PI / 4, COLORS.hiltRed);
  drawSword(context, Math.PI / 4, COLORS.hiltBlue);
  context.restore();
};

const drawBattleButton = (
  context: CanvasRenderingContext2D,
  state: GameState,
  label: string,
  icons: MatchIcons,
) => {
  const button = CONTROLS.battle;
  const breathing = isOutOfMoves(state)
    ? 1 + Math.sin(state.clock * BATTLE_PULSE_SPEED) * BATTLE_PULSE
    : 1;
  const scale = pressScale(state.battlePressAge) * breathing;
  context.save();
  context.translate(button.x, button.y);
  context.scale(scale, scale);
  const pulse = (state.clock * 0.8) % 1;
  const radius = button.radius + 26 * pulse;
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, radius);
  glow.addColorStop(0.5, 'rgba(255,191,33,0)');
  glow.addColorStop(0.95, `rgba(255,224,78,${1 - pulse})`);
  glow.addColorStop(1, 'rgba(255,231,125,0)');
  context.fillStyle = glow;
  context.fillRect(-radius, -radius, radius * 2, radius * 2);
  drawBattleMedal(context, icons);
  drawCaption(
    context,
    label,
    button.radius * 0.55,
    BATTLE_TEXT,
    button.radius * 2.4,
  );
  context.restore();
};

export const drawControls = (
  context: CanvasRenderingContext2D,
  state: GameState,
  copy: ControlsCopy,
  icons: MatchIcons,
) => {
  drawCoinCounter(context, state, icons);
  drawSummonButton(context, state, copy.summon, icons);
  drawBattleButton(context, state, copy.battle, icons);
};

const drawToggle = (
  context: CanvasRenderingContext2D,
  button: typeof CONTROLS.speed | typeof CONTROLS.numbers,
  label: string,
  active: boolean,
  icons: MatchIcons,
) => {
  const { x, y, width, height } = button;
  if (
    !active ||
    !drawMatchIcon(context, icons, 'toggle', x, y, width, height)
  ) {
    const top = y - height / 2;
    const fill = context.createLinearGradient(0, top, 0, top + height);
    fill.addColorStop(0, active ? '#8faaff' : '#676a92');
    fill.addColorStop(0.18, active ? '#5a77d6' : '#4b527a');
    fill.addColorStop(1, active ? '#374bac' : '#333451');
    roundRectPath(context, x - width / 2, top, width, height, 10);
    context.fillStyle = fill;
    context.fill();
    context.lineWidth = 3;
    context.strokeStyle = COLORS.ink;
    context.stroke();
  }
  const speed = button === CONTROLS.speed;
  if (speed && !drawMatchIcon(context, icons, 'speed', x - 18, y, 35)) {
    context.fillStyle = COLORS.white;
    for (const left of [x - 35, x - 21]) {
      context.beginPath();
      context.moveTo(left, y - 12);
      context.lineTo(left + 16, y);
      context.lineTo(left, y + 12);
      context.fill();
    }
  }
  drawOutlinedText(context, label, {
    x: speed ? x + 18 : x,
    y: y + 1,
    size: 23,
    fontFamily: FONT_FAMILY,
    fill: COLORS.white,
    stroke: COLORS.ink,
    strokeWidth: OUTLINE.regular,
  });
};

/** Each half empties independently as that side loses HP. */
export const drawTeamHealth = (
  context: CanvasRenderingContext2D,
  state: GameState,
  icons: MatchIcons,
) => {
  const middle = STAGE.width / 2;
  const span = middle - 21;
  const y = CONTROLS.coinsY;
  roundRectPath(context, middle - span - 3, y - 14, span * 2 + 6, 28, 7);
  context.fillStyle = COLORS.ink;
  context.fill();
  for (const side of ['player', 'enemy'] as const) {
    const units = state.units.filter((unit) => unit.side === side);
    const hp = units.reduce((sum, unit) => sum + unit.hp, 0);
    const max = units.reduce((sum, unit) => sum + unit.maxHp, 0);
    const player = side === 'player';
    const direction = player ? -1 : 1;
    const fill = context.createLinearGradient(0, y - 11, 0, y + 11);
    fill.addColorStop(0, player ? '#c5ff45' : '#ff8084');
    fill.addColorStop(1, player ? '#4ad70a' : '#ec111a');
    context.fillStyle = fill;
    context.fillRect(
      middle,
      y - 11,
      (direction * span * hp) / Math.max(1, max),
      22,
    );
    drawOutlinedText(context, `${Math.ceil(hp)}`, {
      x: middle + (direction * span) / 2,
      y: y + 1,
      size: 18,
      fontFamily: FONT_FAMILY,
      fill: COLORS.white,
      stroke: COLORS.ink,
      strokeWidth: OUTLINE.thin,
    });
  }
  if (!drawMatchIcon(context, icons, 'swords', middle, y, 42)) {
    context.save();
    context.translate(middle, y);
    context.scale(0.7, 0.7);
    drawSword(context, -Math.PI / 4, COLORS.hiltRed);
    drawSword(context, Math.PI / 4, COLORS.hiltBlue);
    context.restore();
  }
  if (state.phase === 'battle') {
    drawToggle(context, CONTROLS.numbers, '123', state.showNumbers, icons);
    drawToggle(
      context,
      CONTROLS.speed,
      `×${state.battleSpeed}`,
      state.battleSpeed === 2,
      icons,
    );
  }
};
