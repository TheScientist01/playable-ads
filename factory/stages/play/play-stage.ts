import { mkdir } from 'node:fs/promises';

import { recording, totalCost, type Usage } from '../../models/model.ts';
import type { StageRunner } from '../../run/pipeline.ts';
import { readManifest, writeManifest } from '../../run/state.ts';
import { adbDevice } from '../../tools/adb.ts';
import { loadSnapshot, saveSnapshot } from '../../tools/emulator.ts';
import { averageHash, shrink } from '../../tools/image.ts';
import { need } from '../../tools/sdk.ts';
import { connectTarget } from '../../tools/target.ts';
import type { FetchManifest } from '../fetch.ts';
import { playGame, type PlayOutcome } from './agent.ts';
import { goalsFor } from './prompts.ts';
import { startRecorder, type Segment } from './recorder.ts';

export type PlayManifest = {
  serial: string;
  rooted: boolean;
  model: string;
  segments: Segment[];
  actionsFile: string;
  screensDir: string;
  outcome: PlayOutcome;
  recordingErrors: string[];
  usage: { calls: number; costUsd: number };
};

export const playStage: StageRunner = async ({ run, paths, config, env, tools, models, log }) => {
  const fetched = await readManifest<FetchManifest>(paths, 'fetch');
  const ffmpeg = need(tools, 'ffmpeg');
  const recordings = paths.stage('play', 'recordings');
  await mkdir(recordings, { recursive: true });

  const target = await connectTarget({ tools, config, env, log, emulatorLog: paths.stage('play', 'emulator.log') });
  const device = adbDevice(need(tools, 'adb'), target.serial);
  const rooted = await device.root();
  log(`  ${rooted ? 'root access' : 'no root access: harvest gets only the shared game folder'}`);

  log(`  installing ${fetched.apks.length} APK`);
  await device.install(fetched.apks.map((file) => file.path));
  await device.pushObb(run.package, fetched.obbs.map((file) => file.path));

  const usage: Usage[] = [];
  const model = recording(models('play'), usage);
  const started = Date.now();
  const clock = () => Date.now() - started;
  const recorder = startRecorder(device, recordings, config.play.segmentSeconds, clock);
  let outcome: PlayOutcome;
  try {
    await device.launch(run.package);
    outcome = await playGame(
      {
        device,
        model,
        log,
        clock,
        vision: { shrink: (png) => shrink(ffmpeg, png, config.play.modelImageWidth), hash: (png) => averageHash(ffmpeg, png) },
        ...(target.physical
          ? {}
          : {
              checkpoint: (name: string) => saveSnapshot(tools, `${run.id}-${name}`).then(() => {}),
              restore: async (name: string) => {
                await loadSnapshot(tools, `${run.id}-${name}`);
                await device.launch(run.package);
              },
            }),
      },
      {
        pkg: run.package,
        goals: goalsFor(config.play.rounds),
        maxSteps: run.options.maxSteps ?? config.play.maxSteps,
        maxMs: (run.options.maxMinutes ?? config.play.maxMinutes) * 60_000,
        stuckRepeats: config.play.stuckRepeats,
        settleMs: config.play.settleMs,
        screensDir: paths.stage('play', 'screens'),
        actionsFile: paths.stage('play', 'actions.jsonl'),
      },
    );
  } finally {
    log('  stopping the recording');
    await recorder.stop();
  }

  const manifest: PlayManifest = {
    serial: target.serial,
    rooted,
    model: model.name,
    segments: recorder.segments,
    actionsFile: paths.stage('play', 'actions.jsonl'),
    screensDir: paths.stage('play', 'screens'),
    outcome,
    recordingErrors: recorder.errors,
    usage: { calls: usage.length, costUsd: totalCost(usage) },
  };
  await writeManifest(paths, 'play', manifest);

  if (outcome.stoppedBecause === 'blank') {
    throw new Error(
      `The game drew only a flat screen on ${target.physical ? 'the phone' : 'the emulator'} (see ${paths.stage('play', 'screens', 'blank.png')}). ` +
        (target.physical
          ? 'Check the phone is unlocked and the game opens there by hand.'
          : 'Some Unity games cannot render on the Android emulator. Connect an Android phone with USB debugging, set FACTORY_DEVICE=<serial from `adb devices`>, and resume.'),
    );
  }
  if (!outcome.goalsReached.includes('core')) {
    throw new Error(
      `The agent reached ${outcome.goalsReached.join(', ') || 'no goal'} but not the core gameplay (${outcome.stoppedBecause}). ` +
        `Its recordings are in ${recordings}. Add your own screen recording there and run \`pnpm factory resume ${run.id} --skip-play\`.`,
    );
  }
  if (!recorder.segments.length) throw new Error(`The game was played but nothing was recorded: ${recorder.errors.at(-1) ?? 'unknown error'}`);
  return { status: 'done', note: `goals ${outcome.goalsReached.join(' → ')} in ${outcome.steps} steps, ${recorder.segments.length} recordings` };
};
