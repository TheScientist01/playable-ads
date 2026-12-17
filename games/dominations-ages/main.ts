import { loadImages, mountPlayable } from '../../runtime/playable/mount-playable';
import { pageLoader } from '../../runtime/playable/loader';

import borgiaItalic from './assets/borgia-italic.woff2';
import borgia from './assets/borgia.woff2';
import control from './assets/control.webp';
import ground from './assets/ground.webp';
import logo from './assets/logo.webp';
import sprites from './assets/sprites.webp';
import { PORTRAIT, STAGE, STORE_LINKS } from './game/config';
import { createRenderer } from './game/render/create-renderer';
import { createRun, handlePointer, isStoreTarget, startRun, step, type Run } from './game/session';
import { AGES_SOUNDS } from './game/sounds';
import { TRANSLATIONS } from './translations';

import type { RenderInput, AgesCopy } from './game/render/art';

type Key = keyof typeof TRANSLATIONS;
const text = (key: Key) => TRANSLATIONS[key]['en-US'];

const COPY: AgesCopy = {
  lead: text('banner.lead'),
  steer: text('prompt.steer'),
  strike: text('prompt.strike'),
  strikeButton: text('button.strike'),
  ageUp: text('gate.ageUp'),
  ages: [text('age.stone'), text('age.iron'), text('age.medieval'), text('age.gunpowder'), text('age.atomic')],
  fallen: text('banner.fallen'),
  retry: text('banner.retry'),
  conquered: text('banner.conquered'),
  victory: text('result.victory'),
  title: text('result.title'),
  loginToSave: text('result.login'),
  loginNote: text('result.note'),
  cta: text('result.cta'),
};

/**
 * The corner controls sit on the game's blue square button, the icon in white, as its own HUD buttons.
 * The button's face is its top 80% (its lip is below), so each icon sits on the face, a little above its middle.
 */
const CONTROLS_CSS = `
.mg-mute svg,.mg-replay{border:0;border-radius:0;box-shadow:none;color:#fff;
  background:url(${control}) center/100% 100% no-repeat;filter:drop-shadow(0 2px 2px rgba(0,0,0,.45))}
.mg-mute svg{padding:3px 7px 15px;width:min(22px,5vw);height:min(22px,5vw)}
.mg-replay{width:44px;height:48px;padding-bottom:12px}
.mg-replay svg{width:24px;height:24px}
`;

/** The page's loading screen, with the game's art in it as soon as this script runs. */
const loader = pageLoader({ logo });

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
  const [images] = await Promise.all([loadImages({ ground, sprites, logo }, loader.onImage), loadFonts()]);
  const root = document.getElementById('game');
  if (!root) return;
  const renderInput: RenderInput = { copy: COPY, art: images };
  mountPlayable<Run, RenderInput>({
    root,
    engine: {
      start: startRun,
      step,
      handlePointer,
      phaseOf: (s) => s.phase,
      resultOf: (s, outcome) => ({ outcome, timeTakenSeconds: s.doneAt ?? s.time }),
      createRenderer,
      drainCues: (s) => s.cues.splice(0),
    },
    createState: createRun,
    renderInput,
    stage: STAGE,
    mutePosition: (safe) => ({ x: Math.max(safe.left, -240) + 30, y: Math.min(safe.bottom, STAGE.height + 60) - 30 }),
    // Upright phones play too: the road running up the screen, the mute button in the bottom-left corner.
    portrait: { stage: PORTRAIT.stage, mutePosition: (safe) => ({ x: safe.left + 30, y: safe.bottom - 30 }) },
    backdrop: '#3f6a1e',
    controlsCss: CONTROLS_CSS,
    soundSprite: AGES_SOUNDS,
    isStoreTarget,
    storeLinks: STORE_LINKS,
    redirectAfterTaps: 0,
    labels: {
      mute: text('controls.mute'),
      unmute: text('controls.unmute'),
      replay: text('controls.replay'),
    },
  });
  loader.done();
};

void boot();
