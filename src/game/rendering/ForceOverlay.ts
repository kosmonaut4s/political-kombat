import { Vector3 } from 'three';
import type { FighterView } from './FighterView';
import { type Colour, Lines } from './Lines';

const SPEED: Colour = [0.3, 1, 0.75], WAY: Colour = [0.95, 0.75, 1], PUSH: Colour = [1, 0.25, 0.15], WEIGHT: Colour = [1, 0.95, 0.35], TILTS: Colour = [1, 0.5, 0.05], TOUCH: Colour = [0.2, 1, 0.3];
/** Shares of the weight of a body: enough of them to see where its centre of gravity is. */
const MASSES: readonly (readonly [string, number])[] = [['pelvis', 0.15], ['spine_02', 0.33], ['head', 0.08], ['upperarm_l', 0.03], ['upperarm_r', 0.03], ['lowerarm_l', 0.025], ['lowerarm_r', 0.025], ['thigh_l', 0.05], ['thigh_r', 0.05], ['calf_l', 0.095], ['calf_r', 0.095], ['foot_l', 0.02], ['foot_r', 0.02]];
const STEPS = 60, FADES = 40;
const a = new Vector3(), b = new Vector3(), c = new Vector3(), along = new Vector3(), side = new Vector3(), up = new Vector3(0, 1, 0), LEFT = ['l', 'r'] as const;

/** What one fighter leaves behind: the last second of its way over the stage. */
interface Trace { ground: Vector3[]; hips: Vector3[]; n: number; was: Vector3; speed: Vector3; blow: number; left: number }
const trace = (): Trace => ({ ground: Array.from({ length: STEPS }, () => new Vector3()), hips: Array.from({ length: STEPS }, () => new Vector3()), n: 0, was: new Vector3(), speed: new Vector3(), blow: 0, left: 0 });

/**
 * Shows what drives a figure: the speed of its hips, the way it has come over the stage, its centre of gravity above the feet that carry
 * it, where the soles touch the ground, and every blow as a push with place, direction and strength. Training mode only.
 */
export class ForceOverlay {
  private lines = new Lines(700);
  private traces = [trace(), trace()];
  get mesh() { return this.lines.mesh; }

  update(fighters: readonly FighterView[], dt: number) {
    this.lines.begin();
    fighters.forEach((f, i) => this.draw(f, this.traces[i], dt));
    this.lines.end();
  }

  private draw(view: FighterView, t: Trace, dt: number) {
    const l = this.lines, { body } = view, k = body.rig.scale, hips = view.joint('pelvis', a);
    if (dt > 0) {
      const v = b.copy(hips).sub(t.was).divideScalar(dt);
      if (v.length() > 25 || !t.n) { v.set(0, 0, 0); t.n = 0; }
      t.speed.lerp(v, 0.35); t.was.copy(hips);
      const i = t.n++ % STEPS; t.hips[i].copy(hips); t.ground[i].copy(body.place).setY(0.014);
    }
    for (let i = Math.max(0, t.n - STEPS); i < t.n - 1; i++) { const p = i % STEPS, q = (i + 1) % STEPS; l.line(t.ground[p], t.ground[q], WAY); l.line(t.hips[p], t.hips[q], WAY); }
    if (t.speed.length() > 0.12) this.arrow(hips, c.copy(t.speed).multiplyScalar(0.16), SPEED);

    // --- the weight and the ground under it
    const heavy = b.set(0, 0, 0); let sum = 0;
    for (const [j, m] of MASSES) { heavy.addScaledVector(view.joint(j, c), m); sum += m; }
    heavy.divideScalar(sum);
    let from = Infinity, to = -Infinity;
    for (const s of LEFT) {
      const heel = view.joint(`foot_${s}`, a), ball = view.joint(`ball_${s}`, c), flat = body.y < 0.03;
      // as high above the ground as in a figure that stands still, whatever shoes it wears
      if (flat && heel.y < body.rig.joints.rest.get(`foot_${s}`)!.y + 0.022) { l.knot(along.set(heel.x, 0.012, heel.z), 0.026 * k, TOUCH); from = Math.min(from, heel.x - 0.07 * k); to = Math.max(to, heel.x + 0.07 * k); }
      if (flat && ball.y < body.rig.joints.rest.get(`ball_${s}`)!.y + 0.022) { l.knot(along.set(ball.x, 0.012, ball.z), 0.026 * k, TOUCH); from = Math.min(from, ball.x - 0.09 * k); to = Math.max(to, ball.x + 0.09 * k); }
    }
    const held = heavy.x > from && heavy.x < to, tone = held ? WEIGHT : TILTS;
    l.knot(a.copy(heavy), 0.05 * k, tone); l.line(heavy, c.copy(heavy).setY(0.012), tone); l.circle(c, up, 0.09 * k, tone);

    // --- the last blow
    const s = body.shove;
    if (s.n !== t.blow) { t.blow = s.n; t.left = FADES; }
    if (t.left > 0) { this.arrow(s.at, c.copy(s.dir).multiplyScalar((0.18 + 0.5 * s.power) * (0.35 + 0.65 * (t.left / FADES))), PUSH); t.left -= dt * 60; }
  }

  /** From `p` as far as `v` reaches. */
  private arrow(p: Vector3, v: Vector3, tone: Colour) {
    const l = this.lines, end = along.copy(p).add(v), n = Math.min(0.12, v.length() * 0.35);
    l.line(p, end, tone);
    side.copy(v).normalize(); const back = side.clone().multiplyScalar(-n); side.set(-side.y, side.x, 0).multiplyScalar(n * 0.55);
    l.line(end, back.clone().add(end).add(side), tone); l.line(end, back.add(end).sub(side), tone);
  }

  dispose() { this.lines.dispose(); }
}
