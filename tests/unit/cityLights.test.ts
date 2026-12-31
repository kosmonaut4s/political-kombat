import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { unpack } from '@/world/city/format';
import type { CityData, Plan } from '@/world/city/source';
import { GAP, groundOf, lightsOf } from '@/world/view/city/CityLights';

const DIR = 'public/assets/world/', list = JSON.parse(readFileSync(DIR + 'manifest.json', 'utf8')) as { far: string; map: string };
const open = (file: string) => { const b = gunzipSync(readFileSync(DIR + file)); return unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };

describe('the lights of the city from above', () => {
  const far = open(list.far), map = open(list.map), ground = groundOf({ ...(far.info as { parts: Record<string, [number, number]> }), a: far.arrays } as Awaited<ReturnType<CityData['far']>>);
  const { lamps, from, to, slot } = lightsOf(map.info as Plan, ground);

  it('hang above every street, and there are not too many of them', () => {
    expect(lamps.length / 4).toBeGreaterThan(8000); expect(lamps.length / 4 + from.length / 3).toBeLessThan(40000);
    for (const all of [lamps, from, to, slot]) expect(all.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < lamps.length; i += 4) { expect(Math.abs(lamps[i + 1])).toBeLessThan(40); expect(lamps[i + 3]).toBeLessThan(5); }
  });
  it('let a car end where the next one in its row began', () => {
    let rows = 0; for (let i = 0; i + 1 < slot.length / 3; i++) {
      if (slot[i * 3 + 2] !== slot[i * 3 + 5] || slot[i * 3 + 3] !== slot[i * 3] + 1) continue;
      rows++; for (let c = 0; c < 3; c++) expect(from[i * 3 + 3 + c]).toBeCloseTo(to[i * 3 + c], 2);
      expect(Math.hypot(to[i * 3] - from[i * 3], to[i * 3 + 2] - from[i * 3 + 2])).toBeLessThan(GAP + 6);
    }
    expect(rows).toBeGreaterThan(3000);
  });
});
