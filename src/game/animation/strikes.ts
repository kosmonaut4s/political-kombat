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
}

export const STRIKES: Record<string, Use> = {
  jab: { clip: 'jab', limb: 'lh', hands: 0.7 },
  cross: { clip: 'cross', limb: 'rh', hands: 0.7 },
  elbow: { clip: 'hook2', limb: 'rh', hands: 0.7 },
  hook: { clip: 'hook', limb: 'rh', hands: 0.6 },
  uppercut: { clip: 'uppercut', limb: 'rh', trunk: 0.55, hands: 0.8 },
  frontkick: { clip: 'frontkick', limb: 'lf', fix: 0.6, hands: 0.5 },
  roundhouse: { clip: 'roundhouse', limb: 'rf', fix: 0.5, hands: 0.5 },
  lunge: { clip: 'cross', limb: 'rh', legs: 1, hands: 0.7 },
  palm: { clip: 'cross', limb: 'rh', legs: 1, hands: 1 },
  toss: { clip: 'toss', limb: 'rh', fix: 0.6, head: 0.6 },
  swing: { clip: 'swing', head: 0.7 },
  golf: { clip: 'golf', head: 0.6 },
  slapshot: { clip: 'slapshot', head: 0.6 },
  slam: { clip: 'slam', limb: 'rh', fix: 0.5, legs: 1, head: 0.6 },
  cast: { clip: 'cast', limb: 'rh', legs: 1, head: 1, hands: 1 },
  airkick: { clip: 'airkick', limb: 'rf', fix: 0.7, head: 0.5, hands: 0.5 },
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
  const [t0, t1, t2, t3] = m.t, from = Math.max(t0, t1 - (t.s / 60) * (u.lead ?? 2.2)), to = Math.min(t3, t2 + (t.r / 60) * 1.8);
  // the wind-up gathers speed, so that the limb arrives with the contact frame and not before it
  const after = timeWarp([t.s, t.s + t.a, t.T], [t1, Math.max(t2, t1 + 0.01), to]), tau = (f: number) => (f < t.s ? from + (t1 - from) * (f / t.s) ** 1.4 : after(f));
  const pose = () => new Float32Array(POSE_SIZE), first = pose(), last = pose(), hitR = sampleMotion(pose(), m, t1), hitD = sampleClip(pose(), drawn, t.s), d = pose();
  const mix = (i: number, a: number, b: number, k: number) => a + (isAngle(i) ? wrap(b - a) : b - a) * k;
  /** the recording with the parts that stay drawn */
  const raw = (out: Float32Array, f: number) => {
    sampleMotion(out, m, tau(f)); sampleClip(d, drawn, f);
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
  return keys;
}
