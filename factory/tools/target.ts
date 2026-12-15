import type { Env, FactoryConfig } from '../config.ts';
import { startEmulator } from './emulator.ts';
import { exec as defaultExec, type Exec } from './exec.ts';
import { need, type Tools } from './sdk.ts';

/** Where the game runs: the factory's emulator, or a phone over USB when FACTORY_DEVICE names one. */
export type Target = { serial: string; physical: boolean };

export const connectTarget = async (
  { tools, config, env, log, emulatorLog }: { tools: Tools; config: FactoryConfig; env: Env; log: (message: string) => void; emulatorLog: string },
  run: Exec = defaultExec,
): Promise<Target> => {
  const serial = env.FACTORY_DEVICE?.trim();
  if (!serial) {
    log('  starting the emulator');
    const emulator = await startEmulator(tools, config, { headless: env.FACTORY_HEADLESS !== '0', log: emulatorLog });
    return { serial: emulator.serial, physical: false };
  }
  const state = await run(need(tools, 'adb'), ['-s', serial, 'get-state'], { timeoutMs: 15_000 });
  if (state.code !== 0 || state.stdout.toString().trim() !== 'device') {
    throw new Error(`FACTORY_DEVICE=${serial} is not connected (\`adb devices\` lists what is). Plug it in, allow USB debugging, and keep it unlocked.`);
  }
  log(`  using the phone ${serial}`);
  return { serial, physical: true };
};
