/**
 * Step 13b: writes down the hands as the game puts them on every figure, for sleeves.py: the ends of the sleeves are cut to fit them.
 *
 *   node tools/characters/sculpt/worn.mjs                all figures of the game
 *   node tools/characters/sculpt/worn.mjs merz trump
 *
 * Writes to SCULPT_WORK/worn: <id>.bin (points of both hands, 32 bit numbers), <id>.json (scale of the skeleton, joints at rest), faces.bin (triangles).
 * Only places relative to the wrist are used, so it does not matter whether the figures in public/ have their new sleeves already.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '../../..'), OUT = join(process.env.SCULPT_WORK ?? join(HERE, 'work'), 'worn');
const bytes = (list) => Buffer.from(list.buffer, list.byteOffset, list.byteLength);

const vite = await createServer({ root: ROOT, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
try {
  const [{ openFigure }, { CHARACTER_IDS, getCharacter }] = [await vite.ssrLoadModule('/tests/unit/figure.ts'), await vite.ssrLoadModule('/src/game/characters/roster.ts')];
  const ids = process.argv.length > 2 ? process.argv.slice(2) : CHARACTER_IDS; mkdirSync(OUT, { recursive: true });
  for (const id of ids) {
    const { rig, meshes } = openFigure(getCharacter(id)), { geometry } = meshes.find((m) => m.name === 'm_hands'), { position } = geometry.attributes, full = geometry.userData.detail?.[0] ?? { start: 0, count: geometry.index.count };
    writeFileSync(join(OUT, `${id}.bin`), bytes(Float32Array.from(position.array)));
    writeFileSync(join(OUT, `${id}.json`), JSON.stringify({ scale: rig.scale, rest: Object.fromEntries([...rig.joints.rest].map(([bone, at]) => [bone, at.toArray()])) }));
    writeFileSync(join(OUT, 'faces.bin'), bytes(Uint32Array.from(geometry.index.array.slice(full.start, full.start + full.count))));
    console.log(`${id}: ${position.count} points`);
  }
} finally { await vite.close(); }
