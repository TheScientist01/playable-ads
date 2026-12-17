import { defineConfig } from 'vite';

import { withLoader } from './runtime/page-loader';

export default defineConfig({
  appType: 'mpa',
  // Every game page gets its loading screen from its first paint (runtime/page-loader.ts).
  plugins: [{ name: 'page-loader', transformIndexHtml: (html) => withLoader(html) }],
  build: {
    rollupOptions: {
      input: [
        'index.html',
        'ludus.html',
        'cooking-diary.html',
        'toca-boca.html',
        'dominations.html',
        'dominations2.html',
        'dominations-auto.html',
        'dominations-village.html',
        'dominations-empire.html',
        'dominations-wall.html',
        'dominations-ages.html',
      ],
    },
  },
});
