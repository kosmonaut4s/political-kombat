/**
 * Tries out how a figure lays its hands: on the other arm, in the other hand, on the hip. For the game this is only a list of numbers, see
 * src/game/animation/touch.ts; here it is found with the figure's own skeleton and skin, by the same code that moves it in the game.
 */
import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { sceneClip } from '../../src/game/animation/clips';
import { DIGITS, type Digit, FINGERS, GRASP, SHAPES } from '../../src/game/animation/fingers';
import type { PoseRig } from '../../src/game/animation/PoseRig';
import { mirrorPose, type Pose } from '../../src/game/animation/pose';
import { stanceOf } from '../../src/game/animation/stances';
import { endOf, type Lay, type Lays, openLay, packLay, type TouchId, TRUNK } from '../../src/game/animation/touch';
import { getCharacter } from '../../src/game/characters/roster';
import { Field, type Pad, type Part, Skin } from '../../tests/unit/contact';
import { type Figure, openFigure } from '../../tests/unit/figure';
import { settle } from './settle';

type Side = 'l' | 'r';
type V3 = readonly [number, number, number];
const D = Math.PI / 180, SIDES = ['l', 'r'] as const, other = (s: Side): Side => (s === 'l' ? 'r' : 'l');
const out = (x: number, lo: number, hi: number) => Math.max(0, lo - x, x - hi);
/** far away it pulls evenly instead of ever harder */
const pull = (mm: number) => mm / Math.sqrt(1 + mm / 12);

/** The same in a mirror. */
export const flipLay = (l: Lay): Lay => ({ ...l, fingers: [...l.fingers], at: new Vector3(-l.at.x, l.at.y, l.at.z), turn: new Quaternion(l.turn.x, -l.turn.y, -l.turn.z, l.turn.w), elbow: new Vector3(-l.elbow.x, l.elbow.y, l.elbow.z) });
const flipPart = (p: Part): Part => (p === 'trunk' ? p : `${p.slice(0, -1)}${other(p.slice(-1) as Side)}` as Part), flipAt = ([x, y, z]: V3): V3 => [-x, y, z];
export const flipGoal = (g: Goal): Goal => ({ ...g, s: other(g.s), touch: g.touch.map(flipPart), avoid: g.avoid.map(flipPart), spots: g.spots?.map((p) => ({ ...p, at: flipAt(p.at) })), bone: g.bone && { ...g.bone, side: flipAt(g.bone.side) }, fore: g.fore && [flipPart(g.fore[0]), g.fore[1], g.fore[2], g.fore[3]] });

/** What one arm is after, in millimetres and degrees. */
interface Goal {
  s: Side;
  /** what the hand touches, and what else it must not go into */
  touch: Part[]; avoid: Part[];
  /** instead of a skin: the middle of the body, where the other hand comes from the other side */
  middle?: boolean;
  pads: Partial<Record<Pad, readonly [weight: number, from: number, to: number]>>;
  /** where something should be, in the unposed figure as seen from the neck, in metres of a figure of 1.75 m; `slack` around it costs nothing */
  spots?: { what: Pad | 'wrist' | 'elbow'; at: V3; slack: number; weight: number; axes?: V3 }[];
  /** how far along another bone and on which side of it the palm lies */
  bone?: { of: 'upperarm' | 'lowerarm'; pad: Pad; from: number; to: number; side: V3; weight: number };
  /** the forearm lies on something */
  fore?: readonly [on: Part, weight: number, from: number, to: number];
  /** the hand is so far from the trunk */
  hand?: readonly [weight: number, from: number, to: number];
  base: readonly number[];
  bend?: readonly [number, number]; side?: readonly [number, number]; roll?: readonly [number, number];
  /** so far below the shoulder the elbow stays at least, in metres of a figure of 1.75 m */
  drop?: number;
  /** how freely the fingers find their own place, 0 not at all */
  fingers: number;
  /** the other arm does the same in a mirror */
  both?: boolean;
  /** it closes around something: the open hand may be put down first */
  palm?: boolean;
  /** how strongly it keeps to the way it was first laid by hand, 1 when not given; `keep`: the turn of the hand on top of that */
  stay?: number; keep?: number;
}
/** How hard it is tried: steps, `rough`: with fewer corners, `from`: so far away from the present place it begins, `only`: one of the fingers, `firm`: so much less gives way what is touched. */
interface Try { turns: number; rough?: boolean; from?: readonly number[]; only?: number; firm?: number }
interface Guess { wrist: V3; along: V3; back: V3; elbow: V3; up?: number; ahead?: number; fingers: readonly number[] }

interface Inner { updateHelpers(): void }
const a3 = new Vector3(), b3 = new Vector3(), c3 = new Vector3(), qa = new Quaternion(), qb = new Quaternion(), m4 = new Matrix4();

export class Fitter {
  readonly id: string;
  readonly figure: Figure;
  readonly skin: Skin;
  readonly rig: PoseRig;
  readonly root: Object3D;
  readonly k: number;
  readonly woman: boolean;
  /** the pose the trunk is in, and how the arms lie in it */
  pose!: Pose;
  what!: TouchId;
  mirrored = false;
  lays: Partial<Record<Side, Lay>> = {};
  /** as it was laid by hand */
  private home: Partial<Record<Side, { at: Vector3; turn: Quaternion; elbow: Vector3 }>> = {};
  private neck: Vector3;
  /** corners of the hand to be watched and the finger they belong to, `few` of them while it is still far off */
  private hand = {} as Record<Side, { all: number[]; tag: number[]; few: number[]; along: Vector3; back: Vector3; thumb: Vector3 }>;
  private sleeve = {} as Record<Side, number[]>;
  private pads = {} as Record<Side, Partial<Record<Pad, number[]>>>;
  private corners = {} as Record<Side, [all: number[], few: number[]]>;
  /** the bones of all skeletons in the order of `skin.matrices` */
  private names: string[];

  constructor(id: string) {
    this.id = id;
    this.woman = (getCharacter(id).look as { hands: { build: number } }).hands.build < 0.5;
    this.figure = openFigure(getCharacter(id)); this.skin = new Skin(this.figure); this.names = [...new Set(this.figure.meshes.map((m) => m.skeleton))].flatMap((x) => x.bones.map((b) => b.name));
    this.rig = this.figure.rig; this.root = this.figure.root; this.k = this.rig.scale; this.neck = this.rig.joints.rest.get('neck_01')!;
    Object.assign(this.rig, { floor: 0, ground: null, lead: null, striker: null });
    for (const s of SIDES) {
      const { fingers } = this.rig.arms, shell = this.skin.parts[`hand_${s}`], arm = this.skin.parts[`arm_${s}`], piece = this.skin.pieces[s], thin = (list: readonly number[], sh: typeof shell, cell: number) => {
        // one corner for every little cube of space and every side it looks to
        const seen = new Set<string>(); return list.filter((i) => { const n = [3, 4, 5].map((j) => sh.base[i * 6 + j]), big = n.map(Math.abs), k = big.indexOf(Math.max(...big)), c = sh.bone[i].includes('_03_') ? cell * 0.7 : cell, q = [0, 1, 2].map((j) => Math.floor(sh.base[i * 6 + j] / c)).concat(k, n[k] > 0 ? 1 : 0).join(); return !seen.has(q) && !!seen.add(q); });
      };
      this.hand[s] = { all: [], tag: [], few: [], along: fingers.axis(s, 'along'), back: fingers.axis(s, 'back'), thumb: fingers.axis(s, 'thumb') };
      for (const [n, d] of (['palm', ...DIGITS] as const).entries()) for (const i of thin(piece[d], shell, d === 'palm' ? 0.01 : 0.007)) { this.hand[s].all.push(i); this.hand[s].tag.push(n - 1); }
      this.hand[s].few = thin(this.hand[s].all, shell, 0.014);
      const top = this.rig.joints.rest.get(`upperarm_${s}`)!, el = this.rig.joints.rest.get(`lowerarm_${s}`)!, l = el.clone().sub(top);
      this.sleeve[s] = thin(Array.from({ length: arm.n }, (_, i) => i).filter((i) => !arm.bone[i].startsWith('upper') || a3.fromArray(arm.base, i * 6).sub(top).dot(l) / l.lengthSq() > 0.6), arm, 0.018);
      this.pads[s] = Object.fromEntries(Object.entries(this.skin.pads[s]).map(([p, list]) => { const step = Math.max(1, Math.floor(list!.length / 9)); return [p, list!.filter((_, i) => i % step === 0)]; }));
      const pads = Object.values(this.pads[s]).flat(); this.corners[s] = [[...new Set([...this.hand[s].all, ...pads])], [...new Set([...this.hand[s].few, ...pads])]];
    }
  }

  /** `m`: as whoever looks to the left has it. */
  begin(what: TouchId, m = false): void {
    this.what = what; this.mirrored = m;
    const clip = sceneClip(what, stanceOf(getCharacter(this.id)));
    this.pose = clip[clip.length - 1].pose.slice(); if (m) this.pose = mirrorPose(new Float32Array(this.pose.length), this.pose);
    this.fields.clear(); this.lays = {}; this.rig.arms.touch.lays = { [what]: m ? { m: this.lays } : this.lays } as Lays;
    this.whole();
  }
  /** Everything anew, exactly like in the game. */
  whole(): void { this.rig.settle(); this.rig.apply(this.pose, 0); this.root.updateMatrixWorld(true); this.skin.read(); }
  /** Only the arms: the trunk keeps still. */
  private arms(): void {
    const { rig } = this;
    rig.arms.solve(this.pose, qa.identity(), rig.joints.turn.get('spine_03')!, { trunk: rig.trunk!, limbs: rig.limbs!, solid: [], floor: 0 }, true, 0, null, null);
    (rig as unknown as Inner).updateHelpers(); this.root.updateMatrixWorld(true); this.skin.read();
  }

  /** A place of the unposed trunk, seen from the neck in metres of a figure of 1.75 m, where it is now when it hangs on the bones like `on` says. */
  place([x, y, z]: V3, on: readonly number[], to = new Vector3()): Vector3 {
    const { joints: j } = this.rig, p = b3.set(x, y, z).multiplyScalar(this.k).add(this.neck).clone();
    to.set(0, 0, 0);
    for (const [i, n] of TRUNK.entries()) if (on[i]) to.addScaledVector(c3.copy(p).sub(j.rest.get(n)!).applyQuaternion(j.turn.get(n)!).add(j.pos.get(n)!), on[i]);
    return to;
  }
  /** The other way round. */
  seen(p: Vector3, on: readonly number[]): Vector3 { const o = this.place([0, -0.35, 0], on, new Vector3()); return p.clone().sub(o).applyQuaternion(this.turn(on).invert()).divideScalar(this.k).add(b3.set(0, -0.35, 0)); }
  private back(p: Vector3, on: readonly number[]): string { return this.seen(p, on).toArray().map((v) => v.toFixed(3)).join(' '); }
  /** The middle of the four knuckles as they are now. */
  knuckles(s: Side): Vector3 { const { bones } = this.figure.meshes[this.figure.meshes.length - 1].skeleton, p = new Vector3(); for (const f of FINGERS) p.add(a3.setFromMatrixPosition(bones.find((b) => b.name === `${f}_01_${s}`)!.matrixWorld)); return p.divideScalar(4); }
  /** Where the back of a hand looks, seen like a place. */
  outwards(s: Side, on: readonly number[]): Vector3 { return this.hand[s].back.clone().applyQuaternion(this.rig.arms[s].hand).applyQuaternion(this.turn(on).invert()); }
  /** How the trunk is turned there. */
  turn(on: readonly number[], to = new Quaternion()): Quaternion {
    const { joints: j } = this.rig; to.set(0, 0, 0, 0);
    for (const [i, n] of TRUNK.entries()) if (on[i]) { const q = j.turn.get(n)!, w = to.dot(q) < 0 ? -on[i] : on[i]; to.set(to.x + q.x * w, to.y + q.y * w, to.z + q.z * w, to.w + q.w * w); }
    return to.normalize();
  }
  /** Way from a place to the skin of the trunk or of an arm, coming from outside along `dir`. */
  reach(from: V3, dir: V3, on: readonly number[], part: Part = 'trunk'): number {
    const t = this.skin.parts[part];
    for (let s = 0.5; s > -0.1; s -= 0.002) { const p = this.place([from[0] + dir[0] * s, from[1] + dir[1] * s, from[2] + dir[2] * s], on, a3); if (t.distance(p.x, p.y, p.z) <= 0) return s; }
    return 0.1;
  }
  /** Adds up how much a corner of the trunk hangs on which bone; the helpers at the hip belong to the pelvis. */
  private share(sum: number[], i: number, k: number): void {
    const { weight, index } = this.skin.parts.trunk;
    for (let j = i * 4; j < i * 4 + 4; j++) if (weight[j]) { const n = this.names[index[j]], b = (TRUNK as readonly string[]).indexOf(n); sum[b >= 0 ? b : /^(hip|thigh)/.test(n) ? 0 : 3] += weight[j] * k; }
  }
  /** Shares in steps of a twentieth. */
  private rounded(sum: readonly number[]): number[] | null {
    const all = sum.reduce((a, b) => a + b, 0); if (!all) return null;
    const r = sum.map((x) => Math.round((x / all) * 20) / 20), most = r.indexOf(Math.max(...r)); r[most] += 1 - r.reduce((a, b) => a + b, 0); r[most] = Math.round(r[most] * 100) / 100;
    return r;
  }
  /** On which bones the skin hangs around a place. */
  hang(at: V3): number[] {
    const t = this.skin.parts.trunk, sum = [0, 0, 0, 0], p = a3.set(...at).multiplyScalar(this.k).add(this.neck);
    for (let i = 0; i < t.n; i++) { const d = Math.hypot(t.base[i * 6] - p.x, t.base[i * 6 + 1] - p.y, t.base[i * 6 + 2] - p.z); if (d < 0.06) this.share(sum, i, 1 - d / 0.06); }
    return this.rounded(sum) ?? [0, 0.3, 0.4, 0.3];
  }
  /** On which bones the cloth hangs that these hands touch, as they lie now. */
  below(hands: readonly Side[]): number[] | null {
    const t = this.skin.move('trunk', true), sum = [0, 0, 0, 0], near = 0.006;
    for (const s of hands) {
      const { out: h } = this.skin.move(`hand_${s}`);
      for (const c of this.corners[s][0]) {
        const x = h[c * 3], y = h[c * 3 + 1], z = h[c * 3 + 2], d = Math.max(0, t.distance(x, y, z)); if (d > near) continue;
        let best = Infinity, n = 0; for (let i = 0; i < t.n; i++) { const e = (t.out[i * 3] - x) ** 2 + (t.out[i * 3 + 1] - y) ** 2 + (t.out[i * 3 + 2] - z) ** 2; if (e < best) { best = e; n = i; } }
        this.share(sum, n, 1 - d / near);
      }
    }
    return this.rounded(sum);
  }

  /** Lays an arm roughly. */
  start(s: Side, on: readonly number[], g: Guess): void {
    const { along, back } = this.hand[s], x = new Vector3(...g.along).normalize(), y = new Vector3(...g.back); y.addScaledVector(x, -y.dot(x)).normalize();
    const to = m4.clone().makeBasis(x, y, x.clone().cross(y)), from = m4.clone().makeBasis(along, back, along.clone().cross(back));
    this.lays[s] = { at: new Vector3(...g.wrist).multiplyScalar(this.k).add(this.neck), on, turn: new Quaternion().setFromRotationMatrix(to.multiply(from.transpose())), elbow: new Vector3(...g.elbow).normalize(), up: g.up ?? 0, ahead: g.ahead ?? 0, fingers: [...g.fingers] };
    const { at, turn, elbow } = this.lays[s]!; this.home[s] = { at: at.clone(), turn: turn.clone(), elbow: elbow.clone() };
  }
  /** How an arm lies now, to be tried again from there. */
  keep(s: Side): Lay { const l = this.lays[s]!; return { ...l, at: l.at.clone(), turn: l.turn.clone(), elbow: l.elbow.clone(), fingers: [...l.fingers] }; }
  put(s: Side, l: Lay): void { this.lays[s] = { ...l, at: l.at.clone(), turn: l.turn.clone(), elbow: l.elbow.clone(), fingers: [...l.fingers] }; }
  mirror(from: Side): void { this.take(other(from), flipLay(this.lays[from]!)); }
  /** Lays an arm like that, and calls it its home. */
  take(s: Side, l: Lay): void { this.put(s, l); this.home[s] = { at: l.at.clone(), turn: l.turn.clone(), elbow: l.elbow.clone() }; }

  /** How the wrist is bent and the forearm turned, in degrees as a pose has them. */
  wrist(s: Side): { bend: number; side: number; roll: number } {
    const a = this.rig.arms[s], line = a.wrist.clone().sub(a.elbow).normalize(), S = qa.setFromAxisAngle(line, -a.roll).multiply(a.hand), r = qb.copy(a.fore).invert().multiply(S), n = Math.hypot(r.x, r.y, r.z), w = 2 * Math.atan2(n, Math.abs(r.w)) * Math.sign(r.w || 1) / (n || 1), v = new Vector3(r.x, r.y, r.z).multiplyScalar(w / D), o = s === 'l' ? -1 : 1, { thumb, back } = this.hand[s];
    return { bend: v.dot(thumb) * o, side: v.dot(back) * o, roll: (a.roll / D) * o };
  }

  private fields = new Map<Part, Field>();
  /** Distances to a part of the skin as it lies now. */
  private field(part: Part): Field { let f = this.fields.get(part); if (!f) { f = new Field(this.skin.move(part, true)); this.fields.set(part, f); } return f; }

  /** Moves one arm until it is where it should be, or only one of its fingers. */
  fit(g: Goal, { turns, rough = false, from: begin, only = -1, firm = 1 }: Try): number {
    const { s } = g, lay = this.lays[s]!, { skin, k } = this, o = s === 'l' ? 1 : -1, hand = skin.parts[`hand_${s}`], arm = skin.parts[`arm_${s}`], H = this.hand[s], sleeve = this.sleeve[s], pads = this.pads[s], corners = this.corners[s];
    this.whole();
    const touch = g.touch.map((p) => this.field(p)), avoid = g.avoid.map((p) => this.field(p)), solid = [...touch, ...avoid], hands = [...g.touch, ...g.avoid].filter((p) => p.startsWith('hand')).map((p) => this.field(p)), cloth = [...g.touch, ...g.avoid].filter((p) => !p.startsWith('hand')).map((p) => this.field(p)), trunk = g.hand ? this.field('trunk') : null, below = g.fore ? this.field(g.fore[0]) : null, least = (list: readonly Field[], x: number, y: number, z: number) => { let d = 9; for (const f of list) d = Math.min(d, f.distance(x, y, z)); return d; };
    const mid = this.place([0, -0.3, 0], lay.on), nor = new Vector3(1, 0, 0).applyQuaternion(this.turn(lay.on)).multiplyScalar(o), spots = (g.spots ?? []).map((p) => ({ ...p, to: this.place(p.at, lay.on, new Vector3()) }));
    const all = only < 0, palm = !all ? H.all.filter((_, i) => H.tag[i] === only) : rough ? H.few : H.all, touching = (Object.entries(g.pads) as [Pad, [number, number, number]][]).filter(([p]) => all || p.startsWith(DIGITS[only]));
    const from = { at: lay.at.clone(), turn: lay.turn.clone(), elbow: lay.elbow.clone(), up: lay.up, ahead: lay.ahead, fingers: [...lay.fingers] }, line = this.rig.arms[s].wrist.clone().sub(this.rig.arms[s].shoulder).normalize().applyQuaternion(this.rig.joints.turn.get('spine_03')!.clone().invert());
    const bones = this.figure.meshes[this.figure.meshes.length - 1].skeleton.bones, bone = (n: string) => bones.find((b) => b.name === `${n}_${s}`)!, size = this.rig.arms.fingers.rest(s).size * 1000, chain = FINGERS.map((f) => ({ f, b: [1, 2, 3].map((n) => bone(`${f}_0${n}`)) })), P = chain.map(() => [new Vector3(), new Vector3(), new Vector3(), new Vector3()]);
    const target = g.bone ? this.rig.arms[other(s)] : null; const across = new Vector3(1, 0, 0).applyQuaternion(this.rig.joints.turn.get('spine_03')!);
    const home = this.home[s]!, stay = g.stay ?? 1;
    let said: Record<string, number> = {};
    const free = all ? Array.from({ length: g.fingers > 0 ? 9 + GRASP : 9 }, (_, i) => i) : only < 4 ? [0, 1, 2, 3].map((i) => 9 + only * 4 + i) : [16, 17, 18, 19, 20].map((i) => 9 + i), x: number[] = new Array(9 + GRASP).fill(0), skins = all ? corners[rough ? 1 : 0] : [...new Set([...palm, ...touching.flatMap(([p]) => pads[p] ?? [])])];
    const off: number[] = []; let part: Record<string, number> = {};
    /** a wish and how far it is from being fulfilled, in millimetres or degrees of about the same importance: always the same ones in the same order */
    const want = (what: string, weight: number, far: number) => { const v = Math.sqrt(weight) * far; off.push(v); part[what] = (part[what] ?? 0) + v * v; };
    const wishes = (y: number[], say = false): number[] => {
      for (const [i, n] of free.entries()) x[n] = y[i];
      lay.at.set(x[0], x[1], x[2]).multiplyScalar(0.03 * k).add(from.at);
      a3.set(x[3], x[4], x[5]); const turned = a3.length(); lay.turn.copy(from.turn); if (turned > 1e-9) lay.turn.multiply(qa.setFromAxisAngle(a3.divideScalar(turned), turned * 0.3));
      lay.elbow.copy(from.elbow).applyAxisAngle(line, x[6] * 0.3); lay.up = Math.min(20, Math.max(-7, from.up + x[7] * 4)); lay.ahead = Math.min(32, Math.max(-21, from.ahead + x[8] * 6));
      const f = lay.fingers as number[]; for (let i = 0; i < GRASP; i++) f[i] = from.fingers[i] + (g.fingers > 0 ? x[9 + i] * 9 : 0);
      this.arms(); hand.skin(this.matrices, skins); if (all) arm.skin(this.matrices, sleeve);
      off.length = 0; part = {};
      const three = (what: string, weight: number, v: { x: number; y: number; z: number }, by: number) => { want(what, weight, v.x * by); want(what, weight, v.y * by); want(what, weight, v.z * by); };
      three('stay', stay * 2, a3.copy(lay.at).sub(home.at), 1000 / k / 28); qb.copy(home.turn).invert().multiply(lay.turn).normalize(); if (qb.w < 0) qb.set(-qb.x, -qb.y, -qb.z, -qb.w); three('stay', stay * 2 * (g.keep ?? 1), qb, 2 / D / 24); three('stay', stay * 2, a3.copy(lay.elbow).normalize().sub(home.elbow), 1 / D / 20);
      const at = (i: number) => { const n = i * 3; return least(touch, hand.out[n], hand.out[n + 1], hand.out[n + 2]); }, plane = (i: number) => { const n = i * 3; return (hand.out[n] - mid.x) * nor.x + (hand.out[n + 1] - mid.y) * nor.y + (hand.out[n + 2] - mid.z) * nor.z; };
      for (const [p, [w, lo, hi]] of touching) {
        let d1 = 9, d2 = 9; for (const i of pads[p] ?? []) { const d = g.middle ? plane(i) : at(i); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
        want('pads', w, pull(out((d1 + d2) * 500, lo, hi)));
      }
      let nearest = 9;
      for (const i of palm) {
        const n = i * 3, X = hand.out[n], Y = hand.out[n + 1], Z = hand.out[n + 2];
        const d = -Math.min(g.middle ? plane(i) : 9, least(solid, X, Y, Z)) * 1000;
        // cloth and flesh give way a little, but not more than that
        want('sunk', 0.35 * firm, Math.max(0, d - 0.4) + Math.max(0, d - 2) * 2.2);
        if (g.hand && trunk) nearest = Math.min(nearest, trunk.distance(X, Y, Z));
      }
      if (g.hand && all) want('arm', g.hand[0], pull(out(nearest * 1000, g.hand[1], g.hand[2])));
      let close = 9;
      if (all) for (const i of sleeve) {
        const n = i * 3, X = arm.out[n], Y = arm.out[n + 1], Z = arm.out[n + 2];
        // cloth gives way, most of all high up under the arm, but a hand does not
        want('sleeve', 0.12, Math.max(0, -least(cloth, X, Y, Z) * 1000 - (arm.bone[i].startsWith('upper') ? 14 : 4)));
        if (hands.length) want('sleeve', 0.35 * firm, Math.max(0, -least(hands, X, Y, Z) * 1000 - 1));
        if (below && arm.bone[i].startsWith('low')) close = Math.min(close, below.distance(X, Y, Z));
      }
      if (g.fore && all) want('arm', g.fore[1], pull(out(close * 1000, g.fore[2], g.fore[3])));
      const w = this.wrist(s), bend = g.bend ?? [-38, 34], side = g.side ?? [-20, 10], roll = g.roll ?? [-78, 80];
      want('wrist', 0.25, out(w.bend, bend[0], bend[1])); want('wrist', 1.2, w.bend / 30); want('wrist', 0.5, out(w.side, side[0], side[1])); want('wrist', 1, (w.side + 5) / 14); want('wrist', 0.3, out(w.roll, roll[0], roll[1]));
      // an upper arm that crosses the chest pulls the shoulder of the jacket along
      const { shoulder, elbow } = this.rig.arms[s]; want('wrist', 2, Math.max(0, -a3.copy(elbow).sub(shoulder).normalize().dot(across) * o - 0.05) * 24);
      if (g.drop) want('wrist', 4, Math.max(0, g.drop + 0.005 - (shoulder.y - elbow.y) / k) * 100);
      want('wrist', 1.5, lay.up / 9); want('wrist', 1.2, (lay.ahead - 6) / 16); want('wrist', 1, out(from.up + x[7] * 4, -6, 14)); want('wrist', 1, out(from.ahead + x[8] * 6, -20, 30));
      if (g.fingers > 0) {
        const b = g.base, soft = 1 / g.fingers;
        for (let q = 0; q < 4; q++) {
          const i = q * 4, n = i + 4;
          want('fingers', 1.2 * soft, (f[i] - b[i]) / 5); want('fingers', soft, (f[i + 1] - b[i + 1]) / 26); want('fingers', soft, (f[i + 2] - b[i + 2]) / 28); want('fingers', soft, (f[i + 3] - b[i + 3]) / 24);
          want('fingers', 0.5, out(f[i + 1], -12, 88)); want('fingers', 1, out(f[i + 2], 9, 108)); want('fingers', 1, out(f[i + 3], 4, 72)); want('fingers', 0.08, out(f[i + 3] - f[i + 2] * 0.6, -26, 22)); want('fingers', 0.6, out(f[i], b[i] - 6, b[i] + 6));
          if (q < 3) { want('fingers', 0.05, out(f[n + 1] - f[i + 1], -12, 18)); want('fingers', 0.03, out(f[n + 2] - f[i + 2], -14, 22)); }
        }
        for (const [i, w8, r] of [[16, 1, 16], [17, 1, 16], [18, 0.7, 16], [19, 0.8, 18], [20, 0.8, 22], [21, 1, 5]] as const) want('fingers', w8 * soft, (f[i] - b[i]) / r);
        want('fingers', 0.4, out(f[16], 2, 58)); want('fingers', 0.4, out(f[17], -4, 52)); want('fingers', 0.3, out(f[18], 36, 104)); want('fingers', 0.4, out(f[19], -4, 50)); want('fingers', 0.4, out(f[20], -8, 78)); want('fingers', 0.5, out(f[21], 0, 17));
        // fingers do not go through each other
        for (const [q, { f: name, b: list }] of chain.entries()) { for (let i = 0; i < 3; i++) P[q][i].setFromMatrixPosition(list[i].matrixWorld); P[q][3].copy(this.tipOf(s, name)).applyMatrix4(list[2].matrixWorld); }
        for (let q = 0; q < 3; q++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) want('cross', 0.8, Math.max(0, (R[i] + R[j]) * size * (q === 2 ? 0.92 : 1) - apart(P[q][i], P[q][i + 1], P[q + 1][j], P[q + 1][j + 1]) * 1000));
      }
      const centre = (p: Pad) => { b3.set(0, 0, 0); const l = pads[p]!; for (const i of l) { const n = i * 3; b3.x += hand.out[n]; b3.y += hand.out[n + 1]; b3.z += hand.out[n + 2]; } return b3.divideScalar(l.length); };
      if (all) for (const p of spots) { const at = p.what === 'wrist' ? b3.copy(this.rig.arms[s].wrist) : p.what === 'elbow' ? b3.copy(this.rig.arms[s].elbow) : centre(p.what); at.sub(p.to).divideScalar(k); if (p.axes) at.set(at.x * p.axes[0], at.y * p.axes[1], at.z * p.axes[2]); want('place', p.weight * 0.1, pull(Math.max(0, at.length() * 1000 - p.slack))); }
      if (g.bone && target && all) {
        const [A, B] = g.bone.of === 'upperarm' ? [target.shoulder, target.elbow] : [target.elbow, target.wrist], l = c3.copy(B).sub(A), at = centre(g.bone.pad).sub(A), t = at.dot(l) / l.lengthSq(); at.addScaledVector(l, -t).normalize();
        const way = a3.set(...g.bone.side).normalize().applyQuaternion(this.turn([0, 0, 0, 1], qb)); way.addScaledVector(l, -way.dot(l) / l.lengthSq()).normalize();
        want('place', g.bone.weight * 0.3, pull(out(t, g.bone.from, g.bone.to) * 250)); three('place', g.bone.weight * 11, at.sub(way), 1);
      }
      if (say) this.told = `${Object.keys(g.pads).map((p) => { let d = 9; for (const i of pads[p as Pad]!) d = Math.min(d, g.middle ? plane(i) : at(i)); return `${p} ${(d * 1000).toFixed(1)}`; }).join(', ')} | wrist ${this.back(this.rig.arms[s].wrist, lay.on)} off ${(this.rig.arms[s].wrist.distanceTo(this.rig.arms[s].target) * 1000).toFixed(0)} elbow ${this.back(this.rig.arms[s].elbow, lay.on)} close ${(close * 1000).toFixed(0)}`;
      if (say) said = Object.fromEntries(Object.entries(part).map(([n, v]) => [n, Math.round(v * 10) / 10]));
      return off;
    };
    const best = settle(wishes, free.map((_, i) => begin?.[i] ?? 0), turns);
    wishes(best.x, true); this.fields.delete(`hand_${s}`); this.fields.delete(`arm_${s}`); lay.elbow.normalize(); lay.turn.normalize(); lay.fingers = [...lay.fingers];
    this.said = { cost: Math.round(best.f * 10) / 10, ...said };
    return best.f;
  }
  said: Record<string, number> = {};
  told = '';
  get matrices(): Float32Array { return this.skin.matrices; }
  private tips = new Map<string, Vector3>();
  /** the end of a finger, seen from its last bone */
  private tipOf(s: Side, f: Digit): Vector3 {
    let t = this.tips.get(f + s);
    if (!t) {
      const r = this.rig.arms.fingers.rest(s), q = new Quaternion().fromArray(r.frame as number[]).multiply(new Quaternion().fromArray(r.turn[f][2] as number[]));
      t = new Vector3(1, 0, 0).applyQuaternion(q).multiplyScalar(r.tip[f] * 0.8); if (s === 'r') t.x = -t.x;
      this.tips.set(f + s, t);
    }
    return t;
  }
  /** The wrist where it is now, but hanging on these bones of the trunk, or with a share of none of them on the other forearm. */
  hung(s: Side, on: readonly number[]): Lay {
    const { rig, neck, k } = this, a = rig.arms[s], b = rig.arms[other(s)], l = this.keep(s), q = on.some(Boolean) ? this.turn(on) : endOf(b, new Quaternion()), back = q.clone().invert();
    if (on.some(Boolean)) for (let i = 0; i < 8; i++) l.at.add(a.wrist.clone().sub(this.place(l.at.clone().sub(neck).divideScalar(k).toArray(), on)).applyQuaternion(back)); else l.at.copy(a.wrist).sub(b.elbow).applyQuaternion(back).add(rig.joints.rest.get(`lowerarm_${other(s)}`)!);
    l.turn.copy(back.multiply(a.hand)); return { ...l, on };
  }
  /** What the game will read: a hand that holds the other arm hangs on that arm, one that lies on the lower half of the trunk on the bones of the cloth below it. */
  packed(): Record<string, number[]> {
    const { what, mirrored: m } = this, holder = what === 'wrist' ? (m ? 'l' : 'r') : null, list = Object.keys(this.lays) as Side[]; this.whole();
    const cloth = (s: Side) => (what === 'hips' || what === 'hip' || what === 'waist' ? this.below([s]) : what === 'wrist' ? this.below(list) : null);
    return Object.fromEntries(list.map((s) => { const on = s === holder ? [0, 0, 0, 0] : cloth(s); return [`${m ? 'm' : ''}${s}`, packLay(on ? this.hung(s, on) : this.lays[s]!)]; }));
  }
  /** Takes over what has been rounded. */
  round(): void { for (const s of SIDES) if (this.lays[s]) this.lays[s] = openLay(packLay(this.lays[s]!)); }
}
/** half the thickness of the three parts of a finger, in millimetres of the modelled hand */
const R = [8.6, 8.2, 6.8] as const;
const u1 = new Vector3(), u2 = new Vector3(), u3 = new Vector3();
/** Distance between two straight lines of limited length. */
function apart(p: Vector3, p2: Vector3, q: Vector3, q2: Vector3): number {
  u1.copy(p2).sub(p); u2.copy(q2).sub(q); u3.copy(p).sub(q);
  const a = Math.max(1e-10, u1.lengthSq()), e = Math.max(1e-10, u2.lengthSq()), f = u2.dot(u3), c = u1.dot(u3), b = u1.dot(u2), den = a * e - b * b, c1 = (x: number) => Math.min(1, Math.max(0, x));
  let s = den > 1e-14 ? c1((b * f - c * e) / den) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = c1(-c / a); } else if (t > 1) { t = 1; s = c1((b - c) / a); }
  return u3.addScaledVector(u1, s).addScaledVector(u2, -t).length();
}
export { SHAPES };
export type { Goal, Guess, Try };
