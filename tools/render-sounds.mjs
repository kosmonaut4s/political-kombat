/**
 * Renders all sounds of the game with its own synthesiser and packs them into MP3 files. The game used to do that on every device after every start,
 * which cost a phone more than three seconds of computing while the menu was moving. Needs ffmpeg with libmp3lame.
 *   npm run assets:sounds              all files but those with recordings in them ("real" in the table); tools/recordings/build.py makes those
 *   npm run assets:sounds -- interface voice_112
 * PW_CHANNEL=chrome takes the installed Chrome, PORT another port than any free one.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url)), out = `${root}public/assets/audio/`, table = `${root}src/game/audio/stock.json`, only = process.argv.slice(2);
/** Quality of the encoder, 0 best to 9. What hisses needs the highest tones, which it leaves out first; those files are tiny. What only rushes or hums in the city can do with less. */
const quality = (pack) => (/_(hatneo|hatlong|crashneo|riser|snaregate|clapneo|shutter|gavel|spark|tear|clock)$/.test(pack) ? 2 : /^(interface|fight|special)$/.test(pack) ? 5 : /^picks$|^sig_/.test(pack) ? 6 : /_(bassgrowl|padneon|choirmachine|subdeep|siren)$|^city_(?!wind|traffic|moto|taxi|beep|say|laugh|clock|station|tram|crackle|boom)/.test(pack) ? 8 : /^voice_/.test(pack) ? 8 : /^place_/.test(pack) ? 7 : 6);

mkdirSync(out, { recursive: true });
const server = await createServer({ root, logLevel: 'error', server: { port: Number(process.env.PORT ?? 0), hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { console.error('Seitenfehler:', e.message); process.exitCode = 1; });
  await page.goto(`http://localhost:${server.httpServer.address().port}/tools/sounds.html`);
  await page.waitForFunction(() => window.packs, null, { timeout: 60_000 });
  const packs = await page.evaluate(() => window.packs), stock = existsSync(table) ? JSON.parse(readFileSync(table, 'utf8')) : { recipes: '', packs: {} };
  let sum = 0;
  for (const pack of packs) {
    if (only.length ? !only.includes(pack) : stock.packs[pack]?.real) continue;
    const { pcm, ...rest } = await page.evaluate((p) => window.renderPack(p), pack), file = `${out}${pack}.mp3`;
    const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', rest.rate, '-ac', rest.channels, '-i', 'pipe:0', '-c:a', 'libmp3lame', '-q:a', quality(pack), '-compression_level', '0', '-map_metadata', '-1', '-id3v2_version', '0', '-fflags', '+bitexact', file], { input: Buffer.from(pcm, 'base64') });
    if (r.status) throw new Error(`${pack}: ${r.stderr}`);
    stock.packs[pack] = rest;
    const seconds = Buffer.byteLength(pcm, 'base64') / 4 / rest.channels / rest.rate, size = statSync(file).size; sum += size;
    console.log(`${pack}.mp3 ${Object.keys(rest.sounds).length} sounds, ${seconds.toFixed(1)} s, ${Math.round(size / 1024)} KB, ${Math.round((size * 8) / seconds / 1000)} kbit/s`);
  }
  // what no sound asks for any more goes
  for (const f of readdirSync(out)) if (!packs.includes(f.replace(/\.mp3$/, ''))) rmSync(`${out}${f}`);
  stock.packs = Object.fromEntries(packs.filter((p) => stock.packs[p]).map((p) => [p, stock.packs[p]]));
  // by this the test notices that a recipe has been changed and the files have not
  stock.recipes = createHash('sha256').update(['sfx', 'recipes/layers', 'recipes/interface', 'recipes/combat', 'recipes/effects', 'recipes/scene', 'recipes/signatures', 'instruments', 'ambience', 'city', 'speech', 'voice', 'synth', 'tracks', 'theory'].map((n) => readFileSync(`${root}src/game/audio/${n}.ts`, 'utf8')).join('\n')).digest('hex').slice(0, 16);
  writeFileSync(table, `{\n  "recipes": "${stock.recipes}",\n  "packs": {\n${Object.entries(stock.packs).map(([k, v]) => `    "${k}": ${JSON.stringify(v)}`).join(',\n')}\n  }\n}\n`);
  console.log(`${(sum / 1e6).toFixed(2)} MB`);
} finally { await browser.close(); await server.close(); }
