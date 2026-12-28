import { MathUtils, Vector4 } from 'three';
import { SPEED } from '../../core/mover';
import type { Frame } from './shared';

/** How many steps the ground remembers. */
export const STEPS = 8;
/** Metres from one step to the next, walking and running, how far a foot is from the middle, and metres in one picture that are no step but a leap through the map. */
const STRIDE = [0.72, 1.25] as const, FOOT = 0.11, FAR = 3;
/** Metres above the ground that count as a jump, not as a kerb, and how strong it is to come down again. A step of somebody who walks is 1. */
const JUMP = 0.35, LANDING = 2.3;

/** The last steps of whoever the picture follows: place, moment and strength of each. The ground of the two squares answers them with rings of light. */
export class Wake {
  readonly steps = Array.from({ length: STEPS }, () => new Vector4(0, 0, -1e3, 0));
  private x = NaN;
  private z = NaN;
  private way = 0;
  private high = 0;
  private side = FOOT;
  private next = 0;

  update({ x, y, z, floor, time, dt }: Frame) {
    const dx = x - this.x, dz = z - this.z, far = Math.hypot(dx, dz), up = y - floor;
    this.x = x; this.z = z;
    // true for the first picture as well
    if (!(far < FAR)) { this.way = this.high = 0; return; }
    if (up > 0.1) { this.high = Math.max(this.high, up); return; }
    if (this.high > JUMP) { this.put(x, z, time, LANDING); this.way = 0; }
    this.high = 0; this.way += far;
    const run = MathUtils.smoothstep(dt > 0 ? far / dt : 0, SPEED.walk, SPEED.run), stride = MathUtils.lerp(STRIDE[0], STRIDE[1], run);
    // whoever stops in the middle of a run has no direction, and a step without a place would turn the ground black
    if (!far || this.way < stride) return;
    this.way = 0; this.side = -this.side;
    this.put(x + (dz / far) * this.side, z - (dx / far) * this.side, time, 1 + 0.6 * run);
  }
  private put(x: number, z: number, time: number, strength: number) { this.steps[this.next].set(x, z, time, strength); this.next = (this.next + 1) % STEPS; }
}
