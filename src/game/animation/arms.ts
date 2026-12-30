import { type Bone, Quaternion, Vector3 } from 'three';
import { Fingers, type HandRoom } from './fingers';
import { frame, type Joints, type Side, SIDES, span, Swivel, turnBy, type TwoBone } from './joints';
import { type Capsule, capsule, inCapsule, type Limbs, tube } from './limbs';
import { P, type Pose } from './pose';
import type { Lead } from './slack';
import { Steady } from './springs';
import { Touch } from './touch';
import type { Trunk } from './trunk';

const D = Math.PI / 180;
/** Shares of the turn of a hand that forearm and sleeve take part in. */
const ROLL = { plain: 0.45, fore: 0.1, cuff: 0.62 };
/** How far a wrist bends, in degrees: towards the palm and back, towards the thumb and away from it. */
const WRIST = { down: 76, back: 72, thumb: 20, little: 34 };
/** the line from shoulder to hand may point this far backwards, 1 = straight back: from here on it is held back, and this is the most it reaches */
const HAND_BACK = { from: 0.3, to: 0.6 };
/** share of its length that a single raised arm with an open hand may stretch to: with the elbow below it, and with the elbow anywhere else */
const RAISED = 0.68, TUCKED = 0.56;
/** how fast an elbow may swing around the line from shoulder to hand, in radians per second: in a fight, and in whatever people do at their leisure */
export const SWING = { fight: 34, leisure: 12 };
/** twice the share an elbow still swings when it turns round, see `Steady` */
const CALM = 1.6;
/** how far an elbow bends in a sleeve, in degrees */
const FLEX = 143;
/**
 * What the shoulder girdle does by itself, in degrees. It goes forwards with a hand that is stretched out, and a little with one that
 * reaches across the chest, back with one that is drawn behind the body, and it comes up under a raised arm: about a third of what an
 * arm gains beyond the horizontal comes from there. `counter` is the share by which the other shoulder goes the opposite way.
 */
const GIRDLE = { reach: 27, across: 10, back: 16, up: 30, hang: 3, counter: 0.3 };
/** how far it goes at most, forwards and back, up and down */
const LIMIT = { ahead: 34, behind: 22, up: 38, down: 8 };
/**
 * A hand that is led around something moves at most this far in a picture at 60 per second: so many metres, and so many times the way the pose wants it to go.
 * People at their leisure rather brush against their own sleeve, `rubs` metres deep for a moment, than have a hand jump around it.
 */
const RUSH = { fight: { least: 0.07, times: 2, rubs: 0.003 }, leisure: { least: 0.02, times: 1.5, rubs: 0.04 } };
/** metres a hand may end up away from its goal before the short way behind the other arm is tried as well, and how deep it may be in something there */
const DETOUR = 0.14, SQUEEZE = 0.02;
/** An arm that lies on the body was put there with care, the measure for everything else is too rough for that: from here on it counts less, and there not at all any more. */
const SETTLE = [0.6, 0.95] as const;
/** Of two arms that cross the upper one makes room for longer, it comes down on the other last of all; and less the nearer (metres) both are to changing places. */
const LANDS = [0.8, 0.985] as const, CLEAR = 0.06;
/** Metres by which one hand has to be further ahead than the other before the arms change their order. */
const EVEN = 0.05;

/** Everything an arm has to stay out of. */
export interface Around { trunk: Trunk; limbs: Limbs; /** thighs, shins and chin */ solid: readonly Capsule[]; /** height of the floor in the space of the figure */ floor: number }

/** from this distance on, in metres, the body is in the way of an arm that has to make room for the other one */
const NEAR = 0.14;

/** Angle in radians by which a wrist tilts for something that is held. */
const TILT = 0.85;
/** metres between the middles of two fists that lie side by side on a shaft, and by which the first one comes to meet the other in one step */
const FISTS = 0.088, GIVES = 0.1;

/** Points along an arm that are checked, with the share of the bone, and how many metres of cloth may give way there. */
const UPPER: readonly [at: number, give: number][] = [[0.5, 0.024], [0.78, 0.012], [1, 0.006]];
const FORE: readonly [at: number, give: number][] = [[0.3, 0.007], [0.65, 0.005], [1, 0.003]];
/**
 * An arm that just hangs down, of somebody who does not lie: `from`..`to` how straight down it points, 1 = along the back,
 * `bent`..`loose` which share of its length it is stretched to, `near`..`far` how many metres the hand is away from where it was drawn.
 * `length` is that of the arm the poses were drawn for, `elbow` the most an elbow gives way to a broad body, as a share of the upper arm.
 */
const HANG = { from: 0.88, to: 0.97, bent: 0.88, loose: 0.94, length: 0.515, elbow: 0.24, near: 0.1, far: 0.2 };
/** Such an arm leans on the side of the jacket, which gives way: how many metres more there are at the points above. */
const LEAN = { upper: [0.017, 0.022, 0.028], fore: [0.014, 0.013, 0.01], palm: 0.006 };
/** The same where two forearms cross, wherever that is. */
const CLOTH = 0.006;

interface Arm {
  s: Side; side: 1 | -1; /** first channel of the arm and of the shapes of its hand */ o: number; x: number; limb: TwoBone; length: number; least: number;
  clavicle: string; offset: Vector3;
  /** where the pose wants the hand, where it is led to, and where the elbow should point */
  goal: Vector3; target: Vector3; pole: Vector3;
  /** what the pose adds to the shoulder girdle, up and forwards, and what the other shoulder pulls it back, in degrees */
  up: number; ahead: number; counter: number;
  /** how much it hangs, 0..1, and which share of its length it is stretched to in the pose */
  hang: number; drawn: number;
  girdle: Quaternion; shoulder: Vector3; elbow: Vector3; wrist: Vector3; fore: Quaternion; hand: Quaternion;
  /** the room the hand takes, seen from the wrist, and where that is at the moment: middle of palm or fist, a joint and the tip of the middle finger */
  room: HandRoom; palm: Vector3; joint: Vector3; tip: Vector3;
  swivel: Swivel; phi: number;
  /** turn of the hand about the forearm in radians */
  roll: number;
  /** where the elbow pointed in the last picture, where the hand was and where it was meant to be, as seen from the chest */
  last: Vector3; was: Vector3; meant: Vector3; known: boolean; swing: Steady;
  /** the same before the present picture */
  kept: { last: Vector3; was: Vector3; meant: Vector3; known: boolean };
  /** the arm as an obstacle for the other one */
  solid: [upper: Capsule, fore: Capsule, hand: Capsule];
}

/**
 * What a shoulder allows, in degrees: how far a level upper arm points behind the plane of the shoulders and across the chest, and how
 * much further one that hangs. `cost` is what an elbow pays for going beyond, next to what it pays for leaving its drawn direction.
 */
const RANGE = { behind: 35, across: 50, low: { behind: 35, across: 20 }, cost: 14 };
/** By how many radians an upper arm is beyond that. `u` is its direction in the axes of the chest; one that points straight up or down only turns about itself. */
function beyond(u: Vector3, side: number): number {
  const flat = Math.hypot(u.x, u.z); if (flat < 0.35) return 0;
  const down = Math.max(0, -u.y), turn = Math.atan2(u.x * side, u.z) / D, behind = turn > 90 ? turn - 90 : turn < -120 ? turn + 270 : 0, across = turn < 0 && turn > -120 ? -turn : 0;
  return Math.max(0, behind - RANGE.behind - RANGE.low.behind * down, across - RANGE.across - RANGE.low.across * down) * D * ramp(flat, 0.35, 0.6);
}

/** Where the elbow points for -2..3: up behind, behind the back, down, outwards, forwards, across the chest. Drawn poses use 0..2. */
const ELBOW = [[-0.6, 0.9, -0.5], [-1, -0.35, -0.6], [0.25, -1, -0.35], [1.2, -0.05, -0.35], [0.48, 0.15, 1.15], [-0.7, 0.6, 0.9]];
function elbowPole(f: number, side: number, out: Vector3): Vector3 {
  const x = Math.min(2.999, Math.max(-2, f)) + 2, i = Math.floor(x), t = x - i, a = ELBOW[i], b = ELBOW[i + 1];
  // squared outward share between "outwards" and "forwards" keeps the drawn poses as they were
  const px = i === 3 ? (0.25 + 0.95) * (1 - t * 0.6) : a[0] + (b[0] - a[0]) * t;
  return out.set(side * px, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
}
/**
 * The elbow follows an arm that points backwards: behind it when it hangs, above it when it is raised to the back. Drawn poses
 * only know "down" there, which would turn the upper arm inside out. In front of the body the pole stays as it is.
 */
function elbowBehind(pole: Vector3, line: Vector3, chest: Quaternion, side: number): Vector3 {
  const inv = chest.clone().invert(), d = line.clone().applyQuaternion(inv), t = Math.min(1, Math.max(0, (-d.z - 0.08) / 0.3)), w = t * t * (3 - 2 * t);
  if (w === 0) return pole;
  const natural = new Vector3(side * 0.35, 0, -1).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, -1, 0), d)).applyQuaternion(chest);
  natural.addScaledVector(line, -natural.dot(line)).normalize();
  const p = pole.clone().addScaledVector(line, -pole.dot(line)), a = Math.atan2(natural.clone().cross(p).dot(line), natural.dot(p)), max = Math.PI + (0.75 - Math.PI) * w;
  if (Math.abs(a) <= max) return pole;
  // the further beyond the limit, the closer to the natural direction: so the elbow does not flip from one side to the other
  return natural.applyAxisAngle(line, (Math.sign(a) * max * (Math.PI - Math.abs(a))) / (Math.PI - max));
}
/**
 * Keeps a hand from getting further behind its shoulder than a person can reach. Drawn poses place the hands next to the
 * fighter, not next to the chest, so a body that is spun around by a blow leaves them behind: the arm then trails along,
 * stretched and swung out to the side. `length` is that of the whole arm.
 */
export function holdBack(target: Vector3, shoulder: Vector3, chest: Quaternion, side: number, length: number): Vector3 {
  const d = target.clone().sub(shoulder), l = d.length();
  if (l < 1e-6) return target;
  d.divideScalar(l).applyQuaternion(chest.clone().invert());
  const { from, to } = HAND_BACK, back = -d.z;
  if (back <= from) return target;
  // a hand that is close to its own shoulder is not behind anything
  const near = 1 - ramp(l / length, 0.3, 0.38), kept = back + (from + (to - from) * (1 - Math.exp((from - back) / (to - from))) - back) * (1 - near), more = back - kept, x = d.x + side * more * 1.3, y = d.y - more * 0.25;
  const r = Math.sqrt(1 - kept * kept) / Math.max(1e-6, Math.hypot(x, y)), u = Math.min(1, more / 0.25), far = l + Math.max(0, length * 0.94 - l) * u * u * (3 - 2 * u);
  return target.copy(d.set(x * r, y * r, -kept).multiplyScalar(far).applyQuaternion(chest)).add(shoulder);
}
const ramp = (x: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
/** How steeply the line from shoulder to hand points upwards, in degrees. */
const steep = (shoulder: Vector3, hand: Vector3) => Math.asin(Math.min(1, Math.max(-1, (hand.y - shoulder.y) / Math.max(1e-6, hand.distanceTo(shoulder))))) / D;
/**
 * A single stretched arm with an open hand, raised to the front, could pass for a banned salute in a still picture, even when it
 * is only a dance step or a stumble. Returns how much an arm is like that, 0..1; it is then bent, with the elbow down, so that
 * the bend shows from every side. Fists, pointing fingers, bent wrists and two raised arms are left alone.
 */
function saluting(shoulder: Vector3, hand: Vector3, other: { shoulder: Vector3; target: Vector3 }, fist: number, wrist: number, chest: Quaternion, length: number): number {
  const l = hand.distanceTo(shoulder);
  if (l < length * 0.45 || fist >= 0.95 || Math.abs(wrist) >= 70) return 0;
  const up = steep(shoulder, hand), up2 = steep(other.shoulder, other.target), front = hand.clone().sub(shoulder).dot(new Vector3(0, 0, 1).applyQuaternion(chest)) / l;
  const both = ramp(up2, -6, 2) * ramp(up2 - up, -36, -20) * ramp(other.target.distanceTo(other.shoulder) / length, 0.5, 0.64);
  return ramp(l / length, 0.3, 0.38) * ramp(up, -12, 2) * (1 - ramp(up, 76, 86)) * (1 - both) * (1 - ramp(fist, 0.7, 0.95)) * (1 - ramp(Math.abs(wrist), 50, 70)) * ramp(front, -0.45, -0.25);
}

/** Turn of the collar bone. Both of its joints are at the breastbone: it swings round the upright axis of the chest and up and down. */
const collar = (a: { side: number }, up: number, ahead: number, out: Quaternion): Quaternion =>
  out.setFromAxisAngle(Y, -a.side * Math.min(LIMIT.ahead, Math.max(-LIMIT.behind, ahead)) * D).multiply(q2.setFromAxisAngle(Z, a.side * Math.min(LIMIT.up, Math.max(-LIMIT.down, up)) * D));

/** places of a hand that are checked, and how many metres its palm gives way */
const PLACES = ['palm', 'joint', 'tip'] as const, SKIN = 0.004;

const v = new Vector3(), n = new Vector3(), way = new Vector3(), lately = new Vector3(), bestAt = new Vector3(), bestBend = new Vector3(), lying = new Vector3(), sum = new Vector3(), q = new Quaternion(), q2 = new Quaternion(), inverse = new Quaternion(), rest = new Vector3(), want = new Vector3(), bent = new Vector3(), goal = new Vector3(), nearby = new Vector3(), at = new Vector3(), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
let raised = 0;

/** Shoulders, arms, hands and fingers: brings the hands to where the pose wants them and keeps the arms out of everything solid. */
export class Arms {
  readonly l: Arm;
  readonly r: Arm;
  private j: Joints;
  private scale: number;
  readonly fingers: Fingers;
  /** arms that lie on the body or on each other: they are put there instead of being kept away */
  readonly touch: Touch;
  /** what a hand turns about when it bends towards its palm and towards its thumb */
  private hinge = {} as Record<Side, { bend: Vector3; tilt: Vector3 }>;
  /** the end of the sleeve, the skin inside of it and the skin between it and the hand */
  private cuffs: Partial<Record<Side, { sleeve: Bone; skin: Bone | null; wrist: Bone | null; axis: Vector3 }>> = {};
  /**
   * Something long lies in this hand: where it points in the space of the figure, and how much the hand follows it. `join`: how much this is the second hand
   * on it; its grip is then `off` away from that of the first one, whatever way both forearms come from. `flat`: nothing lies in it, the palm itself lies on
   * something and looks along `dir`; `rise` turns the fingers up.
   */
  readonly grasp: Record<Side, { dir: Vector3; k: number; join: number; off: Vector3; flat: boolean; rise: number }> = { l: { dir: new Vector3(), k: 0, join: 0, off: new Vector3(), flat: false, rise: 0 }, r: { dir: new Vector3(), k: 0, join: 0, off: new Vector3(), flat: false, rise: 0 } };
  /** middle of what is held, from the wrist */
  private holds = {} as Record<Side, Vector3>;
  /** from the little finger to the index finger: the direction of a stick that lies in the fist */
  private stick = new Map<Side, Vector3>();
  private leader: Side = 'l';
  /** see `SWING` */
  swing = SWING.fight;
  /** between the other arm and the body there is no way out to the front */
  private tight = false;

  constructor(j: Joints, scale: number) {
    this.j = j; this.scale = scale;
    this.l = this.arm('l'); this.r = this.arm('r');
    this.fingers = new Fingers(j); this.touch = new Touch(j);
    for (const s of SIDES) {
      const out = s === 'l' ? 1 : -1, thumb = this.fingers.axis(s, 'thumb');
      this.hinge[s] = { bend: thumb.clone().multiplyScalar(-out), tilt: this.fingers.axis(s, 'back').multiplyScalar(-out) };
      this.stick.set(s, thumb); this.holds[s] = new Vector3().fromArray(this.fingers.rest(s).hold as number[]);
      const sleeve = j.bones.get(`lowerarm_t_${s}`);
      if (sleeve) this.cuffs[s] = { sleeve, skin: j.bones.get(`fore_h_${s}`) ?? null, wrist: j.bones.get(`wrist_h_${s}`) ?? null, axis: j.span(`lowerarm_${s}`, `hand_${s}`).normalize() };
    }
  }

  private arm(s: Side): Arm {
    const j = this.j, side = s === 'l' ? 1 : -1, limb = j.pair(`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, side, new Vector3(0, 0, 1)), offset = j.span(`clavicle_${s}`, limb.a), V = () => new Vector3();
    return {
      s, side, o: s === 'l' ? P.lhX : P.rhX, x: s === 'l' ? P.lSide : P.rSide, limb, length: limb.l1 + limb.l2, least: span(limb.l1, limb.l2, FLEX), clavicle: `clavicle_${s}`, offset, up: 0, ahead: 0, counter: 0, hang: 0, drawn: 0,
      goal: V(), target: V(), pole: V(), girdle: new Quaternion(), shoulder: V(), elbow: V(), wrist: V(), fore: new Quaternion(), hand: new Quaternion(), room: { palm: V(), r: 0, joint: V(), tip: V(), finger: 0 }, palm: V(), joint: V(), tip: V(),
      swivel: new Swivel(), phi: 0, roll: 0, last: V(), was: V(), meant: V(), known: false, swing: new Steady(), kept: { last: V(), was: V(), meant: V(), known: false }, solid: [capsule(), capsule(), capsule()],
    };
  }

  /** Forgets the last picture. */
  settle(): void { this.fingers.settle(); this.l.known = this.r.known = false; this.l.swing.reset(); this.r.swing.reset(); this.leader = 'l'; }
  /** `back` forgets the present picture, so that it can be drawn once more from where the arms were before. */
  keep(): void { this.fingers.keep(); for (const { kept: k, last, was, meant, known, swing } of [this.l, this.r]) { k.last.copy(last); k.was.copy(was); k.meant.copy(meant); k.known = known; swing.keep(); } }
  back(): void { this.fingers.back(); for (const a of [this.l, this.r]) { const { kept: k } = a; a.last.copy(k.last); a.was.copy(k.was); a.meant.copy(k.meant); a.known = k.known; a.swing.back(); } }

  /**
   * `around` holds what is in the way; without it the arms go exactly where the pose says. `limits` keeps shoulders and elbows within
   * what a person can do. `striker` is the arm that strikes: the other one makes room for it. `lead` may still move the goals.
   */
  solve(p: Pose, R: Quaternion, chest: Quaternion, around: Around | null, limits: boolean, dt: number, striker: Side | null, lead: Lead | null): void {
    const { l, r, j } = this, neck = j.pos.get('neck_01')!, upper = j.pos.get('spine_03')!;
    inverse.copy(chest).invert(); this.fingers.tick(dt);
    // the hands are drawn next to the fighter, but where an elbow points is a matter of the shoulders: when the chest turns, it turns with them
    q.copy(R).invert().multiply(chest); const turned = new Quaternion(0, q.y, 0, q.w); if (turned.lengthSq() < 1e-6) turned.identity(); turned.normalize().premultiply(R);
    for (const a of [l, r]) {
      const o = a === l ? P.lsUp : P.rsUp;
      a.up = p[o]; a.ahead = p[o + 1]; a.counter = 0;
      this.fingers.room(a.s, p, a.o, a.x, a.room);
      j.place(a.clavicle, 'spine_03');
      a.goal.set(p[a.o], p[a.o + 1], p[a.o + 2]).multiplyScalar(this.scale).applyQuaternion(R).add(neck);
      a.shoulder.copy(j.rest.get(a.limb.a)!).sub(j.rest.get('spine_03')!).applyQuaternion(chest).add(upper);
      const drawn = v.copy(a.goal).sub(a.shoulder); a.drawn = drawn.length() / (HANG.length * this.scale);
      want.copy(a.goal); lead?.hand(a.s, a.goal);
      // whether an arm hangs is up to the pose: one that the jacket holds away for a moment would otherwise never come back to it. One that flies about does not hang
      const near = 1 - ramp(want.distanceTo(a.goal) / this.scale, HANG.near, HANG.far), down = -drawn.normalize().y;
      a.hang = around && limits ? ramp(-drawn.applyQuaternion(inverse).y, HANG.from, HANG.to) * ramp(down, 0.6, 0.8) * ramp(a.drawn, HANG.bent, HANG.loose) * near : 0;
      a.target.copy(a.goal);
      elbowPole(p[a.o + 3], a.side, a.pole).applyQuaternion(turned).normalize();
    }
    // a shoulder that goes forwards takes the other one back
    const one = this.follow(l), two = this.follow(r);
    l.counter = GIRDLE.counter * Math.max(0, two - Math.max(0, one)); r.counter = GIRDLE.counter * Math.max(0, one - Math.max(0, two));
    if (!around || !limits) {
      for (const a of [l, r]) { this.girdle(a, chest); this.span(a, chest, limits, limits); a.phi = 0; this.bend(a, p); this.write(a, p, dt); }
      return;
    }
    this.touch.read(p);
    let first = this.first(chest, striker), second = first === l ? r : l;
    const lies = (a: Arm) => this.touch[a.s].sure > 0.999;
    // an arm that lies somewhere has been tried out there, it needs no way around anything; the one that is held by the other hand has to be there first
    if (lies(second) && (!lies(first) || this.touch[first.s].holds)) [first, second] = [second, first];
    const loose = [first, second].filter((a) => !lies(a));
    for (const a of loose) {
      holdBack(a.target, a.shoulder, chest, a.side, a.length);
      // it is as long as it is, whoever it belongs to, and whoever is broad does not hold it further away from themselves
      if (a.hang > 0) { a.target.sub(a.shoulder); a.target.multiplyScalar(1 + ((a.drawn * a.length) / Math.max(1e-6, a.target.length()) - 1) * a.hang).add(a.shoulder); }
      around.trunk.widen(a.target, v, 1 - a.hang);
    }
    const shoulders = { l: { shoulder: l.shoulder.clone(), target: l.target.clone() }, r: { shoulder: r.shoulder.clone(), target: r.target.clone() } };
    for (const a of loose) this.lower(a, p, chest, shoulders[a.s === 'l' ? 'r' : 'l']);
    if (loose.length === 2) this.free(first, p, chest, around, null, dt); else { this.lie(first, chest); this.occupy(first, around); }
    if (loose.length === 2 && this.grasp[second.s].join > 0) { this.girdle(second, chest); this.span(second, chest, true, true); second.phi = 0; this.bend(second, p); this.join(second, first, p, chest, 5, true); this.occupy(first, around); }
    if (loose.length) this.free(second, p, chest, around, first, dt); else this.lie(second, chest);
    // no room left for the second arm: the first one moves as well
    if (loose.length === 2) {
      if (this.press(second, around, first, true) > 0.012) { this.free(first, p, chest, around, second, 0, 2); if (this.press(second, around, first, true) > 0.006) this.free(second, p, chest, around, first, 0, 2); }
      this.calm(first, p, chest, around, null, dt); this.occupy(first, around);
    }
    if (loose.length) this.calm(second, p, chest, around, first, dt);
    for (const a of loose) { if (a === second) this.join(second, first, p, chest, 8); this.tuck(a, p, chest, a === first ? second : first); }
    if (this.touch[first.s].holds) [first, second] = [second, first];
    for (const a of [first, second]) {
      a.was.copy(a.wrist).sub(upper).applyQuaternion(inverse); a.meant.copy(a.goal).sub(upper).applyQuaternion(inverse);
      if (a.swivel.radius > 0.012 * this.scale) { a.last.copy(a.swivel.side(a.phi, v)).applyQuaternion(inverse); a.known = true; }
      if (this.touch[a.s].k > 0 && !lies(a)) this.lie(a, chest, around);
    }
    this.part(chest, around);
    for (const a of [first, second]) { const { k, fingers } = this.touch[a.s]; Object.assign(this.fingers.touch[a.s], { k, grasp: fingers }); this.write(a, p, dt); }
  }
  /** Both fists are around something that is moved by something else, in the space of the figure: they stay there whatever is in the way. */
  hold(p: Pose, chest: Quaternion, at: Readonly<Record<Side, Vector3>>, dt: number): void {
    const { j } = this, upper = j.pos.get('spine_03')!; this.fingers.tick(dt); this.touch.read(p);
    for (const a of [this.l, this.r]) {
      const o = a === this.l ? P.lsUp : P.rsUp; a.up = p[o]; a.ahead = p[o + 1]; a.counter = a.hang = a.phi = 0; this.fingers.room(a.s, p, a.o, a.x, a.room); j.place(a.clavicle, 'spine_03');
      a.shoulder.copy(j.rest.get(a.limb.a)!).sub(j.rest.get('spine_03')!).applyQuaternion(chest).add(upper); a.goal.copy(at[a.s]); elbowPole(p[a.o + 3], a.side, a.pole).applyQuaternion(chest).normalize();
      // how the hand is turned follows from the forearm, and where the wrist is from the hand
      for (let i = 0; i < 6; i++) { a.target.fromArray(this.fingers.rest(a.s).hold as number[]).applyQuaternion(a.hand).negate().add(a.goal); this.girdle(a, chest); this.span(a, chest, false, false); this.bend(a, p); }
      a.known = false; this.write(a, p, dt);
    }
  }
  /** Puts an arm where it lies on something, or on the way there from where it would be without. On that way it goes `around` the body instead of straight through it. */
  private lie(a: Arm, chest: Quaternion, around: Around | null = null): void {
    this.touch.hold(a.s, a === this.l ? this.r : this.l);
    const t = this.touch[a.s], w = a.swivel, part = t.k <= 0.999;
    if (part) a.pole.copy(w.side(a.phi, v)).lerp(t.elbow, t.k); else a.pole.copy(t.elbow);
    collar(a, t.up, t.ahead, q);
    a.girdle.slerp(q.premultiply(chest), part ? t.k : 1);
    a.shoulder.copy(a.offset).applyQuaternion(a.girdle).add(this.j.pos.get(a.clavicle)!);
    if (part) { a.target.copy(a.wrist).lerp(t.wrist, t.k); a.hand.slerp(t.hand, t.k); } else { a.target.copy(t.wrist); a.hand.copy(t.hand); }
    this.reach(a, around);
    if (around) this.yields(a, a === this.l ? this.r : this.l, around);
  }
  /** In the first part of its way to where it lies an arm keeps clear of the other one, as long as that is still free. As soon as both are on their way `part` sees to it. */
  private yields(a: Arm, foe: Arm, around: Around): void {
    const w = (1 - ramp(this.touch[foe.s].k, 0, 0.1)) * (1 - ramp(this.touch[a.s].k, 0.3, 0.6));
    if (w <= 0) return;
    this.occupy(foe, around);
    for (let i = 0; i < 2 && this.press(a, around, foe, true) > 0.004; i++) { a.target.copy(a.wrist).addScaledVector(sum, w); this.reach(a, around); }
  }
  /** Bends an arm for a hand that is turned already, and with `around` leads it out of the body. */
  private reach(a: Arm, around: Around | null): void {
    const { limb, swivel: w } = a, gives = around ? 1 - ramp(this.touch[a.s].sure, SETTLE[0], SETTLE[1]) : 0;
    a.phi = 0;
    for (let i = 0; ; i++) {
      w.set(a.shoulder, a.target, limb.l1, limb.l2, a.least, a.length * 0.997, a.pole); w.at(0, a.elbow); a.wrist.copy(w.end);
      for (const k of PLACES) a[k].copy(a.room[k]).applyQuaternion(a.hand).add(a.wrist);
      if (gives === 0 || i === 3 || this.press(a, around!, null) < 0.005) break;
      a.target.copy(a.wrist).addScaledVector(sum, gives);
    }
    const line = at.copy(a.wrist).sub(a.elbow);
    frame(a.fore, line, v.copy(w.u).negate()).multiply(limb.restB); line.normalize();
    // how much of that is a turn of the forearm
    q.copy(a.hand).multiply(q2.copy(a.fore).invert());
    a.roll = turnBy(2 * Math.atan2(q.x * line.x + q.y * line.y + q.z * line.z, q.w));
  }
  /** While crossed arms close or open, the upper one makes room for the other: always to the front, whatever is nearer, so that it cannot jump from one side to the other. */
  private part(chest: Quaternion, around: Around): void {
    const { l, r, touch } = this, k = Math.min(touch.l.sure, touch.r.sure);
    if (k <= 0 || k > 0.999) return;
    const ahead = way.set(0, 0, 1).applyQuaternion(chest), far = v.copy(touch.l.wrist).sub(touch.r.wrist).dot(ahead), over = far > 0 ? l : r, under = over === l ? r : l;
    this.occupy(under, around);
    for (let i = 0; i < 2; i++) {
      const deep = this.press(over, around, under, true) * (1 - ramp(k, LANDS[0], LANDS[1])) * ramp(Math.abs(far), 0, CLEAR);
      if (deep < 0.002) return;
      over.target.copy(over.wrist).addScaledVector(way.set(0, 0, 1).applyQuaternion(chest), deep); this.reach(over, around);
    }
  }

  /** The arm that reaches further ahead goes first. It keeps the lead until the other one is clearly further out. */
  private first(chest: Quaternion, striker: Side | null): Arm {
    // the second hand on a shaft goes where the first one has got to
    if (this.grasp.l.join + this.grasp.r.join > 0) return this[this.grasp.l.join > 0 ? 'r' : 'l'];
    if (striker) this.leader = striker;
    else {
      const ahead = v.set(0, 0, 1).applyQuaternion(chest), d = at.copy(this.l.goal).sub(this.r.goal).dot(ahead);
      if (this.leader === 'l' ? d < -EVEN : d > EVEN) this.leader = d > 0 ? 'l' : 'r';
    }
    return this[this.leader];
  }

  private lower(a: Arm, p: Pose, chest: Quaternion, other: { shoulder: Vector3; target: Vector3 }): void {
    this.girdle(a, chest); this.span(a, chest, true, true);
    const { shoulder, swivel } = a, w = saluting(shoulder, swivel.end, other, Math.max(p[a.o + 6], p[a.x + 4]), p[a.o + 5], chest, a.length);
    if (w <= 0.01) return;
    a.target.copy(swivel.end).addScaledVector(swivel.dir, -Math.max(0, swivel.dist - a.length * RAISED) * w);
    a.pole.lerp(v.set(0, -1, 0), w).normalize();
  }

  /** Finds a place for the arm where it touches nothing. */
  private free(a: Arm, p: Pose, chest: Quaternion, around: Around, foe: Arm | null, dt: number, rounds = 4): void {
    goal.copy(a.target);
    this.girdle(a, chest); this.span(a, chest, true, true);
    const phi = this.choose(a, chest, around, foe, dt), out = this.settleIn(a, p, chest, around, foe, phi, rounds);
    const far = a.wrist.distanceTo(goal);
    if (foe && far > DETOUR * this.scale) {
      // around the other arm is a long way: behind it there may be just enough room, as for the second hand on a shaft
      nearby.copy(a.target); const was = a.phi;
      a.target.copy(goal); this.tight = true;
      this.girdle(a, chest); this.span(a, chest, true, true);
      const deep = this.settleIn(a, p, chest, around, foe, phi, rounds); this.tight = false;
      if (deep > Math.max(out, SQUEEZE * this.scale) || a.wrist.distanceTo(goal) > far * 0.6) { a.target.copy(nearby); this.girdle(a, chest); this.span(a, chest, true, rounds < 4); a.phi = was; this.bend(a, p); }
    }
    this.occupy(a, around);
  }
  /** Moves the arm out of everything it touches, step by step. Returns how deep it is still in something. */
  private settleIn(a: Arm, p: Pose, chest: Quaternion, around: Around, foe: Arm | null, phi: number, rounds: number): number {
    for (let round = 0; ; round++) {
      if (round > 0) { this.girdle(a, chest); this.span(a, chest, true, rounds < 4); }
      a.phi = round === 0 ? phi : a.swivel.angle(bent) ?? 0;
      a.swivel.side(a.phi, bent);
      this.bend(a, p);
      if (a.hang > 0) this.loosen(a, p, chest, around);
      const deep = this.press(a, around, foe);
      if (deep < 0.0015 || round === rounds - 1) return deep;
      a.target.copy(a.wrist).add(sum);
    }
  }
  /** An elbow that hangs beside a broad body bends to get out of its way: the hand comes up a little and stays close, instead of the whole arm standing off. */
  private loosen(a: Arm, p: Pose, chest: Quaternion, around: Around): void {
    const { limbs, trunk } = around, k = this.scale, up = limbs.upper[a.s].r, fo = limbs.fore[a.s].r, { l1, l2 } = a.limb, side = a.swivel.side(a.phi, bent);
    let need = 0;
    const look = (x: Vector3, r: number, lean: number, share: number) => { const d = trunk.clear(x, r - lean * a.hang * k, n); if (d > 0) need = Math.max(need, d / Math.max(0.5, n.dot(side)) / share); };
    look(v.copy(a.shoulder).lerp(a.elbow, UPPER[1][0]), tube(up, UPPER[1][0]) - UPPER[1][1] * k, LEAN.upper[1], UPPER[1][0]);
    look(a.elbow, Math.min(up[4], fo[0]) - UPPER[2][1] * k, LEAN.upper[2], 1);
    look(v.copy(a.elbow).lerp(a.wrist, FORE[0][0]), tube(fo, FORE[0][0]) - FORE[0][1] * k, LEAN.fore[0], 1 - FORE[0][0]);
    const r = Math.min(HANG.elbow * Math.min(l1, l2), a.swivel.radius + need * a.hang);
    if (need < 0.001 || r <= a.swivel.radius) return;
    a.target.copy(a.swivel.dir).multiplyScalar(Math.sqrt(l1 * l1 - r * r) + Math.sqrt(l2 * l2 - r * r)).add(a.shoulder);
    this.again(a, p, chest);
  }
  /** The room an arm takes up, for the other one. */
  private occupy(a: Arm, around: Around): void {
    const { limbs } = around, u = limbs.upper[a.s].r, f = limbs.fore[a.s].r, [c0, c1, c2] = a.solid;
    c0.a.copy(a.shoulder); c0.b.copy(a.elbow); c0.ra = u[1]; c0.rb = Math.min(u[4], f[0]);
    c1.a.copy(a.elbow); c1.b.copy(a.wrist); c1.ra = f[1]; c1.rb = f[4]; c1.r = f;
    // a fist ends where it is thickest, a stretched hand at its fingers
    const { r, finger } = a.room, open = Math.min(1, Math.max(0, a.joint.distanceTo(a.wrist) / a.palm.distanceTo(a.wrist) - 1.15) / 0.8);
    c2.a.copy(a.wrist); c2.b.copy(a.palm).lerp(a.joint, open); c2.ra = f[4]; c2.rb = r + (finger * 1.2 - r) * open;
  }

  /** A hand that has to change to the other side of something swings there instead of being there, and around the other arm instead of through it. */
  private calm(a: Arm, p: Pose, chest: Quaternion, around: Around, foe: Arm | null, dt: number): void {
    if (!a.known || dt <= 0) return;
    // measured from the chest: the shoulder follows the hand, it is no measure for where that should go
    const upper = this.j.pos.get('spine_03')!, { least, times, rubs } = this.swing === SWING.leisure ? RUSH.leisure : RUSH.fight, most = (least * this.scale + times * v.copy(a.goal).sub(upper).applyQuaternion(inverse).distanceTo(a.meant)) * Math.max(1, dt * 60);
    way.copy(a.was).applyQuaternion(chest).add(upper);
    const far = way.distanceTo(a.wrist);
    if (far <= most) return;
    a.target.copy(way.lerp(a.wrist, most / far));
    this.again(a, p, chest);
    // the straight way may lead through the body
    for (let i = 0; i < 2 && this.press(a, around, foe) >= rubs; i++) { a.target.copy(a.wrist).add(sum); this.again(a, p, chest); }
  }
  /**
   * Brings the grip of the second hand on a shaft to its place beside that of the first one. Where the arm is too short for that a hand that is
   * further away slides along the shaft, and what is missing then the first hand comes to meet it, if it may still `give`.
   */
  private join(a: Arm, lead: Arm, p: Pose, chest: Quaternion, rounds: number, give = false): void {
    const { join: k, off } = this.grasp[a.s], l = off.length(), least = l > 2 * FISTS * this.scale ? FISTS * this.scale : l, most = a.length * 0.985;
    if (k <= 0 || l < 1e-3) return;
    // the hand turns with the forearm that is moved, so it gets there step by step, and by smaller ones where it swings to and fro
    let step = 0.6, best = Infinity; lately.set(0, 0, 0);
    for (let i = 0; ; i++) {
      way.copy(this.holds[lead.s]).applyQuaternion(lead.hand).add(lead.wrist).sub(v.copy(this.holds[a.s]).applyQuaternion(a.hand)).sub(a.shoulder);
      // how far out along the shaft the shoulder still lets it go
      const u = way.dot(off) / l, far = way.lengthSq() - u * u, reach = far < most * most ? Math.sqrt(most * most - far) - u : -u;
      way.addScaledVector(off, Math.min(l, Math.max(least, reach)) / l);
      const miss = way.length() - most;
      if (give && miss > 0 && i < rounds) { v.copy(way).multiplyScalar(-Math.min(miss, GIVES * this.scale) * k / way.length()); way.add(v); lead.target.copy(lead.wrist).add(v); this.again(lead, p, chest); }
      v.copy(way).add(a.shoulder).sub(a.wrist); const now = v.lengthSq();
      // a forearm that lies along the shaft lets the fist flip over: the nearest it has been counts, not the last
      if (now < best) { best = now; bestAt.copy(a.target); a.swivel.side(a.phi, bestBend); }
      if (i >= rounds || now < 1e-6) { if (now > best) { a.target.copy(bestAt); this.girdle(a, chest); this.span(a, chest, true, false); a.phi = a.swivel.angle(bestBend) ?? 0; this.bend(a, p); } return; }
      if (v.dot(lately) < 0) step *= 0.5; lately.copy(v);
      a.target.copy(a.wrist).addScaledVector(v, k * step); this.again(a, p, chest);
    }
  }
  /** Bends the arm anew for a goal that has moved a little; the elbow keeps its direction. */
  private again(a: Arm, p: Pose, chest: Quaternion): void {
    a.swivel.side(a.phi, bent);
    this.girdle(a, chest); this.span(a, chest, true, false); a.phi = a.swivel.angle(bent) ?? 0;
    this.bend(a, p);
  }

  /** The last word on an arm that could be mistaken for a banned salute: where the elbow has no room below it, the arm is bent further. */
  private tuck(a: Arm, p: Pose, chest: Quaternion, other: Arm): void {
    const l = a.wrist.distanceTo(a.shoulder);
    if (l < a.length * TUCKED) return;
    const w = saluting(a.shoulder, a.wrist, { shoulder: other.shoulder, target: other.wrist }, Math.max(p[a.o + 6], p[a.x + 4]), p[a.o + 5], chest, a.length);
    if (w <= 0.01) return;
    const down = -a.swivel.side(a.phi, v).y / Math.max(0.05, Math.sqrt(1 - a.swivel.dir.y ** 2)), most = a.length * (TUCKED + (RAISED - TUCKED) * ramp(down, 0.6, 0.92));
    if (l <= most) return;
    a.target.copy(a.wrist).sub(a.shoulder).multiplyScalar(1 - (1 - most / l) * w).add(a.shoulder);
    this.again(a, p, chest);
  }

  /** Degrees by which the shoulder goes forwards with its hand; how far up the hand is, 0..1, is left in `raised`. */
  private follow(a: Arm): number {
    const c = this.j.pos.get(a.clavicle)!;
    want.copy(a.target).sub(c).applyQuaternion(inverse).sub(a.offset).divideScalar(a.length);
    const far = Math.max(1e-4, want.length()), t = (want.y / far + 0.3) / 1.3, x = want.x * a.side;
    raised = far < 0.2 ? 0 : t > 0 ? GIRDLE.up * t * t * (3 - 2 * t) * Math.min(1, far * 1.6) : 0;
    raised -= GIRDLE.hang * Math.max(0, -want.y / far);
    const reach = ramp(far, 0.5, 1.02), out = Math.min(1, far * 1.7);
    return GIRDLE.reach * reach * Math.max(0, want.z / far) + GIRDLE.across * Math.max(0, -x / far) * out - GIRDLE.back * Math.max(0, -want.z / far) * out;
  }
  /** The shoulder follows the hand. */
  private girdle(a: Arm, chest: Quaternion): void {
    const ahead = this.follow(a) - a.counter + a.ahead;
    a.girdle.copy(chest).multiply(collar(a, raised + a.up, ahead, q));
    a.shoulder.copy(a.offset).applyQuaternion(a.girdle).add(this.j.pos.get(a.clavicle)!);
  }

  private span(a: Arm, chest: Quaternion, limits: boolean, behind: boolean): void {
    const { l1, l2 } = a.limb, least = limits ? a.least : Math.abs(l1 - l2) + 0.05;
    a.swivel.set(a.shoulder, a.target, l1, l2, least, a.length * 0.997, a.pole);
    if (behind) { const pole = elbowBehind(a.pole, a.swivel.dir, chest, a.side); if (pole !== a.pole) a.swivel.set(a.shoulder, a.target, l1, l2, least, a.length * 0.997, pole); }
  }

  /** Elbow, wrist and hand for the present swivel angle. */
  private bend(a: Arm, p: Pose): void {
    const { swivel: w, limb } = a;
    w.at(a.phi, a.elbow); a.wrist.copy(w.end);
    w.side(a.phi, v).negate();
    frame(a.fore, at.copy(a.wrist).sub(a.elbow), v).multiply(limb.restB);
    const line = at.normalize(), held = this.grasp[a.s];
    a.roll = p[a.o + 4] * D * -a.side;
    // an elbow that makes room does not take the hand of a hanging arm along: the thumb still points to the front
    if (a.hang > 0) a.roll -= a.hang * 2 * Math.atan2(line.dot(w.dir) * Math.sin(a.phi / 2), Math.cos(a.phi / 2));
    // a palm that lies on something: the fingers go on where the forearm points, upwards where that does not say, and the wrist bends as far as it takes
    const to = held.flat ? lying.crossVectors(held.dir, n.copy(line).addScaledVector(Y, held.rise)).multiplyScalar(a.side).normalize() : held.dir, back = held.flat ? -Math.asin(Math.min(1, Math.max(-1, line.dot(held.dir)))) / D : 0;
    if (held.k > 0) {
      // the forearm turns until the stick lies in the plane of the fist, the wrist does the rest
      const x = want.copy(this.stick.get(a.s)!).applyQuaternion(a.fore), y = rest.copy(to), flat = Math.sqrt(Math.max(0, 1 - y.dot(line) ** 2));
      const turn = Math.atan2(v.crossVectors(x.addScaledVector(line, -x.dot(line)), y.addScaledVector(line, -y.dot(line))).dot(line), x.dot(y));
      a.roll += turnBy(turn - a.roll) * held.k * Math.min(1, flat * 3);
    }
    const { bend, tilt } = this.hinge[a.s];
    a.hand.setFromAxisAngle(line, a.roll).multiply(a.fore).multiply(q.setFromAxisAngle(tilt, Math.min(WRIST.thumb, Math.max(-WRIST.little, p[a.x])) * D * (held.flat ? 1 : 1 - held.k)))
      .multiply(q.setFromAxisAngle(bend, Math.min(WRIST.down, Math.max(-WRIST.back, p[a.o + 5] + (back - p[a.o + 5]) * held.k)) * D));
    if (held.k > 0) {
      const x = want.copy(this.stick.get(a.s)!).applyQuaternion(a.hand), w = Math.acos(Math.min(1, Math.max(-1, x.dot(to))));
      if (w > 1e-3 && x.cross(to).lengthSq() > 1e-8) a.hand.premultiply(q.setFromAxisAngle(x.normalize(), Math.min(w, TILT) * held.k));
    }
    for (const k of PLACES) a[k].copy(a.room[k]).applyQuaternion(a.hand).add(a.wrist);
  }

  /** Swivel angle of the elbow: as near as possible to the wanted one, but outside of everything, and without jumping. */
  private choose(a: Arm, chest: Quaternion, around: Around, foe: Arm | null, dt: number): number {
    const w = a.swivel, was = a.known && dt > 0 ? w.angle(v.copy(a.last).applyQuaternion(chest)) : null;
    if (w.radius < 0.012 * this.scale) return was ?? 0;
    // an elbow above the shoulder is the last way out
    const cost = (phi: number, crowd: number) => { const high = Math.max(0, a.elbow.y - a.shoulder.y + 0.03 * this.scale) / this.scale; return crowd * 3200 + strain() + phi * phi + high * 9 + (was === null ? 0 : 0.6 * turnBy(phi - was) ** 2); };
    const strain = () => RANGE.cost * beyond(v.copy(a.elbow).sub(a.shoulder).applyQuaternion(inverse).divideScalar(a.limb.l1), a.side) ** 2;
    const straight = this.crowd(a, 0, around, foe);
    let best = 0, least = straight * 3200 + strain();
    if (least > 0.01) {
      least = cost(0, straight);
      // an angle that is further off than the best one is worth needs no look at the body, and the look ends as soon as it is too crowded there
      const look = (phi: number) => {
        const left = least - phi * phi - (was === null ? 0 : 0.6 * turnBy(phi - was) ** 2);
        if (left < -1e-9) return;
        const c = cost(phi, this.crowd(a, phi, around, foe, left / 3200 + 1e-12)); if (c < least) { least = c; best = phi; }
      };
      for (let i = 1; i <= 7; i++) { look(i * 0.36); look(i * -0.36); }
      for (const h of [0.18, 0.09, 0.045]) { const b = best; look(b + h); look(b - h); }
    }
    if (was === null) return best;
    // an elbow swings round, it does not jump, not even where the way around the body changes sides
    let d = turnBy(best - was);
    const most = this.swing * dt;
    if (Math.abs(d) <= most) return was + a.swing.turn(d, CALM);
    // over a wide angle it takes the side where there is room
    if (Math.abs(d) > 1.9) { const near = this.crowd(a, was + d * 0.4, around, foe), far = this.crowd(a, was - (Math.PI * 2 * Math.sign(d) - d) * 0.4, around, foe); if (far + 4e-4 < near) d -= Math.PI * 2 * Math.sign(d); }
    return was + a.swing.turn(Math.sign(d) * most, CALM);
  }

  /** How badly upper arm, elbow and forearm would be stuck at a swivel angle: sum of the squared depths. Over `most` it does not matter how much. */
  private crowd(a: Arm, phi: number, around: Around, foe: Arm | null, most = Infinity): number {
    const { limbs, trunk, solid, floor } = around, k = this.scale, elbow = a.swivel.at(phi, a.elbow), up = limbs.upper[a.s].r, fo = limbs.fore[a.s].r;
    let bad = 0;
    const look = (x: Vector3, r: number, lean: number, other: boolean) => {
      const d = trunk.clear(x, r - lean * a.hang * k, n); if (d > 0) bad += d * d;
      if (x.y - r * 0.8 < floor) bad += (floor - x.y + r * 0.8) ** 2;
      if (!other) return;
      for (const c of solid) { const e = inCapsule(c, x, r, n); if (e > 0) bad += e * e; }
      if (foe) for (const c of foe.solid) { const e = inCapsule(c, x, r, n); if (e > 0) bad += e * e; }
    };
    for (let i = 0; i < UPPER.length && bad <= most; i++) { const [t, give] = UPPER[i]; look(v.copy(a.shoulder).lerp(elbow, t), (t === 1 ? Math.min(up[4], fo[0]) : tube(up, t)) - give * k, LEAN.upper[i], t > 0.6); }
    for (let i = 0; i < FORE.length && bad <= most; i++) { const [t, give] = FORE[i]; if (t < 1) look(v.copy(elbow).lerp(a.swivel.end, t), tube(fo, t) - give * k, LEAN.fore[i], true); }
    if (foe && bad <= most) for (const c of foe.solid) { const t = crossing(c, elbow, a.swivel.end), e = inCapsule(c, v.copy(elbow).lerp(a.swivel.end, t), tube(fo, t) - CLOTH * k, n); if (e > 0) bad += e * e; }
    return bad;
  }

  /**
   * How far the hand has to move so that forearm, wrist and fingers are free; the way is left in `sum`. Returns the depth of the
   * worst point. With `only` nothing but the other arm counts.
   */
  private press(a: Arm, around: Around, foe: Arm | null, only = false): number {
    const { limbs, trunk, solid, floor } = around, k = this.scale, fo = limbs.fore[a.s].r;
    let worst = 0, moved: boolean;
    sum.set(0, 0, 0);
    const push = (depth: number, lever: number) => { moved = true; sum.addScaledVector(n, depth / lever); at.addScaledVector(n, depth); };
    const arm = (c: Capsule, r: number, lever: number, first: boolean) => {
      const d = inCapsule(c, at, r, n);
      if (d <= 1e-4) return;
      if (first) worst = Math.max(worst, d);
      // squeezed between the other arm and the body it goes around on the outside
      const room = NEAR - trunk.clear(at, r + NEAR, way);
      push(!this.tight && room < NEAR && way.dot(n) < -0.15 && -way.dot(n) * d > room ? outOf(c, at, r, way, n) : d, lever);
    };
    const look = (x: Vector3, r: number, lever: number, first: boolean, lean = 0) => {
      at.copy(x).addScaledVector(sum, lever);
      if (foe) for (const c of foe.solid) arm(c, r, lever, first);
      if (only) return;
      const soft = r - lean * a.hang * k;
      for (const c of solid) { const d = inCapsule(c, at, soft, n); if (d > 1e-4) { if (first) worst = Math.max(worst, d); push(d, lever); } }
      const d = trunk.clear(at, soft, n);
      if (d > 1e-4) { if (first) worst = Math.max(worst, d); push(d, lever); }
      const low = floor - at.y + r;
      if (low > 0) { if (first) worst = Math.max(worst, low); n.set(0, 1, 0); push(low, lever); }
    };
    for (let sweep = 0; sweep < 3; sweep++) {
      moved = false;
      for (const [i, [t, give]] of FORE.entries()) look(v.copy(a.elbow).lerp(a.wrist, t), tube(fo, t) - give * k, Math.max(0.5, t), sweep === 0, LEAN.fore[i]);
      look(a.palm, a.room.r - SKIN * k, 1, sweep === 0, LEAN.palm);
      look(a.joint, a.room.finger, 1, sweep === 0); look(a.tip, a.room.finger, 1, sweep === 0);
      // two forearms that cross may meet between the points above
      if (foe) for (const c of foe.solid) {
        const t = crossing(c, a.elbow, a.wrist), lever = Math.max(0.5, t);
        at.copy(a.elbow).lerp(a.wrist, t).addScaledVector(sum, lever); arm(c, tube(fo, t) - CLOTH * k, lever, sweep === 0);
      }
      if (!moved) break;
    }
    return worst;
  }

  /** Hands the result over to the bones. */
  private write(a: Arm, p: Pose, dt: number): void {
    const { j } = this, { s, limb } = a;
    j.set(a.clavicle, 'spine_03', a.girdle);
    j.bend(limb, a.clavicle, a.elbow, a.wrist, a.swivel.side(a.phi, v));
    // the turn of the hand comes from the forearm: below the elbow little of it is seen, the sleeve lags behind, the skin at the wrist has all of it
    const fore = at.copy(a.wrist).sub(a.elbow).normalize(), roll = a.roll, cuff = this.cuffs[s], share = cuff ? ROLL.fore : ROLL.plain;
    j.set(limb.b, limb.a, q2.setFromAxisAngle(fore, roll * share).multiply(a.fore));
    j.set(limb.c, limb.b, a.hand);
    if (cuff) {
      cuff.sleeve.quaternion.setFromAxisAngle(cuff.axis, roll * (ROLL.cuff - share));
      cuff.skin?.quaternion.setFromAxisAngle(cuff.axis, roll * (1 - share));
      cuff.wrist?.quaternion.copy(cuff.skin!.quaternion).slerp(j.bones.get(limb.c)!.quaternion, 0.5);
    }
    this.fingers.write(s, p, a.o, a.x, a.hand, a.palm, this.scale, dt);
  }
}

/** Where on the way from `p` to `q` a capsule comes closest, 0..1. */
function crossing(c: Capsule, p: Vector3, q: Vector3): number {
  const d = ax.copy(q).sub(p), e = ad.copy(c.b).sub(c.a), r = aw.copy(p).sub(c.a), a = Math.max(1e-8, d.lengthSq()), b = d.dot(e), l = Math.max(1e-8, e.lengthSq()), f = e.dot(r), g = d.dot(r), den = a * l - b * b;
  const s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - g * l) / den)) : 0.5, t = (b * s + f) / l;
  return Math.min(1, Math.max(0, t < 0 ? -g / a : t > 1 ? (b - g) / a : s));
}
/** Distance to the surface of a capsule along `dir`; the direction is copied to `out`. */
function outOf(c: Capsule, p: Vector3, r: number, dir: Vector3, out: Vector3): number {
  const axis = ax.copy(c.b).sub(c.a), l2 = Math.max(1e-8, axis.lengthSq()), t = Math.min(1, Math.max(0, aw.copy(p).sub(c.a).dot(axis) / l2)), R = (c.r ? tube(c.r, t) : c.ra + (c.rb - c.ra) * t) + r;
  aw.addScaledVector(axis, -t); out.copy(dir);
  // only what leads away from the axis counts
  ad.copy(dir).addScaledVector(axis, -dir.dot(axis) / l2);
  const a = Math.max(0.15, ad.lengthSq()), b = aw.dot(ad), h = aw.lengthSq() - R * R;
  return Math.max(0, (-b + Math.sqrt(Math.max(0, b * b - a * h))) / a);
}
const ax = new Vector3(), aw = new Vector3(), ad = new Vector3();
