import { roundRectPath } from '../../../../runtime/canvas-text';
import { clamp01, easeOutCubic } from '../../../../runtime/easing';

import { CUSTOMERS, PATIENCE, TIMING } from '../config';
import { heartsLeft } from '../customers';
import {
  bubbleRect,
  bubbleTail,
  heartsColumnX,
  orderDishCenter,
} from '../layout';
import { type CustomerImages, type DishImages, drawDish } from './draw-dish';
import { COLORS } from './theme';

import type { CustomerLook } from '../customers';
import type { Customer } from '../types';

const BUBBLE_RADIUS = 16;
const TAIL_HALF_WIDTH = 11;
const WALK_DISTANCE = 300;
const WALK_BOB = 7;
const WALK_STEPS = 3;
const LEAVE_DISTANCE = 280;
const LEAVE_HOP = 22;
const SWAY_SPEED = 1.6;
const SWAY_ANGLE = 0.018;
const BREATH_SPEED = 2.4;
const BREATH = 0.012;
const ANGRY_SHAKE_PX = 6;
const ANGRY_SHAKE_SPEED = 60;
const CHECK_RADIUS = 10;
const LOW_PATIENCE_HEARTS = 2;
const LOW_PATIENCE_PULSE = 10;
const FADE_FROM = 0.55;

/**
 * Drawn height of each customer's art: the counter hides everyone below the waist, so taller
 * figures (long legs) are drawn taller, sitting animals shorter.
 */
const FIGURE_HEIGHT: Record<CustomerLook, number> = {
  lady: 340,
  man: 340,
  glam: 420,
  rabbit: 186,
  unicorn: 206,
};

const heartPath = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
) => {
  const half = size / 2;
  context.beginPath();
  context.moveTo(x, y + half * 0.85);
  context.bezierCurveTo(
    x - half * 1.25,
    y - half * 0.05,
    x - half * 0.6,
    y - half * 1.05,
    x,
    y - half * 0.4,
  );
  context.bezierCurveTo(
    x + half * 0.6,
    y - half * 1.05,
    x + half * 1.25,
    y - half * 0.05,
    x,
    y + half * 0.85,
  );
  context.closePath();
};

/** Five hearts stacked down the left of the bubble; the top ones empty first. */
const drawHearts = (
  context: CanvasRenderingContext2D,
  customer: Customer,
  clock: number,
) => {
  const full = heartsLeft(customer);
  const bubble = bubbleRect(customer.slot);
  const x = heartsColumnX(customer.slot);
  const step = CUSTOMERS.heartSize + CUSTOMERS.heartGap;
  const top =
    bubble.y + (bubble.height - step * PATIENCE.hearts) / 2 + step / 2;
  const pulse =
    full <= LOW_PATIENCE_HEARTS
      ? 1 + Math.sin(clock * LOW_PATIENCE_PULSE) * 0.14
      : 1;
  for (let index = 0; index < PATIENCE.hearts; index += 1) {
    const isFull = index >= PATIENCE.hearts - full;
    heartPath(
      context,
      x,
      top + index * step,
      CUSTOMERS.heartSize * (isFull ? pulse : 1),
    );
    context.fillStyle = isFull ? COLORS.heart : COLORS.heartEmpty;
    context.fill();
    context.lineWidth = 1.5;
    context.strokeStyle = isFull ? COLORS.heartEdge : COLORS.bubbleBorder;
    context.stroke();
  }
};

const drawCheck = (context: CanvasRenderingContext2D, x: number, y: number) => {
  context.beginPath();
  context.arc(x, y, CHECK_RADIUS, 0, Math.PI * 2);
  context.fillStyle = COLORS.check;
  context.fill();
  context.lineWidth = 2;
  context.strokeStyle = COLORS.white;
  context.stroke();
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(x - 5, y);
  context.lineTo(x - 1, y + 4);
  context.lineTo(x + 6, y - 4);
  context.stroke();
};

const drawBubble = (
  context: CanvasRenderingContext2D,
  customer: Customer,
  images: DishImages,
  clock: number,
) => {
  const bubble = bubbleRect(customer.slot);
  const centerX = bubble.x + bubble.width / 2;
  const bottom = bubble.y + bubble.height;
  const fill = context.createLinearGradient(0, bubble.y, 0, bottom);
  fill.addColorStop(0, COLORS.white);
  fill.addColorStop(1, COLORS.cream);

  context.save();
  context.shadowColor = COLORS.bubbleShadow;
  context.shadowBlur = 10;
  context.shadowOffsetY = 4;
  roundRectPath(
    context,
    bubble.x,
    bubble.y,
    bubble.width,
    bubble.height,
    BUBBLE_RADIUS,
  );
  context.fillStyle = fill;
  context.fill();
  context.restore();
  context.beginPath();
  context.moveTo(centerX - TAIL_HALF_WIDTH, bottom - 1);
  context.lineTo(centerX, bottom + bubbleTail);
  context.lineTo(centerX + TAIL_HALF_WIDTH, bottom - 1);
  context.closePath();
  context.fillStyle = COLORS.cream;
  context.fill();
  roundRectPath(
    context,
    bubble.x,
    bubble.y,
    bubble.width,
    bubble.height,
    BUBBLE_RADIUS,
  );
  context.lineWidth = 2;
  context.strokeStyle = COLORS.bubbleBorder;
  context.stroke();

  drawHearts(context, customer, clock);
  customer.items.forEach((item, index) => {
    const at = orderDishCenter(customer.slot, index, customer.items.length);
    context.globalAlpha = item.isServed ? 0.4 : 1;
    drawDish(context, item.dish, at.x, at.y, CUSTOMERS.dishSize, images);
    context.globalAlpha = 1;
    if (item.isServed) drawCheck(context, at.x + 15, at.y + 15);
  });
};

export const drawReactions = (
  context: CanvasRenderingContext2D,
  customers: readonly Customer[],
) => {
  context.save();
  for (const customer of customers) {
    if (!customer.leaving) continue;
    const t = clamp01(customer.leaveAge / TIMING.leaveSeconds);
    const center = CUSTOMERS.slotCenters[customer.slot] ?? 0;
    context.globalAlpha = 1 - t * t;
    for (const side of [-1, 1]) {
      const x = center + side * (34 + t * 28);
      const y = CUSTOMERS.headTop - t * 74;
      if (customer.leaving === 'happy') {
        heartPath(context, x, y, 24 + 14 * Math.sin(Math.PI * t));
        context.fillStyle = COLORS.heart;
        context.fill();
        context.strokeStyle = COLORS.white;
        context.lineWidth = 2;
      } else {
        context.beginPath();
        context.moveTo(x, y - 12);
        context.lineTo(x - side * 10, y);
        context.lineTo(x, y);
        context.lineTo(x - side * 10, y + 12);
        context.strokeStyle = COLORS.angry;
        context.lineWidth = 5;
      }
      context.stroke();
    }
  }
  context.restore();
};

/** Customers come in from the nearer side of the screen and leave the same way. */
const walkDirection = (slot: number) => (slot === 0 ? -1 : 1);

const drawFigure = (
  context: CanvasRenderingContext2D,
  customer: Customer,
  image: HTMLImageElement | undefined,
  clock: number,
) => {
  if (!image) return;
  const height = FIGURE_HEIGHT[customer.look];
  const width = (image.naturalWidth / image.naturalHeight) * height;
  const direction = walkDirection(customer.slot);
  const arrive = clamp01(customer.age / TIMING.popSeconds);
  const leave = customer.leaving
    ? clamp01(customer.leaveAge / TIMING.leaveSeconds)
    : 0;

  let x =
    (CUSTOMERS.slotCenters[customer.slot] ?? 0) +
    (1 - easeOutCubic(arrive)) * WALK_DISTANCE * direction;
  let y = CUSTOMERS.headTop;
  if (arrive < 1)
    y -= Math.abs(Math.sin(arrive * Math.PI * WALK_STEPS)) * WALK_BOB;
  if (customer.leaving === 'happy') {
    x += leave * leave * LEAVE_DISTANCE * direction;
    y -= Math.sin(leave * Math.PI) * LEAVE_HOP;
  }
  if (customer.leaving === 'angry') {
    x +=
      Math.sin(clock * ANGRY_SHAKE_SPEED) * ANGRY_SHAKE_PX * (1 - leave) +
      leave * leave * LEAVE_DISTANCE * direction;
  }

  context.save();
  context.globalAlpha =
    leave > FADE_FROM ? 1 - (leave - FADE_FROM) / (1 - FADE_FROM) : 1;
  context.translate(x, y + height);
  context.rotate(Math.sin(clock * SWAY_SPEED + customer.id) * SWAY_ANGLE);
  context.scale(1, 1 + Math.sin(clock * BREATH_SPEED + customer.id) * BREATH);
  context.drawImage(image, -width / 2, -height, width, height);
  context.restore();
};

/** Customers' bodies, drawn before the counter so it hides them below the waist. */
export const drawCustomerFigures = (
  context: CanvasRenderingContext2D,
  customers: readonly Customer[],
  images: CustomerImages,
  clock: number,
) => {
  customers.forEach((customer) =>
    drawFigure(context, customer, images[customer.look], clock),
  );
};

/** The order bubbles of the customers still waiting (drawn over everything in the dining room). */
export const drawOrderBubbles = (
  context: CanvasRenderingContext2D,
  customers: readonly Customer[],
  images: DishImages,
  clock: number,
) => {
  customers.forEach((customer) => {
    if (customer.leaving || customer.age < TIMING.popSeconds) return;
    drawBubble(context, customer, images, clock);
  });
};
