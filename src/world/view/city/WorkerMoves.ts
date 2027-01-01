import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { type Trade, TRADE, type Worker } from '../../guide/workers';

/** How the working robots move. Nothing is kept but what a spring needs: where one is on its round says how far its wheels and its legs have got, so they never slide. */
type V3 = readonly [x: number, y: number, z: number];
/** Times the model for the real size, and metres of the model from its middle down to the ground. */
export const SCALE: Readonly<Record<Trade, number>> = { sweep: 0.95, lamp: 1.2, vote: 0.68, office: 0.72, demo: 0.95 };
export const FOOT: Readonly<Record<Trade, number>> = { sweep: 0.6095, lamp: 0.946, vote: 0.949, office: 0.9535, demo: 0.954 };
/** What hangs on what, and around which point it turns, in metres of the model. What is not in here is the body. */
const wheels = (x: number, y: number, front: number, back: number): Record<string, Joint> => Object.fromEntries([['FL', x, front], ['FR', -x, front], ['BL', x, back], ['BR', -x, back]].map(([n, u, z]) => [`wheel${n}`, { on: 'body', at: [u, y, z] as V3 }]));
interface Joint { on: string; at: V3 }
export const JOINTS: Readonly<Record<Trade, Readonly<Record<string, Joint>>>> = {
  sweep: { ...wheels(0.33, -0.447, 0.293, -0.493), brushL: { on: 'body', at: [0.317, -0.5, 0.797] }, brushR: { on: 'body', at: [-0.317, -0.5, 0.797] } },
  lamp: { ...wheels(0.28, -0.826, 0.338, -0.415), turret: { on: 'body', at: [0, -0.58, -0.07] }, lower: { on: 'turret', at: [0, -0.38, 0.04] }, upper: { on: 'lower', at: [0, 0.19, -0.155] }, hand: { on: 'upper', at: [0, 0.08, 0.42] } },
  vote: {}, office: {},
  demo: { head: { on: 'body', at: [0, 0.675, -0.03] }, horn: { on: 'body', at: [-0.215, 0.7, -0.03] }, ...Object.fromEntries([1, -1].flatMap((s) => { const n = s > 0 ? 'L' : 'R'; return [[`arm${n}`, { on: 'body', at: [s * 0.215, 0.585, -0.045] }], [`fore${n}`, { on: `arm${n}`, at: [s * 0.311, 0.338, -0.065] }], [`hand${n}`, { on: `fore${n}`, at: [s * 0.394, 0.078, 0.02] }], [`thigh${n}`, { on: 'body', at: [s * 0.118, 0.03, 0.01] }], [`shin${n}`, { on: `thigh${n}`, at: [s * 0.165, -0.365, 0] }], [`foot${n}`, { on: `shin${n}`, at: [s * 0.212, -0.81, -0.05] }]]; })) },
};
const RADIUS = { sweep: 0.158, lamp: 0.12 } as const;
/** Two lengths of a leg, in metres of the model, metres of the street that one step with each foot covers, and the share of it that a foot stands. */
const THIGH = Math.hypot(0.395, 0.01), SHIN = Math.hypot(0.445, 0.05), STRIDE = 1.16, STAND = 0.6;
const hold = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), soft = (v: number) => { const k = hold(v); return k * k * (3 - 2 * k); };
/** Up in `a` seconds, stays, and down again in the last `b` before `all`. */
const while_ = (t: number, all: number, a: number, b: number) => soft(t / a) * soft((all - t) / b);

/** What is only remembered here: how far it leans, and what it has done until now. */
interface Lean { v: number; tip: number; tipV: number; bank: number; yaw: number; reach: number; walk: number; up: number; seen: number }
export type Turns = Map<string, [x: number, y: number, z: number]>;

/** Where the foot of a leg is, from its hip: metres of the model ahead and above the ground. `k`: how much it walks. */
export function step(phase: number, k: number): { ahead: number; high: number; tip: number } {
  const p = phase - Math.floor(phase), half = (STRIDE * STAND) / 2 / SCALE.demo;
  if (p < STAND) return { ahead: (half - (p / STAND) * half * 2) * k, high: 0, tip: 0.35 * soft((p / STAND - 0.8) * 5) * k };
  const q = (p - STAND) / (1 - STAND), s = q * q * (3 - 2 * q); return { ahead: (-half + s * half * 2) * k, high: 0.1 * Math.sin(Math.PI * q) * k, tip: (0.35 * (1 - soft(q * 2)) - 0.22 * soft(q * 2 - 1)) * k };
}
/** How far hip and knee bend so that the ankle is there: `down` and `ahead` from the hip. */
export function bend(down: number, ahead: number): { hip: number; knee: number } {
  const d = hold(Math.hypot(down, ahead), Math.abs(THIGH - SHIN) + 1e-3, THIGH + SHIN - 1e-4), a = Math.acos(hold((THIGH ** 2 + d * d - SHIN ** 2) / (2 * THIGH * d), -1, 1)), b = Math.acos(hold((THIGH ** 2 + SHIN ** 2 - d * d) / (2 * THIGH * SHIN), -1, 1));
  return { hip: Math.atan2(ahead, down) + a, knee: Math.PI - b };
}
/** In the model the leg is not quite straight: how hip and knee lie there, by the same measure. */
const REST = { hip: Math.atan2(-0.01, 0.395), shin: Math.atan2(-0.05, 0.445) };

/** The number that the office calls just now: it goes on all the time, and never to the one that somebody holds. */
export const callsOut = (w: Worker, time: number) => (w.calls || w.round.trade !== 'office' ? w.calls : 100 + ((Math.floor(time / 7) * 37 + w.n * 101) % 900));
/** Every part turned by so much, in radians. */
function turnsOf(w: Worker, l: Lean, time: number, still: boolean): { all: Turns; drop: number; tip: number; yaw: number } {
  const all: Turns = new Map(), { trade } = w.round, size = SCALE[trade], t = still ? 0 : time; let drop = 0, tip = 0, yaw = 0;
  if (trade === 'sweep' || trade === 'lamp') {
    const roll = w.s / (RADIUS[trade] * size), steer = hold(l.yaw * 0.9, -0.5, 0.5); for (const n of ['FL', 'FR', 'BL', 'BR']) all.set(`wheel${n}`, [roll, n[0] === 'F' ? steer : 0, 0]);
  }
  if (trade === 'sweep') { const fast = w.act && w.age < 9 ? 15 : 7.5; all.set('brushL', [0, still ? 0 : time * fast, 0]); all.set('brushR', [0, still ? 0 : -time * fast, 0]); tip = Math.sin(t * 23) * 0.0035 * hold(w.v * 2); drop = Math.sin(t * 31) * 0.002 * hold(w.v * 2); }
  else if (trade === 'lamp') {
    // folded while it drives; at a lamp it reaches up, and its hand goes over the glass
    const k = l.reach, rub = k * (still ? 0 : 1), turn = w.act && w.age < 3 ? soft(w.age / 3) * Math.PI * 2 : 0;
    all.set('turret', [0, turn + w.eye * 0.5 * (1 - k) + Math.sin(t * 1.7) * 0.16 * rub, 0]); all.set('lower', [-0.32 * (1 - k) + 0.3 * k + Math.sin(t * 2.3) * 0.03 * rub, 0, 0]); all.set('upper', [0.42 * (1 - k) - 1.32 * k + Math.sin(t * 2.3 + 1) * 0.05 * rub, 0, 0]); all.set('hand', [0.5 * (1 - k) - 0.5 * k + Math.sin(t * 5.2) * 0.3 * rub, 0, Math.cos(t * 5.2) * 0.3 * rub]);
  } else if (trade === 'vote') { drop = -0.012 + Math.sin(t * 2.1 + w.n) * 0.006; yaw = w.act && w.age < 1.6 ? soft(w.age / 1.6) * Math.PI * 2 : 0; if (w.act && w.age < 1.6) drop -= Math.sin((w.age / 1.6) * Math.PI) * 0.16; }
  else if (trade === 'office') { tip = 0.1 * while_(w.act ? w.age : 99, 3, 0.5, 0.8); yaw = w.mood * hold(w.eye, -0.9, 0.9) * (w.v < 0.05 ? 0.5 : 0); drop = Math.sin(t * 1.9 + w.n) * 0.004; }
  else {
    // it walks; where it stops it holds its sign up and shouts, and its fist goes along
    const walk = l.walk, phase = w.s / STRIDE, shouts = (w.stop >= 0 ? while_(w.since, w.since + w.left, 1, 1) : 0) * (1 - walk), calls = Math.max(shouts, w.act ? while_(w.age, 9, 0.6, 1) : 0), beat = t * 2.1, pump = calls * (0.5 + 0.5 * Math.sin(beat * Math.PI * 2));
    drop = 0.022 * walk + 0.014 * walk * Math.cos(phase * Math.PI * 4) + 0.012 * pump; yaw = Math.sin(phase * Math.PI * 2) * 0.09 * walk;
    for (const [n, off, s] of [['L', 0, 1], ['R', 0.5, -1]] as const) { const f = step(phase + off, walk), { hip, knee } = bend(THIGH + SHIN - 0.0035 - drop - f.high + Math.max(0, f.tip) * -0.06, f.ahead - 0.06), thigh = -(hip - REST.hip), shin = knee - REST.shin + REST.hip - 0.12; all.set(`thigh${n}`, [thigh, -yaw * 0.5, 0]); all.set(`shin${n}`, [shin, 0, 0]); all.set(`foot${n}`, [-(thigh + shin) + f.tip, 0, s * 0.02]); }
    const swing = Math.sin(phase * Math.PI * 2) * walk;
    // the left arm carries the sign, the right one swings or pumps
    all.set('armL', [-0.42 - 0.3 * pump, 0, 0.06]); all.set('foreL', [-1.5 - 0.1 * pump, 0, 0.2]); all.set('handL', [0.1, 0, 0]);
    all.set('armR', [0.42 * swing * (1 - calls) - (2.1 + 0.45 * pump) * calls, 0, -0.18 * calls]); all.set('foreR', [-0.28 - 0.22 * Math.max(0, -swing) - (0.95 - 0.75 * pump) * calls, 0, 0]); all.set('handR', [-0.15, 0, 0]);
    all.set('head', [-0.05 * calls + Math.sin(t * 0.9) * 0.03, hold(w.eye, -1.1, 1.1) * 0.8 - yaw, 0]); all.set('horn', [-0.08 - 0.05 * pump, 0, 0]); tip = 0.035 * walk;
  }
  return { all, drop: drop * size, tip, yaw };
}

/** Numbers that every part has: three rows of a matrix. Behind the parts stand the robot as a whole, turned only, and then twelve numbers about it. */
export const PART = 12, SELF = 12;
export const wide = (parts: number) => (parts + 1) * 3 + SELF / 4;
const root = new Matrix4(), body = new Matrix4(), one = new Matrix4(), go = new Matrix4(), at = new Vector3(), size = new Vector3(), q = new Quaternion(), lie = new Euler();
export class Poser {
  private readonly leans = new WeakMap<Worker, Lean>();
  /** Writes where all parts of one are, from `o` on. The parts of each trade come in the order of its file, every one behind what it hangs on. */
  write(w: Worker, parts: readonly string[], out: Float32Array, o: number, time: number, dt: number, still: boolean, slope: (x: number, z: number) => number) {
    const { trade } = w.round, k = SCALE[trade]; let l = this.leans.get(w); if (!l || time - l.seen > 1 || time < l.seen) this.leans.set(w, (l = { v: w.v, tip: 0, tipV: 0, bank: 0, yaw: 0, reach: 0, walk: 0, up: 0, seen: time }));
    const t = Math.min(0.05, dt), push = t > 0 ? hold((w.v - l.v) / t, -4, 4) : 0, pace = TRADE[trade].pace, ahead = w.course.place(w.s + 0.6).yaw - w.course.place(w.s - 0.2).yaw, ease = (r: number) => 1 - Math.exp(-r * t); l.v = w.v; l.seen = time;
    // it dips when it stops and leans back when it sets off
    l.tipV += ((-push * 0.02 - l.tip) * 190 - l.tipV * 12) * t; l.tip += l.tipV * t; l.yaw += ((w.v > 0.05 ? Math.atan2(Math.sin(ahead), Math.cos(ahead)) : 0) - l.yaw) * ease(4); l.bank += (-l.yaw * w.v * 0.05 - l.bank) * ease(5);
    const works = w.stop >= 0 ? while_(w.since - 1, w.since + w.left - 1, 1.8, 2) : 0, asked = w.act && w.age < 9 ? while_(w.age, 9, 1, 1.5) : 0; l.reach = trade === 'lamp' ? Math.max(works, asked) : 0; l.walk += (hold(w.v / (pace * 0.75)) - l.walk) * ease(7);
    const s = Math.sin(w.yaw), c = Math.cos(w.yaw), long = trade === 'sweep' ? 0.55 : trade === 'lamp' ? 0.45 : 0.3, up = trade === 'demo' ? 0 : Math.atan((slope(w.x + s * long, w.z + c * long) - slope(w.x - s * long, w.z - c * long)) / (2 * long)), side = trade === 'demo' ? 0 : Math.atan((slope(w.x + c * 0.3, w.z - s * 0.3) - slope(w.x - c * 0.3, w.z + s * 0.3)) / 0.6);
    const { all, drop, tip, yaw } = turnsOf(w, l, time, still);
    root.compose(at.set(w.x, w.y, w.z), q.setFromEuler(lie.set(-up, w.yaw + yaw, side, 'YXZ')), size.setScalar(1));
    body.copy(root).multiply(go.compose(at.set(0, FOOT[trade] * k - drop, 0), q.setFromEuler(lie.set(l.tip + tip, 0, l.bank, 'YXZ')), size.setScalar(k)));
    const done = new Map<string, Matrix4>([['body', body]]), put = (m: Matrix4, i: number) => { const e = m.elements; for (let r = 0; r < 3; r++) for (let n = 0; n < 4; n++) out[o + i * PART + r * 4 + n] = e[n * 4 + r]; };
    parts.forEach((name, i) => {
      if (name === 'body') { put(body, i); return; } const j = JOINTS[trade][name], r = all.get(name) ?? [0, 0, 0]; one.copy(done.get(j.on) ?? body).multiply(go.compose(at.set(...j.at), q.setFromEuler(lie.set(r[0], r[1], r[2], 'YXZ')), size.setScalar(1))).multiply(go.makeTranslation(-j.at[0], -j.at[1], -j.at[2])); done.set(name, one.clone()); put(one, i);
    });
    put(root, parts.length);
    out.set([w.act && w.age < 9 ? w.act : 0, w.age, w.mood, w.eye, w.stop >= 0 ? while_(w.since, w.since + w.left, 1.2, 1.2) : 0, l.reach, w.v, (w.n * 0.618) % 1, w.y, callsOut(w, time), w.n, w.held || w.theirs > 0 ? 1 : 0], o + (parts.length + 1) * PART);
  }
}
