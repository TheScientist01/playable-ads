import {
  loadImages,
  mountPlayable,
} from '../../runtime/playable/mount-playable';
import { pageLoader } from '../../runtime/playable/loader';

import lilitaOne from './assets/fonts/lilita-one.woff2';
import avatarPlayer from './assets/real/avatar-player.webp';
import avatarRival from './assets/real/avatar-rival.webp';
import rock from './assets/real/crown-rock.webp';
import fairyUnit from './assets/real/fairy-poses.webp';
import goblinUnit from './assets/real/goblin-poses.webp';
import archer from './assets/real/hero-archer.webp';
import fairyPortrait from './assets/real/hero-fairy.webp';
import goblinPortrait from './assets/real/hero-goblin.webp';
import pirate from './assets/real/hero-pirate.webp';
import vikingPortrait from './assets/real/hero-viking.webp';
import king from './assets/real/king.webp';
import icons from './assets/real/match-icons.webp';
import realArena from './assets/real/training-yard.webp';
import emblem from './assets/real/victory-emblem.webp';
import vikingUnit from './assets/real/viking-poses.webp';
import { clampSettings, STAGE } from './game/config';
import { MATCH_SOUNDS } from './game/match-sounds';
import { createRenderer, type GameCopy } from './game/render/create-renderer';
import { ARENA_FONT } from './game/render/theme';
import { handlePointer, startRound, stepGame } from './game/session';
import { createGame } from './game/setup';
import { TRANSLATIONS } from './translations';

import type { GameState, Phase } from './game/types';
import type { MiniGamePhase } from '../../runtime/types';

type Key = keyof typeof TRANSLATIONS;
const text = (key: Key) => TRANSLATIONS[key]['en-US'];

const COPY: GameCopy = {
  playerName: text('hud.playerName'),
  playerLeague: text('hud.playerLeague'),
  rivalName: text('hud.rivalName'),
  rivalLeague: text('hud.rivalLeague'),
  versus: text('hud.versus'),
  summon: text('controls.summon'),
  battle: text('controls.battle'),
  fight: text('battle.fight'),
  hints: {
    summon: text('hint.summon'),
    merge: text('hint.merge'),
    rocks: text('hint.rocks'),
    battle: text('hint.battle'),
  },
  cards: {
    title: text('start.title'),
    subtitle: text('start.subtitle'),
    tapToPlay: text('card.tapToPlay'),
    victory: text('result.winTitle'),
    defeat: text('result.loseTitle'),
    cta: text('result.cta'),
    level: text('card.level'),
  },
};

const PHASES: Record<Phase, MiniGamePhase> = {
  ready: 'ready',
  prep: 'playing',
  battle: 'playing',
  finishing: 'playing',
  won: 'won',
  lost: 'lost',
};

const AD_SETTINGS = clampSettings({ startCoins: 12, prepSeconds: 30 });

const loadDisplayFont = async () => {
  if (typeof FontFace === 'undefined' || !document.fonts) return;
  const face = new FontFace(ARENA_FONT, `url("${lilitaOne}")`, {
    weight: '700',
  });
  document.fonts.add(await face.load());
};

/** The page's loading screen, with the game's art in it as soon as this script runs. */
const loader = pageLoader({ mascot: king });

const boot = async () => {
  const [images] = await Promise.all([
    loadImages({
      realArena,
      rock,
      vikingUnit,
      goblinUnit,
      fairyUnit,
      vikingPortrait,
      goblinPortrait,
      fairyPortrait,
      archer,
      pirate,
      king,
      icons,
      emblem,
      avatarPlayer,
      avatarRival,
    }, loader.onImage),
    loadDisplayFont().catch(() => undefined),
  ]);
  const root = document.getElementById('game');
  if (!root) return;
  mountPlayable<GameState, Parameters<ReturnType<typeof createRenderer>>[2]>({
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
      createGame({ seed, difficulty: 'normal', isAd: true, ...AD_SETTINGS }),
    renderInput: {
      copy: COPY,
      heroImages: {
        volkov: images.vikingPortrait,
        alice: images.goblinPortrait,
        ghostCat: images.fairyPortrait,
      },
      pieces: {
        volkov: images.vikingUnit,
        alice: images.goblinUnit,
        ghostCat: images.fairyUnit,
        crystal: images.rock,
      },
      templeImage: images.realArena,
      arenaImage: undefined,
      cardArt: {
        king: images.king,
        icons: images.icons,
        emblem: images.emblem,
        avatarPlayer: images.avatarPlayer,
        avatarRival: images.avatarRival,
        roster: [
          images.fairyPortrait,
          images.archer,
          images.vikingPortrait,
          images.goblinPortrait,
          images.pirate,
        ],
      },
    },
    stage: { ...STAGE, trimTop: 84, trimBottom: 24 },
    mutePosition: { x: 55, y: 1066 },
    soundSprite: MATCH_SOUNDS,
    storeLinks: {
      appStore: 'https://apps.apple.com/app/id6446642912',
      googlePlay:
        'https://play.google.com/store/apps/details?id=com.studion.mergearena',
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
