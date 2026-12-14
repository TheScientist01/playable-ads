import { loadImage, type CompleteRequest, type Model } from './model.ts';

type Fetch = typeof fetch;

const post = async (fetcher: Fetch, url: string, headers: Record<string, string>, body: unknown) => {
  const response = await fetcher(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const text = await response.text();
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}: ${text.slice(0, 400)}`);
  return JSON.parse(text) as unknown;
};

const timed = async (name: string, call: () => Promise<string>) => {
  const started = Date.now();
  const text = await call();
  return { text, usage: { model: name, ms: Date.now() - started } };
};

export const anthropicApi = (model: string, key: string, fetcher: Fetch = fetch): Model => {
  const name = `anthropic:${model}`;
  return {
    name,
    complete: ({ system, prompt, images = [], maxTokens = 8000 }: CompleteRequest) =>
      timed(name, async () => {
        const blocks = await Promise.all(images.map(loadImage));
        const content = [
          ...blocks.map((image) => ({ type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data.toString('base64') } })),
          { type: 'text', text: prompt },
        ];
        const body = await post(
          fetcher,
          'https://api.anthropic.com/v1/messages',
          { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
          { model, max_tokens: maxTokens, ...(system ? { system } : {}), messages: [{ role: 'user', content }] },
        );
        const parts = (body as { content?: { type: string; text?: string }[] }).content ?? [];
        return parts.filter((part) => part.type === 'text').map((part) => part.text ?? '').join('');
      }),
  };
};

export const openaiApi = (model: string, key: string, fetcher: Fetch = fetch): Model => {
  const name = `openai:${model}`;
  return {
    name,
    complete: ({ system, prompt, images = [], maxTokens = 8000 }: CompleteRequest) =>
      timed(name, async () => {
        const blocks = await Promise.all(images.map(loadImage));
        const content = [
          { type: 'input_text', text: prompt },
          ...blocks.map((image) => ({ type: 'input_image', image_url: `data:${image.mediaType};base64,${image.data.toString('base64')}` })),
        ];
        const body = (await post(
          fetcher,
          'https://api.openai.com/v1/responses',
          { authorization: `Bearer ${key}` },
          { model, max_output_tokens: maxTokens, ...(system ? { instructions: system } : {}), input: [{ role: 'user', content }] },
        )) as { output_text?: string; output?: { content?: { type: string; text?: string }[] }[] };
        if (typeof body.output_text === 'string') return body.output_text;
        return (body.output ?? [])
          .flatMap((item) => item.content ?? [])
          .filter((part) => part.type === 'output_text')
          .map((part) => part.text ?? '')
          .join('');
      }),
  };
};

export const geminiApi = (model: string, key: string, fetcher: Fetch = fetch): Model => {
  const name = `gemini:${model}`;
  return {
    name,
    complete: ({ system, prompt, images = [], maxTokens = 8000 }: CompleteRequest) =>
      timed(name, async () => {
        const blocks = await Promise.all(images.map(loadImage));
        const parts = [
          ...blocks.map((image) => ({ inline_data: { mime_type: image.mediaType, data: image.data.toString('base64') } })),
          { text: prompt },
        ];
        const body = (await post(
          fetcher,
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          { 'x-goog-api-key': key },
          {
            ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
            contents: [{ role: 'user', parts }],
            generationConfig: { maxOutputTokens: maxTokens },
          },
        )) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        return (body.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? '').join('');
      }),
  };
};
