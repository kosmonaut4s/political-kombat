// Photographs the whole city from far away, from above and a little from the south, for the loading screen: piece by piece, each STEP metres wide with BORDER around it, so that they fit together.
// node tools/luftbild/foto.mjs <empty folder>, then python tools/luftbild/bild.py <folder>. Needs a graphics chip and Chrome; takes about ten minutes. STEP and the rest are those of PHOTO in src/world/plan/Overflight.ts.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const STEP = 500, BORDER = 70, TILT = (52 * Math.PI) / 180, X0 = -2250, Z0 = -1250, NX = 10, NY = 6, PORT = 4397, [folder] = process.argv.slice(2);
if (!folder) { console.error('node tools/luftbild/foto.mjs <Ordner für die Fotos>'); process.exit(1); }
const out = resolve(folder); mkdirSync(out, { recursive: true });
const dev = await createServer({ server: { port: PORT, strictPort: true, host: '127.0.0.1', hmr: false }, logLevel: 'error' }); await dev.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] }), page = await browser.newPage({ viewport: { width: 1280, height: 1280 } });
try {
  await page.addInitScript(() => { const set = (k, v) => localStorage.setItem(`political-kombat/${k}/1`, JSON.stringify(v)); set('settings', { graphics: { quality: 'HIGH', reducedMotion: false }, audio: { master: 0 }, game: { encounters: false, online: false } }); set('story-avatar', { entered: true, chosen: true }); set('scenes', { arrived: true }); });
  await page.goto(`http://127.0.0.1:${PORT}/?debug#/berlin`); await page.waitForSelector('[data-testid=world][data-status=live]', { timeout: 170_000 });
  await page.evaluate((tilt) => {
    const s = window.__world, v = s.view, { gr } = v.shared, D = 2600, own = Object.getPrototypeOf(v).draw.bind(v), stream = s.chunks.update.bind(s.chunks);
    s.cheats = { fly: true, speed: 1, leap: false }; s.figure(false); gr.tick = () => {}; gr.scale = 1; Object.defineProperty(v.fog, 'density', { get: () => 1e-6, set() {} });
    s.chunks.update = (x, z, now) => { const c = window.__foto; return c ? stream(c.x, c.z, now, c.x, c.z) : stream(x, z, now); };
    v.draw = (lens, x, y, z, floor, time, dt, post) => {
      const c = window.__foto; if (!c) return own(lens, x, y, z, floor, time, dt, post);
      if (!lens.__far) { lens.__far = true; Object.defineProperty(lens, 'far', { get: () => 2 * D, set() {} }); }
      lens.position.set(c.x, D * Math.sin(tilt), c.z + D * Math.cos(tilt)); lens.up.set(0, 1, 0); lens.lookAt(c.x, 0, c.z); lens.fov = (2 * Math.atan(c.half / D) * 180) / Math.PI; lens.near = D * 0.6; lens.updateProjectionMatrix(); lens.updateMatrixWorld();
      return own(lens, c.x + c.off, 2, c.z + c.off * 0.8, 2, time, dt, (p) => ({ ...p, exposure: 1.5, vignette: 0, grain: 0, bloom: 0.7 }));
    };
    // what moves through the air in front of the houses is not in the picture
    window.__airy = () => v.layers.filter((l) => ['Show', 'Fireworks', 'Air'].includes(l.constructor.name)).flatMap((l) => Object.values(l)).filter((o) => o?.isObject3D && o !== v.shared.world && o.visible);
  }, TILT);
  for (let i = 0; i < NX * NY; i++) {
    const iy = Math.floor(i / NX), ix = iy % 2 ? NX - 1 - (i % NX) : i % NX, file = join(out, `${ix}_${iy}.png`); if (existsSync(file)) continue;
    await page.evaluate(([x, z, half]) => { const s = window.__world; Object.assign(s.mover, { x, z, y: 90, vx: 0, vy: 0, vz: 0 }); s.chunks.reach = 520; window.__foto = { x, z, half, off: 0 }; window.__since = null; }, [X0 + (ix + 0.5) * STEP, Z0 + ((iy + 0.5) * STEP) / Math.sin(TILT), STEP / 2 + BORDER]);
    // all of it is there, and has been for a while
    await page.waitForFunction(() => { const { chunks, view } = window.__world, f = window.__foto, { here, all } = chunks.near(f.x, f.z); if (here < all || !view.whole) { window.__since = null; return false; } window.__since ??= performance.now(); return performance.now() - window.__since > 1800; }, null, { timeout: 60_000, polling: 100 });
    // The lamps around the player glare from up here, so there is a second one with the player somewhere else: bild.py takes those places from it.
    for (const [off, name] of [[190, file.replace('.png', '_b.png')], [0, file]]) {
      const url = await page.evaluate((off) => { const s = window.__world, airy = window.__airy(); window.__foto.off = off; for (const o of airy) o.visible = false; s.view.shared.gr.scale = 1; for (let k = 0; k < 4; k++) s.advance(0.001); const u = [...document.querySelectorAll('canvas')].sort((a, b) => b.width - a.width)[0].toDataURL('image/png'); for (const o of airy) o.visible = true; return u; }, off);
      writeFileSync(name, Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log(`${i + 1}/${NX * NY}`, file);
  }
} finally { await browser.close(); await dev.close(); }
