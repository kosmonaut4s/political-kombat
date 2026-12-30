import { readdirSync, readFileSync } from 'node:fs';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { unpack, WIDE } from '@/world/city/format';
import { DOM, TOWERS } from '@/world/view/city/LandmarksFar';

it('the dome and the four towers of the cathedral stand on its roof, not beside it', () => {
  const at = [[0, 0], ...TOWERS].map(([x, z]) => [DOM[0] + x, DOM[1] + z]), found = at.map(() => false), dir = 'public/assets/world/';
  for (const f of readdirSync(dir).filter((f) => /^[56]_(-1|0)\./.test(f))) {
    const raw = readFileSync(dir + f), b = raw[0] === 0x1f ? gunzipSync(raw) : brotliDecompressSync(raw), { info, arrays: { pos, idx } } = unpack(new Uint8Array(b).buffer), { cx, cz } = info as { cx: number; cz: number };
    const x = (i: number) => pos[i * 3] / WIDE + (cx + 0.5) * 250, z = (i: number) => pos[i * 3 + 2] / WIDE + (cz + 0.5) * 250;
    for (let k = 0; k < idx.length; k += 3) {
      const c = [idx[k], idx[k + 1], idx[k + 2]]; if (c.some((i) => pos[i * 3 + 1] / WIDE < 40)) continue;
      at.forEach(([px, pz], n) => { const s = c.map((i, j) => { const o = c[(j + 1) % 3]; return (x(o) - x(i)) * (pz - z(i)) - (z(o) - z(i)) * (px - x(i)); }); if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) found[n] = true; });
    }
  }
  expect(found).toEqual([true, true, true, true, true]);
});
