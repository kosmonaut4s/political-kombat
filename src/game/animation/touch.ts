import { Quaternion, Vector3 } from 'three';
import { GRASP } from './fingers';
import { type Joints, type Side, SIDES } from './joints';
import { P, type Pose } from './pose';
import table from './touch.json';

/**
 * Hands that really lie on something: on the other arm, in the other hand, on the hip. A drawn pose cannot do that, because everybody is built
 * differently and the arms of a pose hang on the neck. So `npm run assets:touch` has tried out on the real skin of every figure how its arms and all of
 * its fingers have to lie, and wrote it down here.
 *
 * A wrist that lies somewhere hangs on the trunk like a point of its skin: whatever the body does, breathing or shifting its weight, the hand goes along.
 * A hand that holds the other arm hangs on that arm instead.
 */
export const TOUCHES = { fold: P.tFold, raute: P.tRaute, clasp: P.tClasp, wrist: P.tWrist, hips: P.tHips, hip: P.tHip, waist: P.tWaist, back: P.tBack, cuff: P.tCuff } as const;
export type TouchId = keyof typeof TOUCHES;
const IDS = Object.keys(TOUCHES) as TouchId[];

/** the bones of the trunk a wrist can hang on */
export const TRUNK = ['pelvis', 'spine_01', 'spine_02', 'spine_03'] as const;

/** How one arm lies. */
export interface Lay {
  /** the wrist in the unposed figure, in metres, and its shares of `TRUNK`; with a share of none of them it hangs on the end of the other forearm */
  at: Vector3; on: readonly number[];
  /** turn of the hand as what it hangs on sees it, and where the elbow points as the chest sees it */
  turn: Quaternion; elbow: Vector3;
  /** what the shoulder girdle does, up and forwards, in degrees */
  up: number; ahead: number;
  /** 22 numbers, see `Grasp` */
  fingers: readonly number[];
}
/** For a pose of one hand the other arm is missing. */
export type Arms = Partial<Record<Side, Lay>>;
/** What somebody can do; `m`: the same as in a mirror, for whoever stands on the right and looks to the left. No jacket is the same on both sides. */
export type Lays = Partial<Record<TouchId, Arms & { m?: Arms }>>;

/** Whole numbers in the file: tenths of a millimetre, hundredths, ten-thousandths, thousandths, tenths of a degree. */
export const packLay = (l: Lay): number[] => [
  ...l.at.toArray().map((x) => x * 1e4), ...l.on.map((x) => x * 100), ...l.turn.toArray().map((x) => x * 1e4), ...l.elbow.toArray().map((x) => x * 1e3), l.up * 10, l.ahead * 10, ...l.fingers.map((x) => x * 10),
].map((x) => Math.round(x) + 0);
export const openLay = (n: readonly number[]): Lay => ({
  at: new Vector3(n[0], n[1], n[2]).multiplyScalar(1e-4), on: n.slice(3, 7).map((x) => x / 100), turn: new Quaternion(n[7], n[8], n[9], n[10]).normalize(), elbow: new Vector3(n[11], n[12], n[13]).normalize(), up: n[14] / 10, ahead: n[15] / 10, fingers: n.slice(16, 16 + GRASP).map((x) => x / 10),
});

const known = new Map<string, Lays>();
/** How a figure lays its hands; nothing for somebody the tool has never seen, whose hands then stay where the pose has them. */
export function laysOf(id: string): Lays {
  let l = known.get(id);
  if (!l) {
    l = {};
    for (const [t, all] of Object.entries((table as Record<string, Record<string, Record<string, number[]>>>)[id] ?? {})) {
      const pick = (before: string): Arms => Object.fromEntries(SIDES.filter((s) => all[before + s]).map((s) => [s, openLay(all[before + s])]));
      l[t as TouchId] = { ...pick(''), m: pick('m') };
    }
    known.set(id, l);
  }
  return l;
}

/**
 * Where an arm should lie in this picture, in the space of the figure: `k` 0 not at all, 1 completely; `sure`: how much of that belongs to one place alone,
 * less on the way from one place to another. `holds`: how, and with which `part` of it, it hangs on the other arm, as long as nobody knows where that one is.
 */
export interface Rest { k: number; sure: number; wrist: Vector3; hand: Quaternion; elbow: Vector3; up: number; ahead: number; fingers: Float32Array; holds: Lay | null; part: number }
export interface Forearm { elbow: Vector3; wrist: Vector3; fore: Quaternion; roll: number }

const v = new Vector3(), turn = new Quaternion(), sum = new Quaternion(), end = new Quaternion();
/** How the end of a forearm is turned: the skin there goes along with the hand. */
export const endOf = (a: Forearm, out: Quaternion): Quaternion => out.setFromAxisAngle(v.copy(a.wrist).sub(a.elbow).normalize(), a.roll).multiply(a.fore);
const add = (out: Quaternion, x: Quaternion, w: number) => { const k = out.dot(x) < 0 ? -w : w; out.set(out.x + x.x * k, out.y + x.y * k, out.z + x.z * k, out.w + x.w * k); };

/** Which hand lies on top of the other arm or hand, as somebody has it who looks to the right: it comes last and goes first, otherwise the two would go through each other. */
const TOP: Partial<Record<TouchId, Side>> = { fold: 'l', clasp: 'r', wrist: 'r', back: 'r', cuff: 'r' };
/** The share of the way by which one hand is ahead of the other, and how far one of them is when the pose says `x` for both. */
const LEAD = 0.35;
const staged = (x: number, top: boolean) => { const t = Math.min(1, Math.max(0, (top ? x - LEAD : x) / (1 - LEAD))); return t * (0.5 + t * (1.5 - t)); };

/** Reads from a pose how much the arms lie where, and works out the places on the trunk as it is now. */
export class Touch {
  lays: Lays = {};
  readonly l: Rest;
  readonly r: Rest;
  private bones: { rest: Vector3; pos: Vector3; turn: Quaternion }[];
  /** the elbow of the other arm in the unposed figure */
  private across: Record<Side, Vector3>;

  constructor(j: Joints) {
    const none = (): Rest => ({ k: 0, sure: 0, wrist: new Vector3(), hand: new Quaternion(), elbow: new Vector3(), up: 0, ahead: 0, fingers: new Float32Array(GRASP), holds: null, part: 0 });
    this.l = none(); this.r = none(); this.across = { l: j.rest.get('lowerarm_r')!, r: j.rest.get('lowerarm_l')! };
    this.bones = TRUNK.map((n) => ({ rest: j.rest.get(n)!, pos: j.pos.get(n)!, turn: j.turn.get(n)! }));
  }

  read(p: Pose): void {
    for (const s of SIDES) {
      const o = this[s];
      o.k = o.sure = 0; o.holds = null;
      for (const id of IDS) {
        const c = p[TOUCHES[id]], x = Math.abs(c), arms = x > 1e-3 ? this.lays[id] : undefined, lay = c > 0 ? arms?.[s] : arms?.m?.[s];
        if (!lay) continue;
        const w = TOP[id] ? staged(x, (TOP[id] === s) === c > 0) : x;
        if (w > 0) { this.mix(o, lay, w); o.sure = Math.max(o.sure, w); }
      }
      o.sure /= Math.max(1, o.k);
      if (o.k > 0 && !o.holds) this.level(o);
    }
  }
  /** Now that the other arm has found its place the hand of side `s` gets there that holds it. */
  hold(s: Side, arm: Forearm): void {
    const o = this[s], { holds: lay, part: w } = o;
    if (!lay) return;
    endOf(arm, end); o.wrist.addScaledVector(v.copy(lay.at).sub(this.across[s]).applyQuaternion(end).add(arm.elbow), w); add(o.hand, turn.copy(end).multiply(lay.turn), w);
    o.holds = null; this.level(o);
  }
  private level(o: Rest): void {
    o.wrist.divideScalar(o.k); o.hand.normalize(); o.elbow.normalize(); o.up /= o.k; o.ahead /= o.k;
    for (let i = 0; i < GRASP; i++) o.fingers[i] /= o.k;
    o.k = Math.min(1, o.k);
  }
  private mix(o: Rest, lay: Lay, w: number): void {
    const { bones } = this;
    if (o.k === 0) { o.wrist.set(0, 0, 0); o.hand.set(0, 0, 0, 0); o.elbow.set(0, 0, 0); o.up = o.ahead = 0; o.fingers.fill(0); }
    o.k += w;
    if (lay.on.some(Boolean)) {
      sum.set(0, 0, 0, 0);
      for (const [i, b] of bones.entries()) {
        const k = lay.on[i];
        if (!k) continue;
        o.wrist.addScaledVector(v.copy(lay.at).sub(b.rest).applyQuaternion(b.turn).add(b.pos), k * w); add(sum, b.turn, k);
      }
      add(o.hand, turn.copy(sum.normalize()).multiply(lay.turn), w);
    } else { o.holds = lay; o.part = w; }
    o.elbow.addScaledVector(v.copy(lay.elbow).applyQuaternion(bones[3].turn), w);
    o.up += lay.up * w; o.ahead += lay.ahead * w;
    for (let i = 0; i < GRASP; i++) o.fingers[i] += lay.fingers[i] * w;
  }
}
