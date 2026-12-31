import { type BufferGeometry, CylinderGeometry, Euler, Float32BufferAttribute, Matrix4, Quaternion, TorusGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CABINS, type Post } from '../../play/cabin';

export type Hue = readonly [number, number, number];
/** Leather, plastic, metal, and lines of light: what is brighter than 1 glows. */
const HIDE: readonly Hue[] = [[0.16, 0.12, 0.09], [0.13, 0.02, 0.035], [0.035, 0.04, 0.055], [0.05, 0.06, 0.08], [0.12, 0.075, 0.04], [0.03, 0.045, 0.075], [0.05, 0.07, 0.11], [0.3, 0.2, 0.12], [0.06, 0.06, 0.065], [0.1, 0.03, 0.09]];
export const TRIM: Hue = [0.03, 0.032, 0.04], SOFT: Hue = [0.052, 0.054, 0.066], METAL: Hue = [0.2, 0.2, 0.215], LINE: Hue = [0.15, 1.5, 2.2];

const at = new Vector3(), way = new Quaternion(), size = new Vector3(1, 1, 1), M = new Matrix4(), E = new Euler();
/** Gives a shape its colour, its turn in degrees and its place, and leaves out what two shapes do not have in common. */
export function put(g: BufferGeometry, hue: Hue, [x, y, z]: readonly [number, number, number], [a, b, c]: readonly [number, number, number] = [0, 0, 0]): BufferGeometry {
  const plain = g.index ? g.toNonIndexed() : g; if (plain !== g) g.dispose(); plain.deleteAttribute('uv'); plain.morphAttributes = {};
  plain.applyMatrix4(M.compose(at.set(x, y, z), way.setFromEuler(E.set((a * Math.PI) / 180, (b * Math.PI) / 180, (c * Math.PI) / 180)), size));
  const n = plain.attributes.position.count, colour = new Float32Array(n * 3); for (let i = 0; i < n; i++) colour.set(hue, i * 3);
  plain.setAttribute('color', new Float32BufferAttribute(colour, 3)); return plain;
}
export const box = (w: number, h: number, l: number, r = 0.02) => new RoundedBoxGeometry(w, h, l, 2, Math.min(r, w / 2.01, h / 2.01, l / 2.01));
export const whole = (parts: BufferGeometry[]): BufferGeometry => { const g = mergeGeometries(parts); for (const p of parts) p.dispose(); return g; };

/** Metres between the joint of the hips and what somebody sits on, and leans on. */
const UNDER = 0.105, BEHIND = 0.125;
/** A seat whose hips are at 0; the back stands upright and is leaned back by whoever places it. */
export const cushion = (hue: Hue): BufferGeometry[] => [put(box(0.5, 0.13, 0.5, 0.05), hue, [0, -UNDER - 0.065, 0.13], [-7, 0, 0]), ...[-1, 1].map((x) => put(box(0.09, 0.15, 0.46, 0.04), TRIM, [x * 0.235, -UNDER - 0.035, 0.12], [-7, 0, 0])), put(box(0.4, 0.14, 0.42, 0.03), TRIM, [0, -UNDER - 0.19, 0.1])];
export const rest = (hue: Hue, high = 0.56): BufferGeometry[] => [put(box(0.46, high, 0.11, 0.05), hue, [0, high / 2 - 0.08, -BEHIND - 0.055]), ...[-1, 1].map((x) => put(box(0.08, high * 0.78, 0.16, 0.04), TRIM, [x * 0.225, high / 2 - 0.1, -BEHIND - 0.03])),
  put(box(0.25, 0.16, 0.09, 0.04), hue, [0, high + 0.06, -BEHIND - 0.06]), ...[-1, 1].map((x) => put(new CylinderGeometry(0.007, 0.007, 0.1, 6), METAL, [x * 0.06, high - 0.05, -BEHIND - 0.06])), put(box(0.3, 0.012, 0.012, 0.005), LINE, [0, high - 0.13, -BEHIND + 0.004])];
/** How far a body goes to the side at a height and a place along it, and how far ahead at a height and a place across it: nothing of what is inside may stick out of the skin. */
class Hull {
  private readonly wide = new Float32Array(64 * 160); private readonly long = new Float32Array(64 * 64).fill(-9);
  private static readonly STEP = 0.08;
  constructor(shape: BufferGeometry) {
    const p = shape.attributes.position, { index } = shape, n = index ? index.count : p.count, v = [0, 1, 2].map(() => new Vector3()), q = new Vector3();
    for (let i = 0; i < n; i += 3) {
      v.forEach((o, k) => o.fromBufferAttribute(p, index ? index.getX(i + k) : i + k));
      const m = Math.min(160, Math.ceil(Math.max(v[0].distanceTo(v[1]), v[1].distanceTo(v[2]), v[2].distanceTo(v[0])) / 0.05));
      for (let a = 0; a <= m; a++) for (let b = 0; a + b <= m; b++) { q.copy(v[0]).multiplyScalar(1 - (a + b) / m).addScaledVector(v[1], a / m).addScaledVector(v[2], b / m); const w = this.side(q.y, q.z), l = this.ahead(q.y, q.x); this.wide[w] = Math.max(this.wide[w], Math.abs(q.x)); this.long[l] = Math.max(this.long[l], q.z); }
    }
  }
  private high(y: number) { return Math.min(63, Math.max(0, Math.round(y / Hull.STEP))); }
  private side(y: number, z: number) { return this.high(y) * 160 + Math.min(159, Math.max(0, Math.round(z / Hull.STEP) + 80)); }
  private ahead(y: number, x: number) { return this.high(y) * 64 + Math.min(63, Math.max(0, Math.round(x / Hull.STEP) + 32)); }
  /** Pulls in whatever of a shape would stick out. */
  fit(g: BufferGeometry): BufferGeometry {
    const p = g.attributes.position, gap = 0.05;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i); const x = p.getX(i); let z = p.getZ(i); const l = this.long[this.ahead(y, x)] - gap; if (z > l && z - l < 0.5 /* further back it is not the front any more, but a wall behind the seats */) p.setZ(i, (z = l));
      const w = this.wide[this.side(y, z)] - gap; if (w > 0.1 && Math.abs(x) > w) p.setX(i, Math.sign(x) * w);
    }
    return g;
  }
}

/** What can be seen of a car from where its driver sits, in the space of the car. The seat of the driver, the wheel and the screen are pieces of their own. */
export interface Room { still: BufferGeometry; /** what hangs on the door of the driver; the one on the right, where somebody sits, is the same in a mirror */ door: BufferGeometry; /** its hips are at 0 */ seat: BufferGeometry; back: BufferGeometry; /** its middle is at 0, its upper edge at +y */ wheel: BufferGeometry; /** the instruments behind the wheel: middle, width, height and degrees they lean */ screen: readonly [x: number, y: number, z: number, w: number, h: number, tilt: number] }
export function room(kind: number, shape: BufferGeometry, { hip, back, wheel, r, tilt, gas, rest: idle }: Post): Room {
  const [front, end, floor, roof, half, , behind, side] = CABINS[kind], hue = HIDE[kind], parts: BufferGeometry[] = [], high = Math.min(roof - 0.45, wheel[1] + 0.06), deep = Math.max(0.24, front - wheel[2] - 0.12), mid = front - deep / 2, x = side;
  // floor, and the wall before the feet
  parts.push(put(box(half * 2, 0.05, front - end, 0.01), TRIM, [0, floor - 0.03, (front + end) / 2]), put(box(half * 1.6, 0.55, 0.04, 0.01), TRIM, [0, floor + 0.27, front + 0.02]));
  // the board: a soft top over a darker body, with a hood over the instruments
  parts.push(put(box(half * 2, 0.09, deep, 0.035), SOFT, [0, high, mid], [4, 0, 0]), put(box(half * 2, 0.16, deep * 0.72, 0.04), TRIM, [0, high - 0.11, mid + deep * 0.1]), put(box(half * 2 - 0.1, 0.008, 0.012, 0.004), LINE, [0, high - 0.055, mid - deep / 2 + 0.03]));
  parts.push(put(box(0.36, 0.035, 0.2, 0.015), SOFT, [x, wheel[1] + 0.105, wheel[2] + 0.17], [6, 0, 0]), ...[-1, 1].map((s) => put(box(0.03, 0.12, 0.18, 0.012), SOFT, [x + s * 0.17, wheel[1] + 0.045, wheel[2] + 0.18])));
  // vents
  for (const u of x ? [-half + 0.14, -0.15, 0.03, half - 0.12] : [-half + 0.1, half - 0.1]) parts.push(put(box(0.13, 0.055, 0.02, 0.008), METAL, [u, high - 0.09, mid - deep * 0.36 + deep * 0.1]), ...[-0.014, 0.004, 0.02].map((v) => put(box(0.115, 0.006, 0.03, 0.002), TRIM, [u, high - 0.092 + v, mid - deep * 0.37 + deep * 0.1])));
  // the column of the wheel, and two levers on it
  const l = front - wheel[2]; parts.push(put(new CylinderGeometry(0.035, 0.045, l, 10), TRIM, [x, wheel[1] - (l / 2) * Math.sin((tilt * Math.PI) / 180), wheel[2] + l / 2], [90 + tilt, 0, 0]), ...[-1, 1].map((s) => put(new CylinderGeometry(0.007, 0.009, 0.15, 6), METAL, [x + s * 0.1, wheel[1] - 0.03, wheel[2] + 0.07], [0, 0, 90 + s * 12])));
  // pedals: gas, brake, and a rest for the left foot
  for (const [u, w, h] of [[gas[0], 0.05, 0.15], [gas[0] + 0.13, 0.085, 0.075]] as const) parts.push(put(box(w, h, 0.02, 0.006), METAL, [u, gas[1] + 0.03, gas[2] + 0.17], [-32, 0, 0]), put(box(0.014, 0.2, 0.014, 0.004), TRIM, [u, gas[1] + 0.14, gas[2] + 0.23], [-20, 0, 0]));
  parts.push(put(box(0.09, 0.22, 0.03, 0.01), TRIM, [idle[0], idle[1] + 0.02, idle[2] + 0.17], [-40, 0, 0]));
  // the other seats
  const seats: [number, number][] = [...(x ? [[-x, hip[2]] as [number, number]] : []), ...(behind ? (x ? [[-x, behind], [x, behind]] as [number, number][] : [[0, behind] as [number, number]]) : [])];
  for (const [u, z] of seats) for (const g of [...cushion(hue), ...rest(hue).map((p) => p.rotateX((-back * Math.PI) / 180))]) parts.push(g.translate(u, hip[1], z));
  if (x) {
    // between the seats: a console with the lever of the gears, the handbrake, a screen of its own and a cup of coffee
    const from = hip[2] - 0.32, to = mid - deep * 0.2, y = hip[1] + 0.02; parts.push(put(box(Math.min(0.2, x * 2 - 0.5 > 0.1 ? 0.2 : 0.15), y - floor, to - from, 0.03), SOFT, [0, (y + floor) / 2, (from + to) / 2]));
    parts.push(put(new CylinderGeometry(0.009, 0.012, 0.13, 8), METAL, [0, y + 0.06, hip[2] + 0.36], [-8, 0, 0]), put(box(0.045, 0.06, 0.05, 0.02), TRIM, [0, y + 0.14, hip[2] + 0.35]), put(box(0.07, 0.012, 0.1, 0.005), METAL, [0, y + 0.004, hip[2] + 0.37]));
    parts.push(put(box(0.028, 0.03, 0.2, 0.012), TRIM, [0.045, y + 0.06, hip[2] + 0.08], [-16, 0, 0]), put(new CylinderGeometry(0.034, 0.028, 0.1, 12), [0.42, 0.4, 0.36], [-0.03, y + 0.045, hip[2] + 0.2]), put(new CylinderGeometry(0.036, 0.036, 0.012, 12), TRIM, [-0.03, y + 0.1, hip[2] + 0.2]));
  }
  // doors: those beside a seat can be opened and are a piece of their own; a rest for the arm, a handle, a bag for papers, a line of light below the window
  const door: BufferGeometry[] = []; for (const s of [-1, 1]) { const w = s * (half - 0.03), z = hip[2] + 0.22, y = hip[1] + 0.11; if (s < 0 && x) continue; (s > 0 ? door : parts).push(put(box(0.06, 0.05, 0.42, 0.02), SOFT, [w, y, z]), put(box(0.02, 0.025, 0.11, 0.008), METAL, [w - s * 0.02, y + 0.09, z + 0.2]), put(box(0.05, 0.1, 0.5, 0.02), TRIM, [w, floor + 0.12, z + 0.02]), put(box(0.01, 0.01, Math.min(1.1, front - end - 0.3), 0.004), LINE, [w - s * 0.005, y + (roof > 1.7 ? 0.04 : 0.15), z + 0.02])); }
  // the mirror below the roof
  parts.push(put(box(0.23, 0.065, 0.025, 0.012), TRIM, [0, roof - 0.13, wheel[2] + 0.22], [0, x ? 14 : 0, 0]), put(new CylinderGeometry(0.008, 0.008, 0.1, 6), TRIM, [0, roof - 0.07, wheel[2] + 0.24]));
  const turning = [put(new TorusGeometry(r, 0.0165, 10, 40), TRIM, [0, 0, 0]), put(new CylinderGeometry(0.055, 0.05, 0.045, 16), SOFT, [0, 0, 0.012], [90, 0, 0]), put(new CylinderGeometry(0.032, 0.032, 0.24, 10), TRIM, [0, 0, 0.14], [90, 0, 0]), put(box(0.03, 0.018, 0.01, 0.003), LINE, [0, r, -0.012]), ...[90, 215, 325].map((a) => put(box(r - 0.02, 0.032, 0.016, 0.006), METAL, [Math.sin((a * Math.PI) / 180) * r * 0.52, Math.cos((a * Math.PI) / 180) * r * 0.52, 0.006], [0, 0, 90 - a]))];
  turning.push(put(box(r - 0.02, 0.032, 0.016, 0.006), METAL, [-r * 0.52, 0, 0.006]));
  const hull = new Hull(shape); return { still: hull.fit(whole(parts)), door: hull.fit(whole(door)), seat: whole(cushion(hue)), back: whole(rest(hue)), wheel: whole(turning), screen: [x, wheel[1] + 0.035, wheel[2] + 0.1, 0.29, 0.1, 28] };
}
