import { Quaternion, Vector3 } from 'three';
import { moveLength } from '@/game/combat/baseMoves';
import { Btn, type BtnName } from '@/game/combat/types';
import { weight } from './measure';
import { type Puppet, type Shown, Stage } from './stage';

/** What a body does while it moves, beyond being free of mistakes: does a blow run through it, does it ever stand frozen, how far does it give way? */
export interface Vital { what: string; figure: string; values: Record<string, number> }

const D = 180 / Math.PI, a = new Vector3(), b = new Vector3(), q = new Quaternion(), { LP, HP, LK, HK, DOWN, DODGE, RIGHT, LEFT } = Btn;
const PARTS = ['pelvis', 'spine_03', 'head', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'] as const;
type Part = (typeof PARTS)[number];

/** One picture of a body: joints on the stage with x towards the opponent, directions of hips, chest and head in degrees. */
interface Snap { at: Record<Part, [number, number, number]>; hips: number; chest: number; head: number; lean: number; side: number; mass: [number, number, number]; still: boolean; state: string; sf: number; freeze: number; ahead: [l: number, r: number] }
const yaw = (p: Puppet, bone: string) => { a.set(0, 0, 1).applyQuaternion(p.figure.rig.turn(bone, q)); return Math.atan2(a.x, a.z) * D; };
function snap(p: Puppet, sh: Shown, who: 0 | 1): Snap {
  const f = sh.s.f[who], at = {} as Snap['at'], { rig } = p.figure, dir = f.facing;
  for (const n of PARTS) { p.joint(n, a); at[n] = [a.x * dir, a.y, a.z * dir]; }
  weight(p, b); const mass: Snap['mass'] = [b.x * dir, b.y, b.z * dir];
  // how far each shoulder is in front of the chest, seen from the chest itself
  const inv = rig.turn('spine_03', new Quaternion()).invert(), up = (s: string) => a.copy(rig.joint(`upperarm_${s}`)).sub(rig.joint('spine_03')).applyQuaternion(inv).z * 100;
  const ahead: Snap['ahead'] = [up('l'), up('r')];
  b.copy(rig.joint('neck_01')).sub(rig.joint('pelvis'));
  return { at, hips: yaw(p, 'pelvis'), chest: yaw(p, 'spine_03'), head: yaw(p, 'head'), lean: Math.atan2(b.z, b.y) * D, side: Math.atan2(b.x, b.y) * D * dir, mass, still: false, state: `${f.state}${f.move ? ` ${f.move}` : ''}`, sf: f.sf, freeze: sh.s.freeze, ahead };
}
const parse = (s: string): ((f: number) => number) => {
  const l = s.split(',').filter(Boolean).map((e) => { const [r, k] = e.split(':'), [from, to] = r.split('-').map(Number); return { from, to: to ?? from + 3, m: k.split('+').reduce((x, n) => x | Btn[n as BtnName], 0) }; });
  return (f) => l.reduce((m, e) => (f >= e.from && f <= e.to ? m | e.m : m), 0);
};
/** Plays a match and keeps every picture of both. */
export function record(p: [Puppet, Puppet], gap: number, n: number, one: string | ((f: number) => number), two: string | ((f: number) => number) = ''): [Snap[], Snap[]] {
  const st = new Stage(p[0], p[1], gap), i1 = typeof one === 'string' ? parse(one) : one, i2 = typeof two === 'string' ? parse(two) : two, out: [Snap[], Snap[]] = [[], []];
  for (let i = -30; i < n; i++) { const sh = st.tick(i < 0 ? 0 : i1(i), i < 0 ? 0 : i2(i)); if (i >= -1) for (const k of [0, 1] as const) out[k].push(snap(p[k], sh, k)); }
  return out;
}
const range = (l: number[]) => Math.max(...l) - Math.min(...l), dist = (x: readonly number[], y: readonly number[]) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
/** Picture with the highest value. */
const peak = (l: number[]) => l.indexOf(Math.max(...l));
/** Pictures in which no part of the body moves by more than `most` centimetres. */
const frozen = (l: Snap[], from: number, to: number, most = 0.35) => { let n = 0; for (let i = Math.max(1, from); i < Math.min(to, l.length); i++) if (l[i].freeze === 0 && PARTS.every((x) => dist(l[i].at[x], l[i - 1].at[x]) * 100 < most)) n++; return n; };
/** Longest run of pictures in which the pose itself stands still, wherever the body is carried. */
const stiff = (l: Snap[], from: number, to: number, most = 0.22) => {
  let best = 0, run = 0;
  for (let i = Math.max(1, from); i < Math.min(to, l.length); i++) {
    if (l[i].freeze > 0) continue;
    const x = l[i], y = l[i - 1], rel = (s: Snap, n: Part) => [s.at[n][0] - s.at.pelvis[0], s.at[n][1], s.at[n][2] - s.at.pelvis[2]];
    run = PARTS.every((n) => dist(rel(x, n), rel(y, n)) * 100 < most) ? run + 1 : 0; best = Math.max(best, run);
  }
  return best;
};

const BLOWS: readonly (readonly [move: string, mask: number, limb: Part])[] = [['lp1', LP, 'hand_l'], ['hp', HP, 'hand_r'], ['lk', LK, 'foot_l'], ['hk', HK, 'foot_r'], ['dhp', HP | DOWN, 'hand_r'], ['dhk', HK | DOWN, 'foot_r']];

/** A blow into the air: in which order do hips, chest, shoulder and fist reach their highest speed, and what happens after it? */
function blow(p: [Puppet, Puppet], move: string, mask: number, limb: Part): Vital {
  const [l] = record(p, 3, 90, (f) => (f < 3 ? mask : f < 6 ? mask & DOWN : 0)), first = l.findIndex((s) => s.state.endsWith(` ${move}`)), last = l.findLastIndex((s) => s.state.endsWith(` ${move}`)), def = new Stage(p[0], p[1], 3).env.def[0].moves[move];
  const s = first + def.startup, own = l.slice(first, last + 1), T = moveLength(def), turn = (k: 'hips' | 'chest') => own.map((x, i) => (i ? Math.abs(x[k] - own[i - 1][k]) : 0)).slice(0, def.startup + 3);
  const speed = own.map((x, i) => (i ? dist(x.at[limb], own[i - 1].at[limb]) : 0)).slice(0, def.startup + 3), arm = limb.endsWith('l') ? 0 : 1, start = l[first - 1], hand = limb.startsWith('hand'), hit = l[Math.min(s, l.length - 1)], off = (hand ? (arm ? 'hand_l' : 'hand_r') : 'hand_l') as Part;
  return { what: `blow ${move}`, figure: p[0].id, values: {
    'hips lead chest': peak(turn('chest')) - peak(turn('hips')), 'hips lead fist': peak(speed) - peak(turn('hips')), 'hips turn': range(own.map((x) => x.hips)), 'chest turn': range(own.map((x) => x.chest)),
    'shoulder ahead': hand ? Math.max(...own.map((x) => x.ahead[arm])) - start.ahead[arm] : 0,
    'weight shift': range(own.map((x) => x.mass[0])) * 100, 'weight sinks': range(own.map((x) => x.mass[1])) * 100, 'lean at hit': hit.lean, 'side at hit': hit.side,
    'stiff after hit': stiff(l, s, first + T), 'other hand moves': own.reduce((n, x, i) => (i ? n + dist(x.at[off], own[i - 1].at[off]) : 0), 0) * 100, 'top speed': Math.max(...speed) * 6000 / 100,
  } };
}
/** Somebody who only stands there. */
function idle(p: [Puppet, Puppet]): Vital {
  const [l] = record(p, 2.4, 360, ''), move = (n: Part) => range(l.map((x) => x.at[n][0])) * 100 + range(l.map((x) => x.at[n][1])) * 100 + range(l.map((x) => x.at[n][2])) * 100;
  const steps = (n: Part) => l.reduce((c, x, i) => (i && x.at[n][1] - 0.02 > Math.min(...l.map((y) => y.at[n][1])) && l[i - 1].at[n][1] - 0.02 <= Math.min(...l.map((y) => y.at[n][1])) ? c + 1 : c), 0);
  return { what: 'idle', figure: p[0].id, values: { 'head moves': move('head'), 'hips move': move('pelvis'), 'fist moves': move('hand_l'), 'chest turns': range(l.map((x) => x.chest)), steps: steps('foot_l') + steps('foot_r'), 'frozen share': (frozen(l, 1, l.length, 0.12) / l.length) * 100 } };
}
/** What a blow does to whoever gets it. */
function hurt(p: [Puppet, Puppet], move: string, mask: number): Vital {
  const [m, l] = record(p, 0.95, 110, (f) => (f < 3 ? mask : f < 6 ? mask & DOWN : 0)), hit = m.findIndex((x) => x.freeze > 0);
  if (hit < 0) return { what: `hurt ${move}`, figure: p[1].id, values: {} };
  const before = l[hit - 1], after = l.slice(hit, hit + 46), rel = (x: Snap, n: Part) => [x.at[n][0] - x.at.pelvis[0], x.at[n][1] - x.at.pelvis[1], x.at[n][2] - x.at.pelvis[2]];
  const way = after.map((x) => dist(rel(x, 'head'), rel(before, 'head')) * 100), arms = after.map((x) => Math.max(dist(rel(x, 'hand_l'), rel(before, 'hand_l')), dist(rel(x, 'hand_r'), rel(before, 'hand_r'))) * 100);
  return { what: `hurt ${move}`, figure: p[1].id, values: {
    'head thrown': Math.max(...way), 'head at': peak(way), 'chest twists': Math.max(...after.map((x) => Math.abs(x.chest - before.chest))), 'head twists': Math.max(...after.map((x) => Math.abs(x.head - before.head))), 'leans back': before.lean - Math.min(...after.map((x) => x.lean)),
    'bends aside': range(after.map((x) => x.side)), 'arms fly': Math.max(...arms), 'hips give way': Math.max(...after.map((x) => (before.at.pelvis[1] - x.at.pelvis[1]) * 100)), 'moves at contact': Math.max(...after.filter((x) => x.freeze > 0).map((_, i) => way[i])),
    'pushed back': (before.at.pelvis[0] - after[after.length - 1].at.pelvis[0]) * 100,
  } };
}
function dodge(p: [Puppet, Puppet], dir: number): Vital {
  const [l] = record(p, 3.4, 70, (f) => (f < 3 ? DODGE | dir : 0)), first = l.findIndex((s) => s.state === 'DODGING'), own = l.slice(first, first + 27), start = l[first - 1];
  return { what: `dodge ${dir === RIGHT ? 'in' : 'out'}`, figure: p[0].id, values: { 'hips sink': (start.at.pelvis[1] - Math.min(...own.map((x) => x.at.pelvis[1]))) * 100, 'chest turns': range(own.map((x) => x.chest)), 'leans aside': range(own.map((x) => x.side)), 'head turns away': Math.max(...own.map((x) => Math.abs(x.head))), 'hips sway': range(own.map((x) => x.at.pelvis[2])) * 100 } };
}
/** Everything for one figure against another. */
export function vitals(p: [Puppet, Puppet]): Vital[] {
  return [idle(p), ...BLOWS.map(([m, k, l]) => blow(p, m, k, l)), hurt(p, 'lp', LP), hurt(p, 'hp', HP), hurt(p, 'hk', HK), hurt(p, 'lk', LK), dodge(p, RIGHT), dodge(p, LEFT)];
}
