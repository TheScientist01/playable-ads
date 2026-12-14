import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

export type MediaType = 'image/png' | 'image/jpeg' | 'image/webp';
export type ImageInput = { path: string } | { data: Buffer; mediaType: MediaType };

export type CompleteRequest = {
  system?: string;
  prompt: string;
  images?: ImageInput[];
  maxTokens?: number;
};

export type Usage = { model: string; ms: number; costUsd?: number };
export type CompleteResult = { text: string; usage: Usage };

export type Model = {
  /** `backend:model`, as logged in manifests. */
  name: string;
  complete: (request: CompleteRequest) => Promise<CompleteResult>;
};

const MEDIA: Record<string, MediaType> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

export const loadImage = async (image: ImageInput): Promise<{ data: Buffer; mediaType: MediaType }> => {
  if ('data' in image) return image;
  const mediaType = MEDIA[extname(image.path).toLowerCase()];
  if (!mediaType) throw new Error(`Unsupported image type: ${image.path}`);
  return { data: await readFile(image.path), mediaType };
};

/** A model that appends every call's usage to `sink`, so stages can report time and cost. */
export const recording = (model: Model, sink: Usage[]): Model => ({
  name: model.name,
  complete: async (request) => {
    const result = await model.complete(request);
    sink.push(result.usage);
    return result;
  },
});

export const totalCost = (usage: Usage[]) => usage.reduce((sum, item) => sum + (item.costUsd ?? 0), 0);
