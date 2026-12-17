import { defineConfig } from 'vite';

export default defineConfig({
  appType: 'mpa',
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
      ],
    },
  },
});
