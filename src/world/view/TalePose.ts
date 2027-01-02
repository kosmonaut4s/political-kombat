import { MathUtils, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { uStill } from './city/shared';
import { hill } from './EggKit';
import type { Puppet } from './TaleLook';

const { clamp, lerp, smoothstep: ease } = MathUtils, TAU = Math.PI * 2;

/** How somebody holds themselves right now. All from 0 to 1 but `way`, metres they have walked, and `yaw`. */
export interface Pose { way: number; run: number; yaw: number; /** metres above the ground */ up: number; wave: number; glad: number; /** as stiff as a post */ stiff: number; charge: number; worn: number; sits: number; kick: number }
export const POSE: Pose = { way: 0, run: 0, yaw: 0, up: 0, wave: 0, glad: 0, stiff: 0, charge: 0, worn: 0, sits: 0, kick: 0 };
/** What they look at, in radians to their left and upwards, and how loud they are right now. `waits`: they have to, and do not like it. */
export interface Sight { side: number; high: number; talk: number; waits?: boolean }

/** Whatever has weight comes after what it should do, and swings over a little. */
export class Swing {
  private readonly all = new Map<string, { x: number; v: number }>();
  to(key: string, want: number, hz: number, damp: number, dt: number): number {
    let s = this.all.get(key); if (!s) this.all.set(key, s = { x: want, v: 0 }); if (dt > 0.4) { s.x = want; s.v = 0; return want; }
    const w = hz * TAU; for (let left = dt; left > 1e-5; left -= 1 / 90) { const h = Math.min(left, 1 / 90); s.v += (w * w * (want - s.x) - 2 * damp * w * s.v) * h; s.x += s.v * h; } return s.x;
  }
}

const u = new Vector3(), v = new Vector3(), n = new Vector3(), k = new Vector3(), q0 = new Quaternion(), q1 = new Quaternion(), m = new Matrix4(), aim = new Vector3(), pole = new Vector3();
/** The turn that brings a rod and the axis of its hinge from where they were built to where they are wanted. */
function turned(out: Quaternion, was: Vector3, to: Vector3, hinge: Vector3, side: number): Quaternion {
  const basis = (a: Vector3, b: Vector3) => m.makeBasis(a, b, k.crossVectors(a, b)); u.copy(was).normalize(); v.set(side, 0, 0).addScaledVector(u, -side * u.x).normalize(); q1.setFromRotationMatrix(basis(u, v)).invert();
  return out.setFromRotationMatrix(basis(to, hinge)).multiply(q1);
}
const upper = new Vector3(), lower = new Vector3(), way = new Vector3(), across = new Vector3(), whole = new Quaternion();
/** Bends an arm or a leg so that its end is at `to`, seen from its shoulder, and its elbow or knee points to `out`. `side`: which way its hinge was built, 1 for a knee and -1 for an elbow. */
export function reach(a: Object3D, b: Object3D, mid: Vector3, end: Vector3, to: Vector3, out: Vector3, side: 1 | -1): void {
  const la = mid.length(), lb = end.length(), d = clamp(to.length(), Math.abs(la - lb) + 1e-3, la + lb - 5e-4); way.copy(to).normalize(); across.copy(out).addScaledVector(way, -out.dot(way)).normalize();
  const c = clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1); upper.copy(way).multiplyScalar(c * la).addScaledVector(across, Math.sqrt(1 - c * c) * la); lower.copy(way).multiplyScalar(d).sub(upper).normalize(); upper.normalize(); n.crossVectors(across, way).normalize();
  turned(a.quaternion, mid, upper, n, side); turned(whole, end, lower, n, side); b.quaternion.copy(q0.copy(a.quaternion).invert()).multiply(whole);
}

/** Steps that fit the way that was gone: a foot on the ground stays where it is, and the body goes over it. */
export class Walk {
  /** from 0 to 1 for both steps */ phase = 0; speed = 0; /** metres a foot is behind and before the hip together, and which share of the time it stands */ sweep = 0; duty = 0.5; /** how much of a walk it is at all */ much = 0; turn = 0;
  private way = NaN; private yaw = NaN;
  constructor(private readonly most: number, private readonly short: number, private readonly longer: number) {}
  update(way: number, yaw: number, dt: number): void {
    const d = Number.isNaN(this.way) ? 0 : way - this.way, on = d > 0 && d < 2 ? d : 0, t = Number.isNaN(this.yaw) ? 0 : Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)); this.way = way; this.yaw = yaw; if (dt <= 0) return;
    this.speed = MathUtils.damp(this.speed, on / dt, 12, dt); this.turn = MathUtils.damp(this.turn, clamp(t / dt, -6, 6), 9, dt); const long = this.short + this.longer * this.speed; this.much = ease(this.speed, 0.05, 0.6);
    this.duty = clamp(this.most / long, 0.16, 0.56); this.sweep = Math.min(this.most, long * this.duty) * this.much; this.phase = (this.phase + on / long + Math.min(1.4, Math.abs(this.turn) * 0.3) * (1 - this.much) * dt) % 1;
  }
  /** Where a foot is, from below its hip: how far ahead, how high, and how much its toes point down. */
  foot(at: number, lift: number): { z: number; y: number; toes: number } {
    const p = (this.phase + at) % 1, { duty, sweep, much } = this, stirs = Math.max(much, clamp(Math.abs(this.turn) * 0.5 - 0.15, 0, 0.6));
    if (p < duty) { const e = p / duty; return { z: sweep * (0.5 - e), y: 0.035 * much * ease(e, 0.72, 1), toes: much * (0.42 * ease(e, 0.7, 1) - 0.22 * (1 - ease(e, 0, 0.2))) }; }
    const e = (p - duty) / (1 - duty), s = Math.sin(Math.PI * e); return { z: sweep * (ease(e, 0, 1) - 0.5), y: stirs * (lift * s + 0.035 * (1 - e) * much), toes: much * (0.85 * s * (1 - e) + 0.42 * (1 - e) - 0.22 * e) };
  }
  /** 1 while the body is lowest, over a foot, and -1 between two steps. */
  get low(): number { return Math.cos(2 * TAU * (this.phase - this.duty / 2)) * this.much; }
  /** 1 over the left foot, -1 over the right one. */
  get over(): number { return Math.cos(TAU * (this.phase - this.duty / 2)) * this.much; }
}

/** What a face says: all from 0 to 1. */
interface Mood { wide: number; glad: number; tired: number; cross: number; talk: number; shut: number }
/** Whoever has cameras for eyes: they look first, then the head follows; lids, brows, and a look that never rests on one point. */
abstract class Rig {
  protected readonly s = new Swing(); protected time = 0; private blink = 1.4; private closing = 9; private jump = 0; private off = { x: 0, y: 0 }; private readonly seed = Math.random() * 40;
  constructor(readonly fig: Puppet, /** how far a brow goes up */ private readonly brow: number) {}
  protected b(name: string): Object3D { return this.fig.bones[name]; }
  protected at(name: string): Vector3 { return this.fig.rest[name]; }
  /** A slow wave of its own, from -1 to 1. */
  protected drift(speed: number, nth = 0): number { const t = this.time * speed + this.seed + nth * 7.3; return 0.6 * Math.sin(t) + 0.4 * Math.sin(t * 1.73 + 1.1); }
  /** Moves a bone from where it was built. */
  protected lay(name: string, x: number, y: number, z: number): void { const r = this.at(name); this.b(name).position.set(r.x + x, r.y + y, r.z + z); }
  protected face(o: Mood, sight: Sight, head: { yaw: number; pitch: number }, dt: number): void {
    const { s, time } = this, { uGaze, uPupil } = this.fig.state; this.closing += dt; if ((this.blink -= dt) < 0) { this.blink = Math.random() < 0.2 ? 0.28 : 2.2 + Math.random() * 4; this.closing = 0; }
    if ((this.jump -= dt) < 0) { this.jump = 0.5 + Math.random() * 1.9; this.off = { x: (Math.random() - 0.5) * 0.22, y: (Math.random() - 0.5) * 0.14 }; }
    const lid = Math.max(o.shut, hill(this.closing, 0, 0.06, 0.09, 0.2)); uGaze.value.set(s.to('gx', clamp((sight.side - head.yaw) * 1.25 + this.off.x, -0.95, 0.95), 7, 0.8, dt), s.to('gy', clamp((sight.high - head.pitch) * 1.4 + this.off.y, -0.7, 0.7), 7, 0.8, dt)); uPupil.value = s.to('pupil', 0.36 + 0.14 * o.wide - 0.12 * o.cross + 0.03 * this.drift(1.1), 3, 0.7, dt);
    const low = s.to('low', 0.5 * o.glad + 0.2 * o.cross + 0.12 * o.tired, 5, 0.7, dt), up = s.to('up', clamp(0.5 * o.tired - 0.06 + 0.12 * o.glad + 0.16 * o.cross - 0.26 * o.wide - uGaze.value.y * 0.2, -0.32, 0.95), 6, 0.6, dt);
    for (const [e, side] of [['L', 1], ['R', -1]] as const) {
      this.b(`low${e}`).rotation.x = -lerp(low, 0.35, lid); this.b(`up${e}`).rotation.x = lerp(up + 0.05 * side * this.drift(0.3), 1.12 - 0.35, lid);
      const h = this.brow, beat = o.talk * 0.35 * Math.max(0, Math.sin(time * 3.1 + side)), high = s.to(`brow${e}`, h * (o.wide + 0.55 * o.glad + beat - 0.55 * o.cross - 0.25 * o.tired - 0.5 * lid * (1 - o.shut) + 0.22 * side * this.drift(0.4, 1)), 5, 0.5, dt); this.lay(`brow${e}`, 0, high, 0); this.b(`brow${e}`).rotation.z = side * s.to(`lean${e}`, 0.42 * o.cross - 0.36 * o.tired - 0.12 * o.wide + 0.05 * this.drift(0.5, 2), 5, 0.5, dt);
    }
  }
  /** Its right or left hand goes to a place that is given for the left one. `curl`: how closed it is, `tilt` and `roll` how it is held. */
  protected hand(e: 'L' | 'R', x: number, y: number, z: number, o: { curl?: number; tilt?: number; roll?: number; out?: number; quick?: number }, dt: number): void {
    const { s } = this, side = e === 'L' ? 1 : -1, hz = o.quick ?? 2.6, a = this.at(`arm${e}`), base = this.floor; aim.set(side * s.to(`x${e}`, x, hz, 0.62, dt), s.to(`y${e}`, y, hz, 0.62, dt) - base, s.to(`z${e}`, z, hz, 0.62, dt)).sub(a); const out = s.to(`o${e}`, o.out ?? 0.35, 3, 0.8, dt); pole.set(side * out, -0.25 * out, -1);
    reach(this.b(`arm${e}`), this.b(`fore${e}`), this.at(`fore${e}`), this.at(`hand${e}`), aim, pole, -1); this.b(`hand${e}`).rotation.set(s.to(`t${e}`, o.tilt ?? 0, 3.4, 0.5, dt), 0, side * s.to(`r${e}`, o.roll ?? 0, 3.4, 0.5, dt));
    const curl = s.to(`c${e}`, o.curl ?? 0.3, 4, 0.7, dt), f = this.fig.bones[`fing${e}`]; if (!f) return; f.rotation.z = -side * curl * 1.35; this.b(`tip${e}`).rotation.z = -side * curl * 1.5; this.b(`thumb${e}`).rotation.set(0.35 * curl, 0, -side * curl * 0.5);
  }
  /** Where the body was built: hands are given from the ground. */
  protected abstract readonly floor: number;
}

const foot = new Quaternion(), hips = new Quaternion(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
/** What it does with its hands while it talks, one after the other: offers something, lifts a finger, swears by its heart, points. */
const TALKS = [{ x: 0.27, y: 0.87, z: 0.23, curl: 0.12, tilt: -0.5, roll: 0.5 }, { x: 0.22, y: 1.05, z: 0.21, curl: 0.55, tilt: -0.4, roll: 0 }, { x: 0.075, y: 0.92, z: 0.18, curl: 0.2, tilt: -0.2, roll: -0.8 }, { x: 0.33, y: 0.98, z: 0.14, curl: 0.1, tilt: -0.3, roll: 0.7 }];
/** An old gentleman of cast iron: he is heavy, he takes his time, and he is proud of his moustache. */
export class LanternRig extends Rig {
  protected readonly floor = 0.56; readonly walk = new Walk(0.36, 0.62, 0.3); private idle = 0; private does = 0; private said = 0; private readonly dial = new Vector3(0.692, 0.206, 0.692);
  constructor(fig: Puppet) { super(fig, 0.02); fig.state.uIris.value.set(0.1, 0.95, 1.6); }
  pose(p: Pose, sight: Sight, dt: number): void {
    const t = (this.time += dt), { s, walk: w } = this, { stiff, kick, run, glad } = p, calm = uStill.value ? 0.35 : 1, air = p.up > 0.03 ? 1 : 0; w.update(p.way, p.yaw, dt); const free = 1 - stiff, still = (1 - run) * free * (1 - air), talk = sight.talk;
    // ---------- what it does when nothing happens: twirls its moustache, reads its gauge, stretches ----------
    if (still < 0.85 || glad > 0.1 || p.wave > 0.1 || talk > 0) { this.idle = 0; if (talk > 0) this.said += dt; } else if ((this.idle += dt) > 11) { this.idle = 0; this.does++; }
    const act = this.does % 3, into = this.idle - 6.5, doing = hill(into, 0, 0.5, 3, 3.6), twirl = act === 0 ? doing : 0, reads = act === 1 ? doing : 0, yawns = act === 2 ? doing : 0;
    // ---------- the body: it sinks over every step, leans into its way and to the inside of a turn ----------
    const { body, head } = this.fig.bones, shift = 0.013 * this.drift(0.42) * still, heavy = s.to('heavy', -0.022 * w.low - 0.02 * w.much - 0.02 * air - 0.018 * kick, 4.5, 0.42, dt); body.position.set(shift + 0.018 * w.over, this.at('body').y + heavy + 0.004 * Math.sin(t * 1.7) * still + 0.012 * yawns, 0);
    const lean = s.to('lean', 0.05 * w.much + 0.026 * w.speed - 0.07 * yawns + 0.05 * reads + 0.03 * talk * this.drift(1.3), 1.7, 0.5, dt), roll = s.to('roll', -0.030 * w.over - clamp(w.turn * w.speed * 0.012, -0.14, 0.14) - shift * 1.1, 2.2, 0.45, dt); body.rotation.set(lean * free, 0.07 * Math.sin(TAU * w.phase) * w.much, roll * free);
    // ---------- legs ----------
    hips.copy(body.quaternion).invert(); for (const [e, at, side] of [['L', 0, 1], ['R', 0.5, -1]] as const) {
      const f = w.foot(at, 0.07 + 0.06 * run), hip = this.at(`leg${e}`), ankle = this.at(`foot${e}`); aim.copy(hip).add(this.at(`shin${e}`)).add(ankle); aim.y += this.floor; aim.x += side * 0.008 * still; aim.y += f.y + air * 0.045; aim.z += f.z + air * (side * 0.05 + 0.02); aim.sub(body.position).applyQuaternion(hips).sub(hip); pole.set(side * 0.12, 0, 1);
      reach(this.b(`leg${e}`), this.b(`shin${e}`), this.at(`shin${e}`), ankle, aim, pole, 1); foot.setFromAxisAngle(X, f.toes + air * 0.35).premultiply(q0.setFromAxisAngle(Y, side * 0.13 * free)); this.b(`foot${e}`).quaternion.copy(q0.copy(body.quaternion).multiply(this.b(`leg${e}`).quaternion).multiply(this.b(`shin${e}`).quaternion).invert()).multiply(foot);
    }
    // ---------- arms ----------
    const swing = Math.cos(TAU * w.phase) * w.much * (0.09 + 0.05 * run), said = TALKS[Math.floor(this.said / 1.7) % TALKS.length], left = Math.floor(this.said / 5.1) % 2 === 1, loud = Math.min(1, talk * 4), hang = (e: 'L' | 'R', by: number) => {
      const fro = e === 'L' ? -swing : swing; let x = 0.226 - 0.012 * stiff + 0.02 * run, y = 0.632 + 0.09 * run + 0.4 * Math.max(0, fro) * run - 0.012 * stiff, z = 0.055 * free + 0.03 * stiff + fro + 0.05 * run, curl = 0.34 + 0.4 * run - 0.2 * stiff, tilt = -0.12 * free - 0.3 * run, roll = 0, out = 0.35;
      const to = (k: number, a: number, b: number, c: number, o: { curl: number; tilt: number; roll: number; out?: number }) => { x = lerp(x, a, k); y = lerp(y, b, k); z = lerp(z, c, k); curl = lerp(curl, o.curl, k); tilt = lerp(tilt, o.tilt, k); roll = lerp(roll, o.roll, k); out = lerp(out, o.out ?? 0.35, k); };
      if (air) to(0.8, 0.31, 0.86, 0.1, { curl: 0.05, tilt: -0.4, roll: 0.6, out: 1 });
      if (loud && (e === 'L') === left) to(loud * still, said.x + 0.012 * Math.sin(t * 5.3), said.y + 0.022 * Math.sin(t * 6.1), said.z, said);
      if (e === 'R' && twirl) to(twirl, 0.115 + 0.012 * Math.cos(t * 7), 1.225 + 0.012 * Math.sin(t * 7), 0.19, { curl: 0.7, tilt: -0.5, roll: -0.7, out: 1 }); if (e === 'L' && reads) to(reads, 0.15, 0.665 + 0.006 * Math.sin(t * 16) * (into > 1.4 ? 1 : 0), 0.215, { curl: 0.6, tilt: -0.7, roll: -0.5 }); if (yawns) to(yawns, 0.33, 0.92, -0.05, { curl: 0.75, tilt: 0.2, roll: 0.4, out: 1 });
      if (glad > 0.05) to(glad, 0.30, 1.21 + 0.035 * Math.sin(t * 9 + by) * calm, 0.09, { curl: 0.1, tilt: -0.2, roll: 0.35, out: 1 }); if (e === 'R' && p.wave > 0.02) to(p.wave, 0.325 + 0.05 * Math.sin(t * 7.5), 1.235, 0.1, { curl: 0.04, tilt: -0.1, roll: 0.35 * Math.sin(t * 7.5 - 0.6), out: 1 }); if (kick > 0.5) to(0.5, 0.31, 0.95, 0.14, { curl: 0, tilt: -0.5, roll: 0.5 });
      this.hand(e, x, y, z, { curl, tilt, roll, out, quick: run > 0.4 ? 5 : 2.6 }, dt);
    }; hang('L', 0); hang('R', 1.4);
    // ---------- the head: heavy glass on a neck of rubber ----------
    const yaw = s.to('yaw', clamp(sight.side * 0.72, -0.85, 0.85) * free * (1 - reads) + 0.5 * reads, 1.5, 0.62, dt), nod = talk * 0.05 * Math.sin(t * 4.3) + 0.04 * this.drift(0.6) * still, pitch = s.to('pitch', clamp(sight.high * 0.55, -0.3, 0.3) * free * (1 - reads) - 0.34 * reads + 0.16 * yawns, 1.8, 0.5, dt); head.rotation.set(-pitch - lean * 0.6 * free + nod * free, yaw, s.to('tip', (0.055 * this.drift(0.5, 3) * still + glad * 0.1 * Math.sin(t * 5) * calm + 0.05 * twirl) * free - roll * 0.7, 1.9, 0.32, dt)); this.lay('head', 0, s.to('hop', 0.012 * kick + 0.4 * heavy, 5, 0.25, dt) - 0.4 * heavy, 0);
    const lit = 1 - stiff; this.face({ wide: Math.max(kick, air * 0.7), glad: Math.max(glad, 0.35 * twirl), tired: 0.22 * still + 0.5 * yawns, cross: 0, talk, shut: stiff > 0.4 ? 1 : 0 }, { ...sight, side: reads ? 0.75 : sight.side, high: reads ? -0.7 : sight.high }, { yaw, pitch }, dt);
    const lip = 0.10 * glad + 0.05 * talk * Math.sin(t * 17) + 0.1 * kick; this.b('curlL').rotation.set(0, 0, s.to('mL', 0.22 * glad + lip, 4, 0.3, dt)); this.b('curlR').rotation.set(0, 0, -s.to('mR', 0.22 * glad + lip + 0.3 * twirl * Math.sin(t * 7), 4, 0.3, dt)); this.b('jaw').rotation.x = -s.to('jaw', 0.75 * talk + 0.5 * kick + 0.35 * glad + 0.55 * yawns, 9, 0.6, dt);
    // ---------- what hangs on it ----------
    const wind = w.speed * 0.13, flap = calm * Math.sin(t * 12.5) * Math.min(1, w.speed * 0.3), side = clamp(-w.turn * 0.08, -0.3, 0.3); for (const [i, name] of ['scarf1', 'scarf2', 'scarf3'].entries()) this.b(name).rotation.set(s.to(`sx${i}`, -clamp(wind * 0.35, 0, 0.32) + (i ? 0.10 * flap * i : 0) + 0.05 * w.low - lean * (i ? 0 : 1) + 0.02 * this.drift(0.9, i), 2.2 + i, 0.28, dt), 0, s.to(`sz${i}`, -clamp(wind, 0, 0.55) * (i ? 0.35 : 0.8) + side + 0.12 * flap * i - (i ? 0 : roll) + 0.03 * this.drift(0.7, i + 4), 1.8 + i, 0.25, dt));
    this.b('door').rotation.y = clamp(s.to('door', -w.turn * 0.14 + 0.10 * w.low + 0.22 * kick + 0.05 * this.drift(0.5, 8), 1.5, 0.14, dt), -0.8, 0.45); this.b('needle').quaternion.setFromAxisAngle(this.dial, -4.712 * clamp(s.to('mbar', (22 + 26 * kick + 9 * glad - 15 * stiff + 6 * run + (reads && into > 1.4 ? 5 * Math.sin(t * 16) : 0)) / 60, 2.4, 0.22, dt) + 0.006 * Math.sin(t * 31), 0, 1));
    // ---------- its light ----------
    const { uFire, uFlame, uWild, uTalk } = this.fig.state, flick = 1 + calm * (0.045 * Math.sin(t * 11.3 + Math.sin(t * 4.1) * 2) + 0.03 * Math.sin(t * 23.7)), high = s.to('flame', 0.72 + 0.28 * lit + 0.42 * kick + 0.2 * glad + 0.10 * talk, 3, 0.35, dt), power = Math.max(0, s.to('fire', 0.74 + 0.26 * lit + 0.5 * kick + 0.12 * glad, 2.5, 0.6, dt)) * flick;
    uFlame.value.set(s.to('fx', clamp(w.turn * 0.12, -0.7, 0.7), 2.4, 0.3, dt), s.to('fz', -clamp(w.speed * 0.2, 0, 1), 2.4, 0.3, dt), high); uWild.value = 0.6 * w.much + kick; uFire.value.set(1.9, 0.92, 0.26).multiplyScalar(power); uTalk.value = s.to('voice', talk, 12, 0.8, dt);
  }
  /** How bright it is, for the light around it. */
  get power(): number { return this.fig.state.uFire.value.x / 1.9; }
}

/** The main fuse on her two springs: quick, offended, and never without her suitcase. */
export class FuseRig extends Rig {
  protected readonly floor = 0.425; readonly walk = new Walk(0.42, 0.7, 0.3); private said = 0; private last = 0;
  constructor(fig: Puppet) { super(fig, 0.028); fig.state.uIris.value.set(1.5, 0.62, 0.12); }
  pose(p: Pose, sight: Sight, dt: number): void {
    const t = (this.time += dt), { s, walk: w } = this, { charge, worn, sits, kick, glad, run } = p, calm = uStill.value ? 0.25 : 1, air = p.up > 0.03 ? 1 : 0, talk = sight.talk; w.update(p.way, p.yaw, dt); if (talk > 0) this.said += dt; const up = 1 - sits, still = (1 - run) * up * (1 - air), waits = sight.waits && !glad ? still * (1 - Math.min(1, talk * 4)) : 0;
    // ---------- the body bounces on its springs ----------
    const { body } = this.fig.bones, pant = worn * Math.sin(t * 9), y = s.to('y', (-0.075 * w.low - 0.02 * w.much + 0.045 * air - 0.085 * charge - 0.055 * worn - 0.05 * kick + 0.014 * Math.sin(t * 2.6) * still + 0.02 * pant + 0.02 * talk * Math.sin(t * 5)) * up - 0.292 * sits, 3.4, sits > 0.5 ? 0.6 : 0.3, dt), shiver = charge * calm;
    body.position.set(0.024 * w.over + 0.016 * this.drift(0.6) * still + shiver * 0.007 * Math.sin(t * 71), Math.max(0.1, this.floor + y), shiver * 0.007 * Math.cos(t * 83) - 0.03 * sits); const lean = s.to('lean', 0.022 * w.speed + 0.2 * worn - 0.13 * sits - 0.12 * charge + 0.05 * glad * Math.sin(t * 7) * calm, 2.4, 0.42, dt), roll = s.to('roll', -0.05 * w.over - clamp(w.turn * w.speed * 0.012, -0.2, 0.2) + 0.07 * worn * Math.sin(t * 3.3) + 0.05 * this.drift(0.7, 1) * still, 2.6, 0.35, dt);
    const yaw = s.to('yaw', clamp(sight.side * 0.55, -0.6, 0.6) * (1 - run * 0.7), 2, 0.6, dt), pitch = s.to('pitch', clamp(sight.high * 0.4, -0.2, 0.25) * still + 0.12 * sits, 2, 0.6, dt); body.rotation.set(lean - pitch, yaw, roll + shiver * 0.018 * Math.sin(t * 60)); body.scale.set(1 + 0.03 * charge, 1 - 0.04 * charge, 1 + 0.03 * charge);
    // ---------- her feet stand for themselves ----------
    for (const [e, at, side] of [['L', 0, 1], ['R', 0.5, -1]] as const) {
      const f = w.foot(at, 0.1 + 0.07 * run), b = this.b(`foot${e}`), r = this.at(`foot${e}`), tap = waits && e === 'L' ? 0.32 * Math.max(0, Math.sin(t * 7.5)) * ease(this.drift(0.35, 5), -0.2, 0.1) : 0; b.position.set(r.x + side * (0.03 * charge + 0.05 * sits), r.y + f.y * up + 0.028 * tap + air * -0.05 - 0.035 * sits, r.z + f.z * up + air * side * 0.05 + 0.33 * sits); b.rotation.set(f.toes * up + air * 0.5 - tap - sits * (1.12 + 0.07 * Math.sin(t * 1.7 + side)), side * (0.16 + 0.14 * sits), 0);
    }
    // ---------- one hand has the suitcase; the other one holds her hat, waves, or is put on her hip ----------
    const swing = Math.cos(TAU * w.phase) * w.much, loud = Math.min(1, talk * 4) * (1 - run), beat = Math.sin(this.said * 3.7); let x = 0.462, y1 = 0.56, z = 0.07 - 0.10 * swing, o = { curl: 0.32, tilt: -0.15, roll: 0, out: 0.5 };
    const to = (k: number, a: number, b: number, c: number, q: typeof o) => { x = lerp(x, a, k); y1 = lerp(y1, b, k); z = lerp(z, c, k); o = { curl: lerp(o.curl, q.curl, k), tilt: lerp(o.tilt, q.tilt, k), roll: lerp(o.roll, q.roll, k), out: lerp(o.out, q.out, k) }; };
    if (waits) to(waits, 0.345, 0.60, 0.075, { curl: 0.5, tilt: 0.3, roll: -1, out: 1.6 }); if (run > 0.2 && !worn) to(ease(w.speed, 2, 3.2), 0.49, 1.03, 0.12, { curl: 0.7, tilt: -0.3, roll: -0.5, out: 1 }); if (loud) to(loud, 0.49 + 0.02 * beat, 0.80 + 0.07 * beat, 0.22, { curl: 0.1, tilt: -0.6, roll: 0.5, out: 0.8 }); if (worn || sits) to(Math.max(worn, sits * 0.9), 0.44, 0.93, 0.24 + 0.03 * Math.sin(t * 13), { curl: 0.05, tilt: -0.5 + 0.5 * Math.sin(t * 13), roll: -0.3, out: 1 });
    if (charge) to(charge, 0.56, 0.86, 0.1, { curl: 0, tilt: -0.3, roll: 0.9, out: 1 }); if (air) to(0.9, 0.55, 0.97, 0.05, { curl: 0, tilt: 0, roll: 0.6, out: 1 }); if (glad > 0.05) to(glad, 0.52, 1.02 + 0.04 * Math.sin(t * 10) * calm, 0.1, { curl: 0.1, tilt: 0, roll: 0.4, out: 1 }); if (p.wave > 0.02) to(p.wave, 0.53 + 0.045 * Math.sin(t * 8), 1.03, 0.12, { curl: 0.05, tilt: 0, roll: 0.45 * Math.sin(t * 8 - 0.6), out: 1 });
    this.hand('L', x, y1, z, { ...o, quick: run > 0.4 || charge > 0.3 ? 4.5 : 2.8 }, dt); const lift = 0.16 * air + 0.13 * glad + 0.10 * charge; this.hand('R', 0.462 + 0.06 * lift + 0.02 * sits, 0.552 + lift * 1.2 + 0.05 * sits, 0.075 + 0.09 * swing + 0.06 * sits, { curl: 0.88, tilt: 0, roll: 0, out: 0.5, quick: 3.2 }, dt);
    // a suitcase hangs straight down from whatever hand it is in
    const c = this.b('case'); q0.copy(body.quaternion).multiply(this.b('armR').quaternion).multiply(this.b('foreR').quaternion).multiply(this.b('handR').quaternion).invert(); c.quaternion.setFromAxisAngle(X, s.to('cx', 0.34 * swing * Math.min(1, w.speed * 0.4) - 0.05 * w.speed * w.much, 1.5, 0.16, dt)).premultiply(q1.setFromAxisAngle(k.set(0, 0, 1), s.to('cz', -0.06 * lift - roll + 0.05 * this.drift(0.8, 6), 1.5, 0.2, dt))).premultiply(q0);
    // ---------- her hat comes down a moment later than her head ----------
    const vy = dt > 0 && dt < 0.4 ? clamp((body.position.y + p.up - this.last) / dt, -3, 3) : 0; this.last = body.position.y + p.up; this.lay('hat', 0, Math.max(0, s.to('hat', -vy * 0.035 + 0.16 * kick, 2.6, 0.42, dt)), 0); this.b('hat').rotation.set(s.to('hx', -0.05 - 0.14 * sits - 0.1 * worn + vy * 0.03 + 0.12 * kick - 0.02 * w.speed, 2.4, 0.3, dt), 0, s.to('hz', -0.075 + 0.05 * this.drift(0.6, 7) - roll * 0.5 + 0.2 * kick, 2.2, 0.28, dt));
    // ---------- her face ----------
    const cross = Math.max(charge, waits * 0.8, run * 0.45 * (1 - worn), loud * 0.35) * (1 - glad); this.face({ wide: Math.max(kick * 0.9, air * 0.8), glad, tired: Math.max(worn, sits * 0.6, still * 0.15), cross, talk, shut: 0 }, sight, { yaw, pitch }, dt);
    const open = s.to('mouth', 0.020 * talk + 0.013 * worn * (0.6 + 0.4 * Math.sin(t * 9)) + 0.012 * glad + 0.018 * kick + 0.010 * charge, 9, 0.6, dt), smile = s.to('smile', 0.016 * glad - 0.011 * cross - 0.008 * worn, 4, 0.5, dt); this.lay('lipU', 0, open * 0.45 + smile * 0.15, 0); this.lay('lipL', 0, -open - smile * 0.3, 0); for (const [e, side] of [['L', 1], ['R', -1]] as const) this.lay(`mou${e}`, side * (0.25 * smile - 0.2 * open), smile - open * 0.2, 0);
    // ---------- what glows in her ----------
    const { uFire, uHeat, uTalk, uIris } = this.fig.state, weak = 1 - 0.85 * worn * (0.5 + 0.5 * Math.sin(t * 17)), hot = clamp(s.to('heat', 0.30 + 0.05 * Math.sin(t * 2.6) + 0.7 * charge + 0.4 * kick + 0.08 * talk - 0.16 * sits, 5, 0.8, dt), 0, 1) * weak; uHeat.value = hot; const white = ease(hot, 0.4, 1); uFire.value.set(lerp(1.5, 3.0, white), lerp(0.46, 3.3, white), lerp(0.08, 4.2, white)).multiplyScalar(hot * 2.2); uTalk.value = s.to('voice', talk, 12, 0.8, dt); uIris.value.set(lerp(1.5, 0.9, charge), lerp(0.62, 1.5, charge), lerp(0.12, 2.6, charge));
  }
}

/** Herr Lampe behind his counter. `down`: his stamp is on the paper. */
export class ClerkRig extends Rig {
  protected readonly floor = 0;
  constructor(fig: Puppet) { super(fig, 0.018); fig.state.uIris.value.set(0.35, 1.3, 0.55); fig.state.uFire.value.set(1.6, 1.0, 0.42); }
  pose(o: { down: number; hurry: number; sight: Sight }, dt: number): void {
    const t = (this.time += dt), { s } = this, { down, sight } = o, calm = uStill.value ? 0.3 : 1, { body, head } = this.fig.bones, tick = Math.sin(t * (2.2 + 3 * o.hurry)); body.position.y = s.to('y', -0.022 * down + 0.004 * Math.sin(t * 1.8), 5, 0.4, dt); body.rotation.set(s.to('lean', 0.05 + 0.14 * down, 3.4, 0.45, dt), 0, s.to('roll', -0.03 - 0.05 * down + 0.02 * this.drift(0.6) * (1 - down), 2.6, 0.5, dt));
    const yaw = s.to('yaw', (sight.side * 0.7 + 0.12 * this.drift(0.8)) * (1 - down), 2, 0.55, dt), pitch = s.to('pitch', sight.high * 0.4 * (1 - down) - 0.34 * down, 3, 0.5, dt); head.rotation.set(-pitch, yaw, s.to('tip', 0.07 * this.drift(0.6, 3) * (1 - down), 2, 0.4, dt));
    // the stamp hangs over the paper and waits; it falls faster than it rises
    this.hand('L', 0.31, lerp(0.46 + 0.02 * tick, STAMPED, down), lerp(0.20, 0.265, down), { tilt: 0, roll: 0, out: 1.1, quick: down > 0.3 ? 9 : 3 }, dt); this.hand('R', 0.27, 0.075 + 0.006 * Math.max(0, Math.sin(t * 9)) * calm, 0.245, { tilt: 0, roll: 0, out: 1.1 }, dt); q0.copy(body.quaternion).multiply(this.b('armL').quaternion).multiply(this.b('foreL').quaternion).multiply(this.b('handL').quaternion).invert(); this.b('stamp').quaternion.setFromAxisAngle(X, s.to('sx', -0.22 * (1 - down), 5, 0.5, dt)).premultiply(q0);
    this.face({ wide: 0.3 * o.hurry + 0.8 * hill(down, 0.6, 0.9, 2, 3), glad: 0, tired: 0.5 * (1 - down), cross: 0.35 + 0.4 * o.hurry, talk: 0, shut: 0 }, { ...sight, high: down > 0.5 ? -0.8 : sight.high }, { yaw, pitch }, dt); for (const [e, side] of [['L', 1], ['R', -1]] as const) this.b(`curl${e}`).rotation.set(0, 0, side * s.to(`m${e}`, 0.05 * tick - 0.12 - 0.15 * down, 4, 0.35, dt));
  }
}
/** How a briefcase is right now, from 0 to 1 but `way`, `yaw` and the seconds since it was caught. */
export interface BagPose { way: number; yaw: number; run: number; worn: number; caught: number }
/** A briefcase of the lobby on the legs of a suit: it waddles, runs with a flapping lid, pants with it, and sits down when it is caught, and out comes what was in it. */
export class BagRig extends Rig {
  protected readonly floor = 0.385; readonly walk = new Walk(0.26, 0.3, 0.24);
  constructor(fig: Puppet, hue: readonly [number, number, number]) { super(fig, 0.022); fig.state.uTint.value.set(...hue); fig.state.uIris.value.set(1.45, 0.8, 0.2); }
  pose(p: BagPose, sight: Sight, dt: number): void {
    const t = (this.time += dt), { s, walk: w } = this, { run, worn, caught } = p, calm = uStill.value ? 0.3 : 1, sits = caught > 0 ? 1 : 0, out = caught > 0.35 ? 1 : 0, { talk } = sight; w.update(p.way, p.yaw, dt); const down = s.to('sits', sits, 2.6, 0.5, dt), stands = 1 - down, still = (1 - w.much) * stands, pant = Math.sin(t * 8.5);
    // ---------- it waddles when it walks, and hops when it runs ----------
    const { body } = this.fig.bones, y = s.to('y', -0.02 * w.much - 0.014 * w.low * (1 - run) - 0.045 * run * w.low - 0.035 * worn + 0.010 * worn * pant, 7, 0.5, dt), lean = s.to('lean', 0.05 * w.much + 0.20 * run + 0.19 * worn + 0.02 * worn * pant - 0.1 * sits, 3, 0.45, dt), roll = s.to('roll', -(0.10 - 0.05 * run) * w.over - clamp(w.turn * w.speed * 0.014, -0.25, 0.25) + 0.05 * this.drift(0.7) * still, 3.4, 0.4, dt);
    body.position.set(0.02 * w.over * (1 - run), lerp(this.floor + y, 0.03, down), -0.02 * down); body.rotation.set(lean, 0.12 * Math.sin(TAU * w.phase) * w.much * (1 - run), roll);
    // ---------- legs, short as they are ----------
    hips.copy(body.quaternion).invert(); for (const [e, at, side] of [['L', 0, 1], ['R', 0.5, -1]] as const) {
      const f = w.foot(at, 0.06 + 0.07 * run), hip = this.at(`leg${e}`), ankle = this.at(`foot${e}`), tap = e === 'L' ? still * Math.max(0, this.drift(0.3, 5) - 0.3) * Math.max(0, Math.sin(t * 9)) : 0; aim.copy(hip).add(this.at(`shin${e}`)).add(ankle); aim.y += this.floor;
      aim.set(lerp(aim.x + side * 0.015 * worn, side * 0.16, down), lerp(aim.y + f.y, 0.065, down), lerp(aim.z + f.z, 0.29, down)).sub(body.position).applyQuaternion(hips).sub(hip); pole.set(side * 0.15, 0.3 * down, 1);
      reach(this.b(`leg${e}`), this.b(`shin${e}`), this.at(`shin${e}`), ankle, aim, pole, 1); foot.setFromAxisAngle(X, f.toes * stands - 0.35 * tap - down * (1.1 + 0.06 * Math.sin(t * 1.3 + side))).premultiply(q0.setFromAxisAngle(Y, side * (0.16 + 0.14 * down))); this.b(`foot${e}`).quaternion.copy(q0.copy(body.quaternion).multiply(this.b(`leg${e}`).quaternion).multiply(this.b(`shin${e}`).quaternion).invert()).multiply(foot);
    }
    // ---------- its lid is its mouth; below it the eyes look out ----------
    const flaps = Math.sin(t * 19) * run * calm, lid = clamp(s.to('lid', 0.26 - 0.03 * w.low * w.much + 0.10 * run + 0.15 * flaps + worn * (0.20 + 0.13 * pant) + 0.16 * talk + 0.88 * sits, sits ? 2.6 : 6, 0.32, dt), 0.21, 1.3); this.b('lid').rotation.x = lid;
    for (const [i, name] of ['tie1', 'tie2', 'tie3'].entries()) this.b(name).rotation.set(s.to(`tx${i}`, (i ? 0 : -lid * 0.9) - 0.12 * Math.max(0, flaps) + 0.03 * this.drift(0.9, i), 2.4 + i, 0.3, dt), 0, s.to(`tz${i}`, (i ? 0.4 : 1) * (0.45 * run * Math.sin(t * 7.3 - i) * calm + 0.16 * w.over * (1 - run) - roll), 2 + i, 0.22, dt));
    this.b('grip').rotation.x = -clamp(s.to('grip', 0.06 + 0.5 * run + 0.4 * flaps + 1.35 * sits, 4, 0.25, dt), 0, 1.7); this.b('tag').rotation.set(s.to('gx1', 0.5 * run + 0.2 * w.low, 2.2, 0.15, dt), 0, s.to('gz1', -roll * 1.5 + 0.35 * flaps, 2, 0.15, dt));
    this.lay('eyes', 0, s.to('ey', 0.02 * run - 0.05 * worn - 0.075 * sits + 0.008 * flaps, 4, 0.4, dt), 0.01 * sits); this.b('eyes').rotation.set(0, s.to('look', clamp(sight.side * 0.4, -0.35, 0.35) * stands, 2.5, 0.6, dt), 0); this.lay('law', 0, s.to('law', 0.37 * out + 0.012 * flaps, out ? 1.5 : 5, 0.38, dt), 0.012 * out); this.b('law').rotation.set(0, 0, s.to('lz', 0.05 * this.drift(0.8, 4) * out, 1.5, 0.3, dt));
    this.face({ wide: Math.max(run * 0.9, out ? 0 : sits), glad: 0, tired: Math.max(worn, 0.7 * out), cross: 0.35 * still * (1 - out), talk, shut: 0 }, { ...sight, high: out ? 0.6 : sight.high }, { yaw: 0, pitch: 0 }, dt);
    // ---------- the light it carries away, and gives back ----------
    const { uFire, uTalk } = this.fig.state, power = Math.max(0, s.to('fire', sits ? (caught < 0.6 ? 3 : 0.1) : 0.85 + 0.35 * run + 0.1 * worn * pant, sits ? 1.6 : 3, 0.7, dt)) * (1 + 0.05 * calm * Math.sin(t * 13)); uFire.value.set(1.75, 1.0, 0.36).multiplyScalar(power); uTalk.value = s.to('voice', talk, 12, 0.8, dt);
  }
  get power(): number { return this.fig.state.uFire.value.x / 1.75; }
}
/** How high his hand is, over the floor he sits on, when the stamp lies on the counter. */
export const STAMPED = 0.221;
