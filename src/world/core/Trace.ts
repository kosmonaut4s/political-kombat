import type { Ground } from './Ground';
import { move, type Mover, STEP_SECONDS, type Wish } from './mover';

/** Metres in one step from which on a change of height is a leap, and how fast the picture catches up with it. */
const STAIR = 0.12, CATCH_UP = 13;
/** Somebody stands on something that was built, and not on the ground. */
const above = (g: Ground, m: Mover): boolean => m.y > (g.height(m.x, m.z) ?? m.y) + 1e-3;

/** Where the picture has somebody between two steps of the movement. On stairs and at edges the feet leap; the picture glides after them. */
export class Trace {
  private was: Mover;
  /** metres the picture is above the feet */
  private lag = 0;
  constructor(readonly mover: Mover) { this.was = { ...mover }; }

  /** Puts the picture where the feet are, without a way in between. */
  reset() { this.was = { ...this.mover }; this.lag = 0; }

  step(w: Wish, g: Ground) { this.by((m) => move(m, w, g), g); }
  /** The same for whoever gets on in another way: `go` moves them by one step. */
  by(go: (m: Mover) => void, g: Ground) {
    const { mover: m } = this, was = this.was = { ...m };
    go(m);
    // what jumping and falling do not explain: a stair, or the edge of a box that has just been reached
    const own = (m.grounded ? was.vy : m.vy) * STEP_SECONDS, rise = m.y - was.y, leap = rise - Math.max(Math.min(0, own), Math.min(Math.max(0, own), rise));
    // it goes into the lag as a whole, so that nothing of it is left to be interpolated. A steep slope is no stair, however fast somebody runs down
    if (Math.abs(leap) > STAIR && (above(g, m) || above(g, was))) { this.lag -= leap; was.y += leap; }
  }

  /** `alpha` of the way from the last step but one to the last one, `dt` seconds after the last picture. */
  at(alpha: number, dt: number): { x: number; y: number; z: number; shown: number; heading: number } {
    const { was: a, mover: m } = this, mix = (p: number, q: number) => p + (q - p) * alpha, y = mix(a.y, m.y);
    this.lag *= Math.exp(-dt * CATCH_UP);
    return { x: mix(a.x, m.x), y, z: mix(a.z, m.z), shown: y + this.lag, heading: a.heading + Math.atan2(Math.sin(m.heading - a.heading), Math.cos(m.heading - a.heading)) * alpha };
  }
}
