import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { uStill } from './shared';

/**
 * How the taxi comes out of the robot, plate by plate. Nothing here remembers anything: how far the change is says where every plate is, so the other players see the same with the one number
 * they are told, and the way back is the same backwards.
 */
type V3 = readonly [x: number, y: number, z: number];
export interface Move {
  /** when it sets out and how long it takes, as shares of the whole change */
  at: number; takes: number;
  /** around what it unfolds, from -1 to 1 in its own box, and how it lies before that, in degrees */
  hinge?: V3; turn?: V3;
  /** metres from its place where it comes from, and its size there */
  from?: V3; small?: number;
  /** the way in which it appears; what slides out of its neighbour shows its tip first */
  grow: V3;
  /** the last centimetres, with which it snaps home */
  snap?: V3;
}
/** Seconds of the change forwards and back, see guide/Taxi.ts. */
export const SECONDS = { there: 3.2, back: 2.4 } as const;
const LEFT: Readonly<Record<string, Move>> = {
  // on the left side; what ends in L is there on the right as well, the other way round
  floorM: { at: 0, takes: 0.15, small: 0.3, from: [0, 0.35, 0], grow: [0, 1, 0] },
  floorF: { at: 0.12, takes: 0.14, from: [0, 0, -1.35], grow: [0, 0, -1], snap: [0, -0.03, 0] },
  floorB: { at: 0.15, takes: 0.14, from: [0, 0, 1.3], grow: [0, 0, 1], snap: [0, -0.03, 0] },
  dash: { at: 0.2, takes: 0.15, hinge: [0, -1, -1], turn: [-75, 0, 0], small: 0.5, from: [0, -0.15, -0.5], grow: [0, 1, 0] },
  seatFL: { at: 0.24, takes: 0.14, hinge: [0, -1, -1], turn: [-70, 0, 0], small: 0.6, grow: [0, 1, 0] },
  seatBL: { at: 0.28, takes: 0.14, hinge: [0, -1, -1], turn: [-70, 0, 0], small: 0.6, grow: [0, 1, 0] },
  cage: { at: 0.27, takes: 0.2, hinge: [0, -1, 0], from: [0, -0.25, 0], grow: [0, 1, 0] },
  sillL: { at: 0.32, takes: 0.12, hinge: [-1, -1, 0], turn: [0, 0, 95], from: [-0.15, 0, 0], grow: [0, 1, 0], snap: [0.05, 0, 0] },
  heelL: { at: 0.35, takes: 0.12, hinge: [0, -1, 1], turn: [95, 0, 0], grow: [0, 1, 0], snap: [0, 0, -0.05] },
  chinL: { at: 0.37, takes: 0.12, hinge: [0, -1, -1], turn: [-95, 0, 0], grow: [0, 1, 0], snap: [0, 0, 0.05] },
  tailM: { at: 0.39, takes: 0.16, from: [0, -0.05, 0.95], grow: [0, 0, 1], snap: [0, 0, -0.05] },
  noseM: { at: 0.42, takes: 0.14, from: [0, 0, -0.6], grow: [0, 0, -1], snap: [0, 0, 0.05] },
  tailL: { at: 0.45, takes: 0.15, hinge: [-1, 0, 0], turn: [0, 110, 0], grow: [1, 0, 0], snap: [0.05, 0, 0] },
  noseL: { at: 0.48, takes: 0.15, hinge: [-1, 0, 0], turn: [0, -110, 0], grow: [1, 0, 0], snap: [0.05, 0, 0] },
  hipL: { at: 0.5, takes: 0.14, hinge: [1, -1, 0], turn: [0, 0, 95], grow: [0, 1, 0], snap: [0.05, 0, 0] },
  postFL: { at: 0.52, takes: 0.14, hinge: [-1, -1, 0], turn: [0, 0, 95], grow: [0, 1, 0], snap: [0.05, 0, 0] },
  hoodM: { at: 0.55, takes: 0.13, hinge: [0, 0, 1], turn: [165, 0, 0], grow: [0, 0, -1], snap: [0, 0.04, 0] },
  hoodL: { at: 0.57, takes: 0.13, hinge: [0, 0, 1], turn: [160, 0, 0], grow: [0, 0, -1], snap: [0, 0.04, 0] },
  doorL: { at: 0.6, takes: 0.17, hinge: [1, 0, 1], turn: [80, 0, 0], from: [0.18, 0, 0], grow: [0, 0, -1], snap: [0.06, 0, 0] },
  postBL: { at: 0.66, takes: 0.1, from: [0, 0, 0.7], grow: [0, 0, 1] },
  roofB: { at: 0.69, takes: 0.1, from: [0, 0.35, 0], grow: [0, 0, 1], snap: [0, 0.03, 0] },
  roofF: { at: 0.73, takes: 0.1, from: [0, 0, -0.37], grow: [0, 0, -1] },
  screen: { at: 0.77, takes: 0.13, from: [0, 0.34, -1.5], grow: [0, 0, -1], snap: [0, 0.03, 0] },
  hatch: { at: 0.79, takes: 0.13, from: [0, 0.19, 1.15], grow: [0, 0, 1], snap: [0, 0.03, 0] },
  sign: { at: 0.89, takes: 0.07, from: [0, -0.08, 0], grow: [0, 1, 0] },
};
const WHEEL = { at: [0.08, 0.12, 0.14, 0.1], takes: 0.26 } as const;
const over = ([x, y, z]: V3): V3 => [-x, y, z], about = ([x, y, z]: V3): V3 => [x, -y, -z];
/** How a plate moves; what is on the right sets out a moment later than its twin. */
export function moveOf(name: string): Move {
  const own = LEFT[name]; if (own) return own; const m = LEFT[name.replace(/R$/, 'L')]; if (!m) throw new Error(`Platte ohne Bewegung: ${name}`);
  return { ...m, at: m.at + 0.02, grow: over(m.grow), hinge: m.hinge && over(m.hinge), turn: m.turn && about(m.turn), from: m.from && over(m.from), snap: m.snap && over(m.snap) };
}
export const growOf = (name: string): V3 => (name === 'wheel' ? [0, 0, 0] : moveOf(name).grow);

const hold = (v: number) => Math.max(0, Math.min(1, v)), soft = (v: number) => { const k = hold(v); return k * k * (3 - 2 * k); };
/** Out quickly, and it settles; over the end by a hair and back, as metal does. */
const glide = (v: number) => 1 - (1 - hold(v)) ** 3, swing = (v: number) => { const k = hold(v); return k < 1 ? soft(k) + 0.035 * Math.sin(k * Math.PI) * k * k : 1; };
const RAD = Math.PI / 180;

/** What moves the car as a whole. */
export interface Stand { x: number; y: number; z: number; yaw: number; pitch: number; bank: number; morph: number; /** 1: in the air, and its wheels lie flat and blow */ lift: number; /** how far its doors are open, left and right */ doors: readonly [number, number]; /** how far the blades in its wheels have turned */ spin: number; /** -1 on the way back */ way: number }
/** Numbers that every part has: three rows of a matrix, then how much of it is there, how bright it flashes as it snaps home, how far it is, and the seconds since it has. */
export const PART = 16;
export interface Rig { parts: readonly string[]; /** writes where all parts are to `out`, from `from` on */ pose(s: Stand, out: Float32Array, from: number): void }
export function rigOf(parts: readonly string[], boxOf: (name: string) => readonly [readonly number[], readonly number[]], axles: { x: number; y: number; front: number; back: number }): Rig {
  const all = parts.map((name) => {
    const wheel = /^wheel([FB])([LR])$/.exec(name); if (name === 'car') return { name, m: null, hinge: new Vector3() };
    if (wheel) { const left = wheel[2] === 'L', front = wheel[1] === 'F'; return { name, m: null, wheel: { side: left ? 1 : -1, front: front ? 1 : -1, at: WHEEL.at[(front ? 0 : 2) + (left ? 0 : 1)] }, hinge: new Vector3(left ? axles.x : -axles.x, axles.y, front ? axles.front : axles.back) }; }
    const m = moveOf(name), [low, high] = boxOf(name), h = m.hinge ?? [0, 0, 0]; return { name, m, hinge: new Vector3(...h.map((v, c) => (low[c] + high[c]) / 2 + ((high[c] - low[c]) / 2) * v)) };
  });
  const car = new Matrix4(), one = new Matrix4(), back = new Matrix4(), at = new Vector3(), q = new Quaternion(), size = new Vector3(), lie = new Euler();
  const write = (out: Float32Array, o: number, m: Matrix4, there: number, flash: number, far: number, since: number) => { const e = m.elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[o + r * 4 + c] = e[c * 4 + r]; out[o + 12] = there; out[o + 13] = flash; out[o + 14] = far; out[o + 15] = since; };
  return { parts, pose(s, out, from) {
    car.compose(at.set(s.x, s.y, s.z), q.setFromEuler(lie.set(s.pitch, s.yaw, s.bank, 'YXZ')), size.setScalar(1)); const seconds = s.way < 0 ? SECONDS.back : SECONDS.there, whole = s.morph >= 1;
    all.forEach(({ name, m, wheel, hinge }, i) => {
      const o = from + i * PART; if (!m && !wheel) { write(out, o, car, 1, 0, 1, -1); return; }
      const start = m?.at ?? wheel!.at, takes = m?.takes ?? WHEEL.takes, k = whole ? 1 : hold((s.morph - start) / takes), home = start + takes, since = whole ? -1 : (s.way < 0 ? home - s.morph : s.morph - home) * seconds, flash = since < 0 || uStill.value ? 0 : Math.exp(-since * 7);
      if (wheel) {
        // it rolls out of the robot lying flat, stands up where it belongs, and lies down again to fly
        const out_ = glide(k / 0.7), up = swing((k - 0.45) / 0.5), flat = Math.max(1 - up, s.lift), { side, front } = wheel, tuck = 0.12 * s.lift;
        at.set(hinge.x * (0.3 + 0.7 * out_) - side * tuck, hinge.y + (0.06 * s.lift - 0.12 * (1 - out_)), hinge.z * (0.22 + 0.78 * out_)); q.setFromEuler(lie.set(0, 0, -side * flat * Math.PI / 2, 'XYZ')); size.setScalar(0.5 + 0.5 * out_);
        one.compose(at, q, size); q.setFromAxisAngle(at.set(1, 0, 0), side * front * (1 - out_) * 5 + side * s.spin); one.multiply(back.makeRotationFromQuaternion(q));
        write(out, o, one.premultiply(car), Math.min(1, k * 5), flash, k, since); return;
      }
      const slide = glide(k / 0.82), fold = 1 - swing((k - 0.12) / 0.72), press = 1 - hold((k - 0.84) / 0.16) ** 2, t = m!.turn ?? [0, 0, 0], f = m!.from ?? [0, 0, 0], n = m!.snap ?? [0, 0, 0], open = name === 'doorL' ? s.doors[0] : name === 'doorR' ? s.doors[1] : 0;
      at.set(hinge.x + f[0] * (1 - slide) + n[0] * press + (open ? Math.sign(hinge.x) * 0.07 * open : 0), hinge.y + f[1] * (1 - slide) + n[1] * press, hinge.z + f[2] * (1 - slide) + n[2] * press);
      q.setFromEuler(lie.set((t[0] * fold + 62 * open) * RAD, t[1] * fold * RAD, (t[2] * fold + (open ? -Math.sign(hinge.x) * 9 * open : 0)) * RAD, 'XYZ')); size.setScalar(1 - (1 - (m!.small ?? 1)) * (1 - slide));
      one.compose(at, q, size).multiply(back.makeTranslation(-hinge.x, -hinge.y, -hinge.z)).premultiply(car);
      // what slides is there as far as it has come out; what unfolds grows while it does
      write(out, o, one, k >= 1 ? 1 : m!.turn || m!.small ? glide(k / 0.6) : slide, flash, k, since);
    });
  } };
}
