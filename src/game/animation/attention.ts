import { wrap } from './motion';
import { P, type Pose } from './pose';
import { Spring } from './springs';

/** Where somebody looks, seen from their own body: degrees to their left, degrees downwards, and how much of it they do, 0..1. */
export interface Look { yaw: number; pitch: number; k: number }

/** Degrees a head turns at most; the eyes do the rest. */
const MOST = { yaw: 66, pitch: 26 };
/** How low a hand is, in metres below the neck, when its arm begins to hang and when it does nothing else. */
const LOW = 0.42, HANGS = 0.53;
const clamp = (v: number, m: number) => Math.min(m, Math.max(-m, v));

/**
 * Turns head and shoulders towards something. The eyes are there first, the head follows them and swings a little too far, the ribs
 * come last and only as far as they are needed. What a gesture does with the head is kept in part.
 */
export class Attention {
  private yaw = new Spring();
  private pitch = new Spring();
  private trunk = new Spring();
  private k = new Spring();

  apply(p: Pose, look: Look | null | undefined, dt: number): void {
    const { yaw, pitch, trunk, k } = this;
    k.step(look ? look.k : 0, 4.5, 1, dt);
    if (k.x < 1e-3 && !look) return;
    if (look) {
      // somebody who looks from one side to the other turns past the front, not past the back
      const to = clamp(wrap(look.yaw), MOST.yaw);
      yaw.step(to, 7.5, 0.82, dt); trunk.step(to, 4.2, 1, dt); pitch.step(clamp(look.pitch, MOST.pitch), 7, 0.9, dt);
    }
    const w = Math.min(1, Math.max(0, k.x));
    p[P.hdYaw] += (yaw.x - p[P.hdYaw]) * w * 0.92; p[P.hdP] += (pitch.x - p[P.hdP]) * w * 0.8;
    p[P.hdR] += clamp(yaw.v * 0.02, 6) * w;
    const ribs = trunk.x * 0.26 * w, hips = trunk.x * 0.07 * w;
    p[P.spYaw] += ribs; p[P.hipYaw] += hips;
    // an arm that hangs goes round with its shoulder; a hand that points, holds or rests on something stays where it is
    for (const o of [P.lhX, P.rhX]) {
      const t = Math.min(1, Math.max(0, (-p[o + 1] - LOW) / (HANGS - LOW))), a = ((ribs + hips) * t * t * (3 - 2 * t) * Math.PI) / 180, x = p[o], z = p[o + 2];
      p[o] = x * Math.cos(a) + z * Math.sin(a); p[o + 2] = z * Math.cos(a) - x * Math.sin(a);
    }
  }
  reset(): void { for (const s of [this.yaw, this.pitch, this.trunk, this.k]) s.reset(); }
}
