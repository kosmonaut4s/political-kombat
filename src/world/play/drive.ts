import type { Ground } from '../core/Ground';
import { type Mover, round, STEP_SECONDS } from '../core/mover';
import { type Driven, isCar, type Ride } from './seat';

/** How something drives. Metres, seconds, radians. */
export interface Drive {
  /** metres a second, with the turbo, and backwards */ top: number; turbo: number; back: number;
  /** metres a second squared: gaining speed, braking, rolling out */ push: number; brake: number; coast: number;
  /** radius of the tightest bend; how much of a bend it can take at speed, metres a second squared; how quickly it answers, a second */ round: number; hold: number; quick: number;
  /** share of the slide sideways that is lost in a second, usually and with the handbrake */ grip: number; slide: number;
  /** the body: circles of this radius, so far before and behind the middle; its height */ wide: number; long: number; high: number;
  /** steps of its drive: between two of them it takes a breath */ gears: number;
  /** metres it floats above the road, 0 on wheels; how far it leans in a bend; metres the camera is further back */ float: number; lean: number; away: number;
}
const car = (o: Partial<Drive>): Drive => ({ top: 19, turbo: 31, back: 6, push: 8.5, brake: 20, coast: 2.4, round: 4.6, hold: 15, quick: 5, grip: 6.5, slide: 1.1, wide: 0.92, long: 1.45, high: 1.5, gears: 4, float: 0.32, lean: 0.16, away: 3.4, ...o });
export const DRIVES: Readonly<Record<Ride, Drive>> = {
  scooter: { top: 6.5, turbo: 10, back: 1.4, push: 5, brake: 10, coast: 1.6, round: 1.3, hold: 8, quick: 9, grip: 11, slide: 2.4, wide: 0.3, long: 0.3, high: 1.8, gears: 1, float: 0, lean: 0.3, away: 0.7 },
  bike: { top: 9, turbo: 14, back: 1.4, push: 5, brake: 11, coast: 1.1, round: 1.7, hold: 9, quick: 8, grip: 11, slide: 2.2, wide: 0.3, long: 0.5, high: 1.8, gears: 1, float: 0, lean: 0.38, away: 1.1 },
  moto: { top: 18, turbo: 29, back: 2, push: 10, brake: 17, coast: 2, round: 2.8, hold: 14, quick: 7, grip: 8, slide: 1.5, wide: 0.34, long: 0.75, high: 1.8, gears: 5, float: 0, lean: 0.62, away: 2 },
  hover: { top: 20, turbo: 34, back: 4, push: 11, brake: 15, coast: 1.7, round: 3.2, hold: 13, quick: 6, grip: 4.6, slide: 0.9, wide: 0.4, long: 0.8, high: 1.8, gears: 1, float: 0, lean: 0.56, away: 2.3 },
  'car-taxi': car({ long: 1, high: 1.7 }),
  'car-sedan': car({}),
  'car-racer': car({ top: 25, turbo: 42, push: 13, brake: 25, hold: 21, quick: 6.5, grip: 6, gears: 6, high: 1.3, float: 0.24, lean: 0.12 }),
  'car-van': car({ top: 16, turbo: 24, push: 6.5, hold: 11, quick: 4, long: 1.8, high: 2.6, lean: 0.2, away: 4.6 }),
  'car-limo': car({ top: 20, turbo: 30, round: 6.6, quick: 4, long: 2.4, lean: 0.13, away: 4.8 }),
  'car-patrol': car({ top: 23, turbo: 38, push: 11, brake: 23, hold: 18, high: 1.7 }),
  'car-bus': car({ top: 14, turbo: 21, back: 4, push: 4.5, brake: 13, round: 8.5, hold: 8, quick: 2.8, wide: 1.25, long: 4.1, high: 4.2, float: 0.36, lean: 0.09, away: 8.5 }),
  'car-retro': car({ top: 13, turbo: 23, push: 5, brake: 12, round: 3.8, hold: 10, long: 1.05, high: 1.7, lean: 0.24 }),
  'car-sweeper': car({ top: 10, turbo: 18, push: 5, brake: 13, round: 3.6, hold: 9, long: 1.6, high: 2.6, lean: 0.15, away: 4.2 }),
  'car-stage': car({ top: 13, turbo: 21, push: 5, brake: 12, round: 6, hold: 9, quick: 3.4, wide: 1.05, long: 1.85, high: 2.7, lean: 0.17, away: 4.8 }),
  // on the water and on rails they move in ways of their own, see hull.ts
  'boat-taxi': { top: 8.5, turbo: 13, back: 2.6, push: 2.3, brake: 2.8, coast: 0.28, round: 8, hold: 3.4, quick: 1.5, grip: 0.75, slide: 0.75, wide: 1.4, long: 2, high: 2.2, gears: 1, float: 0, lean: 0.1, away: 6.5 },
  'boat-police': { top: 12.5, turbo: 19, back: 3.4, push: 3.6, brake: 3.6, coast: 0.28, round: 8, hold: 5, quick: 1.9, grip: 0.85, slide: 0.85, wide: 1.4, long: 2, high: 2.2, gears: 1, float: 0, lean: 0.12, away: 7 },
  tram: { top: 13, turbo: 13, back: 0, push: 1.3, brake: 2.8, coast: 0.1, round: 20, hold: 1.5, quick: 1, grip: 9, slide: 9, wide: 1.3, long: 9.2, high: 3.1, gears: 1, float: 0, lean: 0.02, away: 10 },
  // high in the air, see soar.ts
  'sky-car': { top: 26, turbo: 42, back: 7, push: 10, brake: 16, coast: 3, round: 8, hold: 22, quick: 3.5, grip: 2.6, slide: 2.6, wide: 0.95, long: 1.5, high: 1.5, gears: 1, float: 0.35, lean: 0.34, away: 4.6 },
  'sky-parcel': { top: 13, turbo: 19, back: 6, push: 8, brake: 11, coast: 5, round: 2, hold: 14, quick: 6, grip: 4, slide: 4, wide: 0.9, long: 0.3, high: 2.4, gears: 1, float: 0, lean: 0.4, away: 2.6 },
  'sky-ship': { top: 13, turbo: 18, back: 3, push: 1.6, brake: 1.8, coast: 0.15, round: 60, hold: 2, quick: 0.6, grip: 0.5, slide: 0.5, wide: 19, long: 53, high: 43, gears: 1, float: 0, lean: 0.05, away: 92 },
};

/** What the driver wants: gas (-1 brakes and goes backwards), to the right (-1 to 1), the handbrake and the turbo. */
export interface Wants { gas: number; right: number; hand: boolean; turbo: boolean }
/** How it moves just now, besides what a Mover knows. */
export interface Motion {
  /** metres a second forwards and to the right */ speed: number; side: number;
  /** where the wheel is, -1 to 1, and radians a second it turns to the right */ wheel: number; turn: number;
  /** what is left in the tank of the turbo, 0 to 1, and whether it burns; an empty one has to fill up a little first */ tank: number; burns: boolean; dry: boolean;
  /** metres a second at which it has met something in the last step */ hit: number;
  /** which step it drives in, from 1 on, 0 backwards; how high it turns, 0 to 1; seconds until the next step takes hold */ gear: number; revs: number; shift: number;
  /** seconds in the air, and metres a second downwards at which it has come down in the last step */ air: number; down: number;
}
export const still = (speed = 0): Motion => ({ speed, side: 0, wheel: 0, turn: 0, tank: 1, burns: false, dry: false, gear: 1, revs: 0, shift: 0, hit: 0, air: 0, down: 0 });

/** Seconds the turbo lasts, and until it is full again; share it needs to begin again. */
const LASTS = 3.2, FILLS = 7, AGAIN = 0.25;
/** Metres: what it climbs without a hit, what it follows downwards; rise by distance that is a wall; and how much of a hit comes back. */
const CURB = 0.4, FOLLOW = 0.45, STEEP = 1.1, BOUNCE = 0.32, GRAVITY = 18, SKIN = 1e-3;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), to = (v: number, aim: number, most: number) => v + clamp(aim - v, -most, most);

/** The step for a speed. Down again only when it is clearly slower, or it would hunt to and fro. */
function shifts(d: Drive, q: Motion) {
  const v = Math.abs(q.speed), n = d.gears, most = d.turbo * 0.94, end = (g: number) => most * (g / n) ** 1.25; q.shift = Math.max(0, q.shift - STEP_SECONDS);
  if (q.speed < -0.3) { q.gear = 0; q.revs = Math.min(1, v / d.back) * 0.7; return; }
  if (q.gear < 1) q.gear = 1;
  if (q.gear < n && v > end(q.gear)) { q.gear++; q.shift = 0.13; } else if (q.gear > 1 && v < end(q.gear - 1) * 0.82) q.gear--;
  const low = q.gear > 1 ? end(q.gear - 1) * 0.55 : 0; q.revs += (clamp((v - low) / (end(q.gear) - low), 0, 1) - q.revs) * 0.3;
}

/** The places of the circles along the body. */
const spots = (d: Drive): number[] => { const n = Math.max(2, Math.ceil((2 * d.long) / (d.wide * 1.3)) + 1); return Array.from({ length: n }, (_, i) => d.long - (2 * d.long * i) / (n - 1)); };
const SPOTS = Object.fromEntries(Object.entries(DRIVES).map(([k, d]) => [k, spots(d)])) as Record<Ride, number[]>;
/** The highest place that it can stand on, for one circle of it. */
function under(g: Ground, x: number, y: number, z: number, r: number): number | null {
  let h = g.height(x, z); if (h !== null) g.near(x, z, r, (s) => { if (s.top <= y + CURB && s.top > h!) h = s.top; });
  return h;
}
/** Whether the whole of it has room there. */
export function fits(g: Ground, kind: Ride, x: number, z: number, heading: number): boolean {
  const d = DRIVES[kind], s = Math.sin(heading), c = Math.cos(heading), y = g.height(x, z); if (y === null) return false;
  return SPOTS[kind].every((l) => {
    const px = x + s * l, pz = z + c * l, h = g.height(px, pz); if (h === null || Math.abs(h - y) > 0.3 + Math.abs(l) * 0.5) return false;
    let free = true; g.near(px, pz, d.wide, (o) => { if (o.top > h + CURB && o.base < h + d.high) free = false; }); return free;
  });
}

/** One step of a sixtieth of a second. The same start and the same wishes always lead to the same end. */
export function drive(kind: Ride, m: Mover, q: Motion, w: Wants, g: Ground): void {
  const d = DRIVES[kind], dt = STEP_SECONDS, on = m.grounded, gas = clamp(w.gas, -1, 1), right = clamp(w.right, -1, 1); q.hit = q.down = 0;

  // --- the turbo and its tank
  if (q.tank <= 0) q.dry = true; else if (q.tank > AGAIN) q.dry = false;
  q.burns = w.turbo && gas > 0.2 && !q.dry && q.speed > -0.5; q.tank = clamp(q.tank + (q.burns ? -dt / LASTS : dt / FILLS), 0, 1);

  // --- the wheels can only hold so much: who brakes hard or burns the turbo in a bend has less left for the bend
  const load = on ? Math.min(1, Math.max(gas < -0.05 && q.speed > 3 ? -gas : 0, q.burns ? 0.55 : 0)) : 0, left = Math.sqrt(1 - 0.55 * load * load);

  // --- along the way it looks
  let s = Math.sin(m.heading), c = Math.cos(m.heading);
  q.speed = m.vx * s + m.vz * c; q.side = -m.vx * c + m.vz * s;
  const v = q.speed, limit = q.burns ? d.turbo : d.top * Math.max(0.35, Math.abs(gas));
  if (on) {
    const slope = (() => { const a = g.height(m.x + s * 0.8, m.z + c * 0.8), b = g.height(m.x - s * 0.8, m.z - c * 0.8); return a === null || b === null ? 0 : clamp((a - b) / 1.6, -0.6, 0.6); })();
    if (gas > 0.05 && v < -0.2) q.speed = to(v, 0, d.brake * gas * dt);
    // it pulls hard at first and less the closer it is to what it can do
    else if (gas > 0.05 && v < limit) q.speed = Math.min(limit, v + d.push * (q.burns ? 1.7 : 1) * (0.25 + 0.75 * (1 - (v / limit) ** 2)) * (q.shift > 0 ? 0.15 : 1.12) * Math.max(0.4, gas) * dt);
    else if (gas < -0.05) q.speed = v > 0.2 ? to(v, 0, d.brake * -gas * dt) : to(v, d.back * gas, d.push * 0.6 * dt);
    else q.speed = to(v, gas > 0.05 ? limit : 0, (d.coast + Math.abs(v) * 0.09) * dt);
    if (w.hand) q.speed = to(q.speed, 0, d.brake * 0.32 * dt);
    if (Math.abs(q.speed) > 0.3 || Math.abs(gas) > 0.05) q.speed -= slope * 5 * dt;
  }

  // --- round the bend: at walking pace as tight as it can, at speed as much as it can hold
  q.wheel = to(q.wheel, right, (Math.abs(right) > Math.abs(q.wheel) ? d.quick : d.quick * 1.6) * dt);
  const fast = Math.abs(q.speed), most = Math.min(fast / d.round, (d.hold * left) / Math.max(1, fast)) * (w.hand && fast > 4 ? 1.55 : 1);
  q.turn += ((on ? q.wheel * most * Math.sign(q.speed || 1) : q.turn) - q.turn) * (1 - Math.exp(-dt * d.quick * 2));
  const from = m.heading; m.heading = round(m.heading - q.turn * dt);

  // what it did sideways it keeps for a while: that is the drift. Most of it goes on forwards
  s = Math.sin(m.heading); c = Math.cos(m.heading);
  const a = Math.sin(from), b = Math.cos(from), vx = a * q.speed - b * q.side, vz = b * q.speed + a * q.side;
  q.speed = vx * s + vz * c; q.side = -vx * c + vz * s;
  if (on) { const kept = q.side * Math.exp(-dt * (w.hand ? d.slide : d.grip * left * left)); q.speed += Math.sign(q.speed) * (Math.abs(q.side) - Math.abs(kept)) * 0.35; q.side = kept; if (Math.abs(q.side) < 0.02) q.side = 0; if (Math.abs(q.speed) < 0.05 && Math.abs(gas) < 0.05) q.speed = 0; }
  m.vx = s * q.speed - c * q.side; m.vz = c * q.speed + s * q.side;

  shifts(d, q);

  // --- out of the walls, every circle for itself: whoever scrapes along one with the nose is turned by it
  const x0 = m.x, z0 = m.z; let stuck = false;
  m.x += m.vx * dt; m.z += m.vz * dt;
  for (let i = 0; i < 5; i++) {
    let deep = SKIN, nx = 0, nz = 0, at = 0; s = Math.sin(m.heading); c = Math.cos(m.heading);
    for (const l of SPOTS[kind]) g.near(m.x + s * l, m.z + c * l, d.wide, (o, e) => { if (o.top > m.y + CURB && o.base < m.y + d.high && d.wide - e.d > deep) { deep = d.wide - e.d; nx = e.nx; nz = e.nz; at = l; } });
    if (deep === SKIN) { stuck = false; break; }
    stuck = i === 4; m.x += nx * deep; m.z += nz * deep;
    const into = m.vx * nx + m.vz * nz; if (into >= 0) continue;
    q.hit = Math.max(q.hit, -into); m.vx -= (1 + BOUNCE) * into * nx; m.vz -= (1 + BOUNCE) * into * nz;
    m.heading = round(m.heading + clamp((at / d.long) * (nx * c - nz * s) * -into * 0.02, -0.06, 0.06));
  }
  // the world ends, it is too steep, or it is too narrow
  s = Math.sin(m.heading); c = Math.cos(m.heading);
  const here = g.height(x0, z0), ends = SPOTS[kind].some((l) => g.height(m.x + s * l, m.z + c * l) === null), next = g.height(m.x, m.z), way = Math.hypot(m.x - x0, m.z - z0);
  if (stuck || ends || (here !== null && next !== null && m.grounded && way > 1e-4 && next - here > STEEP * way)) { q.hit = Math.max(q.hit, Math.hypot(m.vx, m.vz)); m.x = x0; m.z = z0; m.heading = from; m.vx *= -BOUNCE; m.vz *= -BOUNCE; q.turn = 0; s = Math.sin(from); c = Math.cos(from); }
  q.speed = m.vx * s + m.vz * c; q.side = -m.vx * c + m.vz * s;

  // --- up and down: it follows the road, and flies where that falls away faster than it can fall
  let floor = -Infinity; for (const l of [0, d.long * 0.8, -d.long * 0.8]) floor = Math.max(floor, under(g, m.x + s * l, m.y, m.z + c * l, d.wide * 0.6) ?? -Infinity);
  if (floor === -Infinity) return;
  if (m.grounded && floor < m.y - FOLLOW * Math.min(1, 0.25 + 4 / (1 + fast))) { m.grounded = false; m.vy = 0; }
  if (m.grounded) { m.vy = 0; m.y = floor > m.y ? Math.min(floor, m.y + Math.max(0.06, fast * 0.03)) : Math.max(floor, m.y - 0.1); q.air = 0; return; }
  q.air += dt; m.vy -= GRAVITY * dt; m.y += m.vy * dt;
  if (m.y <= floor) { q.down = -m.vy; m.y = floor; m.vy = 0; m.grounded = true; q.air = 0; }
}

/** What the others can be told of it is where it is: how it leans, slides and burns is made out of that, for everybody in the same way. */
export class Bearing {
  /** radians: into the bend, nose down */ roll = 0; pitch = 0;
  /** where the bars are, -1 to 1 to the right; radians the wheels have rolled; metres a second sideways and forwards; m/s2 */ wheel = 0; spin = 0; side = 0; speed = 0; gain = 0;
  /** 0 to 1: brakes, turbo */ brake = 0; burn = 0;
  /** metres the body stands higher than its springs would have it; 0 to 1: how hot the brakes are */ rise = 0; heat = 0;
  /** what is bent: which way from the middle and how much, 0 to 1. The metal remembers its shape and slowly goes back into it */ hurtX = 0; hurtZ = 0;
  private was: { x: number; y: number; z: number; heading: number } | null = null;
  /** how fast the springs move, and how fast it went in the picture before */
  private rolls = 0; private nods = 0; private rises = 0; private vx = 0; private vy = 0; private vz = 0; private fresh = true;
  constructor(readonly kind: Ride) {}
  update(dt: number, p: { x: number; y: number; z: number; heading: number }, g: Ground) {
    const { was, kind } = this, d = DRIVES[kind]; this.was = { x: p.x, y: p.y, z: p.z, heading: p.heading };
    if (!was || dt <= 0) return;
    const vx = (p.x - was.x) / dt, vz = (p.z - was.z) / dt; if (Math.hypot(vx, vz) > 90) { this.fresh = true; return; }
    const k = 1 - Math.exp(-dt * 9), s = Math.sin(p.heading), c = Math.cos(p.heading), before = this.speed, turn = -round(p.heading - was.heading) / dt;
    this.speed += (vx * s + vz * c - this.speed) * (1 - Math.exp(-dt * 18)); this.side += (-vx * c + vz * s - this.side) * k;
    this.gain += ((this.speed - before) / dt - this.gain) * k; this.spin = (this.spin + (this.speed * dt) / 0.34) % (Math.PI * 200);
    const bend = clamp((turn * this.speed) / 14, -1, 1), sharp = clamp((turn * d.round) / Math.max(1.2, Math.min(8, Math.abs(this.speed))) * 2.2, -1, 1);
    this.wheel += (sharp - this.wheel) * k;
    const a = g.height(p.x + s * d.long, p.z + c * d.long), b = g.height(p.x - s * d.long, p.z - c * d.long), hill = a === null || b === null ? 0 : clamp(Math.atan2(a - b, 2 * d.long), -0.45, 0.45);
    // the body hangs in springs: it goes too far, comes back and settles; a rider keeps it calmer. In the air the nose follows the way it flies
    const vy = clamp((p.y - was.y) / dt, -14, 14), under = g.height(p.x, p.z), flies = under !== null && p.y > under + 0.5, soft = isCar(kind) ? 9 / Math.sqrt(Math.max(1, d.long / 1.45)) : 13, calm = isCar(kind) ? 0.42 : 0.8, n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
    const nose = (flies && Math.abs(this.speed) > 3 ? clamp(Math.atan2(vy, Math.abs(this.speed)) * 0.6, -0.4, 0.4) : hill) + clamp(this.gain * 0.012, -0.11, 0.09);
    if (!this.fresh) {
      this.rises = clamp(this.rises - (vy - this.vy) * 0.55, -3, 3);
      // a blow, far harder than any brake: it bends the side from which it came
      const ax = vx - this.vx, az = vz - this.vz, blow = Math.hypot(ax, az); if (blow > 4 + 30 * dt) { const m = Math.min(0.6, (blow - 3) * 0.055) / blow; this.hurtX -= (ax * c - az * s) * m; this.hurtZ -= (ax * s + az * c) * m; const all = Math.hypot(this.hurtX, this.hurtZ); if (all > 1) { this.hurtX /= all; this.hurtZ /= all; } this.nods += clamp((ax * s + az * c) * 0.06, -0.8, 0.8); }
    }
    this.fresh = false; this.vx = vx; this.vy = vy; this.vz = vz;
    for (let i = 0; i < n; i++) {
      const pull = soft * soft, drag = 2 * calm * soft;
      this.rolls += (pull * (bend * d.lean - this.roll) - drag * this.rolls) * h; this.roll += this.rolls * h; this.nods += (pull * (nose - this.pitch) - drag * this.nods) * h; this.pitch += this.nods * h;
      this.rises += (-pull * this.rise - drag * this.rises) * h; this.rise = clamp(this.rise + this.rises * h, -0.17, 0.15);
    }
    const heals = Math.exp(-dt * 0.06); this.hurtX *= heals; this.hurtZ *= heals;
    this.heat = clamp(this.heat + (this.gain < -5 ? Math.abs(this.speed) * 0.09 : -0.35) * dt, 0, 1);
    this.brake += ((this.gain < -5 && this.speed > 0.5 ? 1 : 0) - this.brake) * k; this.burn += ((this.speed > d.top * 1.06 && this.gain > -4 ? 1 : 0) - this.burn) * k;
  }
}

/** How a car lies in the air, out of how it drives. */
export const carried = (b: Bearing): Partial<Driven> => ({ pitch: b.pitch, bank: -b.roll, brake: Math.max(b.brake, Math.abs(b.speed) < 0.3 ? 0.6 : 0), turn: Math.abs(b.wheel) > 0.35 ? Math.sign(b.wheel) : 0, burn: b.burn, b });
