/** A part of the picture, from 0 at its top left to 1. */
export interface Part { left: number; top: number; right: number; bottom: number }
const GAP = 0.008;
/** How far something has to move, in parts of the picture, until nothing of `over` lies on it and it is in the picture as a whole: the shortest way there is. `shape`: how wide the picture is for its height. */
export function clearOf(at: Part, over: readonly Part[], shape: number): { x: number; y: number } {
  const inside = (from: number, to: number) => (to - from > 1 ? 0.5 - (from + to) / 2 : Math.max(-from, Math.min(0, 1 - to)));
  const ways = (from: number, to: number, ends: readonly (readonly [number, number])[]) => [0, ...ends.flatMap(([a, b]) => [b + GAP - from, a - GAP - to])].map((d) => d + inside(from + d, to + d));
  const xs = ways(at.left, at.right, over.map((o) => [o.left, o.right])), ys = ways(at.top, at.bottom, over.map((o) => [o.top, o.bottom])); let best = { x: xs[0], y: ys[0] }, least = Infinity;
  for (const x of xs) for (const y of ys) {
    const long = Math.hypot(x * shape, y); if (long < least && !over.some((o) => at.left + x < o.right && at.right + x > o.left && at.top + y < o.bottom && at.bottom + y > o.top)) { least = long; best = { x, y }; }
  }
  return best;
}
