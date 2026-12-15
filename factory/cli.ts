import { existsSync, readFileSync } from 'node:fs';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';

import { loadConfig, loadEnv } from './config.ts';
import { detectAvailability, modelPicker } from './models/select.ts';
import { STAGES } from './run/paths.ts';
import { completeByHand, runPipeline, type PipelineOutcome, type Runners } from './run/pipeline.ts';
import { createRun, findRun, loadRun, saveRun, setStage, type FetchSource, type RunState } from './run/state.ts';
import { follow, latestSession } from './stages/agent-log.ts';
import { catalogStage } from './stages/catalog/catalog-stage.ts';
import { extractStage } from './stages/extract/extract-stage.ts';
import { fetchStage } from './stages/fetch.ts';
import { generateStage } from './stages/generate.ts';
import { harvestStage } from './stages/harvest.ts';
import { playStage } from './stages/play/play-stage.ts';
import { pickFile, momentsFile, understandStage } from './stages/understand/understand-stage.ts';
import { verifyStage } from './stages/verify/verify-stage.ts';
import { checks, formatChecks, setup } from './tools/doctor.ts';
import { findTools } from './tools/sdk.ts';

const RUNNERS: Runners = {
  fetch: fetchStage,
  play: playStage,
  harvest: harvestStage,
  extract: extractStage,
  catalog: catalogStage,
  understand: understandStage,
  generate: generateStage,
  verify: verifyStage,
};

const USAGE = `pnpm factory <command>

  doctor                         what is installed, what is missing and how to fix it
  setup                          install the emulator image, create the emulator, prepare Python
  run <package> [options]        start a run for a Play Store id, e.g. com.nexonm.dominations.adk
      --source google-play|apk-pure   where to download from (default: Google Play if configured)
      --apk <file|dir>                use a downloaded .apk/.xapk/.apkm/.apks (or a folder with OBBs) instead of downloading
      --video <file>                  a gameplay video (screen recording, YouTube download) instead of
                                      the play agent: no emulator or phone, assets from the APK only
      --slug <name>                   folder name under games/ (default: from the package)
      --max-steps <n> --max-minutes <n>   the play agent's budget
  resume <run> [--skip-play]     continue a run; --skip-play uses recordings put in play/recordings/
  pick <run> <n>                 checkpoint 1: build storyboard n
  approve <run>                  checkpoint 2: accept the ad
  status <run>                   stage by stage state of a run
  watch <run>                    follow the code agent live while it builds the game

Set FACTORY_HEADLESS=0 to watch the emulator.`;

export const parseArgs = (argv: string[]) => {
  const positional: string[] = [];
  const flags: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) positional.push(arg);
    else if (argv[i + 1] && !argv[i + 1].startsWith('--')) flags[arg.slice(2)] = argv[++i];
    else flags[arg.slice(2)] = true;
  }
  return { positional, flags };
};

const number = (value: string | true | undefined) => (typeof value === 'string' && Number.isFinite(Number(value)) ? Number(value) : undefined);

const icon = { pending: '·', running: '…', done: '✓', failed: '✗', waiting: '⏸' } as const;

export const formatStatus = (run: RunState) =>
  [
    `${run.package} → games/${run.slug}/  (run ${run.id})`,
    ...STAGES.map((stage) => {
      const state = run.stages[stage];
      const detail = state.error ?? state.note ?? '';
      return `  ${icon[state.status]} ${stage.padEnd(10)} ${detail}`;
    }),
  ].join('\n');

const context = async () => {
  const config = loadConfig();
  const env = loadEnv();
  const tools = await findTools(env as NodeJS.ProcessEnv);
  const availability = await detectAvailability(env);
  return { config, env, tools, availability, models: modelPicker(config, availability) };
};

const drive = async (ref: string): Promise<PipelineOutcome> => {
  const paths = await findRun(ref);
  const { config, env, tools, models } = await context();
  const outcome = await runPipeline(paths, RUNNERS, { config, env, tools, models, log: (message) => console.log(message) });
  console.log(`\n${formatStatus(outcome.run)}`);
  if (outcome.reason === 'failed') console.log(`\nFix the problem above, then \`pnpm factory resume ${outcome.run.id}\`.`);
  if (outcome.reason === 'waiting') console.log(`\n${outcome.run.stages[outcome.stoppedAt!].note}`);
  if (outcome.reason === 'finished') console.log(`\nDone: games/${outcome.run.slug}/ is approved.`);
  return outcome;
};

const main = async () => {
  const [command, ...rest] = process.argv.slice(2);
  const { positional, flags } = parseArgs(rest);
  switch (command) {
    case 'doctor': {
      const { config, env, tools, availability } = await context();
      const list = checks(tools, config, availability, env);
      console.log(formatChecks(list));
      process.exitCode = list.some((check) => !check.ok && !check.optional) ? 1 : 0;
      return;
    }
    case 'setup': {
      const { config, tools } = await context();
      await setup(tools, config, (message) => console.log(message));
      console.log('Setup done. Run `pnpm factory doctor` to check.');
      return;
    }
    case 'run': {
      const pkg = positional[0];
      if (!pkg) throw new Error('Which game? `pnpm factory run <package>`');
      const source = flags.source as FetchSource | undefined;
      if (source && source !== 'google-play' && source !== 'apk-pure') throw new Error('--source is google-play or apk-pure');
      const video = typeof flags.video === 'string' ? resolve(flags.video) : undefined;
      if (video && !existsSync(video)) throw new Error(`No video ${video}`);
      const { state, paths } = await createRun(pkg, {
        source,
        apkDir: typeof flags.apk === 'string' ? flags.apk : undefined,
        slug: typeof flags.slug === 'string' ? flags.slug : undefined,
        maxSteps: number(flags['max-steps']),
        maxMinutes: number(flags['max-minutes']),
      });
      console.log(`Run ${state.id}: ${pkg} → games/${state.slug}/`);
      if (video) {
        // A gameplay video stands in for the play agent, so no emulator or phone is needed.
        await mkdir(paths.stage('play', 'recordings'), { recursive: true });
        await copyFile(video, paths.stage('play', 'recordings', basename(video)));
        completeByHand(state, 'play', `video ${basename(video)}`);
        completeByHand(state, 'harvest', 'skipped: no device, assets come from the APK only');
        await saveRun(paths, state);
      }
      await drive(state.id);
      return;
    }
    case 'resume': {
      const paths = await findRun(positional[0] ?? '');
      const run = await loadRun(paths);
      if (flags['skip-play']) completeByHand(run, 'play', 'recordings added by hand');
      // A waiting stage runs again: understand re-reads the pick, verify checks the game again after fixes.
      for (const stage of STAGES) if (run.stages[stage].status === 'waiting') setStage(run, stage, { status: 'pending' });
      await saveRun(paths, run);
      await drive(run.id);
      return;
    }
    case 'pick': {
      const paths = await findRun(positional[0] ?? '');
      const pick = Number(positional[1]);
      if (!existsSync(momentsFile(paths))) throw new Error('This run has no storyboards to pick from yet.');
      const count = (JSON.parse(readFileSync(momentsFile(paths), 'utf8')) as unknown[]).length;
      if (!Number.isInteger(pick) || pick < 1 || pick > count) throw new Error(`Pick a number from 1 to ${count}.`);
      await writeFile(pickFile(paths), JSON.stringify({ pick }));
      const run = await loadRun(paths);
      setStage(run, 'understand', { status: 'pending', note: undefined });
      await saveRun(paths, run);
      await drive(run.id);
      return;
    }
    case 'approve': {
      const paths = await findRun(positional[0] ?? '');
      const run = await loadRun(paths);
      if (run.stages.verify.status !== 'waiting') throw new Error('This run is not waiting for approval.');
      completeByHand(run, 'verify', 'approved');
      await saveRun(paths, run);
      console.log(formatStatus(run));
      console.log(`\nApproved: games/${run.slug}/ and dist/${run.slug}-playable.html.`);
      return;
    }
    case 'watch': {
      const paths = await findRun(positional[0] ?? '');
      const run = await loadRun(paths);
      const stream = paths.stage('generate', 'agent.jsonl');
      const started = Date.parse(run.stages.generate.startedAt ?? '') || 0;
      const file = existsSync(stream) ? stream : await latestSession(started);
      if (!file) throw new Error(`The code agent has not started for run ${run.id} (generate is ${run.stages.generate.status}).`);
      console.log(`Following the code agent of ${run.id} (${file}). Ctrl-C stops watching, not the agent.\n`);
      await follow(file, (line) => console.log(line), async () => (await loadRun(paths)).stages.generate.status !== 'running');
      console.log(`\n${formatStatus(await loadRun(paths))}`);
      return;
    }
    case 'status': {
      if (!positional[0]) throw new Error('Which run? `pnpm factory status <run>`');
      console.log(formatStatus(await loadRun(await findRun(positional[0]))));
      return;
    }
    default:
      console.log(USAGE);
  }
};

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(`\n${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
