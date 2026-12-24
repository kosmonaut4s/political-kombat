import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { STAGE_HALF } from '@/game/combat/constants';

export interface CameraFeel { /** 0..1 */ shake: number; /** 0..1 zoom on heavy hits */ punch: number; /** 0.85..1.25 */ distance: number }
export interface CameraBase { height: number; look: number; minDist: number; fov: number }
export interface Body { x: number; y: number; height: number }
export interface Shot { position: Vector3; target: Vector3; fov: number; roll?: number }

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
/** Smooth pseudo noise, good enough for camera shake. */
const wobble = (t: number, s: number) => Math.sin(t * 31.7 + s) * 0.5 + Math.sin(t * 53.3 + s * 2.1) * 0.3 + Math.sin(t * 91.1 + s * 3.7) * 0.2;

/** Side-view camera that always keeps both fighters in frame, on any aspect ratio. */
export class FightCamera {
  readonly cam = new PerspectiveCamera(33, 16 / 9, 0.08, 420);
  feel: CameraFeel = { shake: 1, punch: 1, distance: 1 };
  private base: CameraBase = { height: 1.1, look: 0, minDist: 4.5, fov: 33 };
  private x = 0;
  private lift = 0;
  private dist = 6;
  private trauma = 0;
  private zoom = 0;
  private time = 0;
  private shotWeight = 0;
  private shot: Shot | null = null;
  private lastShot: Shot | null = null;
  private pos = new Vector3();
  private look = new Vector3();

  configure(b: CameraBase) { this.base = b; }

  /** 0..1 impulse, stacks up to 1 */
  shake(amount: number) { this.trauma = Math.min(1, this.trauma + amount * this.feel.shake); }
  punch(amount: number) { this.zoom = Math.min(1, Math.max(this.zoom, amount * this.feel.punch)); }

  /** Cinematic framing. `null` returns to the fight view; `cut` skips the blend. */
  setShot(s: Shot | null, cut = false) {
    if (s) this.lastShot = s;
    this.shot = s;
    if (cut) this.shotWeight = s ? 1 : 0;
  }

  update(a: Body, b: Body, aspect: number, dt: number, snap = false) {
    const c = this.cam, bs = this.base;
    this.time += dt;
    const fov = aspect < 1 ? MathUtils.lerp(52, bs.fov, MathUtils.clamp((aspect - 0.5) * 2, 0, 1)) : bs.fov;
    const tv = Math.tan((fov * Math.PI) / 360), th = tv * aspect;
    const sep = Math.abs(a.x - b.x), top = Math.max(a.y + a.height, b.y + b.height);
    const need = Math.max(bs.minDist, (sep / 2 + 0.95) / th, (top + 0.62) / (1.62 * tv)) * this.feel.distance;
    const mid = MathUtils.clamp((a.x + b.x) / 2, -STAGE_HALF + 1, STAGE_HALF - 1);
    const up = Math.max(a.y, b.y) * 0.25;
    if (snap) { this.x = mid; this.dist = need; this.lift = up; } else {
      this.x = damp(this.x, mid, 7, dt);
      this.dist = damp(this.dist, need, need > this.dist ? 8 : 3.2, dt);
      this.lift = damp(this.lift, up, 9, dt);
    }
    const half = this.dist * tv;
    const look = MathUtils.lerp(half * 0.76, 1.02, 0.3) + bs.look + this.lift;
    this.pos.set(this.x, bs.height + (this.dist - bs.minDist) * 0.07 + this.lift * 0.6, this.dist);
    this.look.set(this.x, look, 0);
    let f = fov * (1 - this.zoom * 0.13), roll = 0;
    this.zoom = Math.max(0, this.zoom - dt * 3.4);

    this.shotWeight = this.shot ? Math.min(1, this.shotWeight + dt * 3.2) : Math.max(0, this.shotWeight - dt * 2.2);
    const s = this.shot ?? this.lastShot;
    if (s && this.shotWeight > 0) {
      const w = this.shotWeight * this.shotWeight * (3 - 2 * this.shotWeight);
      this.pos.lerp(s.position, w);
      this.look.lerp(s.target, w);
      // narrow screens need a wider lens for shots composed in 16:9
      const sf = aspect < 1.6 ? (Math.atan(Math.tan((s.fov * Math.PI) / 360) * Math.min(1.9, 1.6 / aspect)) * 360) / Math.PI : s.fov;
      f = MathUtils.lerp(f, sf, w);
      roll = (s.roll ?? 0) * w;
    }

    const k = this.trauma * this.trauma, t = this.time;
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    c.position.copy(this.pos);
    c.up.set(0, 1, 0);
    c.lookAt(this.look);
    c.position.x += wobble(t, 0) * k * 0.11;
    c.position.y += wobble(t, 9) * k * 0.09;
    c.rotateZ(roll + wobble(t, 4) * k * 0.016);
    c.fov = f;
    c.aspect = aspect;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }
}
