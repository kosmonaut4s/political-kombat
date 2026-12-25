import { Vector3 } from 'three';

/**
 * Damped springs, solved exactly for one time step: they stay calm at any frame rate. `w` is the frequency in radians per second,
 * `z` the damping: 1 comes to rest without swinging over, 0.4 swings visibly.
 */
export class Spring {
  x = 0;
  v = 0;
  step(to: number, w: number, z: number, dt: number): number {
    if (dt <= 0) return this.x;
    const e = this.x - to, k = Math.exp(-z * w * dt);
    if (z >= 0.999) { const b = this.v + w * e; this.x = to + (e + b * dt) * k; this.v = (this.v - w * b * dt) * k; return this.x; }
    const wd = w * Math.sqrt(1 - z * z), c = Math.cos(wd * dt), s = Math.sin(wd * dt), b = (this.v + z * w * e) / wd;
    this.x = to + k * (e * c + b * s);
    this.v = k * (this.v * c - ((z * w * this.v + w * w * e) / wd) * s);
    return this.x;
  }
  reset(x = 0): void { this.x = x; this.v = 0; }
}

/**
 * What goes to and fro from one picture to the next is no movement of a body: two ways around something that are equally good, or two
 * bodies that make room for each other in turn. Every step against the one before it gets shorter, one that goes on is left alone.
 */
export class Steady {
  private share = 1;
  private times = 0;
  private readonly was = new Vector3();
  private readonly kept = { share: 1, times: 0, was: new Vector3() };
  /** Shortens `by`. Steps of less than `least` may go wherever they want; `first` is twice the share that is left of the first one back. */
  step(by: Vector3, least = 0.01, first = 1.4): Vector3 {
    // turning round once is a movement, turning round again and again is not
    this.times = this.was.dot(by) < -least * least ? this.times + 1 : 0;
    this.share = this.times ? Math.max(0.1, Math.min(this.share, first * 0.5 ** this.times)) : Math.min(1, this.share + 0.25);
    this.was.copy(by);
    return by.multiplyScalar(this.share);
  }
  /** The same for an angle. */
  turn(by: number, first = 1.4): number { return this.step(e.set(by, 0, 0), 0.06, first).x; }
  /** `back` takes the last steps back until where it was told to keep. */
  keep(): void { const { kept } = this; kept.share = this.share; kept.times = this.times; kept.was.copy(this.was); }
  back(): void { const { kept } = this; this.share = kept.share; this.times = kept.times; this.was.copy(kept.was); }
  reset(): void { this.share = 1; this.times = 0; this.was.set(0, 0, 0); }
}

const e = new Vector3(), b = new Vector3(), r = new Vector3();
/** A mass that hangs on a moving point: it follows without lag at constant speed and swings on when the point stops. */
export class Follower {
  readonly x = new Vector3();
  readonly v = new Vector3();
  private at = new Vector3();
  private was = new Vector3();
  private known = false;
  private fresh = false;
  /** `drop` pulls the mass down, in metres per second squared; it never stays behind by more than `most` metres. */
  step(to: Vector3, w: number, z: number, dt: number, drop = 0, most = 0.3): Vector3 {
    if (!this.known) { this.known = this.fresh = true; this.x.copy(to); this.x.y -= drop / (w * w); this.v.set(0, 0, 0); this.at.copy(to); return this.x; }
    if (dt <= 0) { this.x.add(e.copy(to).sub(this.at)); this.at.copy(to); return this.x; }
    // seen from the point, which moves on evenly during the step
    const speed = b.copy(to).sub(this.at).divideScalar(dt);
    e.copy(this.x).sub(this.at); e.y += drop / (w * w);
    r.copy(this.v).sub(speed);
    const d = Math.min(0.999, z), wd = w * Math.sqrt(1 - d * d), c = Math.cos(wd * dt), s = Math.sin(wd * dt), k = Math.exp(-d * w * dt);
    this.x.copy(e).multiplyScalar(c + (d * w * s) / wd).addScaledVector(r, s / wd).multiplyScalar(k).add(to); this.x.y -= drop / (w * w);
    this.v.copy(r).multiplyScalar(c - (d * w * s) / wd).addScaledVector(e, (-w * w * s) / wd).multiplyScalar(k).add(speed);
    this.at.copy(to);
    const far = e.copy(this.x).sub(to).length();
    if (far > most) this.x.copy(to).addScaledVector(e, most / far);
    return this.x;
  }
  /** Where the mass really got to in the last step of `dt` seconds: something may have stopped it, and it goes on from there. */
  held(at: Vector3, dt: number): void {
    if (!this.known) return;
    if (this.fresh) this.v.set(0, 0, 0); else if (dt > 0) this.v.copy(at).sub(this.was).divideScalar(dt);
    this.fresh = false;
    this.x.copy(at); this.was.copy(at);
  }
  reset(): void { this.known = false; }
}
