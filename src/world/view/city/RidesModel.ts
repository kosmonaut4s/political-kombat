import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { own, type Reach, reachOf, read } from './CarsModel';
import { CELL, LAMPS, PART, Shell } from './CarsShape';
import { RIDE } from './RidesPlan';

/** What a model does not have: signs, lamps and neon. */
function extras(kind: number, reach: Reach): BufferGeometry {
  const s = new Shell(), [fz, fy, fx, bz, by, bx] = LAMPS[kind], tram = kind < RIDE.taxi;
  const board = (cell: number, z: number, y: number, l: number, h: number) => { for (const x of [-1, 1]) s.box(PART.dark, [x * (Math.max(...[-0.4, 0, 0.4].map((u) => reach('side', z + u * l, y))) + 0.02), y, z], [0.03, h, l], { cell, side: true }); };
  /** a tube along the side, bent as the side is */
  const tube = (y: number, from: number, to: number, n: number) => { const l = (to - from) / n; for (const x of [-1, 1]) for (let i = 0; i < n; i++) { const z = from + (i + 0.5) * l, a = reach('side', z - l / 2, y), b = reach('side', z + l / 2, y); if (a && b) s.quad([[x * (a + 0.02), y, z - l / 2], [x * (b + 0.02), y, z + l / 2], [x * (b + 0.02), y + 0.035, z + l / 2], [x * (a + 0.02), y + 0.035, z - l / 2]], [0, y, z], () => [PART.tube, 0, 0, 0]); } };
  if (tram) {
    const front = kind === RIDE.front, d = front ? 1 : -1, way = front ? 'front' : 'back', [z, y, x] = front ? [fz, fy, fx] : [bz, by, bx], at = (u: number, v: number) => reach(way, u, v) || z;
    for (const u of [-1, 1]) s.box(front ? PART.lamp : PART.rear, [u * x, y, at(u * x, y)], [front ? 0.26 : 0.3, front ? 0.2 : 0.12, 0.08]);
    s.box(PART.dark, [0, 2.5, Math.max(...[-0.6, 0, 0.6].map((u) => at(u, 2.5) * d)) * d + d * 0.02], [1.5, 0.27, 0.05], { cell: CELL.tram });
    board(CELL.tram, d * 5.2, 2.56, 2.3, 0.24); tube(0.5, d > 0 ? 0.5 : -9.4, d > 0 ? 9.4 : -0.5, 9);
  } else {
    const police = kind === RIDE.police, bow = reach('front', 0, 1.35) || fz; s.box(PART.lamp, police ? [0, 1.62, bow - 0.25] : [0, 1.2, 3], [0.22, 0.12, 0.12]); const low = police ? /* below the deck, above it is the door */ 1.1 : 1.35; s.box(PART.rear, [0, low, (reach('back', 0, low) || -3.2) - 0.02], [0.3, 0.08, 0.05]);
    if (police) { board(CELL.duck, -0.95, 1.52, 1.5, 0.2); for (const x of [-1, 1]) s.box(PART.beacon, [x * 0.33, 2.9, 0], [0.42, 0.12, 0.26], { top: 0.9, long: 0.7 }); } else board(CELL.boat, -1.5, 1.02, 1.5, 0.36);
    tube(police ? 1.2 : 1.3, -2.9, 2.7, 12);
  }
  return s.done();
}

export async function rides(): Promise<{ kind: number; near: BufferGeometry; far: BufferGeometry }[]> {
  const all = await read('rides');
  return (Object.keys(RIDE) as (keyof typeof RIDE)[]).map((name) => {
    const near = own(all, `${name}.near`), far = own(all, `${name}.far`), more = extras(RIDE[name], reachOf(near)), n = more.attributes.position.count;
    more.setIndex(Array.from({ length: n }, (_, i) => i)); const both = [near, far].map((g) => { const whole = mergeGeometries([g, more]); g.dispose(); return whole; }); more.dispose();
    return { kind: RIDE[name], near: both[0], far: both[1] };
  });
}
