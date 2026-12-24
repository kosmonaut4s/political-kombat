import type { CharacterConfig } from '@/game/characters/types';
import { moveLength } from '@/game/combat/baseMoves';
import { DODGE_FRAMES, JUMP_SQUAT } from '@/game/combat/constants';
import type { FighterDef, FighterState, HitLevel, MoveDef, StateId } from '@/game/combat/types';
import { airPose, attackClip, crouchPose, lyingPose, sceneClip, STANCES, standPose, type Timing } from './clips';
import { lerpPose, mirrorPose, P, type Pose, POSE_SIZE, sampleClip } from './pose';

const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

/** Frames used to blend from the last visible pose into a new state. */
const BLEND: Partial<Record<StateId, number>> = {
  IDLE: 8, WALKING: 6, RUNNING: 5, JUMPING: 3, CROUCHING: 6, BLOCKING: 3, BLOCKSTUN: 2, DODGING: 3, ATTACKING: 4, HITSTUN: 2, GRABBED: 4,
  LAUNCHED: 4, KNOCKDOWN: 4, GETTING_UP: 5, DIZZY: 16, VICTORY: 20, DEFEAT: 6,
};

export interface AnimatorInput {
  f: FighterState;
  /** frames since the last displayed picture, 0 during hit-stop */
  df: number;
  /** position between the previous and the current simulation frame, 0..1 */
  alpha: number;
  time: number;
  /** clip shown instead of the state machine (intro, finisher) */
  scene?: { clip: string; frame: number; attack?: Timing } | null;
  /** pitch towards the opponent's eyes in degrees */
  gaze: number;
}

export type Limb = 'hand_l' | 'hand_r' | 'foot_l' | 'foot_r';

/** Which limb leads an attack: the one that reaches furthest at the moment of contact. */
const strikers = new Map<string, Limb>();
export function strikingLimb(m: MoveDef, cfg: CharacterConfig): Limb {
  let l = strikers.get(m.anim);
  if (!l) {
    const p = sampleClip(new Float32Array(POSE_SIZE), attackClip(m.anim, cfg.stance, timing(m)), m.startup);
    const reach: [Limb, number][] = [
      ['hand_l', p[P.lhZ]], ['hand_r', p[P.rhZ]],
      ['foot_l', p[P.lfY] > 0.08 ? p[P.lfZ] + 0.2 : 0], ['foot_r', p[P.rfY] > 0.08 ? p[P.rfZ] + 0.2 : 0],
    ];
    l = reach.sort((a, b) => b[1] - a[1])[0][0];
    strikers.set(m.anim, l);
  }
  return l;
}
export const timing = (m: MoveDef): Timing => ({ s: m.startup, a: m.active, r: m.recovery, T: moveLength(m) });

/** Turns simulation states into poses. Everything visible is derived here, the simulation never sees it. */
export class Animator {
  readonly pose: Pose = new Float32Array(POSE_SIZE);
  private target: Pose = new Float32Array(POSE_SIZE);
  private from: Pose = new Float32Array(POSE_SIZE);
  private tmp: Pose = new Float32Array(POSE_SIZE);
  private key = '';
  private lastSf = 0;
  private blend = 1;
  private blendLen = 6;
  private walk = 0;
  private lastX = 0;
  private hitClip = 'hitHigh';
  private stunLen = 20;
  private before: StateId = 'IDLE';
  private state: StateId = 'IDLE';
  private gaze = 0;
  private recoil = 0;
  private recoilV = 0;
  private cfg: CharacterConfig;
  private def: FighterDef;

  constructor(cfg: CharacterConfig, def: FighterDef) {
    this.cfg = cfg;
    this.def = def;
    this.pose.set(STANCES[cfg.stance]);
  }

  /** Called when the fighter turns around: keeps the visible pose continuous. */
  flip() {
    this.tmp.set(this.pose);
    mirrorPose(this.pose, this.tmp);
    this.from.set(this.pose);
    this.blend = 0;
    this.blendLen = 9;
  }

  onHit(level: HitLevel, heavy: boolean) {
    this.hitClip = level === 'low' ? 'hitLow' : heavy ? 'hitHeavy' : level === 'high' || level === 'overhead' ? 'hitHigh' : 'hitMid';
    this.recoilV -= heavy ? 0.05 : 0.028;
  }
  onBlock() { this.recoilV -= 0.03; }

  private restart(len: number) {
    this.from.set(this.pose);
    for (const i of [P.hipYaw, P.hdYaw, P.rtYaw, P.rtP]) this.from[i] = wrap(this.from[i]);
    this.blend = 0;
    this.blendLen = len;
  }

  update(i: AnimatorInput): Pose {
    const { f, df } = i, out = this.target, st = this.cfg.stance;
    const key = i.scene ? `s:${i.scene.clip}` : `${f.state}:${f.move ?? ''}`;
    const fresh = key !== this.key || (!i.scene && f.sf < this.lastSf && f.state !== 'IDLE');
    if (fresh) {
      if (this.state !== f.state) this.before = this.state;
      const scene = i.scene || this.key.startsWith('s:');
      this.restart(scene ? 18 : f.state === 'DEFEAT' && this.before === 'DIZZY' ? 8 : BLEND[f.state] ?? 6);
      if (f.state === 'HITSTUN') this.stunLen = Math.max(8, f.stun + f.sf);
      this.key = key;
      this.state = f.state;
    }
    this.lastSf = f.sf;
    const sf = Math.max(0, f.sf - 1 + i.alpha), mf = Math.max(0, f.mf - 1 + i.alpha);
    const moved = f.x - this.lastX;
    this.lastX = f.x;

    if (i.scene) {
      sampleClip(out, i.scene.attack ? attackClip(i.scene.clip, st, i.scene.attack) : sceneClip(i.scene.clip, st), i.scene.frame);
      this.breathe(out, i.time, 0.5);
    } else this.stateTarget(out, i, sf, mf, moved);

    // springy whole-body recoil, layered over whatever plays
    if (df > 0) {
      const n = Math.min(4, Math.ceil(df));
      for (let k = 0; k < n; k++) { const h = df / n; this.recoilV += (-this.recoil * 0.09 - this.recoilV * 0.34) * h; this.recoil += this.recoilV * h; }
    }
    out[P.hipZ] += this.recoil * 0.55; out[P.spP] += this.recoil * -70; out[P.hdP] += this.recoil * -40;

    const looking = !i.scene && ['IDLE', 'WALKING', 'BLOCKING', 'BLOCKSTUN', 'CROUCHING', 'ATTACKING', 'RUNNING', 'JUMPING'].includes(f.state);
    this.gaze += ((looking ? i.gaze : 0) - this.gaze) * Math.min(1, df * 0.12);
    out[P.hdP] += this.gaze;

    this.blend = Math.min(1, this.blend + df / this.blendLen);
    if (this.blend < 1) lerpPose(this.pose, this.from, out, smooth(this.blend)); else this.pose.set(out);
    return this.pose;
  }

  private breathe(p: Pose, t: number, k = 1) {
    const s = Math.sin(t * 2.7 + this.cfg.voice), c = Math.cos(t * 2.7 + this.cfg.voice);
    p[P.hipY] += -0.006 * k + 0.006 * s * k; p[P.spP] += 1.3 * c * k; p[P.hdP] -= 0.9 * c * k;
    p[P.lhY] += 0.009 * s * k; p[P.rhY] += 0.008 * c * k; p[P.lhZ] += 0.006 * c * k;
  }

  private stateTarget(p: Pose, i: AnimatorInput, sf: number, mf: number, moved: number) {
    const { f, time } = i, st = this.cfg.stance;
    switch (f.state) {
      case 'IDLE': {
        p.set(STANCES[st]);
        this.breathe(p, time, 1.25);
        const b = Math.sin(time * 5.4 + this.cfg.voice);
        p[P.hipX] += 0.008 * b; p[P.hipY] -= 0.007 * Math.abs(b); p[P.hipYaw] += 1.4 * b;
        if (f.lag > 0) lerpPose(p, p, crouchPose(st), 0.4 * clamp(f.lag / 4));
        break;
      }
      case 'WALKING': this.walkCycle(p, f, moved, i); break;
      case 'RUNNING': this.runCycle(p, f, moved); break;
      case 'JUMPING': {
        if (f.y <= 0 && f.sf <= JUMP_SQUAT + 1) { lerpPose(p, STANCES[st], crouchPose(st), 0.62 * smooth(sf / JUMP_SQUAT)); break; }
        p.set(airPose(st));
        const fall = clamp(-f.vy / 0.13), up = clamp(f.vy / 0.13);
        p[P.lfY] += 0.12 * up - 0.3 * fall; p[P.rfY] += 0.05 * up - 0.26 * fall; p[P.lfP] -= 16 * fall; p[P.rfP] -= 20 * fall;
        p[P.lhY] += 0.12 * fall; p[P.rhY] += 0.12 * fall; p[P.lhX] += 0.1 * fall; p[P.rhX] -= 0.1 * fall; p[P.spP] -= 6 * fall;
        p[P.rtP] = f.dir * 7 * (1 - fall);
        break;
      }
      case 'CROUCHING': p.set(crouchPose(st)); this.breathe(p, time); break;
      case 'BLOCKING': case 'BLOCKSTUN': sampleClip(p, sceneClip(f.crouch ? 'blockCrouch' : 'blockStand', st), f.state === 'BLOCKSTUN' ? 9 : sf); break;
      case 'DODGING': {
        const t = clamp(sf / DODGE_FRAMES), k = Math.sin(Math.PI * Math.min(1, t * 1.15)), d = f.dir >= 0 && f.dir !== 0 ? 1 : -1;
        p.set(STANCES[st]);
        p[P.hipY] -= 0.17 * k; p[P.spP] += (d > 0 ? 24 : 6) * k; p[P.hipP] += (d > 0 ? 8 : -12) * k; p[P.hdP] += (d > 0 ? 6 : 12) * k;
        p[P.lfZ] += (d > 0 ? 0.26 : 0.2) * k; p[P.rfZ] -= (d > 0 ? 0.24 : 0.22) * k; p[P.rfP] += 24 * k; p[P.lfY] += (d > 0 ? 0.03 : 0.1) * Math.sin(Math.PI * clamp(t * 1.7));
        p[P.hipZ] += d * 0.06 * k; p[P.lhY] -= 0.12 * k; p[P.rhY] -= 0.14 * k; p[P.lhX] += 0.12 * k; p[P.rhX] -= 0.14 * k; p[P.rhZ] -= 0.12 * k;
        break;
      }
      case 'ATTACKING': {
        const m = this.def.moves[f.move!];
        if (!m) { p.set(STANCES[st]); break; }
        sampleClip(p, attackClip(m.anim, st, timing(m)), mf);
        break;
      }
      case 'HITSTUN': {
        const clip = f.crouch ? 'hitLow' : this.hitClip;
        sampleClip(p, sceneClip(clip, st), sf * Math.max(1, 22 / this.stunLen));
        break;
      }
      case 'GRABBED': sampleClip(p, sceneClip('grabbed', st), sf); break;
      case 'LAUNCHED': {
        // thrown backwards: the body tips over while the limbs trail behind
        const t = smooth(sf / 20), w = time * 9;
        sampleClip(p, sceneClip('hitHeavy', st), Math.min(6, sf));
        this.tmp.set(lyingPose(st));
        this.tmp[P.hipY] = -0.5; this.tmp[P.rtP] = -82; this.tmp[P.spP] = 22; this.tmp[P.hdP] = 24;
        this.tmp[P.lfY] = -0.22; this.tmp[P.lfZ] = 0.2 + 0.05 * Math.sin(w); this.tmp[P.rfY] = -0.35; this.tmp[P.rfZ] = 0.32 + 0.05 * Math.cos(w);
        this.tmp[P.lhY] = 0.02; this.tmp[P.lhZ] = 0.42; this.tmp[P.rhY] = 0.06; this.tmp[P.rhZ] = 0.36;
        lerpPose(p, p, this.tmp, t);
        break;
      }
      case 'KNOCKDOWN': sampleClip(p, sceneClip('knockdown', st), sf); break;
      case 'GETTING_UP': sampleClip(p, sceneClip('getup', st), (sf * 22) / Math.max(1, this.def.stats.getup)); break;
      case 'DIZZY': {
        p.set(standPose(st));
        const a = time * 2.4;
        p[P.hipX] += 0.05 * Math.sin(a); p[P.hipZ] += 0.04 * Math.cos(a * 0.9); p[P.hipY] -= 0.05 + 0.02 * Math.sin(a * 2);
        p[P.spP] += 14 + 7 * Math.sin(a * 0.9 + 1); p[P.spR] += 8 * Math.sin(a); p[P.hdP] += 16 + 12 * Math.sin(a * 1.1); p[P.hdR] += 16 * Math.sin(a + 0.8); p[P.hdYaw] += 14 * Math.cos(a);
        p[P.lhZ] += 0.12; p[P.rhZ] += 0.1; p[P.lhX] += 0.04 * Math.sin(a + 2); p[P.rhX] += 0.04 * Math.sin(a + 3); p[P.lKn] = 0.25; p[P.rKn] = 0.2;
        break;
      }
      case 'VICTORY': sampleClip(p, sceneClip(this.cfg.victory, st), sf); this.breathe(p, time, 0.7); break;
      case 'DEFEAT': {
        if (this.before === 'DIZZY') sampleClip(p, sceneClip('collapse', st), sf);
        else if (['KNOCKDOWN', 'LAUNCHED', 'GETTING_UP', 'GRABBED'].includes(this.before)) sampleClip(p, sceneClip('knockdown', st), this.before === 'LAUNCHED' ? sf : 40);
        else sampleClip(p, sceneClip(this.cfg.defeat, st), sf);
        break;
      }
    }
  }

  /** Side-on shuffle: planted feet move backwards under the body, free feet swing forward. */
  private walkCycle(p: Pose, f: FighterState, moved: number, i: AnimatorInput) {
    const STRIDE = 0.46, DUTY = 0.6, k = this.cfg.stance === 'low' ? 0.85 : 1;
    this.walk = (((this.walk + (moved * f.facing) / (STRIDE / DUTY)) % 1) + 1) % 1;
    p.set(STANCES[this.cfg.stance]);
    const w = clamp(f.sf / 8);
    for (const [phase, y, z, pitch] of [[this.walk, P.lfY, P.lfZ, P.lfP], [(this.walk + 0.5) % 1, P.rfY, P.rfZ, P.rfP]] as const) {
      const swing = phase > DUTY, u = swing ? (phase - DUTY) / (1 - DUTY) : phase / DUTY;
      const off = swing ? -0.5 + smooth(u) : 0.5 - u;
      p[z] += off * STRIDE * w * k;
      if (swing) { p[y] += 0.075 * Math.sin(Math.PI * u) * w; p[pitch] += 14 * Math.sin(Math.PI * u) * w; }
      else if (off < -0.2) p[pitch] += 18 * (-off - 0.2) * 3.3 * w;
    }
    const a = this.walk * TAU;
    p[P.hipY] += (-0.018 + 0.012 * Math.cos(a * 2)) * w; p[P.hipZ] += 0.03 * f.dir * w; p[P.hipYaw] += 5 * Math.sin(a) * w; p[P.spYaw] -= 6 * Math.sin(a) * w;
    p[P.spP] += 3 * f.dir * w; p[P.lhY] += 0.012 * Math.sin(a * 2) * w; p[P.rhY] += 0.012 * Math.cos(a * 2) * w; p[P.lhZ] += 0.02 * Math.sin(a) * w; p[P.rhZ] -= 0.02 * Math.sin(a) * w;
    this.breathe(p, i.time, 0.5);
  }

  private runCycle(p: Pose, f: FighterState, moved: number) {
    this.walk = (((this.walk + (moved * f.facing) / 1.9) % 1) + 1) % 1;
    p.set(STANCES[this.cfg.stance]);
    const a = this.walk * TAU, s = Math.sin(a), c = Math.cos(a);
    p[P.hipYaw] = -14 + 9 * s; p[P.spYaw] = 4 - 16 * s; p[P.spP] = 24; p[P.hipP] = 10; p[P.hdP] = 4; p[P.hipY] = -0.1 + 0.035 * Math.cos(a * 2); p[P.hipZ] = 0.05;
    const leg = (cz: number, sy: number, y: number, z: number, pitch: number, x: number, sx: number) => {
      p[x] = sx * 0.09; p[z] = cz * 0.42; p[y] = Math.max(0, -sy) * 0.36; p[pitch] = cz < 0 ? 48 * -cz : -10 * cz;
    };
    leg(c, s, P.lfY, P.lfZ, P.lfP, P.lfX, 1);
    leg(-c, -s, P.rfY, P.rfZ, P.rfP, P.rfX, -1);
    p[P.lfYaw] = 0; p[P.rfYaw] = 0; p[P.rKn] = 0;
    p[P.lhX] = 0.16; p[P.rhX] = -0.16; p[P.lhY] = -0.3 - 0.06 * c; p[P.rhY] = -0.3 + 0.06 * c; p[P.lhZ] = 0.2 - 0.26 * c; p[P.rhZ] = 0.2 + 0.26 * c;
    p[P.lWr] = 0; p[P.lFist] = 1; p[P.rFist] = 1;
  }
}
