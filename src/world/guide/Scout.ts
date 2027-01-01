import { Euler, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import type { Ground } from '../core/Ground';
import { type Mover, STEP_SECONDS } from '../core/mover';
import { type Motion, still } from '../play/drive';
import { type Reins, soar } from '../play/soar';
import { type Flight, PAD, PORTS, reach, SCOUT } from './drones';
import { ROOF_PLACES } from './roofPlaces';

export { SCOUT };
/** Metres over the ground at which it stands on the pad. */
const STANDS = PAD.high + 0.17;
const soft = (v: number) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); }, near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** The roof of a port, and where it is as seen from there. */
export const roofOf = (port: number) => ROOF_PLACES.find((r) => r.id === PORTS[port].id) ?? null;
/** The way home in `t` seconds, as the drones with parcels come. */
export function homeAt(port: number, t: number, ground: number): Flight {
  const p = PORTS[port], at = (s: number) => reach(p, 0.55 * (1 - Math.max(0, Math.min(1, s / SCOUT.lands))) ** 1.4), [a, b] = [at(t), at(t + 0.1)], k = soft(t / SCOUT.lands), v = Math.hypot(b[0] - a[0], b[2] - a[2]) * 10;
  return { x: a[0], y: ground + mix(a[1], STANDS, k * k), z: a[2], yaw: v > 0.3 ? Math.atan2(b[0] - a[0], b[2] - a[2]) : p.yaw, pitch: -0.02 * v, bank: 0 };
}

export class Scout {
  phase: 'rises' | 'flies' | 'lands' | 'over' = 'rises';
  /** seconds since this part has begun, and what is left in the battery */
  age = 0; left: number = SCOUT.long;
  /** how much of the roof has been read, and how well the port is heard, both from 0 to 1 */
  reads = 0; signal = 1;
  /** what the player wants it to do */
  reins: Reins = { gas: 0, right: 0, up: 0, turbo: false };
  readonly m: Mover; readonly q: Motion = still();
  /** the middle of the roof, as soon as its height is known */
  roof: { x: number; y: number; z: number } | null = null;
  onRead: (() => void) | null = null; onEnd: (() => void) | null = null;
  private rest = 0; private was: Mover; private seen = 0; private idle = 9; private yaw: number | null = null; private back: (() => void) | null = null; private readonly at = new Vector3(); private readonly way = new Quaternion();

  constructor(readonly port: number, private readonly ground: number, /** whether the roof has been read before */ public read: boolean) {
    const { x, z, yaw } = PORTS[port], r = roofOf(port), heading = r ? Math.atan2(r.x - x, r.z - z) : yaw + Math.PI; this.m = { x, y: ground + STANDS, z, vx: 0, vy: 0, vz: 0, heading, grounded: false }; this.was = { ...this.m };
  }
  /** It is in the air and obeys. */
  get steers(): boolean { return this.phase === 'rises' || this.phase === 'flies'; }
  /** Metres over the pad, and from the port to where it is. */
  get high(): number { return this.m.y - this.ground; }
  get away(): number { const { x, z } = PORTS[this.port]; return Math.hypot(this.m.x - x, this.m.z - z); }
  /** From its port it flies home alone, and the player looks again where they looked before. */
  recall() { if (!this.steers) return; this.phase = 'lands'; this.age = 0; this.reads = 0; this.back?.(); this.onEnd?.(); }

  update(dt: number, g: Ground, water: (x: number, z: number) => number | null, calm: (x: number, z: number) => boolean) {
    this.age += dt; const { m, q, port } = this, p = PORTS[port];
    if (this.phase === 'lands' && this.age > SCOUT.lands + SCOUT.rests) this.phase = 'over'; if (!this.steers) return;
    if (this.phase === 'rises') { const k = soft(this.age / SCOUT.rises); this.was = { ...m }; m.y = this.ground + STANDS + (SCOUT.up - STANDS) * k; if (this.age >= SCOUT.rises) { this.phase = 'flies'; this.age = 0; } this.was = { ...m }; return; }
    if ((this.left -= dt) <= 0) { this.recall(); return; }
    for (this.rest += dt; this.rest >= STEP_SECONDS; this.rest -= STEP_SECONDS) {
      this.was = { ...m }; soar('sky-parcel', m, q, this.reins, g, water, calm);
      // where the port is hardly heard any more it is held back, as by a long rubber band
      const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz), past = d - SCOUT.reach * 0.86; this.signal = 1 - soft(past / (SCOUT.reach * 0.14)) * 0.95; const out = (m.vx * dx + m.vz * dz) / (d || 1); if (past > 0 && out > 0) { const k = Math.min(1, past / (SCOUT.reach * 0.14)); m.vx -= (dx / d) * out * k; m.vz -= (dz / d) * out * k; }
      if (d > SCOUT.reach) { m.x = p.x + (dx / d) * SCOUT.reach; m.z = p.z + (dz / d) * SCOUT.reach; }
    }
  }
  /** Where it is in this picture. */
  flight(): Flight {
    const { m, was, q, phase, age, port, ground } = this; if (phase === 'lands' || phase === 'over') return homeAt(port, age, ground);
    const k = Math.min(1, this.rest / STEP_SECONDS), t = this.seen, hangs = phase === 'flies' ? 1 : soft(age / SCOUT.rises); return { x: mix(was.x, m.x, k), y: mix(was.y, m.y, k) + Math.sin(t * 2.1) * 0.04 * hangs, z: mix(was.z, m.z, k), yaw: was.heading + near(m.heading - was.heading) * k, pitch: Math.max(-0.45, Math.min(0.45, q.speed * 0.028)) + Math.sin(t * 2.7) * 0.01, bank: Math.max(-0.5, Math.min(0.5, q.turn * 0.16 + q.side * 0.03)) };
  }
  /** The side to which the camera looks. */
  get looks(): number { return this.yaw ?? this.m.heading; }
  /** Whether its light lies on the roof. */
  get aims(): boolean { return this.reads > 0 && !this.read; }

  /** Puts the camera right behind it. That one looks where the player looks, and comes back behind it by itself. False when it is on its way home. */
  look(lens: PerspectiveCamera, eyes: { yaw: number; pitch: number }, g: Ground, dt: number): boolean {
    if (!this.steers) return false; if (!this.back) { const { yaw, pitch } = eyes; this.back = () => Object.assign(eyes, { yaw, pitch }); } this.seen += dt; const f = this.flight();
    if (this.yaw === null) { eyes.yaw = f.yaw; eyes.pitch = -0.3; } else if (Math.abs(near(eyes.yaw - this.yaw)) > 1e-5) this.idle = 0; else if ((this.idle += dt) > 0.7 && (Math.abs(this.q.speed) > 0.8 || Math.abs(this.q.turn) > 0.1)) eyes.yaw += near(f.yaw - eyes.yaw) * (1 - Math.exp(-dt * 2.6)); this.yaw = eyes.yaw;
    const c = Math.cos(eyes.pitch), dx = Math.sin(eyes.yaw) * c, dy = Math.sin(eyes.pitch), dz = Math.cos(eyes.yaw) * c, sx = -Math.sin(eyes.yaw) * dy, sz = -Math.cos(eyes.yaw) * dy, // the steeper they look down, the lower the drone is in the picture: it must not cover what they read
      lift = g.sweep(f.x, f.y, f.z, sx, c, sz, 0.52 + 0.6 * soft(-eyes.pitch / 0.7), 0.22), x = f.x + sx * lift, y = f.y + c * lift, z = f.z + sz * lift, back = Math.max(0.5, g.sweep(x, y, z, -dx, -dy, -dz, 2.5, 0.22)), k = soft((this.phase === 'rises' ? this.age : 9) / 1.2);
    this.at.set(x - dx * back, y - dy * back, z - dz * back); lens.position.lerp(this.at, k); lens.quaternion.slerp(this.way.setFromEuler(new Euler(eyes.pitch, eyes.yaw + Math.PI, 0, 'YXZ')), k); const fov = mix(lens.fov, 64, k); if (Math.abs(fov - lens.fov) > 0.01) { lens.fov = fov; lens.updateProjectionMatrix(); } lens.updateMatrixWorld();
    // a roof is read while it is held in the middle of the picture, from above
    const r = this.roof, rx = r ? r.x - lens.position.x : 0, ry = r ? r.y - lens.position.y : 0, rz = r ? r.z - lens.position.z : 0, far = Math.hypot(rx, ry, rz), good = !!r && !this.read && this.phase === 'flies' && far < SCOUT.sees && f.y > r.y + SCOUT.over && (rx * dx + ry * dy + rz * dz) / far > Math.cos(SCOUT.beside);
    this.reads = Math.max(0, this.reads + (good ? dt / SCOUT.reads : -dt * 0.7)); if (this.reads >= 1 && !this.read) { this.read = true; this.reads = 0; this.onRead?.(); } return true;
  }
}
