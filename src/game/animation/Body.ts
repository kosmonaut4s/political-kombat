import { type Object3D, Quaternion, Vector3 } from 'three';
import type { CharacterConfig } from '@/game/characters/types';
import type { FighterDef, FighterState, HitLevel, MoveDef } from '@/game/combat/types';
import { floats, HELD, putAway } from '@/game/effects/props/held';
import { above, advance, otherHand, reachOf, type Spot, spotOf, strokeOf, untilLow, willLand, willMeet } from './aim';
import type { Look } from './attention';
import { Animator, FLUNG, type Limb, type Play, strikingLimb, timing } from './Animator';
import { SWING } from './arms';
import { Catch } from './catch';
import { Footing } from './footing';
import { type Side, SIDES } from './joints';
import { SOFT, STRIDE, UPRIGHT } from './legs';
import { type Capsule, inCapsule } from './limbs';
import { mirrorPose, P, POSE_SIZE, type Pose } from './pose';
import type { PoseRig } from './PoseRig';
import type { Zone } from './reflex';
import { type Grip, type Lead, Slack } from './slack';
import { Spring, Steady } from './springs';
import { gripOf, HOLDS, type Hold, prepareThrow, type ThrowId, throwOf, throwWay } from './throws';
import { type Obstacle, Tool } from './tool';
import { laysOf } from './touch';

export interface ViewTransform {
  /** added to the simulated position */
  x: number; y: number; z: number;
  /** extra rotation of the whole body: yaw in radians, pitch around the hips */
  yaw: number; pitch: number;
  /** slapstick deformation */
  sx: number; sy: number;
  visible: boolean;
}
export const identityTransform = (): ViewTransform => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, sx: 1, sy: 1, visible: true });

export interface BodyFrame {
  prev: FighterState;
  cur: FighterState;
  alpha: number;
  /** simulation frames that passed since the last picture (0 during hit-stop) */
  df: number;
  dt: number;
  time: number;
  /** hit-stop frames left */
  freeze: number;
  /** what the eyes are on: the opponent, or a place in the room */
  target: { x: number; eye: number; z?: number };
  /** how far somebody who is not in a fight turns their head towards `target`, 0..1 */
  look?: number;
  /** the other fighter, for fists and feet that meet them */
  foe?: Body;
  scene: Play | null;
  transform: ViewTransform;
}
/** What the simulation says about a blow. */
export interface Impact { x: number; y: number; dmg: number; heavy: boolean; level: HitLevel }

const way = { on: 0, left: 0 };
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };
const LIMBS: Limb[] = ['hand_l', 'hand_r', 'foot_l', 'foot_r'];
const OTHER: Record<Limb, Limb> = { hand_l: 'hand_r', hand_r: 'hand_l', foot_l: 'foot_r', foot_r: 'foot_l' };

/** how firmly hands and feet are led in every state; the rest is `CALM` */
const CALM: Grip = [30, 0.85, 0], TIGHT: Grip = [46, 0.95, 0];
const HANDS: Partial<Record<FighterState['state'], Grip>> = {
  HITSTUN: [15, 0.5, 1.5], LAUNCHED: [10, 0.4, 3], KNOCKDOWN: [12, 0.5, 5], DEFEAT: [12, 0.6, 3], GRABBED: [13, 0.55, 2], DIZZY: [14, 0.55, 2], GETTING_UP: [20, 0.8, 0], BLOCKING: TIGHT, BLOCKSTUN: [26, 0.6, 0], RUNNING: [24, 0.8, 0],
};
const FEET: Partial<Record<FighterState['state'], Grip>> = { LAUNCHED: [15, 0.5, 1], KNOCKDOWN: [16, 0.6, 2], DEFEAT: [20, 0.8, 0], GRABBED: [14, 0.6, 1], JUMPING: [26, 0.8, 0] };
/** metres the body may be away from a standing foot before it takes a step */
const REACH: Partial<Record<FighterState['state'], number>> = { IDLE: 0.09, WALKING: 0.24, RUNNING: 0.3, ATTACKING: 0.17, HITSTUN: 0.12, BLOCKSTUN: 0.13, DIZZY: 0.13, VICTORY: 0.12, DODGING: 0.16 };
/** states in which somebody stands, or is pushed back without leaving the ground */
const STANDS: ReadonlySet<FighterState['state']> = new Set(['GETTING_UP', 'IDLE', 'CROUCHING', 'BLOCKING', 'HITSTUN', 'BLOCKSTUN', 'DIZZY']);
/** distance between the middles of two heads, in metres, below which both lean back */
const HEADS = 0.27;
/** how far two who stand close to each other move out of one line, and at which distance */
const LANE = { from: 1.3, over: 0.4, wide: 0.13 };
/** metres a side step goes to the side */
const ASIDE = 0.58;
/** diving past somebody: metres between the middles of both bodies on the way, more in front of a chest with its arms than behind a back; how far such a dive goes; the distance at which there is room for both on one line again; metres the other one makes room */
const PAST = { back: 0.7, front: 0.86, goes: 1.42, clear: 0.74, room: 0.12 };
/** metres per frame a body may move more than its speed says; what is more than that comes from the simulation, which has moved two bodies out of each other */
const SHOVE = 0.05;
/** states in which the simulation does so */
const SHOVED: ReadonlySet<FighterState['state']> = new Set(['IDLE', 'WALKING', 'RUNNING', 'CROUCHING', 'BLOCKING', 'HITSTUN', 'BLOCKSTUN', 'ATTACKING', 'JUMPING', 'GETTING_UP']);
/** metres a fist or foot stays with the place it has hit when that is knocked away */
const FOLLOW = 0.14;
/** metres a limb that has got into somebody is moved out at most in one picture: what is deeper comes free with them */
const OUT = 0.24;
/** metres per second a foot of somebody who is knocked off their feet flies at most: it does not change to the other side of a body it lies against within one picture */
const FLIES = 15;
/** from this distance on a body is looked for, in metres */
const NEAR = 0.16;
/** how far fingers are bent that lie around something thick */
const PALMS = 0.2;
/** Places on a body that blows are meant for: joint, distance from it upwards and to the front, depth of the body in front of that. */
const PLACES: Record<Exclude<Spot, 'shin' | 'ankle'>, readonly [joint: string, up: number, front: number, depth: number]> = {
  face: ['head', -0.015, 0.03, 0.08], jaw: ['head', -0.055, 0.03, 0.07], chin: ['head', -0.09, 0.05, 0.03], chest: ['spine_03', 0.04, 0.03, 0.11], belly: ['spine_01', 0.06, 0.03, 0.11],
};
const p0 = new Vector3(), p1 = new Vector3(), p2 = new Vector3(), way3 = new Vector3(), way4 = new Vector3(), way5 = new Vector3(), p3 = new Vector3(), swung = new Vector3(), low = new Vector3(), n = new Vector3(), dir = new Vector3(), q0 = new Quaternion();
/**
 * A foot in a hand, in its unposed axes, for somebody who looks to the right: where the palm looks, which way across the shoe the fingers go on, how far
 * before that edge the middle of the palm lies, in metres, and how far along the foot, in shares of the way from ankle to ball. A high kick is taken at the
 * side of the shoe, where the fingers close around the edge of the sole; a low one is stopped by the flat hand on the ball of the foot, clear of the heel.
 * Both times the palm lies along the forearm, and the wrist stays straight.
 */
const CAUGHT = { high: { look: [1, 0, 0], on: [0, -1], edge: 0, along: 0.5 }, low: { look: [-0.49, 0.85, -0.2], on: [-0.866, -0.5], edge: 0.05, along: 1 } } as const;
/** half the height of a shoe at its waist, how round its edges are, and what a palm keeps away from it: always, and until the fingers close; in metres */
const SHOE = { half: 0.04, round: 0.015, skin: 0.008, open: 0.02 };
/** height above the ground up to which a kick is caught as a low one, for a body of normal size; in metres */
const LOW = 1.15;
const TURN = Math.PI * 2, ACROSS = new Vector3(1, 0, 0);
/** radians per second a body turns round at most, and how much longer the way past the camera may be */
const SPIN = 34, LONG = 4.2;
/** radians by which a body turns after somebody who dives past it */
const GLANCE = 0.42;
/** Everybody turns round past the camera, unless that is much the longer way: whoever has gone past the other one keeps an eye on them. */
const shortest = (by: number, most: number): number => (Math.abs(by) > most ? by - Math.sign(by) * TURN : by);
const vectors = (): Record<Limb, Vector3> => ({ hand_l: new Vector3(), hand_r: new Vector3(), foot_l: new Vector3(), foot_r: new Vector3() });
/** blows whose hand does not strike itself: the elbow or the shoulder does */
const SHORT = new Set(['elbow', 'shoulder']);
/** Where a hand that is flung about has to stay, in metres to its own side of the chest: below the shoulders it may get a little across, beside the head it goes past that, not through the face. */
const STRAY = { low: -0.18, high: 0, across: -0.06, beside: 0.17 };

/** Everything about a fighter that moves: place, heading and the pose of the skeleton. Needs neither meshes nor a browser. */
export class Body implements Lead {
  readonly anim: Animator;
  readonly rig: PoseRig;
  readonly feet = new Footing();
  readonly slack = new Slack();
  /** in a fall and on the stage a hand that swings on is kept from going through the body; in the fight that would only make it jump */
  private kept = false;
  /** the palm of a hand that throws lies on something of the other one */
  private lies = false;
  /** hammer, club or whatever else is swung with both hands */
  readonly tool = new Tool();
  /** interpolated position on stage; `z`, towards the camera, only for side steps, the fight goes on along one line */
  x = 0;
  y = 0;
  z = 0;
  private readonly sideways = new Spring();
  private lane = 0;
  /** metres out of the way while somebody dives past the other one, 0 as soon as there is room again */
  private past = 0;
  /** metres between where the simulation has put this body at once and where it still is on its way there, and the place of the last picture */
  private readonly shoved = new Spring();
  private placed = 0;
  /** whether a blow of this body is still going to land */
  private strikes = false;
  private readonly side: 1 | -1;
  readonly height: number;
  readonly eye: number;
  facing: 1 | -1;
  /** speed of hands and feet on the stage in metres per second */
  readonly speed = vectors();
  private ends = vectors();
  /** where the feet were in the last picture, on the stage */
  private readonly trail = { l: new Vector3(), r: new Vector3() };
  private yaw: number;
  private group: Object3D;
  root: Object3D;
  private cfg: CharacterConfig;
  private def: FighterDef;
  /** the pose as it goes to the skeleton */
  private shown: Pose = new Float32Array(POSE_SIZE);
  private f: FighterState | null = null;
  private foe: Body | null = null;
  /** strength with which the striking limb is led onto the opponent after a hit, 0..1 */
  private touch = 0;
  private touching = false;
  /** what is done to every limb because of the opponent, in metres on the stage: along `x` kept away or led onto them, `y` and `z` to the place the blow is meant for */
  private push = vectors();
  /** way from wrist and ankle to the middle of what strikes */
  private tip = vectors();
  /** part of the opponent the blow is meant for, where it is on the stage, and how far the limb is led there, 0..1 */
  private spot: Spot | null = null;
  private readonly target = new Vector3();
  /** where that part was when the blow landed: a fist goes along with a head that gives way, but not after a body that flies off */
  private readonly mark = new Vector3();
  private home = 0;
  /** metres of body between that place and the surface the blow meets */
  private deep = 0;
  /** metres the whole body goes along to get there, and whether it does so for a kick */
  private lunge = 0;
  private kicks = false;
  /** a kick above the knees that nobody catches */
  private high = false;
  /** share by which the blow is kept short because the opponent is closer than it reaches, and metres the hips stay behind so that the leg has room to unfold */
  private short = 0;
  private room = 0;
  /** metres the shoulder leans back because the fist has been stopped too close to it for the arm to bend that far */
  private tight = 0;
  private cramped = 0;
  /** metres by which somebody who strikes from above comes down further than the simulation says, so that fist or foot arrive */
  private sink = 0;
  /** landing on the opponent: how firmly both feet stand on the shoulders, 0..1, how far the body goes along to be above them, and how much deeper it has to come */
  private perch = 0;
  private aside = 0;
  private under = 0;
  private readonly perches: Record<Side, Vector3> = { l: new Vector3(), r: new Vector3() };
  /** height of the shoulders in the last picture */
  private readonly stood: Record<Side, number> = { l: 0, r: 0 };
  /** seconds since the last picture */
  private passed = 0;
  /** false until the body has been placed for the first time */
  private ready = false;
  private limb: Limb | null = null;
  /** the line on which a blow comes to the guard: its height, how far it is to the left of the body, and how much the arms go there */
  private guardY = 0;
  private guardX = 0;
  private guard = 0;
  /** how far ahead of the hands of a guard a fist has been stopped by them; null while it is not */
  private stay: number | null = null;
  /** the throw this body takes part in, as thrower or as the one who is held, and how far it has got in frames */
  private thrown: { id: ThrowId; held: boolean; t: number } | null = null;
  private readonly role: { id: ThrowId; held: boolean; t: number } = { id: 'shove', held: false, t: 0 };
  /** metres the throw takes the body away from its place in the fight, and what it was away when the hands closed */
  private readonly off = { x: new Spring(), z: new Spring() };
  private readonly was = { x: 0, z: 0 };
  /** metres somebody who is struck gives way because the other one stands too close */
  private crowded = 0;
  /** how this figure throws */
  readonly throws: ThrowId;
  /** the raised hand of a counter, and whoever holds a limb of this body */
  readonly catch = new Catch();
  /** where the palm that catches a kick looked in the last picture, on the stage, and whether that kick is a low one */
  private readonly faced = new Vector3();
  private low = false;
  /** time of the picture this body has been moved for */
  private now = 0;
  captor: Body | null = null;
  private readonly left = new Vector3();
  /** what is swung with both hands and meets the raised hand */
  private stems: Tool | null = null;
  /** from the wrist or ankle that is held to the end of the fist or foot */
  private readonly bound = new Vector3();
  caught: Limb | null = null;
  /** the blow is going to a raised hand and not to the body behind it */
  private stopped = false;
  /** metres somebody who was caught in the air is still above the ground, and how fast they come down */
  private above = 0;
  private falls = 0;
  /** by how many metres the head makes room for that of the opponent */
  private back = 0;
  /** whoever is thrown stands face to face: the left hand holds their right shoulder */
  private crossed = true;

  /** `group` stands on the stage, `root` inside it is turned and holds the skeleton. */
  constructor(cfg: CharacterConfig, def: FighterDef, rig: PoseRig, height: number, side: 0 | 1, group: Object3D, root: Object3D) {
    this.anim = new Animator(cfg, def);
    this.throws = throwOf(cfg.id);
    this.cfg = cfg; this.def = def; rig.arms.touch.lays = laysOf(cfg.id);
    this.rig = rig; this.height = height; this.eye = height * 0.93; this.group = group; this.root = root;
    this.facing = side ? -1 : 1; this.side = side ? -1 : 1;
    this.yaw = (this.facing * Math.PI) / 2;
    this.feet.scale = rig.scale; this.anim.stature = rig.legs.stature;
    rig.lead = this;
  }

  /** Where the present blow is led to on the stage and which limb goes there; null when there is none that is going to meet. */
  get aimed(): { at: Vector3; limb: Limb | null } | null { return this.home > 0.02 && this.spot ? { at: this.target, limb: this.limb } : null; }

  /** Places in its own space at which this body is held by something that carries it: the joint of the hips, what each fist closes around, and the ankles. Nothing of it swings after or gives way then. */
  hold: { hip: Vector3; /** degrees the trunk leans back; without it the pose says so */ back?: number; /** how much of that counts, the rest says the pose; all of it without this */ sure?: number; hands: Record<Side, Vector3>; feet: Record<Side, Vector3> } | null = null;

  /** The next picture follows a cut: the body is at its new place and in its new pose at once. */
  cut() { this.moved = true; this.anim.cut(); }
  private moved = false;
  private seen = true;

  /** World position of a joint after the last update. */
  joint(name: string, out: Vector3): Vector3 { return out.copy(this.rig.joint(name)).applyMatrix4(this.root.matrixWorld); }

  update(i: BodyFrame) {
    const { cur: f, prev, alpha, df, dt, time } = i, xf = i.transform, { root, group, feet, slack, rig } = this;
    this.now = time;
    // whoever is taken hold of is at once where the hands want them; on the picture they are pulled there
    const seized = f.state === 'GRABBED' && !i.scene, jump = this.moved || (xf.visible && !this.seen) || (Math.abs(f.x - prev.x) > 0.5 && !seized), a = i.freeze > 0 || jump || seized ? 1 : alpha, was = this.x;
    this.moved = false; this.seen = xf.visible;
    this.x = prev.x + (f.x - prev.x) * a;
    this.y = prev.y + (f.y - prev.y) * a;
    this.y -= Math.min(this.sink, this.y * 0.6);
    this.comeApart(f, jump || seized || !!i.scene, df, df > 0 ? dt : 0);
    this.x += this.aside;
    this.comeDown(f, prev, jump, df > 0 ? dt : 0);
    this.partner(f, i, was, jump, df > 0 ? dt : 0);
    this.passed = dt; this.f = f; this.foe = i.foe?.ready && !i.scene ? i.foe : null;
    if (f.facing !== this.facing) { this.facing = f.facing; this.anim.flip(); }
    this.stepAside(f, a, jump || !!i.scene, df > 0 ? dt : 0);
    // whoever stands beside the line of attack still faces the other one
    this.turn(f, i.target.x, jump, dt);
    if (jump) { feet.reset(); slack.reset(); rig.settle(); this.catch.drop(); for (const l of LIMBS) { this.fix[l].set(0, 0, 0); this.steady[l].fix.reset(); this.steady[l].push.reset(); } }

    const carries = !!this.foe && this.foe.perch > 0.5, shake = i.freeze > 0 && !carries && (f.state === 'HITSTUN' || f.state === 'LAUNCHED' || f.state === 'BLOCKSTUN') ? Math.sin(time * 190) * Math.min(0.013, 0.004 * i.freeze) : 0;
    const dist = Math.max(0.5, Math.abs(i.target.x - this.x));
    const gaze = Math.max(-22, Math.min(22, (Math.atan2(this.eye + this.y - i.target.eye, dist) * 180) / Math.PI)) * 0.75;
    this.anim.lag = feet.lag / rig.scale;
    const pose = this.anim.update({ f, x: this.x, y: this.y, df, alpha: i.freeze > 0 ? 1 : alpha, time, scene: i.scene, thrown: this.thrown, gaze, near: dist, look: i.look === undefined ? null : this.regard(i, i.look) });

    // the stop shakes the picture of somebody who has been kicked, not the place where the other one feels them: the bent leg that lies there would throw its knee about
    const kicked = !!this.foe?.limb?.startsWith('foot'), felt = kicked ? 0 : shake;
    group.position.set(this.x + felt + xf.x, this.y + xf.y, this.z + xf.z);
    root.rotation.set(0, this.yaw + xf.yaw, 0);
    root.position.set(0, 0, 0);
    if (xf.pitch) {
      // tumble around the hips instead of the feet
      const h = this.height * 0.54 + pose[P.hipY] * rig.scale, front = this.facing * pose[P.hipZ] * rig.scale, a = -this.facing * xf.pitch;
      root.rotation.set(0, 0, a);
      root.position.set(front - Math.cos(a) * front + Math.sin(a) * h, h - Math.sin(a) * front - Math.cos(a) * h, 0);
      root.rotateY(this.yaw + xf.yaw);
    }
    root.scale.set(xf.sx, xf.sy, xf.sx);
    group.updateMatrix(); root.updateMatrix();
    root.matrixWorld.multiplyMatrices(group.matrix, root.matrix);

    // --- what the body does by itself
    const flow = this.anim.flow / 60, level = !xf.pitch && xf.sx === 1 && xf.sy === 1 && xf.y > -1e-3, plain = level && xf.y < 1e-3, m = f.state === 'ATTACKING' && f.move && !i.scene ? this.def.moves[f.move] : undefined;
    rig.floor = level ? -(this.y + xf.y) : -Infinity;
    rig.ground = plain ? feet : null;
    if (!plain) feet.reset();
    feet.x = this.x + felt + xf.x; feet.z = this.z + xf.z; feet.drift = this.sideways.v; feet.yaw = this.yaw + xf.yaw; feet.dt = flow; feet.airborne = this.y > 0.002;
    feet.speed = df > 0 && !jump ? ((this.x - was) / df) * 60 : 0;
    if (i.scene) this.stroll(feet, jump, dt); else this.trod.known = false;
    feet.paces = this.anim.paces; feet.falls = !i.scene && (f.state === 'LAUNCHED' || f.state === 'KNOCKDOWN');
    const leisure = !!i.scene && !i.scene.attack && !FLUNG[i.scene.clip], tall = feet.paces || feet.halts ? STRIDE : leisure ? UPRIGHT : SOFT;
    rig.arms.swing = leisure ? SWING.leisure : SWING.fight;
    rig.legs.soft = jump ? tall : rig.legs.soft + (tall - rig.legs.soft) * Math.min(1, dt * (feet.paces ? 18 : 7));
    feet.reach = i.scene ? (i.scene.way === undefined ? 0.12 : 0.28) : REACH[f.state] ?? 0.12; feet.stands = !i.scene && (STANDS.has(f.state) || (f.state === 'DODGING' && !f.side && Math.abs(feet.speed) < 0.5) || (!!m && !m.drive && !m.leap && (!!m.projectile || !m.hits.length)));
    feet.rush = !!m?.drive;
    feet.others = i.foe && !i.scene && !this.thrown && this.y < 0.05 && i.foe.y < 0.05 && Math.abs(i.foe.x - this.x) < 1.5 ? i.foe.feet : null; feet.side = this.side;
    feet.kicks = m && this.limb?.startsWith('foot') ? (this.limb === 'foot_r' ? 1 : 0) : -1;
    slack.at(root.matrixWorld); slack.dt = flow;
    const as = i.scene ? FLUNG[i.scene.clip] : f.state;
    slack.hands = (as && HANDS[as]) ?? CALM; slack.feet = (as && FEET[as]) ?? CALM; slack.most = as === 'LAUNCHED' || as === 'KNOCKDOWN' ? 0.45 : 0.28; this.kept = !!i.scene || slack.most > 0.4;
    this.strike(f, m, i, flow);
    this.cover(f, i.dt);

    if (this.facing < 0) mirrorPose(this.shown, pose); else this.shown.set(pose);
    if (this.hold) { const { hip } = this.hold, o = rig.joints.rest.get('pelvis')!; this.shown[P.hipX] = hip.x / rig.scale; this.shown[P.hipY] = (hip.y - o.y) / rig.scale; this.shown[P.hipZ] = (hip.z - o.z) / rig.scale; if (this.hold.back !== undefined) { const { back, sure = 1 } = this.hold; this.shown[P.hipP] += (back * -0.8 - this.shown[P.hipP]) * sure; this.shown[P.spP] += (back * -0.2 - this.shown[P.spP]) * sure; } }
    rig.held = this.hold?.hands ?? null;
    this.seize(m, i);
    this.giveWay(this.shown, jump);
    this.reachOut(this.shown);
    this.wield(m, f, i);
    for (const l of LIMBS) this.extra[l].set(0, 0, 0);
    this.before();
    rig.apply(this.shown, dt);
    // now that the joints are bent it shows whether something has got into the opponent after all: then once more, with the goals moved out
    // and a palm that has hold of somebody lies there the way the hand is turned now, not the way it was
    if (this.foe && (this.touches(this.foe) || this.lies)) { this.undo(); slack.dt = 0; feet.dt = 0; rig.apply(this.shown, dt, true); }
    if (this.tool.caught) for (let n = 0; n < 3 && this.tool.k > 0; n++) {
      // the hand may not have got quite to where it was meant to be, the tool lies against it all the same. From where that hand lets go of it, it goes back to whoever swung it until it is gone
      if (!this.tool.kept) { if (n === 0) this.left.x -= this.facing * 3.6 * dt; } else if (this.captor?.stems) { const { catch: { at, was }, stems } = this.captor, s = this.captor.facing < 0 ? 'r' : 'l'; if (stems.flat) this.captor.palm(s, this.left); else this.captor.grip(this.left, s); if (this.captor.now < this.now) this.left.add(at).sub(was); }
      this.tool.yield(this.shown, rig.scale, this.grip(p1), root.matrixWorld, this.left);
      this.along(); this.undo(); slack.dt = 0; feet.dt = 0; rig.apply(this.shown, dt, true);
    } else if (this.tool.k > 0) {
      // a blow that has knocked somebody away lies against them while the picture stands still, then it goes on down
      const o = this.foe && Math.abs(this.foe.x - this.x) < 2.3 ? this.foe : null, flung = this.tool.touched && o?.f?.state === 'LAUNCHED';
      const solid = !o || (flung && i.freeze <= 0) ? null : flung ? o.torso : o.solid;
      swung.copy(this.tool.dir);
      this.tool.meet(this.grip(p1), root.matrixWorld, i.dt * 60, solid, o ? o.joint('neck_01', low) : low);
      // whoever is stopped in mid-swing has both hands where the shaft is, not where it would have been
      for (let n = 0; n < 2 && swung.dot(this.tool.dir) < 0.9995; n++) {
        swung.copy(this.tool.dir); this.along(); this.undo(); slack.dt = 0; feet.dt = 0; rig.apply(this.shown, dt, true);
        this.tool.settle(this.grip(p1), root.matrixWorld, solid);
      }
    }
    for (const s of SIDES) { slack.reached('hand', s, rig.arms[s].wrist, this.push[`hand_${s}`]); slack.reached('foot', s, rig.legs[s].ankle, this.push[`foot_${s}`]); }
    group.position.x += shake - felt; group.updateMatrixWorld(true);
    if (kicked) root.matrixWorld.copy(slack.place);
    for (const s of SIDES) {
      this.tip[`hand_${s}`].copy(this.joint(`hand_${s}`, p0)).sub(this.joint(`lowerarm_${s}`, p1)).setLength(0.075 * rig.scale);
      this.tip[`foot_${s}`].copy(this.joint(`foot_${s}`, p0)).sub(this.joint(`calf_${s}`, p1)).setLength(0.06 * rig.scale);
    }
    for (const s of SIDES) this.joint(`foot_${s}`, this.trail[s]);
    this.ready = true;
    if (flow > 0) for (const l of LIMBS) { this.joint(l, p0); this.speed[l].copy(p0).sub(this.ends[l]).divideScalar(flow); this.ends[l].copy(p0); }
  }

  /** Direction from the eyes to what somebody looks at, seen from their body; a pose is drawn for somebody who faces right. */
  private regard(i: BodyFrame, k: number): Look {
    const { transform: xf, target: t } = i, dx = t.x - this.x - xf.x, dz = (t.z ?? 0) - this.z - xf.z, turn = this.yaw + xf.yaw;
    this.sight.yaw = ((Math.atan2(dx, dz) - turn) * 180 * this.facing) / Math.PI;
    this.sight.pitch = (Math.atan2(this.eye + this.y + xf.y - t.eye, Math.max(0.4, Math.hypot(dx, dz))) * 180) / Math.PI; this.sight.k = k;
    return this.sight;
  }
  private readonly sight: Look = { yaw: 0, pitch: 0, k: 0 };

  /** On a free stage the place comes from the transform: how fast it changes is what the feet have to keep up with. */
  private stroll(feet: Footing, jump: boolean, dt: number) {
    const { trod: s } = this, still = jump || dt <= 0 || !s.known;
    feet.speed = still ? 0 : (feet.x - s.x) / dt; feet.drift = still ? 0 : (feet.z - s.z) / dt;
    s.x = feet.x; s.z = feet.z; s.known = true;
  }
  private readonly trod = { x: 0, z: 0, known: false };

  /** Turns the body to whoever stands across from it. */
  private turn(f: FighterState, x: number, jump: boolean, dt: number) {
    const { foe, facing } = this, on = f.state === 'DODGING' && this.past > 0 && foe;
    // two who swing round each other turn with the swing, which keeps them face to face already
    const off = foe && this.thrown?.id !== 'whirl' ? foe.z - this.z : 0;
    const beside = Math.atan2(off, Math.max(0.7, Math.abs(x - this.x))), passing = !!foe && (this.past > 0 || foe.past > 0);
    // while one of them goes past the other only the eyes follow: the feet stay on the line, on which they stand again in a moment
    let want = (facing * Math.PI) / 2 - facing * (passing && f.state !== 'ATTACKING' ? clamp(beside, -GLANCE, GLANCE) : beside);
    // whoever dives past somebody looks where they are going until they are past, and turns round to them while they get up
    if (on) want = (foe.x - this.x) * facing > -0.3 ? (facing * Math.PI) / 2 : Math.atan2(foe.x - this.x, off);
    // a blow that is on its way does not follow somebody who dives past it
    else if (foe && foe.past > 0 && f.state === 'ATTACKING') want = this.yaw;
    if (jump) { this.yaw = want; return; }
    const by = shortest(want - this.yaw, on ? Math.PI : LONG) * (1 - Math.exp(-17 * dt));
    this.yaw += clamp(by, -SPIN * dt, SPIN * dt);
    if (Math.abs(this.yaw) > Math.PI) this.yaw -= Math.sign(this.yaw) * TURN;
  }

  /** Two bodies that have ended up in each other are moved apart by the simulation from one picture to the next. Here they go there. */
  private comeApart(f: FighterState, jump: boolean, df: number, dt: number) {
    const s = this.shoved, went = this.x - this.placed, more = went - f.vx * df;
    const m = f.state === 'ATTACKING' && f.move ? this.def.moves[f.move] : null, t = m && timing(m);
    this.placed = this.x; this.strikes = !!t && f.mf <= t.s + t.a;
    if (jump || !this.ready) { s.reset(); return; }
    // a blow that is still going to land needs both bodies where the simulation has them: whoever is run into goes along with the charge
    if (df > 0 && SHOVED.has(f.state) && !this.strikes && !this.foe?.strikes && Math.abs(more) > SHOVE * df && more * went > 0) s.x -= more;
    this.x += s.step(0, this.y > 0 || (this.foe && this.foe.y > 0) ? 28 : 18, 1, dt);
  }

  /** A side step leaves the line of attack and comes back to it, faster out than back. */
  private stepAside(f: FighterState, a: number, jump: boolean, dt: number) {
    const s = this.sideways, t = f.sf - 1 + a, out = f.state === 'DODGING' && f.side && t < 19, ahead = this.foe && !this.thrown ? (this.foe.x - this.x) * this.facing : Infinity;
    // whoever dives towards the other one goes round them, on the side they are on already, and comes back to the line when there is room
    if (f.state === 'DODGING') { if (f.dir > 0 && t < 5 && ahead > 0 && !this.past) this.past = Math.max(0, Math.sqrt(Math.max(0, (this.side > 0 ? PAST.front : PAST.back) ** 2 - Math.max(0, ahead - PAST.goes) ** 2)) - 2 * LANE.wide - PAST.room); }
    else if (jump || Math.abs(ahead) > PAST.clear) this.past = 0;
    const room = this.past || (this.foe && this.foe.past > 0 && !this.thrown ? PAST.room : 0);
    if (jump) s.reset(); else s.step((out ? f.side * ASIDE : this.side * room) * this.rig.scale, out ? 19 : this.past ? 30 : room ? 25 : 8.5, out ? 0.9 : 1, dt);
    // both show their chests to the camera, so both have the same leg in front: close to each other these two would need the same place
    const near = this.foe && !this.thrown && !this.catch.ready && !this.foe.catch.ready ? smooth((LANE.from - Math.abs(this.foe.x - this.x)) / LANE.over) : 0;
    this.lane = jump ? near : damp(this.lane, near, 9, dt);
    this.z = (Math.abs(s.x) < 1e-4 ? 0 : s.x) + this.off.z.x + this.side * LANE.wide * this.lane * this.rig.scale;
  }

  /** A throw moves both bodies away from their places in the fight. When the hands have let go, they come back to them while the one flies and the other straightens up. */
  private partner(f: FighterState, i: BodyFrame, was: number, jump: boolean, dt: number) {
    const { off, role: p } = this, foe = i.foe, held = f.state === 'GRABBED', runs = !i.scene && !jump && !!foe && (held || (f.state === 'ATTACKING' && f.move === 'throw')), began = this.thrown?.held === held;
    if (jump) { off.x.reset(); off.z.reset(); }
    // the simulation keeps whoever is held at arm's length and lets go of them a little further away: on the picture they do not jump there
    if (held && runs && foe.f) this.x = foe.f.x + foe.f.facing * 0.62;
    if (!runs) {
      if (this.thrown?.held && !jump) { const flies = f.vx * 60; off.x.x = was + flies * dt - this.x; off.x.v = 0; }
      this.thrown = null;
      // whoever is struck from very close by gives way, so that there is room for two pairs of legs
      const by = foe?.f?.state === 'ATTACKING' && foe.f.move ? foe.def.moves[foe.f.move].anim : null, hit = !i.scene && !jump && by && by !== 'powerup' && by !== 'throw' && (f.state === 'HITSTUN' || f.state === 'LAUNCHED' || f.state === 'BLOCKSTUN');
      if (foe && hit && this.ready) this.crowded = clamp(this.crowded + clamp((SHORT.has(by) ? 0.56 : 0.64) * this.rig.scale - Math.abs(foe.joint('pelvis', p0).x - this.joint('pelvis', p1).x), -0.03, 0.05), 0, 0.24);
      else this.crowded = 0;
      off.x.step(-f.facing * (this.crowded + this.tool.apart + this.tool.recoil), hit ? 24 : this.tool.apart > 0 ? 15 : 8, 1, i.freeze > 0 && hit ? i.dt : dt); off.z.step(0, 8, 1, dt); this.x += off.x.x;
      return;
    }
    if (!began) { prepareThrow(held ? foe.throws : this.throws, foe.anim.stance, this.anim.stance); this.was.x = was - this.x; this.was.z = off.z.x; }
    p.id = held ? foe.throws : this.throws; p.held = held; p.t = Math.max(0, (held ? f.sf : f.mf) - 1 + (i.freeze > 0 ? 1 : i.alpha));
    this.thrown = p;
    throwWay(p.id, held, p.t, way);
    // ahead of the thrower, who looks the other way than the one who is held
    const k = smooth(p.t / 8), on = held ? -f.facing * (way.on - 0.62) : f.facing * way.on, x = this.was.x * (1 - k) + on * (held ? k : 1), z = this.was.z * (1 - k) - way.left * (held ? k : 1);
    if (dt > 0) { off.x.v = clamp((x - off.x.x) / dt, -7, 7); off.z.v = clamp((z - off.z.x) / dt, -7, 7); }
    off.x.x = x; off.z.x = z;
    this.x += x;
  }

  /** Something swung with both hands leads them. */
  private wield(m: MoveDef | undefined, f: FighterState, i: BodyFrame) {
    const { tool, rig: { arms: { grasp }, scale }, facing } = this, mf = Math.max(0, f.mf - 1 + (i.freeze > 0 ? 1 : i.alpha)), frames = i.dt * 60, back = -this.off.x.x * facing;
    const dist = this.foe ? Math.abs(this.foe.x - this.x) - back : 0, hit = m?.hits[0];
    if (m && tool.begin(m.anim, m.prop, `${m.id}${f.chain}`, timing(m), mf, facing, frames, i.freeze > 0 && this.touching)) tool.lead(this.shown, scale, this.foe ? dist - (hit ? advance(m, hit, mf, dist) : 0) : null, frames, back);
    // a tool that has been caught stays in the hands of whoever swung it until the other one lets go of it
    else if (tool.caught && tool.k > 0) tool.carry(this.shown, scale, this.captor?.catch.grip ?? 0, frames);
    else tool.end();
    // what is held in one hand has no way of its own: the fingers only close around it
    const single = m?.prop && HELD[m.prop] && !floats(m) ? smooth(mf / 5) * (1 - smooth((mf - putAway(m)) / 7)) : 0;
    for (const s of SIDES) {
      const leads = s === (facing < 0 ? 'l' : 'r'), k = leads ? tool.k : tool.both, grip = leads ? Math.max(k, single) : k;
      grasp[s].k = k; grasp[s].join = leads ? 0 : k; grasp[s].flat = false; if (k > 0) this.slack.firm[s] = Math.max(this.slack.firm[s], k);
      if (grip <= 0) continue;
      const fist = s === 'l' ? P.lFist : P.rFist, close = s === 'l' ? P.lGrip : P.rGrip;
      // what is too thick to close a hand around it lies between both palms
      if (k > 0 && tool.wide) this.shown[fist] += (PALMS - this.shown[fist]) * k; else this.shown[close] = Math.max(this.shown[close], grip);
    }
    this.along();
    this.lies = false;
    if (this.foe && this.thrown && !this.thrown.held) for (const s of SIDES) {
      const g = this.gripOf(s); if (!g || g.k <= 0) continue;
      if (g.at === 'push' || g.at === 'hand') this.lay(this.foe, s, g.at, g.k);
      this.lies ||= g.at === 'push' || g.at === 'hand' || g.at === 'sleeve';
    }
    const kick = this.foe && (this.foe.captor === this ? this.foe.caught : this.catch.ready && this.foe.stopped ? this.foe.limb : null);
    this.stems = null;
    if (this.catch.reach > 0 && this.foe && (this.foe.captor === this ? this.foe.tool.caught : this.catch.ready && this.foe.tool.due > 0)) this.stem(this.foe.tool, this.catch.reach);
    if (this.catch.reach > 0 && kick?.startsWith('foot')) { this.clasp(this.foe!, kick, this.catch.reach); this.lies = true; }
    const alone = single > 0 && tool.k <= 0 ? HELD[m!.prop!]! : undefined;
    if (alone?.way) {
      const { dir: to } = grasp[facing < 0 ? 'l' : 'r'], tip = (alone.tips ?? 0) * clamp(this.shown[P.hdP] / -30);
      to.set(alone.way[0] * facing, alone.way[1], alone.way[2]).normalize(); if (tip) to.applyAxisAngle(ACROSS, -tip);
      grasp[facing < 0 ? 'l' : 'r'].k = single;
    }
  }
  /** Both hands turn to the shaft as it lies now. */
  private along() { const { tool, rig: { arms: { grasp } } } = this; for (const s of SIDES) { grasp[s].dir.copy(tool.bar); grasp[s].off.copy(tool.mate); } }
  /** An open hand that pushes lies flat on their chest, the fingers up, and one that is shaken on the palm of the other. */
  private lay(foe: Body, s: Side, at: Hold, k: number) {
    const to = this.rig.arms.grasp[s];
    if (at === 'push') foe.front(to.dir).negate(); else foe.palmar(foe.facing > 0 ? 'l' : 'r', to.dir).negate();
    to.dir.transformDirection(this.slack.inverse); to.k = k; to.flat = true; to.rise = at === 'push' ? 0.5 : 0;
  }
  /** The palm turns to the face of a hammer or to a pole, and a fist to a thin shaft. */
  private stem(tool: Tool, k: number) {
    this.stems = tool;
    const to = this.rig.arms.grasp[this.facing < 0 ? 'r' : 'l']; to.flat = tool.flat; to.rise = 0; to.k = k;
    if (tool.flat) to.dir.copy(tool.coming).negate(); else to.dir.copy(tool.lies);
    to.dir.transformDirection(this.slack.inverse); this.lies ||= tool.flat;
  }
  /** The palm turns to the shoe of a kick that it catches. */
  private clasp(foe: Body, limb: Limb, k: number) {
    const to = this.rig.arms.grasp[this.facing < 0 ? 'r' : 'l'], [x, y, z] = (this.low ? CAUGHT.low : CAUGHT.high).look;
    n.set(x * this.facing, y, z).applyQuaternion(foe.rig.joints.turn.get(limb)!).transformDirection(foe.root.matrixWorld); to.dir.copy(n);
    // whoever is moved after this body has not turned their foot yet: it goes on turning as it did, until it is held
    const on = foe.now < this.now && this.faced.lengthSq() > 0 ? (1 - this.catch.fingers) ** 2 : 0; to.dir.multiplyScalar(1 + on).addScaledVector(this.faced, -on).normalize(); this.faced.copy(n);
    to.dir.transformDirection(this.slack.inverse); to.k = k; to.flat = true; to.rise = 0;
  }
  /** Where the hand of `by` holds this foot, seen from its ankle on the stage: at the waist of the shoe, `clear` metres away from it. */
  private shoe(limb: Limb, out: Vector3, by: Body, clear: number): Vector3 {
    const { joints: { rest, turn }, scale, limbs } = this.rig, { look, on, edge, along } = by.low ? CAUGHT.low : CAUGHT.high, s = limb === 'foot_l' ? 'l' : 'r', z = (rest.get(`ball_${s}`)!.z - rest.get(limb)!.z) * along;
    // the sole there, from edge to edge
    let y = 0, l = 0, r = 0, heel = 0, l1 = 0, r1 = 0, ball = 0;
    for (const p of limbs?.sole[s].foot ?? []) { y = Math.min(y, p.y); if (p.z < 0) { l = Math.min(l, p.x); r = Math.max(r, p.x); heel = p.z; } else { l1 = Math.min(l1, p.x); r1 = Math.max(r1, p.x); ball = p.z; } }
    const u = clamp((z - heel) / Math.max(1e-3, ball - heel)); l += (l1 - l) * u; r += (r1 - r) * u;
    // towards the fingers almost to the edge, against the look of the palm out to the surface
    const round = SHOE.round * scale, wide = Math.max(0, (r - l) / 2 - round), high = SHOE.half * scale - round, far = wide * Math.abs(on[0]) + high * Math.abs(on[1]) + round - edge * scale, off = wide * Math.abs(look[0]) + high * Math.abs(look[1]) + round + SHOE.skin + clear;
    out.set((l + r) / 2 + (on[0] * far - look[0] * off) * by.facing, y + SHOE.half * scale + on[1] * far - look[1] * off, z);
    const long = out.length(); return out.applyQuaternion(turn.get(limb)!).transformDirection(this.root.matrixWorld).multiplyScalar(long);
  }
  /** Where a palm looks, on the stage. */
  private palmar(s: Side, out: Vector3): Vector3 { return out.copy(this.rig.arms.fingers.axis(s, 'back')).negate().applyQuaternion(this.rig.joints.turn.get(`hand_${s}`)!).transformDirection(this.root.matrixWorld); }
  /** Straight out of the chest, which looks at the ceiling once they fall. */
  private front(out: Vector3): Vector3 { return this.joint('upperarm_l', out).sub(this.joint('upperarm_r', way3)).cross(this.joint('neck_01', way4).sub(this.joint('spine_01', way3))).normalize(); }
  /** Share of the fist by which a hand keeps its distance: one that lies flat on them is thin. */
  private thick(s: Side): number { const { flat, k } = this.rig.arms.grasp[s]; return flat ? 0.85 - 0.65 * k : 0.85; }
  private gripOf(s: Side) { const { thrown } = this; return thrown && gripOf(thrown.id, (s === 'l') === this.facing > 0 ? 'l' : 'r', thrown.t); }
  /** Middle of the palm on the stage, where another palm lies on it, `deep` millimetres in front of the bones. */
  private palm(s: Side, out: Vector3, deep = 13): Vector3 {
    const { joints: { pos, turn }, arms: { fingers } } = this.rig, { size } = fingers.rest(s), hand = `hand_${s}`;
    return out.copy(fingers.axis(s, 'along')).multiplyScalar(80 * size).addScaledVector(fingers.axis(s, 'back'), -deep * size).applyQuaternion(turn.get(hand)!).add(pos.get(hand)!).applyMatrix4(this.root.matrixWorld);
  }
  /** Where the fist closes around something that is held, on the stage. */
  private grip(out: Vector3, s: Side = this.facing < 0 ? 'l' : 'r'): Vector3 {
    const { joints: { pos, turn }, arms: { fingers } } = this.rig, hand = `hand_${s}`;
    return out.fromArray(fingers.rest(s).hold as number[]).applyQuaternion(turn.get(hand)!).add(pos.get(hand)!).applyMatrix4(this.root.matrixWorld);
  }
  /** What strikes of something that is swung with both hands, on the stage: its far end or the middle of its head. */
  toolEnd(out: Vector3): Vector3 { return out.copy(this.tool.dir).transformDirection(this.root.matrixWorld).multiplyScalar(this.tool.strikes).add(this.grip(p1)); }
  /** Middle between the feet on the stage. */
  get place(): Vector3 { return this.group.position; }
  /** This body as an obstacle for something on the stage. */
  readonly solid: Obstacle = (p, r) => this.gap(p.applyMatrix4(this.slack.inverse), r);
  /** The same without arms and legs: those of somebody who has been knocked away do not hold up a hammer. */
  readonly torso: Obstacle = (p, r) => (this.rig.trunk ? Math.min(NEAR, this.rig.trunk.distance(p.applyMatrix4(this.slack.inverse)) - r) : NEAR);

  /** Whoever is stopped in the middle of a jump does not stand on the ground from one picture to the next. */
  private comeDown(f: FighterState, prev: FighterState, jump: boolean, dt: number) {
    if (jump) this.above = 0; else if (f.state === 'HITSTUN' && prev.y - f.y > 0.12) { this.above = prev.y - f.y; this.falls = 1.2; }
    if (this.above <= 0) return;
    this.falls += 15 * dt; this.above = Math.max(0, this.above - this.falls * dt);
    this.y += this.above;
  }
  /** The raised hand of a counter: is a blow on its way to it, and what does it do with what it has caught. */
  private seize(m: MoveDef | undefined, i: BodyFrame) {
    const { catch: c, foe, facing } = this, mf = Math.max(0, (this.f?.mf ?? 0) - 1 + (i.freeze > 0 ? 1 : i.alpha)), scale = this.rig.scale;
    if (c.grip <= 0) this.low = c.at.y - this.y < LOW * scale;
    const swung = foe?.captor === this ? foe.tool.caught : c.grip <= 0 && this.awaits(foe);
    c.step(m, mf, i.freeze > 0, swung ? foe!.tool.due : foe?.stopped ? foe.home : 0, facing, c.at.y - this.y < scale, scale, i.dt, swung);
    // the fingers close around it, as far as an arm or a shoe lets them; on a sole they stay almost flat
    if (c.grip > 0) {
      const o = facing < 0 ? P.rSide - P.lSide : 0, fist = facing < 0 ? P.rFist : P.lFist, foot = foe?.captor === this && !!foe.caught?.startsWith('foot'), flat = swung ? foe!.tool.flat : foot && this.low;
      this.shown[fist] += ((flat ? 0.15 : 0.3) - this.shown[fist]) * c.fingers; const x = (flat ? P.lOpen : P.lGrip) + o; if (!foot || flat) this.shown[x] = Math.max(this.shown[x], (flat ? 1 : 0.42) * c.fingers);
    }
    if (c.reach <= 0) this.faced.set(0, 0, 0);
    if (this.captor && this.captor.catch.grip <= 0) { this.captor = null; this.caught = null; }
  }

  /** Is something on its way that is swung with both hands? Then the hand goes to where it can stop it. */
  private awaits(foe: Body | undefined | null): boolean {
    const f = foe?.f, m = f?.state === 'ATTACKING' && f.move ? foe!.def.moves[f.move] : undefined;
    if (!foe || !f || !m || !this.f || !this.catch.ready || foe.tool.due <= 0 || !m.hits.length || !willMeet(f, m, m.hits[0], f.mf, this.f, this.def, 0.1)) return false;
    this.halt(foe); return true;
  }
  /** Finds the place where the raised hand meets the tool of `by`. */
  private halt(by: Body) {
    const k = this.rig.scale, s = this.joint(`upperarm_${this.facing < 0 ? 'r' : 'l'}`, way4), to = way5.copy(s);
    to.x += this.facing * 0.44 * k; to.y += 0.04 * k; to.z += (this.joint('neck_01', p0).z - s.z) * 0.5;
    const face = this.joint('head', p0); face.y += 0.07 * k;
    by.tool.offer(by.grip(p3), by.root.matrixWorld, s, to, 0.5 * k, this.torso, face, this.catch.at);
  }

  /** Two heads never share one place: whoever is that close to the other one leans back, both by the same amount. */
  private giveWay(p: Pose, jump: boolean) {
    const foe = this.foe, r = HEADS * this.rig.scale;
    let miss = -0.02;
    if (foe && Math.abs(foe.x - this.x) < 1.6) {
      const a = this.joint('head', p0), b = foe.joint('head', p1), aside = Math.hypot(a.y - b.y, a.z - b.z), room = Math.sqrt(Math.max(0, r * r - aside * aside));
      if (room > 0) miss = room - (b.x - a.x) * this.facing;
    }
    // they lean away from the end of what they have stopped
    const over = this.catch.grip > 0 && foe?.tool.caught ? 0.02 - foe.tool.beside(foe.grip(p2), foe.root.matrixWorld, this.torso) : -1;
    if (over > miss) miss = Math.min(over, this.back < 0.16 ? 0.12 : 0);
    // what is missing now is missing although the head has already been moved by `back`
    this.back = jump ? 0 : clamp(this.back + clamp(miss * 0.4, -0.015, 0.05), 0, 0.26);
    if (this.back <= 0) return;
    p[P.hipZ] -= this.back * 0.35; p[P.spP] -= this.back * 62; p[P.hdP] += this.back * 24;
  }

  /** The arms of a guard go to where the blow is coming and close around that line. */
  private cover(f: FighterState, dt: number) {
    const foe = this.foe, up = f.state === 'BLOCKING' || f.state === 'BLOCKSTUN';
    if (!up || !foe || foe.home <= 0 || !foe.limb || foe.spot === 'shin' || foe.spot === 'ankle') return;
    const to = p0.copy(foe.target).applyMatrix4(this.slack.inverse), fresh = this.guard <= 0;
    this.guard = Math.max(this.guard, smooth(foe.home * 1.4));
    this.guardY = fresh ? foe.target.y : damp(this.guardY, foe.target.y, 30, dt); this.guardX = fresh ? to.x : damp(this.guardX, to.x, 30, dt);
  }

  /** Which limb strikes, how exactly it is led, and whether it is to reach the opponent. */
  private strike(f: FighterState, m: MoveDef | undefined, i: BodyFrame, flow: number) {
    const { slack } = this, mf = Math.max(0, f.mf - 1 + (i.freeze > 0 ? 1 : i.alpha));
    slack.firm.l = slack.firm.r = 0; this.limb = null; this.rig.striker = null;
    this.guard = Math.max(0, this.guard - flow * 5);
    if (!m) { this.touch = Math.max(0, this.touch - flow * 9); this.touching = false; this.alight(null, 0, i); this.homeIn(null, 0, 0, i.dt); return; }
    const stroke = m.hits.length ? strokeOf(m, mf) : 0, main = strikingLimb(m, this.cfg), l = otherHand(m, stroke) ? OTHER[main] : main, limb = this.facing < 0 ? OTHER[l] : l, t = timing(m), firm = smooth((mf - t.s + 6) / 4) * (1 - smooth((mf - t.s - t.a) / 7));
    // two hands on one thing move as one
    slack.firm.l = limb === 'hand_l' || m.prop ? firm : 0; slack.firm.r = limb === 'hand_r' || m.prop ? firm : 0;
    if (limb.startsWith('hand') && mf < t.s + t.a + 6) this.rig.striker = limb.slice(-1) as Side;
    // feet that come down from above are not led along the stage
    if (m.kind !== 'throw' && !m.prop && !m.projectile && m.anim !== 'stomp') this.limb = limb;
    if (this.foe && (m.kind !== 'throw' || mf < 1)) this.crossed = (this.joint('upperarm_l', p0).z < this.joint('upperarm_r', p1).z) !== (this.foe.joint('upperarm_l', p0).z < this.foe.joint('upperarm_r', p1).z);
    this.touch = this.touching && (i.freeze > 0 || mf < t.s + t.a + 2) ? Math.min(1, this.touch + i.dt * 26) : Math.max(0, this.touch - flow * 9);
    if (this.touch === 0) this.touching = false;
    this.alight(m, mf, i);
    this.homeIn(this.limb ? m : null, stroke, mf, i.dt);
  }

  /** Somebody comes down on the opponent: both feet are led onto the shoulders, the knees take up the weight, and from there the body jumps off again. */
  private alight(m: MoveDef | null, mf: number, i: BodyFrame) {
    const { foe, f, touching: on, rig: { scale, joints } } = this, h = m?.hits[0];
    let k = 0, aside = 0; this.under = 0;
    if (m?.leap?.onto && h && f && f.y > 0 && foe?.f && (on || willLand(f, h, mf, foe.f, foe.def))) {
      const since = on ? mf - f.contactAt : -untilLow(f, above(f, h, foe.f, foe.def));
      k = smooth((since + 6) / 5) * (1 - smooth((since - 2) / 5));
      // the weight arrives while the picture stands still, and the legs are stretched again when they push off
      const bend = on ? 0.3 * smooth((h.stop - i.freeze) / (h.stop * 0.6)) * (1 - smooth(since / 3)) : 0;
      aside = (foe.x - f.x) * 0.8 * k;
      // they go down with whoever has to carry them
      if (since <= 0.5) for (const s of SIDES) this.shoulder(s, foe);
      for (const s of SIDES) this.under = Math.max(this.under, this.sink + (p0.copy(joints.pos.get(`thigh_${s}`)!).applyMatrix4(this.root.matrixWorld).distanceTo(this.perches[s]) - 0.84 * scale * (1 - bend)) * (on ? 1 : 0.6));
      this.under = clamp(this.under, 0, 0.6) * smooth((since + 5) / 4) * (since > 0 ? 1 - smooth(since / 4) : 1);
    }
    this.perch += clamp(k - this.perch, -14 * i.dt, 24 * i.dt); this.aside += clamp(aside - this.aside, -1.6 * i.dt, 3 * i.dt);
  }
  /** Where the ankle is when the foot of this side stands on the opponent. */
  private shoulder(s: Side, foe: Body) {
    // face to face the left foot stands on their right shoulder
    const t = foe.facing === this.facing ? s : s === 'l' ? 'r' : 'l', to = this.perches[s];
    foe.joint(`upperarm_${t}`, to).lerp(foe.joint('neck_01', p1), 0.25);
    // the surface is looked for from above
    p0.copy(to); p0.y += 0.24;
    const down = foe.ahead(p0, n.set(0, -1, 0), 0.03, 0, 0.3);
    to.y += (down === null ? 0.05 : 0.21 - down) + 0.07 * this.rig.scale;
    // the opponent moves after this body: shoulders that give way are followed to where they are going to be
    const y = to.y; if (this.touching) to.y -= clamp(this.stood[s] - y, 0, 0.09);
    this.stood[s] = y;
  }

  /** Blow number `i` is led to the part of the opponent it is meant for, if it is going to meet them at all; what the limb cannot reach the whole body has to bring. */
  private homeIn(m: MoveDef | null, i: number, mf: number, dt: number) {
    const { foe, f, facing } = this, h = m?.hits[i], spot = m && h && foe?.f && f ? spotOf(m, i) : null;
    let k = 0, way = 0, down = 0, bent = 0;
    if (m && h && spot && foe?.f && f && (this.touching || willMeet(f, m, h, mf, foe.f, foe.def, 0.1))) {
      const size = this.rig.scale, foot = !!this.limb?.startsWith('foot'), rises = spot === 'chin', air = f.y > 0;
      this.spot = spot; this.kicks = foot; this.stopped = foe.catch.ready && spot !== 'shin' && spot !== 'ankle';
      this.high = foot && !this.stopped && spot !== 'shin' && spot !== 'ankle';
      const straight = foot || rises, top = this.y + size * (foot ? 1.45 : rises ? 1.75 : 1.56), most = foot ? 0.18 : m.kind === 'light' ? (SHORT.has(m.anim) ? 0.3 : 0.2) : 0.28, reach = reachOf(m) * size, drive = advance(m, h, mf, (foe.f.x - f.x) * facing);
      // metres that the arm or the leg does not reach by itself; upwards or downwards it does not get as far
      const lack = () => { const arm = 0.56 * size, off = straight ? 0 : Math.min(arm * 0.8, Math.abs(Math.min(this.target.y, top) - this.y - 1.28 * size)); return (this.target.x - this.x) * facing - drive - this.deep - reach + arm - Math.sqrt(arm * arm - off * off); };
      this.deep = this.stopped ? foe.offer(spot, this.x, this.target, foot) : foe.part(spot, this.x, this.target);
      // the ankle is led there, and the hand takes the foot by its shoe
      if (this.stopped && foot && foe.catch.grip <= 0) foe.catch.at.add(this.shoe(this.limb!, p0, foe, SHOE.open)).sub(this.tip[this.limb!]);
      // nobody strikes far above their own shoulders: whoever is too tall or too far away gets it on the chest
      const over = air || straight || this.stopped ? 0 : smooth(Math.max((this.target.y - top) / (0.05 * size), (lack() - most) / 0.06));
      if (over > 0) { this.deep += (foe.part('chest', this.x, low) - this.deep) * over; this.target.lerp(low, over); }
      if (this.touching && mf > h.at - 0.5) { const off = p0.copy(this.target).sub(this.mark), l = off.length(), most = FOLLOW * size; if (l > most) this.target.copy(this.mark).addScaledVector(off, most / l); } else this.mark.copy(this.target);
      const high = air ? above(f, h, foe.f, foe.def) : 0, d = air ? Math.min(mf - h.at, -untilLow(f, high)) : mf - h.at, late = d - (this.touching ? 2 : 1);
      k = smooth((d + 5) / 5) * (1 - smooth(late / 6));
      if (air) {
        // once this body is low enough, the way from shoulder or hip to the target may still be longer than the limb
        const s = this.limb!.slice(-1), from = this.joint(foot ? `thigh_${s}` : `upperarm_${s}`, p0);
        from.y -= high; from.x += f.vx * Math.max(0, -d);
        const miss = d > -10 ? from.distanceTo(this.target) - this.deep - (foot ? 0.865 : 0.66) * size : -1;
        down = clamp(this.sink + miss * 0.6, 0, 0.34);
        way = foot ? clamp(this.lunge + miss * 0.4, 0, 0.16) : 0.2 * k;
      } else {
        this.target.y = Math.min(this.target.y, top);
        // a guard is met before the body behind it: the attacker does not have to come as close
        const miss = lack() - (foe.guards && !this.stopped && !foot ? 0.14 * size : 0), back = 1 - smooth(late / 9);
        way = clamp(miss, 0, most) * smooth((d + 7) / 7) * back;
        bent = clamp(-miss / reach, 0, 0.55) * smooth((d + 9) / 7) * back;
      }
    }
    this.sink += clamp(Math.max(down, this.under) - this.sink, -1.6 * dt, (this.perch > 0 ? 4.8 : 3.2) * dt);
    this.home += clamp(k - this.home, -9 * dt, 22 * dt);
    if (this.home <= 0) { this.spot = null; this.stopped = false; }
    this.lunge += clamp(way - this.lunge, -1.5 * dt, 3.4 * dt);
    this.short += clamp(bent - this.short, -4 * dt, 8 * dt);
    this.room += clamp((this.high && f && f.y <= 0.02 ? Math.min(0.17, this.short * 0.65) : 0) - this.room, -2.6 * dt, 5.2 * dt);
  }
  /** The raised hand of a counter waits for a blow in front of the part it is meant for, as far as the arm is long enough. Returns 0: there is nothing in front of a palm. */
  private offer(spot: Spot, from: number, out: Vector3, kick: boolean): number {
    const k = this.rig.scale, deep = this.part(spot, from, out), s = this.joint(`upperarm_${this.facing < 0 ? 'r' : 'l'}`, p0);
    // the hand under a low kick needs room in front of the belly
    out.x += this.facing * (deep + (kick ? out.y - this.y < LOW * k ? 0.32 : 0.24 : 0.17) * k); out.y = clamp(out.y, this.y + 0.84 * k, this.y + 1.58 * k); out.z += (s.z - out.z) * 0.5;
    const off = p1.copy(out).sub(s), most = 0.5 * k;
    if (off.length() > most) out.copy(s).add(off.setLength(most));
    if (this.catch.grip <= 0) this.catch.at.copy(out);
    return 0;
  }
  /** Where a part of this body is, for a blow that comes from `from`. Returns how much body there is in front of it. */
  private part(spot: Spot, from: number, out: Vector3): number {
    const k = this.rig.scale;
    if (spot === 'shin' || spot === 'ankle') {
      const near = (s: Side) => Math.abs(this.joint(`calf_${s}`, p0).x + this.joint(`foot_${s}`, p1).x - 2 * from), s = near('l') < near('r') ? 'l' : 'r';
      out.copy(this.joint(`calf_${s}`, p0)).lerp(this.joint(`foot_${s}`, p1), spot === 'shin' ? 0.5 : 0.85);
      return 0.05 * k;
    }
    const [joint, up, front, depth] = PLACES[spot];
    out.set(0, up * k, front * k).applyQuaternion(this.rig.turn(joint, q0)).add(this.rig.joint(joint)).applyMatrix4(this.root.matrixWorld);
    return depth * k;
  }
  /** The body follows a blow that would end short: hips and trunk go along, the foot in front steps under them. */
  private reachOut(p: Pose) {
    const l = this.lunge;
    // with the opponent close by the hips stay behind and the trunk leans back. A kick from the crouch has the other leg in the way
    if (this.room > 0) { p[P.hipZ] -= this.room; p[P.spP] -= this.room * 45; }
    this.tight = clamp(this.tight + clamp((this.limb && this.home > 0 ? this.cramped : -0.1) * 0.5, -1.4 * this.passed, 5.5 * this.passed), 0, 0.26); this.cramped = -0.1;
    if (this.tight > 0) { p[P.hipZ] -= this.tight * 0.75; p[P.spP] -= this.tight * 60; }
    if (l < 0.002) return;
    if (this.kicks) { p[P.hipZ] += l * 0.95; p[P.spP] -= l * 24; return; }
    if (this.y > 0.02) { p[P.hipP] += l * 90; p[P.spP] += l * 40; return; }
    p[P.hipZ] += l * 0.72; p[P.hipY] -= l * 0.24; p[P.spP] += l * 52;
    const front = this.facing < 0 ? P.rfX : P.lfX;
    if (p[front + 1] < 0.03) p[front + 2] += l * 0.9;
  }

  // ---------------------------------------------------------------- the rig asks for the last word on every limb
  hand(s: Side, goal: Vector3) {
    const { foe, guard, thrown, facing } = this, limb: Limb = `hand_${s}`;
    if (guard > 0) {
      const k = smooth(guard), size = this.rig.scale;
      // the wrists cross the line of the blow a little above it, so that it meets both forearms
      goal.y += clamp(this.guardY - this.y + 0.05 * size - goal.y, -0.26 * size, 0.14 * size) * k;
      goal.x += clamp(this.guardX + (s === 'l' ? 0.05 : -0.05) * size - goal.x, -0.16 * size, 0.16 * size) * k;
    }
    const meant = this.outward(s, goal).x;
    this.slack.hand(s, goal);
    const at = this.outward(s, goal), k = this.rig.scale, least = !this.kept ? -Infinity : Math.min(meant, (STRAY.across + (STRAY.beside - STRAY.across) * smooth((at.y / k - STRAY.low) / (STRAY.high - STRAY.low))) * k);
    if (at.x < least) goal.addScaledVector(p0.set(s === 'l' ? 1 : -1, 0, 0).applyQuaternion(q0), least - at.x);
    if (this.arrested(goal, limb, 0.042)) { this.moveOut(goal, limb); return; }
    // a hand that opens comes off the shoe before it goes back, or it would go through it
    const off = foe?.captor === this && foe.caught?.startsWith('foot') ? (1 - this.catch.grip) * 0.07 * k : 0;
    // the middle of the palm meets the blow, the wrist is where the hand as it is turned puts it
    if (this.catch.reach > 0 && s === (facing < 0 ? 'r' : 'l')) { this.take(goal, limb, (this.stems && !this.stems.flat ? this.grip(p1, s) : this.palm(s, p1)).negate().add(this.joint(limb, p0)).add(this.catch.at).addScaledVector(this.faced, -off), this.catch.reach); return; }
    if (foe && thrown && !thrown.held) {
      const g = this.gripOf(s);
      if (g && g.k > 0) goal.applyMatrix4(this.slack.place).lerp(this.holdOn(foe, g.at, s, p0), g.k).applyMatrix4(this.slack.inverse);
    }
    const fist = this.rig.limbs?.fist[s].r ?? 0.05;
    if (foe && thrown) this.push[limb].set(0, 0, 0); else this.meet(goal, limb, fist);
    if (foe) this.keepOut(foe, goal, limb, fist * this.thick(s)); else this.fix[limb].set(0, 0, 0);
    if (this.limb === limb && !(this.f?.move && SHORT.has(this.def.moves[this.f.move].anim))) this.cramped = 0.3 * this.rig.scale - goal.distanceTo(this.rig.joint(`upperarm_${s}`));
  }
  /** A place seen from the neck in the axes of the chest, x to the side of this arm. Leaves the turn of the chest in `q0`. */
  private outward(s: Side, goal: Vector3): Vector3 { const at = way3.copy(goal).sub(this.rig.joint('neck_01')).applyQuaternion(this.rig.turn('spine_03', q0).invert()); q0.invert(); if (s === 'r') at.x = -at.x; return at; }
  /** What keeps this limb out of the opponent changes only as fast as somebody could move it, so that nothing jumps from one side of them to the other. */
  private keepOut(foe: Body, goal: Vector3, limb: Limb, r: number) {
    const fix = this.fix[limb], was = way4.copy(goal).applyMatrix4(this.slack.place);
    this.stopAt(foe, goal, limb, r); this.moveOut(goal, limb);
    const by = way5.copy(goal).applyMatrix4(this.slack.place).sub(was).sub(fix), l = by.length(), most = (this.limb === limb ? 24 : 8 + 1.2 * this.speed[limb].length()) * this.passed;
    if (l > most && this.passed > 0) by.multiplyScalar(most / l);
    if (this.passed > 0) this.steady[limb].fix.step(by, 0.01, this.touch > 0.8 ? 0.6 : 1.4);
    fix.add(by); goal.copy(was).add(fix).applyMatrix4(this.slack.inverse);
  }
  private readonly fix = vectors();
  private readonly steady = Object.fromEntries(LIMBS.map((l) => [l, { push: new Steady(), fix: new Steady(), at: new Vector3(), by: new Vector3() }])) as Record<Limb, { push: Steady; fix: Steady; at: Vector3; by: Vector3 }>;
  /** What was done to the limbs up to the last picture; `undo` takes the present one back, so that it can be drawn once more. */
  private before() { for (const l of LIMBS) { const s = this.steady[l]; s.at.copy(this.push[l]); s.by.copy(this.fix[l]); s.push.keep(); s.fix.keep(); } }
  private undo() { for (const l of LIMBS) { const s = this.steady[l]; this.push[l].copy(s.at); this.fix[l].copy(s.by); s.push.back(); s.fix.back(); } }
  /**
   * No limb goes through the opponent: on its way from the shoulder or the hip it stops where it meets them, and from there it goes on
   * along their surface as far as it gets towards its goal.
   */
  private stopAt(foe: Body, goal: Vector3, limb: Limb, r: number) {
    const { trunk } = foe.rig;
    if (!trunk || Math.abs(foe.x - this.x) > 1.7) return;
    const { place, inverse } = this.slack, into = foe.slack.inverse, to = p2.copy(goal).applyMatrix4(place).add(this.tip[limb]).applyMatrix4(into), from = this.joint(`${limb.startsWith('hand') ? 'upperarm' : 'thigh'}_${limb.slice(-1)}`, low).applyMatrix4(into), long = from.distanceTo(to);
    if (long < 0.02) return;
    let t = 0, free = foe.gap(from, r);
    // a shoulder or a hip that touches them already starts from their surface, otherwise the limb would come out on the far side
    if (free < 0) { foe.pushOut(from, r); free = foe.gap(from, r); }
    let out = free > -0.01;
    for (let k = 0; k < 24; k++) {
      if (out && free < 0.004) break;
      if (t >= 1) return;
      t = Math.min(1, t + Math.max(out ? 0.01 : 0.03, free * 0.95) / long);
      free = foe.gap(way3.copy(from).lerp(to, t), r); out ||= free > 0.004;
    }
    const p = way3;
    // a blow ends at the arms of a guard, it does not look for a way around them
    if (!foe.guards || this.limb !== limb) { for (let k = 0; k < 4; k++) { p.lerp(to, 0.5); foe.pushOut(p, r); } foe.pushOut(p, r); }
    goal.copy(p.applyMatrix4(foe.root.matrixWorld).sub(this.tip[limb])).applyMatrix4(inverse);
  }
  /** Metres by which a hand or a foot is moved because hand, forearm, shin or shoe were inside the opponent. */
  private readonly extra = vectors();
  private touches(foe: Body): boolean {
    const { limbs, joints: { pos, turn } } = this.rig, into = foe.slack.inverse, k = this.rig.scale;
    if (!limbs || !foe.rig.trunk || Math.abs(foe.x - this.x) > 1.7) return false;
    let any = false;
    const look = (limb: Limb, at: Vector3, r: number, share: number) => {
      at.applyMatrix4(this.root.matrixWorld);
      const q = p2.copy(at).applyMatrix4(into);
      const arms = foe.guards && limb !== this.limb && limb !== this.caught;
      if (foe.gap(q, r, arms) > -0.012) return;
      foe.pushOut(q, r, arms);
      q.applyMatrix4(foe.root.matrixWorld).sub(at);
      // the shortest way out may lead through them to the far side: then it goes back to where the limb comes from
      const back = this.joint(`${limb.startsWith('hand') ? 'upperarm' : 'thigh'}_${limb.slice(-1)}`, way4).sub(at);
      const deep = q.length();
      if (q.dot(back) < (deep < 0.08 * k ? -0.75 : 0) * deep * back.length()) {
        back.setLength(0.04); q.set(0, 0, 0);
        for (let i = 0; i < 7; i++) { q.add(back); if (foe.gap(way5.copy(at).add(q).applyMatrix4(into), r, arms) > -0.012) break; }
      }
      // what strikes may press into them a little: it must not end in the air in front of them
      q.multiplyScalar((limb === this.limb ? 0.78 : 1) / share).clampLength(0, OUT * k);
      if (q.lengthSq() > this.extra[limb].lengthSq()) { this.extra[limb].copy(q); any = true; }
    };
    for (const s of SIDES) {
      const hand = `hand_${s}` as const, foot = `foot_${s}` as const, f = limbs.fist[s];
      look(hand, p0.copy(f.c).applyQuaternion(turn.get(hand)!).add(pos.get(hand)!), f.r * this.thick(s), 1);
      for (const t of [0.4, 0.75]) look(hand, p0.copy(pos.get(`lowerarm_${s}`)!).lerp(pos.get(hand)!, t), 0.035 * k, 0.5 + t / 2);
      // in a throw the legs go where it takes them, hooked into one another
      if ((this.caught !== foot || this.slips) && !this.thrown && this.perch <= 0 && !(this.rig.legs[s].free <= 0)) {
        look(foot, p0.copy(pos.get(foot)!), 0.045 * k, 1); look(foot, p0.copy(pos.get(foot)!).lerp(pos.get(`ball_${s}`)!, 0.8), 0.035 * k, 1);
        const sole = limbs.sole[s];
        for (const [part, joint] of [[sole.foot, foot], [sole.toe, `ball_${s}`]] as const) for (const x of part) look(foot, p0.copy(x).applyQuaternion(turn.get(joint)!).add(pos.get(joint)!), 0, 1);
        for (const t of [0.4, 0.75]) look(foot, p0.copy(pos.get(`calf_${s}`)!).lerp(pos.get(foot)!, t), 0.045 * k, 0.5 + t / 2);
      }
    }
    return any;
  }
  private moveOut(goal: Vector3, limb: Limb) { const e = this.extra[limb]; if (e.lengthSq() > 0) goal.applyMatrix4(this.slack.place).add(e).applyMatrix4(this.slack.inverse); }
  /** Are the arms up to stop a blow? */
  private get guards(): boolean { return this.f?.state === 'BLOCKING' || this.f?.state === 'BLOCKSTUN'; }
  /** Moves a ball that has got into this body to the nearest place outside, in the body's own space. */
  private pushOut(p: Vector3, r: number, guards = this.guards) {
    const { trunk, legs, arms } = this.rig, deep = trunk!.clear(p, r, n);
    if (deep > 0) p.addScaledVector(n, deep);
    for (const s of SIDES) {
      for (const c of legs[s].solid) { const d = inCapsule(c, p, r, n); if (d > 0) p.addScaledVector(n, d); }
      if (guards) for (const c of arms[s].solid) { const d = inCapsule(c, p, r, n); if (d > 0) p.addScaledVector(n, d); }
    }
  }
  /** Where a hand that holds on to the opponent is. */
  private holdOn(foe: Body, at: Hold, s: Side, out: Vector3): Vector3 {
    const k = foe.rig.scale, [joint, wide, near, up] = HOLDS[at], mine = this.crossed ? (s === 'l' ? 'r' : 'l') : s;
    // two hands that shake lie palm on palm
    if (at === 'hand') foe.palm(foe.facing > 0 ? 'l' : 'r', out, 18);
    else {
      foe.joint(at === 'sleeve' ? `${joint}_${mine}` : joint, out);
      if (at === 'sleeve') out.lerp(foe.joint(`hand_${mine}`, p1), 1 / 3);
      if (wide) { foe.joint(`upperarm_${mine}`, p1).sub(foe.joint(`upperarm_${mine === 'l' ? 'r' : 'l'}`, p2)); out.addScaledVector(p1.normalize(), wide * k); }
    }
    // the palm lies there, and the wrist is where the hand as it is turned puts it
    if (at === 'push') { foe.front(p1); out.addScaledVector(p1, near * k); for (let i = 0; i < 4; i++) out.addScaledVector(p1, -foe.solid(way3.copy(out), 0)); }
    if (at === 'hand' || at === 'sleeve' || at === 'push') return out.sub(this.palm(s, p1)).add(this.joint(`hand_${s}`, p1));
    if (near) out.addScaledVector(foe.front(p1), near * k);
    out.y += up * k;
    return out;
  }
  foot(s: Side, ankle: Vector3, free: number) {
    if (this.hold) { ankle.copy(this.hold.feet[s]); return; }
    this.slack.foot(s, ankle, free);
    if (this.perch > 0) this.take(ankle, `foot_${s}`, this.perches[s], this.perch);
    else if (free <= 0) this.push[`foot_${s}`].set(0, 0, 0);
    // whoever holds it comes forward with the answer: the leg makes room for their body, it does not go through it
    else if (this.arrested(ankle, `foot_${s}`, 0.055)) { if (this.foe && this.slips) this.keepOut(this.foe, ankle, `foot_${s}`, 0.05); }
    else { this.meet(ankle, `foot_${s}`, 0.055); if (this.foe && !this.thrown?.held) this.keepOut(this.foe, ankle, `foot_${s}`, 0.05); else this.fix[`foot_${s}`].set(0, 0, 0); }
    if (free > 0 && this.anim.flung && this.ready && this.passed > 0) {
      const to = p1.copy(ankle).applyMatrix4(this.slack.place).sub(this.trail[s]), most = FLIES * this.passed;
      if (to.length() > most) ankle.copy(to.setLength(most).add(this.trail[s])).applyMatrix4(this.slack.inverse);
    }
  }
  /** Is whoever holds a limb of this body coming closer already, or has their hand begun to open? */
  private get slips(): boolean { return !!this.captor && (this.captor.catch.grip < 1 || this.captor.catch.goes); }
  /** Is this limb in the hand of the opponent? Then it is where that hand is. */
  private arrested(goal: Vector3, limb: Limb, r: number): boolean {
    const by = this.captor;
    if (!by || this.caught !== limb) return false;
    // the direction of the forearm answers to every step of the wrist: half of each answer, or a stretched arm trembles in the hand that holds it;
    // a foot is still turning when the fingers begin to close, and would go into that hand
    const foot = limb.startsWith('foot'), { at, was, fingers } = by.catch;
    p1.copy(at); if (by.now < this.now) p1.multiplyScalar(2).sub(was);
    p1.sub(this.bound.lerp(foot ? this.shoe(limb, p2, by, SHOE.open * (1 - fingers)) : this.tip[limb], foot ? 1 - 0.5 * fingers : 0.5)); if (!foot) p1.x += by.facing * r;
    this.take(goal, limb, p1, by.catch.grip);
    return true;
  }
  /** Takes a hand or a foot to a place on the stage, `k` tells how far. */
  private take(goal: Vector3, limb: Limb, to: Vector3, k: number) {
    goal.applyMatrix4(this.slack.place); this.push[limb].copy(to).sub(goal).multiplyScalar(smooth(k));
    goal.add(this.push[limb]).applyMatrix4(this.slack.inverse);
  }

  /** Keeps a fist or foot out of the opponent, and brings the one that strikes to the place it is meant for. `r` is the radius of what strikes. */
  private meet(goal: Vector3, limb: Limb, r: number) {
    const { foe, passed: dt, target, facing } = this, strikes = this.limb === limb && !(this.f?.move && SHORT.has(this.def.moves[this.f.move].anim)), push = this.push[limb], led = strikes ? this.home : 0, size = this.rig.scale, quick = (led > 0 ? 24 : 3) * dt;
    const at = p0.copy(goal).applyMatrix4(this.slack.place).add(this.tip[limb]), was = push.x * facing;
    push.y += clamp(clamp(target.y - at.y, (this.y > 0.02 ? -1.1 : -0.5) * size, 0.32 * size) * led - push.y, -quick, quick);
    push.z += clamp(clamp(target.z - at.z, -0.3, 0.3) * led - push.z, -quick, quick);
    const kept = strikes ? Math.max(0, (at.x - this.x) * facing) * this.short : 0;
    at.x -= facing * kept; at.y += push.y; at.z += push.z;
    let now = -kept;
    if (foe && Math.abs(foe.x - this.x) < 1.9) {
      dir.set(facing, 0, 0); r -= 0.01;
      // what is in the way stops everything; once the blow has landed only the place it is meant for counts
      const wall = strikes && led > 0 && (this.touching || this.stopped) ? null : foe.ahead(at, dir, r, this.f?.state === 'LAUNCHED' ? -0.75 : -0.42, strikes && led === 0 && this.touch > 0 ? 0.24 : 0);
      if (led > 0) {
        const mean = (target.x - at.x) * facing - this.deep - r, { guards } = foe;
        const there = clamp((this.stopped ? null : foe.ahead(at, dir, r, mean - (guards ? 0.34 : 0.16), mean + 0.2)) ?? mean, -0.9, 0.6) * led;
        now += wall !== null && wall < 0 ? Math.min(wall, there) : there;
      } else if (wall !== null) now += wall > 0 ? wall * this.touch : wall;
      if (strikes) {
        // once the arms of a guard have stopped it, it does not slip through between them while they give way
        const arms = this.touching && foe.f?.state === 'BLOCKSTUN' && !this.stopped ? (foe.joint('hand_l', p1).x + foe.joint('hand_r', p2).x) / 2 : null, tip = at.x + facing * now;
        if (arms === null) this.stay = null; else if (this.stay === null) this.stay = Math.min((tip - arms) * facing, 0.02 * size); else now = Math.min(now, (arms - at.x) * facing + this.stay);
      }
    }
    // a blow stops where it meets something; other limbs are brushed aside, and all of them come back only as fast as they can follow.
    // the feet of somebody who is knocked into the air fly up faster than that; whoever is thrown is that close anyway, and the knees would flap
    now = strikes ? clamp(now, was - 24 * dt, was + 20 * dt) : clamp(now, was - (this.anim.flung ? 14 : 5) * dt, was + 2.6 * dt);
    push.x = facing * now;
    if (dt > 0) { const { at: old, push: calm } = this.steady[limb]; push.copy(calm.step(p1.copy(push).sub(old), 0.01, this.touch > 0.8 ? 0.6 : 1.4).add(old)); }
    if (push.lengthSq() > 1e-8) goal.applyMatrix4(this.slack.place).add(push).applyMatrix4(this.slack.inverse);
  }

  /** Looks from `p` along `way` for the surface of this body, `from` to `to` metres away. Null when there is nothing. */
  private ahead(p: Vector3, way: Vector3, r: number, from: number, to: number): number | null {
    let t = from;
    for (let k = 0; k < 24 && t <= to; k++) {
      const free = this.gap(p1.copy(p).addScaledVector(way, t).applyMatrix4(this.slack.inverse), r);
      // whoever is that close already runs past
      if (free < 0.004) return k ? t : null;
      t += Math.max(0.012, free * 0.95);
    }
    return null;
  }
  /** Distance of a ball to this body, in the body's own space. Beyond 16 centimetres it is only known to be more than that. */
  private gap(q: Vector3, r: number, arms = this.guards || this.catch.ready): number {
    const { rig } = this;
    if (!rig.trunk || !rig.limbs) return NEAR;
    let least = Math.min(NEAR, rig.trunk.distance(q) - r);
    const look = (list: readonly Capsule[]) => { for (const c of list) least = Math.min(least, NEAR - inCapsule(c, q, r + NEAR, n)); };
    look(rig.legs.l.solid); look(rig.legs.r.solid);
    // hands that hang or gesticulate are pushed aside, those of a guard or a counter stop the blow
    if (arms) { look(rig.arms.l.solid); look(rig.arms.r.solid); }
    return least;
  }

  // ---------------------------------------------------------------- events
  /** the last blow this body has felt: place on the stage, direction and strength, and how many there have been */
  readonly shove = { at: new Vector3(), dir: new Vector3(), power: 0, n: 0 };
  /** A blow has landed on this body. `by` is the body it came from; without one, or from far away, it was something thrown. */
  struck(e: Impact, by: Body | null) {
    // a blow that was led somewhere has hit there, everything else where the simulation says
    const k = this.height / 1.75, led = by && by.spot && by.home > 0.3 && Math.abs(by.x - this.x) < 2, y = led ? by.target.y : e.y * k, high = !led && e.level === 'high' ? 0.14 : 0, at = (j: string) => this.rig.joint(j).y + this.y;
    const zone: Zone = y + high > at('neck_01') ? 'head' : y > at('spine_02') + 0.09 * k ? 'chest' : y > at('pelvis') - 0.1 * k && e.level !== 'low' ? 'belly' : 'legs';
    dir.set(-this.facing, 0, 0);
    const limb = by?.limb ?? null;
    if (by && by.perch > 0.3) dir.set(-this.facing * 0.15, -1, 0);
    else if (by && limb && Math.abs(by.x - this.x) < 2) { const s = by.speed[limb], l = s.length(); if (l > 1) dir.multiplyScalar(0.55).addScaledVector(s, 0.8 / l); }
    dir.normalize();
    const power = clamp(0.22 + e.dmg / 125, 0.36, 1.45), { shove } = this;
    shove.at.set(led ? by.target.x : e.x, y, led ? by.target.z : 0); shove.dir.copy(dir); shove.power = power; shove.n++;
    this.anim.onHit({ zone, power, x: -dir.z, y: dir.y, z: dir.x * this.facing }, e.heavy, !!(by?.f?.move && by.def.moves[by.f.move]?.flash));
  }
  /** The guard has caught a blow. */
  blocked(e: Pick<Impact, 'y' | 'heavy'>) { this.guard = 1; if (!(this.foe && this.foe.home > 0.3)) { this.guardY = clamp(e.y * (this.height / 1.75), 0.7, this.height * 0.9); this.guardX = 0; } this.anim.onBlock(e.heavy ? 1.15 : 0.6, clamp((this.guardY / this.height - 0.45) / 0.4)); }
  /** The raised hand has stopped a blow of `by`: it holds the fist or the foot. Returns the place on the stage. */
  catches(by: Body): Vector3 {
    const c = this.catch, m = by.f?.move ? by.def.moves[by.f.move] : undefined, limb = by.limb, swung = by.tool.k > 0;
    if (limb) {
      const foot = limb.startsWith('foot'), at = foot ? by.shoe(limb, p2, this, SHOE.open) : by.tip[limb];
      by.bound.copy(at); by.joint(limb, p0).add(at);
      // where the hand waits for it, but no further away than arm or leg are long
      const from = by.joint(`${limb.startsWith('hand') ? 'upperarm' : 'thigh'}_${limb.slice(-1)}`, p1), long = p0.distanceTo(from) - 0.02;
      if (!foot) p0.x += by.facing * 0.035; if (by.stopped) p0.lerp(c.at, by.home);
      if (p0.distanceTo(from) > long) p0.sub(from).setLength(long).add(from);
    } else if (swung) { this.halt(by); p0.copy(c.at); by.tool.seized(by.shown); } else this.joint('spine_03', p0).x += this.facing * 0.3;
    // legs that come along the ground cannot be held, and an elbow or a shoulder only for a moment
    const holds = limb && p0.y - this.y > 0.6 * this.rig.scale && !(m && SHORT.has(m.anim));
    if (holds || swung) { c.close(p0); by.captor = this; by.caught = limb; } else c.at.copy(p0);
    const drawn = holds ? (by.facing < 0 ? OTHER[limb] : limb) : null;
    by.anim.onCaught(drawn);
    return c.at;
  }
  /** A blow of this body has met the opponent or their guard. */
  met() { this.touching = true; }
}
