import { Matrix4, Vector3 } from 'three';
import type { Side } from './joints';
import { Follower } from './springs';

/** How firmly a limb is led: frequency in radians per second, damping, and the pull of gravity in metres per second squared. */
export type Grip = readonly [w: number, z: number, drop: number];
/** What every limb may still do to its goal before the joints are bent: goals are given in the space of the figure. */
export interface Lead { hand(s: Side, goal: Vector3): void; foot(s: Side, ankle: Vector3, free: number): void }

const w = new Vector3(), at = new Vector3();
type End = 'hand' | 'foot';

/**
 * Hands and feet have a mass. They hang on the animated ones like on a spring: tight in a guard, loose in somebody who has been hit,
 * nearly free in a fall. They always come back to the movement that was drawn or recorded, so nobody falls apart.
 */
export class Slack {
  /** how far a hand may stay behind the movement, in metres */
  most = 0.28;
  hands: Grip = [30, 0.85, 0];
  feet: Grip = [30, 0.9, 0];
  /** 1 leads a hand exactly where the movement wants it: the fist that hits */
  readonly firm: Record<Side, number> = { l: 0, r: 0 };
  /** seconds that pass for the body */
  dt = 0;
  readonly place = new Matrix4();
  readonly inverse = new Matrix4();
  private masses = { hand: { l: new Follower(), r: new Follower() }, foot: { l: new Follower(), r: new Follower() } };

  at(place: Matrix4): void { this.place.copy(place); this.inverse.copy(place).invert(); }

  hand(s: Side, goal: Vector3): void {
    const [f, z, drop] = this.hands, x = this.masses.hand[s].step(w.copy(goal).applyMatrix4(this.place), f, z, this.dt, drop, this.most);
    goal.lerp(w.copy(x).applyMatrix4(this.inverse), 1 - this.firm[s]);
  }
  foot(s: Side, ankle: Vector3, free: number): void {
    const m = this.masses.foot[s];
    if (free <= 0) { m.reset(); return; }
    const [f, z, drop] = this.feet, x = m.step(w.copy(ankle).applyMatrix4(this.place), f, z, this.dt, drop, this.most);
    ankle.lerp(w.copy(x).applyMatrix4(this.inverse), Math.min(1, free));
  }
  /**
   * The joints have been bent: `p` is where the limb is now. Its own body, the floor or its length may have stopped it. What was done
   * to it because of somebody else, `by` in metres on the stage, is not its own way and does not count.
   */
  reached(e: End, s: Side, p: Vector3, by: Vector3): void {
    at.copy(p).applyMatrix4(this.place).sub(by);
    this.masses[e][s].held(at, this.dt);
  }
  reset(): void { for (const m of [this.masses.hand, this.masses.foot]) { m.l.reset(); m.r.reset(); } }
}
