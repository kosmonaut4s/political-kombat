import type { Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';
import { BODY, type Mover, STEP_SECONDS, type Wish } from '../core/mover';
import { PLATFORM } from './area';
import { rideOn, rodeOn, stepsNear } from './escalator';
import { CAR, type Car, carSolids, DAY, fromCar, renumber, toCar, type Train, trainAt, trainsNear, within } from './trains';

/** Metres around the player within which a car is something to run into. */
const AROUND = 13;
/** Seconds before a train is there at which somebody on its rails gets out of its way, and metres they need beside it. */
const EARLY = 1.7, ASIDE = CAR.wide + BODY.radius + 0.1;
export interface Aboard { line: string; k: number; car: number }

/** The player among the trains: they are carried along by the one they are in, and get out of the way of the others. */
export class Rider {
  /** the train and the car somebody is in */
  aboard: Aboard | null = null;
  /** somebody stood on the rails when a train came */
  onHorn: (() => void) | null = null;
  /** somebody has got in, with the train; or out, with null */
  onBoard: ((t: Train | null) => void) | null = null;
  /** the train somebody is in is on its way to its next stop */
  onNext: ((t: Train) => void) | null = null; private told: string | null = null;
  private then: number | null = null; private last = 0; private dodges = 0;
  /** the car as the last picture showed it */
  private seen: { a: Aboard; yaw: number } | null = null;

  /** Nobody is down there any more. */
  leave() { this.then = null; this.seen = null; if (this.aboard) { this.aboard = null; this.onBoard?.(null); } }

  /** One step of the simulation, which ends at the time `day`: `go` moves somebody by what they do themselves. */
  step(day: number, m: Mover, w: Wish, g: Ground, go: () => void) {
    let then = this.then === null ? day : this.last; const { aboard: on } = this;
    if (on) {
      // the day begins anew: the train is the same, and only its number is another one
      const days = Math.round((then - day) / DAY); if (days) { on.k = renumber(on.line, on.k, days); then -= days * DAY; if (this.seen) this.seen.a = on; }
      carry(m, trainAt(on.line, on.k, then).cars[on.car], trainAt(on.line, on.k, day).cars[on.car]);
    }
    else if (day > then && day - then < 1) rideOn(m, day, day - then);
    this.then = then; this.last = day;
    const near = trainsNear(day, m.x, m.y, m.z, AROUND + 45); g.moving = [...near.flatMap((t) => around(t, m.x, m.z)), ...stepsNear(day, m)];
    if (!on) for (const t of near) this.dodge(t, m, w, g);
    go();
    const t = near.find((e) => within(e, m.x, m.y, m.z) >= 0), car = t ? within(t, m.x, m.y, m.z) : -1;
    if (t && on && t.line === on.line && t.k === on.k) on.car = car; else if (t || on) { this.aboard = t ? { line: t.line, k: t.k, car } : null; this.seen = null; this.told = t?.at ? null : t?.next ?? null; this.onBoard?.(t ?? null); }
    if (t && this.aboard) { if (t.at) this.told = null; else if (t.next && t.v > 5 && this.told !== t.next) { this.told = t.next; this.onNext?.(t); } }
    this.dodges -= STEP_SECONDS;
  }
  /** The time that a picture shows which lies between the last two steps. */
  shown(alpha: number, day: number): number { const { then, last } = this; return then === null || Math.abs(day - last) > 1 ? day : then + (last - then) * alpha; }
  /** Puts the cars where a picture shows them, so that the camera meets their walls there, and says how far theirs has turned since the last picture. */
  settle(at: number, m: Mover, g: Ground): number {
    const { aboard: a, seen } = this; if (!a) { this.seen = null; return 0; }
    const t = trainAt(a.line, a.k, at), { yaw } = t.cars[a.car]; g.moving = around(t, m.x, m.z); const by = seen?.a === a ? Math.atan2(Math.sin(yaw - seen.yaw), Math.cos(yaw - seen.yaw)) : 0; this.seen = { a, yaw }; return by;
  }
  /** Whoever is on the rails when a train comes runs to the side where there is room. Nobody gets hurt. */
  private dodge(t: Train, m: Mover, w: Wish, g: Ground) {
    if (t.v < 0.05 || m.y > t.cars[0].y + PLATFORM.high - 0.1) return;
    const dir = t.back ? -1 : 1, front = t.cars[t.back ? t.cars.length - 1 : 0]; let c = t.cars[0]; for (const e of t.cars) if (Math.hypot(e.x - m.x, e.z - m.z) < Math.hypot(c.x - m.x, c.z - m.z)) c = e;
    const [side, ahead] = toCar(c, m.x, m.z), far = toCar(front, m.x, m.z)[1] * dir - CAR.long; if (Math.abs(side) > ASIDE || far > 3 + t.v * EARLY || Math.abs(ahead) > (far > 0 ? Infinity : CAR.long + 1)) return;
    const free = (s: number) => { const [x, z] = fromCar(c, s * (ASIDE + 0.02), ahead); let ok = true; g.near(x, z, BODY.radius - 0.02, (o) => { if (o.top > m.y + BODY.step && o.base < m.y + BODY.height && !g.moving.includes(o)) ok = false; }); return ok; };
    const s = [Math.sign(side) || 1, -(Math.sign(side) || 1)].find(free) ?? 1, [x, z] = fromCar(c, s * (ASIDE + 0.4), ahead), l = Math.hypot(x - m.x, z - m.z) || 1; Object.assign(w, { x: (x - m.x) / l, z: (z - m.z) / l, run: true, jump: false });
    if (this.dodges <= 0) { this.dodges = 5; this.onHorn?.(); }
  }
}
const around = (t: Train, x: number, z: number): Solid[] => t.cars.flatMap((c, i) => (Math.hypot(c.x - x, c.z - z) < AROUND ? carSolids(t, i) : []));
/** Takes somebody along with their car: where they stand in it, which way they look and how they go there stay as they are. */
export function carry(m: Mover, a: Car, b: Car) {
  const [left, ahead] = toCar(a, m.x, m.z), [x, z] = fromCar(b, left, ahead), by = b.yaw - a.yaw, s = Math.sin(by), c = Math.cos(by), { vx, vz } = m;
  Object.assign(m, { x, y: m.y + b.y - a.y, z, vx: vx * c + vz * s, vz: vz * c - vx * s, heading: Math.atan2(Math.sin(m.heading + by), Math.cos(m.heading + by)) });
}

/** Somebody else, who is told of a moment late. A train has gone on since then: whoever is in one is put where they are in their car now, and whoever stands still in it stays there to the hair. */
export class Fellow {
  private a: (Aboard & { left: number; ahead: number }) | null = null; private last = 0;
  /** `late`: seconds that `at` is behind the time `day`. */
  put(at: { x: number; y: number; z: number; heading: number; speed: number }, late: number, day: number, dt: number) {
    if (Math.abs(day - this.last) > 1) this.a = null; this.last = day; let { a } = this;
    // nobody knows exactly how late it is: at full speed that is a metre or two along the train
    const inside = (c: Car, more: number) => { const [l, m] = toCar(c, at.x, at.z), h = at.y - c.y - PLATFORM.high; return Math.abs(l) < CAR.inner + 0.1 && Math.abs(m) < CAR.long + more && h > -0.3 && h < CAR.room; };
    let then = a && trainAt(a.line, a.k, day - late); // the doors are shut while it goes, so whoever was in it still is, even when a slow device or line tells it much later
    if (a && then && !inside(then.cars[a.car], then.v)) a = then = null;
    if (!then) { then = trainsNear(day - late, at.x, at.y, at.z, 12).find((t) => t.cars.some((c) => inside(c, t.v / 8))) ?? null; if (then) { const { cars } = then, far = cars.map((c) => Math.abs(toCar(c, at.x, at.z)[1])), car = far.indexOf(Math.min(...far)), [left, ahead] = toCar(cars[car], at.x, at.z); a = { line: then.line, k: then.k, car, left, ahead }; } }
    this.a = a; if (!a || !then) { rodeOn(at, day, late); return; }
    const old = then.cars[a.car], goes = trainAt(a.line, a.k, day), now = goes.cars[a.car], [l, m] = toCar(old, at.x, at.z);
    // their place is learned while the train stands: once it goes, what a slow device tells may already be from further on
    if (then.v < 0.3 && goes.v < 0.05) { const k = 1 - Math.exp(-6 * dt); a.left += (l - a.left) * k; a.ahead += (m - a.ahead) * k; if (at.speed > 0.1) { a.left = l; a.ahead = m; } }
    // at full speed what is heard jumps to and fro by a metre: who walks goes on as they walk, and is only drawn slowly to where they are said to be
    else { if (at.speed > 0.1) { const by = at.heading - old.yaw, k = dt / 2; a.left += Math.sin(by) * at.speed * dt + (l - a.left) * k; a.ahead += Math.cos(by) * at.speed * dt + (m - a.ahead) * k; } const w = CAR.inner - 0.3, long = CAR.long - 0.5; a.left = Math.max(-w, Math.min(w, a.left)); a.ahead = Math.max(-long, Math.min(long, a.ahead)); }
    const [x, z] = fromCar(now, a.left, a.ahead); Object.assign(at, { x, z, heading: at.heading + now.yaw - old.yaw });
  }
}
