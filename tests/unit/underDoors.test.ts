import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Raycaster, Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { SURF, toStill } from '@/world/city/format';
import { placesIn } from '@/world/city/places';
import { CHUNK, type Chunk, chunkOf, inHole, keyOf } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { BODY, createMover, move, type Mover } from '@/world/core/mover';
import { FALL, RUN, STAIR, underChunk } from '@/world/under/area';
import { across, DOORS, holeOf, wayAt, WAYS, within } from '@/world/under/doors';
import { groundMesh } from '@/world/view/chunkMesh';

const DIR = 'public/assets/world/', { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> };
const pieces = new Map<string, Chunk>(), city = (x: number, z: number, g = new Ground()) => {
  for (let cx = chunkOf(x - 40); cx <= chunkOf(x + 40); cx++) for (let cz = chunkOf(z - 40); cz <= chunkOf(z + 40); cz++) { const k = keyOf(cx, cz); if (!pieces.has(k)) pieces.set(k, readCity(new Uint8Array(gunzipSync(readFileSync(DIR + chunks[k]))).buffer, placesIn)); g.add(pieces.get(k)!); }
  return g;
};
const below = async () => { const g = new Ground(); for (let cx = -5; cx < 12; cx++) for (let cz = -5; cz < 13; cz++) { const c = await underChunk(cx, cz); if (c) g.add(c); } return g; };
/** Runs straight ahead until `done` says so; false if that takes too long. */
const runs = (m: Mover, yaw: number, g: Ground, done: () => boolean) => { for (let i = 0; i < 900; i++) { if (done()) return true; move(m, { x: Math.sin(yaw), z: Math.cos(yaw), run: true, jump: false }, g); } return false; };

it('every entrance stands on level pavement, away from roads, water and the places of silence', () => {
  for (const { id, mouth: { x, y, z }, yaw } of DOORS) {
    const g = city(x, z), s = Math.sin(yaw), c = Math.cos(yaw); expect(toStill(x, z), id).toBeGreaterThan(20);
    for (const [l, a] of [[-1, 0], [-2, 2], [-2, -2], [3, 2.3], [3, -2.3], [12, 2.3], [12, -2.3], [14, 0]]) {
      const px = x + s * l + c * a, pz = z + c * l - s * a, h = g.top(px, pz)!; expect(Math.abs(h - y), `${id} ${l} ${a}: ${h}`).toBeLessThan(0.4);
      const { surf } = pieces.get(keyOf(chunkOf(px), chunkOf(pz)))!.city!.a, at = Math.round((pz - chunkOf(pz) * CHUNK) / 0.5) * SURF + Math.round((px - chunkOf(px) * CHUNK) / 0.5); if (surf.length >= 3 * SURF * SURF) for (const k of [1, 2]) expect(surf[k * SURF * SURF + at], `${id} ${l} ${a} ${k}`).toBeLessThan(128);
    }
  }
});
it('one runs down from every street to the platform and up again, and every passage leads there and back', async () => {
  const under = await below();
  for (const way of WAYS) {
    const name = `${way.from.id} ${way.from.line} ${way.to.line}`, back = WAYS.find((w) => w.from === way.to)!; expect(back, name).toBeTruthy();
    const { from } = way, up = !from.line, mouth = up ? city(from.x, from.z) : under, s = Math.sin(from.yaw), c = Math.cos(from.yaw), high = up ? from.y + FALL : from.y - FALL, m = createMover(from.x - s * (RUN + 1.5), high, from.z - c * (RUN + 1.5), from.yaw);
    expect(runs(m, from.yaw, mouth, () => !!wayAt(m.x, m.y, m.z)), `${name}: ${[m.x, m.y, m.z]}`).toBe(true); expect(m.y, name).toBeCloseTo(from.y, 1); expect(wayAt(m.x, m.y, m.z)).toBe(way);
    const { turn, ...at } = across(way, m.x, m.y, m.z); Object.assign(m, at); expect(within(way.to, m.x, m.y, m.z)?.[0], name).toBeLessThan(STAIR.pass); expect(wayAt(m.x, m.y, m.z), name).toBeNull();
    const yaw = from.yaw + turn, there = way.to.line ? under : city(way.to.x, way.to.z), end = way.to.line ? way.to.y - FALL : way.to.y + FALL, out = () => (m.x - way.to.x) * Math.sin(way.to.yaw) + (m.z - way.to.z) * Math.cos(way.to.yaw) < -RUN - 1;
    expect(Math.cos(yaw - way.to.yaw), name).toBeCloseTo(-1, 5); expect(runs(m, yaw, there, out), `${name}: ${[m.x, m.y, m.z]}`).toBe(true); expect(Math.abs(m.y - end), name).toBeLessThan(0.4);
    if (!way.to.line) expect(m.y).toBeCloseTo(there.top(m.x, m.z)!, 2);
  }
}, 60_000);
it('the picture of the ground has the same hole as the ground itself, and nothing else is missing', () => {
  for (const d of DOORS.slice(0, 6)) {
    const { x, y, z } = d.mouth, h = holeOf(d), c = (city(x, z), pieces.get(keyOf(chunkOf(x), chunkOf(z)))!), m = new Mesh(groundMesh(c)), ray = new Raycaster(); m.position.set(c.cx * CHUNK, 0, c.cz * CHUNK); m.updateMatrixWorld(); const g = new Ground(); g.add({ ...c, holes: [] });
    for (let i = 0; i < 400; i++) {
      const px = x + ((i * 37) % 100) / 3 - 16.6, pz = z + ((i * 61) % 97) / 3 - 16.1; if (chunkOf(px) !== c.cx || chunkOf(pz) !== c.cz) continue;
      ray.set(new Vector3(px, y + 50, pz), new Vector3(0, -1, 0)); const hit = ray.intersectObject(m)[0]; if (inHole(h, px, pz)) expect(hit, `${d.id} ${px} ${pz}`).toBeUndefined(); else expect(hit?.point.y, `${d.id} ${px} ${pz}`).toBeCloseTo(g.height(px, pz)!, 3);
    }
  }
});
it('there is room for a head everywhere on the stairs', async () => {
  const under = await below();
  for (const { from } of WAYS) { const g = from.line ? under : city(from.x, from.z), dir = from.line ? 1 : -1; for (let l = -RUN; l < 4.5; l += 0.3) for (const a of [-1.3, 0, 1.3]) { const x = from.x + Math.sin(from.yaw) * l + Math.cos(from.yaw) * a, z = from.z + Math.cos(from.yaw) * l - Math.sin(from.yaw) * a, y = from.y + dir * Math.min(0, l) * 0.6; let low = Infinity; g.near(x, z, 0.28, (s) => { if (s.base > y) low = Math.min(low, s.base); }); expect(low - y, `${from.id} ${from.line} ${l}`).toBeGreaterThan(BODY.height); } }
});
