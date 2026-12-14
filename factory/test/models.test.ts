import { describe, expect, it } from 'vitest';

import type { FactoryConfig } from '../config.ts';
import { claudeCli } from '../models/cli-backends.ts';
import { anthropicApi, geminiApi, openaiApi } from '../models/http-backends.ts';
import { completeJson, extractJson } from '../models/json.ts';
import type { Model } from '../models/model.ts';
import { modelPicker, pickChoice, type Availability } from '../models/select.ts';
import type { Exec } from '../tools/exec.ts';

const png = { data: Buffer.from([137, 80, 78, 71]), mediaType: 'image/png' as const };

describe('extractJson', () => {
  it('reads a fenced block, a bare answer, or JSON inside prose', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('[1,2]')).toEqual([1, 2]);
    expect(extractJson('Sure! {"action":"tap","why":"the } button"} hope that helps')).toEqual({ action: 'tap', why: 'the } button' });
  });

  it('fails clearly when there is no JSON', () => {
    expect(() => extractJson('no idea')).toThrow('No JSON');
  });
});

describe('completeJson', () => {
  it('asks again once, naming the problem', async () => {
    const prompts: string[] = [];
    const answers = ['not json', '{"ok":true}'];
    const model: Model = { name: 'fake', complete: async ({ prompt }) => (prompts.push(prompt), { text: answers.shift()!, usage: { model: 'fake', ms: 1 } }) };
    const value = await completeJson(model, { prompt: 'go' }, (v) => v as { ok: boolean });
    expect(value).toEqual({ ok: true });
    expect(prompts[1]).toContain('could not be used');
  });

  it('gives up after the second unusable answer', async () => {
    const model: Model = { name: 'fake', complete: async () => ({ text: '{"x":1}', usage: { model: 'fake', ms: 1 } }) };
    const check = (value: unknown) => {
      if (!(value as { action?: string }).action) throw new Error('missing action');
      return value;
    };
    await expect(completeJson(model, { prompt: 'go' }, check)).rejects.toThrow('missing action');
  });
});

describe('claude-cli backend', () => {
  it('sends the image inline with tools off and reads the result event', async () => {
    let call: { args: string[]; input: string } | undefined;
    const run: Exec = async (_command, args, options) => {
      call = { args, input: String(options?.input) };
      const lines = [{ type: 'system' }, { type: 'result', result: '{"action":"tap"}', total_cost_usd: 0.02 }];
      return { code: 0, stdout: Buffer.from(lines.map((line) => JSON.stringify(line)).join('\n')), stderr: '' };
    };
    const result = await claudeCli('claude-opus-5-5', run).complete({ system: 'sys', prompt: 'hi', images: [png] });
    expect(result.text).toBe('{"action":"tap"}');
    expect(result.usage.costUsd).toBe(0.02);
    expect(call!.args).toEqual(expect.arrayContaining(['--tools', '', '--model', 'claude-opus-5-5', '--system-prompt', 'sys']));
    const message = JSON.parse(call!.input);
    expect(message.message.content[0]).toMatchObject({ type: 'image', source: { media_type: 'image/png' } });
    expect(message.message.content[1]).toEqual({ type: 'text', text: 'hi' });
  });

  it('surfaces an error result', async () => {
    const run: Exec = async () => ({ code: 1, stdout: Buffer.from(JSON.stringify({ type: 'result', is_error: true, result: 'rate limited' })), stderr: '' });
    await expect(claudeCli('m', run).complete({ prompt: 'x' })).rejects.toThrow('rate limited');
  });
});

describe('HTTP backends', () => {
  const fakeFetch = (answer: unknown, seen: { url?: string; body?: unknown; headers?: unknown }) =>
    (async (url: string, init: RequestInit) => {
      seen.url = url;
      seen.body = JSON.parse(String(init.body));
      seen.headers = init.headers;
      return new Response(JSON.stringify(answer), { status: 200 });
    }) as unknown as typeof fetch;

  it('anthropic', async () => {
    const seen: { body?: unknown } = {};
    const model = anthropicApi('m', 'k', fakeFetch({ content: [{ type: 'text', text: 'hello' }] }, seen));
    expect((await model.complete({ prompt: 'p', images: [png] })).text).toBe('hello');
    expect(JSON.stringify(seen.body)).toContain('"media_type":"image/png"');
  });

  it('openai', async () => {
    const seen: { body?: unknown } = {};
    const model = openaiApi('m', 'k', fakeFetch({ output: [{ content: [{ type: 'output_text', text: 'hi' }] }] }, seen));
    expect((await model.complete({ prompt: 'p', images: [png], system: 's' })).text).toBe('hi');
    expect(seen.body).toMatchObject({ instructions: 's' });
    expect(JSON.stringify(seen.body)).toContain('data:image/png;base64,');
  });

  it('gemini', async () => {
    const seen: { url?: string } = {};
    const model = geminiApi('gemini-4', 'k', fakeFetch({ candidates: [{ content: { parts: [{ text: 'yo' }] } }] }, seen));
    expect((await model.complete({ prompt: 'p' })).text).toBe('yo');
    expect(seen.url).toContain('/models/gemini-4:generateContent');
  });

  it('reports an HTTP error with the status', async () => {
    const failing = (async () => new Response('nope', { status: 429 })) as unknown as typeof fetch;
    await expect(openaiApi('m', 'k', failing).complete({ prompt: 'p' })).rejects.toThrow('429');
  });
});

describe('model selection', () => {
  const choices = [
    { backend: 'openai' as const, model: 'gpt-6.3-astra' },
    { backend: 'cursor-cli' as const, model: 'gpt-6.3-astra-high' },
    { backend: 'claude-cli' as const, model: 'claude-opus-5-5' },
  ];
  const nothing: Availability = { claudeCli: false, cursorCli: false, env: {} };

  it('takes the first backend that is available', () => {
    expect(pickChoice('video', choices, { ...nothing, claudeCli: true }).backend).toBe('claude-cli');
    expect(pickChoice('video', choices, { ...nothing, claudeCli: true, env: { OPENAI_API_KEY: 'x' } }).backend).toBe('openai');
    expect(pickChoice('video', choices, { ...nothing, cursorCli: true, claudeCli: true }).backend).toBe('cursor-cli');
  });

  it('explains what was tried when nothing is available', () => {
    expect(() => pickChoice('video', choices, nothing)).toThrow('openai:gpt-6.3-astra, cursor-cli:gpt-6.3-astra-high');
  });

  it('builds the chosen model', () => {
    const config = { models: { play: choices, asset: choices, video: choices, code: choices } } as unknown as FactoryConfig;
    expect(modelPicker(config, { ...nothing, claudeCli: true })('code').name).toBe('claude-cli:claude-opus-5-5');
  });
});
