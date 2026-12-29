import { quiet } from '../people/routes';
import type { Roll } from './way';

export type JobKind = 'parcel' | 'race' | 'sign' | 'lost';
/** What somebody in the street wants done. `say` is how they ask for it. */
export const JOBS: Readonly<Record<JobKind, { name: string; say: string }>> = {
  parcel: { name: 'Eilpost', say: 'Dieses Päckchen muss sofort weg. Es liegt erst seit drei Legislaturperioden hier.' },
  race: { name: 'Amtsrallye', say: 'Sieben Schalter, einer nach dem anderen, und jeder schließt gleich. Der übliche Behördengang, nur schneller.' },
  sign: { name: 'Unterschriften', say: 'Acht Unterschriften fehlen noch. Wofür? Das steht auf Seite 400, die fehlt auch.' },
  lost: { name: 'Fundbüro', say: 'Hier in der Nähe ist ein Wahlversprechen verloren gegangen. Ich sage nur warm oder kalt.' },
};
export const JOB_KINDS = Object.keys(JOBS) as JobKind[];

export interface Stop { readonly x: number; readonly z: number }
export interface Plan { kind: JobKind; stops: Stop[]; seconds: number }

/** Metres between two places of the grid, what somebody runs in a second, and how far from a memorial everything stays. */
const GRID = 1.5, RUN = 5, CALM = 10;
/** Every place on the pavement that can be reached on foot within `most` metres, and how long the way there is. The way goes along the grid, so that the real one is up to a third shorter. */
export function reach(roll: Roll, x: number, z: number, most: number): (Stop & { d: number })[] {
  const WIDE = 1024, HALF = WIDE / 2, seen = new Set([HALF * WIDE + HALF]), out: (Stop & { d: number })[] = [], n = Math.floor(most / GRID);
  let edge = [HALF * WIDE + HALF];
  for (let d = 1; d <= n && edge.length; d++) {
    const next: number[] = [];
    for (const k of edge) for (const step of [1, -1, WIDE, -WIDE]) {
      const q = k + step; if (seen.has(q)) continue; seen.add(q);
      const px = x + ((q % WIDE) - HALF) * GRID, pz = z + (Math.floor(q / WIDE) - HALF) * GRID, cost = roll(px, pz); if (cost === null) continue;
      next.push(q); if (cost === 1 && !quiet(px, pz, CALM)) out.push({ x: px, z: pz, d: d * GRID });
    }
    edge = next;
  }
  return out;
}

/** Works out where to go and how much time there is for it, or null where there is no room for that. `rnd` gives numbers from 0 up to 1. */
export function plan(kind: JobKind, roll: Roll, x: number, z: number, rnd: () => number = Math.random): Plan | null {
  const pick = <T>(all: readonly T[]): T | undefined => all[Math.floor(rnd() * all.length)], far = (a: Stop, b: Stop) => Math.hypot(a.x - b.x, a.z - b.z);
  if (kind === 'parcel' || kind === 'lost') {
    const [from, to] = kind === 'parcel' ? [120, 200] : [50, 110], goal = pick(reach(roll, x, z, to).filter((s) => s.d >= from && far(s, { x, z }) > from / 2)); if (!goal) return null;
    return { kind, stops: [{ x: goal.x, z: goal.z }], seconds: Math.ceil(kind === 'parcel' ? 8 + (goal.d / RUN) * 1.15 : 120) };
  }
  const stops: Stop[] = []; let at: Stop = { x, z }, way = 0;
  // a race that has run into a dead end begins anew
  if (kind === 'race') for (let tries = 0; stops.length < 7; ) {
    const goal = pick(reach(roll, at.x, at.z, 60).filter((s) => s.d >= 30 && far(s, at) > 20 && stops.every((o) => far(o, s) > 18)));
    if (!goal) { if (!stops.length || ++tries > 5) return null; stops.length = 0; at = { x, z }; way = 0; continue; }
    stops.push(at = { x: goal.x, z: goal.z }); way += goal.d;
  } else {
    const all = reach(roll, x, z, 75).filter((s) => s.d > 12);
    for (let tries = 0; stops.length < 8 && tries < 400; tries++) { const s = pick(all); if (s && stops.every((o) => far(o, s) > 13)) stops.push({ x: s.x, z: s.z }); }
    if (stops.length < 8) return null;
    // always on to the nearest one, with a detour round corners
    const left = [...stops]; while (left.length) { left.sort((a, b) => far(a, at) - far(b, at)); const s = left.shift()!; way += far(s, at) * 1.6; at = s; }
  }
  return { kind, stops, seconds: Math.ceil(10 + (way / RUN) * 1.2) };
}

/** How it feels to be so many metres away from something that is lost. */
export const heat = (d: number): string => (d < 7 ? 'kochend heiß' : d < 16 ? 'heiß' : d < 30 ? 'warm' : d < 55 ? 'kühl' : 'eiskalt');

/** Metres from which a stop counts. */
export const TOUCH = 2.2;
/** A job on its way. */
export class Job {
  readonly kind: JobKind; readonly all: number; left: Stop[]; time: number; state: 'on' | 'won' | 'lost' = 'on';
  constructor({ kind, stops, seconds }: Plan) { this.kind = kind; this.left = [...stops]; this.all = stops.length; this.time = seconds; }
  /** What to go for now: in a race the next one, otherwise the nearest. */
  goal(x: number, z: number): Stop { const { left, kind } = this; return kind === 'race' ? left[0] : left.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)); }
  /** True when a stop was reached. */
  update(dt: number, x: number, z: number): boolean {
    if (this.state !== 'on') return false;
    const goal = this.goal(x, z);
    if (Math.hypot(goal.x - x, goal.z - z) < TOUCH) { this.left = this.left.filter((s) => s !== goal); if (!this.left.length) this.state = 'won'; return true; }
    if ((this.time -= dt) <= 0) { this.time = 0; this.state = 'lost'; }
    return false;
  }
}
