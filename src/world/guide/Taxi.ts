import { CatmullRomCurve3, type PerspectiveCamera, Vector3 } from 'three';
import { BOARDS, STILL, toStill } from '../city/places';
import { MEMORIAL } from '../city/format';
import type { Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';
import type { Mover } from '../core/mover';
import type { Crowd } from '../people/crowd';
import type { Cab } from '../play/seat';
import { findWay } from './way';
import type { Robot, Robots } from '../view/city/LifeRobots';

/** It turns into a taxi, waits, flies, comes down, and turns back. */
export type Phase = 'none' | 'form' | 'wait' | 'fly' | 'down' | 'back';
/** What it knows of the city: how high the ground is, and whether something as large as a car fits there. */
export interface Docks { height(x: number, z: number): number | null; dock(x: number, z: number): boolean }

/** Seconds of the transformation there and back, and how long it waits for somebody. */
const FORM = 5.2, BACK = 2.6, WAIT = 90;
/** Metres a second and a second squared; over the ground and over a roof; and how far from its end it looks for a place. */
const FAST = 40, PUSH = 11, LOW = 32, OVER = 7, SEEK = 150;
/** Metres around a target in which it may come down, half the size of the car with somebody beside it, and how high it floats when it waits. */
const AROUND = 170, HALF = 1.4, LONG = 2.8, FLOAT = 0.35;
const RINGS = [...STILL, { x: (MEMORIAL.x0 + MEMORIAL.x1) / 2, z: (MEMORIAL.z0 + MEMORIAL.z1) / 2, r: Math.hypot(MEMORIAL.x1 - MEMORIAL.x0, MEMORIAL.z1 - MEMORIAL.z0) / 2 }];
/** Metres that it stays away from them, if it does not begin or end nearer. */
const BERTH = 25;
const near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), soft = (k: number) => { const v = Math.max(0, Math.min(1, k)); return v * v * (3 - 2 * v); };
type At = readonly [x: number, z: number];

/** The search for a way of the robots, on a net that is so many times as wide. */
const WIDE = 16;
/** Around every memorial, not over it, unless it begins or ends beside one. */
export function route(a: At, b: At): At[] {
  const rings = RINGS.map(({ x, z, r }) => ({ x, z, r, wide: Math.min(BERTH, ...[a, b].map((e) => Math.hypot(e[0] - x, e[1] - z) - r - 0.5)) })).filter((s) => s.wide > 0);
  const free = (x: number, z: number, share = 1) => rings.every((s) => Math.hypot(x - s.x, z - s.z) > s.r + s.wide * share);
  const sees = (p: At, q: At) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 5); for (let k = 0; k <= n; k++) if (!free(p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n, 0.6)) return false; return true; };
  if (sees(a, b)) return [a, b];
  const job = findWay((x, z) => (free(x * WIDE, z * WIDE) ? 1 : null), a[0] / WIDE, a[1] / WIDE, b[0] / WIDE, b[1] / WIDE); let r = job.next(); while (!r.done) r = job.next();
  const all: At[] = [a]; for (let i = 2; i < (r.value?.length ?? 0); i += 2) all.push([r.value![i] * WIDE, r.value![i + 1] * WIDE]); all.push(b);
  // only the corners that are needed
  const way: At[] = [a]; for (let i = 0; i < all.length - 1;) { let k = all.length - 1; while (k > i + 1 && !sees(all[i], all[k])) k--; way.push(all[k]); i = k; }
  return way;
}

/** Nobody walks through the car. */
export function keepOut(cab: Cab, m: Mover) {
  if (cab.solid < 0.5 || m.y > cab.y + 1.6 || m.y < cab.y - 2.2) return;
  const s = Math.sin(cab.yaw), c = Math.cos(cab.yaw), dx = m.x - cab.x, dz = m.z - cab.z; let side = dx * c - dz * s, long = dx * s + dz * c; const a = HALF - Math.abs(side), b = LONG - Math.abs(long);
  if (a <= 0 || b <= 0) return;
  if (a < b) side += (side < 0 ? -1 : 1) * a; else long += (long < 0 ? -1 : 1) * b;
  m.x = cab.x + side * c + long * s; m.z = cab.z - side * s + long * c;
}

/** Room for the taxis among the passers-by: where one forms or comes down they jump aside, and as long as it stands there they walk around it. */
export class Kerb {
  private key = ''; private stands: readonly Solid[] = [];
  /** Gives back what is in their way, the same list for as long as nothing changes, see `block` in people/routes.ts. */
  clear(cabs: readonly Cab[], crowd: Pick<Crowd, 'people' | 'startle'>, height: (x: number, z: number) => number | null): readonly Solid[] {
    const low = cabs.map((c) => ({ c, s: Math.sin(c.yaw), k: Math.cos(c.yaw), up: c.y - (height(c.x, c.z) ?? -Infinity) })).filter((e) => e.up < 6);
    for (const { c, s, k, up } of low) if (c.morph < 1 || up > 1) for (const p of crowd.people) { const dx = p.x - c.x, dz = p.z - c.z; if (Math.abs(dx * k - dz * s) < HALF + 0.7 && Math.abs(dx * s + dz * k) < LONG + 0.5 && Math.abs(p.y - c.y) < 7) crowd.startle(p, c.x, c.z); }
    const here = low.filter((e) => e.c.morph > 0.3 && e.up < 1), key = here.map(({ c }) => [c.x, c.z, c.yaw * 4].map(Math.round).join()).join(' ');
    if (key !== this.key) { this.key = key; this.stands = here.map(({ c, s, k, up }) => ({ ring: [[-HALF, -LONG], [HALF, -LONG], [HALF, LONG], [-HALF, LONG]].flatMap(([a, b]) => [c.x + a * k + b * s, c.z - a * s + b * k]), base: c.y - up, top: c.y + 1.2 })); }
    return this.stands;
  }
}

/** One of the little robots as a flying taxi. Knows nothing of pictures: `solid` is how much of the car is there, `morph` how far its parts have come from the robot. */
export class Taxi {
  phase: Phase = 'none';
  x = 0; y = 0; z = 0; yaw = 0; pitch = 0; bank = 0; solid = 0; morph = 0;
  /** where it has come down or will, and the end of the flight */
  readonly spot = { x: 0, z: 0 }; readonly goal = { x: 0, z: 0 };
  onPhase: ((p: Phase) => void) | null = null;
  /** the transformation is a film */
  filmed = false;
  /** how many times as fast it flies; the others only see where it is, so for them it is the same flight */
  quick = 1;
  /** somebody has flown with it since it was called */
  rode = false;
  private t = 0; private speed = 0; private climb = 0; private gone = 0; private long = 1; private found = false; private fast = false;
  private curve: CatmullRomCurve3 | null = null; private who: Robot | null = null;
  private readonly from = { x: 0, z: 0, side: 0 }; private readonly p = new Vector3(); private readonly q = new Vector3();
  constructor(private readonly robots: Robots, private readonly docks: Docks) {}

  /** somebody sits in it */
  get aboard(): boolean { return this.phase === 'fly' || this.phase === 'down'; }
  get film(): boolean { return this.filmed && this.phase === 'form'; }
  private go(p: Phase) { this.phase = p; this.t = 0; this.onPhase?.(p); }
  /** The nearest place for a car around a point, as far from somebody as `clear` says. */
  private seek(x: number, z: number, most: number, clear?: { x: number; z: number }): At | null {
    for (let r = 0; r <= most; r += 1.5) for (let i = 0, n = Math.max(1, Math.ceil(r * 3)); i < n; i++) {
      const a = (i / n) * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if ((!clear || Math.hypot(px - clear.x, pz - clear.z) > 3.8) && toStill(px, pz) > 4 && this.docks.dock(px, pz)) return [px, pz];
    }
    return null;
  }

  /** A robot becomes a taxi beside somebody who stands at `x`, `z`; false where there is no room. */
  call(who: Robot, x: number, z: number, filmed: boolean): boolean {
    const at = this.phase === 'none' ? this.seek(who.x, who.z, 14, { x, z }) : null; if (!at) return false;
    this.robots.dismiss(); this.robots.cab = this.who = who; this.filmed = filmed; this.rode = false; this.solid = this.morph = this.pitch = this.bank = 0;
    Object.assign(this.from, { x: who.x, z: who.z, side: Math.atan2(x - at[0], z - at[1]) }); [this.spot.x, this.spot.z] = at;
    this.x = at[0]; this.z = at[1]; this.y = (this.docks.height(...at) ?? who.y) + FLOAT; this.yaw = this.from.side - Math.PI / 2;
    this.go('form'); return true;
  }
  ride(x: number, z: number) {
    if (this.phase !== 'wait') return;
    Object.assign(this.goal, { x, z }); this.found = this.fast = false; this.rode = true; this.speed = this.climb = 0; this.plan(route([this.x, this.z], [x, z])); this.go('fly');
  }
  /** Straight to the end, for whoever is in a hurry. */
  hurry() { if (this.phase === 'fly') { this.fast = true; this.gone = Math.max(this.gone, this.long - 2); } }
  private plan(way: readonly At[]) { this.curve = new CatmullRomCurve3(way.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal'); this.long = Math.max(0.01, this.curve.getLength()); this.gone = 0; }
  private at(metres: number, out: Vector3) { return this.curve!.getPointAt(Math.max(0, Math.min(1, metres / this.long)), out); }

  /** Before the camera looks at it. Whoever sits in it is taken along. */
  update(dt: number, g: Ground, m: Mover) {
    if (this.phase === 'none' || !dt) return;
    this.t += dt; const { t, who } = this;
    if (this.phase === 'form') {
      const roll = soft(t / 1), b = who!, spin = Math.max(0, t - 0.9);
      if (roll < 1) b.yaw += near(Math.atan2(this.spot.x - this.from.x, this.spot.z - this.from.z) - b.yaw) * Math.min(1, dt * 8);
      b.x = this.from.x + (this.spot.x - this.from.x) * roll; b.z = this.from.z + (this.spot.z - this.from.z) * roll; b.y = (this.docks.height(b.x, b.z) ?? b.y) + soft(spin * 1.6) * 0.45; if (spin) b.yaw += near(this.yaw - b.yaw) * Math.min(1, dt * 6); b.mood = Math.min(1, b.mood + dt * 3); b.tilt = 0;
      b.there = t < 2.7; this.morph = Math.max(0, Math.min(1, (t - 1.5) / 3.2)); this.solid = soft((t - 3.6) / 1.1);
      if (t >= FORM) { m.heading = this.from.side + Math.PI; this.go('wait'); }
    } else if (this.phase === 'wait') {
      keepOut(this, m); if (t > WAIT || Math.hypot(m.x - this.x, m.z - this.z) > 70) this.go('back');
    } else if (this.phase === 'fly') this.fly(dt, g);
    else if (this.phase === 'down') {
      const low = (this.docks.height(this.x, this.z) ?? this.y) + FLOAT, v = Math.min(13, 0.8 + (this.y - low) * 1.3);
      this.y = Math.max(low, this.y - v * dt); this.pitch *= 1 - Math.min(1, dt * 3); this.bank *= 1 - Math.min(1, dt * 3);
      if (this.y <= low) { this.leave(m); this.go('back'); return; }
    } else {
      keepOut(this, m); this.solid = 1 - soft((t - 1) / 0.6); this.morph = 1 - Math.max(0, Math.min(1, (t - 1) / (BACK - 0.2)));
      if (this.morph < 0.5) Object.assign(who!, { x: this.x, z: this.z, y: this.y - FLOAT + 0.45 * soft(this.morph * 2), yaw: this.yaw, tilt: 0, there: true });
      if (t >= 1 + BACK) { Object.assign(who!, { x: this.x, z: this.z, y: this.y - FLOAT, yaw: this.yaw, tilt: 0, stare: 0, bored: 6, way: 0, there: true }); this.robots.cab = this.who = null; this.go('none'); }
    }
    if (this.aboard) Object.assign(m, { x: this.x, y: this.y, z: this.z, vx: 0, vy: 0, vz: 0, heading: this.yaw, grounded: true });
  }
  /** How high it has to be there: over the ground and over every roof. */
  private need(g: Ground, x: number, z: number): number {
    let top = (g.height(x, z) ?? this.y - LOW) + LOW; g.near(x, z, 8, (s) => { top = Math.max(top, s.top + OVER); }); return top;
  }
  private fly(dt: number, g: Ground) {
    const { p, q, goal } = this, left = this.long - this.gone; let want = -Infinity, now = -Infinity;
    if (!this.found && left < SEEK && this.docks.height(goal.x, goal.z) !== null) {
      const at = this.seek(goal.x, goal.z, AROUND);
      // in the middle of the water or on a large roof: the nearest famous place always has room
      if (at) { this.found = true; [this.spot.x, this.spot.z] = at; this.at(this.gone + Math.min(20, left / 2), q); const way: At[] = [[this.x, this.z], at]; if (left > 45) way.splice(1, 0, [q.x, q.z]); this.plan(way); } else {
        const b = BOARDS.filter((e) => !e.calm).reduce((a, e) => (Math.hypot(e.x - goal.x, e.z - goal.z) < Math.hypot(a.x - goal.x, a.z - goal.z) ? e : a));
        if (b.x === goal.x && b.z === goal.z) goal.x += 40; else { goal.x = b.x; goal.z = b.z; }
        this.plan(route([this.x, this.z], [goal.x, goal.z]));
      }
    }
    if (this.fast && this.found) { this.x = this.spot.x; this.z = this.spot.z; this.y = this.docks.height(this.x, this.z)! + 12; this.go('down'); return; }
    for (const d of [0, 8, 16, 26, 40, 60, 85]) { this.at(this.gone + d, q); const h = this.need(g, q.x, q.z); want = Math.max(want, h); if (d <= 26) now = Math.max(now, h); }
    // it goes on only as far as it is above what comes next, and never past its end
    const rest = this.long - this.gone, most = Math.min(FAST * this.quick, Math.sqrt(2 * PUSH * rest) + 0.4) * soft(1 - (now - 1 - this.y) / 12), old = this.speed;
    this.speed += Math.max(-PUSH * 3 * dt, Math.min(PUSH * this.quick * dt, most - this.speed)); this.speed = Math.min(this.speed, Math.max(most, 0)); this.gone = Math.min(this.long, this.gone + this.speed * dt);
    this.climb += (Math.max(-9, Math.min(17, (want - this.y) * 1.3)) - this.climb) * Math.min(1, dt * 2.6); this.y += this.climb * dt;
    this.at(this.gone, p); this.at(this.gone + 3, q); this.x = p.x; this.z = p.z;
    const turn = Math.hypot(q.x - p.x, q.z - p.z) > 0.5 ? near(Math.atan2(q.x - p.x, q.z - p.z) - this.yaw) : 0, by = Math.sign(turn) * Math.min(Math.abs(turn) * 2.5, 1.6); this.yaw += by * dt;
    this.bank += (Math.max(-0.4, Math.min(0.4, by * this.speed * 0.02)) - this.bank) * Math.min(1, dt * 3); this.pitch += (Math.max(-0.16, Math.min(0.16, ((old - this.speed) / dt) * 0.012 + this.climb * 0.006)) - this.pitch) * Math.min(1, dt * 3);
    if (this.found && this.long - this.gone < 0.05) this.go('down');
  }
  /** Out on the left side, where a dock always has room. */
  private leave(m: Mover) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), x = this.x + c * (HALF + 0.5), z = this.z - s * (HALF + 0.5);
    Object.assign(m, { x, z, y: this.docks.height(x, z) ?? this.y, vx: 0, vy: 0, vz: 0, heading: this.yaw, grounded: true });
  }
  /** The camera of the film: close to the robot, then back and around to the front of the car, beside whoever has called it. */
  look(lens: PerspectiveCamera, g: Ground) {
    const { t, x, z, y, from } = this, k = soft((t - 0.6) / 2.6), a = from.side - 0.55 - 0.6 * soft(t / FORM), far = 1.9 + 3.9 * k, up = 0.22 + 0.8 * k, cy = y + 0.25 + 0.5 * k, l = Math.hypot(far, up), dx = (Math.sin(a) * far) / l, dy = up / l, dz = (Math.cos(a) * far) / l, room = g.sweep(x, cy, z, dx, dy, dz, l, 0.25);
    lens.position.set(x + dx * room, cy + dy * room, z + dz * room); lens.lookAt(x, cy, z);
  }
}
