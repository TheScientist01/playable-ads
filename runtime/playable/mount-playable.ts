import { onAdViewableChange, whenAdReady } from '../mraid';
import { createSeed } from '../random';
import { createRedirectGate } from '../redirect-gate';
import { createSoundBank, type SoundSprite } from '../sound';
import { toStagePoint } from '../stage-fit';
import { openStore, type StoreLinks } from '../store';

import type { GamePointerPhase } from '../types';
import type { MiniGameEngine } from '../engine';

export type PlayableLabels = {
  mute: string;
  unmute: string;
  replay: string;
};

export type MountPlayableOptions<State, RenderInput> = {
  root: HTMLElement;
  engine: MiniGameEngine<State, RenderInput>;
  createState: (seed: number) => State;
  renderInput: RenderInput;
  stage: { width: number; height: number };
  /** Fills the letterbox around the stage on screens of another aspect ratio. */
  background: string;
  soundSprite?: SoundSprite;
  storeLinks: StoreLinks;
  /** Taps after which any tap opens the store mid-round; 0 = only after the round. */
  redirectAfterTaps: number;
  labels: PlayableLabels;
};

const MAX_PIXEL_RATIO = 2;
const MS_PER_SECOND = 1000;
const MAX_FRAME_SECONDS = 0.05;

const CSS = `
html,body{margin:0;height:100%;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none}
.mg-root{position:fixed;inset:0}
.mg-canvas{display:block;width:100%;height:100%;object-fit:contain;touch-action:none}
.mg-button{position:absolute;bottom:12px;width:44px;height:44px;border-radius:50%;border:2px solid #1f1f27;background:rgba(255,255,255,.92);color:#1f1f27;display:flex;align-items:center;justify-content:center;padding:0;box-shadow:0 2px 0 #1f1f27}
.mg-button svg{width:22px;height:22px}
.mg-button[hidden]{display:none}
.mg-mute{left:12px}
.mg-replay{left:64px}
`;

const SPEAKER = '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>';
const WAVES =
  '<path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>';
const CROSS =
  '<path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
const REPLAY =
  '<path d="M5 12a7 7 0 107-7H8m0 0l3-3M8 5l3 3" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';

const svg = (paths: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;

/**
 * Runs a mini-game as a standalone playable ad: full screen at any aspect ratio, starting as soon
 * as the ad container is ready, paused while hidden, with sounds and a mute button, and ending on
 * the store click (through the network's API). The game's own renderer draws the end card.
 */
export const mountPlayable = <State, RenderInput>(
  options: MountPlayableOptions<State, RenderInput>,
) => {
  const { engine, stage, labels } = options;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const root = options.root;
  root.className = 'mg-root';
  root.style.background = options.background;
  const canvas = document.createElement('canvas');
  canvas.className = 'mg-canvas';
  root.appendChild(canvas);

  const sound = createSoundBank(options.soundSprite);
  const gate = createRedirectGate(options.redirectAfterTaps);
  const renderer = engine.createRenderer();
  let state = options.createState(createSeed());
  let isRunning = false;
  let previousTime: number | null = null;
  let hasReportedEnd = false;

  const muteButton = document.createElement('button');
  muteButton.className = 'mg-button mg-mute';
  const paintMute = () => {
    const isMuted = sound.isMuted();
    muteButton.innerHTML = svg(SPEAKER + (isMuted ? CROSS : WAVES));
    muteButton.setAttribute(
      'aria-label',
      isMuted ? labels.unmute : labels.mute,
    );
  };
  paintMute();
  muteButton.addEventListener('pointerdown', (event) =>
    event.stopPropagation(),
  );
  muteButton.addEventListener('click', () => {
    sound.unlock();
    sound.setMuted(!sound.isMuted());
    paintMute();
  });
  root.appendChild(muteButton);

  const replayButton = document.createElement('button');
  replayButton.className = 'mg-button mg-replay';
  replayButton.innerHTML = svg(REPLAY);
  replayButton.setAttribute('aria-label', labels.replay);
  replayButton.hidden = true;
  replayButton.addEventListener('pointerdown', (event) =>
    event.stopPropagation(),
  );
  root.appendChild(replayButton);

  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    canvas.width = Math.round(stage.width * ratio);
    canvas.height = Math.round(stage.height * ratio);
  };
  resize();
  window.addEventListener('resize', resize);

  const begin = () => {
    state = options.createState(createSeed());
    engine.start(state);
    gate.reset();
    hasReportedEnd = false;
    replayButton.hidden = true;
  };
  replayButton.addEventListener('click', begin);

  const frame = (now: number) => {
    const deltaSeconds =
      previousTime === null || !isRunning
        ? 0
        : Math.min((now - previousTime) / MS_PER_SECOND, MAX_FRAME_SECONDS);
    previousTime = now;
    const context = canvas.getContext('2d');
    if (context) {
      const ratio = canvas.width / stage.width;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      engine.step(state, deltaSeconds);
      renderer(context, state, options.renderInput);
      engine.drainCues?.(state).forEach((cue) => sound.play(cue));
    }
    const phase = engine.phaseOf(state);
    if ((phase === 'won' || phase === 'lost') && !hasReportedEnd) {
      hasReportedEnd = true;
      gate.arm();
      replayButton.hidden = false;
    }
    requestAnimationFrame(frame);
  };

  const emit = (event: PointerEvent, phase: GamePointerPhase) => {
    const point = toStagePoint(
      event.clientX,
      event.clientY,
      canvas.getBoundingClientRect(),
      stage.width,
      stage.height,
      'contain',
    );
    engine.handlePointer(state, { phase, ...point });
  };

  canvas.addEventListener('pointerdown', (event) => {
    sound.unlock();
    if (gate.onTap()) {
      openStore(options.storeLinks);
      return;
    }
    canvas.setPointerCapture(event.pointerId);
    emit(event, 'down');
  });
  canvas.addEventListener('pointermove', (event) => emit(event, 'move'));
  canvas.addEventListener('pointerup', (event) => emit(event, 'up'));
  canvas.addEventListener('pointercancel', (event) => emit(event, 'cancel'));

  onAdViewableChange((isViewable) => {
    isRunning = isViewable;
  });
  whenAdReady(() => {
    isRunning = true;
    begin();
  });
  requestAnimationFrame(frame);
};

/** Decodes a set of images (data URLs in a single-file build) before the game starts. */
export const loadImages = async <Key extends string>(
  sources: Record<Key, string>,
): Promise<Partial<Record<Key, HTMLImageElement>>> => {
  const entries = await Promise.all(
    (Object.entries(sources) as [Key, string][]).map(
      ([key, source]) =>
        new Promise<[Key, HTMLImageElement | undefined]>((resolve) => {
          const image = new Image();
          image.onload = () => resolve([key, image]);
          image.onerror = () => resolve([key, undefined]);
          image.src = source;
        }),
    ),
  );
  return Object.fromEntries(entries) as Partial<Record<Key, HTMLImageElement>>;
};
