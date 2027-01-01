import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { KIND, SURF, WIDE } from '@/world/city/format';
import { placesIn, REICHSTAG, WAR_MEMORIAL } from '@/world/city/places';
import { CELLS, CHUNK, type Chunk, inHole } from '@/world/core/chunk';
import { DOORS, holeOf } from '@/world/under/doors';
import { Ground } from '@/world/core/Ground';
import { createMover, move } from '@/world/core/mover';
import { FRONT, housesOf, LOOK, PART, toMemorial } from '@/world/view/city/BuildingsShape';

// WORLD=<folder> looks at other pieces, and LIST=1 tells the worst places: that is how a new build is compared with the one before
const DIR = `${process.env.WORLD ?? 'public/assets/world'}/`, SIDE = CHUNK / CELLS;
const chunks: Chunk[] = [], g = new Ground(), /** squares of the ground with water in them */ wet = new Set<string>();
beforeAll(() => {
  for (const file of Object.values((JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }).chunks)) { const c = readCity(new Uint8Array(gunzipSync(readFileSync(DIR + file))).buffer, placesIn); chunks.push(c); g.add(c); }
  for (const c of chunks) for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) if (surface(c, (c.cx * CELLS + i + 0.5) * SIDE, (c.cz * CELLS + j + 0.5) * SIDE)[2]) wet.add(`${c.cx * CELLS + i} ${c.cz * CELLS + j}`);
});

interface Worst { much: number; x: number; z: number }
const tell = (name: string, l: Worst[]) => { l.sort((a, b) => b.much - a.much); if (process.env.LIST) console.log(`${name}: ${l.length}\n${l.slice(0, 30).map(({ much, x, z }) => `${much.toFixed(2)} (${x.toFixed(0)}, ${z.toFixed(0)})`).join('  ')}`); return l; };
/** What the picture of the ground says about a place: inside of a road, of grass, of water. */
const surface = (c: Chunk, x: number, z: number) => { const k = Math.round((z - c.cz * CHUNK) * 2) * SURF + Math.round((x - c.cx * CHUNK) * 2), s = c.city!.a.surf; return [0, 1, 2].map((p) => s[p * SURF * SURF + k] > 128); };
/** The stairs down to the stations are meant to be steep, and so is their edge. */
const HOLES = DOORS.map(holeOf), stairs = (x: number, z: number) => HOLES.some((h) => [0, 0.1].some((d) => inHole(h, x + d, z) || inHole(h, x, z + d)));
const housed = (x: number, z: number) => { let inside = false; g.near(x, z, 0.01, (s, e) => { if (e.d < 0 && s.kind !== 1) inside = true; }); return inside; };
const bank = (x: number, z: number) => { const i = Math.floor(x / SIDE), j = Math.floor(z / SIDE); for (let b = -9; b <= 9; b++) for (let a = -9; a <= 9; a++) if (wet.has(`${i + a} ${j + b}`)) return true; return false; };
/** Things that are steep in reality: the way down into the tunnel, the drive of the Reichstag, the terrace and the field of the two memorials. */
const real = (x: number, z: number) => (x > -590 && x < -525 && z > 725 && z < 850) || Math.hypot(x - REICHSTAG.x + 55, z - REICHSTAG.z) < 65 || Math.hypot(x - WAR_MEMORIAL.x, z - WAR_MEMORIAL.z) < 80 || toMemorial(x, z) === 0;

describe('the ground of Berlin', () => {
  it('has no heaps and pits on its streets and beside them', () => {
    const roads: Worst[] = [], open: Worst[] = [];
    for (const c of chunks) for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) for (const t of [1 / 3, 2 / 3]) {
      const x = (c.cx * CELLS + i + t) * SIDE, z = (c.cz * CELLS + j + t) * SIDE, [road, green, water] = surface(c, x, z), h = g.height(x, z)!, much = Math.hypot(g.height(x + 0.1, z)! - h, g.height(x, z + 0.1)! - h) / 0.1;
      if (!water && !green && !real(x, z) && !housed(x, z) && !stairs(x, z)) (road ? roads : open).push({ much, x, z });
    }
    expect(roads.length).toBeGreaterThan(10000); expect(open.length).toBeGreaterThan(10000);
    expect(tell('steepest roads', roads).filter((w) => w.much > 0.3)).toEqual([]);
    // the banks of the river are low, and the ground falls down to them
    expect(tell('steepest pavements, squares and yards', open.filter((w) => !bank(w.x, w.z))).filter((w) => w.much > 0.65)).toEqual([]);
  });
  it('reaches up to the doors of the houses and does not bury them', () => {
    const l: Worst[] = []; let fronts = 0;
    for (const c of chunks) {
      const { position: p, normal: n, aWall: w, aHouse: h } = housesOf(c, false).geometry.attributes;
      for (let i = 0; i < p.count; i++) {
        const bits = w.getW(i), foot = h.getX(i) / 100, x = (c.cx + 0.5) * CHUNK + p.getX(i) + n.getX(i) * 0.8, z = (c.cz + 0.5) * CHUNK + p.getZ(i) + n.getZ(i) * 0.8, y = g.height(x, z);
        if (!(bits & FRONT) || bits & PART || h.getW(i) >= LOOK.plain || (bits >> 4) / 10 > 1.5 || w.getY(i) < 400 || p.getY(i) > foot + 1.5 || Math.abs(n.getY(i)) > 0.5 || y === null || housed(x, z) || bank(x, z)) continue;
        fronts++; l.push({ much: Math.abs(foot - y), x, z });
      }
    }
    expect(fronts).toBeGreaterThan(1000);
    // a few long houses stand on the streets that climb to a bridge, and there one end of them is higher than the other; one on the slope of Prenzlauer Berg even two metres, and a wing in the far south a little more
    expect(tell('foot of a front above or below the ground', l).filter((q) => q.much > 2.4)).toEqual([]);
    expect(l.filter((q) => q.much > 0.6).length / fronts).toBeLessThan(0.02);
  });
  it('lets somebody run through what was a building pit', () => {
    const m = createMover(186, g.height(186, 486)!, 486), a = (80 * Math.PI) / 180; let low = Infinity;
    for (let i = 0; i < 360; i++) { move(m, { x: Math.sin(a), z: Math.cos(a), run: true, jump: false }, g); low = Math.min(low, m.y); }
    expect(m.x).toBeGreaterThan(205); expect(low).toBeGreaterThan(-1.5);
  });
});

describe('the field of stelae', () => {
  it('begins low and swells to the middle, on ground that sinks', () => {
    const heights: { d: number; high: number; low: number }[] = [];
    for (const c of chunks) c.city!.a.kind.forEach((kind, i) => {
      const { base, top, b, pos } = c.city!.a; if (kind !== KIND.memorial) return;
      const v = b.indexOf(i) * 3, x = (c.cx + 0.5) * CHUNK + pos[v] / WIDE, z = (c.cz + 0.5) * CHUNK + pos[v + 2] / WIDE; if (x < -110) return;
      // metres to the edge of the field, whose corners these are
      const E = [[-85, 500], [34, 487], [65, 595], [-106, 645]], d = Math.min(...E.map(([ax, az], k) => { const [bx, bz] = E[(k + 1) % 4]; return ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / Math.hypot(bx - ax, bz - az); }));
      const y = g.height(x, z)!; heights.push({ d, high: top[i] / 100 - y, low: base[i] / 100 - y });
    });
    const most = (l: typeof heights) => Math.max(...l.map((s) => s.high)), mean = (l: typeof heights) => l.reduce((s, q) => s + q.high, 0) / l.length, edge = heights.filter((s) => s.d < 3), middle = heights.filter((s) => s.d > 40);
    if (process.env.LIST) console.log(`stelae ${heights.length}, edge ${edge.length}: ${mean(edge).toFixed(2)} up to ${most(edge).toFixed(2)}, middle ${middle.length}: ${mean(middle).toFixed(2)} up to ${most(middle).toFixed(2)}, feet above the ground ${heights.filter((s) => s.low > 0).length}`);
    expect(heights.length).toBeGreaterThan(2500); expect(most(edge)).toBeLessThan(1.3); expect(mean(middle)).toBeGreaterThan(2.5); expect(most(middle)).toBeLessThan(5); expect(heights.some((s) => s.low > 0)).toBe(false);
  });
});
