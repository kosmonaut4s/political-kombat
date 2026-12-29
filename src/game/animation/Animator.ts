import type { CharacterConfig } from '@/game/characters/types';
import { moveLength } from '@/game/combat/baseMoves';
import { DODGE_FRAMES, GRAVITY, JUMP_SQUAT } from '@/game/combat/constants';
import type { FighterDef, FighterState, MoveDef, StateId } from '@/game/combat/types';
import { Attention, type Look } from './attention';
import { airPose, attackClip, crouchPose, lyingPose, sceneClip, STANCES, standPose, type Timing, UPRIGHT_ANIMS } from './clips';
import { closeUp, habit, march, sizeOf, slip, type Stature, step, stepAt } from './locomotion';
import { rhythm, stanceOf } from './stances';
import { GESTURES } from './gestures';
import { atEase, RESTS } from './stands';
import { Inertia } from './inertia';
import { TOUCHES } from './touch';
import { DANCES, guardLife, sampleAct, STAND_IN, standLife, tire } from './life';
import { isAngle, type Motion, motion, motionLength, onMotion, sampleMotion, speedOf, wrap } from './motion';
import { lerpPose, P, type Pose, POSE_SIZE, sampleClip } from './pose';
import { type Blow, Reflex } from './reflex';
import { fallAfter, type ThrowId, throwPose } from './throws';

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
/** What somebody was in who does not stand any more when it is all over. */
const FELLED = new Set<string>(['KNOCKDOWN', 'LAUNCHED', 'GETTING_UP', 'GRABBED']);
/** Scenes in the middle of a fight: whoever plays them has to be ready again at once. */
const BRIEF = new Set(['s:brace', 's:reel']);
/** Frames in which somebody goes over from one way of standing about to another: nobody hurries with that. */
const CALM = 46;
/** A hand that has to find its place on the body, or leaves it, takes more time: from one rest to another, and into and out of any other scene. */
const LAYING = { rest: 60, scene: 44 } as const;
/** The states in which somebody goes in a recorded gait. */
const GOES = new Set<string>(['WALKING', 'RUNNING']);
/** The states in which somebody stands still who has just come walking or running, and the speed in metres a second that their hips keep of that at most. */
const HALTS = new Set<string>(['IDLE', 'BLOCKING', 'CROUCHING']), HALT = 3.4;
/** Steps of a fight: how much shorter they are backwards, how much of the way up and down between two of them is left with the guard up, and how much longer than usual they get at most in a run. */
const BACKWARDS = 0.86, RISE = 0.6, LONGEST = 1.04;
const HELD: Record<Limb, string> = { hand_l: 'heldArmL', hand_r: 'heldArmR', foot_l: 'heldLegL', foot_r: 'heldLegR' };
/** Hips and legs: what gets ready for the ground at the end of a jump. */
const LEGS = [P.hipY, P.hipP, P.hipYaw, P.hipR, P.lfX, P.lfY, P.lfZ, P.lfP, P.lfYaw, P.lKn, P.rfX, P.rfY, P.rfZ, P.rfP, P.rfYaw, P.rKn, P.rtP];
/** share of getting up that already happens at the end of the knockdown, and its length in frames */
const SIT_UP = 0.4, SIT_UP_FRAMES = 20;

/**
 * Something that is played instead of what the simulation says: a clip and how far it has got, in frames of 1/60 second. A gait goes by
 * the metres covered since its first step instead, as if all steps were of the usual length, so that the feet stay where they are put down. `arms` is a clip the arms take from
 * while the legs walk: somebody who carries something does not swing them.
 */
export interface Play { clip: string; frame: number; attack?: Timing; way?: number; /** length of the steps as a share of the usual one, see stepAt */ step?: number; arms?: string }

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
  /** a throw this body takes part in: which one, as thrower or as the one who is held, and frames since the hands have closed */
  thrown?: { id: ThrowId; held: boolean; t: number } | null;
  /** clip shown instead of the state machine (intro, finisher, menu, cutscene) */
  scene?: Play | null;
  /** what somebody who is not in a fight looks at */
  look?: Look | null;
  /** pitch towards the opponent's eyes in degrees */
  gaze: number;
  /** metres to the opponent */
  near: number;
}

export type Limb = 'hand_l' | 'hand_r' | 'foot_l' | 'foot_r';

/** Which limb leads an attack: the one that reaches furthest at the moment of contact, except for blows from below, from above and along the ground. */
const FIXED: Partial<Record<string, Limb>> = { rising: 'hand_r', stomp: 'foot_l', crouchkick: 'foot_l', sweep: 'foot_r' };
const strikers = new Map<string, Limb>();
onMotion(() => strikers.clear());
export function strikingLimb(m: MoveDef, cfg: CharacterConfig): Limb {
  let l = FIXED[m.anim] ?? strikers.get(m.anim);
  if (!l) {
    const p = sampleClip(new Float32Array(POSE_SIZE), attackClip(m.anim, stanceOf(cfg), timing(m)), m.startup);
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
  private attention = new Attention();
  /** frames that passed for the body in this picture, also while a blow makes the picture stand still */
  flow = 0;
  private target: Pose = new Float32Array(POSE_SIZE);
  private tmp: Pose = new Float32Array(POSE_SIZE);
  private still: Pose = new Float32Array(POSE_SIZE);
  private key = '';
  private lastSf = 0;
  private lastMf = 0;
  private lastFrame = 0;
  /** the legs that walk */
  stature: Stature = { scale: 1, leg: 0.8, hip: 0.795, heels: false };
  /** the legs follow a recorded gait, which says itself when a foot stands */
  paces = false;
  /** metres by which the foot that carries stands further back than the gait has it, for a body of 1.75 m */
  lag = 0;
  /** how far a cycle of steps is, 0..1, and how fast it goes in metres a second for a body of 1.75 m */
  private walk = 0;
  private going = 0;
  /** the way the walk goes, -1 back .. 1 on */
  private course = 1;
  private lastX: number | null = null;
  /** metres a second towards the front in a walk or a run; whoever has only just started has not got that much to stop yet */
  private pacing = 0;
  private falling = 0;
  private turned = false;
  private hitClip = 'hitHigh';
  private stunLen = 20;
  private before: StateId = 'IDLE';
  /** the throw this body has last been held in */
  private held: ThrowId = 'shove';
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
  /** the stance this figure fights in */
  readonly stance: string;

  constructor(cfg: CharacterConfig, def: FighterDef) {
    this.cfg = cfg;
    this.def = def;
    this.stance = stanceOf(cfg);
    this.inertia.reset(STANCES[this.stance]);
  }
  /** Works out every blow before the fight, not in the middle of it. Who only stands in a menu or a film never needs most of them. */
  warm() { for (const m of Object.values(this.def.moves)) attackClip(m.anim, this.stance, timing(m)); }

  /** What the picture shows. */
  get pose(): Pose { return this.inertia.shown; }

  /** Called when the fighter turns around: keeps the visible pose continuous. */
  flip() { this.inertia.mirror(); this.turned = true; }
  /** The picture cuts to another moment: the next pose does not come out of the last one. */
  cut() { this.anew = true; this.reflex.reset(); this.attention.reset(); }
  private anew = false;

  /** A blow has landed; `storm`: one of an ultimate, whose effect rages all round the body. */
  onHit(blow: Blow, heavy: boolean, storm = false) {
    this.hitClip = storm ? 'storm' : blow.zone === 'legs' ? 'hitLeg' : blow.zone === 'belly' ? 'hitMid' : heavy ? 'hitHeavy' : blow.zone === 'chest' ? 'hitChest' : 'hitHigh';
    this.side = blow.x; this.pinned = blow.y < -0.5;
    this.reflex.hit(blow);
  }
  /** A raised hand has stopped the blow of this body and holds `l`, as drawn for somebody who faces right; null when it could not get hold of it. */
  onCaught(l: Limb | null) { this.hitClip = l ? HELD[l] : 'hitChest'; this.side = 0; this.reflex.nod(-190); }
  /** The guard has caught a blow. */
  onBlock(power: number, high: number) { this.reflex.guard(power, high); }

  /** Has been knocked into the air by a blow, not let go of by somebody who throws. */
  get flung(): boolean { return this.state === 'LAUNCHED' && this.before !== 'GRABBED'; }
  /** How somebody who has lost is down: on the back, on the face or on their knees. */
  get down(): 'back' | 'front' | 'knees' { return this.before === 'DIZZY' ? 'front' : FELLED.has(this.before) ? 'back' : 'knees'; }

  update(i: AnimatorInput): Pose {
    const { f, df } = i, out = this.target, st = this.stance;
    const key = i.scene ? `s:${i.scene.clip}` : `${f.state}:${f.move ?? ''}`;
    // a scene that is played once more from the start is a new one as well
    const again = !!i.scene && i.scene.way === undefined && i.scene.frame < this.lastFrame - 1;
    const fresh = key !== this.key || again || (!i.scene && f.sf < this.lastSf && f.state !== 'IDLE');
    let settle = 0;
    if (i.thrown?.held) this.held = i.thrown.id;
    if (fresh) {
      if (this.state !== f.state) this.before = this.state;
      if (GOES.has(f.state) && !GOES.has(this.state)) this.walk = this.stride(f.state === 'RUNNING' ? this.runs : this.walks, f.dir);
      const scene = i.scene || this.key.startsWith('s:');
      const lays = key.slice(2) in TOUCHES || this.key.slice(2) in TOUCHES;
      const legsUp = this.fall.clip === 'slip' && (f.state === 'KNOCKDOWN' || (f.state === 'DEFEAT' && this.state !== 'DIZZY'));
      settle = i.scene && FLUNG[i.scene.clip] ? 9 : BRIEF.has(this.key) || BRIEF.has(key) ? 9 : i.scene && RESTS.has(i.scene.clip) && RESTS.has(this.key.slice(2)) ? (lays ? LAYING.rest : CALM) : scene ? (lays ? LAYING.scene : 28) : legsUp ? 20 : f.state === 'ATTACKING' ? clamp((this.def.moves[f.move!]?.startup ?? 6) * 0.8, 3, 10) : f.state === 'LAUNCHED' && this.state === 'GRABBED' ? 14 : SETTLE[f.state] ?? 8;
      if (f.state === 'HITSTUN') this.stunLen = Math.max(8, f.stun + f.sf);
      if (f.state === 'LAUNCHED') this.takeOff(f);
      if (f.state === 'KNOCKDOWN') { this.risen = 0; if (this.state === 'LAUNCHED') this.reflex.nod(260); }
      if (i.scene?.clip === 'fallen') this.reflex.nod(260);
      this.key = key;
      this.state = f.state;
    }
    // an attack that breaks off skips what would have come
    if (!fresh && !i.scene && f.state === 'ATTACKING' && f.mf > this.lastMf + 12) this.restart = 12;
    this.lastSf = f.sf; this.lastMf = f.mf; this.lastFrame = i.scene?.frame ?? 0;
    const hurt = !i.scene && (f.state === 'HITSTUN' || f.state === 'LAUNCHED' || f.state === 'BLOCKSTUN'), passed = clamp((i.time - this.lastTime) * 60, 0, 4);
    this.lastTime = i.time;
    if (fresh || !hurt) this.ahead = 0;
    const struck = hurt && df === 0 && f.sf <= 2;
    if (struck && !this.pinned) this.ahead = Math.min(3.2, this.ahead + passed * 0.9);
    const sf = Math.max(0, f.sf - 1 + i.alpha) + this.ahead * (1 - smooth(f.sf / 14)), mf = Math.max(0, f.mf - 1 + i.alpha);
    const moved = this.lastX === null || Math.abs(i.x - this.lastX) > 0.5 ? 0 : i.x - this.lastX;
    this.lastX = i.x;
    const went = this.paces; this.flow = struck ? passed : df; this.paces = false;

    if (i.scene) {
      if (i.scene.attack) { sampleClip(out, attackClip(i.scene.clip, st, i.scene.attack), i.scene.frame); guardLife(out, this.cfg.temper, this.clock(i.time), 0.4); } else if (i.scene.way !== undefined) this.gait(out, i.scene, fresh, i.time); else this.perform(out, i.scene.clip, i.scene.frame, i.time);
    } else this.stateTarget(out, i, sf, mf, moved);

    // the simulation stops within one frame, a body does not
    if (fresh && went && !this.paces && !i.scene && HALTS.has(f.state)) this.reflex.halt(clamp(this.pacing, -HALT, HALT) * (this.pacing > 0 ? smooth((i.near - 0.84) / 0.4) : 1));
    if (df > 0) this.pacing = this.paces && !i.scene ? this.pacing + ((moved / df) * 60 * f.facing - this.pacing) * (1 - Math.exp(-0.15 * df)) : 0;
    // the ground catches whoever comes down on their feet
    if (f.y > 0) this.falling = Math.max(0, -f.vy * 60);
    else if (this.falling > 0) { if (!i.scene && !['LAUNCHED', 'KNOCKDOWN', 'DEFEAT', 'GRABBED'].includes(f.state)) this.reflex.land(Math.min(9, this.falling)); this.falling = 0; }
    this.reflex.apply(out, !i.scene && df > 0 && f.y <= 0 ? (moved / df) * 60 * f.facing : 0, hurt || f.state === 'GRABBED' ? 1 : 0, this.flow / 60);

    const looking = !i.scene && ['IDLE', 'WALKING', 'BLOCKING', 'BLOCKSTUN', 'CROUCHING', 'ATTACKING', 'RUNNING', 'JUMPING'].includes(f.state);
    this.gaze += ((looking ? i.gaze : 0) - this.gaze) * Math.min(1, df * 0.12);
    out[P.hdP] += this.gaze;
    this.attention.apply(out, i.look, this.flow / 60);

    if (this.anew) this.inertia.reset(out); else if (fresh || this.turned || this.restart) this.inertia.start(out, fresh ? settle : this.restart || 14);
    // whoever stops puts the feet down where the new pose has them; in a kick or a fall they come along with the rest of the body
    if (fresh && went && !this.paces && (i.scene || !((f.state === 'ATTACKING' && /k$/.test(f.move ?? '')) || FELLED.has(f.state)))) this.inertia.plant();
    this.anew = this.turned = false; this.restart = 0;
    return this.inertia.step(out, this.flow);
  }

  /** Every fighter runs through the shared recordings at a different place. */
  private clock(t: number) { return t + this.cfg.voice * 0.37; }

  /** Intro, victory or finisher scene: a recorded act, or drawn key poses with the weight shifts of a standing person. */
  private perform(p: Pose, id: string, frame: number, time: number) {
    if (id === 'thrown') { this.hurl(p, frame / 100); return; }
    if (id === 'fallen') { this.lie(p, frame); return; }
    // hands that lie on something are tried out for every figure, no recording fits them all
    const m = id in TOUCHES ? undefined : motion(id), dance = DANCES[id];
    if (dance) { dance(p, frame / 60); return; }
    if (m?.kind === 'act') { sampleAct(p, m, frame / 60); return; }
    const clip = STAND_IN[id] ?? id, down = clip === 'knockdown' || clip === 'collapse';
    // legs that stick out of the floor never stop kicking
    const keys = sceneClip(clip, this.stance), there = keys[keys.length - 1].f;
    sampleClip(p, keys, clip === 'stuck' ? 60 * Math.abs(((frame / 60 + 1) % 2) - 1) : frame);
    if (frame > there) GESTURES[clip]?.(p, (frame - there) / 60);
    if (UPRIGHT_ANIMS.has(clip) && clip !== 'flail' && clip !== 'stuck') atEase(p, this.stance, this.clock(time), frame / 60); else standLife(p, this.clock(time), down || clip === 'flail' || clip === 'stuck' ? 0.3 : 0.9);
    if (down) tire(p, this.clock(time), 0.35);
  }

  /** An ordinary walk, `way` metres after its first step. It begins with the picture of the recording that is closest to how the legs stand now. */
  private gait(p: Pose, { clip: id, way = 0, step: s = 1, arms }: Play, fresh: boolean, time: number) {
    const m = motion(id);
    if (!m?.dist) { sampleClip(p, sceneClip('stand', this.stance), 0); atEase(p, this.stance, this.clock(time), 0); return; }
    if (fresh) this.walk = this.stride(id); else this.walk += this.keepUp(m.dist * sizeOf(this.stature) * s, this.flow, 0.01) + 1;
    this.paces = true;
    step(p, m, (this.walk + way / m.dist) % 1, this.stature, s);
    // fingers that nobody thinks about: not the same on both sides, and a little behind the swing of the arm
    const fist = m.fist ?? 0.35, swing = Math.sin(((this.walk + way / m.dist) % 1) * Math.PI * 2);
    p[P.lFist] = fist - 0.04 + 0.045 * swing; p[P.rFist] = fist + 0.05 - 0.045 * swing; p[P.lWr] += 2 + 3 * swing; p[P.rWr] += 1 - 3 * swing;
    if (!arms) return;
    // the trunk turns less when nothing swings against the legs
    const k = sceneClip(arms, this.stance), hold = k[k.length - 1].pose;
    for (let c = P.lhX; c <= P.rFist; c++) p[c] = hold[c];
    p[P.spP] += hold[P.spP]; p[P.hdP] += hold[P.hdP]; p[P.spYaw] *= 0.4; p[P.chYaw] *= 0.4;
  }

  /** metres that a thrown body was lifted off the ground when it was let go */
  private high = 0;
  /** Picks the recorded fall for a launch; a body that is hit again in the air does not come upright. */
  private takeOff(f: FighterState) {
    const g = GRAVITY * (1 + f.juggle * 0.1), vy = f.vy + g * f.sf, again = this.state === 'LAUNCHED' && f.juggle > 0;
    if (!again) this.fall.clip = this.hitClip === 'hitLeg' || vy > 0.15 ? 'slip' : 'rugpull';
    this.fall.from = again ? clamp(this.fall.now, 0.35, 0.7) : this.before === 'GRABBED' ? fallAfter(this.held) : 0;
    this.fall.now = this.fall.from;
    // whoever was held up high comes down in the course of the flight, not all at once
    if (!again) this.high = this.before === 'GRABBED' ? Math.max(0, this.inertia.shown[P.rtY]) : 0;
    this.fall.speed = g / Math.max(0.02, vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * Math.max(0, f.y))));
  }

  /** Through the air after the blow that ends a match, `u` 0..1: flat on the back half way, landing at the end. */
  private hurl(p: Pose, u: number) {
    const m = motion('rugpull'), [a, b] = FALLS.rugpull, st = this.stance;
    if (m) sampleMotion(p, m, a + (b - a) * u * u); else lerpPose(p, standPose(st), lyingPose(st), smooth(u));
    p[P.rtP] -= 34 * Math.sin(Math.PI * clamp(u));
    p[P.lFist] = p[P.rFist] = 0.25;
  }

  /** On the back after a fall, with the first part of getting up if `stand` frames are left. */
  private lie(p: Pose, sf: number, stand = Infinity) {
    const m = motion('rugpull'), up = motion('rise');
    if (!m || !up) { sampleClip(p, sceneClip('knockdown', this.stance), sf); return; }
    sampleMotion(p, m, FALLS.rugpull[1] + sf / 60);
    p[P.lFist] = p[P.rFist] = 0.3;
    const u = clamp((SIT_UP_FRAMES - stand) / SIT_UP_FRAMES);
    this.risen = SIT_UP * u;
    if (u > 0) { sampleMotion(this.tmp, up, this.risen * motionLength(up)); this.tmp[P.lFist] = this.tmp[P.rFist] = 0.3; lerpPose(p, p, this.tmp, smooth(u * 1.4)); }
  }

  private stateTarget(p: Pose, i: AnimatorInput, sf: number, mf: number, moved: number) {
    const { f, df, time } = i, { temper } = this.cfg, st = this.stance, t = this.clock(time), tired = clamp((0.34 - f.hp / f.maxHp) / 0.2);
    switch (f.state) {
      case 'IDLE': {
        const close = clamp((1.25 - i.near) / 0.4);
        p.set(STANCES[st]);
        guardLife(p, temper, t, 0.65);
        rhythm(p, st, t, 1 - 0.4 * tired, 1 - 0.7 * close);
        closeUp(p, close, f.facing < 0);
        tire(p, t, tired);
        break;
      }
      case 'WALKING': this.walkCycle(p, f, moved, i); break;
      case 'RUNNING': this.runCycle(p, f, moved, i); break;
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
        p.set(STANCES[st]);
        slip(p, clamp(sf / DODGE_FRAMES), f.dir > 0 ? 1 : -1, -f.side);
        break;
      }
      case 'ATTACKING': {
        const m = this.def.moves[f.move!];
        if (!m) { p.set(STANCES[st]); break; }
        if (i.thrown) { throwPose(p, i.thrown.id, false, st, i.thrown.t); break; }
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
      case 'GRABBED': if (i.thrown) throwPose(p, i.thrown.id, true, st, i.thrown.t); else sampleClip(p, sceneClip('grabbed', st), sf); break;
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
        p[P.rtY] += this.high * (1 - clamp(sf * fall.speed));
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
        lerpPose(p, p, this.tmp, smooth((k - 0.56) / 0.44));
        break;
      }
      case 'DIZZY': {
        const m = motion('drunk');
        if (m) {
          sampleMotion(p, m, t); p[P.lFist] = p[P.rFist] = m.fist ?? 0.3; p[P.lfY] = Math.max(0, p[P.lfY] - 0.014); p[P.rfY] = Math.max(0, p[P.rfY] - 0.014);
          // the bodies here are heavier at the top than the one that was recorded: they sway a little less far beyond their feet
          p[P.hipX] += ((p[P.lfX] + p[P.rfX]) / 2 - p[P.hipX]) * 0.06; p[P.hipZ] += ((p[P.lfZ] + p[P.rfZ]) / 2 - p[P.hipZ]) * 0.06;
          break;
        }
        p.set(standPose(st));
        const a = time * 2.4;
        p[P.hipX] += 0.05 * Math.sin(a); p[P.hipZ] += 0.04 * Math.cos(a * 0.9); p[P.hipY] -= 0.05 + 0.02 * Math.sin(a * 2);
        p[P.spP] += 14 + 7 * Math.sin(a * 0.9 + 1); p[P.spR] += 8 * Math.sin(a); p[P.hdP] += 16 + 12 * Math.sin(a * 1.1); p[P.hdR] += 16 * Math.sin(a + 0.8); p[P.hdYaw] += 14 * Math.cos(a);
        p[P.lhZ] += 0.12; p[P.rhZ] += 0.1; p[P.lhX] += 0.04 * Math.sin(a + 2); p[P.rhX] += 0.04 * Math.sin(a + 3); p[P.lKn] = 0.25; p[P.rKn] = 0.2;
        break;
      }
      case 'VICTORY': this.perform(p, this.cfg.victory, sf, time); break;
      case 'DEFEAT': {
        if (this.down === 'front') sampleClip(p, sceneClip('collapse', st), sf);
        else if (this.down === 'back') this.lie(p, this.before === 'LAUNCHED' ? sf : 40);
        else { sampleClip(p, sceneClip(this.cfg.defeat, st), sf); standLife(p, t, 0.35); }
        tire(p, t, 0.35);
        break;
      }
    }
  }

  /** In the last `frames` before the ground the legs reach for it. */
  private touchDown(p: Pose, f: FighterState, frames: number) {
    if (f.vy >= 0) return;
    const n = (f.vy + Math.sqrt(f.vy * f.vy + 2 * GRAVITY * Math.max(0, f.y))) / GRAVITY, w = smooth((frames - n) / (frames - 1.5)), to = STANCES[this.stance];
    if (w <= 0) return;
    // the trunk turns along with the hips and takes the arms with it, otherwise a hand would be left behind the back
    const turn = (wrap(to[P.hipYaw] - p[P.hipYaw]) * w * Math.PI) / 180, c = Math.cos(turn), s = Math.sin(turn);
    for (const h of [P.lhX, P.rhX]) { const x = p[h], z = p[h + 2]; p[h] = x * c + z * s; p[h + 2] = z * c - x * s; }
    for (const k of LEGS) { const v = k === P.hipY ? -0.02 : k === P.lfP ? 14 : k === P.rfP ? 26 : to[k], d = v - p[k]; p[k] += (isAngle(k) ? wrap(d) : d) * w; }
  }

  /** How this figure gets on in a fight: heels take another walk than flat shoes, and whoever is slow runs heavily. */
  private get walks(): string { return this.stature.heels ? 'advanceHeels' : 'advance'; }
  private get runs(): string { return this.stature.heels ? 'sprint' : this.cfg.stats.speed < 5 ? 'run' : 'dash'; }

  /** Goes on in a gait by `on` metres, below 0 backwards; returns how long the steps are at that speed. */
  private goOn(m: Motion, on: number, f: FighterState, df: number, share = 1, most?: number): number {
    const k = this.stature.scale * sizeOf(this.stature), v = f.sf <= 1 ? Math.abs(f.vx) * 60 : df > 0 ? (Math.abs(on) / df) * 60 : this.going * k;
    this.going = f.sf <= 1 ? v / k : this.going + (v / k - this.going) * (1 - Math.exp(-0.2 * df));
    const s = stepAt(this.going, speedOf(m), most) * share;
    const by = on / (m.dist! * k * s);
    this.walk = (((this.walk + by + this.keepUp((m.dist! * k * s) / this.stature.scale, df, Math.abs(by) * 0.6)) % 1) + 1) % 1; this.paces = true;
    return s;
  }
  /**
   * The first steps after standing are shorter than those of the gait, and a foot that stands is not moved. So the gait is: it goes on faster
   * or slower until its foot is where the real one stands. `far` is how many metres a cycle has, `most` the share of one it may be ahead at once.
   */
  private keepUp(far: number, df: number, most: number): number { return clamp((this.lag / far) * (1 - Math.exp(-0.25 * df)), -most, most); }

  /** Walks with the guard up, driven by the way the body covers. Backwards the same steps run the other way round, as they do in people. */
  private walkCycle(p: Pose, f: FighterState, moved: number, i: AnimatorInput) {
    // whoever turns back in the middle of a step does not change their gait from one picture to the next
    const to = f.dir < 0 ? -1 : 1, on = (this.course = f.sf <= 1 ? to : this.course + (to - this.course) * (1 - Math.exp(-0.16 * i.df))), m = motion(this.walks);
    p.set(STANCES[this.stance]);
    guardLife(p, this.cfg.temper, this.clock(i.time), 0.35);
    // without the recordings the stance is pushed along and footing.ts lets the feet follow
    if (m) {
      const s = this.goOn(m, moved * f.facing, f, i.df, 1 - (1 - BACKWARDS) * (0.5 - 0.5 * on)), w = smooth(this.going / (0.45 * speedOf(m)));
      // whoever gets no further, at the edge of the stage or against the other one, stands
      if (w < 1) this.still.set(p);
      step(this.tmp, m, this.walk, this.stature, s, RISE);
      march(p, this.tmp, habit(m).mean, on);
      if (w < 1) { lerpPose(p, this.still, p, w); this.paces = w > 0.5; }
    }
    closeUp(p, clamp((1.2 - i.near) / 0.4) * 0.6, false);
    tire(p, i.time, clamp((0.34 - f.hp / f.maxHp) / 0.2));
  }

  /**
   * Phase of a gait whose legs are closest to where they are now, so that a walk begins with the picture that is there already. What stands on
   * the ground counts most. Whoever goes on starts with the foot in front, whoever goes back with the one behind, unless the other one is much closer.
   */
  private stride(id: string, dir = 0): number {
    const m = motion(id), now = this.inertia.shown, q = this.tmp;
    if (!m) return 0;
    let best = 0, least = Infinity;
    for (let n = 0; n < 48; n++) {
      step(q, m, n / 48, this.stature, 1);
      let d = 0.3 * (q[P.hipY] - now[P.hipY]) ** 2 + (dir * (n - 24) < 0 ? 0.01 : 0);
      for (const y of [P.lfY, P.rfY]) d += (q[y + 1] - q[P.hipZ] - now[y + 1] + now[P.hipZ]) ** 2 * (q[y] < 0.005 ? 3 : 1) + (q[y] - now[y]) ** 2;
      if (d < least) { least = d; best = n / 48; }
    }
    return best;
  }

  private runCycle(p: Pose, f: FighterState, moved: number, i: AnimatorInput) {
    const m = motion(this.runs);
    if (!m) { p.set(STANCES[this.stance]); guardLife(p, this.cfg.temper, this.clock(i.time), 0.35); return; }
    const s = this.goOn(m, moved * f.facing, f, i.df, 1, LONGEST);
    step(p, m, this.walk, this.stature, s);
    // hands that run along are half closed, and never both alike
    const swing = Math.sin(this.walk * Math.PI * 2);
    p[P.lFist] = 0.46 + 0.05 * swing; p[P.rFist] = 0.53 - 0.05 * swing; p[P.lWr] += 4 * swing; p[P.rWr] -= 4 * swing;
  }
}
