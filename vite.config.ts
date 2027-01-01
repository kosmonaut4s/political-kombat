import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Connect, Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
// @ts-expect-error a tool without types
import { receive } from './tools/werkstatt.mjs';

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
  writeBundle() { for (const [path, hash] of Object.entries(revisions)) if (existsSync(join(outDir, path))) renameSync(join(outDir, path), join(outDir, path.replace(/(\.\w+)$/, `.${hash}$1`))); },
});


/**
 * Logo und App-Symbol liegen als Base64-Text in brand/, weil der GitHub-Connector keine Binärdateien pushen kann.
 * Der Build erzeugt daraus die echten PNGs; im Dev-Server beantwortet die Middleware dieselben Adressen.
 */
const brandFiles: Record<string, string | string[]> = {
  'assets/ui/logo.png': 'brand/logo.png.b64',
  'assets/ui/logo-wide.png': 'brand/logo-wide.png.b64',
  'icons/icon-192.png': 'brand/icon-192.png.b64',
  'icons/icon-512.png': 'brand/icon-512.png.b64',
  'icons/maskable-512.png': 'brand/maskable-512.png.b64',
  'icons/apple-touch-icon.png': 'brand/apple-touch-icon.png.b64',
  'icons/favicon-32.png': 'brand/favicon-32.png.b64',
  'assets/audio/fight-impact.wav': 'brand/fight-impact.wav.b64',
};
// Story-Editor-Assets (GLB/Texturen) liegen ebenfalls als Base64 unter brand/assets/** und werden wie public/assets gehasht ausgeliefert.
for (const e of readdirSync(fileURLToPath(new URL('./brand/assets', import.meta.url)), { recursive: true, withFileTypes: true })) {
  if (!e.isFile() || !/\.b64(\.\d{3})?$/.test(e.name)) continue;
  const rel = relative(fileURLToPath(new URL('./brand', import.meta.url)), join(e.parentPath, e.name)).split(sep).join('/');
  const key = rel.replace(/\.b64(\.\d{3})?$/, '');
  const prev = brandFiles[key];
  const all = [...(Array.isArray(prev) ? prev : prev ? [prev] : []), `brand/${rel}`].sort();
  brandFiles[key] = all.some((f) => f.endsWith('.b64')) ? all.find((f) => f.endsWith('.b64'))! : all;
}
const brandData = (path: string) => Buffer.from((Array.isArray(brandFiles[path]) ? brandFiles[path] as string[] : [brandFiles[path] as string]).map((f) => readFileSync(new URL(`./${f}`, import.meta.url), 'utf8')).join(''), 'base64');
for (const path of Object.keys(brandFiles)) if (path.startsWith('assets/')) revisions[path] = short(brandData(path));
const emitBrand = (): Plugin => ({
  name: 'emit-brand',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const path = (req.url ?? '').split('?')[0].replace(/^\//, '');
      if (!(path in brandFiles)) return next();
      res.setHeader('Content-Type', path.endsWith('.wav') ? 'audio/wav' : path.endsWith('.glb') ? 'model/gltf-binary' : path.endsWith('.webp') ? 'image/webp' : 'image/png');
      res.end(brandData(path));
    });
  },
  writeBundle() {
    for (const path of Object.keys(brandFiles)) {
      const target = path.startsWith('assets/') ? join(outDir, path.replace(/(\.\w+)$/, `.${revisions[path]}$1`)) : join(outDir, path);
      mkdirSync(join(target, '..'), { recursive: true });
      writeFileSync(target, brandData(path));
    }
  },
});

/** The part of the service worker that Workbox does not generate. It is written by hand and lies beside it, with its hash in the name as well. */
const takeover = readFileSync(new URL('./src/worker/takeover.js', import.meta.url), 'utf8'), takeoverName = `takeover.${short(takeover)}.js`;
const previewNoindex = (): Plugin => ({ name: 'preview-noindex', apply: 'build', transformIndexHtml: (html) => process.env.VITE_PREVIEW ? html.replace('</head>', '<meta name="robots" content="noindex,nofollow" /></head>') : html });
const worker = (): Plugin => ({ name: 'emit-takeover', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: takeoverName, source: takeover }); } });

/** The page "Baustelle" sends here what the player says about the work. Only the server for development has it. */
const site = (): Plugin => ({ name: 'site', apply: 'serve', configureServer(s) { s.middlewares.use('/werkstatt/antwort', (receive as (root: string) => Connect.NextHandleFunction)(s.config.root)); } });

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
  plugins: [previewNoindex(), 
    react(),
    tailwindcss(),
    stamp(),
    emitBrand(),
    site(),
    worker(),
    VitePWA({
      // the page registers the worker itself: src/app/pwa.ts
      injectRegister: false,
      manifest: false,
      includeAssets: [],
      workbox: {
        importScripts: [`./${takeoverName}`],
        // App shell, pictures and movements are kept as a whole per version; models, textures and sounds are kept once they have been used.
        globPatterns: ['**/*.{js,css,html,webmanifest,woff2}', 'icons/*.png', 'assets/ui/*.{webp,png}', 'assets/motion/*'],
        // the books and letters of further languages come only to those who choose one, and are kept from then on
        globIgnores: ['sw.js', 'workbox-*.js', takeoverName, 'assets/i18n.*.js', 'assets/*-{latin-ext,cyrillic}-*.woff2'],
        // What has no hash in its name is compared by content. The plugin takes everything in assets/ for hashed, whatever it is called.
        dontCacheBustURLsMatching: /\.[0-9a-f]{8}\.\w+$|-[\w-]{8}\.(?:js|css|woff2)$/,
        // Right after an update the servers still hand out old copies here and there. With the checksum a mixture of two versions is refused and fetched again later.
        manifestTransforms: [(entries) => ({ warnings: [], manifest: entries.map((e) => ({ ...e, integrity: `sha256-${createHash('sha256').update(readFileSync(join(outDir, e.url))).digest('base64')}` })) })],
        maximumFileSizeToCacheInBytes: 4_000_000,
        cleanupOutdatedCaches: true,
        // the very first visit is controlled at once, so what is played then is also there offline
        clientsClaim: true,
        // Should a preview ever lie beside the game under /preview/, it is a page of its own: without this line the game's worker would answer there with the game.
        navigateFallbackDenylist: [/\/preview\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\/assets\/((characters|story|textures|audio)\/|i18n\.|[^/]*-(latin-ext|cyrillic)-)/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'pk-files', expiration: { maxEntries: 220, purgeOnQuotaError: true }, cacheableResponse: { statuses: [200] } },
          },
          {
            // the pieces of the city have their hash in their names and would push everything else out of the cache above
            urlPattern: ({ url }) => /\/assets\/world\/.*\.bin$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'pk-world', expiration: { maxEntries: 160, purgeOnQuotaError: true }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  // some tests let the computer play whole tournaments or walk the whole city; a slow machine at GitHub takes three times as long as a fast one
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 90_000 },
}));
