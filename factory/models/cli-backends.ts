import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { exec as defaultExec, type Exec } from '../tools/exec.ts';
import { loadImage, type Model } from './model.ts';

const TIMEOUT = 10 * 60_000;

type ClaudeResult = { type: 'result'; is_error?: boolean; result?: string; total_cost_usd?: number; subtype?: string };

/** `claude -p` with the images sent inline over stream-json and every tool switched off: a plain model call. */
export const claudeCli = (model: string, run: Exec = defaultExec, bin = 'claude'): Model => ({
  name: `claude-cli:${model}`,
  complete: async ({ system, prompt, images = [] }) => {
    const blocks = await Promise.all(images.map(loadImage));
    const content = [
      ...blocks.map((image) => ({ type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data.toString('base64') } })),
      { type: 'text', text: prompt },
    ];
    const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--tools', '', '--model', model];
    if (system) args.push('--system-prompt', system);
    const started = Date.now();
    const output = await run(bin, args, {
      input: `${JSON.stringify({ type: 'user', message: { role: 'user', content } })}\n`,
      timeoutMs: TIMEOUT,
      cwd: tmpdir(),
    });
    const result = output.stdout
      .toString('utf8')
      .split('\n')
      .filter((line) => line.startsWith('{'))
      .map((line) => JSON.parse(line) as { type?: string })
      .find((event): event is ClaudeResult => event.type === 'result');
    if (!result || result.is_error || typeof result.result !== 'string') {
      throw new Error(`claude -p failed (${output.code}): ${result?.result ?? result?.subtype ?? output.stderr.slice(-400)}`);
    }
    return { text: result.result, usage: { model: `claude-cli:${model}`, ms: Date.now() - started, costUsd: result.total_cost_usd } };
  },
});

/**
 * `cursor-agent -p` in read-only ask mode. It cannot take inline images, so they are written to a scratch
 * folder it is pointed at and asked to open.
 */
export const cursorCli = (model: string, run: Exec = defaultExec, bin = 'cursor-agent'): Model => ({
  name: `cursor-cli:${model}`,
  complete: async ({ system, prompt, images = [] }) => {
    const dir = await mkdtemp(join(tmpdir(), 'factory-cursor-'));
    try {
      const names: string[] = [];
      for (const [index, image] of images.entries()) {
        const { data, mediaType } = await loadImage(image);
        const name = `image-${String(index + 1).padStart(2, '0')}.${mediaType.split('/')[1]}`;
        await writeFile(join(dir, name), data);
        names.push(name);
      }
      const seeImages = names.length
        ? `Open and look at these image files in the workspace, in order, before answering: ${names.join(', ')}.\n\n`
        : '';
      const text = `${system ? `${system}\n\n` : ''}${seeImages}${prompt}`;
      const started = Date.now();
      const args = ['-p', '--output-format', 'json', '--mode', 'ask', '--trust', '--workspace', dir, '--model', model, text];
      const output = await run(bin, args, { timeoutMs: TIMEOUT, cwd: dir });
      const raw = output.stdout.toString('utf8').trim();
      if (output.code !== 0) throw new Error(`cursor-agent failed (${output.code}): ${output.stderr.slice(-400) || raw.slice(-400)}`);
      let answer = raw;
      try {
        const parsed = JSON.parse(raw) as { result?: string; is_error?: boolean };
        if (parsed.is_error) throw new Error(`cursor-agent failed: ${parsed.result}`);
        answer = parsed.result ?? raw;
      } catch (error) {
        if (error instanceof Error && error.message.startsWith('cursor-agent failed')) throw error;
      }
      return { text: answer, usage: { model: `cursor-cli:${model}`, ms: Date.now() - started } };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  },
});
