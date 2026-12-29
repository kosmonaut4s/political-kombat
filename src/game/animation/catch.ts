import { Vector3 } from 'three';
import type { MoveDef } from '@/game/combat/types';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };

/**
 * The raised hand of a counter. It goes to meet the blow that is coming, closes around it when it has been stopped, pulls it aside while
 * the answer is on its way and lets go before that lands.
 */
export class Catch {
  /** a blow would be caught now */
  ready = false;
  /** how far the hand has gone to the place where they meet, and how firmly it holds, 0..1 */
  reach = 0;
  grip = 0;
  /** where hand and blow touch, on the stage */
  readonly at = new Vector3();
  /** the same one picture ago */
  readonly was = new Vector3();
  private from = new Vector3();
  private give = 0;
  private drawn = 0;

  /** The blow has been stopped at `at`. */
  close(at: Vector3) { this.at.copy(at); this.was.copy(at); this.from.copy(at); this.grip = 1; this.give = this.drawn = 0; }
  drop() { this.ready = false; this.reach = this.grip = 0; }
  /** How far the fingers have closed around it, 0..1: that takes them a moment. */
  get fingers(): number { return this.grip * this.give; }

  /** Has the body begun to come forward past the hand? */
  get goes(): boolean { return this.drawn > 0.35; }

  /**
   * `m` is the attack this body is in, at frame `mf`; `still` means that the picture stands still for the contact. `coming` tells how close
   * the blow is, 0..1, `low` whether it is caught below the chest, and `brief` that it is only stopped and let go of again: something long would be drawn through the body that follows.
   */
  step(m: MoveDef | undefined, mf: number, still: boolean, coming: number, facing: number, low: boolean, scale: number, dt: number, brief = false) {
    const w = m?.counterWindow; this.was.copy(this.at);
    this.ready = !!w && mf >= w[0] - 1 && mf <= w[1] + 0.5;
    if (this.grip > 0) {
      const s = m?.startup ?? 0;
      // the picture stands still again when the answer lands, but nobody is held any more by then
      if (!m || (brief && !still) || (mf > s - 4 && (!still || mf >= s))) this.grip = Math.max(0, this.grip - 18 * dt);
      // the hand gives way a little, then it takes the arm down and aside, away from the hand that answers and from the body that comes with it
      this.give += (1 - this.give) * (1 - Math.exp(-14 * dt));
      if (m && !still) this.drawn = Math.max(this.drawn, smooth((mf - s * 0.15) / (s * 0.65)));
      this.at.copy(this.from); this.at.x -= facing * (0.035 * this.give - 0.115 * this.drawn) * scale; this.at.y -= (low ? 0.05 : 0.24) * this.drawn * scale; this.at.z -= 0.15 * this.drawn * scale;
    }
    this.reach += clamp((this.grip > 0 ? this.grip : this.ready ? coming : 0) - this.reach, -8 * dt, 30 * dt);
  }
}
