import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { CHARACTER_IDS } from '@/game/characters/roster';
import { readCity } from '@/world/city/City';
import { PROP, SURF } from '@/world/city/format';
import { CITY_START, placesIn } from '@/world/city/places';
import { type Chunk, chunkOf, keyOf } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { type Rival, RIVALS, turnover } from '@/world/fight/rivalList';
import { nearMemorial } from '@/world/fight/spot';

const DIR = 'public/assets/world/', list = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> };
const g = new Ground(), chunks = new Map<string, Chunk>(), low: [x: number, z: number][] = [];
beforeAll(() => {
  for (const { x, z } of RIVALS) for (const a of [-20, 20]) for (const b of [-20, 20]) {
    const key = keyOf(chunkOf(x + a), chunkOf(z + b));
    if (chunks.has(key)) continue;
    const c = readCity(new Uint8Array(gunzipSync(readFileSync(DIR + list.chunks[key]))).buffer, placesIn), p = c.city!.a.props;
    chunks.set(key, c); g.add(c);
    // nobody runs into bollards and benches, but they would stand in the middle of a fight
    for (let i = 0; i < p.length; i += 5) if (p[i + 4] === PROP.bollard || p[i + 4] === PROP.bench) low.push([p[i] / 100 + c.cx * 250, p[i + 2] / 100 + c.cz * 250]);
  }
});
/** 128 and more: inside of a road (0) or of water (2). */
const surface = (layer: 0 | 2, x: number, z: number) => { const c = chunks.get(keyOf(chunkOf(x), chunkOf(z)))!; return c.city!.a.surf[layer * SURF * SURF + Math.round((z - c.cz * 250) * 2) * SURF + Math.round((x - c.cx * 250) * 2)]; };

/** Is there room for a fight, 12.8 m long in this direction and 3 m deep, and for a camera that looks at it from 8 m away? */
function room({ x, z }: Rival, yaw: number): boolean {
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (a: number, b: number) => [x + c * a + s * b, z - s * a + c * b] as const, from = g.height(...at(-6.4, 0))!, to = g.height(...at(6.4, 0))!;
  if (Math.abs(to - from) > 0.7) return false;
  for (let a = -6.4; a <= 6.41; a += 0.4) for (let b = -1.5; b <= 1.51; b += 0.5) {
    const p = at(a, b), h = g.height(...p)!;
    let free = Math.abs(h - from - ((to - from) * (a + 6.4)) / 12.8) < 0.12 && surface(0, ...p) < 128 && surface(2, ...p) < 128;
    g.near(...p, 0.3, (q) => { if (q.top > h + 0.1 && q.base < h + 2.4) free = false; });
    if (!free) return false;
  }
  if (low.some(([u, v]) => Math.abs((u - x) * c - (v - z) * s) < 6.6 && Math.abs((u - x) * s + (v - z) * c) < 1.7)) return false;
  return [-3, 0, 3].every((a) => { const [u, v] = at(a, 0); return g.sweep(u, g.height(u, v)! + 1.5, v, s, 0, c, 8, 0.3) >= 8; });
}

describe('the opponents in the city', () => {
  it('are all fighters, each once, with a line of their own', () => {
    expect(RIVALS.map((r) => r.id).sort()).toEqual([...CHARACTER_IDS].sort());
    expect(new Set(RIVALS.map((r) => r.why)).size).toBe(RIVALS.length);
    for (const r of RIVALS) { expect(r.skill, r.id).toBeGreaterThanOrEqual(0); expect(r.skill, r.id).toBeLessThanOrEqual(1); }
  });
  it('stand where there is room for a fight', () => {
    expect(RIVALS.filter((r) => !Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6).some((yaw) => room(r, yaw))).map((r) => r.id)).toEqual([]);
  });
  it('leave the memorial alone', () => { for (const r of RIVALS) expect(nearMemorial(r.x, r.z), r.id).toBe(false); });
  it('are met right at the start', () => {
    const far = (r: Rival) => Math.hypot(r.x - CITY_START.x, r.z - CITY_START.z), first = RIVALS[0], dx = first.x - CITY_START.x, dz = first.z - CITY_START.z, d = far(first), y = g.height(CITY_START.x, CITY_START.z)! + 1.5;
    expect(RIVALS.filter((r) => far(r) < 80).length).toBe(4);
    expect(d).toBeLessThan(20); expect((dx * Math.sin(CITY_START.heading) + dz * Math.cos(CITY_START.heading)) / d).toBeGreaterThan(0.85); expect(g.sweep(CITY_START.x, y, CITY_START.z, dx / d, 0, dz / d, d, 0.1)).toBeCloseTo(d);
    // an upright phone shows 15 degrees to each side of a camera 3.3 m behind the player, who hides what is right in front
    const s = Math.sin(CITY_START.heading), c = Math.cos(CITY_START.heading), side = Math.atan2(Math.abs(dx * c - dz * s), dx * s + dz * c + 3.3);
    expect(side).toBeGreaterThan(0.08); expect(side).toBeLessThan(0.21);
  });
});

describe('figures that come and go', () => {
  const who = (id: string, d: number, there = false) => ({ id, d, there });
  it('fetches whoever is nearest, up to as many as there may be', () => {
    expect(turnover([who('a', 50), who('b', 20), who('c', 70)], 3)).toEqual({ fetch: 'b' });
    expect(turnover([who('a', 61)], 3)).toEqual({});
    expect(turnover([who('a', 50), who('b', 45, true), who('c', 40, true)], 2)).toEqual({});
  });
  it('gives back who is far away, too many, or in the way of somebody much nearer', () => {
    expect(turnover([who('a', 79, true)], 3)).toEqual({}); expect(turnover([who('a', 81, true)], 3)).toEqual({ drop: 'a' });
    expect(turnover([who('a', 5, true), who('b', 9, true), who('c', 7, true)], 2)).toEqual({ drop: 'b' });
    expect(turnover([who('a', 50, true), who('b', 30, true), who('c', 20)], 2)).toEqual({ drop: 'a' });
  });
});
