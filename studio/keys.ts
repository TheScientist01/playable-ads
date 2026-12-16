/** The user's own model keys. They live in memory for one job and in the child process's environment, never on disk. */
export type Keys = { anthropic: string; openai?: string; gemini?: string };

type Fetch = typeof fetch;

const clean = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);

export const parseKeys = (value: unknown): Keys => {
  const body = (value ?? {}) as Record<string, unknown>;
  const keys = { anthropic: clean(body.anthropic), openai: clean(body.openai), gemini: clean(body.gemini) };
  if (!keys.anthropic) throw new Error('An Anthropic API key is required: Claude writes the game.');
  for (const [name, key] of Object.entries(keys)) {
    if (key && (key.length > 512 || /\s/.test(key))) throw new Error(`The ${name} key does not look like an API key.`);
  }
  return { anthropic: keys.anthropic, ...(keys.openai ? { openai: keys.openai } : {}), ...(keys.gemini ? { gemini: keys.gemini } : {}) };
};

/** The environment variables the factory reads its keys from. */
export const keyEnv = (keys: Keys): Record<string, string> => ({
  ANTHROPIC_API_KEY: keys.anthropic,
  ...(keys.openai ? { OPENAI_API_KEY: keys.openai } : {}),
  ...(keys.gemini ? { GEMINI_API_KEY: keys.gemini } : {}),
});

type Provider = { label: string; url: string; headers: (key: string) => Record<string, string> };

const PROVIDERS: Record<keyof Keys, Provider> = {
  anthropic: { label: 'Anthropic', url: 'https://api.anthropic.com/v1/models?limit=1', headers: (key) => ({ 'x-api-key': key, 'anthropic-version': '2023-06-01' }) },
  openai: { label: 'OpenAI', url: 'https://api.openai.com/v1/models', headers: (key) => ({ authorization: `Bearer ${key}` }) },
  gemini: { label: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', headers: (key) => ({ 'x-goog-api-key': key }) },
};

/** Asks each provider whether the key is good (listing models costs nothing). Returns what is wrong, if anything. */
export const checkKeys = async (keys: Keys, fetcher: Fetch = fetch): Promise<string[]> => {
  const problems = await Promise.all(
    (Object.keys(PROVIDERS) as (keyof Keys)[]).map(async (name) => {
      const key = keys[name];
      if (!key) return null;
      const { label, url, headers } = PROVIDERS[name];
      try {
        const response = await fetcher(url, { headers: headers(key), signal: AbortSignal.timeout(15_000) });
        if (response.ok) return null;
        return response.status === 401 || response.status === 403 ? `${label} rejected the key.` : `${label} answered ${response.status} when checking the key.`;
      } catch {
        return `Could not reach ${label} to check the key.`;
      }
    }),
  );
  return problems.filter((problem): problem is string => problem !== null);
};
