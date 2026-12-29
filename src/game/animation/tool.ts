import { Matrix4, Quaternion, Vector3 } from 'three';
import type { PropId } from '@/game/combat/types';
import { HELD, heldLength } from '@/game/effects/props/held';
import type { Timing } from './clips';
import { P, type Pose } from './pose';

type Key = readonly [frame: number, x: number, y: number, z: number, ease?: 'in' | 'out' | 'lin'];
interface Swing {
  /** Where the shaft points, seen by somebody who holds it in the right hand: x to the left, y up, z ahead. */
  way(t: Timing): Key[];
  /** Where the leading hand goes from the wind-up until it is back, relative to the neck in metres of a body of 1.75: around head and chest, not through them. */
  hands?(t: Timing): Key[];
  /** The other hand lets go from the first frame to the second one, because the arms would cross, and is then at this place relative to the neck. */
  loose?(t: Timing): readonly [from: number, to: number, x: number, y: number, z: number];
  /** normal of the plane in which it swings, so that head, blade or face look where they go */
  plane: readonly [number, number, number];
  /** share of its length that is to meet the opponent, where the leading hand is at contact, metres ahead of the feet, and how far in front of the middle of the opponent it is to land */
  near: number; hand: number; front?: number;
}
/** Seen from the shoulder: ready to strike. */
const READY = [-0.15, 0.75, 0.64] as const;
/** where the leading hand is then */
const GUARD = [-0.2, -0.03, 0.27] as const;
const SWINGS: Record<string, Swing> = {
  // from behind over the head onto the opponent and on into the ground
  slam: {
    way: (t) => [[0, ...READY], [t.s * 0.4, -0.3, 0.85, -0.43, 'out'], [t.s * 0.72, 0.05, -0.05, -1, 'out'], [t.s * 0.85, 0, 0.74, -0.67], [t.s, 0, 0.5, 0.87, 'in'], [t.s + t.a - 1, 0, -0.8, 0.6, 'out'], [t.s + t.a + t.r * 0.45, 0, -0.77, 0.64], [t.T, ...READY]],
    hands: (t) => [[t.s * 0.4, -0.14, 0.2, 0.2], [t.s * 0.72, -0.05, 0.38, 0], [t.s * 0.86, -0.03, 0.42, 0.2], [t.s, 0, -0.02, 0.5, 'lin'], [t.s + t.a, 0, -0.34, 0.46, 'out'], [t.s + t.a + t.r * 0.45, 0, -0.3, 0.44], [t.s + t.a + t.r * 0.75, -0.1, -0.1, 0.36], [t.T, ...GUARD]],
    plane: [1, 0, 0], near: 0.92, hand: 0.78, front: 0.25,
  },
  // flat from the side of the camera through the opponent
  swing: {
    way: (t) => [[0, ...READY], [t.s * 0.46, -0.45, 0.5, -0.74, 'out'], [t.s * 0.7, -0.8, 0.14, -0.58], [t.s, -0.04, 0.02, 1, 'in'], [t.s + t.a, 0.88, 0.14, 0.45, 'out'], [t.s + t.a + t.r * 0.35, 0.62, 0.6, -0.5], [t.T, ...READY]],
    hands: (t) => [[t.s * 0.46, -0.24, 0.02, 0.2], [t.s * 0.7, -0.3, -0.06, 0.22], [t.s * 0.86, -0.26, -0.1, 0.34], [t.s, -0.02, -0.08, 0.46, 'lin'], [t.s + t.a, 0.2, -0.06, 0.38, 'out'], [t.s + t.a + t.r * 0.35, 0.16, 0.04, 0.37], [t.s + t.a + t.r * 0.7, -0.06, 0.02, 0.35], [t.T, ...GUARD]],
    loose: (t) => [t.s + t.a * 0.5, t.s + t.a + t.r * 0.62, 0.33, -0.2, 0.26],
    plane: [0, 1, 0], near: 0.7, hand: 0.58,
  },
  // back over the shoulder, low past the feet and up in front
  golf: {
    way: (t) => [[0, ...READY], [t.s * 0.46, -0.15, 0.35, -0.92, 'out'], [t.s * 0.7, 0.05, 0.8, -0.6], [t.s * 0.9, -0.5, -0.8, -0.3], [t.s, 0.2, -0.42, 0.86, 'lin'], [t.s + t.a, 0.3, 0.6, 0.74, 'out'], [t.s + t.a + t.r * 0.3, 0.5, 0.8, -0.3], [t.T, ...READY]],
    plane: [-0.8, 0.6, 0], near: 0.92, hand: 0.16,
  },
  slapshot: {
    way: (t) => [[0, ...READY], [t.s * 0.46, -0.2, 0.3, -0.93, 'out'], [t.s * 0.68, 0.1, 0.8, -0.6], [t.s * 0.92, -0.5, -0.84, -0.2], [t.s, -0.3, -0.84, 0.46, 'lin'], [t.s + t.a + 3, 0.05, 0.16, 0.99, 'out'], [t.s + t.a + t.r * 0.45, 0.25, 0.75, 0.6], [t.T, ...READY]],
    plane: [-0.8, 0.6, 0], near: 0, hand: 0.2,
  },
};
/** `face`: the axis of the model that looks where it strikes. `butt`: place of the other hand. `r`: half thickness of the shaft and of the far end. `head`: it strikes with that end, also when the shaft lies against somebody. `wide`: too thick for a fist, so it is held between the palms of both hands; metres from the grip of each to its middle. */
interface Make { face: 'x' | 'z'; butt: number; r: readonly [number, number]; head?: boolean; wide?: number }
const TOOLS: Partial<Record<PropId, Make>> = {
  hammer: { face: 'x', butt: -0.105, r: [0.03, 0.2], head: true }, pretzel: { face: 'z', butt: 0, r: [0.05, 0.06], wide: HELD.pretzel!.position[2] }, barrier: { face: 'z', butt: -0.1, r: [0.035, 0.045] },
  club: { face: 'x', butt: -0.09, r: [0.012, 0.07], head: true }, stick: { face: 'z', butt: 0.3, r: [0.016, 0.03] },
};
const ALONG = [0.3, 0.45, 0.6, 0.72, 0.84, 0.95];
/** Where a head across the shaft can touch: its face, the side towards the hands and, in case it has got that far, its inside. Along the head in half lengths, along the shaft and sideways in radii, half thickness in metres. */
export const BARREL: readonly (readonly [along: number, shaft: number, aside: number, r: number])[] = [
  [1, 0, 0, 0.02], [1, 0.7, 0, 0.02], [1, -0.7, 0, 0.02], [1, 0, 0.7, 0.02], [1, 0, -0.7, 0.02], [0.55, -0.95, 0, 0.02], [0.1, -0.95, 0, 0.02], [-0.4, -0.95, 0, 0.02], [0.55, 0, 0, 0.1], [0, 0, 0, 0.1],
];
/** pictures it takes until something that has been caught is gone after the other one has let go of it */
export const GONE = 5;
/** how large a prop is drawn while it appears in the hand and while it shrinks there again, `pop` 0..1: with a small overshoot */
export const swell = (pop: number) => Math.max(0.001, 1 + 1.7 * (pop - 1) ** 3 + 0.7 * (pop - 1) ** 2);
/** metres ahead of the neck that two fists around a shaft need in front of the chest */
const ROOM = 0.27;
/** metres by which arms and hips can hold a blow back, by which the hands move up the shaft of a hammer for somebody who stands close, and by which whoever swings one stays further away than the fight says */
const BACK = 0.44, SLIDE = 0.14, APART = 0.14;
/** how far something may be pressed into a body before it gives way, in metres: an edge that only slides along it does not count */
const GIVE = 0.025;
/** and how far a blow goes into the cloth before it lies still: whoever is hit moves away in the same picture */
const PRESS = 0.01;

/** half thickness in metres up to which a fist closes around something */
const THIN = 0.02;
/** metres by which the hands that hold something are moved at most when the other one stops it, and how much further back their owner goes when that is not enough */
const PULL = 0.18, RECOIL = 0.12;
/** metres by which a tool slides through the hands at most when it is stopped */
const SLIP = 0.3;

/** metres between two fists on a shaft behind the shoulder */
const CLOSE = 0.1;

const NEVER = [1e9, 1e9, 0, 0, 0] as const;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };
const a = new Vector3(), b = new Vector3(), n = new Vector3(), at = new Vector3(), go = new Vector3(), c = new Vector3(), m = new Matrix4(), q = new Quaternion();
const EASED = { in: (u: number) => u ** 1.6, out: (u: number) => 1 - (1 - u) ** 2, lin: (u: number) => u } as const;
const now: [number, number, number, number] = [0, 0, 0, 0];
/** Place on a way at frame `f`. */
function along(keys: Key[], f: number): typeof now {
  let i = 1; while (i < keys.length - 1 && f > keys[i][0]) i++;
  const p = keys[i - 1], q = keys[i], u = clamp((f - p[0]) / Math.max(1e-3, q[0] - p[0])), e = q[4] ? EASED[q[4]](u) : smooth(u);
  for (let k = 0; k < 4; k++) now[k] = (p[k] as number) + ((q[k] as number) - (p[k] as number)) * e;
  return now;
}
/** Turns one direction into another along the shortest way. */
function arc(out: Vector3, from: Vector3, to: Vector3, u: number): Vector3 {
  const w = Math.acos(clamp(from.dot(to), -1, 1)), s = Math.sin(w);
  if (s < 1e-3) return out.copy(u < 0.5 ? from : to);
  const x = Math.sin((1 - u) * w) / s, y = Math.sin(u * w) / s;
  return out.set(from.x * x + to.x * y, from.y * x + to.y * y, from.z * x + to.z * y).normalize();
}

/** Distance of a ball to the body of the opponent, below 0 when it is inside. */
export type Obstacle = (p: Vector3, r: number) => number;

/**
 * Something long that is swung with both hands. It has a way of its own, the hands follow it. On that way it stops at the opponent:
 * it cannot get through them before they have been knocked out of the way, so a blow lands where it can be seen to land.
 */
export class Tool {
  /** where the shaft points and how the model is turned, in the space of the figure */
  readonly dir = new Vector3(0, 1, 0);
  readonly turn = new Quaternion();
  /** what both fists close around, from the little finger to the index finger, and the way from the grip of the leading hand to that of the other one */
  readonly bar = new Vector3(0, 1, 0);
  readonly mate = new Vector3();
  /** 0..1: the leading hand holds it, and the other one does so too */
  k = 0;
  both = 0;
  length = 0;
  get wide(): boolean { return !!this.tool?.wide; }
  /** from the grip to what strikes: the far end, or the middle of a head that lies across the shaft */
  strikes = 0;
  /** metres by which the hands hold it closer to its head */
  slid = 0;
  /** how much further away from the opponent there would be room for this blow, in metres */
  apart = 0;
  /** place on the stage where it met the opponent in this attack */
  readonly touch = new Vector3();
  touched = false;
  /** `near`: somebody it can meet is there, and which place on it is closest to them on the stage */
  readonly close = new Vector3();
  near = false;
  /** place on the ground where the head has come down, and whether it has just done so */
  private readonly floor = new Vector3();
  private landed = false;
  private fresh = false;
  /** the place that came closest last was close to the ground, not to the opponent */
  private low = false;
  /** half the length and the radius of a head across the shaft (0: there is none), and where its face looks */
  half = 0;
  thick = 0;
  readonly go = new Vector3();
  private keys: Key[] = [];
  private tag = '';
  private swing: Swing | null = null;
  private side: 1 | -1 = 1;
  private tool: Make | null = null;
  prop: PropId | null = null;
  private t: Timing | null = null;
  private hands: Key[] | null = null;
  /** frame its way has got to: behind the attack while somebody is in the way */
  private f = 0;
  private want = 0;
  /** the same for the hands */
  private held = 0;
  /** frame of the attack, and how far the tool is ahead of it */
  private seen = 0;
  private early = 0;
  private stuck = false;
  private from = new Vector3();
  private back = -1;
  private gap = 0;
  /** how far up the hands were when the blow landed */
  private choked = 0;

  /** Starts or continues an attack. `frame` is the frame of the attack, `facing` the direction of the figure; `still`: the picture stands still because the blow has landed. */
  begin(anim: string, prop: PropId | undefined, tag: string, t: Timing, frame: number, facing: 1 | -1, frames: number, still: boolean): boolean {
    const swing = prop ? SWINGS[anim] : undefined, tool = prop ? TOOLS[prop] : undefined;
    if (!swing || !tool || !prop) { this.end(); return false; }
    if (tag !== this.tag || frame < this.seen - 1.5) { this.tag = tag; this.early = 0; this.keys = swing.way(t); this.hands = swing.hands?.(t) ?? null; this.f = this.held = frame; this.stuck = this.touched = this.landed = this.fresh = false; this.back = -1; this.gap = this.slid = 0; }
    this.swing = swing; this.tool = tool; this.prop = prop; this.t = t; this.side = facing; this.length = this.strikes = heldLength(prop) - this.slid; this.half = this.thick = 0;
    const { head, scale, position } = HELD[prop]!; if (head) { this.strikes = position[1] + head[0] * scale - this.slid; this.half = head[1] * scale; this.thick = head[2] * scale; }
    // a blow that has landed goes the last bit until it touches, although the picture stands still; afterwards the clock catches up with it
    this.seen = frame; this.early = still && !this.touched ? Math.min(3, this.early + frames * 0.75) : Math.max(0, this.early - (still ? 0 : frames));
    this.want = frame += this.early;
    this.k = smooth(frame / 4) * (1 - smooth((frame - t.T + 7) / 6));
    if (this.back >= 0) this.retreat(); else this.aim(this.stuck ? this.f : Math.min(frame, this.f + 3 * frames));
    return true;
  }
  end() { this.k = this.both = this.apart = this.recoil = 0; this.tag = ''; this.swing = null; this.touched = this.near = this.caught = false; }

  // ---------------------------------------------------------------- in the hand of somebody who counters
  /** the raised hand of a counter has hold of it */
  caught = false;
  /** that hand has not begun to open yet */
  get kept(): boolean { return this.caught && this.firm === 1; }
  /** half thickness of its shaft */
  get radius(): number { return this.tool!.r[0]; }
  /** a head lies against the palm and so does a thick pole, a thin shaft lies in the fist */
  get flat(): boolean { return this.thick > 0 || this.tool!.r[0] > THIN; }
  /** which way it moves where the hand meets it, and where it points there, on the stage */
  readonly coming = new Vector3();
  readonly lies = new Vector3();
  /** the frame of its way at which the hand meets it, and the way from the grip to the place where it does, in the space of the figure */
  private meets = 0;
  private readonly arm = new Vector3();
  private readonly shaft = new Vector3();
  private since = 0;
  private firm = 0;
  /** where the leading hand was, and by how much both have been pulled away from there since */
  private readonly hold = new Vector3();
  private readonly pull = new Vector3();
  private readonly over = new Quaternion();
  recoil = 0;
  /** 0..1: how close the blow is */
  get due(): number { return this.k > 0 && this.t ? smooth((this.want - this.t.s + 7) / 6) : 0; }

  /**
   * Looks for the place where the hand of a counter meets it: as close as possible to `wait`, no more than `most` metres from the `shoulder` and not right in front of it, and
   * before it gets into the trunk `foe` or hides the `face`. Leaves how it lies there and returns that place in `out`.
   */
  offer(grip: Vector3, place: Matrix4, shoulder: Vector3, wait: Vector3, most: number, foe: Obstacle, face: Vector3, out: Vector3): Vector3 {
    const t = this.t!, { thick, half, strikes, length } = this, r = thick > 0 ? 0 : this.flat ? this.tool!.r[0] : 0; let least = Infinity;
    const from = Math.max(Math.min(this.f, t.s), t.s * 0.85), to = t.s + t.a + (thick > 0 ? 0 : t.r * 0.15), ahead = new Vector3().copy(wait).sub(shoulder).normalize();
    for (let i = 0; i <= 16; i++) {
      const f = from + ((to - from) * i) / 16; let deep = Math.max(0, GIVE - this.depth(f, grip, place, foe));
      // the hand is under the face of a hammer, and beside the hand its far side comes down past chest and head
      if (thick > 0) deep = Math.max(deep, GIVE - this.beside(grip, place, foe));
      b.copy(this.dir).transformDirection(place); go.copy(this.go).transformDirection(place);
      // and a hammer whose head is lower than the hands that swing it has got past the arm that is to stop it
      const low = thick > 0 ? 2 * Math.max(0, 0.2 - b.y) : 0;
      // what sticks out behind the hand must not lie between a face and the camera beside the stage
      const veil = thick > 0 || grip.z + b.z * length < face.z - 0.1 ? 0 : 3 * Math.max(0, 0.2 + this.tool!.r[1] - Math.hypot(grip.x + b.x * length - face.x, grip.y + b.y * length - face.y));
      // the face of a head, or any place on a shaft that is clear of the hands which hold it
      for (let u = thick > 0 ? 1 : 0.4; u <= 1; u += 0.05) {
        c.copy(grip).addScaledVector(b, thick > 0 ? strikes : u * length).addScaledVector(go, thick > 0 ? half : r);
        const far = c.distanceTo(shoulder), cost = c.distanceTo(wait) + 0.3 * (1 - u) * length + 4 * Math.max(0, far - most, most * 0.62 - far, most * 0.2 - n.copy(c).sub(shoulder).dot(ahead)) + 15 * deep + low + veil;
        if (cost < least) { least = cost; this.meets = f; out.copy(c); this.coming.copy(go); this.lies.copy(b); }
      }
    }
    this.shaft.copy(this.lies).applyQuaternion(q.setFromRotationMatrix(place).invert());
    a.copy(out).sub(grip); this.arm.copy(a).applyQuaternion(q.setFromRotationMatrix(place).invert());
    // the arm is not long enough: then whoever swings it is pulled along
    const far = out.distanceTo(shoulder); if (far > most || far < most * 0.62) out.sub(shoulder).setLength(clamp(far, most * 0.62, most)).add(shoulder);
    this.aim(this.f);
    return out;
  }
  /** Distance of the far side of a head, or of what comes out behind the hand that has caught a shaft, to a body. */
  beside(grip: Vector3, place: Matrix4, foe: Obstacle): number {
    b.copy(this.dir).transformDirection(place); go.copy(this.go).transformDirection(place); let least = 1;
    if (this.thick === 0) { for (const u of [0.7, 0.8, 0.9, 1]) least = Math.min(least, foe(a.copy(grip).addScaledVector(b, u * this.length), this.tool!.r[u > 0.8 ? 1 : 0])); return least; }
    for (const u of [1, 0.5, 0, -0.5]) least = Math.min(least, foe(a.copy(grip).addScaledVector(b, this.strikes + this.thick - 0.02).addScaledVector(go, u * this.half), 0.02));
    return least;
  }
  /** The hand has closed around it: from now on it goes where that hand goes. `p` is how whoever swings it was drawn last. */
  seized(p: Pose) {
    const main = this.side < 0 ? P.lhX : P.rhX; this.hold.set(p[main], p[main + 1], p[main + 2]);
    this.caught = true; this.firm = 1; this.since = 0; this.pull.set(0, 0, 0); this.over.identity();
  }
  /** Keeps both hands on it as long as the other one holds it (`k`). It is put away as soon as that hand begins to open, and has its own way until it is gone: it must not hang on hands that go down. */
  carry(p: Pose, scale: number, k: number, frames: number) {
    this.firm = k < 1 || this.firm < 1 ? Math.max(0, this.firm - frames / GONE) : 1; this.since += frames;
    this.k = smooth(this.firm); this.both = Math.min(this.both, this.k); this.follow();
    const main = this.side < 0 ? P.lhX : P.rhX, other = this.side < 0 ? P.rhX : P.lhX;
    for (let i = 0; i < 3; i++) {
      p[main + i] += (this.hold.getComponent(i) + this.pull.getComponent(i) / scale - p[main + i]) * this.k;
      p[other + i] += (p[main + i] + this.mate.getComponent(i) / scale - p[other + i]) * this.both;
    }
  }
  private follow() {
    const u = smooth(this.since / 4); this.aim(this.f + (this.meets - this.f) * u); q.identity().slerp(this.over, u);
    for (const v of [this.dir, this.go, this.bar, this.mate]) v.applyQuaternion(q); this.turn.premultiply(q);
  }
  /** The hands are in place, the leading one at `grip`: turns it to where the other one holds it, `at`, and moves them by what is missing. */
  yield(p: Pose, scale: number, grip: Vector3, place: Matrix4, at: Vector3) {
    a.copy(at).sub(grip).applyQuaternion(q.setFromRotationMatrix(place).invert());
    const l = a.length(), miss = (l - this.arm.length()) * smooth(this.since / 4); if (l < 1e-3) return;
    // arms only go so far: the rest of the way it slides through both hands, and the whole body goes back
    const slip = clamp(-miss, -this.slid, Math.max(0, SLIP - this.slid)) * 0.3; this.slid += slip; this.strikes -= slip; this.length -= slip; this.arm.addScaledVector(this.shaft, -slip);
    this.recoil = clamp(this.recoil + clamp(-miss - 0.01, -0.02, 0.05) * 0.2, 0, RECOIL);
    b.copy(this.pull); this.pull.addScaledVector(a.divideScalar(l), miss * 0.6).clampLength(0, PULL); b.sub(this.pull).multiplyScalar(-1 / scale);
    for (const h of [P.lhX, P.rhX]) for (let i = 0; i < 3; i++) p[h + i] += b.getComponent(i) * this.k;
    this.over.setFromUnitVectors(b.copy(this.arm).normalize(), a); this.follow();
  }

  /** Place on the stage where the head has hit the ground since the last question. */
  thud(): Vector3 | null { if (!this.fresh) return null; this.fresh = false; return this.floor; }

  /** Brings both hands to the shaft. `room` is the distance to the opponent when it lands, null when there is nobody; `back`: how much further away the figure stands already. */
  lead(p: Pose, scale: number, room: number | null, frames: number, back = 0) {
    const { swing: s, tool, t } = this;
    if (!s || !tool || !t) return;
    // whoever stands close gets a shorter blow: arms and hips stay back
    const w = smooth((this.want - t.s + 8) / 7) * (1 - smooth((this.want - t.s - t.a - 5) / 8)), c = this.keys.find((k) => k[0] >= t.s)!;
    // a head across the shaft lands on its face while the shaft still points up steeply, everything else with the shaft
    const far = this.thick > 0 ? (this.strikes + this.slid) * 0.57 + this.half * 0.82 : this.length * s.near * Math.max(0.3, c[3]), short = room !== null && s.near > 0 ? room - (s.front ?? 0) - far - s.hand * scale : 0;
    // the hands move up the shaft while it is lifted. After the blow they slide back along it while the head goes on to the ground, or when a guard has thrown it back
    const was = this.slid; if (this.want < t.s) this.choked = clamp((-BACK * 0.9 - short) / 0.57, 0, SLIDE) * smooth((this.want - 2) / 9);
    const up = this.thick > 0 ? this.choked * (1 - smooth(this.back >= 0 ? (this.want - this.back) / 9 : (this.f - t.s - 0.3) / (t.a - 1))) : 0;
    this.slid += clamp(up - was, -0.05 * frames, 0.05 * frames); this.strikes -= this.slid - was; this.length -= this.slid - was;
    const miss = short + this.slid * 0.57;
    this.apart = this.thick > 0 ? clamp(-BACK - miss, 0, APART) * smooth((this.want - 4) / 9) * (1 - smooth((this.want - t.s - t.a - 2) / 9)) : 0;
    this.gap += (clamp(miss + back, -0.6, 0.2) - this.gap) * Math.min(1, 0.35 * Math.max(frames, 0.2));
    const main = this.side < 0 ? P.lhX : P.rhX, other = this.side < 0 ? P.rhX : P.lhX, d = (this.gap * w) / scale;
    if (this.hands) {
      // hands wait for a tool that is stuck, but they do not go back for it: it would come free, get stuck again, and so on
      this.held = Math.max(this.held, this.stuck ? this.f : this.want);
      const [, x, y, z] = along(this.hands, this.held), u = smooth((this.want - t.s * 0.25) / (t.s * 0.3)) * (1 - smooth((this.want - t.T + 9) / 8));
      p[main] += (x * this.side - p[main]) * u; p[main + 1] += (y - p[main + 1]) * u; p[main + 2] += (z - p[main + 2]) * u;
    }
    p[P.hipZ] += d * 0.35;
    // the hands come back as far as the chest lets them
    const ahead = p[main + 2]; p[main + 2] = Math.min(ahead, Math.max(ROOM, ahead + d * 0.65)); if (d > 0) p[main + 2] = ahead + d * 0.65;
    // hands on both sides of it do not cross
    const [from, to, ...free] = (tool.wide ? undefined : s.loose?.(t)) ?? NEVER, open = smooth((this.want - from) / 4) * (1 - smooth((this.want - to) / 6));
    for (let i = 0; i < 3; i++) p[other + i] += (mix(p[main + i] + this.mate.getComponent(i) / scale, free[i] * (i ? 1 : this.side), open) - p[other + i]) * this.k;
    this.both = this.k * (1 - open);
  }

  private turnBack(deep: number, grip: Vector3, place: Matrix4, foe: Obstacle | null): number {
    const f = this.f, least = Math.max(f - 3, this.t!.s * 0.85); let free = f;
    while (free > least && deep < -GIVE) { free = Math.max(least, free - 0.34); deep = this.depth(free, grip, place, foe); }
    if (deep >= -GIVE) { let step = Math.min(f, free + 0.34) - free; for (let i = 0; i < 4; i++) { step /= 2; if (this.depth(free + step, grip, place, foe) >= -GIVE) free += step; } this.f = free; }
    return this.depth(this.f, grip, place, foe);
  }
  /** The hands have followed the shaft to where it was stopped, and the grip with them: what has got into somebody by that turns back. */
  settle(grip: Vector3, place: Matrix4, foe: Obstacle | null) {
    if (!this.t || !this.tool || this.back >= 0 || !(this.touched || this.landed)) return;
    const deep = this.depth(this.f, grip, place, foe);
    if (deep < -GIVE) { this.turnBack(deep, grip, place, foe); this.aim(this.f); }
  }

  /** The hands are in place: `grip` is where the leading one is on the stage, `place` leads from the figure to the stage, `neck` is that of the opponent. */
  meet(grip: Vector3, place: Matrix4, frames: number, foe: Obstacle | null, neck: Vector3) {
    const { t, tool, want } = this;
    if (!t || !tool) return;
    const to = Math.min(want, this.f + 3 * frames);
    if (this.back >= 0) { this.retreat(); return; }
    // a head that has not been stopped by anybody ends on the ground
    const ground = this.thick > 0 && want > t.s, watch = ground || (!!foe && want > t.s - 5);
    this.stuck = false; this.near = false;
    let deep = watch ? this.depth(this.f, grip, place, foe) : 1;
    // the hands have gone on while the tool lay against somebody: it stays where it is and turns in them
    if (watch && deep < -GIVE && (this.touched || this.landed)) deep = this.turnBack(deep, grip, place, foe);
    // distances are only known close to a body; from further away the place next to the neck counts
    const note = (d: number) => {
      if (!foe) return;
      if (d < 0.11 || this.thick > 0) this.close.copy(at); else this.close.copy(grip).addScaledVector(b, clamp(a.copy(neck).sub(grip).dot(b) / this.length, tool.head ? 0.95 : 0.3, 0.95) * this.length);
    };
    if (watch) { this.near = !!foe; note(deep); }
    while (this.f < to - 1e-3) {
      // the face of a hammer has a longer way than its shaft
      const next = Math.min(to, this.f + (this.thick > 0 && watch ? 0.17 : 0.34));
      if (watch) {
        const d = this.depth(next, grip, place, foe), least = this.low ? 0 : -PRESS;
        note(d);
        if (d < least && d < deep) {
          this.stuck = true;
          // in a third of a frame a hammer covers the length of a forearm: the last bit in smaller steps, until it lies against them
          if (deep > least) for (let i = 0, step = (next - this.f) / 2; i < 5; i++, step /= 2) if (this.depth(this.f + step, grip, place, foe) > least) this.f += step;
          this.depth(next, grip, place, foe);
          if (this.low) { if (!this.landed) { this.landed = this.fresh = true; this.floor.copy(at); } } else if (!this.touched) { this.touched = true; this.touch.copy(at); }
          break;
        }
        deep = d;
      }
      this.f = next;
    }
    this.aim(this.f);
    // a guard throws it back, from the ground it is lifted
    if (this.stuck && want > t.s + t.a + (this.landed ? t.r * 0.45 : 4)) { this.back = want; this.from.copy(this.dir); }
  }

  /** Back to the shoulder by the shortest way, not through whoever stopped it. */
  private retreat() {
    const T = this.t!.T, u = smooth((this.want - this.back) / Math.max(1, T - this.back));
    this.aim(T); a.copy(this.dir); arc(this.dir, this.from, a, u); this.pose();
  }

  /** How far it is from the opponent when it has got to frame `f`; `at` is then the place that comes closest. */
  private depth(f: number, grip: Vector3, place: Matrix4, foe: Obstacle | null): number {
    this.aim(f); b.copy(this.dir).transformDirection(place);
    // the middle of everything that touches: a long pole meets a body across its whole width, not with its end
    this.low = false; let least = 1, best = 0, sum = 0, share = 0, end = 1; const { r, head } = this.tool!, { thick, half, strikes } = this;
    if (foe) for (const s of ALONG) {
      if (thick > 0 && s * this.length > strikes - thick) break;
      const d = foe(a.copy(grip).addScaledVector(b, s * this.length), s > 0.8 ? r[1] : r[0]);
      if (d < least) { least = d; best = s; }
      if (d < 0.02) { const w = 0.03 - d; sum += w; share += w * s; }
      if (s > 0.8) end = Math.min(end, d);
    }
    if (thick > 0) {
      go.copy(this.go).transformDirection(place); n.crossVectors(b, go); at.copy(grip).addScaledVector(b, strikes).addScaledVector(go, half);
      for (const [u, v, w, r] of BARREL) {
        a.copy(grip).addScaledVector(b, strikes + v * thick).addScaledVector(go, u * half).addScaledVector(n, w * thick); c.copy(a);
        const up = c.y - r, d = foe ? Math.min(up, foe(a, r)) : up; if (d < least) { least = d; at.copy(c); this.low = d === up; }
      }
      return least;
    }
    at.copy(grip).addScaledVector(b, (head && end < 0.11 ? 0.95 : sum > 0 ? share / sum : best) * this.length);
    return least;
  }

  private aim(f: number) {
    const { keys } = this; let i = 1; while (i < keys.length - 1 && f > keys[i][0]) i++;
    const p = keys[i - 1], q = keys[i], u = clamp((f - p[0]) / Math.max(1e-3, q[0] - p[0])), e = q[4] ? EASED[q[4]](u) : smooth(u);
    arc(this.dir, a.set(p[1], p[2], p[3]).normalize(), b.set(q[1], q[2], q[3]).normalize(), e);
    if (this.side < 0) this.dir.x *= -1;
    this.pose();
  }
  /** Turns the model so that its striking side looks along the way it takes. */
  private pose() {
    const { dir, swing, tool, side } = this, pl = swing!.plane;
    this.bar.copy(dir);
    // the hand that holds it further down slides towards the other one while it swings behind the shoulder: that arm would have to go through the other hand
    const { butt } = tool!; this.mate.copy(dir).multiplyScalar(butt > CLOSE ? mix(CLOSE, butt, smooth(dir.z + 0.5)) : butt);
    // mirrored on the other side: the normal of a mirrored turn changes the signs of the other two parts
    n.set(pl[0], pl[1] * side, pl[2] * side).multiplyScalar(1);
    const to = b.crossVectors(n, dir);
    if (to.lengthSq() < 1e-4) return;
    this.go.copy(to.normalize());
    // the leading hand pushes from behind, the other one lies on the side that goes ahead
    if (tool!.wide) { this.bar.crossVectors(dir, this.go).multiplyScalar(side); this.mate.copy(this.go).multiplyScalar(2 * tool!.wide); }
    if (tool!.face === 'x') m.makeBasis(to, dir, a.crossVectors(to, dir)); else m.makeBasis(a.crossVectors(dir, to), dir, to);
    this.turn.setFromRotationMatrix(m);
  }
}
