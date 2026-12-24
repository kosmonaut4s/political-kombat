import type { CharacterConfig } from '@/game/characters/types';
import { moveLength } from '@/game/combat/baseMoves';
import { DODGE_FRAMES, GRAVITY, JUMP_SQUAT } from '@/game/combat/constants';
import type { FighterDef, FighterState, MoveDef, StateId } from '@/game/combat/types';
import { airPose, attackClip, crouchPose, lyingPose, sceneClip, STANCES, standPose, type Timing } from './clips';
import { Inertia } from './inertia';
import { DANCES, guardLife, sampleAct, STAND_IN, standLife, tire } from './life';
import { isAngle, motion, motionLength, onMotion, sampleMotion, wrap } from './motion';
import { lerpPose, P, type Pose, POSE_SIZE, sampleClip } from './pose';
import { type Blow, Reflex } from './reflex';

const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };

/** Frames after which hardly anything is left of the movement before, see Inertia. Attacks take most of their wind-up for it. */
const SETTLE: Partial<Record<StateId, number>> = {
  IDLE: 16, WALKING: 11, RUNNING: 10, JUMPING: 6, CROUCHING: 11, BLOCKING: 6, BLOCKSTUN: 5, DODGING: 8, HITSTUN: 5, GRABBED: 9,
  LAUNCHED: 9, KNOCKDOWN: 8, GETTING_UP: 8, DIZZY: 26, VICTORY: 32, DEFEAT: 11,
};

/** Directions that may be stored with full turns in them: blending takes the short way round. */
const TURNS = [P.hipYaw, P.spYaw, P.hdP, P.hdYaw, P.hdR, P.lfYaw, P.rfYaw, P.rtP, P.rtYaw];
/** Recorded falls: the moments, in seconds, at which the feet leave the ground and the back meets it. */
const FALLS = { rugpull: [0.24, 0.64], slip: [0.3, 0.74] } as const;
/** Scenes of somebody who is thrown through the air (`frame` 0..100) and lands: arms and legs hang on the body as in these states. */
export const FLUNG: Readonly<Record<string, 'LAUNCHED' | 'KNOCKDOWN'>> = { thrown: 'LAUNCHED', fallen: 'KNOCKDOWN' };
const HELD: Record<Limb, string> = { hand_l: 'heldArmL', hand_r: 'heldArmR', foot_l: 'heldLegL', foot_r: 'heldLegR' };
/** Hips and legs: what gets ready for the ground at the end of a jump. */
const LEGS = [P.hipY, P.hipP, P.hipYaw, P.hipR, P.lfX, P.lfY, P.lfZ, P.lfP, P.lfYaw, P.lKn, P.rfX, P.rfY, P.rfZ, P.rfP, P.rfYaw, P.rKn, P.rtP];
/** share of getting up that already happens at the end of the knockdown, and its length in frames */
const SIT_UP = 0.4, SIT_UP_FRAMES = 20;

export interface AnimatorInput {
  f: FighterState;
  /** place on the stage between the last two simulation frames */
  x: number;
  y: number;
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

/** Which limb leads an attack: the one that reaches furthest at the moment of contact, except for blows from below, from above and along the ground. */
const FIXED: Partial<Record<string, Limb>> = { rising: 'hand_r', stomp: 'foot_l', crouchkick: 'foot_l', sweep: 'foot_r' };
const strikers = new Map<string, Limb>();
onMotion(() => strikers.clear());
export function strikingLimb(m: MoveDef, cfg: CharacterConfig): Limb {
  let l = FIXED[m.anim] ?? strikers.get(m.anim);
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
  readonly inertia = new Inertia();
  readonly reflex = new Reflex();
  /** frames that passed for the body in this picture, also while a blow makes the picture stand still */
  flow = 0;
  private target: Pose = new Float32Array(POSE_SIZE);
  private tmp: Pose = new Float32Array(POSE_SIZE);
  private key = '';
  private lastSf = 0;
  private walk = 0;
  private lastX: number | null = null;
  private falling = 0;
  private turned = false;
  private hitClip = 'hitHigh';
  private stunLen = 20;
  private before: StateId = 'IDLE';
  private state: StateId = 'IDLE';
  private gaze = 0;
  /** where the last blow came from */
  private side = 0;
  /** somebody stands on the shoulders: no fall before they are gone */
  private pinned = false;
  private burdened = false;
  /** frames in which the pose has to find to another movement within the same state */
  private restart = 0;
  private fall: { clip: keyof typeof FALLS; from: number; now: number; speed: number } = { clip: 'rugpull', from: 0, now: 0, speed: 0.1 };
  /** progress of getting up, 0..1 */
  private risen = 0;
  /** frames by which a reaction runs ahead: the blow already shows while the picture stands still */
  private ahead = 0;
  private lastTime = 0;
  private cfg: CharacterConfig;
  private def: FighterDef;

  constructor(cfg: CharacterConfig, def: FighterDef) {
    this.cfg = cfg;
    this.def = def;
    this.inertia.reset(STANCES[cfg.stance]);
  }

  /** What the picture shows. */
  get pose(): Pose { return this.inertia.shown; }

  /** Called when the fighter turns around: keeps the visible pose continuous. */
  flip() { this.inertia.mirror(); this.turned = true; }
  /** The picture cuts to another moment: the next pose does not come out of the last one. */
  cut() { this.anew = true; this.reflex.reset(); }
  private anew = false;

  /** A blow has landed. */
  onHit(blow: Blow, heavy: boolean) {
    this.hitClip = blow.zone === 'legs' ? 'hitLeg' : blow.zone === 'belly' ? 'hitMid' : heavy ? 'hitHeavy' : blow.zone === 'chest' ? 'hitChest' : 'hitHigh';
    this.side = blow.x; this.pinned = blow.y < -0.5;
    this.reflex.hit(blow);
  }
  /** A raised hand has stopped the blow of this body and holds `l`, as drawn for somebody who faces right; null when it could not get hold of it. */
  onCaught(l: Limb | null) { this.hitClip = l ? HELD[l] : 'hitChest'; this.side = 0; this.reflex.kick('hdP', -160); }
  /** The guard has caught a blow. */
  onBlock(power: number) { this.reflex.guard(power); }

  update(i: AnimatorInput): Pose {
    const { f, df } = i, out = this.target, st = this.cfg.stance;
    const key = i.scene ? `s:${i.scene.clip}` : `${f.state}:${f.move ?? ''}`;
    const fresh = key !== this.key || (!i.scene && f.sf < this.lastSf && f.state !== 'IDLE');
    let settle = 0;
    if (fresh) {
      if (this.state !== f.state) this.before = this.state;
      const scene = i.scene || this.key.startsWith('s:');
      const legsUp = this.fall.clip === 'slip' && (f.state === 'KNOCKDOWN' || (f.state === 'DEFEAT' && this.state !== 'DIZZY'));
      settle = i.scene && FLUNG[i.scene.clip] ? 9 : scene ? 28 : legsUp ? 20 : f.state === 'ATTACKING' ? clamp((this.def.moves[f.move!]?.startup ?? 6) * 0.8, 3, 10) : SETTLE[f.state] ?? 8;
      if (f.state === 'HITSTUN') this.stunLen = Math.max(8, f.stun + f.sf);
      if (f.state === 'LAUNCHED') this.takeOff(f);
      if (f.state === 'KNOCKDOWN') { this.risen = 0; if (this.state === 'LAUNCHED') this.reflex.kick('hdP', 260); }
      if (i.scene?.clip === 'fallen') this.reflex.kick('hdP', 260);
      this.key = key;
      this.state = f.state;
    }
    this.lastSf = f.sf;
    const hurt = !i.scene && (f.state === 'HITSTUN' || f.state === 'LAUNCHED' || f.state === 'BLOCKSTUN'), passed = clamp((i.time - this.lastTime) * 60, 0, 4);
    this.lastTime = i.time;
    if (fresh || !hurt) this.ahead = 0;
    const struck = hurt && df === 0 && f.sf <= 2;
    if (struck && !this.pinned) this.ahead = Math.min(3.2, this.ahead + passed * 0.9);
    const sf = Math.max(0, f.sf - 1 + i.alpha) + this.ahead * (1 - smooth(f.sf / 14)), mf = Math.max(0, f.mf - 1 + i.alpha);
    const moved = this.lastX === null || Math.abs(i.x - this.lastX) > 0.5 ? 0 : i.x - this.lastX;
    this.lastX = i.x;
    this.flow = struck ? passed : df;

    if (i.scene) {
      if (i.scene.attack) { sampleClip(out, attackClip(i.scene.clip, st, i.scene.attack), i.scene.frame); guardLife(out, this.cfg.temper, this.clock(i.time), 0.4); } else this.perform(out, i.scene.clip, i.scene.frame, i.time);
    } else this.stateTarget(out, i, sf, mf, moved);

    // the ground catches whoever comes down on their feet
    if (f.y > 0) this.falling = Math.max(0, -f.vy * 60);
    else if (this.falling > 0) { if (!i.scene && !['LAUNCHED', 'KNOCKDOWN', 'DEFEAT', 'GRABBED'].includes(f.state)) this.reflex.land(Math.min(9, this.falling)); this.falling = 0; }
    this.reflex.apply(out, !i.scene && df > 0 && f.y <= 0 ? (moved / df) * 60 * f.facing : 0, hurt || f.state === 'GRABBED' ? 1 : 0, this.flow / 60);

    const looking = !i.scene && ['IDLE', 'WALKING', 'BLOCKING', 'BLOCKSTUN', 'CROUCHING', 'ATTACKING', 'RUNNING', 'JUMPING'].includes(f.state);
    this.gaze += ((looking ? i.gaze : 0) - this.gaze) * Math.min(1, df * 0.12);
    out[P.hdP] += this.gaze;

    if (this.anew) this.inertia.reset(out); else if (fresh || this.turned || this.restart) this.inertia.start(out, fresh ? settle : this.restart || 14);
    this.anew = this.turned = false; this.restart = 0;
    return this.inertia.step(out, this.flow);
  }

  /** Every fighter runs through the shared recordings at a different place. */
  private clock(t: number) { return t + this.cfg.voice * 0.37; }

  /** Intro, victory or finisher scene: a recorded act, or drawn key poses with the weight shifts of a standing person. */
  private perform(p: Pose, id: string, frame: number, time: number) {
    if (id === 'thrown') { this.hurl(p, frame / 100); return; }
    if (id === 'fallen') { this.lie(p, frame); return; }
    const m = motion(id), dance = DANCES[id];
    if (dance) { dance(p, frame / 60); return; }
    if (m?.kind === 'act') { sampleAct(p, m, frame / 60); return; }
    const clip = STAND_IN[id] ?? id, down = clip === 'knockdown' || clip === 'collapse';
    // legs that stick out of the floor never stop kicking
    sampleClip(p, sceneClip(clip, this.cfg.stance), clip === 'stuck' ? 60 * Math.abs(((frame / 60 + 1) % 2) - 1) : frame);
    standLife(p, this.clock(time), down || clip === 'flail' || clip === 'stuck' ? 0.3 : 0.9);
    if (down) tire(p, this.clock(time), 0.35);
  }

  /** Picks the recorded fall for a launch; a body that is hit again in the air does not come upright. */
  private takeOff(f: FighterState) {
    const g = GRAVITY * (1 + f.juggle * 0.1), vy = f.vy + g * f.sf, again = this.state === 'LAUNCHED' && f.juggle > 0;
    if (!again) this.fall.clip = this.hitClip === 'hitLeg' || vy > 0.15 ? 'slip' : 'rugpull';
    this.fall.from = again ? clamp(this.fall.now, 0.35, 0.7) : this.before === 'GRABBED' ? 0.25 : 0;
    this.fall.now = this.fall.from;
    this.fall.speed = g / Math.max(0.02, vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * Math.max(0, f.y))));
  }

  /** Through the air after the blow that ends a match, `u` 0..1: flat on the back half way, landing at the end. */
  private hurl(p: Pose, u: number) {
    const m = motion('rugpull'), [a, b] = FALLS.rugpull, st = this.cfg.stance;
    if (m) sampleMotion(p, m, a + (b - a) * u * u); else lerpPose(p, standPose(st), lyingPose(st), smooth(u));
    p[P.rtP] -= 34 * Math.sin(Math.PI * clamp(u));
    p[P.lFist] = p[P.rFist] = 0.25;
  }

  /** On the back after a fall, with the first part of getting up if `stand` frames are left. */
  private lie(p: Pose, sf: number, stand = Infinity) {
    const m = motion('rugpull'), up = motion('rise');
    if (!m || !up) { sampleClip(p, sceneClip('knockdown', this.cfg.stance), sf); return; }
    sampleMotion(p, m, FALLS.rugpull[1] + sf / 60);
    p[P.lFist] = p[P.rFist] = 0.3;
    const u = clamp((SIT_UP_FRAMES - stand) / SIT_UP_FRAMES);
    this.risen = SIT_UP * u;
    if (u > 0) { sampleMotion(this.tmp, up, this.risen * motionLength(up)); this.tmp[P.lFist] = this.tmp[P.rFist] = 0.3; lerpPose(p, p, this.tmp, smooth(u * 1.4)); }
  }

  private stateTarget(p: Pose, i: AnimatorInput, sf: number, mf: number, moved: number) {
    const { f, df, time } = i, { stance: st, temper } = this.cfg, t = this.clock(time), tired = clamp((0.34 - f.hp / f.maxHp) / 0.2);
    switch (f.state) {
      case 'IDLE': {
        p.set(STANCES[st]);
        guardLife(p, temper, t);
        tire(p, t, tired);
        break;
      }
      case 'WALKING': this.walkCycle(p, f, moved, i); break;
      case 'RUNNING': this.runCycle(p, f, moved); break;
      case 'JUMPING': {
        const up = Math.max(0, sf - JUMP_SQUAT), squat = this.tmp;
        // sink, arms back; the legs already push again when the feet leave the ground
        const k = Math.sin(clamp(sf / JUMP_SQUAT) * 2.1);
        lerpPose(squat, STANCES[st], crouchPose(st), 0.55 * k); squat[P.lhY] -= 0.16 * k; squat[P.rhY] -= 0.2 * k; squat[P.lhZ] -= 0.12 * k; squat[P.rhZ] -= 0.12 * k;
        if (f.y <= 0 && f.sf <= JUMP_SQUAT + 1) { p.set(squat); break; }
        p.set(airPose(st));
        const fall = clamp(-f.vy / 0.13), rise = clamp(f.vy / 0.13), push = 1 - smooth(up / 9);
        p[P.lfY] += 0.08 * rise - 0.12 * fall; p[P.rfY] += 0.04 * rise - 0.12 * fall;
        p[P.lhY] += 0.12 * fall; p[P.rhY] += 0.12 * fall; p[P.lhX] += 0.1 * fall; p[P.rhX] -= 0.1 * fall; p[P.spP] -= 6 * fall;
        // the legs stretch while the feet are still on the ground, only then they are drawn up; the arms swing up with the body
        if (push > 0) {
          const y = Math.max(0, i.y), stay = 1 - smooth((up - 1.2) / 8), toes = smooth(up / 2.5);
          for (const c of [P.lfX, P.lfZ, P.lfYaw, P.rfX, P.rfZ, P.rfYaw]) p[c] += (squat[c] - p[c]) * stay;
          p[P.lfY] += (-1.2 * y - p[P.lfY]) * stay; p[P.rfY] += (-1.2 * y - p[P.rfY]) * stay;
          p[P.lfP] += (50 * toes - p[P.lfP]) * stay; p[P.rfP] += (14 + 42 * toes - p[P.rfP]) * stay;
          for (const c of [P.hipX, P.hipY, P.hipZ, P.hipP, P.hipYaw, P.spP, P.spYaw, P.hdP]) p[c] += (squat[c] - p[c]) * push;
          for (const c of [P.lhX, P.lhY, P.lhZ, P.rhX, P.rhY, P.rhZ]) p[c] += (squat[c] - p[c]) * (1 - smooth(up / 6));
        }
        p[P.rtP] = f.dir * 7 * smooth(up / 8) * (1 - fall);
        this.touchDown(p, f, 11);
        break;
      }
      case 'CROUCHING': p.set(crouchPose(st)); guardLife(p, temper, t, 0.55); break;
      case 'BLOCKING': case 'BLOCKSTUN': sampleClip(p, sceneClip(f.crouch ? 'blockCrouch' : 'blockStand', st), f.state === 'BLOCKSTUN' ? 9 : sf); guardLife(p, temper, t, 0.35); break;
      case 'DODGING': {
        const u = clamp(sf / DODGE_FRAMES), k = Math.sin(Math.PI * Math.min(1, u * 1.15)), d = f.dir >= 0 && f.dir !== 0 ? 1 : -1;
        p.set(STANCES[st]);
        p[P.hipY] -= 0.17 * k; p[P.spP] += (d > 0 ? 24 : 6) * k; p[P.hipP] += (d > 0 ? 8 : -12) * k; p[P.hdP] += (d > 0 ? 6 : 12) * k;
        p[P.lfZ] += (d > 0 ? 0.26 : 0.2) * k; p[P.rfZ] -= (d > 0 ? 0.24 : 0.22) * k; p[P.rfP] += 24 * k; p[P.lfY] += (d > 0 ? 0.03 : 0.1) * Math.sin(Math.PI * clamp(u * 1.7));
        p[P.hipZ] += d * 0.06 * k; p[P.lhY] -= 0.12 * k; p[P.rhY] -= 0.14 * k; p[P.lhX] += 0.12 * k; p[P.rhX] -= 0.14 * k; p[P.rhZ] -= 0.12 * k;
        break;
      }
      case 'ATTACKING': {
        const m = this.def.moves[f.move!];
        if (!m) { p.set(STANCES[st]); break; }
        // whoever has landed on somebody jumps off again
        if (m.leap?.off && f.contact > 0) sampleClip(p, attackClip('bounce', st, timing(m)), Math.max(0, mf - f.contactAt)); else sampleClip(p, attackClip(m.anim, st, timing(m)), mf);
        this.touchDown(p, f, 8);
        break;
      }
      case 'HITSTUN': {
        const clip = f.crouch ? 'hitLow' : this.hitClip;
        sampleClip(p, sceneClip(clip, st), sf * Math.max(1, 22 / this.stunLen));
        guardLife(p, temper, t, 0.4);
        break;
      }
      case 'GRABBED': sampleClip(p, sceneClip('grabbed', st), sf); break;
      case 'LAUNCHED': {
        // somebody stands on the shoulders: the knees give way, the fall comes when they are gone
        if (this.pinned && df === 0 && f.sf <= 2) { p.set(STANCES[st]); p[P.hipY] -= 0.27; p[P.hipP] += 6; p[P.spP] += 10; p[P.hdP] += 16; p[P.lKn] += 0.2; p[P.rKn] += 0.2; this.burdened = true; break; }
        if (this.burdened) { this.burdened = false; this.restart = 9; }
        const { fall } = this, m = motion(fall.clip), hit = this.pinned ? 0 : 1 - smooth(sf / 9), w = time * 9;
        fall.now = fall.from + (1 - fall.from) * clamp(sf * fall.speed);
        if (m) {
          const [a, b] = FALLS[fall.clip];
          sampleMotion(p, m, a + (b - a) * fall.now);
          p[P.lFist] = p[P.rFist] = 0.25;
        } else {
          // drawn: the body tips over while the limbs trail behind
          sampleClip(p, sceneClip('hitHeavy', st), Math.min(6, sf));
          this.tmp.set(lyingPose(st));
          this.tmp[P.hipY] = -0.5; this.tmp[P.rtP] = -82; this.tmp[P.spP] = 22; this.tmp[P.hdP] = 24;
          this.tmp[P.lfY] = -0.22; this.tmp[P.lfZ] = 0.2; this.tmp[P.rfY] = -0.35; this.tmp[P.rfZ] = 0.32;
          this.tmp[P.lhY] = 0.02; this.tmp[P.lhZ] = 0.42; this.tmp[P.rhY] = 0.06; this.tmp[P.rhZ] = 0.36;
          lerpPose(p, p, this.tmp, smooth(sf / 20));
        }
        p[P.hdP] -= 24 * hit; p[P.spP] -= 12 * hit; p[P.hdYaw] += this.side * 24 * hit;
        p[P.lfZ] += 0.04 * Math.sin(w); p[P.rfZ] += 0.04 * Math.cos(w); p[P.lhY] += 0.03 * Math.cos(w * 0.8); p[P.rhY] += 0.03 * Math.sin(w * 0.9);
        break;
      }
      case 'KNOCKDOWN': this.lie(p, sf, f.hp > 0 || this.def.stats.knockdown - sf < SIT_UP_FRAMES ? this.def.stats.knockdown - sf : Infinity); break;
      case 'GETTING_UP': {
        const m = motion('rise'), k = clamp(sf / Math.max(1, this.def.stats.getup));
        if (!m) { sampleClip(p, sceneClip('getup', st), k * 22); break; }
        sampleMotion(p, m, (this.risen + (1 - this.risen) * k) * motionLength(m));
        p[P.lFist] = p[P.rFist] = 0.3 + 0.6 * k;
        this.tmp.set(STANCES[st]);
        guardLife(this.tmp, temper, t);
        for (const j of TURNS) p[j] = this.tmp[j] + wrap(p[j] - this.tmp[j]);
        lerpPose(p, p, this.tmp, smooth((k - 0.62) / 0.38));
        break;
      }
      case 'DIZZY': {
        const m = motion('drunk');
        if (m) { sampleMotion(p, m, t); p[P.lFist] = p[P.rFist] = m.fist ?? 0.3; break; }
        p.set(standPose(st));
        const a = time * 2.4;
        p[P.hipX] += 0.05 * Math.sin(a); p[P.hipZ] += 0.04 * Math.cos(a * 0.9); p[P.hipY] -= 0.05 + 0.02 * Math.sin(a * 2);
        p[P.spP] += 14 + 7 * Math.sin(a * 0.9 + 1); p[P.spR] += 8 * Math.sin(a); p[P.hdP] += 16 + 12 * Math.sin(a * 1.1); p[P.hdR] += 16 * Math.sin(a + 0.8); p[P.hdYaw] += 14 * Math.cos(a);
        p[P.lhZ] += 0.12; p[P.rhZ] += 0.1; p[P.lhX] += 0.04 * Math.sin(a + 2); p[P.rhX] += 0.04 * Math.sin(a + 3); p[P.lKn] = 0.25; p[P.rKn] = 0.2;
        break;
      }
      case 'VICTORY': this.perform(p, this.cfg.victory, sf, time); break;
      case 'DEFEAT': {
        if (this.before === 'DIZZY') sampleClip(p, sceneClip('collapse', st), sf);
        else if (['KNOCKDOWN', 'LAUNCHED', 'GETTING_UP', 'GRABBED'].includes(this.before)) this.lie(p, this.before === 'LAUNCHED' ? sf : 40);
        else { sampleClip(p, sceneClip(this.cfg.defeat, st), sf); standLife(p, t, 0.35); }
        tire(p, t, 0.35);
        break;
      }
    }
  }

  /** In the last `frames` before the ground the legs reach for it. */
  private touchDown(p: Pose, f: FighterState, frames: number) {
    if (f.vy >= 0) return;
    const n = (f.vy + Math.sqrt(f.vy * f.vy + 2 * GRAVITY * Math.max(0, f.y))) / GRAVITY, w = smooth((frames - n) / (frames - 1.5)), to = STANCES[this.cfg.stance];
    if (w <= 0) return;
    for (const k of LEGS) { const v = k === P.hipY ? -0.02 : k === P.lfP ? 14 : k === P.rfP ? 26 : to[k], d = v - p[k]; p[k] += (isAngle(k) ? wrap(d) : d) * w; }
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
    guardLife(p, this.cfg.temper, this.clock(i.time), 0.65);
    tire(p, i.time, clamp((0.34 - f.hp / f.maxHp) / 0.2));
  }

  private runCycle(p: Pose, f: FighterState, moved: number) {
    const m = motion('run');
    this.walk = (((this.walk + (moved * f.facing) / (m?.dist ?? 1.9)) % 1) + 1) % 1;
    if (m) { sampleMotion(p, m, this.walk * motionLength(m)); p[P.lFist] = p[P.rFist] = 0.7; return; }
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
