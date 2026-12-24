import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    license: { fileName: 'licenses.md' },
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three/ }, { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|zustand|scheduler)[\\/]/ }] } },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      manifest: false,
      includeAssets: [],
      workbox: {
        // App shell is precached per build; large game assets are cached on first use.
        globPatterns: ['**/*.{js,css,html,webmanifest}', 'icons/*.png', 'assets/ui/*.webp'],
        maximumFileSizeToCacheInBytes: 4_000_000,
        cleanupOutdatedCaches: true,
        // the very first visit is controlled at once, so what is played then is also there offline
        clientsClaim: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\/assets\/(characters|textures)\//.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'pk-game-assets', expiration: { maxEntries: 120 }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  // some tests let the computer play whole tournaments, which takes a while on a busy machine
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 30_000 },
});
