/** A part of the picture, from 0 at its top left to 1. */
export interface Part { left: number; top: number; right: number; bottom: number }
const GAP = 0.008;
/** How far something has to move, in parts of the picture, until as little as can be of `over` lies on it and it is in the picture as a whole: the shortest way there is. `shape`: how wide the picture is for its height; `now`: how far it has moved already, so that it does not jump between two ways that are as long. */
export function clearOf(at: Part, over: readonly Part[], shape: number, now = { x: 0, y: 0 }): { x: number; y: number } {
  const inside = (from: number, to: number) => (to - from > 1 ? 0.5 - (from + to) / 2 : Math.max(-from, Math.min(0, 1 - to)));
  const ways = (from: number, to: number, ends: readonly (readonly [number, number])[]) => [0, ...ends.flatMap(([a, b]) => [b + GAP - from, a - GAP - to])].map((d) => d + inside(from + d, to + d));
  const xs = ways(at.left, at.right, over.map((o) => [o.left, o.right])), ys = ways(at.top, at.bottom, over.map((o) => [o.top, o.bottom])); let best = { x: xs[0], y: ys[0] }, least = Infinity;
  for (const x of xs) for (const y of ys) {
    const under = over.reduce((n, o) => n + Math.max(0, Math.min(at.right + x, o.right) - Math.max(at.left + x, o.left)) * Math.max(0, Math.min(at.bottom + y, o.bottom) - Math.max(at.top + y, o.top)), 0);
    const long = Math.hypot(x * shape, y) + 0.3 * Math.hypot((x - now.x) * shape, y - now.y) + 1e3 * under; if (long < least) { least = long; best = { x, y }; }
  }
  return best;
}
