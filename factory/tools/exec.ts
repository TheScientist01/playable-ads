import { spawn } from 'node:child_process';

export type ExecOptions = {
  input?: string | Buffer;
  timeoutMs?: number;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
};

export type ExecResult = { code: number; stdout: Buffer; stderr: string };

export type Exec = (command: string, args: string[], options?: ExecOptions) => Promise<ExecResult>;

const STDERR_CAP = 64 * 1024;

export const exec: Exec = (command, args, options = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: options.cwd, env: options.env ?? process.env, stdio: ['pipe', 'pipe', 'pipe'] });
    const out: Buffer[] = [];
    let stderr = '';
    let timedOut = false;
    const timer = options.timeoutMs
      ? setTimeout(() => {
          timedOut = true;
          child.kill('SIGKILL');
        }, options.timeoutMs)
      : null;
    child.stdout.on('data', (chunk: Buffer) => out.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < STDERR_CAP) stderr += chunk.toString('utf8');
    });
    child.on('error', (error) => {
      if (timer) clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      resolve({ code: timedOut ? 124 : (code ?? 1), stdout: Buffer.concat(out), stderr: timedOut ? `${stderr}\n(timed out)` : stderr });
    });
    child.stdin.on('error', () => {});
    child.stdin.end(options.input ?? '');
  });

export class CommandError extends Error {
  readonly code: number;
  constructor(command: string, args: string[], result: ExecResult) {
    super(`${command} ${args.join(' ')} exited with ${result.code}: ${result.stderr.trim().slice(-800)}`);
    this.code = result.code;
  }
}

/** Runs a command and returns its stdout as text, throwing on a non-zero exit. */
export const execText = async (run: Exec, command: string, args: string[], options?: ExecOptions) => {
  const result = await run(command, args, options);
  if (result.code !== 0) throw new CommandError(command, args, result);
  return result.stdout.toString('utf8');
};
