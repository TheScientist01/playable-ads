import { spawn } from 'node:child_process';
import { appendFileSync, createWriteStream, existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { ModelChoice } from '../config.ts';
import { pickChoice, detectAvailability } from '../models/select.ts';
import { REPO, type RunPaths } from '../run/paths.ts';
import type { StageRunner } from '../run/pipeline.ts';
import { readManifest, writeManifest, type RunState } from '../run/state.ts';
import { formatLine } from './agent-log.ts';
import type { CatalogManifest } from './catalog/catalog-stage.ts';
import { AD_SECONDS } from './understand/prompts.ts';
import type { UnderstandManifest } from './understand/understand-stage.ts';

export type Provenance = { asset: string; from: 'extracted' | 'rebuilt' | 'generated'; source?: string };
export type GenerateManifest = { slug: string; agent: string; costUsd?: number; minutes: number; assets: Provenance[] };

/** The entry page every game in this repo has, titled for the new game. */
export const entryHtml = (slug: string, title: string) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>${title.replace(/[<>&"]/g, '')} · Playable</title>
  </head>
  <body>
    <div id="loader" data-theme="default" data-title="${title.replace(/[<>&"]/g, '')}"></div>
    <div id="game"></div>
    <script type="module" src="/games/${slug}/main.ts"></script>
  </body>
</html>
`;

/** Adds the game's page to Vite's inputs (once). */
export const withViteInput = (config: string, slug: string) => {
  const entry = `'${slug}.html'`;
  if (config.includes(entry)) return config;
  const match = /input:\s*\[([\s\S]*?)\n(\s*)\]/.exec(config);
  if (!match) throw new Error('vite.config.ts has no rollupOptions.input list to add the game to.');
  const indent = /\n(\s*)'/.exec(match[1])?.[1] ?? `${match[2]}  `;
  const body = match[1].replace(/,?\s*$/, '');
  return config.replace(match[0], `input: [${body},\n${indent}${entry},\n${match[2]}]`);
};

export const registerGame = async (slug: string, title: string, repo = REPO) => {
  const html = join(repo, `${slug}.html`);
  if (!existsSync(html)) await writeFile(html, entryHtml(slug, title));
  const vite = join(repo, 'vite.config.ts');
  await writeFile(vite, withViteInput(await readFile(vite, 'utf8'), slug));
};

export const generatePrompt = (run: RunState, paths: RunPaths, spec: string, catalogFile: string, frames: string[]) => `You are adding a new playable ad game to this repo: \`games/${run.slug}/\`, rebuilt from the real game ${run.package}.

Read first, and follow its structure and conventions exactly: \`games/dominations/\` (main.ts, game/config.ts, game/session.ts,
game/render/*, translations.ts, test/battle.test.ts) and \`runtime/\` (mountPlayable, stage fitting, effects, sound, store links, MRAID).
\`README.md\` explains how a game behaves. Do not modify other games or the runtime.

The gameplay spec to build, written from the real game's recording:

---
${spec}
---

Materials:
- Catalog of assets extracted from the game: ${catalogFile} (JSON: assets with id, path, role, description, size; animations as lists of ids).
- Frames of each beat of the chosen storyboard, in order, with times in their names: ${frames.slice(0, 80).join(', ')}
- The full recording frames and play log are under ${paths.root}.
- Official UI art from the game's marketing team, if there is any for this game: \`public/provided_assets/\` (WebP). Its README.md says
  which game it belongs to, what each piece is and where it fits. Where a piece fits, use it in place of an extracted, rebuilt or generated
  copy, and record it in assets.json as "extracted" with its \`public/provided_assets/<file>\` path as the source.

Do this:
1. Copy the assets you use into \`games/${run.slug}/assets/\`, converted to WebP with \`cwebp -q 85 in.png -o out.webp\` (it keeps transparency; ffmpeg here may have no WebP encoder), cropped and
   packed into sprite sheets where that makes sense. Keep the exported single file under 5 MB.
2. Where the catalog has nothing usable, crop the element from the clearest frame (that is a "rebuilt" asset).
3. Write the game: \`games/${run.slug}/main.ts\` with mountPlayable (landscape or portrait as the real game is), the session logic, renderers,
   translations (every visible string), sounds if the catalog has them, the tutorial hand, the win, and the end card with the store button.
   The page's loading screen is already in \`${run.slug}.html\` (runtime/page-loader.ts): drive it from main.ts with \`pageLoader\`
   (runtime/playable/loader.ts), giving it the game's logo, its \`onImage\` to \`loadImages\`, and \`done()\` once mounted, as the
   DomiNations games do. Add a theme in the game's colours to LOADER_THEMES and name it in the page's data-theme.
   Follow the spec's ad timeline: the whole arc compressed into ${AD_SECONDS.min}–${AD_SECONDS.max} seconds, ending on the win and the victory screen,
   then the end card. A viewer who follows the tutorial hand reaches the victory screen by ${AD_SECONDS.max} s, and one who stops tapping
   still gets there because the battle plays on by itself.
   \`${run.slug}.html\` and the Vite input are already registered.
4. Write \`games/${run.slug}/test/*.test.ts\` covering the core loop, the win and the end card, like the DomiNations tests, and that
   stepping the session through the tutorial taps reaches the victory screen within ${AD_SECONDS.max} s of game time.
5. Make these pass, fixing until they do: \`npx tsc --noEmit -p .\` and \`npx vitest run games/${run.slug}\`, then
   \`node scripts/export-playable.mjs ${run.slug}\`.
6. Write \`${paths.stage('generate', 'assets.json')}\`: a JSON array of {"asset": "games/${run.slug}/assets/<file>", "from": "extracted" | "rebuilt" | "generated",
   "source": "<catalog id(s) or frame file>"} for every asset file.

Match the real game's look as closely as the frames allow: layout, colours, fonts, timing and effects. It must show real gameplay.`;

const COMMANDS = ['npx tsc', 'npx vitest', 'node', 'python3', 'uv', 'ffmpeg', 'ffprobe', 'cwebp', 'sips', 'cd', 'cp', 'mv', 'mkdir', 'ls', 'which'];
const READERS = ['cat', 'head', 'tail', 'wc', 'file', 'od', 'printf', 'echo', 'sort', 'find', 'du'];
const ALLOWED_TOOLS = ['Read', 'Write', 'Edit', 'Glob', 'Grep', ...[...COMMANDS, ...READERS].map((command) => `Bash(${command}:*)`)];

/** Blocked even with full access: nothing leaves this machine, and nothing outside the build is deleted or published. */
const DENIED_TOOLS = [
  'Bash(git push:*)',
  'Bash(git reset:*)',
  'Bash(git checkout:*)',
  'Bash(git clean:*)',
  'Bash(rm -rf:*)',
  'Bash(sudo:*)',
  'Bash(curl:*)',
  'Bash(wget:*)',
  'Bash(ssh:*)',
  'Bash(scp:*)',
  'Bash(npm publish:*)',
  'Bash(pnpm publish:*)',
  'WebFetch',
  'WebSearch',
];

/** Permission flags for the agent: an allow list by default, everything but the deny list with FACTORY_AGENT_FULL_ACCESS=1. */
export const permissionArgs = (fullAccess: boolean) =>
  fullAccess
    ? ['--dangerously-skip-permissions', '--disallowedTools', ...DENIED_TOOLS]
    : ['--permission-mode', 'acceptEdits', '--allowedTools', ...ALLOWED_TOOLS, '--disallowedTools', ...DENIED_TOOLS];

/**
 * Runs the claude CLI as a code agent in the repo. Its event stream is kept raw in `streamFile` and passed
 * to `onStep` one readable line at a time, so a long build can be followed live.
 */
export const runCodeAgent = async (
  choice: ModelChoice,
  prompt: string,
  addDir: string,
  {
    streamFile,
    onStep,
    fullAccess = false,
    timeoutMs = 3 * 60 * 60_000,
  }: { streamFile: string; onStep: (line: string) => void; fullAccess?: boolean; timeoutMs?: number },
) => {
  if (choice.backend !== 'claude-cli') throw new Error(`The code role needs the claude-cli backend (configured: ${choice.backend}).`);
  // The tool lists are variadic, so they go last; the prompt arrives on stdin.
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--model', choice.model, '--add-dir', addDir, ...permissionArgs(fullAccess)];
  const child = spawn('claude', args, { cwd: REPO, stdio: ['pipe', 'pipe', 'pipe'] });
  const stream = createWriteStream(streamFile, { flags: 'a' });
  let result: { is_error?: boolean; result?: string; total_cost_usd?: number } | undefined;
  let stderr = '';
  let rest = '';
  const timer = setTimeout(() => child.kill('SIGTERM'), timeoutMs);
  child.stderr.on('data', (chunk: Buffer) => (stderr = (stderr + chunk.toString()).slice(-4000)));
  child.stdout.on('data', (chunk: Buffer) => {
    stream.write(chunk);
    const lines = (rest + chunk.toString('utf8')).split('\n');
    rest = lines.pop() ?? '';
    for (const line of lines) {
      formatLine(line).forEach(onStep);
      if (line.includes('"type":"result"')) {
        try {
          result = JSON.parse(line);
        } catch {
          // a broken result line is reported as a failure below
        }
      }
    }
  });
  child.stdin.end(prompt);
  const code = await new Promise<number>((resolve) => child.on('close', (exit) => resolve(exit ?? 1)));
  clearTimeout(timer);
  stream.end();
  if (code !== 0 || !result || result.is_error) throw new Error(`The code agent failed (${code}): ${(result?.result ?? stderr).slice(-800) || 'no result'}`);
  return { summary: result.result ?? '', costUsd: result.total_cost_usd };
};

export const generateStage: StageRunner = async ({ run, paths, config, env, log }) => {
  const understood = await readManifest<UnderstandManifest>(paths, 'understand');
  const catalog = await readManifest<CatalogManifest>(paths, 'catalog');
  const choice = pickChoice('code', config.models.code, await detectAvailability(env));
  await registerGame(run.slug, understood.moment.title);
  const prompt = generatePrompt(run, paths, await readFile(understood.specFile, 'utf8'), catalog.file, understood.frames.map((frame) => frame.file));
  await writeFile(paths.stage('generate', 'prompt.md'), prompt);
  log(`  the code agent (${choice.backend}:${choice.model}) is building games/${run.slug}/; this takes a while`);
  const started = Date.now();
  const readable = paths.stage('generate', 'agent.log');
  log(`  follow it with \`pnpm factory watch ${run.id}\` or in ${readable}`);
  const result = await runCodeAgent(choice, prompt, paths.root, {
    streamFile: paths.stage('generate', 'agent.jsonl'),
    fullAccess: env.FACTORY_AGENT_FULL_ACCESS === '1',
    onStep: (line) => {
      log(`    ${line}`);
      appendFileSync(readable, `${line}\n`);
    },
  });
  await writeFile(paths.stage('generate', 'agent-summary.md'), result.summary);
  if (!existsSync(join(REPO, 'games', run.slug, 'main.ts'))) throw new Error(`The code agent finished without writing games/${run.slug}/main.ts.`);
  const assetsFile = paths.stage('generate', 'assets.json');
  const assets = existsSync(assetsFile) ? (JSON.parse(await readFile(assetsFile, 'utf8')) as Provenance[]) : [];
  await writeManifest(paths, 'generate', {
    slug: run.slug,
    agent: `${choice.backend}:${choice.model}`,
    costUsd: result.costUsd,
    minutes: Math.round((Date.now() - started) / 60_000),
    assets,
  } satisfies GenerateManifest);
  return { status: 'done', note: `games/${run.slug}/ written` };
};
