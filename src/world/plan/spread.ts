import type { Block } from './names';

/** Pixels from the middle of a face to its rim, from there to the name beside it, and half the height of that name. */
const FACE = 17, BESIDE = 5, HALF = 9;
export interface Person { x: number; z: number; /** pixels of the name */ wide: number }
/** Where a face goes: so many pixels beside the place where somebody really stands, and on which side of it there is room for the name. */
export interface Spot { dx: number; dy: number; side: 'right' | 'left' | null }

const around = (b: Block, zoom: number) => ({ x0: b.x * zoom - b.left, x1: b.x * zoom + b.right, y0: b.z * zoom - b.up, y1: b.z * zoom + b.down });

/** At this zoom no face lies on another one or on any of the blocks, and a name is only there where it covers nothing. Whoever comes first gets the best place. */
export function spread(people: readonly Person[], blocks: readonly Block[], zoom: number): Spot[] {
  const taken = blocks.map((b) => around(b, zoom)), at: { x: number; y: number }[] = [];
  const free = (x: number, y: number) => taken.every((b) => x <= b.x0 - FACE || x >= b.x1 + FACE || y <= b.y0 - FACE || y >= b.y1 + FACE) && at.every((a) => Math.hypot(a.x - x, a.y - y) >= 2 * FACE + 2);
  for (const p of people) {
    // the nearest free place, in rings around the right one
    let spot: { x: number; y: number } | null = null;
    for (let r = 0; !spot; r += 2) for (let i = 0, n = Math.max(1, r); !spot && i < n; i++) { const a = (i / n) * Math.PI * 2, x = p.x * zoom + Math.sin(a) * r, y = p.z * zoom - Math.cos(a) * r; if (free(x, y)) spot = { x, y }; }
    at.push(spot);
  }
  const full = [...taken, ...at.map((a) => ({ x0: a.x - FACE, x1: a.x + FACE, y0: a.y - FACE, y1: a.y + FACE }))];
  return at.map((a, i) => {
    const side = (['right', 'left'] as const).find((s) => {
      const from = FACE + BESIDE, x0 = s === 'right' ? a.x + from : a.x - from - people[i].wide, name = { x0, x1: x0 + people[i].wide, y0: a.y - HALF, y1: a.y + HALF };
      if (full.some((b) => name.x0 < b.x1 && name.x1 > b.x0 && name.y0 < b.y1 && name.y1 > b.y0)) return false;
      full.push(name); return true;
    }) ?? null;
    return { dx: a.x - people[i].x * zoom, dy: a.y - people[i].z * zoom, side };
  });
}

/** What the faces and their names take, for the names of the streets. */
export const blocksOf = (people: readonly Person[], spots: readonly Spot[], zoom: number): Block[] => spots.map(({ dx, dy, side }, i) => {
  const { x, z, wide } = people[i], long = FACE + BESIDE + wide;
  return { x: x + dx / zoom, z: z + dy / zoom, left: side === 'left' ? long : FACE, right: side === 'right' ? long : FACE, up: FACE, down: FACE };
});
