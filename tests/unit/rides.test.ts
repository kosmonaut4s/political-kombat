import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { AREA, SURF, unpack } from '@/world/city/format';
import { placesIn } from '@/world/city/places';
import type { Plan } from '@/world/city/source';
import { CHUNK, type Chunk, chunkOf } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { createMover, move } from '@/world/core/mover';
import { avoid, survey } from '@/world/view/city/CarsRoads';
import { MODELS, type Pose, Traffic } from '@/world/view/city/CarsTraffic';
import { postsOf } from '@/world/view/city/CarsPosts';
import { BOAT, outline, ROUND, services, type Spot, SPOTS, spots, STOPS, TRAM } from '@/world/view/city/RidesPlan';
import { HOUR } from '@/world/WorldSession';

const DIR = 'public/assets/world/', open = (file: string): ArrayBuffer => new Uint8Array(gunzipSync(readFileSync(DIR + file))).buffer;
const list = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string>; map: string };
const chunks = new Map<string, Chunk>(), ground = new Ground(), /** x, z and how thick */ posts: [number, number, number][] = [];
beforeAll(() => { for (const [key, file] of Object.entries(list.chunks)) { const c = readCity(open(file), placesIn), p = postsOf(c).posts; chunks.set(key, c); ground.add(c); for (let i = 0; i < p.length; i += 6) posts.push([p[i], p[i + 1], p[i + 2]]); } }, 60_000);

const chunk = (x: number, z: number) => chunks.get(`${chunkOf(x)}_${chunkOf(z)}`);
/** Metres inside a layer of the ground, up to 16. */
const inside = (plane: number, x: number, z: number) => { const c = chunk(x, z); return c ? (c.city!.a.surf[(plane * SURF + Math.round((z - c.cz * CHUNK) * 2)) * SURF + Math.round((x - c.cx * CHUNK) * 2)] - 128) / 8 : -16; };
/** Every metre of a line, with everything that a boat or a tram there covers. */
const along = (line: ReturnType<typeof services>[number]['line']) => Array.from({ length: Math.floor(line.length) }, (_, s) => ({ s, x: line.x(s), z: line.z(s), yaw: Math.atan2(line.x(s + 2) - line.x(s - 2), line.z(s + 2) - line.z(s - 2)) }));
const [tram, ...boats] = services();
/** Walls along the water and sides of bridges: both ends and the height of the lower edge above the water. */
const sides = (which: (low: number, water: number) => boolean) => [...chunks.values()].flatMap((c) => { const { water, a: { skirts: k } } = c.city!, out: { a: [number, number]; b: [number, number]; low: number }[] = []; if (water !== null) for (let i = 0; i < k.length; i += 8) if (which(k[i + 6] / 100, water)) out.push({ a: [k[i] / 100 + c.cx * CHUNK, k[i + 1] / 100 + c.cz * CHUNK], b: [k[i + 2] / 100 + c.cx * CHUNK, k[i + 3] / 100 + c.cz * CHUNK], low: k[i + 6] / 100 - water }); return out; });
/** Those of them that may be within reach of a place. */
const beside = (all: ReturnType<typeof sides>) => { const cells = new Map<string, typeof all>(), key = (x: number, z: number) => `${Math.floor(x / 32)} ${Math.floor(z / 32)}`; for (const o of all) { const seen = new Set<string>(), n = Math.ceil(Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]) / 8) + 1; for (let i = 0; i <= n; i++) for (const u of [-28, 0, 28]) for (const v of [-28, 0, 28]) seen.add(key(o.a[0] + ((o.b[0] - o.a[0]) * i) / n + u, o.a[1] + ((o.b[1] - o.a[1]) * i) / n + v)); for (const k of seen) { const l = cells.get(k); if (l) l.push(o); else cells.set(k, [o]); } } return (x: number, z: number) => cells.get(key(x, z)) ?? []; };
const toLine = (x: number, z: number, [ax, az]: [number, number], [bx, bz]: [number, number]) => { const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * u, z - az - dz * u); };

describe('the boats', () => {
  it('have water below their whole width, or a bridge above them that is high enough', () => {
    const over = beside(sides((low, water) => low > water + 0.3)), dry: string[] = [], low: string[] = []; let below = 0;
    for (const { line } of boats) for (const { x, z, yaw } of along(line)) {
      for (const [a, b] of [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const u = (a * BOAT.wide) / 2, v = (b * BOAT.long) / 2, px = x + u * Math.cos(yaw) + v * Math.sin(yaw), pz = z - u * Math.sin(yaw) + v * Math.cos(yaw);
        expect(px > AREA.x0 && px < AREA.x1 && pz > AREA.z0 && pz < AREA.z1).toBe(true);
        if (inside(2, px, pz) > 0) continue;
        // no water in the picture of the ground: that must be a bridge, with water on the sheet below it
        below++; if (chunk(px, pz)!.city!.water === null || !over(px, pz).some((o) => toLine(px, pz, o.a, o.b) < 26)) dry.push(`${px.toFixed()} ${pz.toFixed()}`);
      }
      for (const o of over(x, z)) if (toLine(x, z, o.a, o.b) < BOAT.wide / 2 + 0.3 && o.low < BOAT.high - BOAT.draft + 0.15) low.push(`${x.toFixed()} ${z.toFixed()}: ${o.low.toFixed(2)}`);
    }
    expect(below).toBeGreaterThan(100); expect([...new Set(dry)]).toEqual([]); expect([...new Set(low)]).toEqual([]);
  });
  it('run into nothing that stands in the water', () => {
    const hits: string[] = [], walls = beside(sides((low, water) => low <= water + 0.3)); for (const { line } of boats) for (const { x, z } of along(line)) { const w = chunk(x, z)!.city!.water!; for (const o of walls(x, z)) if (toLine(x, z, o.a, o.b) < BOAT.wide / 2 + 0.2) hits.push(`Wand ${x.toFixed()} ${z.toFixed()}`); ground.near(x, z, BOAT.wide / 2 + 0.2, (s) => { if (s.kind !== 1 && s.base < w + BOAT.high - BOAT.draft && s.top > w) hits.push(`${x.toFixed()} ${z.toFixed()}`); }); }
    expect(hits).toEqual([]);
  });
});

describe('the tram', () => {
  it('has a street below it, and neither walls nor posts in its way', () => {
    const l = along(tram.line), hits: string[] = [], thick: string[] = [];
    // between two streets the picture of the ground has a seam, and a crossing an island
    expect(l.filter(({ x, z }) => inside(0, x, z) > 1.2).length / l.length).toBeGreaterThan(0.93);
    for (const { x, z } of l) { ground.near(x, z, TRAM.wide / 2 + 0.35, (s) => { if (s.top > ground.height(x, z)! + 0.3 && s.base < ground.height(x, z)! + TRAM.high) hits.push(`${x.toFixed()} ${z.toFixed()}`); }); for (const [px, pz] of posts) if (Math.hypot(px - x, pz - z) < TRAM.wide / 2 + 0.3) thick.push(`${px.toFixed()} ${pz.toFixed()}`); }
    expect([...new Set(hits)]).toEqual([]); expect([...new Set(thick)]).toEqual([]);
  });
  it('rests at its stops and drives on', () => {
    expect(tram.line.halts).toHaveLength(STOPS.length); let still = 0, fast = 0; for (let t = 0; t < tram.line.period; t += 0.5) { const { speed } = tram.line.at(t); if (!speed) still += 0.5; fast = Math.max(fast, speed); }
    expect(still / STOPS.length).toBeGreaterThan(12); expect(fast).toBeGreaterThan(6);
  });
  it('fits below every car that floats over it', () => {
    const { info, arrays } = unpack(open(list.map)), look = survey({ ...(info as Omit<Plan, 'a'>), a: arrays }); let r = look.next(); while (!r.done) r = look.next();
    avoid(r.value, []); const traffic = new Traffic(r.value, 900, 7), pose: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0, there: 0, brake: 0, turn: 0, steer: 0, spin: 0 }, line = along(tram.line).filter((_, i) => i % 4 === 0), at = (x: number, z: number) => ground.height(x, z) ?? 0; let met = 0, least = Infinity;
    for (let i = 0; i < 3000; i++) {
      traffic.step(1 / 20, i / 20); if (i % 5) continue;
      for (let c = 0; c < 900; c++) { const s: [number, number] = [0, 0]; if (!traffic.spot(c, s) || s[0] < 1600 || s[0] > 2150 || s[1] > -50) continue; const near = line.find((l) => Math.hypot(l.x - s[0], l.z - s[1]) < 4); if (!near) continue; traffic.pose(c, at, 0.25, pose); met++; const m = MODELS[traffic.kind[c]]; least = Math.min(least, pose.y - 0.1 - Math.abs(Math.sin(pose.pitch)) * m.long / 2 - Math.max(at(near.x, near.z), at(pose.x, pose.z))); }
    }
    expect(met).toBeGreaterThan(200); expect(least).toBeGreaterThan(TRAM.high);
  }, 60_000);
});

describe('all of them', () => {
  it('are at the same place for everybody, and again after an hour of the city', () => {
    expect(ROUND).toBe(HOUR); const a = spots(123.4, []), b = spots(123.4 + HOUR, []); expect(a).toHaveLength(SPOTS); a.forEach((s, i) => { expect(Math.hypot(s.x - b[i].x, s.z - b[i].z)).toBeLessThan(0.01); });
  });
  it('move without a jump and never meet', () => {
    const gap = (p: Spot, q: Spot) => { let d = Infinity; for (const a of outline(p)) for (const b of outline(q)) for (let i = 0; i < a.length; i += 2) for (let k = 0; k < b.length; k += 2) { const n = (k + 2) % b.length; d = Math.min(d, toLine(a[i], a[i + 1], [b[k], b[k + 1]], [b[n], b[n + 1]])); } return d; };
    let old = spots(0, []).map((s) => ({ ...s })), least = Infinity, jump = 0, wrong = 0;
    for (let t = 0.25; t < 1800; t += 0.25) {
      const now = spots(t, []); now.forEach((s, i) => { const d = Math.hypot(s.x - old[i].x, s.z - old[i].z); jump = Math.max(jump, d); wrong = Math.max(wrong, Math.abs(d / 0.25 - s.speed)); });
      for (let i = 0; i < now.length; i++) for (let k = 0; k < i; k++) if (Math.hypot(now[i].x - now[k].x, now[i].z - now[k].z) < 30) least = Math.min(least, gap(now[i], now[k]), gap(now[k], now[i]));
      old = now.map((s) => ({ ...s }));
    }
    expect(jump).toBeLessThan(2.4); expect(wrong).toBeLessThan(1.2); expect(least).toBeGreaterThan(1.5);
  }, 60_000);
  it('push somebody aside who stands in their way', () => {
    // on a street where the tram is driving
    const all: Spot[] = [], { line } = tram; let t = 0; while (line.at(t).speed < 6) t++; const s = line.at(t).s + 25, m = createMover(line.x(s), ground.height(line.x(s), line.z(s))!, line.z(s)); let least = Infinity, moved = 0;
    for (let i = 0; i < 60 * 12; i++) {
      const [spot] = spots(t + i / 60, all); ground.moving = outline(spot).map((ring) => ({ ring, base: m.y - 1, top: m.y + TRAM.high })); const x = m.x, z = m.z; move(m, { x: 0, z: 0, run: false, jump: false }, ground); moved = Math.max(moved, Math.hypot(m.x - x, m.z - z));
      ground.near(m.x, m.z, 0.3, (o, e) => { if (ground.moving.includes(o)) least = Math.min(least, e.d); });
    }
    ground.moving = []; const side = Math.min(...along(line).map((l) => Math.hypot(l.x - m.x, l.z - m.z)));
    expect(least).toBeGreaterThan(-0.05); expect(moved).toBeLessThan(0.6); expect(side).toBeGreaterThan(1.3); expect(side).toBeLessThan(4);
  });
});
