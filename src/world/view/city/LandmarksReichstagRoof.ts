import { type BufferGeometry, Matrix4 } from 'three';
import { inside, ROOF } from '../../city/parliament';
import { face, frame, glass, outline, sharp, sweep } from './LandmarksClassic';
import { HOUSE_LOOK as L } from './LandmarksReichstagLook';
import { Shape } from './LandmarksShape';

const m = new Matrix4(), { y: Y, court: C, plant: P, light: S, solar: V, cafe: K, back: B, cabin: Q, lifts: LIFTS, rail: RAIL } = ROOF, FLOOR = Y - 0.08, SIDES = [-1, 1];
const crosses = (way: readonly (readonly [number, number])[], x: number, z: number) => way.reduce((odd, [ax, az], i) => { const [bx, bz] = way[(i + 1) % way.length]; return az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !odd : odd; }, false);

/** The roof of the parliament: slabs to walk on, the wells of the courts, panels, machines, the restaurant and the rail. In the coordinates of the house. */
export function roofDeck(fine: boolean): BufferGeometry {
  const s = new Shape(), way = inside(0.5), cut = (list: number[]) => [...new Set(list.map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b), both = (a: readonly number[]) => a.flatMap((v) => [v, -v]);
  // the floor is one grid of squares that all meet at their corners, open where the courts are
  const xs = cut([...way.map(([x]) => x), ...both(C.x), ...both([43.6, 20])]), zs = cut([...way.map(([, z]) => z), ...C.z, 0]);
  for (let i = 0; i + 1 < xs.length; i++) for (let k = 0; k + 1 < zs.length; k++) {
    const x = (xs[i] + xs[i + 1]) / 2, z = (zs[k] + zs[k + 1]) / 2, a = Math.abs(x); if (!crosses(way, x, z) || (a > C.x[0] && a < C.x[1] && z > C.z[0] && z < C.z[1])) continue;
    s.as(a > 43.6 ? L.metal : L.paving, Y, 4, a > 43.6 ? 0.25 : 0.5).quad([xs[i], FLOOR, zs[k + 1]], [xs[i + 1], FLOOR, zs[k + 1]], [xs[i + 1], FLOOR, zs[k]], [xs[i], FLOOR, zs[k]]);
  }
  // ---------------------------------------------------------------- the two great courts: four walls full of windows down to a floor with a bridge, and the curb that carries the glass
  for (const e of SIDES) {
    const w = (C.x[1] - C.x[0]) / 2, d = (C.z[1] - C.z[0]) / 2, x = (e * (C.x[0] + C.x[1])) / 2, z = (C.z[0] + C.z[1]) / 2; s.as(L.paving, 0, 9, 1.2).quad([x - w, 0.05, z + d], [x + w, 0.05, z + d], [x + w, 0.05, z - d], [x - w, 0.05, z - d]);
    for (let k = 0; k < 4; k++) {
      const half = k % 2 ? d : w, off = k % 2 ? w : d, n = Math.round((half * 2) / 4), from = s.count; s.as(L.stone, 0, 26, 1.1).quad([-half, 0, 0], [half, 0, 0], [half, Y - 0.4, 0], [-half, Y - 0.4, 0]); s.box(-half, 13.9, 0, half, 14.3, 0.25).box(-half, 20.6, 0, half, 20.9, 0.2).box(-half, Y - 1, 0, half, Y - 0.4, 0.3);
      for (let i = 0; i < n; i++) for (const [y0, y1] of [[2, 6], [8.4, 12.4], [15.2, 19.6], [22, 25.4]]) { const at = s.count; s.as(L.window, 2, y1 - y0, (i * 7 + k * 3 + Math.round(y0)) % 5 ? 0.8 : 0.08); glass(s, 1, y0, y1, 0.05); if (fine) { s.as(L.stone, 0, 26, 1.2); frame(s, 1, y0, y1, 0, 0.18, 0.14); } s.move(at, m.makeTranslation(((i + 0.5) / n - 0.5) * half * 2, 0, 0)); }
      face(s, from, (k * Math.PI) / 2 + Math.PI, -off, x, z);
    }
    s.as(L.metal, 0, 6, 0.5).box(x - w, 3.4, -6.7, x + w, 4, 1.3); s.as(L.lamp, 0, 1, 0.5).box(x - w, 3.3, -6.5, x + w, 3.4, -6.3).box(x - w, 3.3, 0.9, x + w, 3.4, 1.1);
    s.as(L.metal, Y, 3, 0.5); const ring = outline([[x - w, z - d], [x + w, z - d], [x + w, z + d], [x - w, z + d]]); sweep(s, ring, sharp([[0, FLOOR - 0.2], [0, C.eaves], [-0.35, C.eaves], [-0.35, Y - 0.5]]));
    // beams under the glass, and the ridge
    const bars = fine ? 12 : 6; for (let i = 0; i <= bars; i++) { const b = z - d + 0.2 + ((d * 2 - 0.4) * i) / bars; for (const f of SIDES) { const at = s.count; s.box(-Math.hypot(w, C.ridge - C.eaves) / 2, -0.24, b - 0.06, Math.hypot(w, C.ridge - C.eaves) / 2, -0.04, b + 0.06); s.move(at, m.makeRotationZ(-f * Math.atan2(C.ridge - C.eaves, w)).setPosition(x + (f * w) / 2, (C.eaves + C.ridge) / 2, 0)); } } s.box(x - 0.12, C.ridge - 0.16, z - d, x + 0.12, C.ridge + 0.05, z + d);
    // ---------------------------------------------------------------- machines on the small court: a house of slats with fans on top, and pipes
    const [px, pz, pw, pd, top] = P, c = e * px; s.as(L.metal, Y, 7, 0.75).box(c - pw, FLOOR, pz - pd, c + pw, top - 0.5, pz + pd).box(c - pw - 0.15, top - 0.5, pz - pd - 0.15, c + pw + 0.15, top, pz + pd + 0.15);
    if (fine) { for (let h = Y + 0.5; h < top - 0.7; h += 0.34) for (const f of SIDES) s.box(c - pw + 0.4, h, f > 0 ? pz + pd : pz - pd - 0.12, c + pw - 0.4, h + 0.09, f > 0 ? pz + pd + 0.12 : pz - pd).box(f > 0 ? c + pw : c - pw - 0.12, h, pz - pd + 0.3, f > 0 ? c + pw + 0.12 : c - pw, h + 0.09, pz + pd - 0.3); }
    for (const q of [-5.6, -1.9, 1.9, 5.6]) { s.as(L.metal, top, 3, 0.4).lathe([[1.35, top], [1.35, top + 0.5], [1.35, top + 0.5], [1.2, top + 0.5], [1.2, top + 0.5], [1.2, top + 0.1]], fine ? 18 : 8, c + q, pz); if (fine) for (let i = 0; i < 6; i++) { const at = s.count; s.quad([0.15, 0.16, -0.12], [1.15, 0.32, -0.3], [1.15, 0.16, 0.3], [0.15, 0.16, 0.12]).quad([0.15, 0.16, 0.12], [1.15, 0.16, 0.3], [1.15, 0.32, -0.3], [0.15, 0.16, -0.12]); face(s, at, (i / 6) * Math.PI * 2, 0, c + q, pz, top); } }
    if (fine) for (const [a, b, h] of [[-0.6, 4.6, 1.9], [0.4, 4.6, 1.5], [5.2, 4.8, 2.3]]) s.lathe([[0.22, FLOOR], [0.22, Y + h], [0.34, Y + h + 0.05], [0.34, Y + h + 0.3], [0.03, Y + h + 0.42]], 10, c + a, pz + b);
    // ---------------------------------------------------------------- the bands of glass behind the front, with light from the rooms below
    { const [a, b, u, v, high] = S; s.as(L.metal, Y, 3, 0.6); sweep(s, outline([[e * a - u, b - v], [e * a + u, b - v], [e * a + u, b + v], [e * a - u, b + v]]), sharp([[0, FLOOR], [0, Y + 0.4], [-0.15, Y + 0.4], [-0.15, FLOOR]])); s.as(L.lamp, 0, 1, 0.12).quad([e * a - u + 0.2, FLOOR + 0.05, b + v - 0.2], [e * a + u - 0.2, FLOOR + 0.05, b + v - 0.2], [e * a + u - 0.2, FLOOR + 0.05, b - v + 0.2], [e * a - u + 0.2, FLOOR + 0.05, b - v + 0.2]); s.as(L.metal, Y, 3, 0.6).box(e * a - u, high - 0.08, b - 0.06, e * a + u, high + 0.02, b + 0.06); if (fine) for (let i = 1; i < 12; i++) { const c = e * a - u + (i * u) / 6; s.box(c - 0.04, Y + 0.22, b - v + 0.1, c + 0.04, Y + 0.36, b + v - 0.1); } }
    // ---------------------------------------------------------------- solar panels in rows, tilted to the south
    for (let i = 0; i < V.n; i++) {
      const c = e * (V.x + i * V.step), a = V.wide / 2; s.as(L.solar, Y, 5, 0.3).sheet(1, 1, false, (u, v, o) => { o.x = c + (v ? -a : a); o.y = V.y[v]; o.z = V.z + (u ? -V.long : V.long); o.s = u * V.long * 2; o.t = v * V.wide; });
      s.as(L.metal, Y, 5, 0.3).quad([c - a, V.y[0] - 0.3, V.z - V.long], [c - a, V.y[0] - 0.3, V.z + V.long], [c - a, V.y[1], V.z + V.long], [c - a, V.y[1], V.z - V.long]); if (fine) for (let k = -3; k <= 3; k++) s.box(c - a - 0.03, FLOOR, V.z + k * 6 - 0.05, c + a, V.y[0] - 0.02, V.z + k * 6 + 0.05);
    }
  }
  // ---------------------------------------------------------------- the block over the back of the house
  s.as(L.stone, Y, 5, 1.2); sweep(s, outline([[-B[2], B[1] - B[3]], [B[2], B[1] - B[3]], [B[2], B[1] + B[3]], [-B[2], B[1] + B[3]]]), sharp([[0, FLOOR], [0, B[4] - 0.7], [0.4, B[4] - 0.55], [0.4, B[4] - 0.15], [0, B[4]]])).quad([-B[2], B[4], B[1] + B[3]], [B[2], B[4], B[1] + B[3]], [B[2], B[4], B[1] - B[3]], [-B[2], B[4], B[1] - B[3]]);
  // ---------------------------------------------------------------- the restaurant: a wide flat roof on slim posts, glass all round, tables with lamps and a long bar
  {
    const [x, z, w, d, top, over] = K; s.as(L.metal, Y, 5, 0.9).box(x - w - over, top - 0.32, z - d - over, x + w + over, top, z + d + over); s.as(L.lamp, 0, 1, 0.42); for (let a = -w + 1.6; a < w; a += 3.1) s.box(x + a - 0.7, top - 0.36, z - 0.08, x + a + 0.7, top - 0.33, z + 0.08); for (const f of SIDES) s.box(x - w - over + 0.2, top - 0.36, z + f * (d + over - 0.3) - 0.04, x + w + over - 0.2, top - 0.33, z + f * (d + over - 0.3) + 0.04);
    for (const e of SIDES) for (const f of SIDES) { const a = x + e * 7.2, b = z + f * 2.9; s.as(L.solar, Y, 5, 0.3).quad([a - 6, top + 0.12, b + 2.49], [a + 6, top + 0.12, b + 2.49], [a + 6, top + 0.5, b - 2.49], [a - 6, top + 0.5, b - 2.49]); s.as(L.metal, Y, 5, 0.6).quad([a + 6, top, b - 2.49], [a - 6, top, b - 2.49], [a - 6, top + 0.5, b - 2.49], [a + 6, top + 0.5, b - 2.49]); }
    s.as(L.paving, Y, 5, 1.4).quad([x - w, Y, z + d], [x + w, Y, z + d], [x + w, Y, z - d], [x - w, Y, z - d]); s.as(L.metal, Y, 5, 0.9); for (let i = 0; i <= 8; i++) for (const f of SIDES) s.slab(0.06, 0.1, FLOOR, top - 0.3, x - w + (w * i) / 4, z + f * d); for (const e of SIDES) for (const q of [-1.5, 1.5]) s.slab(0.1, 0.06, FLOOR, top - 0.3, x + e * w, z + q);
    // the bar: a counter, and shelves of bottles behind it
    s.as(L.relief, Y, 4, 1.8).box(x - 6, Y, z - d + 1.5, x + 6, Y + 1.05, z - d + 2.1).box(x - 6.2, Y + 1.05, z - d + 1.4, x + 6.2, Y + 1.13, z - d + 2.25).box(x - 6, Y, z - d + 0.15, x + 6, top - 0.6, z - d + 0.3); s.as(L.lamp, 0, 1, 0.5); for (const h of [1.3, 1.85, 2.4]) s.box(x - 5.8, Y + h, z - d + 0.3, x + 5.8, Y + h + 0.03, z - d + 0.55);
    if (fine) for (let i = 0; i < 66; i++) { s.as(i % 3 ? L.shaft : L.solar, Y, 4, 1.3).lathe([[0.045, 0], [0.045, 0.24], [0.018, 0.3], [0.018, 0.38]].map(([r, h]) => [r, Y + [1.33, 1.88, 2.43][i % 3] + h] as const), 5, x - 5.6 + i * 0.17, z - d + 0.43); }
    for (let i = 0; i < (fine ? 12 : 6); i++) { // tables for four
      const a = x - w + 2 + (i % 6) * 4.4, b = z + (i < 6 ? d - 1.5 : 0.1); s.as(L.metal, Y, 4, 1).lathe([[0.3, Y + 0.02], [0.05, Y + 0.05], [0.05, Y + 0.7]], 6, a, b); s.as(L.shaft, Y, 4, 2).lathe([[0.1, Y + 0.7], [0.62, Y + 0.7], [0.62, Y + 0.7], [0.62, Y + 0.75], [0.62, Y + 0.75], [0.02, Y + 0.76]], fine ? 14 : 8, a, b); s.as(L.lamp, 0, 1, 0.75).lathe([[0.03, Y + 0.76], [0.08, Y + 0.78], [0.07, Y + 0.93], [0.02, Y + 0.95]], 6, a, b);
      if (fine) for (let k = 0; k < 4; k++) { const at = s.count; s.as(L.relief, Y, 4, 1.5).box(-0.22, 0.42, -0.2, 0.22, 0.48, 0.24).box(-0.22, 0.48, 0.2, 0.22, 0.92, 0.25); s.as(L.metal, 0, 4, 0.7); for (const e of SIDES) for (const f of SIDES) s.box(e * 0.19 - 0.015, 0, f * 0.19 - 0.015, e * 0.19 + 0.015, 0.42, f * 0.19 + 0.015); face(s, at, (k * Math.PI) / 2 + 0.3 * i, 0.95, a, b, Y); }
    }
  }
  // ---------------------------------------------------------------- the lifts, each with a bright door to the dome
  for (const [x, z] of LIFTS) {
    const [w, d, h] = Q, from = s.count; s.as(L.metal, Y, 4, 0.9).slab(w, d, FLOOR, Y + h).slab(w + 0.25, d + 0.25, Y + h, Y + h + 0.16); s.as(L.lamp, 0, 1, 0.5).box(-0.85, Y + 2.42, -d - 0.05, 0.85, Y + 2.5, -d); for (const e of SIDES) s.box(e * 0.88 - 0.03, Y, -d - 0.05, e * 0.88 + 0.03, Y + 2.5, -d);
    s.as(L.relief, Y, 3, 2.4).box(-0.83, Y, -d - 0.02, -0.01, Y + 2.4, -d).box(0.01, Y, -d - 0.02, 0.83, Y + 2.4, -d); s.move(from, m.makeTranslation(x, 0, z));
  }
  // ---------------------------------------------------------------- stone benches round the dome and lamps in the floor beside the way
  for (let i = 0; i < 12; i++) { const w = ((i + 0.5) / 12) * Math.PI * 2; if (Math.abs(Math.cos(w)) > 0.8) continue; const from = s.count; s.as(L.stone, Y, 3, 1.6).box(-1.3, FLOOR, -0.25, -0.9, Y + 0.38, 0.25).box(0.9, FLOOR, -0.25, 1.3, Y + 0.38, 0.25).box(-1.5, Y + 0.38, -0.32, 1.5, Y + 0.48, 0.32); s.as(L.lamp, 0, 1, 0.35).box(-0.88, Y + 0.34, -0.03, 0.88, Y + 0.37, 0.03); face(s, from, w, 25.5); }
  s.as(L.lamp, 0, 1, 0.55); for (let i = 0; i < 9; i++) for (const e of SIDES) { s.slab(0.09, 0.09, FLOOR, Y - 0.05, e * 2.2, 22.6 + i * 1.7); s.slab(0.09, 0.09, FLOOR, Y - 0.05, e * 23.4, -22 + i * 6); }
  // ---------------------------------------------------------------- the rail: a bar on posts; its glass is in roofGlass
  s.as(L.metal, Y, 3, 0.8); for (const [a, b, l, w] of rails()) { const from = s.count; s.box(-l / 2, Y + RAIL - 0.05, -0.035, l / 2, Y + RAIL, 0.035); const n = Math.max(1, Math.round(l / (fine ? 1.6 : 5))); for (let i = 0; i <= n; i++) s.box((i / n - 0.5) * l - 0.025, FLOOR, -0.02, (i / n - 0.5) * l + 0.025, Y + RAIL - 0.05, 0.02); face(s, from, w, 0, a, b); }
  return s.done();
}

/** The pieces of the rail: the middle of each, how long it is and where it looks. */
function rails(): [x: number, z: number, long: number, w: number][] {
  const way = inside(ROOF.inset); return way.flatMap(([ax, az], i) => { const [bx, bz] = way[(i + 1) % way.length]; return az > 41 && Math.abs(ax) < 20 && Math.abs(bx) < 20 ? [] : [[(ax + bx) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az), bz === az ? 0 : Math.PI / 2] as [number, number, number, number]]; });
}

/** All the glass of the roof, for the same material as the panes of the dome: each knows its width and its height, `uv` are metres from the middle of its foot. */
export function roofGlass(fine: boolean): BufferGeometry {
  const s = new Shape(), pane = (w: number, h: number, put: (from: number) => void) => { const from = s.count; s.as('shaft', w, w, h).sheet(1, 1, false, (i, j, o) => { o.x = i ? -w : w; o.y = j * h; o.z = 0; o.s = o.x; o.t = o.y; }); put(from); };
  const t = new Matrix4(), lean = (w: number, r: number, x: number, y: number, z: number, back: number) => (from: number) => s.move(from, m.makeTranslation(x, y, z).multiply(t.makeRotationY(w)).multiply(t.makeTranslation(0, 0, r)).multiply(t.makeRotationX(-back)));
  for (const e of SIDES) {
    // over the courts, two slopes and a gable at each end
    const w = (C.x[1] - C.x[0]) / 2, x = (e * (C.x[0] + C.x[1])) / 2, z = (C.z[0] + C.z[1]) / 2, d = (C.z[1] - C.z[0]) / 2, up = C.ridge - C.eaves, long = Math.hypot(w, up), back = Math.atan2(w, up), n = fine ? 12 : 6, rows = fine ? 3 : 1;
    for (const f of SIDES) for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) { const b = z - d + ((i + 0.5) / n) * d * 2, u = k / rows; pane(d / n - 0.02, long / rows - 0.02, (from) => s.move(from, m.makeTranslation(x + f * w * (1 - u), C.eaves + up * u, b).multiply(t.makeRotationY((f * Math.PI) / 2)).multiply(t.makeRotationX(-back)))); }
    for (const f of SIDES) { const from = s.count; s.as('shaft', w, w, 99).quad([-w, C.eaves, 0], [w, C.eaves, 0], [0, C.ridge, 0], [0, C.ridge, 0]); face(s, from, f > 0 ? 0 : Math.PI, d, x, z); }
    { const [a, b, u, v, high] = S, h = high - Y - 0.4, q = Math.round(u / 1.05); for (const f of SIDES) for (let i = 0; i < q; i++) pane(u / q - 0.02, Math.hypot(v, h), lean(f > 0 ? 0 : Math.PI, v, e * a + ((i + 0.5) / q - 0.5) * u * 2, Y + 0.4, b, Math.atan2(v, h))); }
  }
  { const [x, z, w, d, top] = K, h = top - 0.32 - Y; for (let i = 0; i < 8; i++) for (const f of SIDES) pane(w / 8 - 0.06, h, lean(f > 0 ? 0 : Math.PI, d, x - w + (w * (i + 0.5)) / 4, Y, z, 0)); for (const e of SIDES) for (const q of [-3.05, 0, 3.05]) pane(1.45, h, lean((e * Math.PI) / 2, w, x, Y, z + q, 0)); }
  if (fine) for (const [x, z, l, w] of rails()) { const from = s.count; s.as('relief', 1, 1, RAIL).quad([-l / 2, Y + 0.05, 0], [l / 2, Y + 0.05, 0], [l / 2, Y + RAIL - 0.08, 0], [-l / 2, Y + RAIL - 0.08, 0]); face(s, from, w, 0, x, z); }
  return s.done();
}

/** Where visitors stand on the roof, and where they look: at the rail, before the restaurant and at the door of the dome. */
export function roofPeople(): [x: number, y: number, z: number, turn: number][] {
  const at: [number, number, number][] = [[-9, 26, 0.4], [-7.8, 26.4, -0.9], [3.2, 24.6, Math.PI], [4.1, 25.3, Math.PI], [2.7, 26.2, 2.8], [-3.4, 25.8, 3.4], [9.5, 30.5, -2.4], [10.6, 30.2, 2.1], [-22.6, 14, 1.2], [-23.1, 3.2, 1.6], [23.2, -4, -1.4], [22.8, 8.6, -1.7], [26, 38, 0], [27.1, 38.1, 0.2], [34, 38.2, -0.1], [-30.5, 38.2, 0], [-41, 38, 0.3], [-26.4, 38.1, -0.2], [-6, -28.6, Math.PI], [-4.9, -28.4, 2.7], [5.4, -28.2, 3.5], [11.2, -28.6, 2.9], [-3, -38, 0.6], [4.6, -34.2, 2.2], [57, 41.8, 0.1], [-56.2, 41.9, -0.2]];
  return at.map(([x, z, w]) => [x, z < -31 ? Y : FLOOR, z, w]);
}
