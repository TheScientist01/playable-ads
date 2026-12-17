import {
  loadImages,
  mountPlayable,
} from '../../runtime/playable/mount-playable';
import { pageLoader } from '../../runtime/playable/loader';

import greenBackground from './assets/cards/green.webp';
import donutImage from './assets/cards/donut.webp';
import goldBackground from './assets/cards/gold.webp';
import violetBackground from './assets/cards/violet.webp';
import paper from './assets/cards/paper.webp';
import blender from './assets/bistro/blender.webp';
import board from './assets/bistro/board.webp';
import pastryBox from './assets/bistro/pastry-box.webp';
import stove from './assets/bistro/stove.webp';
import terrace from './assets/bistro/terrace.webp';
import glam from './assets/customers/glam.webp';
import lady from './assets/customers/lady.webp';
import man from './assets/customers/man.webp';
import rabbit from './assets/customers/rabbit.webp';
import unicorn from './assets/customers/unicorn.webp';
import chicken from './assets/dishes/chicken.webp';
import juice from './assets/dishes/juice.webp';
import sandwich from './assets/dishes/sandwich.webp';
import chef from './assets/scene/chef.webp';
import fairy from './assets/scene/fairy.webp';
import { clampRoundSeconds, STAGE } from './game/config';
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
  combo: text('fx.combo'),
  goalReached: text('fx.goalReached'),
  timeUp: text('fx.timeUp'),
  hints: {
    cook: text('hint.cook'),
    serve: text('hint.serve'),
    burnt: text('hint.burnt'),
  },
  cards: {
    title: text('start.title'),
    subtitle: text('start.subtitle'),
    play: text('card.play'),
    won: text('result.winTitle'),
    lost: text('result.loseTitle'),
    cta: text('result.cta'),
  },
};

const PHASES: Record<Phase, MiniGamePhase> = {
  ready: 'ready',
  playing: 'playing',
  finishing: 'playing',
  won: 'won',
  lost: 'lost',
};

const AD_ROUND_SECONDS = 60;

/** The page's loading screen, with the game's art in it as soon as this script runs. */
const loader = pageLoader({ mascot: chef });

const boot = async () => {
  const images = await loadImages({
    blender,
    board,
    pastryBox,
    stove,
    terrace,
    glam,
    lady,
    man,
    rabbit,
    unicorn,
    chicken,
    juice,
    sandwich,
    donut: donutImage,
    chef,
    fairy,
    paper,
    plate: greenBackground,
    ribbonWon: goldBackground,
    ribbonLost: violetBackground,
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
    createState: (seed) =>
      createGame({
        seed,
        difficulty: 'normal',
        isAd: true,
        roundSeconds: clampRoundSeconds(AD_ROUND_SECONDS),
      }),
    renderInput: {
      copy: COPY,
      dishImages: {
        juice: images.juice,
        donut: images.donut,
        sandwich: images.sandwich,
        chicken: images.chicken,
      },
      customerImages: {
        lady: images.lady,
        man: images.man,
        glam: images.glam,
        rabbit: images.rabbit,
        unicorn: images.unicorn,
      },
      sceneImages: {
        chef: images.chef,
        fairy: images.fairy,
        terrace: images.terrace,
        appliances: {
          machine: images.blender,
          grill: images.stove,
          board: images.board,
          tray: images.pastryBox,
        },
      },
      backdropImage: undefined,
      cardArt: {
        paper: images.paper,
        plate: images.plate,
        ribbonWon: images.ribbonWon,
        ribbonLost: images.ribbonLost,
        chef: images.chef,
        fairy: images.fairy,
      },
    },
    stage: { ...STAGE, trimBottom: 40 },
    mutePosition: { x: 504, y: 62 },
    storeLinks: {
      appStore: 'https://apps.apple.com/app/id1214763610',
      googlePlay:
        'https://play.google.com/store/apps/details?id=com.mytona.cookingdiary.android',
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
