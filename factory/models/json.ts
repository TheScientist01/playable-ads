import type { CompleteRequest, Model } from './model.ts';

const balanced = (text: string, start: number) => {
  const open = text[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (char === '\\') i++;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === open) depth++;
    else if (char === close && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
};

/** The JSON value in a model answer: a fenced block, the whole answer, or the first balanced object or array. */
export const extractJson = (text: string): unknown => {
  const fenced = /```(?:json)?\s*\n([\s\S]*?)```/.exec(text);
  const candidates = [fenced?.[1], text.trim()];
  const first = text.search(/[{[]/);
  if (first >= 0) candidates.push(balanced(text, first) ?? undefined);
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      return JSON.parse(candidate);
    } catch {
      // try the next candidate
    }
  }
  throw new Error(`No JSON in the answer: ${text.slice(0, 200)}`);
};

/** Asks for JSON, checks it, and asks once more with the problem spelled out if the first answer is unusable. */
export const completeJson = async <T>(model: Model, request: CompleteRequest, check: (value: unknown) => T): Promise<T> => {
  const attempt = async (prompt: string) => check(extractJson((await model.complete({ ...request, prompt })).text));
  try {
    return await attempt(request.prompt);
  } catch (error) {
    const problem = error instanceof Error ? error.message : String(error);
    return attempt(`${request.prompt}\n\nYour previous answer could not be used (${problem}). Answer again with the JSON only.`);
  }
};
