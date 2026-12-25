import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { Spring } from '@/game/animation/springs';
import { STAGE_HALF } from '@/game/combat/constants';

export interface CameraFeel { /** 0..1 */ shake: number; /** 0..1 zoom on heavy hits */ punch: number; /** 0.85..1.25 */ distance: number }
export interface CameraBase { height: number; look: number; minDist: number; fov: number }
export interface Body { x: number; y: number; height: number; /** highest place that belongs into the picture, when that is not the head of somebody who stands */ top?: number; /** metres it reaches to both sides of `x`; more for somebody who lies */ wide?: number }
export interface Shot { position: Vector3; target: Vector3; fov: number; roll?: number; /** nobody may leave the picture: the camera moves back until both are in it */ both?: boolean }

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
/** Smooth pseudo noise, good enough for camera shake. */
const wobble = (t: number, s: number) => Math.sin(t * 31.7 + s) * 0.5 + Math.sin(t * 53.3 + s * 2.1) * 0.3 + Math.sin(t * 91.1 + s * 3.7) * 0.2;
const ahead = new Vector3(), right = new Vector3(), above = new Vector3(), v = new Vector3();
/** metres to both sides of the middle of a body that belong into the picture */
const WIDE = 0.42;

/**
 * Side-view camera that always keeps both fighters in the picture, on any aspect ratio. It has weight: it starts and stops softly,
 * gives way in the direction of a heavy blow, moves in on whoever does something special and never stands completely still.
 */
export class FightCamera {
  readonly cam = new PerspectiveCamera(33, 16 / 9, 0.08, 420);
  feel: CameraFeel = { shake: 1, punch: 1, distance: 1 };
  /** no swaying and no swinging round (accessibility) */
  calm = false;
  /** share of the picture that is covered by controls at the lower edge; the fight is shown above them */
  cover = 0;
  private base: CameraBase = { height: 1.1, look: 0, minDist: 4.5, fov: 33 };
  private readonly x = new Spring();
  private readonly dist = new Spring();
  private readonly lift = new Spring();
  private was = 0;
  private drift = 0;
  /** a blow pushes the camera: along the stage, upwards, and round its line of sight */
  private readonly push = new Spring();
  private readonly jerk = new Spring();
  private readonly tilt = new Spring();
  /** who the view leans towards, and how far it has got there */
  private aim: { x: number; k: number } = { x: 0, k: 0 };
  private readonly near = new Spring();
  private readonly swing = new Spring();
  /** metres the camera has moved back so that nobody leaves the picture */
  private back = 0;
  private shifted = 0;
  private trauma = 0;
  private zoom = 0;
  private time = 0;
  private shotWeight = 0;
  private shot: Shot | null = null;
  private lastShot: Shot | null = null;
  /** share of the way back to the fight that a second brings */
  private homing = 2.2;
  /** metres an effect throws the camera in this picture; added to its place, never to what it remembers */
  readonly jolt = { x: 0, y: 0 };
  private pos = new Vector3();
  private look = new Vector3();

  configure(b: CameraBase) { this.base = b; }

  /** 0..1 impulse, stacks up to 1 */
  shake(amount: number) { this.trauma = Math.min(1, this.trauma + amount * this.feel.shake); }
  punch(amount: number) { this.zoom = Math.min(1, Math.max(this.zoom, amount * this.feel.punch)); }
  /** A blow in direction `dir` takes the camera along for a moment, `power` 0..1. */
  kick(dir: number, power: number) {
    const k = power * this.feel.shake;
    this.push.v = MathUtils.clamp(this.push.v + dir * k * 1.7, -2.4, 2.4); this.jerk.v = MathUtils.clamp(this.jerk.v - k * 0.5, -1, 1); this.tilt.v = MathUtils.clamp(this.tilt.v - dir * k * 0.3, -0.5, 0.5);
  }
  /** Leans the view towards the place `x`, 0..1. Has to be called for every picture in which it is to do so. */
  focus(x: number, k: number) { this.aim.x = x; this.aim.k = k; }

  /** Cinematic framing. `null` returns to the fight view, within `seconds`; `cut` skips the blend. */
  setShot(s: Shot | null, cut = false, seconds = 0.45) {
    if (!s && this.shot) this.homing = 1 / seconds;
    if (s) this.lastShot = s;
    this.shot = s;
    if (cut) { this.shotWeight = s ? 1 : 0; this.back = 0; }
  }

  update(a: Body, b: Body, aspect: number, dt: number, snap = false) {
    const c = this.cam, bs = this.base, open = 1 - this.cover;
    this.time += dt;
    const fov = aspect < 1 ? MathUtils.lerp(52, bs.fov, MathUtils.clamp((aspect - 0.5) * 2, 0, 1)) : bs.fov;
    const tv = Math.tan((fov * Math.PI) / 360), th = tv * aspect;
    const sep = Math.abs(a.x - b.x) + Math.max(0, (a.wide ?? WIDE) - WIDE, (b.wide ?? WIDE) - WIDE), top = Math.max(a.top ?? a.y + a.height, b.top ?? b.y + b.height);
    const need = Math.max(bs.minDist, (sep / 2 + 0.95) / th, (top + 0.62) / (1.62 * tv * open)) * this.feel.distance;
    const mid = MathUtils.clamp((a.x + b.x) / 2, -STAGE_HALF + 1, STAGE_HALF - 1), up = Math.max(a.y, b.y) * 0.25;
    if (snap) { this.x.reset(mid); this.dist.reset(need); this.lift.reset(up); this.near.reset(); this.swing.reset(); this.drift = 0; this.back = 0; this.was = mid; } else if (dt > 0) {
      this.drift = damp(this.drift, MathUtils.clamp((mid - this.was) / dt, -4, 4), 6, dt); this.was = mid;
      // it keeps up with two who run, instead of trailing behind them
      this.x.step(mid + this.drift * 0.2, 9, 1, dt);
      this.dist.step(need, need > this.dist.x ? 8.5 : 3.8, 1, dt);
      this.lift.step(up, 10, 1, dt);
      this.near.step(this.aim.k, this.aim.k > this.near.x ? 7 : 4, 1, dt);
      const side = MathUtils.clamp((this.aim.x - mid) * 2, -1, 1);
      this.swing.step(this.calm ? 0 : side * this.aim.k * 0.085 + Math.sin(this.time * 0.37) * 0.013 + Math.sin(this.time * 0.23 + 1) * 0.009, 3.4, 1, dt);
    }
    this.aim.k = 0;
    const lean = this.near.x, dist = this.dist.x * (1 - 0.12 * lean), half = this.dist.x * tv, x = this.x.x + (this.aim.x - this.x.x) * 0.2 * lean;
    const look = MathUtils.lerp(half * 0.76, 1.02, 0.3) * (1 - 0.05 * lean) + bs.look + this.lift.x;
    this.pos.set(x + Math.sin(this.swing.x) * dist, bs.height + (this.dist.x - bs.minDist) * 0.07 + this.lift.x * 0.6 - 0.07 * lean, Math.cos(this.swing.x) * dist);
    this.look.set(x, look, 0);
    let f = fov * (1 - this.zoom * 0.13), roll = 0, all = 1;
    this.zoom = Math.max(0, this.zoom - dt * 3.4);

    this.shotWeight = this.shot ? Math.min(1, this.shotWeight + dt * 3.2) : Math.max(0, this.shotWeight - dt * this.homing);
    const s = this.shot ?? this.lastShot;
    if (s && this.shotWeight > 0) {
      const w = this.shotWeight * this.shotWeight * (3 - 2 * this.shotWeight);
      this.pos.lerp(s.position, w);
      this.look.lerp(s.target, w);
      // narrow screens need a wider lens for shots composed in 16:9
      const sf = aspect < 1.6 ? (Math.atan(Math.tan((s.fov * Math.PI) / 360) * Math.min(1.9, 1.6 / aspect)) * 360) / Math.PI : s.fov;
      f = MathUtils.lerp(f, sf, w);
      roll = (s.roll ?? 0) * w;
      if (!s.both) all = 1 - w;
    }
    this.hold(a, b, f, aspect, all, dt, snap);

    const k = this.trauma * this.trauma, t = this.time;
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    this.push.step(0, 17, 0.5, dt); this.jerk.step(0, 19, 0.55, dt); this.tilt.step(0, 15, 0.5, dt);
    c.position.copy(this.pos);
    c.up.set(0, 1, 0);
    c.lookAt(this.look);
    c.position.x += wobble(t, 0) * k * 0.11 + this.push.x + this.jolt.x * this.feel.shake;
    c.position.y += wobble(t, 9) * k * 0.09 + this.jerk.x + this.jolt.y * this.feel.shake;
    c.rotateZ(roll + this.tilt.x + wobble(t, 4) * k * 0.016);
    c.fov = f;
    c.aspect = aspect;
    this.shift(aspect);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  /** Nobody leaves the picture: as long as it takes the camera moves back along its line of sight. */
  private hold(a: Body, b: Body, fov: number, aspect: number, k: number, dt: number, snap: boolean) {
    const tv = Math.tan((fov * Math.PI) / 360), th = tv * aspect * 0.95, high = tv * (1 - this.cover) * 0.95;
    ahead.copy(this.look).sub(this.pos).normalize(); right.set(-ahead.z, 0, ahead.x).normalize(); above.crossVectors(right, ahead);
    let more = 0;
    for (const p of [a, b]) for (const side of [-(p.wide ?? WIDE), p.wide ?? WIDE]) for (const y of [Math.max(0, p.y), p.top ?? p.y + p.height]) {
      v.set(p.x + side, y, 0).sub(this.pos);
      more = Math.max(more, Math.max(Math.abs(v.dot(right)) / th, Math.abs(v.dot(above)) / high) - v.dot(ahead));
    }
    more = Math.min(6, more * k);
    this.back = snap ? more : damp(this.back, more, more > this.back ? 15 : 3, dt);
    this.pos.addScaledVector(ahead, -this.back);
  }

  /** Moves the picture up by half of what is covered at its lower edge. */
  private shift(aspect: number) {
    if (this.cover <= 0) { if (this.shifted) { this.cam.clearViewOffset(); this.shifted = 0; } return; }
    this.shifted = this.cover;
    this.cam.setViewOffset(1000 * aspect, 1000, 0, this.cover * 500, 1000 * aspect, 1000);
  }
}
