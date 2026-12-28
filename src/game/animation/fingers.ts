import { type Bone, Matrix4, Quaternion, Vector3 } from 'three';
import { type Joints, type Side, SIDES } from './joints';
import type { Pose } from './pose';

const D = Math.PI / 180;
export const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;
export const DIGITS = [...FINGERS, 'thumb'] as const;
export type Digit = (typeof DIGITS)[number];
type Turn = readonly number[];
type Spot = readonly number[];

/**
 * What a model tells about its hands (characters/hands.ts), on the bone `hand`. Rotations are x, y, z, w and always those of the left hand, places are
 * metres from the wrist as the unposed figure sees them.
 */
export interface HandRest {
  /** turns the axes of the hand (x along it, y out of its back, z towards the thumb) into those of the unposed figure */
  frame: Turn;
  /** how the three bones of every finger lie in the modelled hand, seen in those axes */
  turn: Record<Digit, readonly [Turn, Turn, Turn]>;
  /** where and about what the side of the little finger folds in when the palm gets hollow; the axis is that of the left hand */
  cup: { at: Spot; axis: Spot };
  /** middle of the closed fist and half its thickness, middle of something round that is held, half the thickness of the open hand */
  fist: { c: Spot; r: number }; hold: Spot; flat: number;
  /** length of the last bone of every finger up to its tip */
  tip: Record<Digit, number>;
  /** metres for a millimetre of the modelled hand, for the thickness of its fingers */
  size: number;
}

/**
 * How the fingers of a hand are bent, in degrees. Four numbers for each finger from the index to the little one: spread towards the thumb, bend of the
 * knuckle, the middle and the end joint. Then the thumb: away from the hand, down in front of the palm, turned about itself, its two joints. Last the
 * hollow of the palm.
 */
export type Grasp = readonly number[];
export const GRASP = 22;
const THUMB = 16, CUP = 21;

/** Found with tools/characters/hands: fingers that touch each other or a thing do so without going into it. */
export const SHAPES = {
  /** nobody uses it: bent more and more from the index to the little finger */
  loose: [4, 20, 27, 12, 0, 27, 34, 17, -3, 33, 38, 19, -7, 36, 38, 18, 24, 28, 60, 12, 16, 7],
  /** loosely closed, with room for a pencil: the thumb rests on the side of the index finger */
  soft: [5.7, 44.9, 96.5, 56.4, 1.4, 64, 88.5, 46, -5.1, 69.3, 89.7, 46, -8.1, 72.1, 88.6, 42, 30.7, 26.8, 64.1, 29.9, 35.4, 12],
  fist: [1.9, 76.6, 108.8, 75.2, -3.4, 79.7, 110, 74.6, -9, 76.3, 109.5, 73.5, -3.7, 98, 109.6, 62.6, 24.4, 45.6, 102.4, 21.2, 82, 15],
  point: [2, 8, 14, 7, -3.4, 79.7, 110, 74.6, -9, 76.3, 109.5, 73.5, -3.7, 98, 109.6, 62.6, 15.3, 14, 40.9, 40.6, 78.4, 15],
  flat: [4, 5, 8, 3, 0, 6, 9, 4, -3.5, 6, 9, 4, -9, 5, 10, 5, 22, 20, 62, 8, 4, 3],
  fan: [14, 2, 10, 4, 1, 2, 8, 4, -11, 3, 10, 4, -25, 4, 13, 5, 46, 20, 72, 4, 2, 0],
  /** around a handle of 38 millimetres */
  grip: [3, 30.3, 88.3, 39.6, 0, 45.4, 87.9, 45.5, -3, 29.1, 94.8, 50.5, -7, 20.7, 82.2, 50.2, 35.5, 27.6, 61.1, 40.7, 55.5, 14],
  /** the tips of thumb and index finger meet */
  pinch: [4, 48.9, 49.6, 22.6, 0, 34, 34, 16, -5, 28, 30, 14, -13, 22, 28, 14, 24, 39.8, 64.8, 21.5, 23.7, 9],
} as const satisfies Record<string, Grasp>;

/** Which way the nails look, seen along the fingers: only needed for a skeleton that does not bring its own hands. */
const NAILS: Record<Digit, number> = { index: 7, middle: 3, ring: 2.5, pinky: -4, thumb: 74 };
/** Up to here a closing hand is only relaxed, below it opens; from there on it is loosely closed and only a real fist is tight. */
const EASY = 0.3, SOFT = 0.75;
/** How fast a finger follows, per second: when it bends and when it stretches. The little finger closes first and the thumb last, over the others; it leaves first, too. */
const PACE: Record<Digit, readonly [bend: number, stretch: number]> = { index: [27, 25], middle: [29, 22], ring: [31, 20], pinky: [33, 18], thumb: [19, 34] };
/** How much of a joint of a finger that nobody holds still moves by itself, in degrees, and how far it swings when the hand is moved, in degrees for a metre a second. */
const IDLE = 2.1, DRAG = 5, SWING = 13;
/** Shares in which knuckle, middle and end joint take part in that. */
const ALONG = [0.7, 1, 0.55] as const;
/** What a bent wrist does to relaxed fingers through their sinews, as shares of its angle: bent back it bends them, bent down it stretches them. */
const SINEW = { back: 0.3, down: 0.2 };

/** Parts of the fingers, all of which the thumb can run into, and its own: half their thickness at both ends and how far their middle lies below the bone there, in millimetres. */
const THICK = {
  index: [[15, 10.7, 1.1, 3.3], [10.4, 9.5, 5.1, 4.7], [9.2, 6.7, 3.7, 2.4]], middle: [[14.3, 10.2, 1.2, 3.9], [10.4, 9.1, 4.3, 4.2], [8.7, 6.8, 3.4, 1.2]], ring: [[13.5, 9.5, 1.6, 2.8], [9.6, 8.3, 3.5, 3.9], [8.3, 6.4, 2.8, -0.2]],
  pinky: [[10.1, 7.8, -1, 2.2], [7.3, 6.5, 3.7, 2.3], [6.4, 4.1, 1.6, -2]],
  thumb: [null, [12.6, 10.2, 0, -1.5], [10.4, 7.4, -1.4, 0.6]],
} as const;
/** Millimetres of flesh that give way before the thumb does, and how the thumb lifts while the index finger passes below it. */
const GIVE = 1.2, LIFT = [12, 16, 0, -20, -50] as const;

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const clamp1 = (x: number) => Math.min(1, Math.max(0, x));
/** The right hand is the left one in a mirror. */
const flip = (q: Quaternion): Quaternion => q.set(q.x, -q.y, -q.z, q.w);
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), IDENTITY = new Quaternion();
const qa = new Quaternion(), qb = new Quaternion(), qc = new Quaternion(), qd = new Quaternion(), base = new Quaternion(), m = new Matrix4();
/** Direction of a bone that is spread by `splay` and bent by `flex`, rolled about itself. */
const aim = (out: Quaternion, splay: number, flex: number, roll: number) => out.setFromAxisAngle(Y, -splay * D).multiply(qd.setFromAxisAngle(Z, -flex * D)).multiply(qd.setFromAxisAngle(X, roll * D));

/** The hand a pose asks for. `o` is the first channel of the arm, `x` that of the shapes of the hand. */
export function graspOf(out: Float32Array, p: Pose, o: number, x: number): void {
  const fist = p[o + 6], wrist = p[o + 5], closed = clamp1((fist - EASY) / (1 - EASY)), point = clamp1(fist - 1), free = 1 - clamp1(fist / EASY);
  // whoever pushes with the palm stretches the fingers
  const flat = Math.max(clamp1(p[x + 1]), free * (0.42 + 0.58 * smooth((-wrist - 20) / 35))), fan = clamp1(p[x + 2]), pinch = clamp1(p[x + 3]), grip = clamp1(p[x + 4]);
  // the fingers go ahead, the thumb lies down on them
  const half = clamp1((fist - EASY) / (SOFT - EASY)), tight = clamp1((fist - SOFT) / (0.97 - SOFT)), four = smooth(half * 1.12), one = smooth(half * 1.25 - 0.25), { loose, soft, fist: F, point: O, flat: L, fan: A, pinch: N, grip: G } = SHAPES;
  for (let i = 0; i < GRASP; i++) {
    let v = loose[i] + (soft[i] - loose[i]) * (i >= THUMB && i < CUP ? one : four);
    v += (F[i] - v) * smooth(i >= THUMB && i < CUP ? tight * 1.25 - 0.25 : tight * 1.15);
    v += (O[i] - v) * point; v += (L[i] - v) * flat; v += (A[i] - v) * fan; v += (N[i] - v) * pinch; v += (G[i] - v) * grip;
    out[i] = v;
  }
  // sinews that run over the wrist
  const slack = (1 - closed) * (1 - Math.max(flat * 0.7, fan, pinch, grip));
  if (slack <= 0) return;
  const by = (wrist < 0 ? -wrist * SINEW.back : -wrist * SINEW.down) * slack;
  for (let f = 0; f < 4; f++) { out[f * 4 + 1] += by * 0.45; out[f * 4 + 2] = Math.max(4, out[f * 4 + 2] + by); out[f * 4 + 3] = Math.max(2, out[f * 4 + 3] + by * 0.4); }
}

interface Finger {
  name: Digit; at: number;
  bones: Bone[]; halves: { bone: Bone; k: number }[];
  /** inverse of how each bone lies in the modelled hand */
  lie: Quaternion[];
  /** share of the hollow of the palm this finger takes part in, and the first joint seen from the middle of that turn */
  hollow: number; root: Vector3;
  /** the first joint in the axes of the hand, the lengths of the bones, and the parts as rounded bodies */
  from: Vector3; length: number[]; parts: (Part | null)[];
}
interface Part { a: Vector3; b: Vector3; ra: number; rb: number }
interface HandState {
  s: Side; rest: HandRest; frame: Quaternion; back: Quaternion; fingers: Finger[]; palm: Bone | null; cupAt: Vector3; cupAxis: Vector3; /** `cupAt` in the axes of the hand */ pivot: Vector3;
  now: Float32Array; want: Float32Array; kept: Float32Array; bias: Float32Array; shown: Float32Array;
  known: boolean; keptKnown: boolean; phase: number;
  /** place of the palm in the last picture and how fast the hand moves towards its palm, in metres a second */
  was: Vector3; drag: number; keptWas: Vector3; keptDrag: number;
}

/** All joints of both hands. Every finger moves by itself: it follows what the pose or a touch asks for in its own time and is never quite still. */
export class Fingers {
  private j: Joints;
  private hands = {} as Record<Side, HandState>;
  private time = 0;
  private keptTime = 0;
  /** hands that touch something, how much, and what their fingers do there; set before every picture */
  readonly touch: Record<Side, { k: number; grasp: ArrayLike<number> }> = { l: { k: 0, grasp: SHAPES.loose }, r: { k: 0, grasp: SHAPES.loose } };

  constructor(j: Joints) {
    this.j = j;
    for (const s of SIDES) this.hands[s] = this.hand(s);
  }

  private hand(s: Side): HandState {
    const { j } = this, rest = (j.bones.get(`hand_${s}`)!.userData.rest as HandRest | undefined) ?? restOf(j, s), frame = new Quaternion().fromArray(rest.frame as number[]), back = frame.clone().invert();
    const cupAt = new Vector3().fromArray(rest.cup.at as number[]), wrist = j.rest.get(`hand_${s}`)!, pivot = cupAt.clone(); if (s === 'r') pivot.x = -pivot.x; pivot.applyQuaternion(back);
    const fingers = DIGITS.map((name, i): Finger => {
      const own = (n: string) => j.bones.get(`${name}_${n}_${s}`), halves = ([['h1', 0], ['h2', 1], ['h3', 2]] as const).flatMap(([n, k]) => { const bone = own(n); return bone ? [{ bone, k }] : []; });
      const bones = [1, 2, 3].map((k) => own(`0${k}`)!), from = bones[0].position.clone(), thick: readonly (readonly number[] | null)[] = THICK[name];
      if (s === 'r') from.x = -from.x;
      from.applyQuaternion(back);
      return { name, at: i * 4, bones, halves, from, length: [bones[1].position.length(), bones[2].position.length(), rest.tip[name]], parts: thick.map((t) => t && { a: new Vector3(), b: new Vector3(), ra: t[0] * rest.size, rb: t[1] * rest.size }), lie: rest.turn[name].map((t) => new Quaternion().fromArray(t as number[]).invert()), hollow: name === 'pinky' ? 1 : name === 'ring' ? 0.5 : 0, root: j.rest.get(`${name}_01_${s}`)!.clone().sub(wrist).sub(cupAt) };
    });
    const a = () => new Float32Array(GRASP);
    return { s, rest, frame, back, fingers, palm: j.bones.get(`palm_h_${s}`) ?? null, cupAt, cupAxis: new Vector3().fromArray(rest.cup.axis as number[]), pivot, now: a(), want: a(), kept: a(), bias: a(), shown: a(), known: false, keptKnown: false, phase: s === 'l' ? 0 : 41.7, was: new Vector3(), drag: 0, keptWas: new Vector3(), keptDrag: 0 };
  }

  rest(s: Side): HandRest { return this.hands[s].rest; }
  /** An axis of the unposed hand in the space of the figure: `along` it, out of its `back`, towards its `thumb`. */
  axis(s: Side, which: 'along' | 'back' | 'thumb'): Vector3 {
    const v = (which === 'along' ? X : which === 'back' ? Y : Z).clone().applyQuaternion(this.hands[s].frame);
    if (s === 'r') v.x = -v.x;
    return v;
  }

  /** Nobody holds both hands alike, and no two people do it the same way: small differences that go away when the hand closes. */
  vary(seed: number): void {
    let x = (seed * 2654435761) >>> 0 || 1;
    const next = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296 - 0.5; };
    for (const s of SIDES) {
      const { bias } = this.hands[s], all = next() * 9;
      for (let f = 0; f < 4; f++) { bias[f * 4] = next() * 3; bias[f * 4 + 1] = all * 0.6 + next() * 8; bias[f * 4 + 2] = all + next() * 11; bias[f * 4 + 3] = bias[f * 4 + 2] * 0.45; }
      bias[THUMB] = next() * 8; bias[THUMB + 1] = next() * 7; bias[THUMB + 2] = next() * 6; bias[THUMB + 3] = next() * 8; bias[THUMB + 4] = next() * 12;
      this.hands[s].phase = 20 * (next() + 0.5) + (s === 'l' ? 0 : 41.7);
    }
  }

  settle(): void { this.hands.l.known = this.hands.r.known = false; this.time = 0; }
  keep(): void { this.keptTime = this.time; for (const h of [this.hands.l, this.hands.r]) { h.kept.set(h.now); h.keptKnown = h.known; h.keptWas.copy(h.was); h.keptDrag = h.drag; } }
  back(): void { this.time = this.keptTime; for (const h of [this.hands.l, this.hands.r]) { h.now.set(h.kept); h.known = h.keptKnown; h.was.copy(h.keptWas); h.drag = h.keptDrag; } }
  /** Call once for every picture, before the hands. */
  tick(dt: number): void { this.time += dt; }

  /** `turn` and `palm`: where the hand is in the space of the figure. */
  write(s: Side, p: Pose, o: number, x: number, turn: Quaternion, palm: Vector3, scale: number, dt: number): void {
    const h = this.hands[s], { now, want } = h, touch = this.touch[s], live = dt > 0 && h.known;
    graspOf(want, p, o, x);
    const free = (1 - clamp1((p[o + 6] - EASY) / 0.5)) * (1 - Math.max(clamp1(p[x + 1]) * 0.6, clamp1(p[x + 3]), clamp1(p[x + 4]))), easy = free * (1 - touch.k);
    if (touch.k > 0) for (let i = 0; i < GRASP; i++) want[i] += (touch.grasp[i] - want[i]) * touch.k;
    if (easy > 0) for (let i = 0; i < CUP; i++) want[i] += h.bias[i] * easy;
    if (dt > 0) {
      // a hand that is swung leaves its fingers behind
      const v = live ? h.was.sub(palm).dot(vb.copy(this.axis(s, 'back')).applyQuaternion(turn)) / (dt * scale) : 0;
      h.drag += (Math.max(-SWING, Math.min(SWING, v * DRAG)) - h.drag) * (1 - Math.exp(-14 * dt)); h.was.copy(palm);
      const t = this.time + h.phase, move = 0.35 + 0.65 * free;
      for (let f = 0; f < 5; f++) {
        const n = (Math.sin(t * (0.83 + f * 0.11) + f * 1.9) + 0.6 * Math.sin(t * (1.73 - f * 0.13) + f * 4.1)) * IDLE * move * (1 - 0.55 * touch.k) - h.drag * easy;
        if (f < 4) for (let k = 0; k < 3; k++) want[f * 4 + 1 + k] += n * ALONG[k]; else { want[THUMB + 1] += n * 0.35; want[THUMB + 3] += n * 0.6; want[THUMB + 4] += n * 0.8; }
      }
    }
    if (!live) now.set(want);
    else for (const f of h.fingers) {
      const i = f.at, thumb = f.name === 'thumb', bends = thumb ? want[i + 3] + want[i + 4] > now[i + 3] + now[i + 4] : want[i + 1] + want[i + 2] > now[i + 1] + now[i + 2], k = 1 - Math.exp(-PACE[f.name][bends ? 0 : 1] * dt);
      for (let n = i; n < i + (thumb ? 5 : 4); n++) now[n] += (want[n] - now[n]) * k;
      if (f.name === 'pinky') now[CUP] += (want[CUP] - now[CUP]) * k;
    }
    h.known = true;
    h.shown.set(now); this.makeWay(h, h.shown);
    this.bend(h);
  }

  /** The parts of a finger for the given angles, in the axes of the hand. */
  private lay(h: HandState, f: Finger, g: Float32Array): void {
    const { size } = h.rest, i = f.at, thumb = f.name === 'thumb', want = aim(qa, g[i], g[i + 1], thumb ? g[i + 2] : NAILS[f.name]), k0 = thumb ? 2 : 1, thick = THICK[f.name];
    va.copy(f.from);
    if (f.hollow > 0) { qd.setFromAxisAngle(h.cupAxis, g[CUP] * D * f.hollow); va.sub(h.pivot).applyQuaternion(qd).add(h.pivot); want.premultiply(qd); }
    for (let k = 0; k < 3; k++) {
      if (k > 0) want.multiply(qd.setFromAxisAngle(Z, -g[i + k0 + k] * D));
      const q = f.parts[k], x = vb.copy(X).applyQuaternion(want), t = thick[k];
      if (q && t) {
        const n = vc.copy(Y).applyQuaternion(want), l = f.length[k];
        q.a.copy(va).addScaledVector(n, -t[2] * size); q.b.copy(va).addScaledVector(x, k < 2 ? l : l - q.rb * 0.9).addScaledVector(n, -t[3] * size);
      }
      va.addScaledVector(x, f.length[k]);
    }
  }
  /** The thumb gives way to the other fingers instead of going through them, and lets the index finger pass when it stretches out of a fist. */
  private makeWay(h: HandState, g: Float32Array): void {
    const { size } = h.rest, others = h.fingers.slice(0, 4), thumb = h.fingers[4];
    if (g[1] + g[2] < 45 && Math.max(g[5] + g[6], g[9] + g[10]) < 60) return;
    const u = clamp1((g[1] + g[2] - 20) / 150), lift = Math.min(1, 5.2 * u * (1 - u)) * clamp1((g[5] + g[6] - 158) / 24);
    if (lift > 0) for (let i = 0; i < 5; i++) g[THUMB + i] += LIFT[i] * lift;
    for (const f of others) this.lay(h, f, g);
    const t0 = g[THUMB], t1 = g[THUMB + 1];
    for (let round = 0, wait = 0; ; round++) {
      // a thumb that finds no way out from between the others is still inside a hand that closes: they wait for it
      if (round === 12) {
        if (++wait > 6) return;
        round = 0; g[THUMB] = t0; g[THUMB + 1] = t1;
        for (let f = 1; f < 4; f++) for (let k = 1; k < 4; k++) g[f * 4 + k] *= 0.86;
        for (const f of others) this.lay(h, f, g);
      }
      this.lay(h, thumb, g);
      let most = 0.15 * size, away = 0, down = 0;
      for (let k = 1; k < 3; k++) {
        const t = thumb.parts[k]!;
        for (const f of others) for (const q of f.parts) {
          if (!q) continue;
          const need = -gap(t, q, vb, vc) - GIVE * size;
          if (need <= most) continue;
          // how the place where they touch moves with both angles of the first joint
          most = need; vc.sub(thumb.from);
          const a = -(vc.z * vb.x - vc.x * vb.z), c = Math.cos(g[THUMB] * D), s = Math.sin(g[THUMB] * D), x = -s, z = c, b = -((-z * vc.y) * vb.x + (z * vc.x - x * vc.z) * vb.y + (x * vc.y) * vb.z), l = Math.max(1e-9, a * a + b * b);
          away = (a * need) / l / D; down = (b * need) / l / D;
        }
      }
      if (most <= 0.15 * size) return;
      g[THUMB] += Math.max(-14, Math.min(14, away)); g[THUMB + 1] += Math.max(-14, Math.min(14, down));
    }
  }

  /** Hands the angles over to the bones. */
  private bend(h: HandState): void {
    const { shown: now, frame, back, s } = h, right = s === 'r', cup = now[CUP] * D;
    /** from the axes of the hand to those of the bones */
    const out = (q: Quaternion, to: Quaternion) => { to.copy(frame).multiply(q).multiply(back); return right ? flip(to) : to; };
    if (h.palm) out(qa.setFromAxisAngle(h.cupAxis, cup), h.palm.quaternion);
    for (const f of h.fingers) {
      const i = f.at, thumb = f.name === 'thumb', before = qc.identity(), nail = thumb ? now[i + 2] : NAILS[f.name], k0 = thumb ? 3 : 2;
      if (f.hollow > 0) {
        out(qa.setFromAxisAngle(h.cupAxis, cup * f.hollow), base);
        f.bones[0].position.copy(f.root).applyQuaternion(base).add(h.cupAt);
      } else base.identity();
      const want = aim(qa, now[i], now[i + 1], nail);
      for (let k = 0; k < 3; k++) {
        if (k > 0) want.multiply(qd.setFromAxisAngle(Z, -now[i + k0 + k - 1] * D));
        // from the bone before it to this one, both measured from how they were modelled
        qb.copy(want).multiply(f.lie[k]);
        const own = f.bones[k].quaternion;
        out(before.invert().multiply(qb), own); before.copy(qb);
        for (const x of f.halves) if (x.k === k) { x.bone.quaternion.copy(IDENTITY).slerp(own, 0.5); if (k === 0) { x.bone.quaternion.premultiply(base); x.bone.position.copy(f.bones[0].position); } }
        if (k === 0) own.premultiply(base);
      }
    }
  }

  /**
   * The room a hand takes at the moment, seen from the wrist of the unposed figure: a ball around palm or fist, the middle joint and the tip of the
   * longest finger. As the fingers were in the last picture, or as the pose wants them when there was none.
   */
  room(s: Side, p: Pose, o: number, x: number, out: HandRoom): void {
    const h = this.hands[s], { fist, flat, size } = h.rest, g = h.known ? h.now : (graspOf(h.want, p, o, x), h.want), middle = h.fingers[1], bent = clamp1((g[5] + g[6] - 40) / 130), closed = bent * bent * (3 - 2 * bent);
    const own = (v: Vector3): Vector3 => { v.applyQuaternion(h.frame); if (s === 'r') v.x = -v.x; return v; };
    out.palm.set(...PALM).multiplyScalar(size); own(out.palm).lerp(va.fromArray(fist.c as number[]), closed); out.r = flat + (fist.r - flat) * closed;
    aim(qa, g[4], g[5], 0); out.joint.copy(middle.from).addScaledVector(vb.copy(X).applyQuaternion(qa), middle.length[0]);
    qa.multiply(qd.setFromAxisAngle(Z, -g[6] * D)); out.tip.copy(out.joint).addScaledVector(vb.copy(X).applyQuaternion(qa), middle.length[1]);
    qa.multiply(qd.setFromAxisAngle(Z, -g[7] * D)); out.tip.addScaledVector(vb.copy(X).applyQuaternion(qa), middle.length[2] - FINGER * size);
    own(out.joint); own(out.tip); out.finger = FINGER * size;
  }
}
/** see `Fingers.room`: all lengths in metres, `r` and `finger` half the thickness of palm or fist and of a finger */
export interface HandRoom { palm: Vector3; r: number; joint: Vector3; tip: Vector3; finger: number }
/** middle of the open palm and half the thickness of a finger, in millimetres of the modelled hand */
const PALM = [62, -5, -4] as const, FINGER = 8.5;
const va = new Vector3(), vb = new Vector3(), vc = new Vector3(), d1 = new Vector3(), d2 = new Vector3(), dr = new Vector3();
/** Distance between two rounded bodies, negative when they are in each other. `out` points from the second to the first, `at` is the place on the axis of the first. */
function gap(p: Part, q: Part, out: Vector3, at: Vector3): number {
  d1.copy(p.b).sub(p.a); d2.copy(q.b).sub(q.a); dr.copy(p.a).sub(q.a);
  const a = Math.max(1e-10, d1.lengthSq()), e = Math.max(1e-10, d2.lengthSq()), f = d2.dot(dr), c = d1.dot(dr), b = d1.dot(d2), den = a * e - b * b;
  let s = den > 1e-14 ? clamp1((b * f - c * e) / den) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp1(-c / a); } else if (t > 1) { t = 1; s = clamp1((b - c) / a); }
  at.copy(p.a).addScaledVector(d1, s); out.copy(at).sub(q.a).addScaledVector(d2, -t);
  const l = out.length();
  if (l > 1e-9) out.divideScalar(l);
  return l - (p.ra + (p.rb - p.ra) * s) - (q.ra + (q.rb - q.ra) * t);
}

/** Axes and bones of a hand from the joints alone, for a skeleton whose model says nothing about them. */
function restOf(j: Joints, s: Side): HandRest {
  const at = (n: string) => { const v = j.rest.get(`${n}_${s}`)!.clone().sub(j.rest.get(`hand_${s}`)!); if (s === 'r') v.x = -v.x; return v; };
  const x = at('middle_01').normalize(), z = at('index_01').sub(at('pinky_01')); z.addScaledVector(x, -z.dot(x)).normalize();
  const frame = new Quaternion().setFromRotationMatrix(m.makeBasis(x, z.clone().cross(x), z)), into = frame.clone().invert(), k = at('middle_01').length() / 0.091, put = (a: number, b: number, c: number) => { const v = new Vector3(a, b, c).multiplyScalar(k / 1000).applyQuaternion(frame); return [s === 'r' ? -v.x : v.x, v.y, v.z]; };
  const turn = Object.fromEntries(DIGITS.map((f) => {
    const seg = (a: string, b: string) => { const d = at(`${f}_${b}`).sub(at(`${f}_${a}`)).normalize().applyQuaternion(into); return aim(new Quaternion(), Math.atan2(d.z, d.x) / D, Math.atan2(-d.y, Math.hypot(d.x, d.z)) / D, NAILS[f]).toArray(); };
    return [f, [seg('01', '02'), seg('02', '03'), seg('02', '03')]];
  })) as unknown as HandRest['turn'];
  return { frame: frame.toArray(), turn, cup: { at: put(20, 0, -12), axis: new Vector3(-0.35, 0, -1).normalize().toArray() }, fist: { c: put(76, -20, -6), r: 0.041 * k }, hold: put(90, -31, 0), flat: 0.019 * k, size: k / 1000, tip: Object.fromEntries(DIGITS.map((f) => [f, at(`${f}_03`).sub(at(`${f}_02`)).length()])) as Record<Digit, number> };
}
