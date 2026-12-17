import { loadImages, mountPlayable } from '../../runtime/playable/mount-playable';
import { pageLoader } from '../../runtime/playable/loader';

import logo from './assets/logo.webp';
import borgiaItalic from './assets/borgia-italic.woff2';
import borgia from './assets/borgia.woff2';
import base from './assets/base.webp';
import ground from './assets/ground.webp';
import sprites from './assets/sprites.webp';
import { PORTRAIT_STAGE, STAGE } from './game/config';
import { createRenderer } from './game/render/create-renderer';
import { CARD, createBattle, handlePointer, isStoreTarget, startBattle, step, type Battle } from './game/session';
import { TRANSLATIONS } from './translations';

import type { BattleCopy, RenderInput } from './game/render/art';

type Key = keyof typeof TRANSLATIONS;
const text = (key: Key) => TRANSLATIONS[key]['en-US'];

const COPY: BattleCopy = {
  endBattle: text('hud.endBattle'),
  returnHome: text('hud.returnHome'),
  battleStarts: text('hud.battleStarts'),
  timeRemaining: text('hud.timeRemaining'),
  destruction: text('hud.destruction'),
  availableLoot: text('hud.availableLoot'),
  defeat: text('hud.defeat'),
  chanceAt: text('hud.chanceAt'),
  nextMatch: text('hud.nextMatch'),
  hintDeployPikeman: text('hint.deployPikeman'),
  hintPikemenDone: text('hint.pikemenDone'),
  hintDeployLongbow: text('hint.deployLongbow'),
  hintLongbowDone: text('hint.longbowDone'),
  hintRally: text('hint.rally'),
  trapAmbush: text('trap.ambush'),
  trapSpikes: text('trap.spikes'),
  trapCaltrops: text('trap.caltrops'),
  banner50: text('banner.damage50'),
  bannerCenter: text('banner.townCenter'),
  bannerTreaty: text('banner.treaty'),
  victory: text('result.victory'),
  damageDone: text('result.damageDone'),
  medals: text('result.medals'),
  star50: text('result.star50'),
  star75: text('result.star75'),
  starCenter: text('result.starCenter'),
  bonuses: text('result.bonuses'),
  bonusGold: text('result.bonusGold'),
  loot: text('result.loot'),
  tradeGoods: text('result.tradeGoods'),
  troopsLost: text('result.troopsLost'),
  goHome: text('result.goHome'),
  playNow: text('endcard.cta'),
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

/** The page's loading screen, with the game's art in it as soon as this script runs. */
const loader = pageLoader({ logo });

const boot = async () => {
  const [images] = await Promise.all([loadImages({ ground, base, sprites }, loader.onImage), loadFonts()]);
  const root = document.getElementById('game');
  if (!root) return;
  const renderInput: RenderInput = {
    copy: COPY,
    art: { ground: images.ground, base: images.base, sprites: images.sprites },
  };
  mountPlayable<Battle, RenderInput>({
    root,
    engine: {
      start: startBattle,
      step,
      handlePointer,
      phaseOf: (s) => s.phase,
      resultOf: (s, outcome) => ({ outcome, timeTakenSeconds: s.time }),
      createRenderer,
      drainCues: (s) => s.cues.splice(0),
    },
    createState: createBattle,
    renderInput,
    stage: STAGE,
    mutePosition: { x: 1236, y: 612 },
    portrait: {
      stage: PORTRAIT_STAGE,
      // On the card row past the last card, like the landscape one, high enough to clear the replay button.
      mutePosition: (safe) => ({ x: safe.right - 70, y: safe.bottom - 52 - CARD.height + 24 }),
    },
    backdrop: '#1d2a12',
    isStoreTarget,
    storeLinks: {
      appStore: 'https://apps.apple.com/app/id922558758',
      googlePlay: 'https://play.google.com/store/apps/details?id=com.nexonm.dominations.adk',
    },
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
