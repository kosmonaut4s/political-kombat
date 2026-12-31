/**
 * The Brunnen der Völkerfreundschaft on Alexanderplatz as it stands there: 23 m across and 6.2 m high, a ring to sit on, a pool, and in it a raised basin with a band of enamel
 * in which seventeen columns with shells of copper climb in a spiral. All in metres around its middle; 0 is the ground there. tools/fountain/build.py reads this file.
 */
/** Height of the ground in its middle; the square slopes by half a metre from one side of it to the other, and the step comes out of that. */
export const FOUNTAIN_Y = 2.87;
/** Radii of the step, the ring (outside, inside) and the raised basin, and the heights of the step, the ring, the two floors, the rim of the basin and the water when it is full. */
export const BASIN = { step: 11.5, seat: 10.85, pool: 9.85, inner: 6.05, yStep: 0.17, ySeat: 0.64, yPool: 0.32, yInner: 1.3, yRim: 1.74, wPool: 0.5, wInner: 1.62 } as const;
/** The shells from the highest to the lowest: form, how far from the middle, in which direction (degrees, 0 is east and 90 south), height of the rim, size. */
export const SHELLS = [
  [0, 1.1, 150, 6.2, 1.04], [1, 1.25, 78, 5.84, 1.0], [3, 1.25, 6, 5.46, 0.86], [1, 1.25, -66, 5.12, 1.0], [2, 1.25, -138, 4.82, 0.9],
  [2, 3.65, 166, 4.56, 1.18], [3, 3.6, 136, 4.46, 1.16], [2, 3.65, 106, 4.34, 1.14], [3, 3.65, 76, 4.14, 1.14], [2, 3.7, 46, 3.86, 1.08], [3, 3.75, 16, 3.54, 1.06],
  [2, 3.85, -14, 3.24, 1.0], [3, 3.95, -44, 2.98, 0.98], [2, 4.05, -74, 2.76, 0.93], [1, 4.15, -104, 2.58, 0.92], [2, 4.25, -134, 2.42, 0.84], [1, 4.3, -163, 2.28, 0.8]
] as const;
/** Corners of the four forms seen from above, x away from the middle, and how far the edge behind each corner is bent outwards: a star, a cup with six corners, a leaf, a fan. */
export const FORMS = [
  [[1.34, 0, 0], [0.53, 0.39, 0], [0.41, 1.27, 0], [-0.2, 0.63, 0], [-1.08, 0.79, 0], [-0.66, 0, 0], [-1.08, -0.79, 0], [-0.2, -0.63, 0], [0.41, -1.27, 0], [0.53, -0.39, 0]],
  [[0.98, 0.36, 0], [0.24, 0.92, 0], [-0.7, 0.7, 0], [-0.98, -0.2, 0], [-0.3, -0.9, 0], [0.72, -0.74, 0]],
  [[1.42, 0, 0.13], [0.02, 1.08, 0.05], [-0.82, 0, 0.05], [0.02, -1.08, 0.13]],
  [[1.24, 0, 0.17], [-0.36, 1.16, 0.12], [-0.7, 0, 0.12], [-0.36, -1.16, 0.17]]
] as const;
/** How deep a shell is below its rim, and where the six flowers of copper with their spouts sit on the band (degrees). */
export const DEPTH = 0.5, FLOWERS = [96, 158, 217, 277, 336, 35] as const;

/** Rim of a shell in the plane of its own, corner by corner: `true` where it is a corner. */
export function rim(form: number, size: number, steps = 4): { x: number; z: number; corner: boolean }[] {
  const all = FORMS[form];
  return all.flatMap(([x, z, bend], i) => {
    const [u, v] = all[(i + 1) % all.length], dx = u - x, dz = v - z, l = Math.hypot(dx, dz), n = bend ? steps : 2;
    return Array.from({ length: n }, (_, k) => { const t = k / n, b = 4 * bend * t * (1 - t); return { x: (x + dx * t + (dz / l) * b) * size, z: (z + dz * t - (dx / l) * b) * size, corner: k === 0 }; });
  });
}

/** What somebody can stand on or run into, around the middle: corners, height of the underside and of the top. The shells are stairs for whoever can jump. */
export function blocks(): { corners: [number, number][]; base: number; top: number; thin?: boolean }[] {
  const B = BASIN, round = (r: number, n: number, x = 0, z = 0) => Array.from({ length: n }, (_, i): [number, number] => [x + r * Math.cos((i / n) * Math.PI * 2), z + r * Math.sin((i / n) * Math.PI * 2)]);
  // a ring is one outline that goes round outside, over to the inside and back round there
  const ring = (out: number, inn: number, n: number) => { const a = round(out, n), b = round(inn, n); return [...a, a[0], b[0], ...b.reverse()]; };
  return [
    { corners: round(B.step, 32), base: -2, top: B.yStep }, { corners: round(B.pool + 0.05, 32), base: -2, top: B.yPool }, { corners: ring(B.seat, B.pool, 32), base: -2, top: B.ySeat },
    { corners: round(B.inner - 0.2, 24), base: -2, top: B.yInner }, { corners: ring(B.inner + 0.05, B.inner - 0.24, 24), base: -2, top: B.yRim },
    // from the pool the wall is just too high for a jump: the copper flowers are the step
    ...FLOWERS.map((a) => { const t = (a * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t); return { corners: [[B.inner, -0.45], [B.inner + 0.4, -0.45], [B.inner + 0.4, 0.45], [B.inner, 0.45]].map(([u, v]): [number, number] => [u * c - v * s, u * s + v * c]), base: 0.6, top: 0.95 }; }),
    ...SHELLS.flatMap(([form, r, a, y, size]) => {
      const t = (a * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), x = r * c, z = r * s;
      return [{ corners: round(0.24, 8, x, z), base: 0, top: y - DEPTH * size, thin: true }, { corners: rim(form, size, 2).map((p): [number, number] => [x + p.x * c - p.z * s, z + p.x * s + p.z * c]), base: y - 0.3 * size, top: y }];
    }),
  ];
}
