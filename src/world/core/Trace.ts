import type { Ground } from './Ground';
import { move, type Mover, type Wish } from './mover';

/** Metres in one step from which on a change of height is a stair, and how fast the picture catches up with it. */
const STAIR = 0.12, CATCH_UP = 13;
/** Somebody stands on something that was built, and not on the ground. */
const above = (g: Ground, m: Mover): boolean => m.y > (g.height(m.x, m.z) ?? m.y) + 1e-3;

/** Where the picture has somebody between two steps of the movement. On stairs the feet leap from one to the next; the picture glides after them. */
export class Trace {
  private was: Mover;
  /** metres the picture is above the feet */
  private lag = 0;
  constructor(readonly mover: Mover) { this.was = { ...mover }; }

  /** Puts the picture where the feet are, without a way in between. */
  reset() { this.was = { ...this.mover }; this.lag = 0; }

  step(w: Wish, g: Ground) {
    const { mover: m } = this, was = this.was = { ...m };
    move(m, w, g);
    // the whole leap goes into the lag, so nothing of it is left to be interpolated. A steep slope is no stair, however fast somebody runs down
    if (m.grounded && was.grounded && Math.abs(m.y - was.y) > STAIR && (above(g, m) || above(g, was))) { this.lag += was.y - m.y; was.y = m.y; }
  }

  /** `alpha` of the way from the last step but one to the last one, `dt` seconds after the last picture. */
  at(alpha: number, dt: number): { x: number; y: number; z: number; shown: number; heading: number } {
    const { was: a, mover: m } = this, mix = (p: number, q: number) => p + (q - p) * alpha, y = mix(a.y, m.y);
    this.lag *= Math.exp(-dt * CATCH_UP);
    return { x: mix(a.x, m.x), y, z: mix(a.z, m.z), shown: y + this.lag, heading: a.heading + Math.atan2(Math.sin(m.heading - a.heading), Math.cos(m.heading - a.heading)) * alpha };
  }
}
