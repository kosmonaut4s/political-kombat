import { Euler, Quaternion, Vector3 } from 'three';
import { type Joints, type Side, span, Swivel, turnBy, type TwoBone } from './joints';
import { type Capsule, capsule, inCapsule, type Limbs } from './limbs';
import type { Stature } from './locomotion';
import { P, type Pose } from './pose';
import type { Lead } from './slack';
import { Steady } from './springs';

const D = Math.PI / 180;
/** how far a knee bends, in degrees */
const FLEX = 148;
/**
 * Share of the length from which a leg resists being stretched: the hips come down before the knee snaps straight. Fighters keep their
 * knees soft; people who only stand about have legs that are all but straight, and in every step there is a moment in which one is.
 */
export const SOFT = 0.965, UPRIGHT = 0.9965, STRIDE = 0.9985;
/** metres a body sinks at most to reach a foot that stands too far away; from there on the foot has to follow */
const SAG = 0.07;
/** metres the hips of somebody who has just stopped come down for a foot that stands too far away, before they rather go over it */
const GIVE = 0.005;
/** metres a step keeps clear of the ground, however low somebody squats above it */
const CLEAR = 0.02;
/** how fast a knee may swing around the line from hip to ankle, in radians per second */
const SWING = 30;
/** how far a knee may point past the toes, in radians */
const HINGE = 0.75;
/** height above the ground, as in the pose, from which a foot follows the shin instead of the ground, and the way until it does so completely */
const LOOSE = { from: 0.04, over: 0.2 };
/** height above the ground up to which toes that point down are bent all the way, and from which they are straight */
const TOES = { bent: 0.02, straight: 0.05 };
/** `tilt` from which the height of a foot is measured on the shoe and no longer taken from the pose, which only knows it for somebody upright */
const TIPPED = 0.07;

/** Where a foot is to stand or fly, in the space of the figure. */
export interface Step {
  /** ankle of the foot as if it stood flat: heel and toes roll around this footprint */
  x: number; z: number;
  /** height of the sole above the ground, and what the lowest point of a hanging foot keeps of it in any case */
  y: number; least: number;
  /** how much of that height is only the step it takes at the moment, how much of that step is done, and how far it is from there to where the pose wants the foot */
  air: number; done: number; onX: number; onZ: number;
  /** direction of the toes and tilt in degrees; positive lifts the heel */
  yaw: number; pitch: number;
  /** the hip above it, and how far away from there it can stand without pulling the body down */
  hx: number; hz: number; far: number;
}
interface Leg {
  s: Side; side: 1 | -1; o: number; limb: TwoBone; length: number; least: number; most: number;
  step: Step;
  ankle: Vector3; goal: Vector3; knee: Vector3; hip: Vector3; turn: Quaternion; flat: Quaternion; pole: Vector3; free: number; bent: number; /** height of the hip above the ground before anything pulls it down */ high: number; /** direction and tilt as in the pose */ yaw: number; pitch: number;
  swivel: Swivel; phi: number; last: Vector3; known: boolean; swing: Steady; /** the last two before the present picture */ kept: { last: Vector3; known: boolean };
  /** the leg as an obstacle */
  solid: [thigh: Capsule, shin: Capsule, foot: Capsule];
}

/** Knee direction from the foot's yaw and the knee value; beyond +-2.5 the knee keeps turning until it points backwards. */
function kneePole(yaw: number, kn: number, side: number, out: Vector3): Vector3 {
  const k = Math.min(2.5, Math.max(-2.5, kn)), x = Math.sin(yaw * D) * 0.7 + side * (0.12 + k), more = Math.abs(kn) - 2.5;
  if (more <= 0) return out.set(x, 0.1, 1);
  const a = Math.atan2(x, 1) + Math.sign(x) * more * 0.7, l = Math.hypot(x, 1);
  return out.set(Math.sin(a) * l, 0.1, Math.cos(a) * l);
}

const v = new Vector3(), n = new Vector3(), at = new Vector3(), sum = new Vector3(), ideal = new Vector3(), side = new Vector3(), e = new Euler(), q = new Quaternion(), tq = new Quaternion(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const euler = (p: number, y: number, r: number, out: Quaternion) => out.setFromEuler(e.set(p * D, y * D, r * D, 'YXZ'));

/** Hips to toes: feet stand on their soles, knees bend within their limits and legs do not run through each other. */
export class Legs {
  readonly l: Leg;
  readonly r: Leg;
  private j: Joints;
  private scale: number;
  private ankle: number;
  private toe: number;
  private limbs: Limbs | null = null;
  /** 1 - cosine of the angle by which the whole body is tipped over */
  tilt = 0;
  /** how the whole body is turned: knees turn along with somebody who spins */
  private readonly whole = new Quaternion();

  constructor(j: Joints, scale: number) {
    this.j = j; this.scale = scale;
    this.ankle = j.rest.get('foot_l')!.y; this.toe = j.span('foot_l', 'ball_l').z;
    this.l = this.leg('l'); this.r = this.leg('r');
  }

  private leg(s: Side): Leg {
    const limb = this.j.pair(`thigh_${s}`, `calf_${s}`, `foot_${s}`, s === 'l' ? 1 : -1, new Vector3(0, 0, -1)), V = () => new Vector3();
    return {
      s, side: limb.side, o: s === 'l' ? P.lfX : P.rfX, limb, length: limb.l1 + limb.l2, least: span(limb.l1, limb.l2, FLEX), most: limb.l1 + limb.l2, step: { x: 0, y: 0, least: 0, air: 0, done: 0, onX: 0, onZ: 0, z: 0, yaw: 0, pitch: 0, hx: 0, hz: 0, far: 1 },
      ankle: V(), goal: V(), knee: V(), hip: V(), turn: new Quaternion(), flat: new Quaternion(), pole: V(), free: 0, bent: 0, high: 0, yaw: 0, pitch: 0, swivel: new Swivel(), phi: 0, last: V(), known: false, swing: new Steady(), kept: { last: V(), known: false }, solid: [capsule(), capsule(), capsule()],
    };
  }

  /** What recorded steps have to be fitted to. */
  get stature(): Stature { return { scale: this.scale, leg: this.l.length / this.scale, hip: (this.j.rest.get('thigh_l')!.y - this.ankle) / this.scale, heels: this.ankle > this.toe * 1.3 }; }
  /** `null` takes the pose literally, as the converter of the recordings needs it. */
  measured(limbs: Limbs | null): void { this.limbs = limbs; }
  settle(): void { this.soft = SOFT; for (const g of [this.l, this.r]) { g.known = false; g.swing.reset(); } }
  /** `back` forgets the present picture, so that it can be drawn once more from where the knees were before. */
  keep(): void { for (const { kept, last, known, swing } of [this.l, this.r]) { kept.last.copy(last); kept.known = known; swing.keep(); } }
  back(): void { for (const g of [this.l, this.r]) { g.last.copy(g.kept.last); g.known = g.kept.known; g.swing.back(); } }
  get solid(): Capsule[] { return [this.l.solid[0], this.l.solid[1], this.r.solid[0], this.r.solid[1]]; }

  /** How far the ankle of a foot that rolls over ball or heel moves ahead of its flat footprint. */
  roll(pitch: number): number {
    const a = pitch * D, s = Math.sin(Math.abs(a)), c = 1 - Math.cos(a);
    return pitch >= 0 ? this.toe * c + this.ankle * s : -this.ankle * s - 0.05 * this.scale * c;
  }

  /**
   * Reads the footprints out of a pose. `R` turns and tips the whole body around `hip`; footprints are given as they lie on the
   * ground after that, so that they can be compared with places on the stage.
   */
  read(p: Pose, R: Quaternion, hip: Vector3, turn: Quaternion, lift: number): void {
    const k = this.scale;
    this.tilt = 2 * (R.x * R.x + R.z * R.z); this.whole.copy(R);
    for (const g of [this.l, this.r]) {
      const { step, ankle } = g, pitch = p[g.o + 3], yaw = p[g.o + 4], y = p[g.o + 1], h = (yaw + p[P.rtYaw]) * D, ahead = this.roll(pitch);
      // feet that are up, and those of somebody who tips over, hang on their shins
      g.free = Math.min(1, Math.max(0, (y - LOOSE.from) / LOOSE.over, (this.tilt - 0.02) / 0.16));
      euler(pitch, yaw, 0, g.flat).premultiply(R);
      kneePole(yaw, p[g.o + 5], g.side, g.pole);
      g.pole.normalize().applyQuaternion(R);
      step.pitch = pitch; step.yaw = yaw + p[P.rtYaw]; step.least = step.air = step.onX = step.onZ = 0;
      ankle.set(p[g.o] * k, this.ankle + Math.max(0, Math.sin(pitch * D)) * this.toe + y * k, p[g.o + 2] * k).sub(hip).applyQuaternion(R).add(hip);
      ankle.y += lift;
      const tipped = this.limbs ? Math.min(1, this.tilt / TIPPED) : 0;
      step.y = y * k + lift; if (tipped > 0) step.y += (this.above(g, ankle.y) - step.y) * tipped;
      step.x = ankle.x - Math.sin(h) * ahead; step.z = ankle.z - Math.cos(h) * ahead;
      g.yaw = step.yaw; g.pitch = pitch;
      const j = at.copy(this.j.rest.get(g.limb.a)!).sub(this.j.rest.get('pelvis')!).applyQuaternion(turn).add(hip), tall = j.y + lift - SAG * k - ankle.y, most = g.length * SOFT;
      step.hx = j.x; step.hz = j.z; g.high = j.y + lift; step.far = Math.sqrt(Math.max(0.01, most * most - tall * tall));
    }
  }
  /**
   * Height of the lowest point of a shoe above the ground when the body is tipped over. Toes that touch the ground bend, and how far they
   * do depends on this height again: the one is looked for that fits both, so that a foot does not flicker between two of them.
   */
  private above(g: Leg, ankle: number): number {
    const k = this.scale, bend = (b: number) => { g.bent = b; return ankle + this.lowest(g, g.flat); };
    if (g.step.pitch <= 0) return bend(0);
    const most = bend(1); if (most <= TOES.bent * k) return most;
    const least = bend(0); if (least >= TOES.straight * k) return least;
    let lo = 0, hi = 1;
    for (let i = 0; i < 7; i++) { const b = (lo + hi) / 2; if (bend(b) > (TOES.straight - (TOES.straight - TOES.bent) * b) * k) hi = b; else lo = b; }
    return bend(lo);
  }
  /** How far the toes stay on the ground while the heel comes up. */
  private toesUp(g: Leg): void { g.bent = g.step.pitch > 0 && g.step.y < TOES.straight * this.scale ? Math.min(1, (TOES.straight - g.step.y / this.scale) / (TOES.straight - TOES.bent)) : 0; }

  /** Turns footprints, which may have been moved since they were read, into ankles. The ground is at `floor`. */
  aim(floor: number, lead: Lead | null): void {
    if (!this.limbs) { for (const g of [this.l, this.r]) { g.turn.copy(g.flat); g.goal.copy(g.ankle); } return; }
    for (const g of [this.l, this.r]) {
      const { step, ankle, turn } = g, h = step.yaw * D, ahead = this.roll(step.pitch);
      this.toesUp(g);
      turn.copy(g.flat);
      if (step.pitch !== g.pitch) turn.multiply(q.setFromAxisAngle(X, (step.pitch - g.pitch) * D));
      if (step.yaw !== g.yaw) turn.premultiply(q.setFromAxisAngle(Y, (step.yaw - g.yaw) * D));
      g.flat.copy(turn);
      const stand = -this.lowest(g, turn), flat = this.ankle + Math.max(0, Math.sin(step.pitch * D)) * this.toe, hang = flat + (stand - flat) * Math.min(1, this.tilt / TIPPED);
      ankle.set(step.x + Math.sin(h) * ahead, step.y + stand + (hang - stand) * g.free, step.z + Math.cos(h) * ahead);
      lead?.foot(g.s, ankle, g.free);
      ankle.y = Math.max(ankle.y, floor - this.lowest(g, turn));
      g.goal.copy(ankle);
    }
  }

  /** Lowest point of a shoe that is turned to `turn`, measured from the ankle. */
  private lowest(g: Leg, turn: Quaternion): number {
    const { foot, toe } = this.limbs!.sole[g.s];
    let y = Infinity;
    for (const p of foot) y = Math.min(y, v.copy(p).applyQuaternion(turn).y);
    const ball = v.copy(this.j.rest.get(`ball_${g.s}`)!).sub(this.j.rest.get(g.limb.c)!).applyQuaternion(turn).y;
    q.copy(turn).multiply(this.toes(g));
    for (const p of toe) y = Math.min(y, ball + v.copy(p).applyQuaternion(q).y);
    return y;
  }
  private toes(g: Leg): Quaternion { return tq.setFromAxisAngle(X, -Math.min(62, Math.max(0, g.step.pitch)) * D * Math.max(0, g.bent)); }

  /** What is missing between the hips and a place from which a standing foot is reached without going down on the knees; nothing if `k` is 0. */
  ahead(k: number): { x: number; z: number } {
    const to = this.miss; to.x = to.z = 0;
    if (k > 0) for (const g of [this.l, this.r]) {
      if (g.free > 0 || g.step.air > 0) continue;
      const { step } = g, x = g.ankle.x - step.hx, z = g.ankle.z - step.hz, d = Math.hypot(x, z), most = g.length * this.soft, tall = g.high - g.ankle.y - GIVE * this.scale, over = d - Math.sqrt(Math.max(0, most * most - tall * tall));
      if (over > 0) { to.x += (x / d) * over; to.z += (z / d) * over; }
    }
    return to;
  }
  private readonly miss = { x: 0, z: 0 };

  /** see SOFT and UPRIGHT */
  soft = SOFT;
  /** how far the hips can come down at most, because a knee does not bend any further; below 0 they have to stay up */
  room = 0;
  /** How far the hips have to come down so that both feet reach the ground they stand on, or are about to stand on. */
  drop(pelvis: Vector3, turn: Quaternion): number {
    let down = 0, up = -1;
    for (const g of [this.l, this.r]) {
      if (g.free >= 1) continue;
      g.hip.copy(this.j.rest.get(g.limb.a)!).sub(this.j.rest.get('pelvis')!).applyQuaternion(turn).add(pelvis);
      const flat = Math.hypot(g.ankle.x - g.hip.x, g.ankle.z - g.hip.z), most = g.length * this.soft;
      let tall = g.hip.y - g.ankle.y, close = Math.sqrt(Math.max(0, g.least * g.least - flat * flat)) - tall;
      // a step below somebody who squats stays low instead of lifting the hips, but clears the ground: pressed onto it, it would scrape along
      if (close > 0 && g.step.air > CLEAR) { const by = Math.min(close, g.step.air - CLEAR); g.ankle.y -= by; g.goal.y -= by; g.step.y -= by; g.step.air -= by; tall += by; close -= by; }
      // whoever takes a step comes down with the foot instead of dropping when it lands: what counts more and more is the place it is on its way to, or how far it gets
      const { step } = g, next = step.air > 0 ? flat + (Math.min(step.far, Math.hypot(g.ankle.x + step.onX - g.hip.x, g.ankle.z + step.onZ - g.hip.z)) - flat) * step.done : flat;
      down = Math.max(down, (tall + step.air * step.done - Math.sqrt(Math.max(0.01, most * most - next * next))) * (1 - g.free));
      up = Math.max(up, close - g.free);
    }
    this.room = -up;
    return down;
  }

  /** Bends the legs from the hips, which have been placed by now, to the feet. */
  solve(floor: number, stands: boolean, dt: number): void {
    const { l, r, j, limbs } = this;
    // legs in the air are never quite straight
    for (const g of [l, r]) g.most = g.length * (limbs && !stands ? 0.978 : STRIDE);
    for (const g of [l, r]) { j.place(g.limb.a, 'pelvis'); g.hip.copy(j.pos.get(g.limb.a)!); this.reach(g, floor, dt); }
    if (limbs) for (let i = 0; i < 3 && this.part(floor); i++);
    for (const g of [l, r]) this.write(g, floor);
  }

  private reach(g: Leg, floor: number, dt: number): void {
    const { limb, swivel: w } = g, { limbs } = this, least = limbs ? g.least : Math.abs(limb.l1 - limb.l2) + 0.05;
    w.set(g.hip, g.ankle, limb.l1, limb.l2, least, g.most, g.pole);
    g.phi = 0;
    if (limbs) {
      // a knee rests on the ground, not in it
      const r = limbs.shin[g.s].r[0] * 0.8, low = floor + r - w.centre.y;
      if (w.u.y * w.radius < low && w.radius > 0.02) {
        const top = Math.hypot(w.u.y, w.w.y), peak = Math.atan2(w.w.y, w.u.y);
        if (top > 1e-3) { const a = Math.acos(Math.min(1, Math.max(-1, low / (w.radius * top)))); g.phi = peak > 0 ? peak - a : peak + a; }
      }
      // the knee is a hinge: it bends where the toes point, give or take what a hip can turn
      if (g.free < 1) {
        ideal.crossVectors(w.dir, v.set(1, 0, 0).applyQuaternion(g.flat));
        const straight = ideal.length(), to = straight > 0.3 ? w.angle(ideal) : null;
        if (to !== null) { const most = HINGE + g.free * g.free * 2.2 + (1 - straight) * 0.8, off = turnBy(g.phi - to); if (Math.abs(off) > most) g.phi = to + Math.sign(off) * most; }
      }
      const was = g.known && dt > 0 ? w.angle(side.copy(g.last).applyQuaternion(this.whole)) : null;
      if (was !== null && w.radius > 0.03) { const d = turnBy(g.phi - was), most = SWING * dt; g.phi = was + g.swing.turn(Math.min(most, Math.max(-most, d)), 2.8); }
    }
    this.solidify(g);
  }
  private solidify(g: Leg): void {
    const { swivel: w } = g, { limbs } = this;
    w.at(g.phi, g.knee); g.ankle.copy(w.end);
    if (!limbs) return;
    if (g.free > 0) this.hang(g);
    const t = limbs.thigh[g.s].r, c = limbs.shin[g.s].r, [a, b, f] = g.solid;
    a.a.copy(g.hip).lerp(g.knee, 0.22); a.b.copy(g.knee); a.ra = t[1]; a.rb = Math.min(t[4], c[0]);
    b.a.copy(g.knee); b.b.copy(g.ankle); b.ra = Math.min(t[4], c[0]); b.rb = Math.min(c[4], 0.075 * this.scale);
    f.a.copy(v.set(0, -this.ankle * 0.5, -0.04 * this.scale).applyQuaternion(g.turn)).add(g.ankle); f.b.copy(v.set(0, -this.ankle * 0.62, this.toe).applyQuaternion(g.turn)).add(g.ankle); f.ra = f.rb = 0.045 * this.scale;
  }

  /** Bends the leg; a foot that is up follows its shin. */
  private hang(g: Leg): void {
    const { j } = this, { limb } = g;
    j.bend(limb, 'pelvis', g.knee, g.ankle, g.swivel.side(g.phi, side));
    if (g.free > 0) g.turn.copy(g.flat).slerp(q.copy(j.turn.get(limb.b)!).multiply(euler(g.step.pitch, 0, 0, tq)), g.free);
  }

  /** Moves legs apart that run into each other: the one in the air makes room, and both do when neither stands. Returns whether something had to move. */
  private part(floor: number): boolean {
    const { l, r } = this, high = Math.min(1, Math.max(0, 0.5 + (l.step.y - r.step.y) / (0.16 * this.scale))), up = high + (0.5 - high) * Math.min(l.free, r.free);
    let moved = false;
    for (const [g, o, share] of [[l, r, up], [r, l, 1 - up]] as const) {
      if (share < 0.02) continue;
      let turn = 0;
      sum.set(0, 0, 0);
      const look = (x: Vector3, radius: number, ankle: number, knee: number) => {
        for (const c of o.solid) {
          const d = inCapsule(c, x, radius, n);
          if (d <= 0.002) continue;
          if (ankle > 0) { const left = d * share - sum.dot(n) * ankle; if (left > 0) sum.addScaledVector(n, left / Math.max(0.5, ankle)); }
          if (knee > 0 && g.swivel.radius > 0.04) turn += (g.swivel.side(g.phi + Math.PI / 2, v).dot(n) * d * share * knee) / g.swivel.radius;
        }
      };
      const { ra, rb } = g.solid[1], foot = g.solid[2];
      look(at.copy(g.knee), ra - 0.012 * this.scale, 0, 1);
      look(at.copy(g.knee).lerp(g.ankle, 0.4), ra + (rb - ra) * 0.4 - 0.012 * this.scale, 0.4, 0.6);
      look(at.copy(g.knee).lerp(g.ankle, 0.75), rb - 0.01 * this.scale, 0.75, 0.25);
      look(at.copy(foot.a), foot.ra, 1, 0);
      look(at.copy(foot.b), foot.rb, 1, 0);
      if (sum.lengthSq() < 4e-6 && Math.abs(turn) < 0.01) continue;
      moved = true;
      // a foot on the ground slides along it, one in the air has all directions
      if (g.free < 1) sum.y = Math.max(0, sum.y) * g.free;
      g.ankle.add(sum);
      g.swivel.set(g.hip, g.ankle, g.limb.l1, g.limb.l2, g.least, g.most, g.swivel.side(g.phi + Math.max(-0.5, Math.min(0.5, turn)), side)); g.phi = 0;
      if (g.swivel.end.y - floor < 0) g.ankle.y = floor;
      this.solidify(g);
    }
    return moved;
  }

  private write(g: Leg, floor: number): void {
    const { j, limbs } = this, { s, limb } = g;
    if (g.swivel.radius > 0.03) { g.swivel.side(g.phi, g.last).applyQuaternion(q.copy(this.whole).invert()); g.known = true; }
    this.hang(g);
    if (g.free > 0 && limbs) {
      // only now it is known how the foot hangs
      const deep = floor + g.step.least - g.ankle.y - this.lowest(g, g.turn);
      if (deep > 0.001) { g.ankle.y += deep; g.swivel.set(g.hip, g.ankle, limb.l1, limb.l2, g.least, g.most, g.swivel.side(g.phi, side)); g.phi = 0; this.solidify(g); this.hang(g); }
    }
    j.set(limb.c, limb.b, g.turn);
    j.set(`ball_${s}`, limb.c, q.copy(g.turn).multiply(this.limbs ? this.toes(g) : tq.setFromAxisAngle(X, g.step.pitch > 0 && g.step.y < 0.05 * this.scale ? -g.step.pitch * D * 0.7 : 0)));
  }
}
