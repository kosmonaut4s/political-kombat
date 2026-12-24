import type { Step } from './legs';

const D = Math.PI / 180;
/** Height of a sole in metres below which a foot stands, and above which it has left the ground. */
const TOUCH = 0.018, LEAVE = 0.034;
/** Metres a standing foot may be dragged behind its place at most, before it scrapes along. */
const SKID = 0.34;
/** how fast a standing foot turns, in radians per second; on its ball, with the heel up, it does so four times as fast */
const PIVOT = 9;

interface Foot {
  mode: 'air' | 'down' | 'step';
  /** footprint on the stage: middle of the ankle, direction of the toes */
  x: number; z: number; yaw: number;
  /** where a step started, and how far it is */
  fx: number; fz: number; t: number; len: number; lift: number;
  /** what is left of the difference to the pose after the foot has left the ground */
  ox: number; oz: number;
}
const foot = (): Foot => ({ mode: 'air', x: 0, z: 0, yaw: 0, fx: 0, fz: 0, t: 0, len: 0.15, lift: 0, ox: 0, oz: 0 });
const smooth = (t: number) => t * t * (3 - 2 * t);
const round = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const wx = [0, 0], wz = [0, 0], wyaw = [0, 0], hx = [0, 0], hz = [0, 0], away = [0, 0], gone = [0, 0];

/**
 * Feet that stand stay where they are on the stage while the body moves above them. When the body has moved too far they take a
 * step, one after the other. A body that rushes ahead pulls them off the ground: then they run after it.
 */
export class Footing {
  readonly l = foot();
  readonly r = foot();
  /** place and heading of the body on the stage */
  x = 0;
  z = 0;
  yaw = 0;
  /** size of the figure */
  scale = 1;
  /** seconds that pass for the body; 0 while the picture stands still */
  dt = 0;
  /** metres the body moves per second, to land a step where it will be needed */
  speed = 0;
  /** how far the body may be away from a standing foot before it follows */
  reach = 0.1;
  airborne = false;
  /** set for one picture when a foot scrapes or is put down: metres, for dust and sound */
  scrape = 0;
  private fresh = true;

  /** Forgets where the feet were: after a cut or a teleport. */
  reset(): void { this.fresh = true; }

  /** The pose moves the feet freely, as in a fall. Where they are is remembered for the moment they stand again. */
  release(l: Step, r: Step): void {
    this.want(l, r); this.fresh = false; this.scrape = 0;
    for (const i of [0, 1]) { const f = i ? this.r : this.l; f.mode = 'air'; f.x = wx[i]; f.z = wz[i]; f.yaw = wyaw[i]; f.ox = f.oz = 0; }
  }
  /** Where the pose wants the feet, on the stage. */
  private want(l: Step, r: Step): void {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    for (const i of [0, 1]) {
      const p = i ? r : l;
      wx[i] = this.x + p.x * c + p.z * s; wz[i] = this.z - p.x * s + p.z * c; wyaw[i] = p.yaw * D + this.yaw;
      hx[i] = this.x + p.hx * c + p.hz * s; hz[i] = this.z - p.hx * s + p.hz * c;
    }
  }

  hold(l: Step, r: Step): void {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), k = this.scale, steps = [l, r], feet = [this.l, this.r];
    this.scrape = 0;
    this.want(l, r);
    if (this.fresh) {
      for (const i of [0, 1]) { const f = feet[i]; f.x = wx[i]; f.z = wz[i]; f.yaw = wyaw[i]; f.ox = f.oz = 0; f.mode = !this.airborne && steps[i].y < TOUCH * k ? 'down' : 'air'; }
      this.fresh = false;
      return;
    }
    const fade = Math.exp(-13 * this.dt);
    away[0] = away[1] = gone[0] = gone[1] = 0;
    for (const i of [0, 1]) {
      const f = feet[i], up = this.airborne || steps[i].y > (f.mode === 'air' ? TOUCH : LEAVE) * k;
      if (up) {
        if (f.mode !== 'air') { f.ox = f.x - wx[i]; f.oz = f.z - wz[i]; f.mode = 'air'; }
        f.ox *= fade; f.oz *= fade; f.x = wx[i] + f.ox; f.z = wz[i] + f.oz;
        f.yaw += round(wyaw[i] - f.yaw) * (1 - Math.exp(-20 * this.dt));
        continue;
      }
      if (f.mode === 'air') f.mode = 'down';
      away[i] = Math.hypot(wx[i] - f.x, wz[i] - f.z); gone[i] = Math.hypot(hx[i] - f.x, hz[i] - f.z) - steps[i].far;
      // the foot turns on its ball, the heel swings round
      if (f.mode === 'down') {
        const turn = round(wyaw[i] - f.yaw), free = 1 + 3 * Math.min(1, Math.max(0, steps[i].pitch) / 30), d = Math.sign(turn) * Math.min(Math.abs(turn), (PIVOT * free + Math.max(0, Math.abs(turn) - 0.8) * 60) * this.dt), ball = 0.13 * k;
        f.x += (Math.sin(f.yaw) - Math.sin(f.yaw + d)) * ball; f.z += (Math.cos(f.yaw) - Math.cos(f.yaw + d)) * ball; f.yaw += d;
      }
    }
    // the foot that leads the way goes first, so that the legs do not cross
    const lead = (i: number) => ((wx[i] - feet[i].x) * feet[i].x + (wz[i] - feet[i].z) * feet[i].z) / Math.max(1e-4, away[i]);
    for (const i of lead(0) >= lead(1) ? [0, 1] : [1, 0]) {
      const f = feet[i], o = feet[1 - i];
      if (f.mode !== 'down' || this.dt === 0) continue;
      // out of reach of the leg: it has to come along at once, otherwise it waits until the other one stands
      if (gone[i] <= 0 && (away[i] <= this.reach * k || (o.mode === 'step' && o.t < 0.7))) continue;
      f.mode = 'step'; f.t = 0; f.fx = f.x; f.fz = f.z;
      f.len = Math.min(0.2, Math.max(0.11, 0.1 + away[i] * 0.3)); f.lift = Math.min(0.075, 0.028 + away[i] * 0.12) * k;
    }
    for (const i of [0, 1]) {
      const f = feet[i], p = steps[i];
      if (f.mode === 'step') {
        f.t = Math.min(1, f.t + this.dt / f.len);
        const u = smooth(f.t), ahead = Math.max(-0.1, Math.min(0.1, this.speed * (1 - f.t) * f.len * 0.7 + this.speed * 0.02));
        f.x = f.fx + (wx[i] + ahead - f.fx) * u; f.z = f.fz + (wz[i] - f.fz) * u;
        f.yaw += round(wyaw[i] - f.yaw) * Math.min(1, this.dt * 16);
        const dx = hx[i] - f.x, dz = hz[i] - f.z, d = Math.hypot(dx, dz), over = d - p.far;
        if (over > 0) { f.x += (dx / d) * over; f.z += (dz / d) * over; }
        p.y = Math.max(p.y, f.lift * Math.sin(Math.PI * f.t) ** 0.8);
        p.pitch += 16 * Math.sin(Math.PI * Math.min(1, f.t * 1.25));
        if (f.t >= 1) f.mode = 'down';
      } else if (f.mode === 'down') {
        const dx = wx[i] - f.x, dz = wz[i] - f.z, d = Math.hypot(dx, dz), over = d - SKID * k;
        if (over > 0) { f.x += (dx / d) * over; f.z += (dz / d) * over; this.scrape += over; }
      }
      const x = f.x - this.x, z = f.z - this.z;
      p.x = x * c - z * s; p.z = x * s + z * c; p.yaw += (round(f.yaw - this.yaw - p.yaw * D)) / D;
    }
  }
}
