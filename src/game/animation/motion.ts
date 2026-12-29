import { assetUrl } from '@/services/assetUrl';
import { P, type Pose } from './pose';

/**
 * Library of real human movement: excerpts from the CMU motion capture database, converted to pose vectors by
 * tools/motion/convert.mjs. Without the files the game falls back to the drawn poses in clips.ts.
 */
export interface Motion {
  kind: 'strike' | 'fall' | 'cycle' | 'act' | 'bounce' | 'sway';
  fps: number;
  /** stored pictures */
  n: number;
  at: number;
  ch: number[];
  /** strikes: start, contact, end of contact and end in seconds */
  t?: [number, number, number, number];
  /** acts: start of the repeated part in seconds */
  loop?: number;
  /** cycles: metres covered by one repetition */
  dist?: number;
  speed?: number;
  /** how far the hands are closed */
  fist?: number;
  /** acts on the spot whose recording stands crooked: metres to the side and to the front by which the hips are put back over the feet, of which neither floats */
  stands?: [x: number, z: number];
}
interface Library { scale: { length: number; angle: number }; /** length of a leg and height of the hip above the ankle of the body it was made for, in metres */ body?: { leg: number; hip: number }; clips: Record<string, Motion> }

const ANGLES: ReadonlySet<number> = new Set([P.hipP, P.hipYaw, P.hipR, P.spP, P.spYaw, P.spR, P.hdP, P.hdYaw, P.hdR, P.lRoll, P.lWr, P.rRoll, P.rWr, P.lfP, P.lfYaw, P.rfP, P.rfYaw, P.rtP, P.rtR, P.rtYaw, P.lsUp, P.lsFw, P.rsUp, P.rsFw, P.chP, P.chYaw, P.chR, P.lSide, P.rSide]);
export const isAngle = (i: number): boolean => ANGLES.has(i);
export const wrap = (d: number): number => ((((d + 180) % 360) + 360) % 360) - 180;

let lib: Library | null = null, data: Int16Array | null = null, pending: Promise<boolean> | null = null;
const listeners = new Set<() => void>();
/** Called when the library arrives, for caches built from drawn poses. */
export const onMotion = (fn: () => void): void => { listeners.add(fn); };

export function setMotion(index: Library, samples: Int16Array): void { lib = index; data = samples; for (const l of listeners) l(); }

/** Loads the library once. Resolves to false when it is not available, which is no reason to stop a fight. */
export function loadMotion(): Promise<boolean> {
  pending ??= Promise.all([
    fetch(assetUrl('assets/motion/motion.json')).then((r) => { if (!r.ok) throw new Error(`motion.json: ${r.status}`); return r.json() as Promise<Library>; }),
    fetch(assetUrl('assets/motion/motion.bin')).then((r) => { if (!r.ok) throw new Error(`motion.bin: ${r.status}`); return r.arrayBuffer(); }),
  ]).then(([index, bin]) => { setMotion(index, new Int16Array(bin)); return true; }, (e: unknown) => { console.warn('Motion library not available, using drawn animation', e); pending = null; return false; });
  return pending;
}

export const motion = (id: string): Motion | undefined => lib?.clips[id];
/** The legs the recorded gaits were made for, on a body of 1.75 m. */
export const recorded = (): { leg: number; hip: number } => lib?.body ?? { leg: 0.8, hip: 0.795 };
/** How fast somebody goes in a gait, in metres a second for a body of 1.75 m. */
export const speedOf = (m: Motion | undefined): number => (m?.dist ? (m.dist * m.fps) / m.n : 1.1);
/** Length in seconds; repeated clips return to their start after this time. */
export const motionLength = (m: Motion): number => (m.kind === 'strike' || m.kind === 'fall' || (m.kind === 'act' && m.loop === undefined) ? m.n - 1 : m.n) / m.fps;

/** Writes the pose at `t` seconds into `out`; channels that the clip does not hold become 0. `add` layers it over the present values. */
export function sampleMotion(out: Pose, m: Motion, t: number, add = 0): Pose {
  const n = m.n, w = m.ch.length, start = m.kind === 'act' ? (m.loop === undefined ? -1 : Math.round(m.loop * m.fps)) : m.kind === 'strike' || m.kind === 'fall' ? -1 : 0;
  let x = t * m.fps;
  if (start < 0) x = Math.min(n - 1, Math.max(0, x)); else if (x >= n) x = start + ((x - start) % (n - start)); else if (x < 0) x = start ? 0 : ((x % n) + n) % n;
  const i1 = Math.min(n - 1, Math.floor(x)), u = x - i1;
  const at = (i: number) => (start < 0 ? Math.min(n - 1, Math.max(0, i)) : i >= n ? start + (i - n) : i < 0 ? (start ? 0 : n + i) : i);
  const base = m.at, r0 = base + at(i1 - 1) * w, r1 = base + i1 * w, r2 = base + at(i1 + 1) * w, r3 = base + at(i1 + 2) * w, d = data!, { length, angle } = lib!.scale;
  const u2 = u * u, u3 = u2 * u, a = -0.5 * u3 + u2 - 0.5 * u, b = 1.5 * u3 - 2.5 * u2 + 1, c = -1.5 * u3 + 2 * u2 + 0.5 * u, e = 0.5 * u3 - 0.5 * u2;
  if (!add) out.fill(0);
  for (let k = 0; k < w; k++) {
    const i = m.ch[k], ang = ANGLES.has(i), s = ang ? angle : length, p1 = d[r1 + k] / s;
    let p0 = d[r0 + k] / s, p2 = d[r2 + k] / s, p3 = d[r3 + k] / s;
    if (ang) { p0 = p1 + wrap(p0 - p1); p2 = p1 + wrap(p2 - p1); p3 = p2 + wrap(p3 - p2); }
    const v = a * p0 + b * p1 + c * p2 + e * p3;
    out[i] = add ? out[i] + v * add : v;
  }
  return out;
}
