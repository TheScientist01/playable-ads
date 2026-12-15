import { existsSync } from 'node:fs';
import { cp, mkdir, readdir, stat } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';

import type { Env } from '../config.ts';
import type { StageRunner } from '../run/pipeline.ts';
import { writeManifest, type FetchSource } from '../run/state.ts';
import { execText, exec as defaultExec, type Exec } from '../tools/exec.ts';
import { need } from '../tools/sdk.ts';

export type FileEntry = { path: string; bytes: number };
export type FetchManifest = { source: FetchSource | 'provided'; apks: FileEntry[]; obbs: FileEntry[]; note?: string };

export const googleCredentials = (env: Env) => {
  const email = env.FACTORY_GOOGLE_EMAIL;
  const aas = env.FACTORY_GOOGLE_AAS_TOKEN;
  const auth = env.FACTORY_GOOGLE_AUTH_TOKEN;
  return email && (aas || auth) ? { email, aas, auth } : null;
};

/** Google Play when the dedicated account is configured, otherwise APKPure. */
export const chooseSource = (wanted: FetchSource | undefined, env: Env): FetchSource => {
  if (wanted === 'google-play' && !googleCredentials(env)) {
    throw new Error('Google Play needs FACTORY_GOOGLE_EMAIL and FACTORY_GOOGLE_AAS_TOKEN (or FACTORY_GOOGLE_AUTH_TOKEN) in factory/.env.local.');
  }
  return wanted ?? (googleCredentials(env) ? 'google-play' : 'apk-pure');
};

export const apkeepArgs = (pkg: string, source: FetchSource, env: Env, out: string) => {
  const args = ['-a', pkg, '-d', source];
  if (source === 'google-play') {
    const credentials = googleCredentials(env)!;
    args.push('-e', credentials.email);
    if (credentials.aas) args.push('-t', credentials.aas);
    else args.push('--auth-token', credentials.auth!);
    args.push('--accept-tos', '-o', 'split_apk=true,include_additional_files=true');
  } else {
    // APKPure has served modified apps: its downloads only ever run inside the throwaway emulator.
    args.push('-o', 'acknowledge_dangers=true,arch=arm64-v8a');
  }
  return [...args, out];
};

const walk = async (dir: string): Promise<string[]> => {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)])));
  return nested.flat();
};

/** Split-APK bundles are zips: `.xapk` (APKPure), `.apkm` (APKMirror), `.apks` (SAI, bundletool). */
const BUNDLE = /\.(xapk|apkm|apks)$/i;

/** Every APK and OBB under `dir`, unpacking split-APK bundles in place. */
export const collectPackages = async (dir: string, run: Exec = defaultExec) => {
  for (const file of await walk(dir)) {
    if (BUNDLE.test(file)) await execText(run, 'unzip', ['-o', '-q', file, '-d', file.replace(BUNDLE, '-$1')]);
  }
  const files = await walk(dir);
  const entries = async (match: (file: string) => boolean) =>
    Promise.all(files.filter(match).sort().map(async (path) => ({ path, bytes: (await stat(path)).size })));
  const apks = await entries((file) => file.endsWith('.apk'));
  const obbs = await entries((file) => file.endsWith('.obb'));
  // The base APK goes first: `adb install-multiple` wants it there.
  apks.sort((a, b) => Number(isSplit(a.path)) - Number(isSplit(b.path)));
  return { apks, obbs };
};

const isSplit = (path: string) => /(^|[._-])(split|config)[._-]/i.test(basename(path));

export const fetchStage: StageRunner = async ({ run, paths, env, tools, log }) => {
  const out = paths.stage('fetch', 'apks');
  await mkdir(out, { recursive: true });
  let source: FetchManifest['source'];
  if (run.options.apkDir) {
    const from = resolve(run.options.apkDir);
    if (!existsSync(from)) throw new Error(`No file or folder ${from}`);
    // A single downloaded file or a folder of them (base APK, splits, OBBs).
    await cp(from, (await stat(from)).isDirectory() ? out : join(out, basename(from)), { recursive: true });
    source = 'provided';
    log(`  using the files in ${from}`);
  } else {
    source = chooseSource(run.options.source, env);
    log(`  downloading ${run.package} from ${source}`);
    await execText(defaultExec, need(tools, 'apkeep'), apkeepArgs(run.package, source, env, out), { timeoutMs: 60 * 60_000 });
  }
  const { apks, obbs } = await collectPackages(out);
  if (!apks.length) throw new Error(`No APK came back for ${run.package}. Is it available in that store and region?`);
  const manifest: FetchManifest = {
    source,
    apks,
    obbs,
    note: source === 'apk-pure' ? 'Downloaded from APKPure, a third-party mirror that has served modified apps, because no Google Play account is configured. Run only in the emulator.' : undefined,
  };
  await writeManifest(paths, 'fetch', manifest);
  const mb = (apks.concat(obbs).reduce((sum, file) => sum + file.bytes, 0) / 1e6).toFixed(0);
  return { status: 'done', note: `${apks.length} APK, ${obbs.length} OBB, ${mb} MB from ${source}` };
};
