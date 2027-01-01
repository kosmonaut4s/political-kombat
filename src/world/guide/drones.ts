import type { Solid } from '../core/chunk';
import type { Row } from '../online/creatures';
import { PORTS } from './dronePorts';

/**
 * The drones with a job, without any picture. Everything they do follows from where the port is and how many seconds ago somebody asked for it: so the other players only
 * have to hear which port, what, and since when.
 */
export const DRONE = 5;
/** A port: the middle of its pad, the side on which its desk stands, and the side from which the drones come, both in radians. */
export interface Port { readonly id: string; readonly x: number; readonly z: number; readonly yaw: number; readonly from: number }
/** Metres: how large and how high the pad is, and how far from its middle the desk is and whoever uses it. */
export const PAD = { r: 1.3, high: 0.27, desk: 2.2, stand: 3.15 } as const;
export const deskOf = (p: Port, far: number = PAD.desk) => ({ x: p.x + Math.sin(p.yaw) * far, z: p.z + Math.cos(p.yaw) * far });
/** Metres over the pad at which a drone stays, and from where it comes: how far away and how high above that. */
export const HOVER = 5.2, AWAY = { far: 78, high: 36 } as const;
/** Seconds after an order: it is there, the parcel goes down, it is down, the drone leaves, it is out of sight; and the parcel goes back when nobody opens it. */
export const TRIP = { there: 7.5, lowers: 8.1, down: 11.4, leaves: 12.8, gone: 20.5, back: 90 } as const;
/** Seconds after it was opened: the flaps are open, what was in it is up, and it is over. */
export const OPENS = { flaps: 0.7, up: 2.3, over: 16 } as const;
/** Metres from the middle of a drone down to the middle of the parcel it holds, and the size of that parcel. */
export const HOLDS = 0.38, PARCEL = 0.46;
const soft = (v: number) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); }, near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export interface Flight { x: number; y: number; z: number; yaw: number; pitch: number; bank: number }
/** Metres from the pad to the side and up, `u` from 0 at the pad to 1 where it comes from. */
export const reach = (p: Port, u: number): [x: number, y: number, z: number] => { const far = AWAY.far * u ** 2.2, a = p.from + 0.55 * u; return [p.x + Math.sin(a) * far, HOVER + AWAY.high * u ** 1.7, p.z + Math.cos(a) * far]; };
/** A drone on its way along that line, `along` from its seconds to 0 … 1, that stays `hover` metres over the ground. It leans against what slows it down, as real ones do. */
function glide(p: Port, along: (t: number) => number, t: number, ground: number, hover: number, home = p.yaw): Flight {
  const D = 0.12, [a, b, c] = [t - D, t, t + D].map((s) => reach(p, Math.max(0, Math.min(1, along(s))))), ax = (a[0] + c[0] - 2 * b[0]) / D ** 2, az = (a[2] + c[2] - 2 * b[2]) / D ** 2, vx = c[0] - a[0], vz = c[2] - a[2], u = along(t);
  // it looks where it flies, and over the pad at whoever has ordered
  const way = Math.hypot(vx, vz) > 1e-4 ? Math.atan2(vx, vz) : home, yaw = home + near(way - home) * soft((u - 0.05) / 0.35), s = Math.sin(yaw), k = Math.cos(yaw), lean = (v: number) => Math.max(-0.5, Math.min(0.5, Math.atan(v / 9.8)));
  return { x: b[0], y: ground + b[1] - HOVER + hover + Math.sin(t * 2.1) * 0.05, z: b[2], yaw, pitch: lean(ax * s + az * k) + Math.sin(t * 2.7) * 0.012, bank: lean(ax * k - az * s) + Math.sin(t * 1.9) * 0.015 };
}
const along = (t: number) => (t < TRIP.there ? 1 - t / TRIP.there : t < TRIP.leaves ? 0 : (t - TRIP.leaves) / (TRIP.gone - TRIP.leaves));
/** Where the drone with the parcel is, `ground` the height of the pad's ground; null when it is out of sight. */
export const parcelAt = (p: Port, t: number, ground: number): Flight | null => (t < 0 || t > TRIP.gone ? null : glide(p, along, t, ground, HOVER));
/** The press at a port: seconds until it is there, how long it waits for a statement, how long that is on the air, and in how many seconds it is gone. Metres over the ground at which it looks at somebody. */
export const TALKS = { there: 5, patience: 45, air: 11, gone: 5 } as const, FACE = 2.35;
export function pressAt(p: Port, { age, open }: { age: number; open: number }, ground: number): Flight | null {
  const u = (t: number) => { const o = open < 0 ? -1 : open + t; return t + age < TALKS.there && open < 0 ? 1 - (age + t) / TALKS.there : o > TALKS.air ? (o - TALKS.air) / TALKS.gone : open < 0 && age + t > TALKS.patience ? (age + t - TALKS.patience) / TALKS.gone : 0; };
  return u(0) > 1 ? null : glide(p, u, 0, ground, FACE);
}
/** The parcel: where its middle is, how far it is let down (0 under the drone, 1 on the pad), and whether the ropes still hold it. */
export function boxAt(p: Port, t: number, ground: number): { x: number; y: number; z: number; yaw: number; down: number; held: boolean } | null {
  if (t < 0) return null; const f = parcelAt(p, Math.min(t, TRIP.down), ground)!, down = soft((t - TRIP.lowers) / (TRIP.down - TRIP.lowers)), rest = ground + PAD.high + PARCEL * 0.5;
  if (t >= TRIP.down) return { x: p.x, y: rest, z: p.z, yaw: p.yaw, down: 1, held: t < TRIP.down + 0.5 };
  // on a long rope it swings a little, and not at all any more when it touches the pad
  const swing = Math.sin(t * 2.6) * 0.1 * Math.sin(Math.PI * down), hang = f.y - HOLDS; return { x: f.x + swing, y: hang + (rest - hang) * down, z: f.z + swing * 0.6, yaw: f.yaw, down, held: true };
}

/** What goes on at a port. `open`: seconds since the parcel was opened or the statement was given, below 0 until then. `from`: who has told of it, null for whoever is here. */
export interface Job { readonly what: What; thing: number; readonly gold: boolean; readonly from: number | null; age: number; open: number; heard: number }
/** What a port is asked for: a present, or the press. `thing` is which present, and which of the statements. */
export const GIFT = 0, PRESS = 1;
export type What = typeof GIFT | typeof PRESS;
const over = ({ what, age, open }: Job): boolean => (what === PRESS ? open > TALKS.air + TALKS.gone || (open < 0 && age > TALKS.patience + TALKS.gone) : open > OPENS.over || (open < 0 && age > TRIP.back));
/** Metres over the ground that one has to see there: all of the way down while the drone is over the pad, then only the parcel and what comes out of it. */
export function sight(job: Job | undefined): number { if (!job) return 2.5; const t = job.age; if (job.what === PRESS) return 6; return job.open >= 0 ? 2.5 + 0.35 * soft(job.open / 2) : t < TRIP.leaves ? HOVER + 2.1 - 1.5 * soft((t - TRIP.lowers) / 3) : 2.1 + (HOVER - 2.2) * (1 - soft((t - TRIP.leaves) / 1.6)); }
/** Seconds of silence after which what somebody else has told of is over, and by how many it may be wrong before it jumps. */
const LOST = 1.6, OFF = 0.35;
/** How much of the number of a row says what: port, which present or statement, whether it is about the opening, whether the drone is a golden one, and what it was called for. */
const THING = 16, OPEN = 512, GOLD = 1024, WHAT = 2048;
/** Metres from the desk, and from the middle of the pad, at which somebody can use them. */
export const AT_DESK = 1.7, AT_BOX = 2.5;

export class Drones {
  readonly ports: readonly Port[] = PORTS;
  readonly jobs = new Map<number, Job>();
  private readonly spots = PORTS.map((p) => ({ pad: ring(p.x, p.z, PAD.r), desk: ring(deskOf(p).x, deskOf(p).z, 0.42) }));
  /** heights of the ground, as soon as they are known */
  private readonly ground = new Map<number, number>();
  height(port: number): number | null { return this.ground.get(port) ?? null; }

  /** The port whose desk somebody stands at. */
  desk(x: number, z: number): number | null { const i = PORTS.findIndex((p) => { const d = deskOf(p, PAD.desk + 0.5); return Math.hypot(d.x - x, d.z - z) < AT_DESK; }); return i >= 0 && this.ground.has(i) ? i : null; }
  /** The port where a parcel of their own waits for whoever stands there. */
  box(x: number, z: number): number | null { for (const [i, j] of this.jobs) if (j.from === null && j.what === GIFT && j.open < 0 && j.age > TRIP.down + 0.3 && Math.hypot(PORTS[i].x - x, PORTS[i].z - z) < AT_BOX) return i; return null; }
  /** False as long as something else goes on there. */
  order(port: number, thing: number, gold = false, what: What = GIFT): boolean { if (this.jobs.has(port)) return false; this.jobs.set(port, { what, thing, gold, from: null, age: 0, open: -1, heard: 0 }); return true; }
  open(port: number): Job | null { const j = this.jobs.get(port); if (!j || j.what !== GIFT || j.from !== null || j.open >= 0 || j.age < TRIP.down) return null; j.open = 0; return j; }
  /** Something for the press, once it is there and listens. */
  say(port: number, thing: number): boolean { const j = this.jobs.get(port); if (!j || j.what !== PRESS || j.from !== null || j.open >= 0 || j.age < TALKS.there || j.age > TALKS.patience) return false; j.thing = thing; j.open = 0; return true; }

  update(dt: number, height: (x: number, z: number) => number | null) {
    PORTS.forEach((p, i) => { const y = height(p.x, p.z); if (y === null) this.ground.delete(i); else this.ground.set(i, y); });
    for (const [i, j] of this.jobs) { j.age += dt; if (j.open >= 0) j.open += dt; j.heard += dt; if (over(j) || (j.from !== null && j.heard > LOST)) this.jobs.delete(i); }
  }
  /** What somebody at x, z could run into. */
  solids(x: number, z: number): Solid[] {
    return PORTS.flatMap((p, i) => { const y = this.ground.get(i); if (y === undefined || Math.hypot(p.x - x, p.z - z) > 7) return []; const { pad, desk } = this.spots[i], j = this.jobs.get(i), out: Solid[] = [{ ring: pad, base: y - 1, top: y + PAD.high }, { ring: desk, base: y - 1, top: y + 1.5 }]; if (j?.what === GIFT && j.age > TRIP.down) out.push({ ring: ring(p.x, p.z, 0.3), base: y, top: y + PAD.high + PARCEL }); return out; });
  }
  tell(): Row[] {
    const out: Row[] = []; for (const [i, j] of this.jobs) if (j.from === null) { const row = { kind: DRONE, id: i + j.thing * THING + (j.gold ? GOLD : 0) + j.what * WHAT, turn: 0, busy: false, up: false, x: PORTS[i].x, y: j.age, z: PORTS[i].z, yaw: 0, a: 0, b: 0, c: 0 }; out.push(row); if (j.open >= 0) out.push({ ...row, id: row.id + OPEN, y: j.open }); } return out;
  }
  /** Of what others tell only the port, the present and the seconds count, and nobody can take away what somebody here has ordered. */
  hear(from: number, rows: readonly Row[]) {
    for (const r of rows) {
      if (r.kind !== DRONE) continue; const i = r.id % THING, thing = Math.floor((r.id % OPEN) / THING), what = r.id >> 11, opens = (r.id & OPEN) > 0, old = this.jobs.get(i); if (!PORTS[i] || (what !== GIFT && what !== PRESS) || r.y < 0 || r.y > TRIP.back || (old && old.from !== from)) continue;
      const j: Job = old?.what === what ? old : { what, thing, gold: (r.id & GOLD) > 0, from, age: opens ? TRIP.gone : r.y, open: -1, heard: 0 }; j.heard = 0; j.thing = thing;
      if (opens) { if (Math.abs(j.open - r.y) > OFF) j.open = r.y; } else { if (Math.abs(j.age - r.y) > OFF) j.age = r.y; if (r.y < TALKS.there) j.open = -1; } if (j !== old) this.jobs.set(i, j);
    }
  }
}
/** More presents or statements than that have no room in a row. */
export const THINGS_MOST = OPEN / THING;
function ring(x: number, z: number, r: number): number[] { return Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) * Math.PI) / 4; return [x + Math.sin(a) * r, z + Math.cos(a) * r]; }).flat(); }
