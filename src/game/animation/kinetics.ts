/**
 * Turns the few poses a blow is drawn with into movement. A blow is not a row of pictures that fade into each other: the feet push,
 * the hips go first, the ribs follow, the shoulder, the fist arrives last and with the frame in which it hits, the head comes round
 * after it. The body goes on when the fist has stopped, the arm is back before the weight is, and the stance is found again from below.
 */
import { type Key, P, POSE_SIZE, type Pose } from './pose';

/** Move timing in frames: startup, active, recovery, total. */
export interface Timing { s: number; a: number; r: number; T: number }
export type Limb = 'lh' | 'rh' | 'lf' | 'rf' | 'hands';
/** What a drawn pose stands for. */
export type Beat = 'stance' | 'coil' | 'load' | 'hit' | 'on' | 'draw' | 'end';
export interface Drawn { f: number; pose: Pose; beat: Beat }

const span = (a: number, n: number) => Array.from({ length: n }, (_, i) => a + i);
const FEET = { l: span(P.lfX, 5), r: span(P.rfX, 5) }, HAND = { l: span(P.lhX, 4), r: span(P.rhX, 4) }, FIST = { l: span(P.lRoll, 3), r: span(P.rRoll, 3) }, GIRDLE = { l: [P.lsUp, P.lsFw], r: [P.rsUp, P.rsFw] };
const WEIGHT = [P.hipX, P.hipY, P.hipZ], HIPS = [P.hipP, P.hipYaw, P.hipR], SPINE = [P.spP, P.spYaw, P.spR], CHEST = [P.chP, P.chYaw, P.chR], HEAD = [P.hdP, P.hdYaw, P.hdR];

/** How early every channel is, 1 = as early as the feet, 0 = with the limb that strikes, and how far it is back when the limb is on its way home. */
interface Plan { early: Float32Array; home: Float32Array; limb: Set<number> }
const plans = new Map<Limb, Plan>();
function plan(limb: Limb): Plan {
  let p = plans.get(limb); if (p) return p;
  const early = new Float32Array(POSE_SIZE), home = new Float32Array(POSE_SIZE).fill(0.4), put = (list: number[], e: number, h: number) => { for (const i of list) { early[i] = e; home[i] = h; } };
  if (limb === 'lf' || limb === 'rf') { // the standing leg turns the hips, the knee goes ahead of the foot, the arms are the counterweight
    const k = limb === 'lf' ? 'l' : 'r', o = k === 'l' ? 'r' : 'l';
    put(WEIGHT, 0.8, 0.25); put(HIPS, 0.75, 0.3); put(SPINE, 0.4, 0.35); put(CHEST, 0.25, 0.35); put(HEAD, -0.25, 0.4);
    put(FEET[o], 1, 0.2); put([o === 'l' ? P.lKn : P.rKn], 0.8, 0.2); put(FEET[k], 0, 0.5); put([k === 'l' ? P.lKn : P.rKn], 0.5, 0.45);
    for (const s of ['l', 'r'] as const) { put(HAND[s], 0.15, 0.35); put(FIST[s], 0.1, 0.4); put(GIRDLE[s], 0.25, 0.4); }
    p = { early, home, limb: new Set(FEET[k]) };
  } else {
    put(WEIGHT, 1, 0.26); put(HIPS, 0.92, 0.46); put(SPINE, 0.6, 0.58); put(CHEST, 0.36, 0.64); put(HEAD, -0.4, 0.5);
    for (const s of ['l', 'r'] as const) {
      const hits = limb === 'hands' || limb[0] === s;
      put(FEET[s], 1, 0.15); put(HAND[s], hits ? 0 : 0.42, hits ? 0.66 : 0.42); put(FIST[s], hits ? -0.12 : 0.3, hits ? 0.7 : 0.5); put(GIRDLE[s], hits ? 0.18 : 0.4, hits ? 0.6 : 0.4);
    }
    put([P.lKn, P.rKn], 0.9, 0.2);
    p = { early, home, limb: new Set(limb === 'hands' ? [...HAND.l, ...HAND.r] : HAND[limb[0] as 'l' | 'r']) };
  }
  plans.set(limb, p); return p;
}

/** The limb a drawn blow strikes with: a foot in the air or far ahead, otherwise the hand that is further forward. */
export function limbOf(p: Pose): Limb {
  const l = p[P.lfY] + Math.max(0, p[P.lfZ] - 0.7), r = p[P.rfY] + Math.max(0, p[P.rfZ] - 0.7);
  if (Math.max(l, r) > 0.12 && Math.abs(l - r) > 0.08) return l > r ? 'lf' : 'rf';
  const d = p[P.lhZ] - p[P.rhZ];
  return Math.abs(d) < 0.12 && Math.max(p[P.lhZ], p[P.rhZ]) > 0.3 ? 'hands' : d > 0 ? 'lh' : 'rh';
}

/** How much of the shift in time a pose takes part in; the first and the last one stay where they are. */
const SHIFT: Record<Beat | 'back' | 'settle', number> = { stance: 0, coil: 0.55, load: 0.85, hit: 1, on: 0.85, draw: 0.3, back: 0.35, settle: 0.15, end: 0 };
/** Share of the way from the wind-up to the blow by which the body goes on after it. */
const GOES_ON = 0.13;
/** The stance is found again from below: metres the hips are lower and degrees the trunk is further down shortly before. */
const DIP: readonly (readonly [number, number])[] = [[P.hipY, -0.026], [P.spP, 3.5], [P.hipP, 1.5], [P.hdP, 2], [P.lhY, -0.016], [P.rhY, -0.02]];

const out: { f: number; pose: Pose; beat: Beat | 'back' | 'settle' }[] = [];

/** One pose per frame. `weight` 0..1: how much of its mass the body throws into the blow. */
export function bake(drawn: Drawn[], t: Timing, weight: number): Key[] {
  const hit = drawn.find((k) => k.beat === 'hit')!, coil = drawn.filter((k) => k.beat === 'coil' || k.beat === 'load').at(-1) ?? drawn[0], end = drawn.at(-1)!, limb = limbOf(hit.pose), { early, home, limb: strikes } = plan(limb);
  out.length = 0;
  let on = drawn.find((k) => k.beat === 'on');
  if (!on) { const pose = hit.pose.slice(); for (let i = 0; i < POSE_SIZE; i++) if (early[i] > 0.3 && !isFoot(i)) pose[i] += (hit.pose[i] - coil.pose[i]) * GOES_ON; on = { f: t.s + Math.max(2, t.a * 0.75), pose, beat: 'on' }; }
  const draw = drawn.find((k) => k.beat === 'draw');
  for (const k of drawn) if (k.beat !== 'on' && k.beat !== 'draw' && k.beat !== 'end') out.push(k);
  out.push(on);
  if (draw) out.push(draw);
  else { const pose = on.pose.slice(); for (let i = 0; i < POSE_SIZE; i++) pose[i] += (end.pose[i] - pose[i]) * home[i]; out.push({ f: t.s + t.a + t.r * 0.34, pose, beat: 'back' }); }
  const low = end.pose.slice(), k = 0.45 + 0.75 * weight; for (const [i, d] of DIP) low[i] += d * k;
  out.push({ f: t.s + t.a + t.r * 0.76, pose: low, beat: 'settle' }, end);

  const lead = Math.min(2.7, t.s * 0.21), n = out.length, x = new Float64Array(n), y = new Float64Array(n), into = new Float64Array(n), from = new Float64Array(n), h = out.findIndex((q) => q.beat === 'hit'), frames: Pose[] = Array.from({ length: t.T + 1 }, () => new Float32Array(POSE_SIZE));
  for (let c = 0; c < POSE_SIZE; c++) {
    for (let i = 0; i < n; i++) { x[i] = Math.max(i ? x[i - 1] + 0.35 : 0, out[i].f - lead * early[c] * SHIFT[out[i].beat]); y[i] = out[i].pose[c]; }
    slopes(x, y, into, from, strikes.has(c) ? h : -1);
    let i = 0;
    for (let f = 0; f <= t.T; f++) { while (i < n - 2 && f > x[i + 1]) i++; frames[f][c] = hermite(x, y, into, from, i, f); }
  }
  return frames.map((pose, f) => { pose[P.lfY] = Math.max(0, pose[P.lfY]); pose[P.rfY] = Math.max(0, pose[P.rfY]); return { f, pose, ease: 'lin' }; });
}
const isFoot = (i: number) => i >= P.lfX && i <= P.rKn;

/** Slopes of a curve that never runs past its points; `hit` is the point the limb reaches at full speed, where the target stops it. */
function slopes(x: Float64Array, y: Float64Array, into: Float64Array, from: Float64Array, hit: number): void {
  const n = x.length;
  for (let i = 0; i < n; i++) {
    if (i === 0 || i === n - 1) { into[i] = from[i] = 0; continue; }
    const h0 = x[i] - x[i - 1], h1 = x[i + 1] - x[i], a = (y[i] - y[i - 1]) / h0, b = (y[i + 1] - y[i]) / h1;
    if (i === hit) { into[i] = a * 1.75; from[i] = a * b > 0 ? Math.sign(b) * Math.min(Math.abs(b) * 2.8, Math.abs(a)) : 0; continue; }
    into[i] = from[i] = a * b <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b);
  }
}
function hermite(x: Float64Array, y: Float64Array, into: Float64Array, from: Float64Array, i: number, at: number): number {
  const h = x[i + 1] - x[i], u = Math.min(1, Math.max(0, (at - x[i]) / h)), u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * from[i] + (3 * u2 - 2 * u3) * y[i + 1] + (u3 - u2) * h * into[i + 1];
}
