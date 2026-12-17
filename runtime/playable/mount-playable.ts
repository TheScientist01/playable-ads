import { onAdViewableChange, requestLandscape, whenAdReady } from '../mraid';
import { createSeed } from '../random';
import { createRedirectGate } from '../redirect-gate';
import { createSoundBank, type SoundSprite } from '../sound';
import { fitStage, recordSafeInsets, toStagePoint, type Stage } from '../stage-fit';
import { openStore, type StoreLinks } from '../store';

import type { GamePointerPhase, Point } from '../types';
import type { MiniGameEngine } from '../engine';

export type PlayableLabels = {
  mute: string;
  unmute: string;
  replay: string;
  /** Shown over the game on a portrait touch screen when the game requires landscape. */
  rotate?: string;
};

/** Stage px, or worked out from the visible stage area clear of notches. */
export type MutePosition = Point | ((safe: { left: number; top: number; right: number; bottom: number }) => Point);

export type MountPlayableOptions<State, RenderInput> = {
  root: HTMLElement;
  engine: MiniGameEngine<State, RenderInput>;
  createState: (seed: number) => State;
  renderInput: RenderInput;
  stage: Stage;
  mutePosition: MutePosition;
  /** A second layout for screens taller than they are wide; without it they fit `stage`. */
  portrait?: { stage: Stage; mutePosition: MutePosition };
  soundSprite?: SoundSprite;
  storeLinks: StoreLinks;
  /** Multi-step end cards can reserve taps outside the store CTA for the game. */
  isStoreTarget?: (state: State, point: Point) => boolean;
  /** Taps after which any tap opens the store mid-round; 0 = only after the round. */
  redirectAfterTaps: number;
  labels: PlayableLabels;
  /** Landscape-only games pause behind a "rotate your phone" card on portrait touch screens. */
  requireLandscape?: boolean;
  /**
   * Page colour behind the canvas. Some browsers (Safari in landscape) keep the notch side out of
   * reach of the page and paint it with this, so it should match the game's scenery edge.
   */
  backdrop?: string;
  /** Extra CSS for the mute and replay buttons (`.mg-mute`, `.mg-replay`), to dress them in the game's own UI. */
  controlsCss?: string;
};

const MAX_PIXEL_RATIO = 2;
const MS_PER_SECOND = 1000;
const MAX_FRAME_SECONDS = 0.05;

const CSS = `
html,body{margin:0;height:100%;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none}
.mg-root{position:fixed;inset:0;height:100dvh;box-sizing:border-box;
  padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}
.mg-canvas{position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none}
.mg-button{position:absolute;bottom:calc(10px + env(safe-area-inset-bottom,0px));width:44px;height:44px;border-radius:50%;border:2px solid #1f1f27;background:rgba(255,255,255,.92);color:#1f1f27;display:flex;align-items:center;justify-content:center;padding:0;box-shadow:0 2px 0 #1f1f27}
.mg-button svg{width:22px;height:22px}
.mg-button[hidden]{display:none}
.mg-mute{bottom:auto;transform:translate(-50%,-50%);border:0;box-shadow:none;background:none}
.mg-mute svg{padding:5px;border-radius:50%;border:2px solid #1f1f27;background:rgba(255,255,255,.92);box-shadow:0 2px 0 #1f1f27;width:min(20px,4.5vw);height:min(20px,4.5vw)}
.mg-replay{right:calc(10px + env(safe-area-inset-right,0px))}
.mg-rotate{position:fixed;inset:0;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;
  background:radial-gradient(circle at 50% 42%,#26324a,#0b0f18 70%);color:#fff6dc;font:700 20px/1.3 Georgia,'Times New Roman',serif;text-align:center;padding:24px}
.mg-rotate[hidden]{display:none}
.mg-rotate svg{width:92px;height:92px;animation:mg-turn 2.4s ease-in-out infinite}
@keyframes mg-turn{0%,20%{transform:rotate(0)}45%,80%{transform:rotate(-90deg)}100%{transform:rotate(0)}}
`;

const PHONE =
  '<rect x="7" y="2.5" width="10" height="19" rx="2" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M10.5 18.5h3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>';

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
  style.textContent = CSS + (options.controlsCss ?? '');
  document.head.appendChild(style);
  if (options.backdrop) {
    document.documentElement.style.background = options.backdrop;
    document.body.style.background = options.backdrop;
  }

  const root = options.root;
  root.className = 'mg-root';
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

  const rotateCard = document.createElement('div');
  rotateCard.className = 'mg-rotate';
  rotateCard.innerHTML = `${svg(PHONE)}<div>${labels.rotate ?? ''}</div>`;
  rotateCard.hidden = true;
  rotateCard.addEventListener('pointerdown', (event) => event.stopPropagation());
  root.appendChild(rotateCard);
  const portraitTouch =
    options.requireLandscape && typeof matchMedia === 'function'
      ? matchMedia('(orientation: portrait) and (pointer: coarse)')
      : null;
  const needsRotation = () => portraitTouch?.matches ?? false;
  if (options.requireLandscape) requestLandscape();

  const resize = () => {
    const bounds = canvas.getBoundingClientRect();
    const style = getComputedStyle(root);
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const width = Math.max(1, Math.round(bounds.width * ratio));
    const height = Math.max(1, Math.round(bounds.height * ratio));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const safe = {
      top: parseFloat(style.paddingTop),
      right: parseFloat(style.paddingRight),
      bottom: parseFloat(style.paddingBottom),
      left: parseFloat(style.paddingLeft),
    };
    const layout =
      options.portrait && bounds.height > bounds.width
        ? options.portrait
        : { stage, mutePosition: options.mutePosition };
    const fit = fitStage(bounds, layout.stage, safe);
    const pixelX = width / Math.max(1, bounds.width);
    const pixelY = height / Math.max(1, bounds.height);
    recordSafeInsets(canvas, {
      top: safe.top * pixelY,
      right: safe.right * pixelX,
      bottom: safe.bottom * pixelY,
      left: safe.left * pixelX,
    });
    const { x, y } =
      typeof layout.mutePosition === 'function'
        ? layout.mutePosition({
            left: (safe.left - fit.left) / fit.scaleX,
            top: (safe.top - fit.top) / fit.scaleY,
            right: (bounds.width - safe.right - fit.left) / fit.scaleX,
            bottom: (bounds.height - safe.bottom - fit.top) / fit.scaleY,
          })
        : layout.mutePosition;
    muteButton.style.left = `${fit.left + x * fit.scaleX}px`;
    muteButton.style.top = `${fit.top + y * fit.scaleY}px`;
    return { ...fit, pixelX, pixelY };
  };
  let fit = resize();
  let needsResize = false;
  const requestResize = () => {
    needsResize = true;
  };
  new ResizeObserver(requestResize).observe(root);
  window.addEventListener('resize', requestResize);
  portraitTouch?.addEventListener('change', requestResize);

  const begin = () => {
    state = options.createState(createSeed());
    engine.start(state);
    gate.reset();
    hasReportedEnd = false;
    replayButton.hidden = true;
  };
  replayButton.addEventListener('click', begin);

  const frame = (now: number) => {
    const isPortrait = needsRotation();
    if (rotateCard.hidden === isPortrait) rotateCard.hidden = !isPortrait;
    if (isPortrait) {
      previousTime = null;
      requestAnimationFrame(frame);
      return;
    }
    const deltaSeconds =
      previousTime === null || !isRunning
        ? 0
        : Math.min((now - previousTime) / MS_PER_SECOND, MAX_FRAME_SECONDS);
    previousTime = now;
    if (needsResize) {
      fit = resize();
      needsResize = false;
    }
    const context = canvas.getContext('2d');
    if (context) {
      context.setTransform(
        fit.scaleX * fit.pixelX,
        0,
        0,
        fit.scaleY * fit.pixelY,
        fit.left * fit.pixelX,
        fit.top * fit.pixelY,
      );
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

  const pointOf = (event: PointerEvent) => {
    const bounds = canvas.getBoundingClientRect();
    return toStagePoint(
      event.clientX - bounds.left,
      event.clientY - bounds.top,
      fit,
    );
  };
  const emit = (event: PointerEvent, phase: GamePointerPhase) => {
    engine.handlePointer(state, { phase, ...pointOf(event) });
  };

  canvas.addEventListener('pointerdown', (event) => {
    sound.unlock();
    const point = pointOf(event);
    if (gate.onTap() && (options.isStoreTarget?.(state, point) ?? true)) {
      openStore(options.storeLinks);
      return;
    }
    canvas.setPointerCapture(event.pointerId);
    engine.handlePointer(state, { phase: 'down', ...point });
  });
  canvas.addEventListener('pointermove', (event) => emit(event, 'move'));
  canvas.addEventListener('pointerup', (event) => {
    // On touchscreens the browser may only grant activation on release.
    sound.unlock();
    emit(event, 'up');
  });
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
  onProgress?: (loaded: number, total: number) => void,
): Promise<Partial<Record<Key, HTMLImageElement>>> => {
  const list = Object.entries(sources) as [Key, string][];
  let loaded = 0;
  const settle = (entry: [Key, HTMLImageElement | undefined]) => {
    loaded++;
    onProgress?.(loaded, list.length);
    return entry;
  };
  const entries = await Promise.all(
    list.map(
      ([key, source]) =>
        new Promise<[Key, HTMLImageElement | undefined]>((resolve) => {
          const image = new Image();
          image.onload = () => resolve(settle([key, image]));
          image.onerror = () => resolve(settle([key, undefined]));
          image.src = source;
        }),
    ),
  );
  return Object.fromEntries(entries) as Partial<Record<Key, HTMLImageElement>>;
};
