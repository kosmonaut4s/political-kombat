import type { Step } from './legs';

const D = Math.PI / 180;
/** Height of a sole in metres below which a foot stands, and above which it has left the ground. */
const TOUCH = 0.018, LEAVE = 0.034;
/** The same for a foot in a walk or a run: just before the heel lands it is that close to the ground for a quarter of a metre, and has not arrived yet. */
const HEEL = 0.0025, TIP = 0.006;
/** Metres a standing foot may stay behind its place at most, before it scrapes along; a little earlier it takes a step, even if the other foot is up as well. */
const SKID = 0.34, HOP = 0.3;
/** a foot that the leg does not reach any more takes a step if that leads this far away, or brings it nearer by so many metres */
const AWAY = 0.1, NEARER = 0.03;
/** share of a step after which the foot only comes down any more, so that it does not touch the ground with a rest of speed */
const ARRIVED = 0.86;
/** share of a step at which a foot waits in the air as long as the body pulls it along by a leg that is stretched out */
const TRAIL = 0.78;
/** how high a foot is lifted that is pulled along while the other one is in the air as well, and how much higher somebody is hurled per metre a second */
const SKIM = 0.016, HURLED = 0.008;
/** how high a foot is lifted that moves quickly close to the ground, in metres per metre a second, and at most: while somebody lies on the ground, and in a swing */
const PULL = 0.014, HIGHEST = 0.07, CLEAR = 0.018;
/** how high a foot is lifted in a long step, and how much more when its toes point down: they would brush over the ground */
const HIGH = 0.055, TIPS = 0.036;
/** metres per picture by which the place where a foot is put down may pull at it */
const STRAY = 0.02;
/** Seconds a foot looks ahead when a blow drives the body on: it does not wait until the leg behind it is stretched out. */
const SOON = 0.07;
/** how fast a leg that is stretched out drags its foot along, in metres per second and as a multiple of the speed of the body: until it has arrived the hips stay low */
const DRAG = 2, HAUL = 1.4;
/** metres it may be too far away for that; nobody does the splits for a blow */
const SPLITS = 0.11;
/** how fast a standing foot turns, in radians per second; on its ball, with the heel up, it does so four times as fast */
const PIVOT = 9;
/** metres between the middles of two shoes of different people, and from the ankle to the ball of a foot */
const ROOM = 0.15, BALL = 0.13;
/** how far a foot may point beside its direction before it is swung round at once, in radians */
const LAG = 0.8;
/** seconds a foot has to be in the air for its return to be heard as a step */
const BRUSH = 0.05;
/** seconds until a foot that leaves the ground in a walk goes its own way: before that it comes straight up instead of dragging its toes along, and one that is put down again stands where it stood */
const FREE = 0.05;

interface Foot {
  mode: 'air' | 'down' | 'step';
  /** footprint on the stage: middle of the ankle, direction of the toes */
  x: number; z: number; yaw: number;
  /** where a step started, where it is going to end, and how far it is */
  fx: number; fz: number; tx: number; tz: number; t: number; len: number;
  /** speed it had when it was still in the air: it swings on a little before it turns round */
  vx: number; vz: number;
  /** how high it goes, and how high it may go as soon as the other foot carries the body */
  lift: number; high: number;
  /** what is left of the difference to the pose after the foot has left the ground */
  ox: number; oz: number;
  /** height by which it is lifted because it moves quickly close to the ground */
  up: number;
  /** height in the last picture in which it was in the air, for how many seconds it has been there, and for how many it has been standing */
  was: number; since: number; stood: number;
  /** somebody who stops in the middle of a walk or a run puts this foot down, however high it still is */
  lands: boolean;
}
const foot = (): Foot => ({ mode: 'air', x: 0, z: 0, yaw: 0, fx: 0, fz: 0, tx: 0, tz: 0, t: 0, len: 0.15, vx: 0, vz: 0, lift: 0, high: 0, ox: 0, oz: 0, up: 0, was: 0, since: 0, stood: 0, lands: false });
const smooth = (t: number) => t * t * (3 - 2 * t);
const round = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const wx = [0, 0], wz = [0, 0], wyaw = [0, 0], hx = [0, 0], hz = [0, 0], away = [0, 0], gone = [0, 0];

/**
 * Feet that stand stay where they are on the stage while the body moves above them. When the body has moved too far they take a
 * step, one after the other: while one is on its way the other one carries the body. A body that is pushed or rushes ahead pulls
 * that one along as well, close to the floor.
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
  /** the same to the side */
  drift = 0;
  /** how far the body may be away from a standing foot before it follows */
  reach = 0.1;
  airborne = false;
  /** somebody is knocked off their feet: the foot that was in the air goes along with the body, it is not put down any more */
  falls = false;
  /** a blow drives the body on */
  rush = false;
  /** a walk or a run: the movement itself says when a foot stands */
  paces = false;
  /** metres by which the foot that carries stands further back than that movement has it: the walk goes on from there, see Animator */
  lag = 0;
  /** somebody who stands or is pushed back: one foot always carries the body */
  stands = false;
  /** the feet of an opponent, next to which these find a place, the side on which this body passes them, and the foot that is to hit them */
  others: Footing | null = null;
  side = 1;
  kicks = -1;
  private paced = false;
  /** somebody has stopped in the middle of a walk and is still putting their feet where they are going to stand */
  halts = false;
  private fresh = true;
  private trod = 0;
  private flew = false;
  /** speed in the last picture */
  private ran = 0;

  /** Forgets where the feet were: after a cut or a teleport. */
  reset(): void { this.fresh = true; this.trod = 0; this.halts = false; }
  /** How hard a foot was put down since somebody asked last, 0..1; 0 when none was. Both feet at once after a jump do not count. */
  footfall(): number { const k = this.trod; this.trod = 0; return k; }
  private tread(k: number): void { if (!this.flew) this.trod = Math.max(this.trod, Math.min(1, k + Math.hypot(this.speed, this.drift) * 0.13)); }

  /** The pose moves the feet freely, as in a fall. Where they are is remembered for the moment they stand again. */
  release(l: Step, r: Step): void {
    this.want(l, r);
    for (const i of [0, 1]) {
      const f = i ? this.r : this.l;
      this.raise(f, i ? r : l, this.fresh || this.dt === 0 ? 0 : Math.hypot(wx[i] - f.x, wz[i] - f.z) / this.dt, HIGHEST);
      f.mode = 'air'; f.x = wx[i]; f.z = wz[i]; f.yaw = wyaw[i]; f.ox = f.oz = 0;
    }
    this.fresh = false; this.flew = true;
  }
  /** A foot that is pulled in or stretched out does not scrape over the ground. */
  private raise(f: Foot, p: Step, speed: number, most: number): void {
    f.up = Math.max(0, f.up + Math.max(-0.9 * this.dt, Math.min(1.3 * this.dt, Math.min(most, speed * PULL) - f.up)));
    p.least = f.up * this.scale; p.y = Math.max(p.y, p.least);
  }
  /** Where the pose wants the feet, on the stage. */
  private want(l: Step, r: Step): void {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    for (const i of [0, 1]) {
      const p = i ? r : l;
      wx[i] = this.x + p.x * c + p.z * s; wz[i] = this.z - p.x * s + p.z * c; wyaw[i] = p.yaw * D + this.yaw;
      hx[i] = this.x + p.hx * c + p.hz * s; hz[i] = this.z - p.hx * s + p.hz * c;
      if (this.others && i !== this.kicks && p.y < 0.2) this.beside(i, this.others, 1 - p.y / 0.2);
    }
  }
  /** Nobody steps on somebody else's feet: a place that is taken moves aside, more to the side of the body than along the line. */
  private beside(i: number, o: Footing, k: number): void {
    const room = ROOM * this.scale, sx = Math.sin(wyaw[i]) * BALL * this.scale, sz = Math.cos(wyaw[i]) * BALL * this.scale;
    let px = 0, pz = 0, most = 0;
    for (const f of [o.l, o.r]) {
      if (f.mode === 'air' && f.up > 0) continue;
      const tx = Math.sin(f.yaw) * BALL * o.scale, tz = Math.cos(f.yaw) * BALL * o.scale;
      for (const a of [0, 1]) for (const b of [0, 1]) {
        const dx = wx[i] + sx * a - f.x - tx * b, dz = wz[i] + sz * a - f.z - tz * b, d = Math.hypot(dx, dz);
        if (room - d <= most) continue;
        most = room - d;
        const nx = dx * 0.6, nz = dz + this.side * 0.05, l = Math.max(1e-4, Math.hypot(nx, nz));
        px = (nx / l) * most; pz = (nz / l) * most;
      }
    }
    wx[i] += px * k; wz[i] += pz * k;
  }

  /** Foot `i` starts a step to where the pose wants it, `far` metres away. */
  private begin(f: Foot, i: number, far: number): void {
    f.mode = 'step'; f.lands = false; f.t = 0; f.fx = f.x; f.fz = f.z; f.tx = wx[i]; f.tz = wz[i];
    f.len = Math.min(0.2, Math.max(0.11, 0.1 + far * 0.3)); f.high = Math.min(HIGH, 0.022 + far * 0.09) * this.scale;
  }

  hold(l: Step, r: Step): void {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), k = this.scale, steps = [l, r], feet = [this.l, this.r];
    this.want(l, r);
    if (this.fresh) {
      for (const i of [0, 1]) { const f = feet[i]; f.x = wx[i]; f.z = wz[i]; f.yaw = wyaw[i]; f.ox = f.oz = 0; f.mode = !this.airborne && steps[i].y < (this.paces ? HEEL : TOUCH) * k ? 'down' : 'air'; }
      this.fresh = false;
      return;
    }
    const fade = Math.exp(-13 * this.dt), stops = this.paced && !this.paces && !this.airborne && !this.falls;
    away[0] = away[1] = gone[0] = gone[1] = 0; this.paced = this.paces; if (stops) this.halts = true;
    for (const i of [0, 1]) {
      const f = feet[i];
      // whoever stops in the middle of a step puts that foot down where it is going to stand; it is up already, and what it had of the speed of the body is gone
      if (stops && f.mode === 'air') { const lost = this.ran - this.speed; f.vx -= f.vx * lost > 0 ? Math.sign(lost) * Math.min(Math.abs(lost), Math.abs(f.vx)) : 0; this.begin(f, i, Math.hypot(wx[i] - f.x, wz[i] - f.z)); f.lift = f.high *= 0.6; f.since = 0; f.lands = true; continue; }
      const up = this.airborne || !(f.lands && f.mode === 'step' && !this.paces && i !== this.kicks) && steps[i].y > (f.mode === 'air' ? (this.paces ? HEEL : TOUCH) : this.paces ? TIP : LEAVE) * k;
      if (up) {
        const x = f.x, z = f.z;
        if (f.mode !== 'air') { f.ox = f.x - wx[i]; f.oz = f.z - wz[i]; if (f.mode === 'step') f.since = FREE; f.mode = 'air'; f.lands = false; }
        const free = this.paces ? Math.min(1, f.since / FREE) : 1, keep = fade ** free;
        f.ox *= keep; f.oz *= keep; f.x = wx[i] + f.ox; f.z = wz[i] + f.oz; if (this.dt > 0) { f.vx = (f.x - x) / this.dt; f.vz = (f.z - z) / this.dt; }
        this.raise(f, steps[i], this.airborne || this.dt === 0 ? 0 : free < 1 ? Infinity : Math.hypot(f.x - x, f.z - z) / this.dt, CLEAR);
        f.yaw += round(wyaw[i] - f.yaw) * (1 - Math.exp(-20 * free * this.dt)); if (this.dt > 0) { f.was = steps[i].y; f.since += this.dt; }
        continue;
      }
      if (f.mode === 'air') {
        f.mode = 'down'; f.stood = 0; if (this.paces && f.since > FREE) { f.x = wx[i] + f.ox * fade; f.z = wz[i] + f.oz * fade; }
        if (this.dt > 0 && f.since > BRUSH) this.tread(0.08 + (0.16 * Math.max(0, f.was - steps[i].y)) / (k * this.dt)); f.since = 0; }
      if (f.up > 0) this.raise(f, steps[i], 0, 0);
      f.stood += this.dt;
      away[i] = Math.hypot(wx[i] + (this.rush ? this.speed * SOON : 0) - f.x, wz[i] - f.z); gone[i] = Math.hypot(hx[i] - f.x, hz[i] - f.z) - steps[i].far;
      // the foot turns on its ball, the heel swings round
      if (f.mode === 'down') {
        const turn = round(wyaw[i] - f.yaw), free = 1 + 3 * Math.min(1, Math.max(0, steps[i].pitch) / 30), d = Math.sign(turn) * Math.min(Math.abs(turn), (PIVOT * free + Math.max(0, Math.abs(turn) - LAG) * 60) * this.dt), ball = 0.13 * k;
        f.x += (Math.sin(f.yaw) - Math.sin(f.yaw + d)) * ball; f.z += (Math.cos(f.yaw) - Math.cos(f.yaw + d)) * ball; f.yaw += d;
      }
    }
    // the foot that leads the way goes first, so that the legs do not cross
    const lead = (i: number) => ((wx[i] - feet[i].x) * feet[i].x + (wz[i] - feet[i].z) * feet[i].z) / Math.max(1e-4, away[i]);
    for (const i of lead(0) >= lead(1) ? [0, 1] : [1, 0]) {
      const f = feet[i], o = feet[1 - i];
      if (f.mode !== 'down' || this.dt === 0) continue;
      const alone = (this.stands && o.mode === 'air') || (o.mode === 'step' && o.t < (o.lands ? 0.6 : 0.7));
      // out of reach of the leg: it has to come along at once, unless that would be a step on the spot or it is about to be lifted anyway; otherwise it waits until the other one stands
      const helps = !this.paces && gone[i] > 0 && (away[i] > AWAY * k || Math.hypot(hx[i] - wx[i], hz[i] - wz[i]) - steps[i].far < gone[i] - NEARER * k);
      if (!helps && (alone && this.stands || away[i] <= (alone ? HOP : this.reach) * k)) continue;
      this.begin(f, i, away[i]); f.vx = f.vz = 0; if (alone && o.lands) f.high *= 0.6;
      f.lift = alone && this.stands && !o.lands ? (SKIM + Math.max(0, Math.abs(this.speed) - 1.5) * HURLED) * k : f.high;
    }
    const haul = (DRAG * k + HAUL * (Math.abs(this.speed) + Math.abs(this.drift))) * this.dt;
    for (const i of [0, 1]) {
      const f = feet[i], p = steps[i];
      if (f.mode === 'step') {
        const past = smooth(Math.min(1, f.t / ARRIVED)); f.t = Math.min(1, f.t + this.dt / f.len);
        const u = smooth(Math.min(1, f.t / ARRIVED)), ahead = Math.max(-0.1, Math.min(0.1, this.speed * (1 - f.t) * f.len * 0.7 + this.speed * 0.02));
        // a place that changes on the way is followed the less the closer the foot is to the ground; what is left takes another step
        const across = Math.max(-0.1, Math.min(0.1, this.drift * (1 - f.t) * f.len * 0.7)), quick = Math.abs(this.speed) + Math.abs(this.drift);
        const ex = wx[i] + ahead - f.tx, ez = wz[i] + across - f.tz, e = Math.hypot(ex, ez), most = u < 1 ? (STRAY * k) / Math.max(0.05, u) + quick * this.dt : 0, m = e > most ? most / e : 1;
        f.tx += ex * m; f.tz += ez * m;
        const on = f.len * f.t * (1 - f.t) ** 2;
        f.x = f.fx + (f.tx - f.fx) * u + f.vx * on; f.z = f.fz + (f.tz - f.fz) * u + f.vz * on;
        // in a spin the foot does not fall behind by more than the hip can turn; after a walk it has turned completely when it lands, so that it does not have to on the ground
        const turn = round(wyaw[i] - f.yaw), left = turn * Math.min(1 - Math.min(1, this.dt * 16), f.lands && past < 1 ? (1 - u) / (1 - past) : 1);
        f.yaw += turn - Math.max(-LAG, Math.min(LAG, left));
        const dx = hx[i] - f.x, dz = hz[i] - f.z, d = Math.hypot(dx, dz), over = d - p.far;
        // the last step of a walk is on its way to where it ends: a pull towards the hip would take the foot there and back again within two pictures
        if (over > 0) { const pull = Math.max(f.lands ? 0 : Math.min(over, haul), over - SPLITS * k) / d; f.x += dx * pull; f.z += dz * pull; if (!this.stands && Math.abs(this.speed) > 1) f.t = Math.min(f.t, TRAIL); }
        if (!this.stands || feet[1 - i].mode === 'down') f.lift = Math.min(f.high, f.lift + 0.7 * k * this.dt);
        const low = p.y;
        p.y = Math.max(p.y, (f.lift + ((feet[1 - i].mode === 'down' ? TIPS : 0.015) * k * Math.min(30, Math.max(0, p.pitch))) / 30) * Math.sin(Math.PI * f.t) ** 0.8); p.air = p.y - low; p.done = f.t;
        if (!f.lands) p.pitch += 16 * Math.sin(Math.PI * Math.min(1, f.t * 1.25));
        if (f.t >= 1) { f.mode = 'down'; f.lands = false; this.tread(0.06 + (0.34 * f.high) / (HIGH * k)); }
      } else if (f.mode === 'down' && !this.stands) {
        const dx = wx[i] - f.x, dz = wz[i] - f.z, d = Math.hypot(dx, dz), over = d - SKID * k;
        if (over > 0) { const pull = Math.max(Math.min(over, haul), over - SPLITS * k); f.x += (dx / d) * pull; f.z += (dz / d) * pull; }
      }
      const x = f.x - this.x, z = f.z - this.z;
      p.onX = p.x; p.onZ = p.z; p.x = x * c - z * s; p.z = x * s + z * c; p.onX -= p.x; p.onZ -= p.z; p.yaw += (round(f.yaw - this.yaw - p.yaw * D)) / D;
    }
    if (this.paces || this.airborne || this.falls || (this.l.mode === 'down' && this.r.mode === 'down')) this.halts = false;
    if (this.dt > 0) { this.flew = this.airborne; this.ran = this.speed; }
    const f = this.l.mode !== 'down' ? this.r : this.r.mode !== 'down' || this.l.stood < this.r.stood ? this.l : this.r;
    this.lag = this.paces && f.mode === 'down' ? (f === this.l ? l : r).onZ : 0;
  }
}
