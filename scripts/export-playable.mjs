import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'vite';

import { withLoader } from '../runtime/page-loader.ts';

const slug = process.argv[2];
if (!slug || !/^[a-z0-9-]+$/.test(slug)) throw new Error('Expected a game slug.');
const input = `games/${slug}/main.ts`;

// A classic inline script works in an ad webview and directly from file://.
const bundle = await build({
  configFile: false,
  publicDir: false,
  build: {
    write: false,
    assetsInlineLimit: () => true,
    rollupOptions: {
      input,
      output: { format: 'iife', inlineDynamicImports: true },
    },
  },
});
const [entry, ...extras] = bundle.output;
if (entry.type !== 'chunk' || extras.length || entry.imports.length || entry.dynamicImports.length) {
  throw new Error('The playable must bundle into one script with no external imports.');
}
const template = withLoader(await readFile(`${slug}.html`, 'utf8'));
const tag = `<script type="module" src="/${input}"></script>`;
if (!template.includes(tag)) throw new Error(`Missing ${slug} entry script.`);
const code = entry.code.replace(/<\/script/gi, '<\\/script');
const html = template.replace(tag, () => `<script>${code}</script>`);
const destination = `dist/${slug}-playable.html`;
await mkdir('dist', { recursive: true });
await writeFile(destination, html);
console.log(`${destination}: ${Buffer.byteLength(html)} bytes`);
