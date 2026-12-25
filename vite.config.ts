import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, renameSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

const short = (data: string | Buffer) => createHash('sha1').update(data).digest('hex').slice(0, 8);

/**
 * Every file in public/assets carries a hash of its content in its name once the game is built (see `stamp`). A question mark with a version behind
 * it is not enough: GitHub's servers ignore it and hand out copies that are up to ten minutes old, and a service worker that believes in the address
 * would keep such a copy for good.
 */
const publicDir = fileURLToPath(new URL('./public', import.meta.url));
const revisions = Object.fromEntries(readdirSync(join(publicDir, 'assets'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name))
  .map((file) => [relative(publicDir, file).split(sep).join('/'), short(readFileSync(file))]));

let outDir = 'dist';
/** Gives the copied files their names. `assetUrl` knows them too. */
const stamp = (): Plugin => ({
  name: 'stamp-assets', apply: 'build',
  configResolved(c) { outDir = resolve(c.root, c.build.outDir); },
  writeBundle() { for (const [path, hash] of Object.entries(revisions)) renameSync(join(outDir, path), join(outDir, path.replace(/(\.\w+)$/, `.${hash}$1`))); },
});

/** The part of the service worker that Workbox does not generate. It is written by hand and lies beside it, with its hash in the name as well. */
const takeover = readFileSync(new URL('./src/worker/takeover.js', import.meta.url), 'utf8'), takeoverName = `takeover.${short(takeover)}.js`;
const worker = (): Plugin => ({ name: 'emit-takeover', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: takeoverName, source: takeover }); } });

export default defineConfig(({ command }) => ({
  base: './',
  // only a finished build has the hashes in its file names
  define: { __APP_VERSION__: JSON.stringify(version), __ASSET_REVISIONS__: JSON.stringify(command === 'build' ? revisions : {}) },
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
    stamp(),
    worker(),
    VitePWA({
      // the page registers the worker itself: src/app/pwa.ts
      injectRegister: false,
      manifest: false,
      includeAssets: [],
      workbox: {
        importScripts: [`./${takeoverName}`],
        // App shell, pictures and movements are kept as a whole per version; models, textures and sounds are kept once they have been used.
        globPatterns: ['**/*.{js,css,html,webmanifest,woff2}', 'icons/*.png', 'assets/ui/*.webp', 'assets/motion/*'],
        globIgnores: ['sw.js', 'workbox-*.js', takeoverName],
        // What has no hash in its name is compared by content. The plugin takes everything in assets/ for hashed, whatever it is called.
        dontCacheBustURLsMatching: /\.[0-9a-f]{8}\.\w+$|-[\w-]{8}\.(?:js|css|woff2)$/,
        // Right after an update the servers still hand out old copies here and there. With the checksum a mixture of two versions is refused and fetched again later.
        manifestTransforms: [(entries) => ({ warnings: [], manifest: entries.map((e) => ({ ...e, integrity: `sha256-${createHash('sha256').update(readFileSync(join(outDir, e.url))).digest('base64')}` })) })],
        maximumFileSizeToCacheInBytes: 4_000_000,
        cleanupOutdatedCaches: true,
        // the very first visit is controlled at once, so what is played then is also there offline
        clientsClaim: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\/assets\/(characters|textures|audio)\//.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'pk-files', expiration: { maxEntries: 220, purgeOnQuotaError: true }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  // some tests let the computer play whole tournaments, which takes a while on a busy machine
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 30_000 },
}));
