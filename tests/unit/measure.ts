import { Matrix4, Quaternion, Vector3 } from 'three';
import { timing } from '@/game/animation/Animator';
import { SWING } from '@/game/animation/arms';
import { inCapsule } from '@/game/animation/limbs';
import { attackClip, SCENE_ANIMS, sceneClip } from '@/game/animation/clips';
import { DANCES, sampleAct, STAND_IN } from '@/game/animation/life';
import { type Motion, motion, motionLength, sampleMotion } from '@/game/animation/motion';
import { POSE_SIZE, sampleClip } from '@/game/animation/pose';
import { stanceOf } from '@/game/animation/stances';
import { laysOf, TOUCHES } from '@/game/animation/touch';
import { MANNERS } from '@/game/cinematic/manners';
import { buildFighterDef } from '@/game/characters/derive';
import { getCharacter, ROSTER } from '@/game/characters/roster';
import type { Overlap, Side } from './flesh';
import { endings, Puppet, type Reel, REELS, Stage } from './stage';

/** Worst value of one measure during one movement. Lengths in centimetres, angles in degrees, shares 0..1. */
export interface Finding { figure: string; what: string; where: string; value: number; frame: number; /** joint or side */ part?: string }
const SIDES: Side[] = ['l', 'r'], other = (s: Side): Side => (s === 'l' ? 'r' : 'l'), D = 180 / Math.PI;

class Worst {
  readonly all = new Map<string, Finding>();
  private figure: string;
  constructor(figure: string) { this.figure = figure; }
  see(what: string, where: string, value: number, frame: number, part?: string) {
    const k = `${what}|${where}`, f = this.all.get(k);
    if (!f) this.all.set(k, { figure: this.figure, what, where, value, frame, part }); else if (value > f.value) { f.value = value; f.frame = frame; f.part = part; }
  }
}

const a = new Vector3(), b = new Vector3(), c = new Vector3(), u = new Vector3(), v = new Vector3(), q = new Quaternion();

/** What sinks into what, in the pose the figure has right now. */
function overlaps(p: Puppet, w: Worst, where: string, frame: number) {
  const f = p.flesh, put = (what: string, o: Overlap) => { w.see(what, where, o.deep * 100, frame); w.see(`${what} lost`, where, o.lost, frame); };
  for (const s of SIDES) {
    const o = other(s);
    for (const part of ['hand', 'fore', 'upper'] as const) {
      put(`${part} in trunk`, f.overlap(`${part}_${s}`, 'trunk'));
      if (part !== 'upper') { put(`${part} in head`, f.overlap(`${part}_${s}`, 'head')); put(`${part} in arm`, f.overlap(`${part}_${s}`, `arm_${o}`)); }
      put(`${part} in leg`, worse(f.overlap(`${part}_${s}`, 'leg_l'), f.overlap(`${part}_${s}`, 'leg_r')));
    }
    put('shin in leg', f.overlap(`shin_${s}`, `leg_${o}`)); put('foot in leg', f.overlap(`foot_${s}`, `leg_${o}`)); put('thigh in leg', f.overlap(`thigh_${s}`, `leg_${o}`));
  }
  put('hand in hand', worse(f.overlap('hand_l', 'hand_r'), f.overlap('hand_r', 'hand_l')));
}
const worse = (x: Overlap, y: Overlap): Overlap => ({ deep: Math.max(x.deep, y.deep), lost: Math.max(x.lost, y.lost) });

/** Bend of knees and elbows, and whether a knee is a hinge that swings in line with its foot. */
function joints(p: Puppet, w: Worst, where: string, frame: number) {
  const { rig } = p.figure;
  for (const s of SIDES) {
    a.copy(rig.joint(`thigh_${s}`)); b.copy(rig.joint(`calf_${s}`)); c.copy(rig.joint(`foot_${s}`));
    const bend = 180 - u.copy(a).sub(b).angleTo(v.copy(c).sub(b)) * D;
    w.see('knee bend', where, bend, frame);
    // axis of the hinge against the axis across the foot: 0 when the toes point where the knee points
    if (bend > 20) { u.copy(b).sub(a).cross(v.copy(c).sub(b)).normalize(); w.see('knee twist', where, u.angleTo(v.set(1, 0, 0).applyQuaternion(rig.turn(`foot_${s}`, q))) * D, frame, s); }
    a.copy(rig.joint(`upperarm_${s}`)); b.copy(rig.joint(`lowerarm_${s}`)); c.copy(rig.joint(`hand_${s}`));
    w.see('elbow bend', where, 180 - u.copy(a).sub(b).angleTo(v.copy(c).sub(b)) * D, frame);
  }
}

/** Entrances, poses at the end of a fight and how somebody takes a defeat, with what stands in for them. */
const scenes = (l: readonly { id: string; intro: string; victory: string; defeat: string }[]) => new Set(l.flatMap((c) => [c.intro, c.victory, c.defeat, MANNERS[c.id].beaten]).flatMap((id) => [id, STAND_IN[id] ?? id]));
/** What the fight itself plays, see `Animator.base`: there the arms move at its pace. Everything else is played on the stage, at leisure. */
const FOUGHT = /^(hit|held|block)[A-Z]|^(storm|crouch|grabbed|knockdown|getup|collapse|run|rugpull|slip|rise|drunk)$/;
/** Plays every clip this figure uses on its own: drawn scenes, attacks and recordings. Hands lie on something only where it was tried out, see touch.ts. */
export function measureClips(p: Puppet, every = 2): Finding[] {
  const cfg = getCharacter(p.id), def = buildFighterDef(cfg), w = new Worst(p.id), pose = new Float32Array(POSE_SIZE), { rig, root } = p.figure;
  // no stage, no opponent: the movement alone
  Object.assign(rig, { floor: 0, ground: null, lead: null, striker: null });
  for (const g of [p.group, p.turned]) { g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.setScalar(1); }
  p.group.updateMatrixWorld(true);
  const list: [string, number, (t: number) => void, stands?: boolean][] = [];
  const own = scenes([cfg]), all = scenes(ROSTER), used = (id: string) => (id in TOUCHES ? id in laysOf(p.id) : own.has(id) || !all.has(id));
  for (const id of SCENE_ANIMS.filter(used)) { const clip = sceneClip(id, stanceOf(cfg)); list.push([`scene ${id}`, clip[clip.length - 1].f / 60 + 0.05, (t) => sampleClip(pose, clip, t * 60)]); }
  for (const m of Object.values(def.moves)) { const T = timing(m), clip = attackClip(m.anim, stanceOf(cfg), T); list.push([`move ${m.id} ${m.anim}`, T.T / 60, (t) => sampleClip(pose, clip, t * 60)]); }
  for (const id of Object.keys(DANCES).filter(used)) list.push([`dance ${id}`, 4.5, (t) => DANCES[id](pose, t), true]);
  for (const id of ACTS.filter(used)) { const m = motion(id) as Motion | undefined; if (m) list.push([`act ${id}`, motionLength(m), (t) => (m.kind === 'act' ? sampleAct(pose, m, t) : sampleMotion(pose, m, t)), m.kind === 'act']); }
  for (const [where, length, at, stands] of list) {
    const [kind, id] = where.split(' ');
    // as Body has it; without this a clip would go on at the pace, and with the grip, of whatever was measured before it
    rig.arms.swing = kind === 'move' || FOUGHT.test(id) ? SWING.fight : SWING.leisure; rig.settle(); let tips = 0;
    for (const s of SIDES) Object.assign(rig.arms.grasp[s], { k: 0, join: 0, flat: false, rise: 0 });
    for (let t = 0, n = 0; t < length; t += 1 / 60, n++) {
      at(t); rig.apply(pose, 1 / 60);
      if (n % every) continue;
      root.updateMatrixWorld(true); p.flesh.update();
      if (stands) tips = balance(p, w, where, n, tips, every);
      overlaps(p, w, where, n); joints(p, w, where, n);
      for (const s of SIDES) w.see('sole under floor', where, -p.flesh.sole(s) * 100, n);
      w.see('body under floor', where, -p.flesh.lowest() * 100, n);
    }
  }
  return [...w.all.values()];
}
/** Limbs with the place of their centre of mass and their share of the body weight (after Winter, Biomechanics and Motor Control of Human Movement). */
const MASS: readonly (readonly [from: string, to: string, at: number, share: number])[] = [
  ['pelvis', 'neck_01', 0.5, 0.497], ['neck_01', 'head', 1, 0.081],
  ...SIDES.flatMap((s) => [[`upperarm_${s}`, `lowerarm_${s}`, 0.436, 0.028], [`lowerarm_${s}`, `hand_${s}`, 0.55, 0.022], [`thigh_${s}`, `calf_${s}`, 0.433, 0.1], [`calf_${s}`, `foot_${s}`, 0.433, 0.0465], [`foot_${s}`, `ball_${s}`, 0.5, 0.0145]] as const),
];
/** Centre of mass of a figure on the stage. */
export function weight(p: Puppet, out: Vector3): Vector3 {
  out.set(0, 0, 0);
  for (const [from, to, at, share] of MASS) out.addScaledVector(p.joint(from, a).lerp(p.joint(to, b), at), share);
  return out;
}
/** Metres on the floor from a point to the area between the soles, or, `standing`, only to what of them is on the floor; -1 when nothing is. */
export function besideSoles(p: Puppet, x: number, z: number, standing: boolean): number {
  const l: [number, number][] = [];
  for (const s of SIDES) { const { out } = p.flesh.soles[s]; for (let i = 0; i < out.length; i += 3) if (!standing || out[i + 1] < 0.03) l.push([out[i], out[i + 2]]); }
  if (l.length < 3) return -1;
  l.sort((m, n) => m[0] - n[0] || m[1] - n[1]);
  const turn = (o: number[], m: number[], n: number[]) => (m[0] - o[0]) * (n[1] - o[1]) - (m[1] - o[1]) * (n[0] - o[0]);
  const half = (points: [number, number][]) => { const h: [number, number][] = []; for (const q of points) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  const hull = [...half(l), ...half([...l].reverse())];
  let inside = true, best = Infinity;
  hull.forEach((m, i) => {
    const n = hull[(i + 1) % hull.length], dx = n[0] - m[0], dz = n[1] - m[1], t = Math.min(1, Math.max(0, ((x - m[0]) * dx + (z - m[1]) * dz) / Math.max(1e-9, dx * dx + dz * dz)));
    if (turn(m, n, [x, z]) < 0) inside = false;
    best = Math.min(best, Math.hypot(x - m[0] - dx * t, z - m[1] - dz * t));
  });
  return inside ? 0 : best;
}
/** Centimetres the weight may be beside the foot that stands without the body falling onto the other one. */
const TIPS = 10;
/** The weight of a body against the area it stands on. `tips`: pictures for which it has been beside its foot until now. */
function balance(p: Puppet, w: Worst, where: string, frame: number, tips: number, every = 1): number {
  if (Math.min(p.flesh.sole('l'), p.flesh.sole('r')) >= 0.03) return 0;
  weight(p, u);
  // between the feet, wherever they are, and never for long beside the one that carries it
  w.see('leans over', where, besideSoles(p, u.x, u.z, false) * 100, frame);
  const n = besideSoles(p, u.x, u.z, true) * 100 > TIPS ? tips + every : 0;
  w.see('step takes', where, n, frame);
  return n;
}
const inverse = new Matrix4();
/** How deep the skin of one figure is inside the trunk, the legs or the head of the other one, in metres, and which part of it. */
export function sunk(p: Puppet, into: Puppet): { deep: number; part: string } {
  const { trunk, legs } = into.body.rig, out = { deep: 0, part: '' };
  if (!trunk) return out;
  inverse.copy(into.body.root.matrixWorld).invert();
  for (const [part, { out: skin }] of p.flesh.clouds) for (let i = 0; i < skin.length; i += 3) {
    v.set(skin[i], skin[i + 1], skin[i + 2]).applyMatrix4(inverse);
    let deep = Math.max(-trunk.distance(v), inCapsule(trunk.jaw, v, 0, u));
    for (const s of SIDES) for (const l of legs[s].solid) deep = Math.max(deep, inCapsule(l, v, 0, u));
    if (deep > out.deep) { out.deep = deep; out.part = part; }
  }
  return out;
}
/** States in which somebody stands, or is pushed back and has to keep their balance. */
const STANDS = new Set(['IDLE', 'CROUCHING', 'BLOCKING', 'HITSTUN', 'BLOCKSTUN', 'DIZZY']);

const ACTS = ['robot', 'cheer', 'salsa', 'twist', 'chicken', 'laugh', 'hips', 'strong', 'chest', 'explain', 'drunk', 'run', 'rugpull', 'slip', 'rise'];

/**
 * How far something goes to and fro from one picture to the next: three moves in a row, each against the one before. Nobody moves like
 * that; it is what a body does that cannot decide between two ways around something. Seen on the stage and from the body itself, since
 * a body that trembles as a whole does so on purpose.
 */
class Quiver {
  private readonly last = [0, 1].map(() => Array.from({ length: 4 }, () => new Vector3()));
  private n = 0;
  reset(): void { this.n = 0; }
  /** Metres of the shortest of the three moves, 0 when they do not turn round. */
  see(...at: [stage: Vector3, body: Vector3]): number {
    this.n++;
    return Math.min(...at.map((now, i) => {
      const l = this.last[i]; l.unshift(l.pop()!.copy(now));
      if (this.n < 4) return 0;
      const m = [0, 1, 2].map((k) => a.copy(l[k]).sub(l[k + 1]).length()), turns = (k: number) => a.copy(l[k]).sub(l[k + 1]).dot(b.copy(l[k + 1]).sub(l[k + 2])) < -0.5 * m[k] * m[k + 1];
      return turns(0) && turns(1) ? Math.min(...m) : 0;
    }));
  }
}

const JOINTS = ['pelvis', 'spine_03', 'head', 'hand_l', 'hand_r', 'lowerarm_l', 'lowerarm_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'];
/** Plays matches with everything in between: transitions, feet on the ground, hits and falls. */
export function measureLive(p: [Puppet, Puppet], every = 2, reels: Reel[] = [...REELS, ...endings(p[0].id)]): Finding[] {
  const worst = [new Worst(p[0].id), new Worst(p[1].id)];
  for (const [name, gap, mine, theirs, end] of reels) {
    const st = new Stage(p[0], p[1], gap, undefined, end), a1 = mine.flatMap(([m, n]) => Array<number>(n).fill(m)), b1 = (theirs ?? []).flatMap(([m, n]) => Array<number>(n).fill(m));
    const last = [0, 1].map(() => JOINTS.map(() => [new Vector3(), new Vector3()])), quivers = [0, 1].map(() => JOINTS.map(() => new Quiver())), soles = [0, 1].map(() => ({ l: { p: new Float32Array(0), on: false }, r: { p: new Float32Array(0), on: false } }));
    let since = 0;
    const moved = [0, 0], tips = [0, 0], hangs = [{ l: 0, r: 0 }, { l: 0, r: 0 }];
    for (let i = 0; i < 20 + a1.length; i++) {
      const { s, prev, events, scene, xf, landed } = st.tick(a1[i - 20] ?? 0, b1[i - 20] ?? 0);
      since = s.freeze > 0 || landed || events.some((e) => e.t === 'hit' || e.t === 'block' || e.t === 'parry') ? 0 : since + 1;
      const both = !!theirs || name.startsWith('hits'), meets = both && !end && i > 20 && i % every === 0;
      for (const k of both ? ([0, 1] as const) : ([0] as const)) {
        // a finisher starts with a cut; whoever is pressed flat, out of sight or stuck in the ground is no body for a while
        const q = p[k], w = worst[k], f = s.f[k], flat = xf[k].sy !== 1 || xf[k].y < -1e-3 || !xf[k].visible, gone = flat || Math.abs(f.x - prev.f[k].x) > 0.5 || events.some((e) => e.t === 'finisher');
        moved[k] = gone ? 0 : moved[k] + 1;
        const act = scene[k], where = `${name}: ${act ? `${act.attack ? 'ATTACKING' : 'SCENE'} ${act.clip}` : `${f.state}${f.move ? ` ${f.move}` : ''}`}`, frame = i - 20;
        if (i < 3) { JOINTS.forEach((n, j) => { last[k][j][1].copy(last[k][j][0]); q.joint(n, last[k][j][0]); }); continue; }
        // jumps in the movement: change of speed from one picture to the next
        JOINTS.forEach((n, j) => {
          const [p1, p2] = last[k][j], now = q.joint(n, u);
          if (s.freeze === 0 && since > 2 && moved[k] > 2) {
            const jolt = v.copy(now).addScaledVector(p1, -2).add(p2).length() * 100;
            w.see('jolt', where, jolt, frame, n);
            // the heaviest part of a body: when it jumps the whole figure does
            if (n === 'pelvis') w.see('hips jolt', where, jolt, frame);
          }
          p2.copy(p1); p1.copy(now);
          if (gone) quivers[k][j].reset(); else w.see('quiver', where, quivers[k][j].see(now, q.figure.rig.joint(n)) * 100, frame, n);
        });
        if (flat) { for (const side of SIDES) soles[k][side].on = false; continue; }
        q.flesh.update();
        if (i % every === 0) { overlaps(q, w, where, frame); joints(q, w, where, frame); }
        if (meets && k === 1) for (const [of, to] of [[0, 1], [1, 0]] as const) { const { deep, part } = sunk(p[of], p[to]); worst[of].see('body in opponent', `${name}: ${s.f[0].state}${s.f[0].move ? ` ${s.f[0].move}` : ''}`, deep * 100, frame, part); }
        for (const side of SIDES) {
          const c0 = soles[k][side], { out } = q.flesh.soles[side], low = q.flesh.sole(side);
          w.see('sole under floor', where, -low * 100, frame);
          const on = low < 0.012 && f.y <= 0 && xf[k].y <= 0;
          if (on && c0.on && s.freeze === 0 && !gone) {
            // a turning or rolling foot has one point that rests
            let least = Infinity;
            for (let j = 0; j < out.length; j += 3) if (out[j + 1] < 0.015 && c0.p[j + 1] < 0.015) least = Math.min(least, Math.hypot(out[j] - c0.p[j], out[j + 2] - c0.p[j + 2]));
            if (least < Infinity) w.see('foot slides', where, least * 100, frame);
          }
          c0.p = out.slice(); c0.on = on;
        }
        const stands = f.y <= 0 && xf[k].y <= 0 && !act && STANDS.has(f.state), wins = act && !act.attack && s.finisher?.by === k && !DANCES[act.clip] && motion(act.clip)?.kind !== 'act';
        tips[k] = stands || wins ? balance(q, w, where, frame, tips[k]) : 0;
        if (stands) {
          const l = [q.flesh.sole('l'), q.flesh.sole('r')];
          w.see('stands in the air', where, Math.min(...l) * 100, frame);
          // whoever takes one step after the other is not standing on one leg
          for (const [n, side] of SIDES.entries()) hangs[k][side] = l[n] > 0.025 ? hangs[k][side] + 1 : 0;
          w.see('foot hangs for', where, Math.max(hangs[k].l, hangs[k].r), frame);
        } else hangs[k].l = hangs[k].r = 0;
      }
    }
  }
  return worst.flatMap((w) => [...w.all.values()]);
}
