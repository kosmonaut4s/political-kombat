import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENAS } from '../../city/arenas';
import type { Rgb } from './LifeShape';

/** What something looks like (`K`) and how it moves (`M`), as the shaders in Arenas.ts read it. */
export const K = { lit: 0, neon: 1, art: 2, windows: 3, stripes: 4, fill: 5, /** added light: */ glow: 0, wall: 1, cone: 2, arc: 3, dot: 4, streak: 5, icon: 6 } as const;
export const M = { still: 0, spin: 1, bob: 2, fall: 3, hand: 4, spot: 5, right: 6, left: 7, rise: 8, wind: 9, show: 10 } as const;
type P3 = readonly [number, number, number];
interface How { k?: number; m?: number; hub?: P3 }

/** Main and second colour of the light of each arena, in the order of ARENAS. */
export const HUES: readonly (readonly [Rgb, Rgb])[] = [
  [[0.25, 0.45, 1], [1, 0.22, 0.4]], [[1, 0.7, 0.2], [0.3, 1, 0.55]], [[1, 0.13, 0.12], [1, 0.75, 0.2]], [[1, 0.42, 0.1], [0.95, 0.9, 0.7]], [[0.62, 0.28, 1], [0.2, 0.95, 1]],
  [[1, 0.8, 0.08], [0.35, 0.75, 1]], [[0.2, 0.62, 1], [1, 1, 0.85]], [[1, 0.1, 0.28], [1, 0.76, 0.3]], [[0.25, 1, 0.75], [0.75, 0.95, 1]], [[0.3, 1, 0.2], [0.1, 0.7, 1]],
];

class Parts {
  readonly all: BufferGeometry[] = [];
  put(g: BufferGeometry, c: Rgb, { k = 0, m = 0, hub = [0, 0, 0] }: How = {}): void {
    const n = g.attributes.position.count, fill = (size: number, v: readonly number[]) => { const a = new Float32Array(n * size); for (let i = 0; i < n; i++) a.set(v, i * size); return new Float32BufferAttribute(a, size); };
    g.setAttribute('color', fill(3, c)); g.setAttribute('aWhat', fill(2, [k, m])); g.setAttribute('aHub', fill(3, hub));
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    this.all.push(g);
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: Rgb, how?: How, turn = 0) { this.put(new BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z), c, how); }
  tube(r: number, h: number, x: number, y: number, z: number, c: Rgb, how?: How, r2 = r, n = 10) { this.put(new CylinderGeometry(r2, r, h, n).translate(x, y, z), c, how); }
  ring(r: number, t: number, x: number, y: number, z: number, c: Rgb, how?: How, tilt: P3 = [0, 0, 0], n = 28) { this.put(new TorusGeometry(r, t, 6, n).rotateX(tilt[0]).rotateY(tilt[1]).rotateZ(tilt[2]).translate(x, y, z), c, how); }
  ball(r: number, x: number, y: number, z: number, c: Rgb, how?: How) { this.put(new SphereGeometry(r, 18, 12).translate(x, y, z), c, how); }
  /** One of the pictures on the sheet: 0 the name, 1 what it is about, 2 the rule, 3 the notice. */
  art(which: number, w: number, h: number, x: number, y: number, z: number, turn = 0, how: How = {}, k: number = K.art) {
    const g = new PlaneGeometry(w, h), uv = g.attributes.uv, [u0, v0, u1, v1] = which ? [(which - 1) / 3, 0, which / 3, 0.62] : [0, 0.65, 1, 1];
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    this.put(g.rotateY(turn).translate(x, y, z), [1, 1, 1], { ...how, k });
  }
  done(): BufferGeometry { const g = mergeGeometries(this.all); for (const p of this.all) p.dispose(); return g; }
}

const DARK: Rgb = [0.05, 0.055, 0.075], STEEL: Rgb = [0.24, 0.26, 0.31], WOOD: Rgb = [0.3, 0.17, 0.08], STONE: Rgb = [0.4, 0.36, 0.3], CARD: Rgb = [0.5, 0.33, 0.17], PAPER: Rgb = [0.8, 0.77, 0.66];
/** The name over the stage on two masts, and boards beside it that say what this is about. */
function sign(p: Parts, l: Parts, hue: Rgb, y: number, z: number, w = 5.6, masts = true) {
  const h = w * 0.2; p.box(w + 0.3, h + 0.3, 0.22, 0, y, z, DARK); p.art(0, w, h, 0, y, z + 0.13);
  for (const s of [-1, 1]) { p.box(w + 0.3, 0.05, 0.08, 0, y + s * (h / 2 + 0.16), z + 0.1, hue, { k: K.neon }); if (masts) p.tube(0.08, y + 0.5, s * (w / 2 - 0.2), y / 2 - 0.25, z - 0.06, STEEL); }
  l.put(new PlaneGeometry(w * 1.5, h * 3.4).translate(0, y, z + 0.18), hue.map((c) => c * 0.16) as unknown as Rgb, { k: K.dot });
}
function board(p: Parts, hue: Rgb, which: number, x: number, y: number, z: number, turn: number, s = 1.5) {
  const c = Math.cos(turn), n = Math.sin(turn);
  p.box(s + 0.16, s + 0.16, 0.1, x, y, z, DARK, {}, turn); p.art(which, s, s, x + n * 0.06, y, z + c * 0.06, turn); p.box(s + 0.2, 0.05, 0.12, x, y + s / 2 + 0.1, z, hue, { k: K.neon }, turn); p.tube(0.05, y - s / 2 + 0.3, x - n * 0.1, (y - s / 2) / 2 - 0.15, z - c * 0.1, STEEL);
}
const each = (n: number, f: (i: number, s: number) => void) => { for (let i = 0; i < n; i++) { const v = Math.sin(i * 91.345 + 3.1) * 47453.5453; f(i, v - Math.floor(v)); } };
/** Sparks that rise and vanish again. */
const sparks = (l: Parts, c: Rgb, n: number, size: number, from = -7.5, to = 7.5, z = -2.4) => each(n, (i, s) => l.put(new PlaneGeometry(size, size), c, { k: K.dot, m: M.rise, hub: [from + (to - from) * s, i * 0.37, z + ((i * 0.618) % 1) * 1.6 - 0.8] }));

type Make = (p: Parts, l: Parts, a: Rgb, b: Rgb) => void;
const MAKE: Readonly<Record<string, Make>> = {
  plenum(p, l, a, b) {
    // three rows in a half circle, one a step higher than the other
    for (const [row, r] of [3.9, 5.3, 6.7].entries()) { const n = 6 + row * 2; for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n - 0.5) * 2.5, x = Math.sin(t) * r * 1.12, z = 0.2 - Math.cos(t) * r, y = row * 0.32, turn = -t;
      if (z > -2.6 || (Math.abs(x) < 1.1 && row === 0) || Math.hypot(x, z) > 8.6) continue;
      p.box(1.2, 0.5 + y, 1.25, x, y / 2 - 0.2, z, DARK, {}, turn); p.box(0.62, 0.14, 0.55, x, y + 0.5, z, [0.07, 0.09, 0.26], {}, turn);
      p.box(0.62, 0.75, 0.12, x - Math.sin(-t) * 0.3, y + 0.85, z - Math.cos(-t) * 0.3, [0.09, 0.11, 0.3], {}, turn); p.box(1.2, 0.035, 0.04, x + Math.sin(-t) * 0.64, y + 0.05, z + Math.cos(-t) * 0.64, a, { k: K.neon }, turn);
    } }
    p.box(1.5, 1.15, 0.6, 0, 0.45, -3.4, WOOD); p.box(1.7, 0.08, 0.8, 0, 1.06, -3.4, [0.42, 0.25, 0.12]); p.box(1.3, 0.04, 0.03, 0, 0.75, -3.08, a, { k: K.neon });
    for (const s of [-1, 1]) { p.tube(0.012, 0.4, s * 0.2, 1.28, -3.3, STEEL); p.ball(0.045, s * 0.2, 1.5, -3.3, DARK); }
    p.tube(0.05, 0.16, 0.55, 1.18, -3.3, [0.3, 0.6, 0.8]);
    sign(p, l, a, 4.3, -7.4); board(p, b, 1, -8.2, 1.9, -2.7, 0.7); board(p, b, 2, 8.2, 1.9, -2.7, -0.7);
    for (const [m, s] of [[M.right, 1], [M.left, -1]] as const) { l.put(new PlaneGeometry(3.4, 3.4).rotateY(Math.PI / 2).translate(s * 0.35, 1.7, -0.3), b, { k: K.wall, m }); p.box(0.12, 3.5, 0.12, s * 0.35, 1.5, -2.05, DARK, { m }); p.box(0.05, 3.4, 0.05, s * 0.35, 1.6, -1.96, b, { k: K.neon, m }); }
  },
  kolonnade(p, l, a, b) {
    for (let i = 0; i < 6; i++) {
      const x = -6 + i * 2.4, z = -5.5, high = i === 4 ? 2.6 : 4.4;
      p.box(1, 0.5, 1, x, 0.05, z, STONE); p.tube(0.36, high, x, 0.3 + high / 2, z, STONE, {}, 0.31, 14); p.tube(0.45, 0.12, x, 0.36, z, STONE, {}, 0.4, 14);
      if (i !== 4) { p.tube(0.32, 0.22, x, 4.8, z, STONE, {}, 0.5, 14); p.box(1, 0.16, 1, x, 4.98, z, STONE); }
      p.tube(0.44, 0.04, x, 0.32, z, a, { k: K.neon }, 0.44, 14);
    }
    p.box(9.6, 0.5, 1.1, -2.2, 5.3, -5.5, STONE); p.box(9.9, 0.16, 1.3, -2.2, 5.63, -5.5, STONE); p.box(1.8, 0.5, 1.1, 6, 5.3, -5.5, STONE); p.box(2, 0.16, 1.3, 6, 5.63, -5.5, STONE);
    // the column that is still being applied for, in its scaffold
    for (const x of [2.7, 4.5]) for (const z of [-6.2, -4.8]) p.tube(0.035, 5.6, x, 2.7, z, STEEL);
    for (const y of [1.6, 3.2, 4.8]) { p.box(1.9, 0.06, 1.5, 3.6, y, -5.5, WOOD); p.tube(0.03, 0.6, 2.75, y + 0.35, -4.8, STEEL); p.box(1.86, 0.03, 0.03, 3.6, y + 0.55, -4.8, b, { k: K.neon }); }
    sign(p, l, a, 5.3, -4.85, 5, false); board(p, a, 1, -8.2, 1.9, -3.2, 0.6); board(p, a, 2, 8.2, 1.9, -3.2, -0.6); p.art(3, 1.3, 1.3, 3.6, 2.42, -4.75);
    sparks(l, b, 26, 0.2);
  },
  sparpaket(p, l, a, b) {
    p.box(4.4, 2.9, 3, 0, 1.2, -5.2, CARD); p.box(4.46, 2.94, 0.5, 0, 1.2, -5.2, a, { k: K.stripes }); p.box(0.5, 0.05, 3.04, 0, 2.68, -5.2, [0.75, 0.65, 0.4]);
    p.box(1.5, 0.05, 1.6, -2.7, 2.9, -5.2, CARD, {}, 0.2); p.box(1.5, 0.05, 1.6, 2.7, 2.9, -5.2, CARD, {}, -0.2);
    for (const [x, y, z, s, t] of [[5.4, 0.4, -4.6, 1.3, 0.2], [5.2, 1.45, -4.7, 0.9, -0.3], [6.3, 0.2, -3.7, 0.8, 0.6], [-5.4, 0.45, -4.6, 1.4, -0.15], [-5.6, 1.6, -4.6, 1, 0.4], [-6.5, 0.15, -3.6, 0.75, 0.1]] as const) { p.box(s, s, s, x, y, z, CARD, {}, t); p.box(s * 1.01, s * 1.01, s * 0.14, x, y, z, [0.75, 0.65, 0.4], {}, t); }
    p.art(3, 1.7, 1.7, -1.2, 1.3, -3.68); p.art(1, 1.7, 1.7, 1.2, 1.3, -3.68);
    // the curve of the budget
    const y = [6.6, 6.1, 6.3, 5.3, 5.5, 4.4, 3.4]; for (let i = 0; i < 6; i++) { const x = -3 + i, dy = y[i + 1] - y[i], w = Math.hypot(1, dy); p.put(new BoxGeometry(w, 0.1, 0.08).rotateZ(Math.atan2(dy, 1)).translate(x + 0.5, (y[i] + y[i + 1]) / 2, -6.2), a, { k: K.neon }); }
    p.put(new ConeGeometry(0.26, 0.5, 4).rotateZ(-2.36).translate(3.15, 3.25, -6.2), a, { k: K.neon }); for (const x of [-3, 3]) p.tube(0.05, 6.8, x, 3.1, -6.25, STEEL);
    sign(p, l, a, 7.3, -6.2, 5.4, false); for (const x of [-2.5, 2.5]) p.tube(0.06, 1, x, 6.6, -6.25, STEEL);
    board(p, b, 2, 8.2, 1.9, -2.7, -0.7);
    for (const [m, s] of [[M.right, 1], [M.left, -1]] as const) { l.put(new PlaneGeometry(3.4, 2.7).rotateY(Math.PI / 2).translate(s * 0.35, 1.35, -0.3), a, { k: K.wall, m }); p.box(0.3, 2.9, 0.18, s * 0.38, 1.3, -2.1, b, { k: K.stripes, m }); }
  },
  aktenregen(p, l, a, b) {
    p.box(9.2, 3.5, 0.9, 0, 1.55, -5.65, WOOD);
    for (let row = 0; row < 4; row++) { p.box(8.9, 0.07, 0.95, 0, 0.2 + row * 0.8, -5.6, [0.4, 0.25, 0.12]); each(40, (i, s) => { const x = -4.35 + i * 0.222, h = 0.62 - s * 0.08; if ((i * 7 + row * 5) % 13 === 0) return; const c: Rgb = [[0.45, 0.08, 0.07], [0.09, 0.18, 0.42], [0.1, 0.32, 0.16], [0.42, 0.3, 0.06], [0.16, 0.16, 0.18]][Math.floor(s * 97 + row) % 5] as unknown as Rgb; p.box(0.19, h, 0.3, x, 0.24 + row * 0.8 + h / 2, -5.08, c); p.box(0.12, 0.22, 0.01, x, 0.24 + row * 0.8 + h * 0.62, -4.925, PAPER); }); }
    // two towers of paper that nobody has touched since
    for (const s of [-1, 1]) each(26, (i, r) => { p.box(0.95 + r * 0.25, 0.165, 0.75 + r * 0.15, s * 6.8 + Math.sin(i * 0.5) * 0.12, i * 0.175 - 0.05, -4, i % 4 === 0 ? [0.5, 0.2, 0.06] : i % 7 === 0 ? [0.1, 0.2, 0.42] : PAPER, {}, (r - 0.5) * 0.5); });
    sign(p, l, a, 4.4, -5.4); board(p, a, 1, -8.3, 1.9, -2.6, 0.7); board(p, a, 2, 8.3, 1.9, -2.6, -0.7); p.art(3, 1, 1, 0, 3.05, -5.05);
    // the stack that is on its way down
    each(6, (i, r) => { p.box(0.9, 0.12, 0.66, (r - 0.5) * 0.14, 0.1 + i * 0.14, 0, i % 2 ? [0.6, 0.24, 0.07] : PAPER, { m: M.fall }, (r - 0.5) * 0.6); });
    sparks(l, b.map((v) => v * 0.5) as unknown as Rgb, 14, 0.3);
  },
  schwebezeit(p, l, a, b) {
    p.tube(1.4, 0.6, 0, 0.1, -5.6, DARK, {}, 1.2, 20); p.tube(0.28, 1.6, 0, 1, -5.6, STEEL, {}, 0.18); p.ring(1.32, 0.035, 0, 0.4, -5.6, a, { k: K.neon }, [Math.PI / 2, 0, 0]);
    p.ball(1.15, 0, 3.2, -5.6, [0.2, 0.1, 0.36], { m: M.bob, hub: [0, 0, 0] });
    for (const [r, t, c] of [[1.7, 0.4, b], [2.15, -0.5, a], [2.6, 0.12, b]] as const) p.ring(r, 0.045, 0, 3.2, -5.6, c, { k: K.neon, m: M.bob }, [Math.PI / 2 + t, 0, t * 0.6], 48);
    // what has not been decided yet hangs in the air: chairs, files, and a stamp
    for (const [i, [x, y, z]] of ([[-5, 1.9, -4.6], [4.8, 2.4, -4.8], [-6.8, 3.3, -3.6], [6.9, 3.6, -3.7], [-3.4, 3.8, -6], [3.3, 4.2, -6]] as const).entries()) {
      const how: How = { m: M.bob, hub: [i + 1, 0, 0] }, t = i * 1.1;
      if (i % 3 === 0) { p.box(0.5, 0.07, 0.5, x, y, z, [0.35, 0.16, 0.5], how, t); p.box(0.5, 0.6, 0.07, x - Math.sin(t) * 0.22, y + 0.32, z - Math.cos(t) * 0.22, [0.35, 0.16, 0.5], how, t); p.tube(0.03, 0.45, x, y - 0.25, z, STEEL, how); }
      else if (i % 3 === 1) each(4, (n) => p.box(0.62, 0.1, 0.46, x, y + n * 0.12, z, n % 2 ? [0.5, 0.2, 0.06] : PAPER, how, t + n * 0.15));
      else { p.tube(0.3, 0.12, x, y, z, WOOD, how); p.tube(0.07, 0.4, x, y + 0.25, z, WOOD, how); p.ball(0.12, x, y + 0.5, z, WOOD, how); }
    }
    for (const s of [-1, 1]) { p.tube(0.6, 0.9, s * 6.6, 0.25, -4.2, DARK, {}, 0.35, 8); p.tube(0.36, 0.06, s * 6.6, 0.72, -4.2, b, { k: K.neon }, 0.36, 8); l.put(new CylinderGeometry(0.55, 0.3, 3.2, 14, 1, true).translate(s * 6.6, 2.3, -4.2), b, { k: K.cone }); }
    sign(p, l, a, 6.4, -6.3, 5.4); board(p, b, 1, -8.3, 1.9, -2.6, 0.7); board(p, b, 2, 8.3, 1.9, -2.6, -0.7);
    sparks(l, b, 30, 0.13);
  },
  umspannwerk(p, l, a, b) {
    p.box(4.4, 2, 1.7, 0, 0.8, -5.6, [0.2, 0.24, 0.22]); for (let i = 0; i < 14; i++) p.box(0.1, 1.7, 0.3, -2 + i * 0.31, 0.85, -4.62, STEEL); p.box(4.5, 0.24, 1.8, 0, -0.05, -5.6, a, { k: K.stripes });
    for (const x of [-1.4, 0, 1.4]) { p.tube(0.12, 1, x, 2.3, -5.6, [0.35, 0.14, 0.08]); for (let i = 0; i < 4; i++) p.tube(0.24, 0.07, x, 1.98 + i * 0.22, -5.6, [0.42, 0.16, 0.09], {}, 0.2, 12); p.ball(0.13, x, 2.9, -5.6, b, { k: K.neon }); }
    for (const s of [-1, 1]) {
      const x = s * 5.6, z = -4.8; p.tube(0.95, 0.5, x, 0.05, z, DARK, {}, 0.8, 8); p.tube(0.24, 3.8, x, 2.1, z, [0.5, 0.23, 0.1], {}, 0.2, 14); for (let i = 0; i < 9; i++) p.ring(0.27 - i * 0.004, 0.035, x, 0.6 + i * 0.36, z, a, i % 3 ? {} : { k: K.neon }, [Math.PI / 2, 0, 0], 16);
      p.ring(0.75, 0.26, x, 4.3, z, STEEL, {}, [Math.PI / 2, 0, 0], 22); p.ball(0.3, x, 4.7, z, STEEL);
      for (let k = 0; k < 2; k++) l.put(new PlaneGeometry(4.4, 1.5, 16, 1).translate(s * 3, 3.9 - k * 0.6, z - 0.3), b, { k: K.arc, hub: [s, k, 0] });
    }
    sign(p, l, a, 6.2, -5.9); board(p, a, 1, -8.3, 1.9, -2.6, 0.7); board(p, a, 2, 8.3, 1.9, -2.6, -0.7); p.art(3, 1.1, 1.1, 0, 1, -4.44);
  },
  'gleis-null'(p, l, a, b) {
    // a train that is always about to leave
    p.box(14.4, 2.7, 2, 0, 1.75, -5.7, [0.36, 0.39, 0.45]); p.box(14.42, 0.3, 2.02, 0, 0.75, -5.7, a, { k: K.neon }); p.box(14.3, 0.5, 1.7, 0, 0.2, -5.7, DARK); for (let i = 0; i < 8; i++) p.put(new CylinderGeometry(0.42, 0.42, 0.1, 16).rotateX(Math.PI / 2).translate(-6.2 + i * 1.77, 0.1, -4.7), STEEL);
    p.put(new PlaneGeometry(13.6, 1).translate(0, 2.2, -4.68), [1, 0.86, 0.55], { k: K.windows }); for (const x of [-4.7, 0, 4.7]) { p.box(1.5, 2.2, 0.06, x, 1.65, -4.67, [0.2, 0.22, 0.27]); p.box(0.04, 2.1, 0.08, x, 1.65, -4.66, DARK); for (const s of [-1, 1]) p.box(0.5, 0.95, 0.03, x + s * 0.36, 2.1, -4.63, [0.75, 0.62, 0.36], { k: K.fill }); p.box(1.5, 0.06, 0.08, x, 2.82, -4.64, b, { k: K.neon }); }
    p.box(14.4, 0.14, 0.9, 0, 0, -4, STONE); p.box(14.4, 0.03, 0.12, 0, 0.09, -3.7, [0.9, 0.9, 0.85]);
    // the clock that decides
    p.tube(0.09, 5.2, 6.9, 2.4, -3.2, STEEL); p.put(new CylinderGeometry(0.95, 0.95, 0.24, 28).rotateX(Math.PI / 2).translate(6.9, 5.3, -3.2), DARK); p.put(new CylinderGeometry(0.86, 0.86, 0.02, 28).rotateX(Math.PI / 2).translate(6.9, 5.3, -3.06), [1, 0.98, 0.88], { k: K.fill });
    for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; p.put(new BoxGeometry(i % 3 ? 0.04 : 0.08, 0.16, 0.02).translate(0, 0.74, 0).rotateZ(t).translate(6.9, 5.3, -3.04), DARK); }
    p.put(new BoxGeometry(0.08, 0.5, 0.02).translate(0, 0.2, 0).translate(6.9, 5.3, -3.02), DARK); p.put(new BoxGeometry(0.05, 0.8, 0.02).translate(0, 0.32, 0).translate(6.9, 5.3, -2.99), [1, 0.08, 0.06], { k: K.neon, m: M.hand, hub: [6.9, 5.3, -2.99] });
    sign(p, l, a, 4.5, -4.4, 6.4); board(p, b, 1, -8.3, 1.9, -2.6, 0.7); board(p, b, 2, 8.4, 1.9, -2.4, -0.7); p.art(3, 1.2, 1.2, -6.9, 3.9, -3.2); p.tube(0.05, 3.4, -6.9, 1.5, -3.26, STEEL); p.box(1.3, 1.3, 0.1, -6.9, 3.9, -3.27, DARK);
  },
  rampenlicht(p, l, a, b) {
    p.box(13.4, 0.5, 1.8, 0, -0.05, -5.2, WOOD); p.box(13.4, 0.05, 0.06, 0, 0.18, -4.28, b, { k: K.neon });
    const cloth = new PlaneGeometry(12, 5, 120, 1); { const q = cloth.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), up = q.getY(i) > 0 ? 0.6 : 1; q.setZ(i, Math.sin(x * 7.5) * 0.17 * up); } cloth.computeVertexNormals(); } p.put(cloth.translate(0, 2.7, -5.6), [0.34, 0.012, 0.03]);
    for (let i = 0; i < 9; i++) { p.put(new SphereGeometry(0.72, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.9, 0.35).translate(-5.4 + i * 1.35, 5.1, -5.3), [0.26, 0.012, 0.03]); p.box(0.05, 0.4, 0.05, -6.05 + i * 1.35, 4.95, -5.05, [0.7, 0.45, 0.12]); }
    for (const s of [-1, 1]) { p.box(0.7, 5.7, 0.8, s * 6.35, 2.55, -5.4, [0.62, 0.42, 0.12]); p.box(0.08, 5, 0.06, s * 6.35, 2.6, -4.97, b, { k: K.neon }); p.ball(0.4, s * 6.35, 5.7, -5.4, [0.7, 0.48, 0.14]); }
    p.box(13.4, 0.6, 0.8, 0, 5.5, -5.4, [0.62, 0.42, 0.12]); each(16, (i) => { p.ball(0.09, -6 + i * 0.8, 5.5, -4.95, b, { k: K.neon }); if (i < 14) p.ball(0.08, -5.6 + i * 0.86, 0.28, -4.4, [1, 0.9, 0.7], { k: K.neon }); });
    sign(p, l, a, 6.5, -5.4, 5.8, false); board(p, b, 1, -8.3, 1.9, -2.6, 0.7); board(p, b, 2, 8.3, 1.9, -2.6, -0.7); p.art(3, 1.5, 1.5, 0, 2.6, -5.2);
    l.put(new CylinderGeometry(0.12, 1.2, 6.4, 24, 1, true).translate(0, 3.2, 0), [1, 0.9, 0.62], { k: K.cone, m: M.spot });
  },
  gegenwind(p, l, a, b) {
    for (const [i, [x, z, h, r]] of ([[-5.6, -5, 5.6, 2], [0, -6.4, 7.2, 2.6], [5.6, -5, 6, 2.1]] as const).entries()) {
      p.tube(0.24, h + 0.5, x, h / 2 - 0.25, z, [0.75, 0.8, 0.82], {}, 0.12); p.box(0.34, 0.34, 0.8, x, h, z + 0.12, [0.75, 0.8, 0.82]); const hub: P3 = [x, h, z + 0.62]; p.ball(0.17, ...hub, a, { k: K.neon }); p.ball(0.06, x, h + 0.26, z - 0.2, [1, 0.1, 0.1], { k: K.neon });
      for (let k = 0; k < 3; k++) { const t = (k / 3) * Math.PI * 2 + i, turn = (g: BufferGeometry) => g.rotateZ(t).translate(...hub); p.put(turn(new BoxGeometry(0.2, r, 0.05).translate(0.06, r / 2 + 0.1, 0)), [0.82, 0.86, 0.88], { m: M.spin, hub }); p.put(turn(new BoxGeometry(0.22, 0.3, 0.06).translate(0.06, r - 0.1, 0)), a, { k: K.neon, m: M.spin, hub }); }
    }
    // hedges, and a wind sock with the forms it has caught
    for (const s of [-1, 1]) each(9, (i, r) => p.put(new IcosahedronGeometry(0.42 + r * 0.16, 1).scale(1, 0.85, 0.9).translate(s * (1.5 + i * 0.34), 0.32 + r * 0.12, -4.6 + (r - 0.5) * 0.3), [0.05, 0.2 + r * 0.08, 0.07]));
    p.tube(0.05, 4.2, -7.8, 1.9, -3.2, STEEL); for (let i = 0; i < 5; i++) p.put(new CylinderGeometry(0.26 - i * 0.03, 0.29 - i * 0.03, 0.42, 12, 1, true).rotateZ(-Math.PI / 2 - 0.12).translate(-7.5 + i * 0.41, 3.9 - i * 0.05, -3.2), i % 2 ? PAPER : [0.75, 0.12, 0.06]);
    sign(p, l, a, 3.4, -5.6); board(p, a, 1, -8.4, 1.6, -2.4, 0.7, 1.3); board(p, a, 2, 8.3, 1.9, -2.6, -0.7); p.art(3, 1.4, 1.4, 0, 1.6, -5.5); p.box(1.5, 1.5, 0.08, 0, 1.6, -5.56, DARK);
    each(34, (i, r) => l.put(new PlaneGeometry(1.1 + r, 0.05), b, { k: K.streak, m: M.wind, hub: [i * 0.83, 0.3 + ((i * 0.618) % 1) * 3.2, -2.2 + r * 3] })); each(9, (i, r) => l.put(new PlaneGeometry(0.26, 0.36).rotateZ(r * 3), [0.9, 0.9, 0.8], { k: K.streak, m: M.wind, hub: [i * 1.9, 0.5 + r * 2.6, -1.8 + ((i * 0.37) % 1)] }));
  },
  ladepark(p, l, a, b) {
    // a battery as high as a house entrance
    p.tube(1.15, 3, 0, 1.4, -5.6, [0.12, 0.14, 0.16], {}, 1.15, 24); p.tube(1.02, 2.5, 0, 1.45, -5.44, a, { k: K.fill }, 1.02, 24); p.tube(0.45, 0.3, 0, 3.05, -5.6, STEEL, {}, 0.45, 18); for (const y of [0.1, 2.85]) p.ring(1.17, 0.05, 0, y, -5.6, b, { k: K.neon }, [Math.PI / 2, 0, 0]);
    for (const x of [-6.2, -3.6, 3.6, 6.2]) {
      const z = Math.abs(x) > 5 ? -4.6 : -5.2; p.box(0.8, 2.2, 0.6, x, 0.9, z, [0.75, 0.8, 0.82]); p.box(0.62, 0.7, 0.03, x, 1.5, z + 0.31, [0.1, 0.5, 0.25], { k: K.fill }); p.box(0.84, 0.06, 0.64, x, 2.02, z, a, { k: K.neon }); p.ring(0.38, 0.035, x + 0.42, 0.9, z + 0.15, DARK, {}, [0, 1.2, 0], 16); p.box(0.1, 0.26, 0.12, x + 0.45, 1.3, z + 0.2, b, { k: K.neon });
    }
    // the roof that feeds it all, in theory also at night
    for (const s of [-1, 1]) { for (const x of [2.4, 7.4]) p.tube(0.07, 3.9, s * x, 1.8, -6, STEEL); for (let i = 0; i < 4; i++) { p.put(new BoxGeometry(1.24, 0.07, 1.9).rotateX(0.32).translate(s * (3 + i * 1.3), 3.9, -5.7), [0.03, 0.07, 0.24]); for (const q of [-0.3, 0.3]) p.put(new BoxGeometry(0.02, 0.08, 1.9).rotateX(0.32).translate(s * (3 + i * 1.3) + q, 3.905, -5.7), [0.2, 0.45, 0.9]); } p.put(new BoxGeometry(5.3, 0.05, 0.05).translate(s * 4.95, 3.58, -4.78), a, { k: K.neon }); }
    sign(p, l, a, 5.1, -5.9); board(p, b, 1, -8.4, 1.9, -2.4, 0.7); board(p, b, 2, 8.4, 1.9, -2.4, -0.7); p.art(3, 1, 1, 0, 1.5, -4.35);
    sparks(l, a, 26, 0.16);
  },
};
/** The solid things of an arena, and its light. */
export function shapesOf(i: number): { solid: BufferGeometry; light: BufferGeometry } {
  const p = new Parts(), l = new Parts(), [a, b] = HUES[i];
  MAKE[ARENAS[i].id](p, l, a, b);
  // what it is about turns over the empty stage, from far away
  l.art(1, 1.5, 1.5, 0, 2.6, 0, 0, { m: M.show }, K.icon); l.art(1, 1.5, 1.5, 0, 2.6, 0, Math.PI, { m: M.show }, K.icon);
  return { solid: p.done(), light: l.done() };
}
