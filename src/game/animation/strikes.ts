import type { Timing } from './clips';
import { isAngle, motion, sampleMotion, wrap } from './motion';
import { type Key, P, POSE_SIZE, sampleClip } from './pose';

type Limb = 'lh' | 'rh' | 'lf' | 'rf';
/** How an attack uses a recording. The drawn clip still decides where the blow lands, because the hit boxes were made for it. */
interface Use {
  clip: string;
  limb?: Limb;
  /** share of the drawn contact point the striking limb is led to */
  fix?: number;
  /** share of the drawn legs, trunk, head and hand rotation */
  legs?: number; trunk?: number; head?: number; hands?: number;
  /** how much faster than the recording the wind-up may run; what does not fit is cut off at the front */
  lead?: number;
  /** share of the stroke that is over at contact: a ball leaves the hand later than the hand is fastest */
  late?: number;
  /** the person in the recording jumps: that is taken out again, because the simulation already does it */
  leaps?: boolean;
  /** Hands that take a drawn way from frame `from` until they are back in the guard, where the recording would lead them through head or chest. */
  ways?: (t: Timing) => { hand: 'lh' | 'rh'; from: number; way: readonly (readonly [frame: number, x: number, y: number, z: number, elbow: number])[] }[];
}

export const STRIKES: Record<string, Use> = {
  jab: { clip: 'jab', limb: 'lh', hands: 0.7 },
  cross: { clip: 'cross', limb: 'rh', hands: 0.7 },
  // the other fist guards the cheek, and the striking arm goes back in front of it: the boxer of the recording leads one through the other
  elbow: {
    clip: 'hook2', limb: 'rh', hands: 0.7,
    ways: ({ s, a, r }) => [
      { hand: 'lh', from: 0, way: [[s * 0.6, 0.16, -0.04, 0.23, 0.1], [s, 0.165, 0, 0.12, 0.05], [s + a + r * 0.4, 0.16, 0.01, 0.1, 0.05], [s + a + r * 0.75, 0.12, -0.06, 0.25, 0.15]] },
      { hand: 'rh', from: s, way: [[s + a, 0.33, -0.12, 0.31, 1.9], [s + a + r * 0.35, 0.29, -0.13, 0.35, 1.8], [s + a + r * 0.7, 0, -0.1, 0.38, 0.9]] },
    ],
  },
  hook: {
    clip: 'hook', limb: 'rh', hands: 0.6,
    ways: ({ s, a, r }) => [
      { hand: 'lh', from: 0, way: [[s * 0.55, 0.1, -0.08, 0.26, 0.15], [s, 0.13, -0.01, 0.17, 0.05], [s + a + r * 0.45, 0.14, 0, 0.15, 0.05], [s + a + r * 0.75, 0.11, -0.06, 0.27, 0.15]] },
      { hand: 'rh', from: s + a, way: [[s + a + r * 0.3, 0.26, -0.09, 0.45, 1.4], [s + a + r * 0.55, 0.06, -0.1, 0.4, 1], [s + a + r * 0.8, -0.12, -0.08, 0.28, 0.5]] },
    ],
  },
  uppercut: { clip: 'uppercut', limb: 'rh', trunk: 0.55, hands: 0.8 },
  frontkick: { clip: 'frontkick', limb: 'lf', fix: 0.6, hands: 0.5 },
  roundhouse: { clip: 'roundhouse', limb: 'rf', fix: 0.5, hands: 0.5 },
  lunge: { clip: 'cross', limb: 'rh', legs: 1, hands: 0.7 },
  palm: { clip: 'cross', limb: 'rh', legs: 1, hands: 1 },
  toss: {
    clip: 'toss', limb: 'rh', fix: 0.6, head: 0.6, late: 0.75,
    ways: ({ s, a, r }) => [
      { hand: 'rh', from: 0, way: [[s * 0.4, -0.27, -0.12, -0.1, 0.6], [s * 0.7, -0.2, 0.13, -0.27, 0.9], [s * 0.86, -0.3, 0.2, 0, 0.9], [s, -0.12, 0.07, 0.5, 0.6], [s + 1.6, 0.02, -0.08, 0.61, 0.5], [s + a, 0.12, -0.34, 0.55, 0.4], [s + a + r * 0.35, 0.08, -0.42, 0.42, 0.3], [s + a + r * 0.7, -0.12, -0.28, 0.32, 0.2]] },
      { hand: 'lh', from: s + a, way: [[s + a + r * 0.3, 0.25, -0.44, 0.08, 0.2], [s + a + r * 0.65, 0.2, -0.3, 0.3, 0.15]] },
    ],
  },
  swing: { clip: 'swing', head: 0.7 },
  golf: { clip: 'golf', head: 0.6 },
  slapshot: { clip: 'slapshot', head: 0.6 },
  slam: { clip: 'slam', limb: 'rh', fix: 0.5, legs: 1, head: 0.6 },
  cast: { clip: 'cast', limb: 'rh', legs: 1, head: 1, hands: 1 },
  airkick: { clip: 'airkick', limb: 'rf', fix: 0.7, head: 0.5, hands: 0.5, leaps: true },
  point: { clip: 'point', limb: 'rh', legs: 1, head: 1, hands: 1 },
  drink: { clip: 'drink', limb: 'rh', legs: 1, hands: 1, lead: 4 },
};
const OFFSET: Record<Limb, number> = { lh: P.lhX, rh: P.rhX, lf: P.lfX, rf: P.rfX };
const LEGS = [P.hipX, P.hipY, P.hipZ, ...Array.from({ length: 12 }, (_, i) => P.lfX + i)], TRUNK = [P.hipP, P.hipYaw, P.hipR, P.spP, P.spYaw, P.spR], HEAD = [P.hdP, P.hdYaw, P.hdR], HANDS = [P.lRoll, P.lWr, P.rRoll, P.rWr];
const clamp = (v: number) => Math.min(1, Math.max(0, v)), smooth = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };

/** Smooth, never backwards running curve through the given points. */
export function timeWarp(xs: number[], ys: number[]): (x: number) => number {
  const n = xs.length, d = xs.slice(1).map((x, i) => (ys[i + 1] - ys[i]) / Math.max(1e-6, x - xs[i]));
  const m = xs.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (x) => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], u = (x - xs[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * ys[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}

/** Attack played by a real person, fitted to the frame data of the move: one key per simulation frame. */
export function recordedStrike(id: string, drawn: Key[], t: Timing): Key[] | null {
  const u = STRIKES[id], m = u && motion(u.clip);
  if (!u || !m?.t) return null;
  const [t0, tc, t2, t3] = m.t, t1 = tc + (t2 - tc) * (u.late ?? 0), from = Math.max(t0, t1 - (t.s / 60) * (u.lead ?? 1.7)), to = Math.min(t3, t2 + (t.r / 60) * 1.8);
  // the wind-up gathers speed, so that the limb arrives with the contact frame and not before it
  const after = timeWarp([t.s, t.s + t.a, t.T], [t1, Math.max(t2, t1 + 0.01), to]), tau = (f: number) => (f < t.s ? from + (t1 - from) * (f / t.s) ** 1.25 : after(f));
  const pose = () => new Float32Array(POSE_SIZE), first = pose(), last = pose(), hitD = sampleClip(pose(), drawn, t.s), d = pose();
  /** the recording at time `at`, with the hips no higher than in `like` where it jumps */
  const played = (out: Float32Array, at: number, like: Float32Array) => {
    sampleMotion(out, m, at);
    if (u.leaps) { const up = out[P.hipY] - like[P.hipY]; for (const i of [P.hipY, P.lfY, P.rfY]) out[i] -= up; }
    return out;
  };
  const hitR = played(pose(), t1, hitD);
  const mix = (i: number, a: number, b: number, k: number) => a + (isAngle(i) ? wrap(b - a) : b - a) * k;
  /** the recording with the parts that stay drawn */
  const raw = (out: Float32Array, f: number) => {
    sampleClip(d, drawn, f); played(out, tau(f), d);
    for (const [list, k] of [[LEGS, u.legs ?? 0], [TRUNK, u.trunk ?? 0], [HEAD, u.head ?? 0], [HANDS, u.hands ?? 0.3]] as const) if (k) for (const i of list) out[i] = mix(i, out[i], d[i], k);
    out[P.lFist] = d[P.lFist]; out[P.rFist] = d[P.rFist];
    return out;
  };
  raw(first, 0); raw(last, t.T);
  const a = sampleClip(pose(), drawn, 0), b = sampleClip(pose(), drawn, t.T), keys: Key[] = [], fix = u.fix ?? 1, lim = u.limb ? OFFSET[u.limb] : -1, hand = u.limb === 'lh' || u.limb === 'rh';
  for (let f = 0; f <= t.T; f++) {
    const p = raw(pose(), f), w0 = 1 - smooth(f / (t.s * 0.8)), w1 = smooth((f - t.s - t.a) / Math.max(1, t.r)), c = f <= t.s ? smooth((f / t.s - 0.35) / 0.65) : 1 - smooth((f - t.s - t.a) / (t.r * 0.6));
    for (let i = 0; i < POSE_SIZE; i++) {
      if (i === P.lFist || i === P.rFist) continue;
      const ang = isAngle(i), x = a[i] - first[i], y = b[i] - last[i];
      p[i] += (ang ? wrap(x) : x) * w0 + (ang ? wrap(y) : y) * w1;
    }
    if (lim >= 0 && c > 0) {
      for (let i = 0; i < 3; i++) p[lim + i] += (hitD[lim + i] - hitR[lim + i]) * c * fix;
      if (hand) p[lim + 3] += (hitD[lim + 3] - hitR[lim + 3]) * c * fix;
      if (!u.legs) p[P.hipZ] += Math.max(0, hitD[P.hipZ] - hitR[P.hipZ]) * c * fix;
    }
    p[P.lfY] = Math.max(0, p[P.lfY]); p[P.rfY] = Math.max(0, p[P.rfY]);
    keys.push({ f, pose: p, ease: 'lin' });
  }
  for (const { hand: h, from: f0, way } of u.ways?.(t) ?? []) {
    const o = OFFSET[h], x = [f0, ...way.map((k) => k[0]), t.T];
    for (let i = 0; i < 4; i++) { const at = timeWarp(x, [(keys[f0].pose as Float32Array)[o + i], ...way.map((k) => k[i + 1]), b[o + i]]); for (let f = f0 + 1; f < t.T; f++) (keys[f].pose as Float32Array)[o + i] = at(f); }
  }
  return keys;
}
