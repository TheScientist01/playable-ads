/**
 * Where a mini-game round is. Every mini-game block walks the same loop, the one a playable ad
 * walks: a `ready` screen (server-rendered, the page still scrolls), `playing`, then `won` or
 * `lost` with the reward CTA and a replay.
 */
export type MiniGamePhase = 'ready' | 'playing' | 'won' | 'lost';

export type MiniGameOutcome = Extract<MiniGamePhase, 'won' | 'lost'>;

/** What a finished round reports to analytics. A game shows its own numbers on its own screens. */
export type MiniGameResult = {
  outcome: MiniGameOutcome;
  timeTakenSeconds: number;
  /** Game-specific analytics params, sent as is (snake_case keys). */
  extra?: Record<string, number | string>;
};

export type GamePointerPhase = 'down' | 'move' | 'up' | 'cancel';

/** A pointer event already converted to the stage's logical coordinates. */
export type GamePointerEvent = {
  phase: GamePointerPhase;
  x: number;
  y: number;
};

export type Point = {
  x: number;
  y: number;
};
