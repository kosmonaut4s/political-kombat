/**
 * Films the situations in situations.json, always with the same inputs, as sheets of pictures. Two versions of the game filmed this way
 * can be laid side by side.
 *   npm run record -- out                            all situations into the folder `out`
 *   npm run record -- out --only block,fall          only these
 *   npm run record -- out --every 3 --cols 10        one picture in three steps of the simulation, ten in a row
 *   npm run record -- out --quality HIGH --arena presse --size 640x360
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const args = process.argv.slice(2), take = (name, other) => { const i = args.indexOf(`--${name}`); return i < 0 ? other : args.splice(i, 2)[1]; };
const only = take('only', '').split(',').filter(Boolean), every = +take('every', 5), cols = +take('cols', 8), [w, h] = take('size', '320x180').split('x').map(Number), quality = take('quality', 'MEDIUM'), arena = take('arena', 'kanzleramt');
const [out] = args, root = fileURLToPath(new URL('..', import.meta.url)), all = Object.entries(JSON.parse(readFileSync(join(root, 'tools/situations.json'), 'utf8'))).filter(([id]) => id !== '_' && (!only.length || only.includes(id)));
if (!out || !all.length) { console.error('npm run record -- <Ordner> [--only a,b] [--every 5] [--cols 8] [--size 320x180] [--quality MEDIUM] [--arena kanzleramt]'); process.exit(1); }
mkdirSync(out, { recursive: true });

const server = await createServer({ root, logLevel: 'error', server: { port: 0, hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on('pageerror', (e) => { console.error('Seitenfehler:', e.message); process.exitCode = 1; });
  await page.goto(`http://localhost:${server.httpServer.address().port}/tools/fight.html`);
  await page.waitForFunction(() => window.fightReady, null, { timeout: 60_000 });
  for (const [id, s] of all) {
    const r = await page.evaluate((o) => window.film(o), {
      arena, quality, w, h, cols, every, skip: 0, count: Math.ceil(s.n / every), ids: s.ids, control: ['human', 'human'], script: s.a, script2: s.b,
      setup: { phase: s.phase ?? 'fight', x: s.x, energy: 100, ...(s.hp ? { hp: s.hp } : {}) },
    });
    writeFileSync(join(out, `${id}.png`), Buffer.from(r.url.slice(r.url.indexOf(',') + 1), 'base64'));
    console.log(`${id}.png  ${s.says}: ${s.ids.join(' gegen ')}, ${Math.ceil(s.n / every)} Bilder`);
  }
} finally { await browser.close(); await server.close(); }
