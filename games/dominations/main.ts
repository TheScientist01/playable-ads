import { loadImages, mountPlayable } from '../../runtime/playable/mount-playable';
import { pageLoader } from '../../runtime/playable/loader';

import logo from './assets/logo.webp';
import battlefield from './assets/battlefield.webp';
import cardArcher from './assets/card-archer.webp';
import cardInfantry from './assets/card-infantry.webp';
import cardRider from './assets/card-rider.webp';
import fire from './assets/fire.webp';
import iconCrown from './assets/icon-crown.webp';
import iconFood from './assets/icon-food.webp';
import iconGold from './assets/icon-gold.webp';
import rubble from './assets/rubble.webp';
import archerA from './assets/troop-archer-a.webp';
import archerB from './assets/troop-archer-b.webp';
import archerC from './assets/troop-archer-c.webp';
import infantryA from './assets/troop-infantry-a.webp';
import infantryB from './assets/troop-infantry-b.webp';
import riderA from './assets/troop-rider-a.webp';
import riderB from './assets/troop-rider-b.webp';
import riderC from './assets/troop-rider-c.webp';
import wallCutout from './assets/wall-cutout.webp';
import victoryIcons from './assets/victory-icons.webp';
import wallRubble from './assets/wall-rubble.webp';
import { PORTRAIT, STAGE } from './game/config';
import { createRenderer } from './game/render/create-renderer';
import { createBattle, handlePointer, isStoreTarget, startBattle, step, type Battle } from './game/session';
import { BATTLE_SOUNDS } from './game/sounds';
import { TRANSLATIONS } from './translations';

import type { BattleCopy, RenderInput } from './game/render/art';

type Key = keyof typeof TRANSLATIONS;
const text = (key: Key) => TRANSLATIONS[key]['en-US'];

const COPY: BattleCopy = {
  endBattle: text('hud.endBattle'),
  returnHome: text('hud.returnHome'),
  timeRemaining: text('hud.timeRemaining'),
  quickVictory: text('hud.quickVictory'),
  availableLoot: text('hud.availableLoot'),
  destruction: text('hud.destruction'),
  defeatLoss: text('hud.defeat'),
  hintDeploy: text('hint.deploy'),
  hintMore: text('hint.more'),
  goal: text('intro.goal'),
  bannerTreaty: text('banner.treaty'),
  bannerGold: text('banner.gold'),
  trapSpikes: text('trap.spikes'),
  trapCaltrops: text('trap.caltrops'),
  victory: text('result.victory'),
  defeat: text('result.defeat'),
  loot: text('result.loot'),
  damageDone: text('result.damageDone'),
  medals: text('result.medals'),
  star50: text('result.star50'),
  star75: text('result.star75'),
  starCenter: text('result.starCenter'),
  star100: text('result.star100'),
  starQuick: text('result.starQuick'),
  bonuses: text('result.bonuses'),
  bonusGold: text('result.bonusGold'),
  troopsLost: text('result.troopsLost'),
  none: text('result.none'),
  rewardTitle: text('result.rewardTitle'),
  rewardItem: text('result.rewardItem'),
  rewardNote: text('result.rewardNote'),
  cta: text('result.cta'),
};

/** The page's loading screen, with the game's art in it as soon as this script runs. */
const loader = pageLoader({ logo });

const boot = async () => {
  const images = await loadImages({
    battlefield,
    rubble,
    wallRubble,
    wallCutout,
    fire,
    victoryIcons,
    cardInfantry,
    cardArcher,
    cardRider,
    iconGold,
    iconFood,
    iconCrown,
    archerA,
    archerB,
    archerC,
    infantryA,
    infantryB,
    riderA,
    riderB,
    riderC,
  }, loader.onImage);
  const root = document.getElementById('game');
  if (!root) return;
  const renderInput: RenderInput = {
    copy: COPY,
    art: {
      battlefield: images.battlefield,
      rubble: images.rubble,
      wallRubble: images.wallRubble,
      wallCutout: images.wallCutout,
      fire: images.fire,
      victoryIcons: images.victoryIcons,
      troops: {
        infantry: [
          { image: images.infantryA, facesRight: false },
          { image: images.infantryB, facesRight: false },
          { image: images.infantryA, facesRight: false },
        ],
        archer: [
          { image: images.archerA, facesRight: true },
          { image: images.archerB, facesRight: true },
          { image: images.archerC, facesRight: true },
        ],
        rider: [
          { image: images.riderA, facesRight: true, hip: 0.77 },
          { image: images.riderB, facesRight: true, hip: 0.79 },
          { image: images.riderC, facesRight: true, hip: 0.69 },
        ],
      },
      cards: { infantry: images.cardInfantry, archer: images.cardArcher, rider: images.cardRider },
      icons: { gold: images.iconGold, food: images.iconFood, crown: images.iconCrown },
    },
  };
  mountPlayable<Battle, RenderInput>({
    root,
    engine: {
      start: startBattle,
      step,
      handlePointer,
      phaseOf: (s) => s.phase,
      resultOf: (s, outcome) => ({ outcome, timeTakenSeconds: s.elapsed }),
      createRenderer,
      drainCues: (s) => s.cues.splice(0),
    },
    createState: createBattle,
    renderInput,
    stage: { ...STAGE, trimBottom: 40, alignX: 1, alignY: 0 },
    mutePosition: { x: 934, y: 224 },
    portrait: { stage: PORTRAIT.stage, mutePosition: (safe) => ({ x: safe.right - 26, y: safe.top + 224 }) },
    backdrop: '#3d5420',
    soundSprite: BATTLE_SOUNDS,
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
