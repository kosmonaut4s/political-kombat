import type { BufferGeometry } from 'three';
import { Rng } from '@/utils/random';
import { bays, face, frame, glass, hoop, lid, oculus, outline, pediment, type Post, sharp, sweep } from './LandmarksClassic';
import { Shape } from './LandmarksShape';

type Row = readonly [number, number];
/** The churches beside the two towers, in the metres of their tower: they stand at -x of it. Both are as calm as the towers. */
const arcOf = (x: number, z: number, r: number, from: number, to: number, n: number): Row[] => Array.from({ length: n + 1 }, (_, i) => { const w = from + ((to - from) * i) / n; return [x + Math.cos(w) * r, z + Math.sin(w) * r]; });

/** The French church: two half circles with straight walls between them, doors to the north and the south, and a steep roof of red tiles. */
export function frenchChurch(fine: boolean): BufferGeometry {
  const s = new Shape(), rng = new Rng(1705), arc = fine ? 8 : 4, n = fine ? 18 : 8, eaves = 14.7;
  const way = outline([...arcOf(-32.7, 9.8, 11.3, 0, Math.PI, n), ...arcOf(-32.7, -9.8, 11.3, Math.PI, Math.PI * 2, n)]);
  const wall = (w: readonly Post[], top = eaves) => {
    const k = top - eaves; s.as('stone', 0.4, 6, 1.7); sweep(s, w, sharp([[0.35, 0], [0.35, 1.5], [0.2, 1.75], [0.02, 1.75], [0, 12.6 + k], [0.14, 12.6 + k], [0.14, 13.1 + k]]));
    s.as('green', 9, 5, 1.5); sweep(s, w, sharp([[0.14, 13.1 + k], [0.32, 13.1 + k], [0.32, 13.4 + k]])); s.as('stone', 9, 5, 1.8); sweep(s, w, sharp([[0.32, 13.4 + k], [0.75, 13.55 + k], [0.75, 13.85 + k], [0.92, 14 + k], [0.92, 14.3 + k], [0.1, top]]));
  };
  wall(way);
  const bay = (dormer: boolean) => {
    s.as('lamp', 1, 1, 0.2 + 0.6 * rng.next()); glass(s, 1.1, 5.4, 11.2, 0.1, arc); s.as('lamp', 1, 1, 0.15 + 0.5 * rng.next()); glass(s, 0.75, 2.3, 3.9, 0.1);
    s.as('stone', 0.4, 7, 2.1); frame(s, 1.1, 5.4, 11.2, 0, 0.3, 0.24, arc); frame(s, 0.75, 2.3, 3.9, 0, 0.22, 0.2); s.box(-1.5, 4.95, 0, 1.5, 5.2, 0.4).box(-0.24, 11.1, 0, 0.24, 11.9, 0.42);
    if (!dormer) return;
    s.as('stone', 14, 5, 0.9).box(-0.75, 15.2, -2.2, 0.75, 17.3, -0.5); s.as('lamp', 1, 1, 0.3 * rng.next()); glass(s, 0.45, 15.7, 17, -0.47, arc); s.as('stone', 14, 5, 1); pediment(s, 0.85, 17.3, 17.85, -2.3, -0.5, 0.14, 0.12);
  };
  const pillar = () => { s.as('stone', 0.4, 7, 2).box(-0.38, 1.75, 0, 0.38, 12.6, 0.24).box(-0.46, 11.9, 0, 0.46, 12.6, 0.34); };
  // the tower side has the two wings that lead there, the ends have the doors
  bays(s, way, 3.95, (_, x, z) => { if (!(x > -22 && Math.abs(z) < 13) && Math.abs(z) < 20.4 && !(x < -43 && Math.abs(z) < 12)) bay(true); }, pillar);
  s.as('roof', 14, 6, 0.75); sweep(s, way, sharp([[0.3, eaves - 0.05], [-0.4, 16], [-2.5, 19.8], [-2.4, 19.95], [-6.2, 22.2]])); lid(s, way, -6.2, 22.2, -32.7, 0, 23.2);
  s.as('copper', 14, 6, 0.6); sweep(s, way, sharp([[-2.35, 19.7], [-2.2, 19.85], [-2.35, 20.1], [-2.6, 20.1]]));

  for (const e of [1, -1]) { // a door under a gable at each end
    const w = outline([[-37.9, e * 18], [-37.9, e * 21.2], [-27.5, e * 21.2], [-27.5, e * 18]]); wall(w); const from = s.count;
    s.as('stone', 13, 7, 1.4); pediment(s, 5.6, eaves, 17.6, 1.6, 3.3, 0.5, 0.35); s.as('copper', 14, 6, 0.4).gable(5.9, eaves, 17.8, -3, 3.2);
    s.as('lamp', 1, 1, 0.8); glass(s, 1.35, 1.6, 6.6, 3.25, arc); s.as('lamp', 1, 1, 0.7); glass(s, 1.2, 8.2, 11.8, 3.25, arc); for (const x of [-3.7, 3.7]) { const k = s.count; s.as('lamp', 1, 1, 0.4); glass(s, 0.7, 5.6, 9.6, 0.05, arc); s.as('stone', 0.4, 7, 2.2); frame(s, 0.7, 5.6, 9.6, 0, 0.24, 0.22, arc); face(s, k, 0, 3.2, x); }
    s.as('stone', 0.4, 7, 2.6); frame(s, 1.35, 1.6, 6.6, 3.2, 0.4, 0.3, arc); frame(s, 1.2, 8.2, 11.8, 3.2, 0.3, 0.24, arc); s.box(-2.3, 7.2, 3.2, 2.3, 7.5, 3.9); for (const x of [-2.2, 2.2, -5, 5]) s.box(x - 0.36, 1.75, 3.2, x + 0.36, 12.6, 3.46);
    for (let k = 0; k < 4; k++) s.box(-2.6 - k * 0.3, 0, 3.2, 2.6 + k * 0.3, 1.6 - k * 0.32, 4 + k * 0.32);
    face(s, from, e > 0 ? 0 : Math.PI, 18, -32.7);
  }
  { // the straight front to the west, and the low wings to the tower
    const w = outline([[-43, 12.6], [-46.5, 12.6], [-46.5, 7.6], [-47.2, 7.6], [-47.2, -7.6], [-46.5, -7.6], [-46.5, -12.6], [-43, -12.6]]); wall(w); s.as('copper', 14, 6, 0.4); lid(s, w, 0, eaves, -45, 0, 15.6);
    bays(s, w, 4.2, (_, x) => { if (x < -46) bay(false); }, pillar);
    for (const e of [1, -1]) { const l = outline([[-22, e * 6.7], [-22, e * 12.6], [-12.1, e * 12.6], [-12.1, e * 6.7]]); wall(l, 12.2); s.as('copper', 14, 6, 0.4); lid(s, l, 0, 12.2, -17, e * 9.6, 13.2); bays(s, l, 4.4, () => { s.as('lamp', 1, 1, 0.45); glass(s, 0.95, 3.6, 8.8, 0.05, arc); s.as('stone', 0.4, 7, 2.1); frame(s, 0.95, 3.6, 8.8, 0, 0.28, 0.22, arc); }, () => {}); }
  }
  return s.done();
}

/** The German church: five sides with a round choir behind three of them, and above them a round storey below a flat dome of copper. */
export function germanChurch(fine: boolean): BufferGeometry {
  const s = new Shape(), rng = new Rng(1708), arc = fine ? 8 : 4, mid: Row = [-24.6, 0], eaves = 18.4;
  const way = outline([[-13.1, 13.7], [-19, 13.3], [-25, 17.9], [-33.7, 15.7], [-35.3, 8.9], [-42, 4.4], [-42, -4.5], [-35.4, -8.7], [-33.9, -15.7], [-25.7, -18.6], [-20, -14], [-13.1, -13.7]]);
  s.as('stone', 0.4, 7, 1.7); sweep(s, way, sharp([[0.4, 0], [0.4, 1.5], [0.22, 1.8], [0.02, 1.8], [0.02, 7.2], [0.2, 7.2], [0.2, 7.6], [0, 7.7], [0, 15.8], [0.16, 15.8], [0.16, 16.5]]));
  s.as('green', 12, 5, 1.6); sweep(s, way, sharp([[0.16, 16.5], [0.38, 16.5], [0.38, 16.85]])); s.as('stone', 12, 5, 1.9); sweep(s, way, sharp([[0.38, 16.85], [0.9, 17], [0.9, 17.35], [1.05, 17.5], [1.05, 17.8], [0.2, 18], [0.2, eaves]]));
  bays(s, way, 3.6, () => {
    s.as('lamp', 1, 1, 0.2 + 0.5 * rng.next()); glass(s, 0.75, 3, 5.8, 0.06); s.as('lamp', 1, 1, 0.25 + 0.6 * rng.next()); glass(s, 1, 8.8, 14.6, 0.06, arc);
    s.as('stone', 0.4, 9, 2.1); frame(s, 0.75, 3, 5.8, 0, 0.24, 0.2); frame(s, 1, 8.8, 14.6, 0, 0.3, 0.24, arc); s.box(-1.1, 6.2, 0, 1.1, 6.45, 0.4).box(-1.35, 8.4, 0, 1.35, 8.65, 0.4).box(-0.22, 14.5, 0, 0.22, 15.3, 0.4);
  }, () => { s.as('stone', 0.4, 9, 2).box(-0.4, 7.7, 0, 0.4, 15.8, 0.24).box(-0.48, 15, 0, 0.48, 15.8, 0.34).box(-0.46, 1.8, 0, 0.46, 7.2, 0.2); });
  // a balustrade with somebody at every corner, and the roof behind it
  s.as('stone', 18, 3, 1.6); sweep(s, way, sharp([[0.15, eaves], [0.15, 19.4], [0.22, 19.4], [0.22, 19.6], [-0.2, 19.6], [-0.2, eaves]])); s.as('copper', 17, 5, 0.45); lid(s, way, -0.1, eaves, mid[0], mid[1], 20.4);
  if (fine) for (let i = 0; i < way.length; i++) if (i && Math.hypot(way[i].x - way[i - 1].x, way[i].z - way[i - 1].z) < 1e-6 && way[i].x < -20.5) { const p = way[i], k = s.count; s.as('stone', 18, 3, 1.2).slab(0.45, 0.45, 19.3, 20); const b = s.count; s.as('relief', 18, 5, 0.6); s.somebody(rng.chance(0.4) ? 'faith' : 'muse', 2.7); face(s, b, 0, 0, 0, 0, 20); face(s, k, Math.atan2(p.nx, p.nz), 0, p.x, p.z); }
  // the round storey and its dome
  const seg = fine ? 56 : 24, from = s.count, ring = (rows: readonly Row[]) => s.lathe(sharp(rows), seg);
  s.as('stone', 19, 4, 1.7); ring([[12.5, 18.5], [12.5, 20], [12.2, 20.2], [12.2, 23.6], [12.35, 23.7]]); s.as('green', 19, 5, 1.8); ring([[12.35, 23.7], [12.55, 23.7], [12.55, 24]]); s.as('stone', 19, 5, 1.8); ring([[12.55, 24], [13, 24.15], [13, 24.55], [12.3, 24.75]]);
  const many = 20; for (let i = 0; i < many; i++) { const w = ((i + 0.5) / many) * Math.PI * 2; let k = s.count; s.as('lamp', 1, 1, 0.7); oculus(s, 0.85, 21.9, 0.1, fine ? 16 : 8); s.as('stone', 19, 5, 2.4); hoop(s, 0.85, 21.9, 0, 0.3, 0.22, fine ? 16 : 8); face(s, k, w, 12.15); k = s.count; s.as('stone', 19, 5, 2).box(-0.34, 20.2, 0, 0.34, 23.6, 0.2); face(s, k, (i / many) * Math.PI * 2, 12.15); }
  s.as('copper', 24, 4, 0.8).lathe(Array.from({ length: fine ? 9 : 5 }, (_, j, l = fine ? 8 : 4) => { const w = (j / l) * 1.5; return [0.6 + 11.6 * Math.cos(w), 24.7 + 3.2 * Math.sin(w)] as const; }), seg);
  for (let i = 0; i < many; i++) { const w = (i / many) * Math.PI * 2, l = fine ? 8 : 4; s.sheet(3, l, false, (a, j, o) => { const v = (j / l) * 1.5, r = 0.6 + (11.6 + (a % 3 ? 0.12 : -0.03)) * Math.cos(v), q = w + (a < 2 ? 1 : -1) * 0.014; o.x = Math.sin(q) * r; o.z = Math.cos(q) * r; o.y = 24.7 + (3.2 + (a % 3 ? 0.12 : -0.03)) * Math.sin(v); o.s = q * 12; o.t = o.y; }); }
  s.as('gold', 0, 1, 0.8).lathe([[0.5, 27.8], [0.3, 28.3], [0.55, 28.9], [0.3, 29.4], [0.05, 30.2]], fine ? 12 : 6); face(s, from, 0, 0, mid[0], mid[1]);
  return s.done();
}
