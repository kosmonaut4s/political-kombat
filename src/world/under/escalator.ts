import type { Solid } from '../core/chunk';
import { BODY, type Mover } from '../core/mover';
import { FALL, type Flight, FLIGHTS, KIND, PLATFORM, block, RUN, STAIR } from './area';

/** Metres along the ground in which the stairs below the city move in a second. Between two trains that is a whole number of steps, and in a day as well: so everybody is on a step all the time, whenever they come. */
export const RIDE = 0.75;
const { steps, rise, run, half, from, mid } = STAIR, /** metres after the end on which one is still pushed on, so that nobody stays in the way */ OFF = 0.5, RIM = BODY.radius - 2e-3;

/** How far the steps have gone on since one of them was where the last one is, as a part of a step: the right-hand side goes up, the left-hand one down. */
export const phase = (day: number, up: boolean): number => { const k = ((((day * RIDE) / run) % 1) + 1) % 1; return up ? k : 1 - k; };
/** How high the stairs are `u` metres from their foot. */
export const topAt = (u: number, day: number, up: boolean): number => { if (u <= 0) return 0; if (u >= RUN) return FALL; const k = phase(day, up); return Math.min(FALL, (Math.floor(u / run - k) + 1 + k) * rise); };

/** The moving stairs that a place belongs to: metres from their foot, and across towards the right-hand side of whoever goes up. */
export function stairsAt(x: number, y: number, z: number, more: number): { f: Flight; u: number; c: number } | null {
  for (const f of FLIGHTS) {
    const { hall: r, s } = f, dx = x - r.x, dz = z - r.z, u = s * (dx * r.dx + dz * r.dz) - from, c = s * (dz * r.dx - dx * r.dz), h = y - r.floor - PLATFORM.high;
    if (u > -more && u < RUN + more && Math.abs(c) < half && h > -0.5 && h < FALL + 3) return { f, u, c };
  }
  return null;
}
/** The steps around somebody, as they are now. */
export function stepsNear(day: number, { x, y, z }: { x: number; y: number; z: number }): Solid[] {
  const at = stairsAt(x, y, z, 1); if (!at) return []; const { f: { hall: r, s }, u } = at, base = r.floor + PLATFORM.high, out: Solid[] = [];
  for (const up of [true, false]) {
    const k = phase(day, up), c = up ? [mid, half] : [-half, -mid];
    for (let i = Math.max(-1, Math.floor((u - 0.7) / run - k)); i < steps && (i + k) * run < u + 0.7; i++) {
      const a = s * (from + Math.max(0, (i + k) * run)), b = s * (from + Math.min(RUN, (i + 1 + k) * run)); if (Math.abs(b - a) > 1e-3) out.push(block(r, Math.min(a, b), Math.max(a, b), s * c[s > 0 ? 0 : 1], s * c[s > 0 ? 1 : 0], base, base + Math.min(FALL, (i + 1 + k) * rise), KIND.stair));
    }
  }
  return out;
}
/** Takes whoever stands on a step along with it, for `dt` seconds that end at `day`. */
export function rideOn(m: Mover, day: number, dt: number) {
  const at = m.grounded ? stairsAt(m.x, m.y, m.z, OFF) : null; if (!at || Math.abs(at.c) < mid) return; const { f: { hall: r, s }, u } = at, up = at.c > 0, base = r.floor + PLATFORM.high;
  if ((up ? u <= 0 : u >= RUN) || Math.abs(m.y - base - topAt(u + RIM, day - dt, up)) > rise + 0.05) return;
  const by = (up ? 1 : -1) * RIDE * dt; m.x += r.dx * s * by; m.z += r.dz * s * by; m.y = base + topAt(u + by + RIM, day, up);
}
/** Somebody else, of whom one hears `late` seconds later: the steps have gone on since. */
export function rodeOn(at: { x: number; y: number; z: number }, day: number, late: number) {
  const on = stairsAt(at.x, at.y, at.z, 0); if (!on || Math.abs(on.c) < mid) return; const { f: { hall: r, s }, u } = on, up = on.c > 0, base = r.floor + PLATFORM.high; if (at.y - base > topAt(u, day, up) + 0.5) return;
  const by = Math.max(-u, Math.min(RUN - u, (up ? 1 : -1) * RIDE * late)); at.x += r.dx * s * by; at.z += r.dz * s * by; at.y = base + topAt(u + by + RIM, day, up);
}
/** Metres that somebody who has stepped on at `day` moves on until they stand in the middle of a step. */
export const middle = (day: number, up: boolean): number => { const v = (up ? 0 : steps) - phase(day, up); return (0.5 - (v - Math.floor(v))) * run; };
/** How high somebody is who stands in the middle of a step, `u` metres from the foot. */
export const heightOn = (u: number, k: number): number => Math.max(0, Math.min(FALL, (u / run + 0.5 * k) * rise));
