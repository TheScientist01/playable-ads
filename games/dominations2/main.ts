import { loadImages, mountPlayable } from '../../runtime/playable/mount-playable';

import base from './assets/base.webp';
import cardArcher from './assets/card-archer.webp';
import cardInfantry from './assets/card-infantry.webp';
import cardRider from './assets/card-rider.webp';
import ground from './assets/ground.webp';
import iconCrown from './assets/icon-crown.webp';
import iconFood from './assets/icon-food.webp';
import iconGold from './assets/icon-gold.webp';
import troopArcher from './assets/troop-archer.webp';
import troopInfantry from './assets/troop-infantry.webp';
import troopRider from './assets/troop-rider.webp';
import victoryIcons from './assets/victory-icons.webp';
import { STAGE } from './game/config';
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

const loader = document.getElementById('loader');
const loaderFill = loader?.querySelector<HTMLElement>('.fill');

const hideLoader = () => {
  if (!loader) return;
  loader.classList.add('done');
  loader.addEventListener('transitionend', () => loader.remove(), { once: true });
};

const boot = async () => {
  const images = await loadImages(
    {
      ground,
      base,
      victoryIcons,
      cardInfantry,
      cardArcher,
      cardRider,
      iconGold,
      iconFood,
      iconCrown,
      troopInfantry,
      troopArcher,
      troopRider,
    },
    (loaded, total) => {
      if (loaderFill) loaderFill.style.width = `${(loaded / total) * 100}%`;
    },
  );
  const root = document.getElementById('game');
  if (!root) return;
  const renderInput: RenderInput = {
    copy: COPY,
    art: {
      ground: images.ground,
      base: images.base,
      victoryIcons: images.victoryIcons,
      troops: { infantry: images.troopInfantry, archer: images.troopArcher, rider: images.troopRider },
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
    requireLandscape: true,
    backdrop: '#55722a',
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
      rotate: text('controls.rotate'),
    },
  });
  requestAnimationFrame(() => requestAnimationFrame(hideLoader));
};

void boot();
