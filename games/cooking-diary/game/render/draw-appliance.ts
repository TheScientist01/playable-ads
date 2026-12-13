import { slotCenter } from '../layout';
import { COLORS } from './theme';

import type { StationKind } from '../dishes';
import type { Rect } from '../layout';
import type { Station } from '../types';

export type ApplianceImages = Partial<Record<StationKind, HTMLImageElement>>;

const drawBubbles = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  clock: number,
) => {
  context.save();
  context.fillStyle = COLORS.white;
  for (let i = 0; i < 11; i += 1) {
    const phase = (clock * 1.7 + i / 11) % 1;
    const offset = Math.sin(phase * 8 + i * 4) * (10 + phase * 11);
    context.globalAlpha = Math.sin(phase * Math.PI) * 0.8;
    context.beginPath();
    context.arc(x + offset, y - phase * 49, 1 + phase * 2.5, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
};

const drawBurner = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  clock: number,
) => {
  const glow = context.createRadialGradient(x, y, 23, x, y, 48);
  glow.addColorStop(0, '#fff099');
  glow.addColorStop(1, 'rgba(255,95,10,0)');
  context.fillStyle = glow;
  context.fillRect(x - 48, y - 48, 96, 96);
  for (let i = 0; i < 14; i += 1) {
    const angle = (i * Math.PI) / 7;
    const tip = 19 + Math.sin(clock * 17 + i * 5) * 7;
    const left = x + Math.cos(angle) * 36;
    const top = y + Math.sin(angle) * 36;
    context.beginPath();
    context.moveTo(left - 6, top);
    context.quadraticCurveTo(left - 5, top - 8, left + 3, top - tip);
    context.quadraticCurveTo(left + 12, top + 8, left - 6, top);
    context.fillStyle = i % 2 ? COLORS.flameInner : COLORS.flameOuter;
    context.fill();
  }
};

export const drawAppliance = (
  context: CanvasRenderingContext2D,
  art: HTMLImageElement,
  rect: Rect,
  station: Station,
  stationIndex: number,
  clock: number,
) => {
  const x = rect.x + rect.width / 2;
  const base = rect.y + rect.height;
  const width = Math.min(
    rect.width,
    (rect.height * art.naturalWidth) / art.naturalHeight,
  );
  const blending =
    station.dish === 'juice' &&
    station.slots.some((slot) => slot.status === 'cooking');
  const tilt =
    station.dish === 'sandwich' ? -0.15 : station.dish === 'donut' ? 0.13 : 0;
  context.beginPath();
  context.ellipse(
    x,
    base - (tilt ? 20 : 8),
    width * 0.46,
    10,
    tilt,
    0,
    Math.PI * 2,
  );
  context.fillStyle = COLORS.floorShadow;
  context.fill();
  const wobble = blending ? Math.sin(clock * 54) * 1.6 : 0;
  context.drawImage(art, x - width / 2 + wobble, rect.y, width, rect.height);
  if (blending) drawBubbles(context, x - 4, rect.y + 84, clock);
  if (station.dish !== 'chicken') return;
  station.slots.forEach((slot, index) => {
    if (slot.status !== 'cooking') return;
    const center = slotCenter(stationIndex, index);
    drawBurner(context, center.x, center.y, clock);
  });
};
