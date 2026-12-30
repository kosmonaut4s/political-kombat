import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { SURF, unpack } from '@/world/city/format';
import { placesIn } from '@/world/city/places';
import type { Plan } from '@/world/city/source';
import { CHUNK, type Chunk, chunkOf } from '@/world/core/chunk';
import { CAR, crown, packPosts, postsOf, unpackPosts } from '@/world/view/city/CarsPosts';
import { avoid, KEEP, POST, type Roads, survey, toMemorial, type Track } from '@/world/view/city/CarsRoads';
import { PART, WHEELS } from '@/world/view/city/CarsShape';
import { KIND, MODELS, type Pose, Traffic } from '@/world/view/city/CarsTraffic';

const DIR = 'public/assets/world/', open = (file: string): ArrayBuffer => new Uint8Array(gunzipSync(readFileSync(DIR + file))).buffer;
const list = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string>; map: string };
const chunks = new Map<string, Chunk>(), posts: number[] = [], lights: number[] = [];
const FILE = 'public/assets/cars/posts.bin', saved = () => new Int16Array(new Uint8Array(readFileSync(FILE)).buffer);
let plan: Plan, roads: Roads, before: Float32Array[], lanes: Track[];

beforeAll(() => {
  const { info, arrays } = unpack(open(list.map)), look = survey(plan = { ...(info as Omit<Plan, 'a'>), a: arrays });
  let r = look.next(); while (!r.done) r = look.next();
  roads = r.value; before = roads.tracks.map((t) => t.p.slice()); lanes = roads.tracks.filter((t) => t.node < 0);
  for (const [key, file] of Object.entries(list.chunks)) { const c = readCity(open(file), placesIn), found = postsOf(c); chunks.set(key, c); posts.push(...found.posts); lights.push(...found.lights); }
  if (process.env.POSTS) writeFileSync(FILE, packPosts(posts, lights));
  avoid(roads, unpackPosts(saved()).posts);
}, 60_000);

/** Every point of some tracks. */
const points = (tracks: readonly Track[]) => tracks.flatMap((t) => Array.from({ length: t.p.length / 2 }, (_, i) => ({ t, i, x: t.p[i * 2], z: t.p[i * 2 + 1] })));
/** How far inside the road a place lies in the data of the ground: 128 is its border. */
const road = (x: number, z: number) => {
  const c = chunks.get(`${chunkOf(x)}_${chunkOf(z)}`); if (!c) return null;
  return c.city!.a.surf[Math.round((z - c.cz * CHUNK) * 2) * SURF + Math.round((x - c.cx * CHUNK) * 2)];
};

describe('the lanes of the cars', () => {
  it('lead through the whole city, over the surface of its roads', () => {
    expect(lanes.length).toBeGreaterThan(200); expect(lanes.reduce((a, t) => a + t.length, 0)).toBeGreaterThan(30_000); expect(roads.entries.length).toBeGreaterThan(20);
    const seen = points(lanes).flatMap(({ x, z }) => { const v = road(x, z); return v === null ? [] : [v]; });
    expect(seen.length).toBeGreaterThan(10_000); expect(seen.filter((v) => v >= 128).length / seen.length).toBeGreaterThan(0.95);
  });
  it('keep away from the memorial, from the Gate and from Pariser Platz', () => {
    const all = points(roads.tracks); expect(all.filter(({ x, z }) => toMemorial(x, z) < KEEP)).toHaveLength(0); expect(all.filter(({ x, z }) => x > -98 && x < 56 && z > 219 && z < 366)).toHaveLength(0);
  });
  it('are joined without gaps, and nobody gets stuck where one of them ends', () => {
    for (const t of roads.tracks) {
      for (const n of t.next) { const { p } = roads.tracks[n]; expect(Math.hypot(p[0] - t.p[t.p.length - 2], p[1] - t.p[t.p.length - 1])).toBeLessThan(0.6); }
      if (t.big && t.next.length) expect(t.next.some((n) => roads.tracks[n].big)).toBe(true);
      if (!t.next.length) expect(t.node).toBe(-1);
    }
  });
  it('go through a one-way street only the right way round', () => {
    let piece = 0, right = 0; const wrong: string[] = [], all = points(lanes);
    for (const [name, lines] of Object.entries(plan.streets)) for (const l of lines) {
      const rule = plan.rules[piece++], way = rule === 'R' ? 1 : -1; if ((rule !== 'R' && rule !== 'G') || name === 'Großer Stern') continue;
      for (let i = 2; i < l.length; i += 2) {
        const dx = l[i] - l[i - 2], dz = l[i + 1] - l[i - 1], long = Math.hypot(dx, dz); if (long < 30) continue; const mx = (l[i] + l[i - 2]) / 2, mz = (l[i + 1] + l[i - 1]) / 2;
        for (const { t, i: k, x, z } of all) if (Math.hypot(x - mx, z - mz) < 3 && k + 1 < t.p.length / 2) { const along = ((t.p[k * 2 + 2] - x) * dx + (t.p[k * 2 + 3] - z) * dz) * way / long / t.step; if (along > 0.8) right++; else if (along < -0.8) wrong.push(name); }
      }
    }
    expect(right).toBeGreaterThan(50); expect([...new Set(wrong)]).toEqual([]);
  });
  it('bend around trunks, lamps and traffic lights', () => {
    const hits = (tracks: readonly (ArrayLike<number>)[]) => {
      const grid = new Map<number, number[]>(), key = (x: number, z: number) => Math.floor(x / 8) * 1000 + Math.floor(z / 8); let n = 0;
      for (let o = 0; o < posts.length; o += POST) { const k = key(posts[o], posts[o + 1]), l = grid.get(k); if (l) l.push(o); else grid.set(k, [o]); }
      tracks.forEach((p, id) => { if (roads.tracks[id].shut) return; for (let i = 0; i < p.length; i += 2) for (let a = -8; a <= 8; a += 8) for (let b = -8; b <= 8; b += 8) for (const o of grid.get(key(p[i] + a, p[i + 1] + b)) ?? []) if (Math.hypot(posts[o] - p[i], posts[o + 1] - p[i + 1]) < CAR.half + 0.1) n++; });
      return n;
    };
    expect(hits(before)).toBeGreaterThan(10); expect(hits(roads.tracks.map((t) => t.p))).toBeLessThan(2); // of 47 000 one stands so that a car passes it by a hand's breadth
  });
  it('know what the pieces of the city say: after a change run this test once with POSTS=1', () => { expect(Buffer.compare(Buffer.from(saved().buffer), Buffer.from(packPosts(posts, lights).buffer))).toBe(0); });
  it('know how wide a crown is where a car passes', () => { expect(crown(12, 4, 0, 6, 8)).toBeCloseTo(4, 0); expect(crown(5, 2, 0, 9, 11)).toBe(0); });
});

describe('the traffic', () => {
  it('is the same for whoever comes later and catches up', () => {
    const run = (n: number) => { const t = new Traffic(roads, 900, 9); for (let i = 0; i < lights.length; i += 2) t.light(lights[i], lights[i + 1]); for (let i = 0; i < n; i++) t.step(1 / 20, i / 20); return t; }, a = run(6000), b = run(6000);
    expect(b.at).toEqual(a.at); expect(b.track).toEqual(a.track); expect(b.speed).toEqual(a.speed);
  });
  it('flows for minutes: nobody touches anybody, waits for ever or drives too fast, and buses only go where they fit', () => {
    const traffic = new Traffic(roads, 900), pose = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0, there: 0, brake: 0, turn: 0, steer: 0, spin: 0 }), at = Array.from({ length: 900 }, pose);
    for (let i = 0; i < lights.length; i += 2) traffic.light(lights[i], lights[i + 1]);
    let touched = 0, looked = 0, moved = 0;
    for (let s = 0; s < 240 * 30; s++) {
      traffic.step(1 / 30, s / 30); if (s % 60) continue;
      const near = new Map<number, number[]>();
      for (let c = 0; c < 900; c++) {
        if (traffic.track[c] < 0) continue;
        const p = at[c]; traffic.pose(c, () => 0, 2, p); looked++; moved += traffic.speed[c]; expect(traffic.speed[c]).toBeLessThan(17);
        // higher than anybody jumps, whatever it does up there
        expect(p.y).toBeGreaterThan(3.6); expect(p.y).toBeLessThan(4.6);
        if (traffic.kind[c] === KIND.bus) expect(roads.tracks[traffic.track[c]].big).toBe(true);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of near.get(Math.floor(p.x / 14 + a) * 1000 + Math.floor(p.z / 14 + b)) ?? []) {
          const q = at[o], l = MODELS[traffic.kind[c]].long / 2 - 1, m = MODELS[traffic.kind[o]].long / 2 - 1; let d = Infinity;
          for (let u = -1; u <= 1; u += 0.5) for (let v = -1; v <= 1; v += 0.5) d = Math.min(d, Math.hypot(p.x + Math.sin(p.yaw) * l * u - q.x - Math.sin(q.yaw) * m * v, p.z + Math.cos(p.yaw) * l * u - q.z - Math.cos(q.yaw) * m * v));
          if (d < 1.6) touched++;
        }
        const k = Math.floor(p.x / 14) * 1000 + Math.floor(p.z / 14), l = near.get(k); if (l) l.push(c); else near.set(k, [c]);
      }
    }
    expect(touched / looked).toBeLessThan(0.002); expect((moved / looked) * 3.6).toBeGreaterThan(17); expect(Math.max(...traffic.wait)).toBeLessThan(200);
  }, 60_000);
  it('does not get stuck for good, in a ring of cars or before a short lane', () => {
    const traffic = new Traffic(roads, 700, 3); for (let i = 0; i < lights.length; i += 2) traffic.light(lights[i], lights[i + 1]); let most = 0;
    for (let s = 0; s < 900 * 20; s++) { traffic.step(1 / 20, s / 20); if (s % 200 === 0) most = Math.max(most, ...traffic.wait); } expect(most).toBeLessThan(150);
  }, 60_000);
  it('brings its shade and its wheels along in the file of the models', () => {
    const b = readFileSync('public/assets/cars/cars.glb'), n = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + n)) as { nodes: { name: string; mesh: number }[]; meshes: { primitives: { attributes: Record<string, number> }[] }[]; accessors: { bufferView: number; count: number; byteOffset?: number }[]; bufferViews: { byteOffset?: number }[] };
    for (const [name, kind] of Object.entries(KIND)) {
      const node = j.nodes.find((o) => o.name === `${name}.near`)!, a = j.accessors[j.meshes[node.mesh].primitives[0].attributes._INFO], from = 28 + n + (j.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0); let sum = 0, skin = 0, wheels = 0;
      for (let i = 0; i < a.count; i++) { const o = from + i * 8; if (b.readUInt16LE(o) !== PART.skin) continue; const v = b.readUInt16LE(o + 2); skin++; sum += v % 256; if (v > 255) wheels++; }
      expect(sum / skin, name).toBeGreaterThan(120); expect(sum / skin, name).toBeLessThan(250); expect(wheels > 50, name).toBe(WHEELS[kind][2] > 0);
    }
  });
});
