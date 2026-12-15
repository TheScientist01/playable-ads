import { existsSync } from 'node:fs';
import { open, readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';

import { REPO } from '../run/paths.ts';

type Block = { type: string; text?: string; name?: string; input?: Record<string, unknown>; is_error?: boolean; content?: unknown };
type AgentEvent = {
  type?: string;
  subtype?: string;
  timestamp?: string;
  message?: { content?: string | Block[] };
  total_cost_usd?: number;
  duration_ms?: number;
  num_turns?: number;
  is_error?: boolean;
  result?: string;
};

const short = (text: string, max: number) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
};

const where = (path: unknown) => (typeof path === 'string' ? (path.startsWith(REPO) ? relative(REPO, path) : path) : '');

const toolLine = ({ name = '?', input = {} }: Block) => {
  switch (name) {
    case 'Read':
    case 'Write':
    case 'Edit':
    case 'MultiEdit':
      return `${name.toLowerCase()} ${where(input.file_path)}`;
    case 'Bash':
      return `$ ${short(String(input.command ?? ''), 140)}`;
    case 'Grep':
    case 'Glob':
      return `${name.toLowerCase()} ${short(String(input.pattern ?? ''), 80)}${input.path ? ` in ${where(input.path)}` : ''}`;
    default:
      return name;
  }
};

/** One readable line per thing the code agent does, from its live stream or its saved session transcript (same shape). */
export const describeEvent = (event: AgentEvent): string[] => {
  if (event.type === 'result') {
    const minutes = ((event.duration_ms ?? 0) / 60_000).toFixed(1);
    return [`${event.is_error ? 'failed' : 'finished'} after ${minutes} min, ${event.num_turns ?? '?'} turns, $${(event.total_cost_usd ?? 0).toFixed(2)}`];
  }
  const content = event.message?.content;
  if (!Array.isArray(content)) return [];
  const lines: string[] = [];
  for (const block of content) {
    if (event.type === 'assistant' && block.type === 'text' && block.text?.trim()) lines.push(`says: ${short(block.text, 220)}`);
    if (event.type === 'assistant' && block.type === 'tool_use') lines.push(`→ ${toolLine(block)}`);
    if (event.type === 'user' && block.type === 'tool_result' && block.is_error) lines.push(`  ✗ ${short(typeof block.content === 'string' ? block.content : JSON.stringify(block.content), 160)}`);
  }
  return lines;
};

export const formatLine = (raw: string) => {
  try {
    const event = JSON.parse(raw) as AgentEvent;
    const time = event.timestamp ? event.timestamp.slice(11, 19) : new Date().toTimeString().slice(0, 8);
    return describeEvent(event).map((line) => `${time} ${line}`);
  } catch {
    return [];
  }
};

/** Where the claude CLI keeps session transcripts for runs started in this repo. */
export const sessionsDir = () => join(homedir(), '.claude', 'projects', REPO.replace(/[^A-Za-z0-9]/g, '-'));

/** The newest session transcript written since `since`, for an agent started before live logging existed. */
export const latestSession = async (since: number) => {
  const dir = sessionsDir();
  if (!existsSync(dir)) return null;
  const files = await Promise.all(
    (await readdir(dir)).filter((name) => name.endsWith('.jsonl')).map(async (name) => ({ path: join(dir, name), mtime: (await stat(join(dir, name))).mtimeMs })),
  );
  return files.filter((file) => file.mtime >= since).sort((a, b) => b.mtime - a.mtime)[0]?.path ?? null;
};

/** Prints a JSONL file as readable lines, then keeps following it until `done()` says stop. */
export const follow = async (file: string, print: (line: string) => void, done: () => boolean | Promise<boolean>) => {
  let offset = 0;
  let rest = '';
  for (;;) {
    const size = (await stat(file)).size;
    if (size > offset) {
      const handle = await open(file, 'r');
      const buffer = Buffer.alloc(size - offset);
      await handle.read(buffer, 0, buffer.length, offset);
      await handle.close();
      offset = size;
      const lines = (rest + buffer.toString('utf8')).split('\n');
      rest = lines.pop() ?? '';
      for (const line of lines) formatLine(line).forEach(print);
    }
    if (await done()) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
};
