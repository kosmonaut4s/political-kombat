import { type BufferGeometry, CapsuleGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Path, Shape, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { JobKind } from '../guide/jobs';
import { part, type Rgb, whole } from './city/LifeShape';

// What floats in a checkpoint: about a metre high around its middle, and good to look at from both sides. The numbers behind a colour: how much it shines by itself, and whether it is metal.
const STEEL: Rgb = [0.78, 0.82, 0.9], DARK: Rgb = [0.055, 0.06, 0.09], GOLD: Rgb = [1, 0.66, 0.2], WHITE: Rgb = [0.92, 0.94, 1];
type P2 = readonly [number, number];
/** A form cut out of a thick plate, with round edges. */
function plate(shape: Shape, deep: number, edge = 0.025, curve = 20): BufferGeometry { return new ExtrudeGeometry(shape, { depth: Math.max(0.001, deep - 2 * edge), bevelThickness: edge, bevelSize: edge, bevelSegments: curve > 9 ? 3 : 2, curveSegments: curve }).translate(0, 0, -deep / 2 + edge); }
const form = (points: readonly P2[]): Shape => { const s = new Shape(); points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
const hole = (s: Shape, r: number, x = 0, y = 0): Shape => { s.holes.push(new Path().absarc(x, y, r, 0, Math.PI * 2, true)); return s; };
const disc = (r: number): Shape => new Shape().absarc(0, 0, r, 0, Math.PI * 2) as Shape;
const slab = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.03) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z);
/** A short rod across the thing, or one along it. */
const rod = (r: number, long: number, x = 0, y = 0, z = 0) => new CylinderGeometry(r, r, long, 24).rotateX(Math.PI / 2).translate(x, y, z);
const TAU = Math.PI * 2;

/** A cogwheel and the spanner that belongs to it. */
function repair(): BufferGeometry {
  const cog = new Shape(), n = 10, out = 0.42, root = 0.335;
  for (let i = 0; i < n; i++) [[-0.36, root], [-0.2, out], [0.2, out], [0.36, root]].forEach(([k, r], j) => { const a = ((i + k) / n) * TAU, x = Math.cos(a) * r, y = Math.sin(a) * r; if (i || j) cog.lineTo(x, y); else cog.moveTo(x, y); });
  cog.closePath(); hole(cog, 0.2);
  const key = new Shape(), W = 0.075, R = 0.155, L = 0.4, J = 0.062;
  key.moveTo(-W, -L + 0.12); key.lineTo(-W, L - 0.12); key.quadraticCurveTo(-W - 0.02, L - 0.09, -R, L - 0.03); key.lineTo(-R, L + 0.09); key.lineTo(-J - 0.02, L + 0.17); key.lineTo(-J, L + 0.02); key.lineTo(0, L - 0.02); key.lineTo(J, L + 0.02); key.lineTo(J + 0.02, L + 0.17); key.lineTo(R, L + 0.09); key.lineTo(R, L - 0.03); key.quadraticCurveTo(W + 0.02, L - 0.09, W, L - 0.12);
  key.lineTo(W, -L + 0.12); key.quadraticCurveTo(W + 0.05, -L + 0.08, W + 0.06, -L); key.absarc(0, -L, W + 0.06, 0, -Math.PI, true); key.quadraticCurveTo(-W - 0.05, -L + 0.08, -W, -L + 0.12); hole(key, 0.06, 0, -L);
  return whole([part(plate(cog, 0.15), GOLD, 0.05, 1), part(new TorusGeometry(0.245, 0.018, 10, 48).translate(0, 0, 0.078), GOLD, 1.7), part(new TorusGeometry(0.245, 0.018, 10, 48).translate(0, 0, -0.078), GOLD, 1.7), part(plate(key, 0.1, 0.022).translate(0, 0, 0.13).rotateZ(-0.72), STEEL, 0, 1)]);
}
/** A medal with a star, for what other players want done. */
function medal(): BufferGeometry {
  const star = (r: number) => form(Array.from({ length: 10 }, (_, i): P2 => { const a = Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? r * 0.45 : r; return [Math.cos(a) * k, Math.sin(a) * k]; }));
  return whole([part(plate(hole(disc(0.46), 0.385), 0.16), GOLD, 0.05, 1), part(rod(0.39, 0.06), DARK, 0, 1), part(plate(star(0.32), 0.17, 0.03), [1, 0.3, 0.78], 0.9, 0.6), part(new TorusGeometry(0.36, 0.012, 8, 56).translate(0, 0, 0.045), [1, 0.4, 0.85], 1.8), part(new TorusGeometry(0.36, 0.012, 8, 56).translate(0, 0, -0.045), [1, 0.4, 0.85], 1.8)]);
}
/** A gate somebody goes or drives through: pieces of armour around a tube of light, and signs that point inwards. */
export function gate(r: number, thick: number): BufferGeometry {
  const n = Math.max(12, Math.round(r * 9)), all: BufferGeometry[] = [part(new TorusGeometry(r, thick * 0.32, 10, 96), WHITE, 1.6)];
  for (let i = 0; i < n; i++) {
    const s = new Shape(), a = (0.36 / n) * TAU; s.absarc(0, 0, r + thick, -a, a, false); s.absarc(0, 0, r + thick * 0.35, a, -a, true); s.closePath(); all.push(part(plate(s, thick * 2.2, thick * 0.16, 5).rotateZ((i / n) * TAU), DARK, 0, 1));
    if (i % 3 === 0) { const k = thick * 1.5; all.push(part(plate(form([[-k, 0], [0, k * 0.75], [k, 0], [k, -k * 0.55], [0, k * 0.2], [-k, -k * 0.55]]), thick * 0.7, thick * 0.1).rotateZ(Math.PI).translate(0, r + thick * 2.4, 0).rotateZ((i / n) * TAU), WHITE, 1.3)); }
  }
  return whole(all);
}

/** What stands for each kind of job. */
const KINDS: Readonly<Record<JobKind, () => BufferGeometry>> = {
  parcel: () => whole([
    part(slab(0.72, 0.56, 0.6, 0, 0, 0, 0.04), [0.62, 0.4, 0.2], 0.12), part(slab(0.1, 0.572, 0.612, 0, 0, 0, 0.02), GOLD, 1.1), part(slab(0.732, 0.09, 0.612, 0, 0.06, 0, 0.02), GOLD, 1.1),
    ...[1, -1].flatMap((s) => [part(slab(0.24, 0.15, 0.012, 0.2 * s, -0.14, 0.303 * s, 0.005), WHITE, 0.45), ...[0, 1, 2].map((i) => part(slab(0.17, 0.014, 0.006, 0.2 * s, -0.1 - i * 0.035, 0.311 * s, 0.003), DARK))]),
  ]),
  sign: () => whole([
    part(slab(0.6, 0.8, 0.05, 0, 0, 0), [0.16, 0.42, 0.34], 0.1, 1), ...[1, -1].flatMap((s) => [part(slab(0.5, 0.66, 0.012, 0, -0.03, 0.03 * s, 0.005), WHITE, 0.6), ...[0, 1, 2, 3].map((i) => part(slab(i === 3 ? 0.2 : 0.38, 0.026, 0.008, i === 3 ? -0.09 * s : 0, 0.16 - i * 0.1, 0.038 * s, 0.003), [0.12, 0.3, 0.42]))]),
    part(slab(0.26, 0.1, 0.1, 0, 0.4, 0, 0.03), STEEL, 0, 1), part(new CapsuleGeometry(0.026, 0.42, 6, 16).rotateZ(-0.7).translate(0.2, -0.2, 0.1), GOLD, 0.6, 1),
  ]),
  race: () => whole([
    part(plate(hole(disc(0.38), 0.3), 0.15), STEEL, 0, 1), part(rod(0.31, 0.05), DARK, 0, 1), part(slab(0.09, 0.13, 0.09, 0, 0.44, 0), STEEL, 0, 1), part(slab(0.2, 0.06, 0.12, 0, 0.51, 0), [0.13, 0.9, 1], 0.9, 1),
    ...[1, -1].flatMap((s) => [...Array.from({ length: 12 }, (_, i) => part(slab(0.018, i % 3 ? 0.035 : 0.07, 0.012, 0, 0.245, 0.032 * s, 0.004).rotateZ((i / 12) * TAU), WHITE, 1.3)), part(slab(0.026, 0.22, 0.014, 0, 0.08, 0.045 * s, 0.006).rotateZ(-0.9), [0.13, 0.9, 1], 2), part(slab(0.026, 0.15, 0.014, 0, 0.05, 0.045 * s, 0.006).rotateZ(1.4), WHITE, 1.4), part(rod(0.035, 0.03, 0, 0, 0.045 * s), STEEL, 0, 1)]),
  ]),
  lost: () => whole([part(new TorusGeometry(0.27, 0.05, 16, 56).translate(-0.08, 0.1, 0), GOLD, 0, 1), part(rod(0.25, 0.02, -0.08, 0.1), [0.3, 0.75, 1], 0.55, 0.6), part(new CapsuleGeometry(0.055, 0.32, 8, 20).rotateZ(0.785).translate(0.27, -0.25, 0), DARK, 0, 1), part(new CylinderGeometry(0.066, 0.066, 0.05, 24).rotateZ(0.785).translate(0.15, -0.13, 0), GOLD, 0.8, 1)]),
  photo: () => whole([part(slab(0.8, 0.5, 0.22, 0, -0.03, 0, 0.06), DARK, 0, 1), part(slab(0.8, 0.09, 0.225, 0, 0.12, 0, 0.03), STEEL, 0, 1), part(slab(0.28, 0.12, 0.18, 0, 0.26, 0), DARK, 0, 1), part(slab(0.1, 0.05, 0.1, -0.29, 0.23, 0), [1, 0.25, 0.3], 1, 1), ...[1, -1].flatMap((s) => [part(new TorusGeometry(0.18, 0.035, 14, 48).translate(0, -0.04, 0.13 * s), STEEL, 0, 1), part(new SphereGeometry(0.17, 28, 16).scale(1, 1, 0.45).translate(0, -0.04, 0.1 * s), [0.1, 0.35, 0.6], 0.5, 1), part(slab(0.18, 0.06, 0.02, 0, 0.265, 0.09 * s, 0.01), WHITE, 2)])]),
  rally: () => whole([part(new TorusGeometry(0.38, 0.055, 16, 64), DARK, 0, 1), part(new TorusGeometry(0.38, 0.018, 8, 64).translate(0, 0, 0.05), [1, 0.5, 0.1], 1.6), part(new TorusGeometry(0.38, 0.018, 8, 64).translate(0, 0, -0.05), [1, 0.5, 0.1], 1.6), part(plate(disc(0.12), 0.1), STEEL, 0, 1), part(rod(0.06, 0.13), [1, 0.5, 0.1], 1.2), ...[0, 1, 2].map((i) => part(slab(0.1, 0.27, 0.05, 0, 0.23, 0, 0.02).rotateZ(Math.PI / 2 + (i - 1) * 1.65 + (i === 1 ? Math.PI / 2 : 0)), STEEL, 0, 1))]),
  taxi: () => whole([part(plate(form([[-0.44, -0.16], [0.44, -0.16], [0.33, 0.2], [-0.33, 0.2]]), 0.24, 0.05), [1, 0.78, 0.12], 0.75, 0.3), part(slab(0.98, 0.09, 0.32, 0, -0.24, 0), DARK, 0, 1), ...[1, -1].flatMap((s) => Array.from({ length: 16 }, (_, i) => part(slab(0.076, 0.076, 0.012, -0.3 + (i % 8) * 0.0855, -0.05 + (i >> 3) * 0.0855, 0.122 * s, 0.004), (i + (i >> 3)) % 2 ? DARK : WHITE, (i + (i >> 3)) % 2 ? 0 : 0.9)))]),
  drift: () => whole([part(new TorusGeometry(0.33, 0.13, 20, 64).scale(1, 1, 1.15), DARK, 0, 0.35), ...Array.from({ length: 26 }, (_, i) => part(slab(0.045, 0.045, 0.2, 0, 0.452, 0, 0.012).rotateZ((i / 26) * TAU), DARK, 0, 0.35)), part(new TorusGeometry(0.2, 0.022, 10, 56).translate(0, 0, 0.09), [1, 0.31, 0.68], 1.8), part(new TorusGeometry(0.2, 0.022, 10, 56).translate(0, 0, -0.09), [1, 0.31, 0.68], 1.8), ...[0, 1, 2, 3, 4].map((i) => part(slab(0.06, 0.2, 0.12, 0, 0.11, 0, 0.02).rotateZ((i / 5) * TAU), STEEL, 0, 1)), part(rod(0.05, 0.16), STEEL, 0, 1)]),
  drone: () => whole([part(new SphereGeometry(0.17, 28, 18).scale(1.25, 0.6, 1), DARK, 0, 1), part(new SphereGeometry(0.07, 20, 14).translate(0, -0.04, 0.15), [0.3, 0.8, 1], 1.8), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].flatMap(([a, b]) => [part(new CapsuleGeometry(0.024, 0.36, 5, 12).rotateX(Math.PI / 2).rotateY(Math.atan2(a, b)).translate(a * 0.2, 0.03, b * 0.2), STEEL, 0, 1), part(new TorusGeometry(0.17, 0.016, 8, 40).rotateX(Math.PI / 2).translate(a * 0.34, 0.09, b * 0.34), [0.56, 0.85, 1], 1.5), part(slab(0.31, 0.01, 0.035, a * 0.34, 0.09, b * 0.34, 0.004), STEEL, 0.2, 1)])]),
  clues: () => { const s = new Shape(); s.moveTo(-0.25, 0.2); s.absarc(0, 0.2, 0.25, Math.PI, -Math.PI * 0.28, true); s.quadraticCurveTo(0.065, -0.03, 0.065, -0.14); s.lineTo(-0.065, -0.14); s.quadraticCurveTo(-0.065, 0.02, 0.065, 0.1); s.absarc(0, 0.2, 0.12, -Math.PI * 0.3, Math.PI, false); s.closePath(); return whole([part(plate(s, 0.16, 0.03), GOLD, 0.35, 1), part(new SphereGeometry(0.095, 24, 16).translate(0, -0.32, 0), GOLD, 1.2, 1), part(new TorusGeometry(0.5, 0.014, 8, 64), GOLD, 1.5)]); },
  // a speech bubble, thick and polished, and nothing in it
  speech: () => {
    const bubble = (k: number) => { const s = new Shape(), w = 0.46 * k, h = 0.33 * k, n = 48, from = -2.02, to = -1.55; for (let i = 0; i <= n; i++) { const a = to + (i / n) * (TAU - (to - from)), x = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.72 * w, y = 0.07 + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.72 * h; if (i) s.lineTo(x, y); else s.moveTo(x, y); } s.lineTo(-0.24 * k, -0.44 * k); s.closePath(); return s; }, rim = bubble(1); rim.holes.push(new Path(bubble(0.84).getPoints()));
    return whole([part(plate(rim, 0.2, 0.03), DARK, 0, 1), ...[1, -1].map((s) => { const line = bubble(0.95); line.holes.push(new Path(bubble(0.89).getPoints())); return part(plate(line, 0.02, 0.004).translate(0, 0, 0.1 * s), [0.13, 0.9, 1], 1.9); }), ...[-0.17, 0, 0.17].map((x) => part(new SphereGeometry(0.052, 24, 16).translate(x, 0.07, 0), [1, 0.31, 0.68], 1.6))]);
  },
  // the bell on the counter: whoever rings it is next
  hours: () => whole([part(new LatheGeometry([[0.34, -0.2], [0.37, -0.19], [0.36, -0.13], [0.34, -0.02], [0.28, 0.1], [0.18, 0.19], [0.07, 0.23], [0.001, 0.235]].map(([x, y]) => new Vector2(x, y)), 56), GOLD, 0.12, 1), part(new CylinderGeometry(0.43, 0.46, 0.07, 48).translate(0, -0.27, 0), DARK, 0, 1), part(new TorusGeometry(0.445, 0.016, 10, 72).rotateX(Math.PI / 2).translate(0, -0.25, 0), [0.13, 0.9, 1], 1.9), part(new CylinderGeometry(0.026, 0.026, 0.12, 20).translate(0, 0.28, 0), STEEL, 0, 1), part(new SphereGeometry(0.065, 24, 16).scale(1, 0.62, 1).translate(0, 0.35, 0), STEEL, 0, 1), ...[1, -1].flatMap((s) => [0.13, 0.2, 0.27].map((r) => part(new TorusGeometry(r, 0.014, 8, 24, 0.9).rotateZ(-0.45).translate(0.3, 0.2, 0).scale(s, 1, 1), [0.13, 0.9, 1], 1.5)))]),
  // three rings that hang in each other: nobody gets out alone
  deal: () => whole(([[0, 0.17, [1, 0.72, 0.2]], [-0.2, -0.15, [0.13, 0.9, 1]], [0.2, -0.15, [1, 0.31, 0.68]]] as const).flatMap(([x, y, c], i) => [part(new TorusGeometry(0.25, 0.055, 18, 64).rotateX(0.32).rotateY(i * 2.1).translate(x, y, 0), DARK, 0, 1), part(new TorusGeometry(0.25, 0.022, 10, 64).scale(1.14, 1.14, 1).rotateX(0.32).rotateY(i * 2.1).translate(x, y, 0), c, 1.9), part(new TorusGeometry(0.25, 0.022, 10, 64).scale(0.86, 0.86, 1).rotateX(0.32).rotateY(i * 2.1).translate(x, y, 0), c, 1.9)])),
};
export const jobThing = (kind: JobKind): BufferGeometry => KINDS[kind](), repairThing = repair, dutyThing = medal;
