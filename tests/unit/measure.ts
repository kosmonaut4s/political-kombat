import { Quaternion, Vector3 } from 'three';
import { timing } from '@/game/animation/Animator';
import { attackClip, SCENE_ANIMS, sceneClip } from '@/game/animation/clips';
import { sampleAct } from '@/game/animation/life';
import { type Motion, motion, motionLength, sampleMotion } from '@/game/animation/motion';
import { POSE_SIZE, sampleClip } from '@/game/animation/pose';
import { buildFighterDef } from '@/game/characters/derive';
import { getCharacter } from '@/game/characters/roster';
import type { Overlap, Side } from './flesh';
import { Puppet, type Reel, REELS, Stage } from './stage';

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

/** Plays every clip on its own: drawn scenes, attacks and recordings. */
export function measureClips(p: Puppet, every = 2): Finding[] {
  const cfg = getCharacter(p.id), def = buildFighterDef(cfg), w = new Worst(p.id), pose = new Float32Array(POSE_SIZE), { rig, root } = p.figure;
  // no stage, no opponent: the movement alone
  Object.assign(rig, { floor: 0, ground: null, lead: null, striker: null });
  const list: [string, number, (t: number) => void][] = [];
  for (const id of SCENE_ANIMS) { const clip = sceneClip(id, cfg.stance); list.push([`scene ${id}`, clip[clip.length - 1].f / 60 + 0.05, (t) => sampleClip(pose, clip, t * 60)]); }
  for (const m of Object.values(def.moves)) { const T = timing(m), clip = attackClip(m.anim, cfg.stance, T); list.push([`move ${m.id} ${m.anim}`, T.T / 60, (t) => sampleClip(pose, clip, t * 60)]); }
  for (const id of ACTS) { const m = motion(id) as Motion | undefined; if (m) list.push([`act ${id}`, motionLength(m), (t) => (m.kind === 'act' ? sampleAct(pose, m, t) : sampleMotion(pose, m, t))]); }
  for (const [where, length, at] of list) {
    rig.settle();
    for (let t = 0, n = 0; t < length; t += 1 / 60, n++) {
      at(t); rig.apply(pose, 1 / 60);
      if (n % every) continue;
      root.updateMatrixWorld(true); p.flesh.update();
      overlaps(p, w, where, n); joints(p, w, where, n);
      for (const s of SIDES) w.see('sole under floor', where, -p.flesh.sole(s) * 100, n);
      w.see('body under floor', where, -p.flesh.lowest() * 100, n);
    }
  }
  return [...w.all.values()];
}
const ACTS = ['robot', 'cheer', 'squat', 'salsa', 'twist', 'chicken', 'laugh', 'hips', 'strong', 'chest', 'explain', 'drunk', 'run', 'rugpull', 'slip', 'rise'];

const JOINTS = ['pelvis', 'spine_03', 'head', 'hand_l', 'hand_r', 'lowerarm_l', 'lowerarm_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'];
/** Plays matches with everything in between: transitions, feet on the ground, hits and falls. */
export function measureLive(p: [Puppet, Puppet], every = 2, reels: Reel[] = REELS): Finding[] {
  const worst = [new Worst(p[0].id), new Worst(p[1].id)];
  for (const [name, gap, mine, theirs] of reels) {
    const st = new Stage(p[0], p[1], gap), a1 = mine.flatMap(([m, n]) => Array<number>(n).fill(m)), b1 = (theirs ?? []).flatMap(([m, n]) => Array<number>(n).fill(m));
    const last = [0, 1].map(() => JOINTS.map(() => [new Vector3(), new Vector3()])), soles = [0, 1].map(() => ({ l: { p: new Float32Array(0), on: false }, r: { p: new Float32Array(0), on: false } }));
    let since = 0;
    const moved = [0, 0];
    for (let i = 0; i < 20 + a1.length; i++) {
      const { s, prev, events } = st.tick(a1[i - 20] ?? 0, b1[i - 20] ?? 0);
      since = s.freeze > 0 || events.some((e) => e.t === 'hit' || e.t === 'block' || e.t === 'parry') ? 0 : since + 1;
      for (const k of theirs || name.startsWith('hits') ? ([0, 1] as const) : ([0] as const)) {
        const q = p[k], w = worst[k], f = s.f[k], gone = Math.abs(f.x - prev.f[k].x) > 0.5;
        moved[k] = gone ? 0 : moved[k] + 1;
        const where = `${name}: ${f.state}${f.move ? ` ${f.move}` : ''}`, frame = i - 20;
        if (i < 3) { JOINTS.forEach((n, j) => { last[k][j][1].copy(last[k][j][0]); q.joint(n, last[k][j][0]); }); continue; }
        // jumps in the movement: change of speed from one picture to the next
        JOINTS.forEach((n, j) => {
          const [p1, p2] = last[k][j], now = q.joint(n, u);
          if (s.freeze === 0 && since > 2 && moved[k] > 2) w.see('jolt', where, v.copy(now).addScaledVector(p1, -2).add(p2).length() * 100, frame, n);
          p2.copy(p1); p1.copy(now);
        });
        q.flesh.update();
        if (i % every === 0) { overlaps(q, w, where, frame); joints(q, w, where, frame); }
        for (const side of SIDES) {
          const c0 = soles[k][side], { out } = q.flesh.soles[side], low = q.flesh.sole(side);
          w.see('sole under floor', where, -low * 100, frame);
          const on = low < 0.012 && f.y <= 0;
          if (on && c0.on && s.freeze === 0 && !gone) {
            // a turning or rolling foot has one point that rests
            let least = Infinity;
            for (let j = 0; j < out.length; j += 3) if (out[j + 1] < 0.015 && c0.p[j + 1] < 0.015) least = Math.min(least, Math.hypot(out[j] - c0.p[j], out[j + 2] - c0.p[j + 2]));
            if (least < Infinity) w.see('foot slides', where, least * 100, frame);
          }
          c0.p = out.slice(); c0.on = on;
        }
        if (f.state === 'IDLE' || f.state === 'BLOCKING' || f.state === 'CROUCHING') w.see('feet in the air', where, Math.max(q.flesh.sole('l'), q.flesh.sole('r')) * 100, frame);
      }
    }
  }
  return worst.flatMap((w) => [...w.all.values()]);
}
