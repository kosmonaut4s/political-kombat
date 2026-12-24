import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/**
 * Content hashes of the models and textures. They become part of the address, so a copy kept on the device can never
 * meet a version of the game it does not belong to.
 */
const publicDir = fileURLToPath(new URL('./public', import.meta.url));
const revisions = Object.fromEntries(['characters', 'textures'].flatMap((dir) => readdirSync(join(publicDir, 'assets', dir), { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name))
  .map((file) => [relative(publicDir, file).split(sep).join('/'), createHash('sha1').update(readFileSync(file)).digest('hex').slice(0, 8)])));

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version), __ASSET_REVISIONS__: JSON.stringify(revisions) },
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
        // App shell and movements are precached per build; models and textures are cached on first use.
        globPatterns: ['**/*.{js,css,html,webmanifest}', 'icons/*.png', 'assets/ui/*.webp', 'assets/motion/*'],
        maximumFileSizeToCacheInBytes: 4_000_000,
        cleanupOutdatedCaches: true,
        // the very first visit is controlled at once, so what is played then is also there offline
        clientsClaim: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\/assets\/(characters|textures)\//.test(url.pathname),
            // the address contains the content hash, so a cached copy never goes stale
            handler: 'CacheFirst',
            options: { cacheName: 'pk-game-assets', expiration: { maxEntries: 160, purgeOnQuotaError: true }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  // some tests let the computer play whole tournaments, which takes a while on a busy machine
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 30_000 },
});
