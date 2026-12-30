import { isAngle, wrap } from './motion';
import { mirrorPose, P, type Pose, POSE_SIZE } from './pose';

/** Overshoot that a movement may carry over into the next one: metres and degrees. */
const CARRY = { length: 0.05, angle: 11 };
/** Metres the hips of somebody who stops go on downwards at most. */
const DOWN = 0.006;
/** Where hands start in a pose: x, y, z from the neck. */
const HANDS = [P.lhX, P.rhX];
/** Shapes of the hands, elbows and knees that point somewhere: numbers without speed. */
const PLAIN: ReadonlySet<number> = new Set([P.lFist, P.rFist, P.lEl, P.rEl, P.lKn, P.rKn, P.lOpen, P.lFan, P.lPinch, P.lGrip, P.rOpen, P.rFan, P.rPinch, P.rGrip, P.tFold, P.tRaute, P.tClasp, P.tWrist, P.tHips, P.tHip, P.tWaist, P.tBack, P.tCuff]);

/**
 * Inertial blending. When a new movement begins, the difference to what the picture showed is kept together with its speed and dies
 * away, while the new movement runs from its first frame. A limb in full swing swings on before it turns round, and nothing jumps.
 */
export class Inertia {
  readonly shown: Pose = new Float32Array(POSE_SIZE);
  private off = new Float32Array(POSE_SIZE);
  private vel = new Float32Array(POSE_SIZE);
  private speed = new Float32Array(POSE_SIZE);
  private tmp = new Float32Array(POSE_SIZE);
  /** how far the hands were from their new place when the movement began */
  private far = [0, 0];
  private w = 1;
  private busy = false;

  reset(pose: Pose): void { this.shown.set(pose); this.speed.fill(0); this.off.fill(0); this.vel.fill(0); this.busy = false; }

  /** The other side of the body faces the picture now. */
  mirror(): void {
    for (const a of [this.shown, this.speed, this.off, this.vel]) { this.tmp.set(a); mirrorPose(a, this.tmp); }
    this.far.reverse();
  }

  /** From now on `target` counts; after `frames` hardly anything is left of the old movement. */
  start(target: Pose, frames: number): void {
    this.w = 4.7 / Math.max(1, frames); this.busy = true;
    for (let i = 0; i < POSE_SIZE; i++) {
      const ang = isAngle(i), d = this.shown[i] - target[i], most = (ang ? CARRY.angle : CARRY.length) * this.w * Math.E;
      this.off[i] = ang ? wrap(d) : d;
      const v = PLAIN.has(i) ? 0 : Math.max(-most, Math.min(most, this.speed[i]));
      this.vel[i] = v * this.off[i] > 0 ? v * 0.5 : v;
    }
    HANDS.forEach((h, n) => { this.far[n] = Math.hypot(this.off[h], this.off[h + 2]); });
  }

  /** Somebody stops in the middle of a walk: where the feet are to stand counts at once, footing.ts takes them there in as few steps as it can. None of them goes up any further, both come down, and hips that were on their way down between two steps do not go on into the knees. */
  plant(): void { for (const c of [P.lfX, P.lfZ, P.rfX, P.rfZ]) this.off[c] = this.vel[c] = 0; for (const c of [P.lfY, P.rfY]) this.vel[c] = Math.min(0, this.vel[c], -0.25 * this.w * this.off[c]); this.vel[P.hipY] = Math.max(this.vel[P.hipY], -DOWN * this.w * Math.E); }

  /** On its way from behind the back to the front a hand goes round the body: it keeps the distance that both ends have. */
  private round(h: number, n: number, side: number, target: Pose, now: Float32Array): void {
    const far = this.far[n], dx = this.off[h], dz = this.off[h + 2], w = far > 0.05 ? Math.min(1, Math.hypot(dx, dz) / far) : 0;
    if (w < 0.02) return;
    const tx = target[h], tz = target[h + 2], sx = tx + dx / w, sz = tz + dz / w, want = Math.hypot(tx, tz) * (1 - w) + Math.hypot(sx, sz) * w;
    // on the straight way it would come closest to the spine; in the very middle of it the outer side decides
    const x = tx + dx, z = tz + dz, r = Math.hypot(x, z);
    if (r >= want || want < 0.05) return;
    const x2 = x + side * 0.6 * (want - r), l = Math.max(1e-4, Math.hypot(x2, z));
    now[h] = (x2 / l) * want; now[h + 2] = (z / l) * want;
  }

  /** `n` frames have passed; returns what the picture shows. */
  step(target: Pose, n: number): Pose {
    const { shown, off, vel, speed, w } = this;
    let left = 0;
    if (this.busy) {
      const e = Math.exp(-w * n);
      for (let i = 0; i < POSE_SIZE; i++) {
        const b = vel[i] + w * off[i];
        off[i] = (off[i] + b * n) * e; vel[i] = (vel[i] - w * b * n) * e;
        left = Math.max(left, Math.abs(off[i]) * (isAngle(i) ? 0.01 : 1));
      }
      // one picture that was no number would otherwise stay in here for good
      if (!(left >= 5e-4)) { this.busy = false; if (left !== left) { off.fill(0); vel.fill(0); } }
    }
    const now = this.tmp;
    for (let i = 0; i < POSE_SIZE; i++) now[i] = target[i] + (this.busy ? off[i] : 0);
    if (this.busy) { this.round(P.lhX, 0, 1, target, now); this.round(P.rhX, 1, -1, target, now); }
    if (n > 0) for (let i = 0; i < POSE_SIZE; i++) { const d = now[i] - shown[i]; speed[i] = (isAngle(i) ? wrap(d) : d) / n; }
    shown.set(now);
    return shown;
  }
}
