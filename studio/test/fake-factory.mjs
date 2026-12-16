// Stands in for factory/cli.ts: moves a run to the storyboard checkpoint, then to a finished playable.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [command, ...args] = process.argv.slice(2);
const root = join('factory', 'runs', 'studio.test_game', 'R1');
const stages = ['fetch', 'play', 'harvest', 'extract', 'catalog', 'understand', 'generate', 'verify'];
const at = new Date().toISOString();
const write = (file, data) => {
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data));
};

writeFileSync(
  `env-${command}.json`,
  JSON.stringify({ args, anthropic: process.env.ANTHROPIC_API_KEY ?? null, openai: process.env.OPENAI_API_KEY ?? null, secret: process.env.STUDIO_TEST_SECRET ?? null, home: process.env.HOME }),
);

if (command === 'run') {
  const state = { id: 'R1', package: 'studio.test_game', slug: 'test-game', createdAt: at, options: {}, stages: {} };
  for (const stage of stages) state.stages[stage] = { status: 'pending' };
  for (const stage of ['fetch', 'play', 'harvest', 'extract', 'catalog']) state.stages[stage] = { status: 'done', startedAt: at, endedAt: at, note: `/secret/path/${stage} done` };
  state.stages.understand = { status: 'waiting', startedAt: at, endedAt: at, note: 'Checkpoint 1' };
  write(join(root, 'run.json'), state);
  write(join(root, 'understand', 'moments.json'), [
    { title: 'Raid', why: 'The core loop', loop: 'Tap to deploy', adSeconds: 25, startSec: 0, endSec: 60, needs: [], beats: [{ title: 'Deploy', startSec: 0, endSec: 5, adSec: 5, viewer: 'taps' }] },
    { title: 'Build', why: 'The meta', loop: 'Tap to build', adSeconds: 22, startSec: 0, endSec: 60, needs: [], beats: [] },
  ]);
} else if (command === 'pick') {
  const state = JSON.parse(readFileSync(join(root, 'run.json'), 'utf8'));
  state.stages.understand = { status: 'done', startedAt: at, endedAt: at };
  state.stages.generate = { status: 'done', startedAt: at, endedAt: at };
  state.stages.verify = { status: 'waiting', startedAt: at, endedAt: at, note: 'Checkpoint 2' };
  write(join(root, 'run.json'), state);
  write(join(root, 'verify', 'manifest.json'), { gates: [{ name: 'Type check', ok: true, detail: 'src/secret.ts ok' }], report: 'x', passed: true });
  write(join(root, 'verify', 'shots', 'iphone-landscape-end.png'), 'png');
  write(join(root, 'generate', 'manifest.json'), { slug: 'test-game', agent: 'claude', costUsd: 1.5, minutes: 1, assets: [] });
  write(join('dist', 'test-game-playable.html'), '<!doctype html><title>ad</title>');
} else {
  process.exitCode = 2;
}
