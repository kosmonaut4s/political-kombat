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

/** Pixels from which on two signs lie beside each other: some of them stand on a side, others on a corner. And from the middle of a sign to its edge. */
const SIDES = 30, CORNERS = 41, SIGN = 15;
/** A sign on the map, the most important first. Its name is `w` by `h` pixels and stands below it, or above it. */
export interface Tag { x: number; z: number; w: number; h: number; up?: boolean; /** pixels beside the right place */ dx?: number; dy?: number }
/** What there is room for at this zoom: 0 not even the sign, 1 the sign without its name, 2 both. Nothing lies on the `blocks`. Works for the whole city, so that nothing comes and goes while somebody moves the map. */
export function room(tags: readonly Tag[], zoom: number, blocks: readonly Block[] = []): (0 | 1 | 2)[] {
  const at = tags.map((t) => ({ x: t.x * zoom + (t.dx ?? 0), y: t.z * zoom + (t.dy ?? 0) })), signs: number[] = [], fixed = blocks.map((b) => ({ i: -1, ...around(b, zoom) }));
  at.forEach((a, i) => { if (signs.every((k) => { const dx = Math.abs(at[k].x - a.x), dy = Math.abs(at[k].y - a.y); return Math.max(dx, dy) >= SIDES && dx + dy >= CORNERS; }) && fixed.every((b) => a.x <= b.x0 - SIGN || a.x >= b.x1 + SIGN || a.y <= b.y0 - SIGN || a.y >= b.y1 + SIGN)) signs.push(i); });
  const taken = [...fixed, ...signs.map((i) => ({ i, x0: at[i].x - SIGN, x1: at[i].x + SIGN, y0: at[i].y - SIGN, y1: at[i].y + SIGN }))], out: (0 | 1 | 2)[] = tags.map(() => 0);
  for (const i of signs) {
    const { w, h, up } = tags[i], { x, y } = at[i], n = { i, x0: x - w / 2, x1: x + w / 2, y0: up ? y - 22 - h : y + 22, y1: up ? y - 22 : y + 22 + h };
    out[i] = w && taken.every((b) => b.i === i || n.x0 >= b.x1 || n.x1 <= b.x0 || n.y0 >= b.y1 || n.y1 <= b.y0) ? 2 : 1; if (out[i] === 2) taken.push(n);
  }
  return out;
}
/** How far a district is stands above the heart of it, `h` pixels high, or below where one of the `blocks` or another district is there already. */
export function shares(hearts: readonly { x: number; z: number; h: number }[], blocks: readonly Block[], zoom: number): (Block & { below: boolean })[] {
  const out: (Block & { below: boolean })[] = [];
  for (const { x, z, h } of hearts) {
    const put = (below: boolean) => ({ x, z, left: 60, right: 60, up: below ? -26 : 104, down: below ? 26 + h : h - 104, below }), a = around(put(false), zoom);
    out.push(put([...blocks, ...out].some((b) => { const o = around(b, zoom); return a.x0 < o.x1 && a.x1 > o.x0 && a.y0 < o.y1 && a.y1 > o.y0; })));
  }
  return out;
}
/** What would lie on each other at this zoom, put together: the places of each heap in the list, the first is where it lies. */
export function heaps(at: readonly { x: number; z: number }[], zoom: number, near = 64): number[][] {
  const out: number[][] = [];
  at.forEach((p, i) => { const h = out.find(([k]) => Math.hypot(at[k].x - p.x, at[k].z - p.z) * zoom < near); if (h) h.push(i); else out.push([i]); });
  return out;
}
