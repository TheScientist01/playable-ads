export type Action =
  | { type: 'tap'; x: number; y: number }
  | { type: 'long_press'; x: number; y: number; ms: number }
  | { type: 'swipe'; x: number; y: number; x2: number; y2: number; ms: number }
  | { type: 'wait'; seconds: number }
  | { type: 'back' }
  | { type: 'text'; text: string }
  | { type: 'stuck' };

export type Decision = {
  observation: string;
  /** A short label for the screen, e.g. `loading`, `tutorial`, `battle`, `purchase`. */
  screen: string;
  goalDone: boolean;
  action: Action;
  note?: string;
};

export type Frame = { width: number; height: number };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

const point = (raw: Record<string, unknown>, xKey: string, yKey: string, frame: Frame) => {
  const x = Number(raw[xKey]);
  const y = Number(raw[yKey]);
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`${xKey}/${yKey} must be numbers`);
  if (x < 0 || y < 0 || x > frame.width || y > frame.height) {
    throw new Error(`(${x}, ${y}) is outside the ${frame.width}×${frame.height} screenshot`);
  }
  return { x, y };
};

/** Checks a model's answer; coordinates are in the screenshot the model saw. */
export const parseDecision = (value: unknown, frame: Frame): Decision => {
  if (!value || typeof value !== 'object') throw new Error('expected a JSON object');
  const raw = value as Record<string, unknown>;
  const action = raw.action as Record<string, unknown> | undefined;
  if (!action || typeof action !== 'object') throw new Error('missing "action"');
  const ms = (fallback: number) => clamp(Number(action.ms ?? fallback) || fallback, 50, 4000);
  let parsed: Action;
  switch (action.type) {
    case 'tap':
      parsed = { type: 'tap', ...point(action, 'x', 'y', frame) };
      break;
    case 'long_press':
      parsed = { type: 'long_press', ...point(action, 'x', 'y', frame), ms: ms(800) };
      break;
    case 'swipe': {
      const from = point(action, 'x', 'y', frame);
      const to = point(action, 'x2', 'y2', frame);
      parsed = { type: 'swipe', x: from.x, y: from.y, x2: to.x, y2: to.y, ms: ms(400) };
      break;
    }
    case 'wait':
      parsed = { type: 'wait', seconds: clamp(Number(action.seconds ?? 2) || 2, 0.5, 15) };
      break;
    case 'back':
    case 'stuck':
      parsed = { type: action.type };
      break;
    case 'text':
      if (typeof action.text !== 'string' || !action.text.trim()) throw new Error('"text" needs a non-empty "text"');
      parsed = { type: 'text', text: action.text.slice(0, 64) };
      break;
    default:
      throw new Error(`unknown action type ${JSON.stringify(action.type)}`);
  }
  return {
    observation: String(raw.observation ?? ''),
    screen: String(raw.screen ?? 'unknown').toLowerCase(),
    goalDone: raw.goal_done === true || raw.goalDone === true,
    action: parsed,
    note: typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim() : undefined,
  };
};

/** Model screenshot pixels to device pixels. */
export const toDevice = (action: Action, scale: number): Action => {
  switch (action.type) {
    case 'tap':
      return { ...action, x: action.x * scale, y: action.y * scale };
    case 'long_press':
      return { ...action, x: action.x * scale, y: action.y * scale };
    case 'swipe':
      return { ...action, x: action.x * scale, y: action.y * scale, x2: action.x2 * scale, y2: action.y2 * scale };
    default:
      return action;
  }
};

const PAYING = /purchase|payment|billing|checkout|buy|subscription|google ?play/;

/** Never let the agent tap inside a payment screen: leave it instead. */
export const guardPurchase = (decision: Decision): Decision =>
  PAYING.test(decision.screen) && decision.action.type !== 'back' && decision.action.type !== 'wait'
    ? { ...decision, action: { type: 'back' }, note: `left a ${decision.screen} screen` }
    : decision;

export const describeAction = (action: Action) => {
  const r = Math.round;
  switch (action.type) {
    case 'tap':
      return `tap(${r(action.x)},${r(action.y)})`;
    case 'long_press':
      return `long_press(${r(action.x)},${r(action.y)},${action.ms}ms)`;
    case 'swipe':
      return `swipe(${r(action.x)},${r(action.y)}→${r(action.x2)},${r(action.y2)})`;
    case 'wait':
      return `wait(${action.seconds}s)`;
    case 'text':
      return `text(${JSON.stringify(action.text)})`;
    default:
      return action.type;
  }
};
