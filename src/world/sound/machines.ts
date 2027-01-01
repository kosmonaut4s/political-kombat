import type { CityId } from '@/game/audio/city';
import { type Drones, type Flight, LIGHT, LIGHTS, LIGHTS_OVER, parcelAt, PORTS, PRESS, pressAt, SCOUT, TRIP } from '../guide/drones';
import type { Press } from '../guide/Press';
import { TRADE, type Workers } from '../guide/workers';
import type { Cab } from '../play/seat';
import { moveOf } from '../view/city/RoboTaxiMoves';

/** Something that hums where it is, as long as it does. Of each kind only the nearest is heard. */
export interface Hum {
  readonly bed: 'drone' | 'swarm' | 'brush' | 'servo';
  /** who it is, so that it is known again at the next look */
  readonly id: unknown;
  readonly x: number; readonly y: number; readonly z: number;
  readonly level: number; readonly rate: number;
  /** the player steers it and looks through its camera: it is heard wherever it is */
  readonly own?: boolean;
}
/** Metres up to which each of them is as loud as it gets, and from which on nothing is heard. */
export const REACH: Readonly<Partial<Record<CityId, readonly [full: number, most: number]>>> = { drone: [4, 75], swarm: [32, 240], brush: [2, 24], servo: [1.5, 14] };
/** How deep a drone hums: with a parcel, without it, that of the press, and the small one with the camera. */
const DEEP = { full: 0.84, empty: 0.95, press: 1, film: 1.22 } as const;
/** The dance over the lawn before the Reichstag, as in view/city/ShowDrones.ts. */
export const DANCE = { x: -322, y: 134, z: 200 } as const;
const soft = (v: number) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };

/** What the view knows of them, see view/city/Life.ts. */
export interface Machines { readonly drones: Drones; readonly press: Press; readonly workers: Workers; readonly taxi: Cab; readonly cabs: readonly Cab[] }
/** Everything that flies or works by itself. `height`: that of the ground. */
export function machines({ drones, press, workers, taxi, cabs }: Machines, height: (x: number, z: number) => number | null): Hum[] {
  const out: Hum[] = [{ bed: 'swarm', id: DANCE, ...DANCE, level: 0.8, rate: 0.94 }];
  const fly = (id: unknown, f: Flight | null, rate: number, level = 0.6, own = false) => { if (f) out.push({ bed: 'drone', id, x: f.x, y: f.y, z: f.z, level, rate, own }); };
  for (const [i, job] of drones.jobs) {
    const p = PORTS[i], y = drones.height(i), { age, sky } = job; if (y === null) continue;
    if (job.what === PRESS) fly(job, pressAt(p, job, y), DEEP.press);
    else if (job.what !== LIGHT) fly(job, parcelAt(p, age, y), age < TRIP.down ? DEEP.full : DEEP.empty);
    // all of them rise from the pad, and come back to it
    else if (sky) { const { starts, flies, home } = LIGHTS, up = soft((age - starts) / flies) * soft((LIGHTS_OVER - age) / home), on = soft((age - starts + 0.5) / 1.2) * soft((LIGHTS_OVER - age) / 1.2); out.push({ bed: 'swarm', id: job, x: p.x + (sky.x - p.x) * up, y: y + (sky.y - y) * up, z: p.z + (sky.z - p.z) * up, level: 0.75 * on, rate: 1.16 - 0.1 * up }); }
  }
  const { ring } = press, floor = ring && height(ring.x, ring.z); if (ring && floor !== null) fly(press, press.flight(floor), DEEP.press, 0.5);
  const { scout } = drones;
  // on its pad the rotors run up before it rises, and run down after it has landed
  if (scout) { const on = scout.phase === 'rises' ? soft(scout.age / 0.9) : scout.phase === 'flies' ? 1 : soft((SCOUT.lands + 1.1 - scout.age) / 1.2); fly(scout, scout.flight(), DEEP.film * (0.6 + 0.4 * on), 0.5 * on, scout.steers); }
  for (const g of drones.guests.values()) fly(g, g.now, DEEP.film);
  for (const w of workers.all) {
    if (!w.there) continue; const go = Math.min(1, w.v / TRADE[w.round.trade].pace), sweeps = w.round.trade === 'sweep';
    // whoever sweeps does so on the spot as well, until they let it on
    out.push(sweeps ? { bed: 'brush', id: w, x: w.x, y: w.y, z: w.z, level: 0.3 + 0.35 * go, rate: 0.85 + 0.15 * go } : { bed: 'servo', id: w, x: w.x, y: w.y, z: w.z, level: 0.45 * go, rate: 0.62 + 0.2 * go });
  }
  for (const c of [taxi, ...cabs]) if (c.morph > 0 && c.morph < 1) out.push({ bed: 'servo', id: c, x: c.x, y: c.y, z: c.z, level: 0.75 * soft(c.morph / 0.06) * soft((1 - c.morph) / 0.06), rate: 0.9 + 0.35 * c.morph });
  return out.filter((h) => h.level > 0.02);
}

/** The plates of the taxi that lock with a snap, and how far the change is when each of them does. */
const PLATES = ['floorF', 'floorB', 'sillL', 'heelL', 'chinL', 'tailM', 'noseM', 'tailL', 'noseL', 'hipL', 'postFL', 'hoodM', 'hoodL', 'doorL', 'roofB', 'screen', 'hatch'];
export const SNAPS: readonly number[] = PLATES.map((n) => { const m = moveOf(n); return m.at + m.takes; }).sort((a, b) => a - b);
