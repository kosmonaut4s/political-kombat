import { MathUtils } from 'three';
import type { Copies } from './LifeShape';

/** Metres: how far out a wheel stands, how high its middle, how far the pairs are apart. The same as in tools/robot/build.py. */
export const WHEELS = { x: 0.257, r: 0.1213, z: 0.291 } as const;
/** Front left, front right, and so on to the back: its left is +x. */
export const AXLES = [0, 1, 2, 3, 4, 5].map((i) => ({ x: i % 2 ? -WHEELS.x : WHEELS.x, z: WHEELS.z * (1 - Math.floor(i / 2)) }));
/** Numbers for each robot: place and turn; pitch, roll, lift, one of its own; six wheels up and down and two turned; eyes, mood, brake; flag, flutter, mast. */
export const ROBOT = ['aAt', 'aBy', 'aLow', 'aRoll', 'aEye', 'aFlag'] as const, NUMBERS = ROBOT.length * 4;

/** What it needs to know of a robot, whoever it belongs to. */
export interface Seen { readonly id: number; readonly x: number; readonly y: number; readonly z: number; readonly yaw: number; readonly tilt: number; readonly mood: number; readonly stare: number; readonly there: boolean }
/** A spring: where it is and how fast it moves. */
class Spring { at = 0; private v = 0; constructor(private readonly hard: number, private readonly soft: number) {} to(want: number, dt: number) { this.v += ((want - this.at) * this.hard - this.v * this.soft) * dt; this.at += this.v * dt; } }
export interface Pose {
  x: number; y: number; z: number; yaw: number; seen: number;
  /** metres a second, radians a second, and how fast the first changes */ v: number; turn: number; push: number;
  /** of the body: nose up, left side up, above the ground */ pitch: Spring; roll: Spring; lift: Spring;
  /** each wheel above the place where the robot stands, and how far the left and the right ones have turned */ low: number[]; left: number; right: number;
  /** where the eyes look, to its left and up; seconds it has looked at somebody; how happy it is, and whether it speaks */ eye: number; up: number; met: number; happy: number;
  brake: number; /** -1 to the right, 1 to the left, and seconds the light goes on for */ signal: number; hold: number;
  /** the flag: where it points and how hard the wind pulls; the top of the mast */ flag: number; wind: number; bendX: Spring; bendZ: Spring;
}
const G = 9.8, WIND = [2.1, 1.2], HANG = -0.045, near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
/** The stones of the pavement, a few millimetres, always the same at the same place. */
const stones = (x: number, z: number) => 0.0022 * (Math.sin(x * 23 + z * 9) + Math.sin(z * 27 - x * 11));

/** How a robot moves while it goes where it goes: everything comes from its places, so those of the other players move in the same way. Knows nothing of pictures. */
export class Poses {
  readonly all = new Map<number, Pose>();
  private frame = 0;
  private make(b: Seen): Pose {
    return { x: b.x, y: b.y, z: b.z, yaw: b.yaw, seen: 0, v: 0, turn: 0, push: 0, pitch: new Spring(150, 13), roll: new Spring(170, 15), lift: new Spring(260, 20), low: [0, 0, 0, 0, 0, 0], left: 0, right: 0, eye: 0, up: 0, met: 0, happy: 0, brake: 0, signal: 0, hold: 0, flag: 0, wind: 0.5, bendX: new Spring(210, 4), bendZ: new Spring(210, 4) };
  }
  /** `px` and `pz` are the places of whoever it may look at. */
  update(dt: number, robots: readonly Seen[], height: (x: number, z: number) => number | null, time: number, px: number, pz: number) {
    const frame = ++this.frame;
    for (const b of robots) if (b.there) {
      let p = this.all.get(b.id); const s = Math.sin(b.yaw), c = Math.cos(b.yaw);
      if (!p || Math.hypot(b.x - p.x, b.z - p.z) > 2) this.all.set(b.id, (p = this.make(b)));
      p.seen = frame; if (dt <= 0) continue;
      // metres ahead and the turn since the last picture
      const go = (b.x - p.x) * s + (b.z - p.z) * c, round = near(b.yaw - p.yaw), v = go / dt, was = p.v; Object.assign(p, { x: b.x, y: b.y, z: b.z, yaw: b.yaw });
      p.v += (v - p.v) * ease(14, dt); p.turn += (round / dt - p.turn) * ease(9, dt); p.push += (MathUtils.clamp((p.v - was) / dt, -7, 7) - p.push) * ease(16, dt);
      p.left = (p.left + (go - round * WHEELS.x) / WHEELS.r) % 6.283185; p.right = (p.right + (go + round * WHEELS.x) / WHEELS.r) % 6.283185;
      // every wheel on its own piece of ground; where there is none below it, it hangs
      const ground = AXLES.map((a) => { const x = b.x + a.x * c + a.z * s, z = b.z + a.z * c - a.x * s, h = height(x, z); return h === null ? 0 : h - b.y + stones(x, z); }), mean = ground.reduce((a, h) => a + h, 0) / 6, flies = mean < -0.16;
      ground.forEach((h, i) => { p.low[i] += ((flies ? HANG : MathUtils.clamp(h, -0.09, 0.11)) - p.low[i]) * ease(30, dt); });
      const hill = flies ? 0 : (ground[0] + ground[1] - ground[4] - ground[5]) / (4 * WHEELS.z), side = flies ? 0 : (ground[0] + ground[2] + ground[4] - ground[1] - ground[3] - ground[5]) / (6 * WHEELS.x);
      // it leans back when it sets off and dips when it brakes, leans out of a curve, and stretches its front legs to look up; small steps, or stiff springs would fly apart when a picture takes long
      const n = Math.ceil(dt / 0.012), t = dt / n, dip = (p.push / G) * 0.13, lean = MathUtils.clamp((p.v * p.turn) / G, -0.6, 0.6) * 0.16;
      for (let i = 0; i < n; i++) { p.pitch.to(hill + dip + b.tilt * 0.5, t); p.roll.to(side + lean, t); p.lift.to((flies ? 0 : mean) + b.tilt * 0.085, t); p.bendZ.to(-p.push * 0.007 - p.pitch.at * 0.02, t); p.bendX.to(-p.v * p.turn * 0.01, t); }
      // eyes: at whoever is there, into the curve, or a little here and there
      const look = near(Math.atan2(px - b.x, pz - b.z) - b.yaw), idle = Math.sin(time * 0.7 + b.id) * Math.sin(time * 0.31 + b.id * 2.7) * 0.6, e = ease(10, dt);
      p.eye += (MathUtils.clamp(MathUtils.lerp(Math.abs(p.turn) > 0.35 ? p.turn * 0.7 : idle, look * 1.3, b.mood), -1, 1) - p.eye) * e; p.up += (b.mood * 0.6 + (Math.abs(p.v) > 2 ? -0.15 : 0) - p.up) * e;
      p.met = b.mood > 0.6 ? p.met + dt : 0; p.happy += ((p.met > 0.75 && p.met < 2.3 ? 1 : 0) - p.happy) * ease(9, dt);
      p.brake += ((p.push < -0.5 || Math.abs(p.v) < 0.06 ? 1 : 0) - p.brake) * ease(18, dt);
      if (Math.abs(p.turn) > 0.6) { p.signal = Math.sign(p.turn); p.hold = 0.8; } else if ((p.hold -= dt) <= 0) p.signal = 0;
      // the wind that the flag feels is that of the city less its own way
      const gust = 0.6 + 0.4 * Math.sin(time * 1.05 + b.x * 0.12), wx = WIND[0] * gust - s * p.v, wz = WIND[1] * gust - c * p.v, wind = Math.hypot(wx, wz);
      p.flag += near(Math.atan2(wx * c - wz * s, wz * c + wx * s) - p.flag) * ease(2 + wind, dt); p.wind += (Math.min(1, wind / 4) - p.wind) * ease(4, dt);
    }
    for (const [id, p] of this.all) if (p.seen !== frame) this.all.delete(id);
  }
  /** Those closer than `close` to the camera in full, the others simpler; never more than there is room for. */
  show(robots: readonly Seen[], full: Copies, far: Copies, eye: { readonly x: number; readonly y: number; readonly z: number }, close: number) {
    let n = 0, f = 0;
    for (const b of robots) {
      const p = b.there ? this.all.get(b.id) : undefined; if (!p) continue;
      const fine = Math.hypot(b.x - eye.x, b.y - eye.y, b.z - eye.z) < close && (n + 1) * NUMBERS <= full.data.length, out = fine ? full : far; if (!fine && (f + 1) * NUMBERS > far.data.length) continue;
      out.data.set([b.x, b.y, b.z, b.yaw, p.pitch.at, p.roll.at, p.lift.at, (b.id % 64) * 0.29, ...p.low, p.left, p.right, p.eye, p.up, p.happy + (b.stare === Infinity ? 2 : 0), b.mood + (p.brake > 0.5 ? 2 : 0), p.flag, p.wind + (p.signal + 1) * 2, p.bendX.at, p.bendZ.at], (fine ? n++ : f++) * NUMBERS);
    }
    full.show(n); far.show(f);
  }
}
