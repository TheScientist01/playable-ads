import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import type { StageRunner } from '../run/pipeline.ts';
import { readManifest, writeManifest } from '../run/state.ts';
import { adbDevice, type Device } from '../tools/adb.ts';
import { startEmulator } from '../tools/emulator.ts';
import { need } from '../tools/sdk.ts';
import type { FetchManifest, FileEntry } from './fetch.ts';

export type RemoteFile = { path: string; bytes: number };
export type HarvestManifest = { rooted: boolean; dir: string; files: FileEntry[]; skipped: RemoteFile[] };

/** Code, native libraries and caches of compiled code never hold art. */
const IGNORED = /\/(code_cache|lib|app_webview|no_backup|shared_prefs)\/|\.(so|dex|odex|vdex|oat|db-wal|db-shm|lock|tmp)$/;

export const parseListing = (text: string): RemoteFile[] =>
  text
    .split('\n')
    .map((line) => /^\s*(\d+)\s+(\/.+?)\s*$/.exec(line))
    .filter((match): match is RegExpExecArray => Boolean(match))
    .map((match) => ({ bytes: Number(match[1]), path: match[2] }));

/** Files to copy, in order, within the per-file and total size limits. */
export const selectFiles = (files: RemoteFile[], maxFileBytes: number, maxTotalBytes: number) => {
  const chosen: RemoteFile[] = [];
  const skipped: RemoteFile[] = [];
  let total = 0;
  for (const file of files) {
    if (IGNORED.test(file.path) || file.bytes === 0) continue;
    if (file.bytes > maxFileBytes || total + file.bytes > maxTotalBytes) skipped.push(file);
    else {
      chosen.push(file);
      total += file.bytes;
    }
  }
  return { chosen, skipped };
};

export const remoteDirs = (pkg: string, rooted: boolean) => [`/sdcard/Android/data/${pkg}`, ...(rooted ? [`/data/data/${pkg}`] : [])];

const listRemote = async (device: Device, dir: string) =>
  parseListing(await device.shell(`find ${dir} -type f -exec stat -c '%s %n' {} + 2>/dev/null; true`, 120_000));

const installed = async (device: Device, pkg: string) => (await device.shell(`pm path ${pkg}; true`)).includes('package:');

export const harvestStage: StageRunner = async ({ run, paths, config, env, tools, log }) => {
  const emulator = await startEmulator(tools, config, { headless: env.FACTORY_HEADLESS !== '0', log: paths.stage('play', 'emulator.log') });
  const device = adbDevice(need(tools, 'adb'), emulator.serial);
  const rooted = await device.root();
  if (!(await installed(device, run.package))) {
    // Play was done by hand: install and open the game once so it downloads its content.
    const fetched = await readManifest<FetchManifest>(paths, 'fetch');
    log('  the game is not on the emulator; installing it and letting it download for two minutes');
    await device.install(fetched.apks.map((file) => file.path));
    await device.pushObb(run.package, fetched.obbs.map((file) => file.path));
    await device.launch(run.package);
    await new Promise((resolve) => setTimeout(resolve, 120_000));
  }
  await device.stop(run.package);

  const listed = (await Promise.all(remoteDirs(run.package, rooted).map((dir) => listRemote(device, dir)))).flat();
  const { chosen, skipped } = selectFiles(listed, config.harvest.maxFileMb * 1e6, config.harvest.maxTotalMb * 1e6);
  const dir = paths.stage('harvest', 'files');
  const files: FileEntry[] = [];
  log(`  copying ${chosen.length} files (${(chosen.reduce((sum, file) => sum + file.bytes, 0) / 1e6).toFixed(0)} MB)`);
  for (const file of chosen) {
    const local = join(dir, file.path.replace(/^\/+/, ''));
    await mkdir(join(local, '..'), { recursive: true });
    await device.pull(file.path, local);
    files.push({ path: local, bytes: file.bytes });
  }
  await writeManifest(paths, 'harvest', { rooted, dir, files, skipped } satisfies HarvestManifest);
  return { status: 'done', note: `${files.length} files${skipped.length ? `, ${skipped.length} over the size limits` : ''}${rooted ? '' : ', without root'}` };
};
