/**
 * "Das Haushaltsloch": what the fifth of the things that happen in the city for everybody is made of. A hole opens in the middle of a square, and around it lie bars of gold from better years. Whoever
 * picks one up and carries it to the edge has helped. Every bar makes the hole larger at first, as everybody knows who has ever put money into one, and then a little smaller than before.
 * Whoever comes too near is saved, as ministries call it: they are thrown out again and land beside it.
 */
import type { FestPlace } from './fests';
import { spotOf } from './vote';

/** Where it opens: on the same ground as the three doors, which is level and has an open sky. */
export const holeOf = (place: Pick<FestPlace, 'id'>): { x: number; z: number; yaw: number } => spotOf(place);
/** Metres from its middle to the rim: at first, when nearly nothing is missing, and how much it grows with every bar before it shrinks. */
export const WIDE = { first: 5.2, last: 1.7, gulp: 0.9 } as const;
/** How wide it is with that much of the gold in it, from 0 to 1. */
export const wideAt = (full: number): number => WIDE.last + (WIDE.first - WIDE.last) * Math.min(1, Math.max(0, 1 - full));
/** Metres outside of the rim: where somebody is thrown out, and up to where a bar is thrown in, on foot and on wheels. */
export const EDGE = { out: 0.25, foot: 2.9, wheels: 4.6 } as const;
/** Metres in which a bar is picked up. */
export const GRASP = { foot: 1.5, wheels: 3 } as const;
/** Bars that lie there at most, seconds until there is another one where somebody has taken one, and metres from the middle of the hole between which they lie. */
export const BARS = { many: 14, back: 12, near: 13, far: 19 } as const;
const dice = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Where they lie: all around, each in its own direction at the first distance at which nothing stands. */
export function barsOf(place: Pick<FestPlace, 'id'>, free: (x: number, z: number) => boolean): { x: number; z: number; turn: number }[] {
  const at = holeOf(place), out: { x: number; z: number; turn: number }[] = [];
  for (let i = 0; i < BARS.many; i++) for (let k = 0; k < 6; k++) { const a = ((i + 0.5 + 0.5 * (dice(i, k) - 0.5)) / BARS.many) * Math.PI * 2, r = BARS.near + (BARS.far - BARS.near) * dice(i, k + 9), x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r; if (free(x, z)) { out.push({ x, z, turn: dice(i, 20) * 6.283 }); break; } }
  return out;
}
/** Metres a second with which somebody is thrown out who is `dx`, `dz` from the middle. They come down a good step behind the place where bars are thrown in. */
export function thrown(dx: number, dz: number): { vx: number; vy: number; vz: number } { const d = Math.hypot(dx, dz), [x, z] = d > 0.01 ? [dx / d, dz / d] : [0, 1]; return { vx: x * 5, vy: 8.4, vz: z * 5 }; }
/** What is missing in the budget, in credits. Every bar helps, and the interest goes on. */
export const missing = (full: number, t: number): number => Math.round(Math.max(0, 1 - full) * 17_204_113_900 + Math.max(0, t) * 3_171 * (full < 1 ? 1 : 0));
