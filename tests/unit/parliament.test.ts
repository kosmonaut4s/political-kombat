import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { DOME } from '@/world/city/dome';
import { HOUSE, inside, LIFT, ROOF, roofBlocks } from '@/world/city/parliament';
import { placesIn, REICHSTAG } from '@/world/city/places';
import { TERRACE, terraceLift } from '@/world/city/terrace';
import { standing } from '@/world/core/fly';
import { chunkOf, keyOf } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { BODY, createMover, move, STEP_SECONDS } from '@/world/core/mover';
import { houseCrown, houseEast, houseFar, housePorch, houseSides, houseWest } from '@/world/view/city/LandmarksReichstagHouse';
import { roofDeck, roofGlass } from '@/world/view/city/LandmarksReichstagRoof';

const has = (ring: readonly (readonly [number, number])[], x: number, z: number) => ring.reduce((odd, [ax, az], i) => { const [bx, bz] = ring[(i + 1) % ring.length]; return az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !odd : odd; }, false);
const blocked = (x: number, z: number, y = ROOF.y) => roofBlocks().some((b) => b.top > y + 0.45 && b.base < y + 1.8 && has(b.ring, x, z));

it('the parliament is made of whole numbers, and not of too many corners', () => {
  const far = houseFar(); for (const fine of [true, false]) {
    let faces = 0;
    for (const [name, make] of Object.entries({ houseWest, houseEast, houseSides, houseCrown, housePorch, roofDeck, roofGlass })) {
      const g = make(fine), p = g.getAttribute('position').array, n = g.getAttribute('normal').array; expect([...p].every(Number.isFinite) && [...n].every(Number.isFinite), name).toBe(true); faces += g.index!.count / 3;
      g.computeBoundingBox(); const b = g.boundingBox!; expect(Math.max(-b.min.x, b.max.x), name).toBeLessThan(72); expect(b.max.y, name).toBeLessThanOrEqual(HOUSE.pole + 0.01);
    }
    expect(faces).toBeLessThan(fine ? 420_000 : 75_000);
  }
  expect(far.index!.count / 3).toBeLessThan(3000);
});
it('the way round further inside stays inside', () => { const all = inside(0); for (const [x, z] of inside(1)) expect(has(all, x, z)).toBe(true); });
it('one can walk from the lift to the doors of the dome, to the restaurant and to the rail, but not off the roof', () => {
  const { a, b } = LIFT.high; expect(blocked(a, b)).toBe(false);
  for (let t = 0; t <= 1; t += 0.02) { expect(blocked(a * (1 - t), b + (DOME.out + 1.5 - b) * t), `way to the door ${t}`).toBe(false); expect(blocked(-23.4, 23 - 50 * t), `way along the court ${t}`).toBe(false); }
  for (const [x, z] of inside(ROOF.inset)) if (Math.abs(x) > 20) expect(blocked(x, z)).toBe(true);
});

const DIR = 'public/assets/world/', { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }, ground = new Ground();
beforeAll(() => { for (const k of new Set([-90, -30, 30, 90].flatMap((a) => [-90, -30, 30, 90].map((b) => keyOf(chunkOf(REICHSTAG.x + a), chunkOf(REICHSTAG.z + b)))))) if (chunks[k]) ground.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + chunks[k]))).buffer, placesIn)); });
const at = (a: number, b: number) => { const s = Math.sin(REICHSTAG.turn), c = Math.cos(REICHSTAG.turn); return { x: REICHSTAG.x + c * a + s * b, z: REICHSTAG.z - s * a + c * b }; };
const walk = (from: { x: number; y: number; z: number }, to: { x: number; z: number }, seconds: number) => { const m = createMover(from.x, from.y, from.z); for (let i = 0; i < seconds / STEP_SECONDS; i++) { const dx = to.x - m.x, dz = to.z - m.z, d = Math.hypot(dx, dz) || 1; if (d < 0.15) break; move(m, { x: dx / d, z: dz / d, run: true, jump: false }, ground); } return m; };
it('the lift goes from the porch to the terrace and back, and both of its doors are free in the real city', () => {
  const { low, high } = TERRACE; for (const p of [low, high]) { let free = true; ground.near(p.x, p.z, BODY.radius + 0.1, (s) => { if (s.top > p.y + BODY.step && s.base < p.y + BODY.height) free = false; }); expect(free).toBe(true); }
  expect(terraceLift(low.x, low.y, low.z)).toEqual({ up: true, to: high }); expect(terraceLift(high.x, high.y, high.z)).toEqual({ up: false, to: low }); expect(terraceLift(low.x, high.y, low.z)).toBeNull();
  // up the great steps to it, and above through the west door into the dome
  const foot = at(LIFT.low.a, 78), up = walk({ ...foot, y: ground.height(foot.x, foot.z)! }, low, 15); expect(Math.hypot(up.x - low.x, up.z - low.z)).toBeLessThan(0.3); expect(up.y).toBeCloseTo(low.y, 1);
  const door = walk(high, at(0, 24), 6), inn = walk(door, at(0, 12), 6), end = at(0, 12); expect(Math.hypot(inn.x - end.x, inn.z - end.z)).toBeLessThan(0.3); expect(inn.y).toBeGreaterThan(DOME.y - 0.1);
});
it('nobody who jumps to the parliament lands inside its walls, or walks through the glass of the porch', () => {
  for (let a = -14; a <= 14; a += 2) { const { x, z } = at(a, 30), from = at(a, 46), m = walk({ ...from, y: 3.7 }, { x, z }, 6); expect(m.y, `porch ${a}`).toBeGreaterThan(3.5); }
  const ring = inside(2), s = Math.sin(REICHSTAG.turn), c = Math.cos(REICHSTAG.turn);
  for (let a = -66; a <= 66; a += 6) for (let b = -51; b <= 48; b += 6) { const { x, z } = at(a, b), p = standing(ground, x, z); if (p && p.y < 20) expect(has(ring, c * (p.x - REICHSTAG.x) - s * (p.z - REICHSTAG.z), s * (p.x - REICHSTAG.x) + c * (p.z - REICHSTAG.z)), `${a}, ${b}`).toBe(false); }
});
it('nobody falls off the terrace or into a court, whichever way they run', () => {
  for (let i = 0; i < 24; i++) { const w = (i / 24) * Math.PI * 2, m = walk(TERRACE.high, { x: TERRACE.high.x + Math.sin(w) * 150, z: TERRACE.high.z + Math.cos(w) * 150 }, 25); expect(m.y, `direction ${i}`).toBeGreaterThan(DOME.y - 0.4); }
});
