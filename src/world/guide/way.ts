/** Where somebody small on wheels can roll: null where they cannot, or what a metre costs there (1 on the pavement, more on the road). */
export type Roll = (x: number, z: number) => number | null;

/** Metres between two places that are looked at, how many of them at most, how much nearer to the end one stretch brings, and how near counts as there. */
const GRID = 1.5, MOST = 60_000, STRETCH = 110, THERE = 3;
/** The way is looked for a little greedily: up to so many times as long as the best one, and much sooner found. */
const EAGER = 1.25;
const STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]] as const;

/**
 * Looks for a way over what is loaded, a little at a time. Gives back the places on it as x, z, x, z, or null if there is none. A long way is found in
 * stretches: the first one ends as soon as it has come `STRETCH` metres nearer, because further away nothing is loaded yet.
 */
export function* findWay(roll: Roll, x: number, z: number, tx: number, tz: number): Generator<void, number[] | null> {
  const WIDE = 4096, HALF = WIDE / 2, key = (i: number, j: number) => (j + HALF) * WIDE + i + HALF, far = (i: number, j: number) => Math.hypot(x + i * GRID - tx, z + j * GRID - tz);
  const best = new Map<number, number>([[key(0, 0), 0]]), from = new Map<number, number>(), cost = new Map<number, number | null>(), done = new Set<number>();
  // a heap: the place that promises the shortest way is on top
  const heap: number[] = [], rank: number[] = [];
  const push = (k: number, r: number) => { let i = heap.length; heap.push(k); rank.push(r); while (i) { const p = (i - 1) >> 1; if (rank[p] <= r) break; heap[i] = heap[p]; rank[i] = rank[p]; i = p; } heap[i] = k; rank[i] = r; };
  const pop = () => {
    const top = heap[0], k = heap.pop()!, r = rank.pop()!, n = heap.length;
    if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && rank[c + 1] < rank[c]) c++; if (rank[c] >= r) break; heap[i] = heap[c]; rank[i] = rank[c]; i = c; } heap[i] = k; rank[i] = r; }
    return top;
  };
  const begin = far(0, 0);
  push(key(0, 0), 0);
  for (let n = 0; heap.length && n < MOST; n++) {
    if (n % 40 === 39) yield;
    const k = pop();
    if (done.has(k)) continue;
    done.add(k);
    const i = (k % WIDE) - HALF, j = Math.floor(k / WIDE) - HALF, d = far(i, j);
    if (d < THERE || begin - d > STRETCH) {
      const out: number[] = []; for (let at: number | undefined = k; at !== undefined; at = from.get(at)) out.unshift(x + ((at % WIDE) - HALF) * GRID, z + (Math.floor(at / WIDE) - HALF) * GRID);
      return out;
    }
    for (const [a, b] of STEPS) {
      const q = key(i + a, j + b);
      if (done.has(q)) continue;
      let c = cost.get(q); if (c === undefined) cost.set(q, c = roll(x + (i + a) * GRID, z + (j + b) * GRID));
      // never between two corners
      if (c === null || (a && b && (cost.get(key(i + a, j)) === null || cost.get(key(i, j + b)) === null))) continue;
      const g = best.get(k)! + c * GRID * Math.hypot(a, b);
      if (g < (best.get(q) ?? Infinity)) { best.set(q, g); from.set(q, k); push(q, g + far(i + a, j + b) * EAGER); }
    }
  }
  return null;
}
