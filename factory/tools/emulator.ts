import { spawn } from 'node:child_process';
import { existsSync, openSync } from 'node:fs';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

import type { FactoryConfig } from '../config.ts';
import { execText, exec as defaultExec, type Exec } from './exec.ts';
import { need, type Tools } from './sdk.ts';

/** Its own console port, so the factory never grabs an emulator someone else is using. */
export const PORT = 5584;
export const SERIAL = `emulator-${PORT}`;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const avdDir = (name: string) => join(homedir(), '.android', 'avd', `${name}.avd`);
export const imageDir = (tools: Tools, image: string) => join(tools.sdkRoot, ...image.split(';'));
/** A finished image install, not just the folder sdkmanager creates when it starts downloading. */
export const imageInstalled = (tools: Tools, image: string) => existsSync(join(imageDir(tools, image), 'source.properties'));

/** Settings the AVD needs for big games: room for downloads, a hardware keyboard, host GPU. */
/** Room for one big game and its downloads; the emulator wants 1.2× this free on disk to start. */
export const DATA_GB = 12;

export const AVD_SETTINGS: Record<string, string> = {
  'disk.dataPartition.size': `${DATA_GB}G`,
  'hw.keyboard': 'yes',
  'hw.gpu.enabled': 'yes',
  'hw.gpu.mode': 'host',
  'hw.ramSize': '4096',
  'vm.heapSize': '512',
};

export const withSettings = (ini: string, settings: Record<string, string>) => {
  const lines = ini.split('\n').filter((line) => !Object.keys(settings).some((key) => line.startsWith(`${key}=`) || line.startsWith(`${key} =`)));
  return `${[...lines.filter(Boolean), ...Object.entries(settings).map(([key, value]) => `${key}=${value}`)].join('\n')}\n`;
};

export const createAvd = async (tools: Tools, config: FactoryConfig, run: Exec = defaultExec) => {
  const { avd, image, device } = config.emulator;
  if (!existsSync(avdDir(avd))) {
    await execText(run, need(tools, 'avdmanager'), ['create', 'avd', '-n', avd, '-k', image, '-d', device], {
      input: 'no\n',
      // avdmanager finds the SDK from its own install folder (Homebrew's is not the SDK) and ignores
      // ANDROID_HOME; pointing its tools dir inside the SDK is the only way to aim it.
      env: { ...tools.env, AVDMANAGER_OPTS: `-Dcom.android.sdkmanager.toolsdir=${join(tools.sdkRoot, 'cmdline-tools', 'latest')}` },
      timeoutMs: 120_000,
    });
  }
  const ini = join(avdDir(avd), 'config.ini');
  // A data partition in a temporary place is wiped between boots, which breaks the goal snapshots.
  const settings = (await readFile(ini, 'utf8')).replace(/^disk\.dataPartition\.path=.*\n?/m, '');
  await writeFile(ini, withSettings(settings, AVD_SETTINGS));
};

const booted = async (run: Exec, adb: string) => {
  const result = await run(adb, ['-s', SERIAL, 'shell', 'getprop sys.boot_completed'], { timeoutMs: 10_000 }).catch(() => null);
  return result?.code === 0 && result.stdout.toString('utf8').trim() === '1';
};

export type Emulator = { serial: string; stop: () => Promise<void> };

/** Boots the factory AVD (or reuses it if already up) and waits for Android to finish starting. */
export const startEmulator = async (tools: Tools, config: FactoryConfig, options: { headless: boolean; log: string }, run: Exec = defaultExec): Promise<Emulator> => {
  const adb = need(tools, 'adb');
  if (!(await booted(run, adb))) {
    if (!existsSync(avdDir(config.emulator.avd))) throw new Error(`There is no "${config.emulator.avd}" emulator yet. Run \`pnpm factory setup\`.`);
    // No quick-boot snapshot on exit: each one is a full RAM image, and the goal snapshots are saved on purpose.
    const args = ['-avd', config.emulator.avd, '-port', String(PORT), '-no-boot-anim', '-no-audio', '-no-snapshot-save', '-netdelay', 'none', '-netspeed', 'full'];
    if (options.headless) args.push('-no-window');
    await appendFile(options.log, `\n$ emulator ${args.join(' ')}\n`);
    const output = openSync(options.log, 'a');
    const child = spawn(need(tools, 'emulator'), args, { env: tools.env, detached: true, stdio: ['ignore', output, output] });
    let exited: number | null = null;
    child.on('exit', (code) => (exited = code ?? 1));
    child.unref();
    const deadline = Date.now() + config.emulator.bootTimeoutSeconds * 1000;
    while (!(await booted(run, adb))) {
      if (exited !== null) throw new Error(`The emulator quit (code ${exited}) before booting; its output is in ${options.log}.`);
      if (Date.now() > deadline) throw new Error(`The emulator did not finish booting in ${config.emulator.bootTimeoutSeconds}s.`);
      await sleep(3000);
    }
    await run(adb, ['-s', SERIAL, 'shell', 'settings put global window_animation_scale 0; settings put global transition_animation_scale 0'], { timeoutMs: 20_000 });
  }
  return { serial: SERIAL, stop: async () => void (await run(adb, ['-s', SERIAL, 'emu', 'kill'], { timeoutMs: 30_000 })) };
};

export const saveSnapshot = (tools: Tools, name: string, run: Exec = defaultExec) =>
  execText(run, need(tools, 'adb'), ['-s', SERIAL, 'emu', 'avd', 'snapshot', 'save', name], { timeoutMs: 180_000 });

export const loadSnapshot = (tools: Tools, name: string, run: Exec = defaultExec) =>
  execText(run, need(tools, 'adb'), ['-s', SERIAL, 'emu', 'avd', 'snapshot', 'load', name], { timeoutMs: 180_000 });
