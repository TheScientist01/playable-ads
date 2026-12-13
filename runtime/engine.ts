import type { SoundCue } from './sound';
import type {
  GamePointerEvent,
  MiniGameOutcome,
  MiniGamePhase,
  MiniGameResult,
} from './types';

export type FrameRenderer<State, RenderInput> = (
  context: CanvasRenderingContext2D,
  state: State,
  input: RenderInput,
) => void;

export type MiniGameEngine<State, RenderInput> = {
  /** Ready → playing: the player tapped Play. */
  start: (state: State) => void;
  step: (state: State, deltaSeconds: number) => void;
  handlePointer: (state: State, event: GamePointerEvent) => void;
  phaseOf: (state: State) => MiniGamePhase;
  resultOf: (state: State, outcome: MiniGameOutcome) => MiniGameResult;
  /** A renderer per mounted block (it may cache offscreen layers). */
  createRenderer: () => FrameRenderer<State, RenderInput>;
  /** Sound cues raised since the last frame (taken out of the state). */
  drainCues?: (state: State) => readonly SoundCue[];
};
