import { DOME } from './dome';

/**
 * The parliament around its dome in metres, in the coordinates of REICHSTAG in places.ts: +z is the west front with the porch, +x the south. The corners are those of the official
 * footprint, made even on both sides; the heights come from photographs. The model, what one bumps into and the lift to the roof all read this.
 */
type Row = readonly [number, number];
export const HOUSE = {
  /** one half of the way round, from the porch to the arches at the back; the other half is its mirror */
  half: [[19.55, 42.55], [19.55, 40.4], [47.95, 40.4], [47.95, 41.45], [50.75, 41.45], [50.75, 44.15], [63.15, 44.15], [63.15, 41.45], [65.95, 41.45], [65.95, 38.65], [68.65, 38.65], [68.65, 26.2], [65.95, 26.2], [65.95, 23.4], [64.9, 23.4], [64.9, 6.15], [66.1, 6.15], [66.1, -11.65], [64.9, -11.65], [64.9, -28.9], [65.95, -28.9], [65.95, -31.65], [68.65, -31.65], [68.65, -44.1], [65.95, -44.1], [65.95, -46.9], [63.2, -46.9], [63.2, -49.6], [50.75, -49.6], [50.75, -46.9], [47.95, -46.9], [47.95, -45.85], [19.55, -45.85], [19.55, -46.45], [14.55, -46.45], [14.55, -53.45], [13.75, -53.45], [13.75, -54.65]] as readonly Row[],
  /** below the ground, top of the base, underside of the beam, edge of the roof, tip of the flagpoles */
  foot: -1.6, base: 4.75, head: 22.3, top: 27.7, pole: 51,
  /** middles of the four towers; the search lights and the flags stand on them */
  towers: [[58.49, 33.67], [-57.37, 33.72], [-58.08, -39.69], [58.98, -39.78]] as readonly Row[],
  /** the two pillars behind the gable, to both sides and how far in front */
  turret: [15.4, 38.8] as Row,
} as const;

/** The roof: a deck of slabs around the dome, glass over the four courts, a restaurant behind, panels that make electricity, and a lift. Boxes: middle, half width, half depth. */
export const ROOF = {
  y: DOME.y,
  /** the terrace that visitors walk on: half its width, from the back to the front */
  terrace: [24.4, -45.4, 37.9] as const,
  /** the two great courts below glass roofs: from the middle outwards, from the back to the front, and height of eaves and ridge */
  court: { x: [25.6, 41.6], z: [-16.9, 11.45], eaves: 28.35, ridge: 29.95 } as const,
  /** machines for the air stand on the small ones */
  plant: [31, -31.2, 8.6, 3.15, 32.5] as const,
  /** bands of glass that give light to the rooms below, behind the west front */
  light: [33.5, 35.2, 12.6, 1.7, 29.1] as const,
  /** rows of solar panels: middle of the first, how many, how far apart, half as long, height of the lower and the upper edge */
  solar: { x: 46.4, n: 6, step: 2.75, z: -3, long: 19.5, wide: 1.66, y: [28.05, 28.5] } as const,
  /** the restaurant: middle, half width and depth, height of its roof, and how far that hangs over */
  cafe: [0, -35.6, 13, 4.6, 31.9, 1.5] as const,
  /** the block behind it over the back of the house */
  back: [0, -51, 13.2, 3.3, 31.2] as const,
  /** the cabins of the lifts, beside the way to the west door of the dome; the first one is for visitors */
  lifts: [[-14.5, 29.5], [14.5, 29.5]] as readonly Row[], cabin: [1.5, 1.35, 3.1] as const,
  /** the rail around everything, so far inside of the edge */
  rail: 1.1, inset: 1.1,
} as const;

/** The lift of the visitors: where one stands at its door below, in the porch, and above on the terrace, and where one looks when it opens. */
export const LIFT = { low: { a: -10.88, b: 44.6, y: 3.7, turn: 0 }, high: { a: ROOF.lifts[0][0], b: ROOF.lifts[0][1] - ROOF.cabin[1] - 0.9, y: ROOF.y + 0.05, turn: Math.PI } } as const;

const rect = (a: number, b: number, w: number, d: number): Row[] => [[a - w, b - d], [a + w, b - d], [a + w, b + d], [a - w, b + d]];
/** The way round at some distance inside of the edge; every corner is a right angle. */
export function inside(by: number): Row[] {
  const all: Row[] = [...HOUSE.half, ...[...HOUSE.half].reverse().map(([x, z]): Row => [-x, z])], n = all.length;
  return all.map(([x, z], i): Row => { const p = all[(i + n - 1) % n], q = all[(i + 1) % n], a = Math.sign(x - p[0]), b = Math.sign(z - p[1]), c = Math.sign(q[0] - x), d = Math.sign(q[1] - z); return [x + by * (b + d), z - by * (a + c)]; });
}

/** Everything on the roof that somebody can walk into or stand on, and the house below it as one block: the official parts leave it hollow, and whoever jumped there stood inside. */
export function roofBlocks(): { ring: Row[]; base: number; top: number; thin?: boolean }[] {
  const out: ReturnType<typeof roofBlocks> = [], { y } = ROOF, put = (ring: Row[], base: number, top: number, thin?: true) => out.push({ ring, base, top, ...(thin && { thin }) });
  put(inside(0), -2, y - 1.2);
  const { court: c, plant: p, light: l, solar: v, cafe: k, back: b, cabin: q } = ROOF;
  for (const e of [-1, 1]) {
    const mid = (c.x[0] + c.x[1]) / 2, half = (c.x[1] - c.x[0]) / 2, z = (c.z[0] + c.z[1]) / 2, d = (c.z[1] - c.z[0]) / 2;
    put(rect(e * mid, z, half, d), y - 1.2, c.eaves); for (let i = 1; i < 5; i++) put(rect(e * mid, z, half * (1 - i / 5), d), c.eaves - 0.2, c.eaves + ((c.ridge - c.eaves) * i) / 5); // one can walk over the glass: it rises in steps that a foot does not feel
    put(rect(e * p[0], p[1], p[2], p[3]), y - 1.2, p[4]); put(rect(e * l[0], l[1], l[2], l[3]), y - 0.5, l[4] - 0.35);
    for (let i = 0; i < v.n; i++) put(rect(e * (v.x + i * v.step), v.z, v.wide / 2, v.long), y - 0.3, v.y[1]);
    put(rect(e * HOUSE.turret[0], HOUSE.turret[1], 2.6, 2.6), y - 0.5, 38);
  }
  put(rect(k[0], k[1], k[2], k[3]), y - 0.5, k[4]); put(rect(k[0], k[1], k[2] + k[5], k[3] + k[5]), k[4] - 0.3, k[4] + 0.1); put(rect(b[0], b[1], b[2], b[3]), y - 0.5, b[4]);
  put(rect(0, HOUSE.turret[1], HOUSE.turret[0] - 2.6, 0.6), y - 0.5, 31.5);
  for (const [a, f] of ROOF.lifts) put(rect(a, f, q[0], q[1]), y - 0.5, y + q[2]);
  // each piece of the rail is a thin wall
  const way = inside(ROOF.inset), n = way.length; for (let i = 0; i < n; i++) {
    const [x0, z0] = way[i], [x1, z1] = way[(i + 1) % n]; if (Math.abs(z0) > 41 && z0 > 0 && Math.abs(x0) < 20 && Math.abs(x1) < 20) continue; // the gable is there
    put(rect((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) / 2 + 0.04, Math.abs(z1 - z0) / 2 + 0.04), y - 0.3, y + ROOF.rail, true);
  }
  return out;
}
