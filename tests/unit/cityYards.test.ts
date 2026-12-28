import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { GLOW } from '@/world/city/format';
import { placesIn } from '@/world/city/places';
import { CHUNK, type Chunk } from '@/world/core/chunk';
import { fromMemorial } from '@/world/view/city/AirMist';
import { EACH } from '@/world/view/city/PropsNear';
import { yardsOf } from '@/world/view/city/PropsYards';

const DIR = 'public/assets/world/', { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> };
const read = (key: string): Chunk => readCity(new Uint8Array(gunzipSync(readFileSync(DIR + chunks[key]))).buffer, placesIn);
/** Which part of the ground within forty metres of a place, as far as it belongs to this piece, has light that can be seen: a tenth of what a street lamp gives. */
function lit(c: Chunk, glow: ArrayLike<number>, x: number, z: number): number {
  const n = GLOW * GLOW; let all = 0, some = 0;
  for (let k = 0; k < n; k++) if (Math.hypot(c.cx * CHUNK + (k % GLOW) * 2 - x, c.cz * CHUNK + Math.floor(k / GLOW) * 2 - z) < 40) { all++; if (Math.max(glow[k], glow[n + k], glow[2 * n + k]) > 40) some++; }
  return some / all;
}

describe('backyards', () => {
  it('get coloured light where there was none, as in the court of the Sony Center', () => {
    const c = read('-2_3'), was = c.city!.a.glow, { light } = yardsOf(c);
    expect(lit(c, was, -391, 1000)).toBe(0); expect(lit(c, light, -391, 1000)).toBeGreaterThan(0.3);
    expect(c.city!.a.glow, 'the piece itself stays as it was loaded').toBe(was);
  });
  it('get no lamp and no light near the memorial, and no lamp at the one for the Soviet soldiers', () => {
    let lamps = 0, lighter = 0, nearest = Infinity, soviet = Infinity;
    for (const key of Object.keys(chunks)) {
      const c = read(key), was = c.city!.a.glow, { glows, light } = yardsOf(c), n = GLOW * GLOW;
      for (let i = 0; i < glows.length; i += EACH) { lamps++; expect(glows.slice(i, i + EACH).every(Number.isFinite)).toBe(true); soviet = Math.min(soviet, Math.hypot(glows[i] + 472, glows[i + 2] - 255)); }
      for (let k = 0; k < 3 * n; k++) if (light[k] !== was[k]) { lighter++; nearest = Math.min(nearest, fromMemorial(c.cx * CHUNK + ((k % n) % GLOW) * 2, c.cz * CHUNK + Math.floor((k % n) / GLOW) * 2)); }
    }
    expect(lamps).toBeGreaterThan(500); expect(lighter).toBeGreaterThan(10000); expect(nearest).toBeGreaterThan(60); expect(soviet).toBeGreaterThan(70);
  });
});
