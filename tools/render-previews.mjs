/**
 * Renders the menu pictures (portraits, arena previews, key art and the figures in front of it) from the game's own models.
 *   npm run assets:previews            all pictures
 *   npm run assets:previews -- keyart arena_presse portrait_merz hero_elfe
 * With PREVIEW_URL=http://localhost:5173 it uses the dev server that is running already instead of starting one of its own, with PW_CHANNEL=chrome the installed Chrome.
 * The two templates of the story figure lie as text in brand/ like everything that belongs to it.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import shots from './previews.json' with { type: 'json' };

const root = fileURLToPath(new URL('..', import.meta.url)), out = `${process.env.PREVIEW_OUT ?? `${root}public/assets/ui`}/`;
const wanted = process.argv.slice(2), names = Object.keys(shots).filter((n) => !wanted.length || wanted.some((w) => n === w || (w.endsWith('*') && n.startsWith(w.slice(0, -1)))));
if (!names.length) { console.error('Unbekannt:', wanted.join(', ')); process.exit(1); }
mkdirSync(out, { recursive: true });

const server = process.env.PREVIEW_URL ? null : await createServer({ root, logLevel: 'error', server: { port: 0, hmr: false, watch: null } });
await server?.listen();
const base = process.env.PREVIEW_URL ?? `http://localhost:${server.httpServer.address().port}`;
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => { console.error('Seitenfehler:', e.message); process.exitCode = 1; });
  // whoever works on the game meanwhile must not reload the page
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/tools/previews.html`);
  await page.waitForFunction(() => window.previewsReady, null, { timeout: 60_000 });
  for (const n of names) {
    const s = shots[n], kind = /^(portrait|hero|template)_/.test(n) ? 'portrait' : n.startsWith('cast_') ? 'cast' : 'picture';
    const url = await page.evaluate(([k, x]) => window[k](x), [kind, s]);
    const data = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    if (!url.startsWith('data:image/webp') || data.length < 4000) throw new Error(`${n}: leeres Bild`);
    if (n.startsWith('template_') && !process.env.PREVIEW_OUT) writeFileSync(`${root}brand/assets/story/${n.replace('_', '-')}.webp.b64`, data.toString('base64')); else writeFileSync(`${out}${n}.webp`, data);
    console.log(`${n}.webp ${s.w}×${s.h} ${Math.round(data.length / 1024)} KB`);
  }
} finally { await browser.close(); await server?.close(); }
