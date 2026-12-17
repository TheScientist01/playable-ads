import {
  loadImages,
  mountPlayable,
} from '../../runtime/playable/mount-playable';
import { pageLoader } from '../../runtime/playable/loader';

import bunny from './assets/friends/bunny.webp';
import spray from './assets/friends/spray.webp';
import chillCorner from './assets/furniture/chill-corner.webp';
import creatorCorner from './assets/furniture/creator-corner.webp';
import foxCorner from './assets/furniture/fox-corner.webp';
import gamerCorner from './assets/furniture/gamer-corner.webp';
import readingNook from './assets/furniture/reading-nook.webp';
import windowBamboo from './assets/furniture/window-bamboo.webp';
import winterCorner from './assets/furniture/winter-corner.webp';
import heart from './assets/ui/heart.webp';
import logo from './assets/ui/logo.webp';
import star from './assets/ui/star.webp';
import tabFriends from './assets/ui/tab-friends.webp';
import tabFurniture from './assets/ui/tab-furniture.webp';
import tabPaint from './assets/ui/tab-paint.webp';
import { STAGE } from './game/config';
import {
  createRenderer,
  type GameCopy,
  type RenderInput,
} from './game/render/create-renderer';
import { handlePointer, startRound, stepGame } from './game/session';
import { createGame } from './game/setup';
import { TRANSLATIONS } from './translations';

import type { GameState, Phase } from './game/types';
import type { MiniGamePhase } from '../../runtime/types';

type Key = keyof typeof TRANSLATIONS;
const text = (key: Key) => TRANSLATIONS[key]['en-US'];

const COPY: GameCopy = {
  cozy: text('fx.cozy'),
  hints: {
    drag: text('hint.drag'),
    more: text('hint.more'),
    done: text('hint.done'),
  },
  cards: {
    title: text('start.title'),
    subtitle: text('start.subtitle'),
    play: text('card.play'),
    done: text('result.title'),
    caption: text('result.subtitle'),
    cta: text('result.cta'),
  },
};

const PHASES: Record<Phase, MiniGamePhase> = {
  ready: 'ready',
  playing: 'playing',
  finishing: 'playing',
  done: 'won',
};

/** The page's loading screen, with the game's art in it as soon as this script runs. */
const loader = pageLoader({ logo });

const boot = async () => {
  const images = await loadImages({
    bunny,
    spray,
    chillCorner,
    creatorCorner,
    foxCorner,
    gamerCorner,
    readingNook,
    windowBamboo,
    winterCorner,
    heart,
    logo,
    star,
    tabFriends,
    tabFurniture,
    tabPaint,
  }, loader.onImage);
  const root = document.getElementById('game');
  if (!root) return;
  mountPlayable<GameState, RenderInput>({
    root,
    engine: {
      start: startRound,
      step: stepGame,
      handlePointer,
      phaseOf: (state) => PHASES[state.phase],
      resultOf: (state, outcome) => ({
        outcome,
        timeTakenSeconds: state.clock,
      }),
      createRenderer,
      drainCues: (state) => state.cues.splice(0),
    },
    createState: (seed) => createGame({ seed, wallpaper: 'candy', isAd: true }),
    renderInput: {
      copy: COPY,
      pieceImages: {
        foxCorner: images.foxCorner,
        readingNook: images.readingNook,
        chillCorner: images.chillCorner,
        gamerCorner: images.gamerCorner,
        creatorCorner: images.creatorCorner,
        winterCorner: images.winterCorner,
        windowBamboo: images.windowBamboo,
        spray: images.spray,
        bunny: images.bunny,
      },
      tabImages: {
        furniture: images.tabFurniture,
        friends: images.tabFriends,
        paint: images.tabPaint,
      },
      heart: images.heart,
      star: images.star,
      cardArt: { logo: images.logo, friend: images.bunny },
    },
    stage: STAGE,
    mutePosition: { x: 489, y: 50 },
    storeLinks: {
      appStore: 'https://apps.apple.com/app/id1208138685',
      googlePlay:
        'https://play.google.com/store/apps/details?id=com.tocaboca.tocalifeworld',
    },
    redirectAfterTaps: 0,
    labels: {
      mute: text('controls.mute'),
      unmute: text('controls.unmute'),
      replay: text('result.retry'),
    },
  });
  loader.done();
};

void boot();
