import { loadImages, mountPlayable } from '../../runtime/playable/mount-playable';

import borgiaItalic from './assets/borgia-italic.woff2';
import borgia from './assets/borgia.woff2';
import control from './assets/control.webp';
import ground from './assets/ground.webp';
import logo from './assets/logo.webp';
import roads from './assets/roads.webp';
import sprites from './assets/sprites.webp';
import { STAGE, STORE_LINKS } from './game/config';
import { createRenderer } from './game/render/create-renderer';
import { createVillage, handlePointer, isStoreTarget, startVillage, step, type Village } from './game/session';
import { VILLAGE_SOUNDS } from './game/sounds';
import { TRANSLATIONS } from './translations';

import type { RenderInput, VillageCopy } from './game/render/art';

type Key = keyof typeof TRANSLATIONS;
const text = (key: Key) => TRANSLATIONS[key]['en-US'];

const COPY: VillageCopy = {
  headline: text('prompt.headline'),
  tapForest: text('prompt.forest'),
  chopFaster: text('prompt.chop'),
  buildTowers: text('prompt.towers'),
  raid: text('banner.raid'),
  saved: text('banner.saved'),
  ageUp: text('button.ageUp'),
  ages: [text('age.camp'), text('age.stone'), text('age.medieval')],
  victory: text('result.victory'),
  journey: text('result.journey'),
  loginToSave: text('result.login'),
  loginNote: text('result.note'),
  cta: text('result.cta'),
};

/**
 * The corner controls sit on the game's blue square button, the icon in white, as its own HUD buttons.
 * The button's face is its top 80% (its lip is below), so each icon is centred on the face, 43% down.
 */
const CONTROLS_CSS = `
.mg-mute svg,.mg-replay{border:0;border-radius:0;box-shadow:none;color:#fff;
  background:url(${control}) center/100% 100% no-repeat;filter:drop-shadow(0 2px 2px rgba(0,0,0,.45))}
.mg-mute svg{padding:6px 7px 12px;width:min(22px,5vw);height:min(22px,5vw)}
.mg-replay{width:44px;height:48px;padding-bottom:7px}
.mg-replay svg{width:24px;height:24px}
`;

const loader = document.getElementById('loader');
const loaderFill = loader?.querySelector<HTMLElement>('.fill');

const hideLoader = () => {
  if (!loader) return;
  loader.classList.add('done');
  loader.addEventListener('transitionend', () => loader.remove(), { once: true });
};

/** The game's own serif (Borgia, from the game files); canvas text falls back to Georgia without it. */
const loadFonts = async () => {
  if (typeof FontFace === 'undefined') return;
  const faces = [new FontFace('DomiSerif', `url(${borgia})`), new FontFace('DomiSerifItalic', `url(${borgiaItalic})`)];
  await Promise.all(
    faces.map(async (face) => {
      try {
        document.fonts.add(await face.load());
      } catch {
        // Keep the fallback serif.
      }
    }),
  );
};

const boot = async () => {
  const [images] = await Promise.all([
    loadImages({ ground, roads, sprites, logo }, (loaded, total) => {
      if (loaderFill) loaderFill.style.width = `${(loaded / total) * 100}%`;
    }),
    loadFonts(),
  ]);
  const root = document.getElementById('game');
  if (!root) return;
  const renderInput: RenderInput = { copy: COPY, art: images };
  mountPlayable<Village, RenderInput>({
    root,
    engine: {
      start: startVillage,
      step,
      handlePointer,
      phaseOf: (s) => s.phase,
      resultOf: (s, outcome) => ({ outcome, timeTakenSeconds: s.doneAt ?? s.time }),
      createRenderer,
      drainCues: (s) => s.cues.splice(0),
    },
    createState: createVillage,
    renderInput,
    stage: STAGE,
    mutePosition: (safe) => ({ x: Math.max(safe.left, -240) + 30, y: Math.min(safe.bottom, STAGE.height + 60) - 30 }),
    requireLandscape: true,
    backdrop: '#3f6a1e',
    controlsCss: CONTROLS_CSS,
    soundSprite: VILLAGE_SOUNDS,
    isStoreTarget,
    storeLinks: STORE_LINKS,
    redirectAfterTaps: 0,
    labels: {
      mute: text('controls.mute'),
      unmute: text('controls.unmute'),
      replay: text('controls.replay'),
      rotate: text('controls.rotate'),
    },
  });
  requestAnimationFrame(() => requestAnimationFrame(hideLoader));
};

void boot();
