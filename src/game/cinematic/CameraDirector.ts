import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { Spring } from '@/game/animation/springs';

/**
 * What a shot shows, not where the camera stands: the distance follows from what has to fit into the picture, so the same shot works on
 * a wide screen, on an upright phone and beside a menu.
 */
export interface Framing {
  /** middle of what is shown, in metres on the stage */
  at: readonly [x: number, y: number, z: number];
  /** degrees by which the camera stands to the right of the middle, and above it */
  yaw: number;
  pitch: number;
  /** metres that have to fit into the room */
  wide: number;
  high: number;
  fov: number;
  roll?: number;
  /** metres from the camera to what is sharp; the middle when it is left out */
  focus?: number;
  /** what is different when the picture is upright, where there is only room for the main thing */
  up?: Partial<Omit<Framing, 'up'>>;
  /** no further away than this: somebody stands behind the camera. The angle gets wider instead */
  reach?: number;
}
/** Part of the screen that is free for the picture, 0..1 from the upper left corner. */
export interface Room { x0: number; y0: number; x1: number; y1: number }
export const WHOLE: Room = { x0: 0, y0: 0, x1: 1, y1: 1 };

const RAD = Math.PI / 180;
const at = new Vector3(), to = new Vector3();
/** Smooth pseudo noise for the shake of a blow. */
const wobble = (t: number, s: number) => Math.sin(t * 31.7 + s) * 0.5 + Math.sin(t * 53.3 + s * 2.1) * 0.3 + Math.sin(t * 91.1 + s * 3.7) * 0.2;

/**
 * Leads the camera through menu and story. A new shot never cuts by itself: the camera has a mass, sets off softly, arrives softly and
 * can be sent somewhere else on its way. On top of that it is never quite still and gives way a little to the pointer.
 */
export class CameraDirector {
  readonly cam = new PerspectiveCamera(33, 16 / 9, 0.08, 420);
  /** no swaying, no rides: shots change behind a short fade */
  calm = false;
  /** -1..1, where the pointer is */
  readonly pointer = { x: 0, y: 0 };
  /** how much the camera sways on its own, 0..1 */
  sway = 1;
  /** metres to what is sharp */
  focus = 5;
  /** 0..1, how dark the picture is because a shot changes behind it */
  veil = 0;
  room: Room = WHOLE;
  private shot: Framing;
  private place = [new Spring(), new Spring(), new Spring()];
  private look = [new Spring(), new Spring(), new Spring()];
  private fov = new Spring();
  private roll = new Spring();
  private centre = [new Spring(), new Spring()];
  private hand = [new Spring(), new Spring()];
  private firm = 1.9;
  /** a ride over the heads of others: how high above the straight way, and how far it still is when the camera comes down again */
  private lift = new Spring();
  private over = 0;
  private down = 0;
  /** somebody stands right in front of the camera when it sets off: first up, then forward */
  private hold = false;
  private fresh = true;
  private time = 0;
  private trauma = 0;
  private waiting: Framing | null = null;
  private lastAspect = 0;

  constructor(first: Framing) { this.shot = first; }

  /** Sends the camera to another shot. `firm` is how quickly it gets there: 1.9 takes about two seconds. */
  go(f: Framing, o: { cut?: boolean; firm?: number; /** metres by which it rises on its way, and how far from the end it comes down again */ over?: number; down?: number; /** rises before it moves on */ hold?: boolean } = {}) {
    if (this.calm && !o.cut && !this.fresh) { if (this.shot !== f) this.waiting = f; return; }
    this.shot = f; this.firm = o.firm ?? 1.9; this.waiting = null;
    if (o.cut) { this.fresh = true; this.over = 0; } else { this.over = o.over ?? 0; this.down = o.down ?? 1; this.hold = o.hold ?? false; }
  }
  /** Is the room for the picture as high as it is wide, or higher? */
  get upright(): boolean { const r = this.room, a = this.lastAspect || 16 / 9; return a * (r.x1 - r.x0) < 1.05 * (r.y1 - r.y0); }
  private fit(f: Framing): Framing { return f.up && this.upright ? { ...f, ...f.up } : f; }
  /** Where the camera will stand for a shot. */
  spot(shot: Framing, out: Vector3): Vector3 { const f = this.fit(shot), far = this.reach(f).far, y = f.yaw * RAD, q = f.pitch * RAD; return out.set(f.at[0] + Math.sin(y) * Math.cos(q) * far, f.at[1] + Math.sin(q) * far, f.at[2] + Math.cos(y) * Math.cos(q) * far); }

  /** Distance and half height of the picture at one metre with which everything fits into the room. */
  private reach(s: Framing): { far: number; tv: number } {
    const r = this.room, a = this.lastAspect || 16 / 9, w = Math.max(0.1, r.x1 - r.x0), h = Math.max(0.1, r.y1 - r.y0);
    let tv = Math.tan((s.fov * RAD) / 2);
    const need = Math.max(s.wide / (2 * a * w), s.high / (2 * h));
    if (s.reach && need / tv > s.reach) tv = Math.min(0.86, need / s.reach);
    return { far: need / tv, tv };
  }
  /** A shot that moves by itself: call it for every picture. */
  follow(f: Framing, firm = 6) { this.shot = f; this.firm = firm; this.waiting = null; }
  shake(k: number) { if (!this.calm) this.trauma = Math.min(1, this.trauma + k); }

  update(aspect: number, dt: number) {
    const c = this.cam, n = this.time += dt, still = this.calm ? 0 : this.sway;
    if (this.waiting) { this.veil = Math.min(1, this.veil + dt * 6); if (this.veil >= 1) { this.shot = this.waiting; this.waiting = null; this.fresh = true; } } else this.veil = Math.max(0, this.veil - dt * 3.5);
    // another size of the window is no ride
    if (Math.abs(aspect - this.lastAspect) > 0.02) { this.lastAspect = aspect; this.fresh = true; }
    const cut = this.fresh, s = this.fit(this.shot), r = this.room, fit = this.reach(s), far = fit.far * (1 + 0.018 * still * Math.sin(n * 0.17));
    const px = this.hand[0].step(this.pointer.x * still, 3.2, 1, dt), py = this.hand[1].step(this.pointer.y * still, 3.2, 1, dt);
    const yaw = (s.yaw + still * (2.6 * Math.sin(n * 0.13) + 1.1 * Math.sin(n * 0.31 + 1)) + px * 2.4) * RAD, pitch = Math.max(-0.2, (s.pitch + still * 0.7 * Math.sin(n * 0.19 + 2) + py * 1.1) * RAD);
    at.set(...s.at); to.set(at.x + Math.sin(yaw) * Math.cos(pitch) * far, Math.max(0.16, at.y + Math.sin(pitch) * far), at.z + Math.cos(yaw) * Math.cos(pitch) * far);
    const goals: [Spring, number][] = [[this.place[0], to.x], [this.place[1], to.y], [this.place[2], to.z], [this.look[0], at.x], [this.look[1], at.y], [this.look[2], at.z], [this.fov, (2 * Math.atan(fit.tv)) / RAD], [this.roll, (s.roll ?? 0) * RAD], [this.centre[0], r.x0 + r.x1 - 1], [this.centre[1], 1 - r.y0 - r.y1]];
    const firm = this.firm * (this.over && this.hold ? 0.3 + 0.7 * Math.min(1, this.lift.x / (0.7 * this.over)) ** 2 : 1);
    for (const [q, v] of goals) if (this.fresh) q.reset(v); else q.step(v, firm, 1, dt);
    const way = Math.hypot(to.x - this.place[0].x, to.z - this.place[2].x);
    if (this.over && way < this.down) this.over = 0;
    if (this.fresh) this.lift.reset(0); else this.lift.step(this.over, this.over ? 3.4 : 2.1, 1, dt);
    this.fresh = false;
    const k = this.trauma * this.trauma; this.trauma = Math.max(0, this.trauma - dt * 2.2);
    c.position.set(this.place[0].x + wobble(n, 0) * k * 0.05, this.place[1].x + this.lift.x + wobble(n, 9) * k * 0.05, this.place[2].x);
    c.up.set(0, 1, 0); c.lookAt(this.look[0].x, this.look[1].x, this.look[2].x); c.rotateZ(this.roll.x + wobble(n, 4) * k * 0.01);
    c.fov = this.fov.x; c.aspect = aspect;
    const cx = this.centre[0].x, cy = this.centre[1].x;
    if (Math.abs(cx) + Math.abs(cy) > 1e-3) c.setViewOffset(1000 * aspect, 1000, -cx * 500 * aspect, cy * 500, 1000 * aspect, 1000); else c.clearViewOffset();
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    const want = s.focus ?? c.position.distanceTo(at);
    this.focus = dt > 0 && !cut ? MathUtils.damp(this.focus, want, 3.2, dt) : want;
  }
}

/** A shot between two others, `u` 0..1. */
export function between(a: Framing, b: Framing, u: number): Framing {
  const m = (x: number, y: number) => x + (y - x) * u;
  return { at: [m(a.at[0], b.at[0]), m(a.at[1], b.at[1]), m(a.at[2], b.at[2])], yaw: m(a.yaw, b.yaw), pitch: m(a.pitch, b.pitch), wide: m(a.wide, b.wide), high: m(a.high, b.high), fov: m(a.fov, b.fov), roll: m(a.roll ?? 0, b.roll ?? 0) };
}
