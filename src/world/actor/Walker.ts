import { Group, MathUtils, Matrix4, Mesh, type Object3D, Quaternion, Vector3 } from 'three';
import type { Play } from '@/game/animation/Animator';
import { identityTransform } from '@/game/animation/Body';
import { sizeOf, stepAt } from '@/game/animation/locomotion';
import { motion, speedOf } from '@/game/animation/motion';
import { createFighter } from '@/game/combat/sim';
import { JUMP_SQUAT } from '@/game/combat/constants';
import type { FighterState } from '@/game/combat/types';
import type { FighterView } from '@/game/rendering/FighterView';
import type { Held } from '../play/cabin';
import { climbing } from '../play/climb';
import { Dress } from './Dress';
import type { Worn } from './wear';

/** Where somebody is in this picture. `y` are the feet, `floor` what is below them. */
export interface Placed { x: number; y: number; z: number; floor: number; heading: number; /** metres a second */ speed: number; rise: number; grounded: boolean; /** wants to run */ hurry?: boolean; /** what they ride says how it leans: to the right and nose up, in radians */ lean?: { roll: number; pitch: number };
  /** what they sit in or on: the places it holds the body at, and where it is. Both belong together */ held?: Held | null; frame?: Matrix4 | null; /** they are seen through their own eyes: without a head, which would be in the way */ within?: boolean }

/** The run is a recording of its own: the fight keeps `run`, whose strides are made for two fighters who charge at each other. */
const WALK = 'brisk', RUN = 'runner', REST = 'stand';
/** A stride of the run for legs as long as the recorded ones, as a share of the recorded one, and how much longer short legs may make theirs. */
const STRIDE = { most: 1.1, short: 1.15 };
/** Metres a second below which nobody walks, and between which they change from walking to running and back. */
const STILL = 0.25, FAST = 3.3, SLOW = 2.7, /** the same for somebody who wants to run: earlier the first steps are so short and quick that the feet jerk */ HURRY = 2.2;
/** m/s2 from which on somebody who runs is about to stop: they do not walk in between. And seconds somebody may stand still in the middle of a gait, as whoever turns back does. */
const STOPS = 8, TURNS = 0.06;
/**
 * How the whole body tips over its feet: radians forwards for every m/s2 it gains and at most (backwards when it brakes), share of the angle
 * at which a bend would be in balance and at most, and seconds it takes to get there.
 */
const TIP = { gain: 0.011, most: 0.13, bend: 0.6, side: 0.2, time: 0.16 };
/** Radians a second a body comes round at most: standing, and less for every m/s. Nobody who runs is round at once. */
const COMES_ROUND = { still: 12, less: 1 };
/** The gait for a speed; whoever is in one keeps it for a little longer. `brakes`: m/s2. From a run somebody comes to a stand without walking. */
export const gaitOf = (clip: string | null, speed: number, brakes: number, hurry = false): string | null =>
  speed < STILL ? null : speed > (hurry ? HURRY : clip === RUN ? SLOW : FAST) || (clip === RUN && brakes > STOPS) ? RUN : WALK;
const round = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
/** Metres a body that is held is lifted above the floor it knows, so that this has no say in where its feet are. */
const ALOFT = 1;
/** Metres of hair above the crown, metres a seat goes down for whoever is tall, and degrees somebody leans back at most. */
const HAIR = 0.04, SINKS = 0.09, LIES = 38;
const TO = new Vector3();
const M = new Matrix4(), ONE = new Vector3(1, 1, 1), UP = new Vector3(0, 1, 0);
const AHEAD = new Vector3(), SIDE = new Vector3(), SPOT = new Vector3(), Q = new Quaternion(), TURN = new Quaternion(), BACK = new Quaternion();

/**
 * A figure in the open world, with the body, the joints and the clothes of the fight. The body only knows a floor at height 0. It is left
 * believing that: everything is calculated down there and lifted to its place afterwards, so that nothing in the fight had to change.
 */
export class Walker {
  private readonly lift = new Group();
  private readonly xf = identityTransform();
  private readonly state: FighterState;
  private way = 0;
  private clip: string | null = null;
  private from = 0;
  private stood = 0;
  private was: { speed: number; heading: number } | null = null;
  /** where the body looks; it follows the heading */
  private faces: number | null = null;
  private pitch = 0;
  private roll = 0;

  constructor(readonly view: FighterView) { this.state = createFighter(view.def, 0); this.state.x = 0; view.addTo(this.lift); }
  /** The figure comes back from somewhere else. */
  home() { this.view.addTo(this.lift); }
  addTo(o: Object3D): this { o.add(this.lift); return this; }

  private clothes: Dress | null = null;
  /** Puts the things from the shop on, in place of those from before. */
  wear(worn: Worn): this { this.clothes?.dispose(); this.clothes = Object.keys(worn).length ? new Dress(this.view, worn) : null; return this; }

  private gait(dt: number, { speed, hurry }: Placed): string | null {
    const { clip, was } = this;
    this.stood = speed < STILL ? this.stood + dt : 0;
    return this.stood && this.stood < TURNS ? clip : gaitOf(clip, speed, was && dt > 0 ? (was.speed - speed) / dt : 0, hurry);
  }

  /** Whoever gets faster leans into it, whoever brakes leans back, and a bend is taken leaning inwards: the body tips over the spot it stands on. */
  private tip(dt: number, p: Placed, heading: number) {
    const { was } = this, k = dt > 0 ? 1 - Math.exp(-dt / TIP.time) : 0, on = p.grounded && was && dt > 0;
    const gain = on ? (p.speed - was.speed) / dt : 0, turn = on ? round(heading - was.heading) / dt : 0;
    this.was = { speed: p.speed, heading }; if (p.lean) { this.pitch = -p.lean.pitch; this.roll = p.lean.roll; } else {
    this.pitch += (clamp(gain * TIP.gain, -TIP.most, TIP.most) - this.pitch) * k;
    this.roll += (clamp(-Math.atan((p.speed * turn) / 9.81) * TIP.bend, -TIP.side, TIP.side) - this.roll) * k; }
    const { lift } = this, s = Math.sin(heading), c = Math.cos(heading);
    lift.quaternion.setFromAxisAngle(SIDE.set(c, 0, -s), this.pitch).multiply(Q.setFromAxisAngle(AHEAD.set(s, 0, c), this.roll));
    lift.position.copy(SPOT.set(p.x, 0, p.z)).sub(SPOT.applyQuaternion(lift.quaternion));
  }

  /** how the body is held by what it sits in, in the space of that, for the joints */
  private readonly own = { hip: new Vector3(), back: undefined as number | undefined, sure: 1, hands: { l: new Vector3(), r: new Vector3() }, feet: { l: new Vector3(), r: new Vector3() } };
  /** The body is part of what it sits in: it has its place and its turn from there and from nothing else. Whoever is tall sits lower and leans back further, and what still would go through the roof is made smaller around the hips. */
  private shrunk = 1; private readonly turned = new Quaternion();
  private sit(p: Placed, h: Held, frame: Matrix4) {
    const { post, hip, hands, feet, sat } = h;
    const { lift, own, view: { body, height } } = this, { rest } = body.rig.joints, low = rest.get('pelvis')!.y, neck = rest.get('neck_01')!.y - low, head = height + HAIR - low - neck;
    // through their own eyes somebody on two wheels sits up: the bars and their hands are in the picture then, and their neck is not
    const upright = !!p.within && post.roof === Infinity && !h.climb; let back = (upright ? 4 : post.back), k = 1; own.hip.copy(hip);
    if (post.roof < Infinity) {
      const room = post.roof - hip.y, least = Math.acos(MathUtils.clamp((room + SINKS / 2 - head) / neck, 0, 1)) * MathUtils.RAD2DEG; back = Math.min(LIES, Math.max(back, least));
      const high = neck * Math.cos(back * MathUtils.DEG2RAD) + head; own.hip.y -= MathUtils.clamp(high - room, 0, SINKS); k = Math.min(1, (room + SINKS) / high);
    }
    // short legs: the seat goes ahead, and whoever stands stands lower; short arms: the wheel comes to them
    const far = (a: string, b: string) => rest.get(a)!.distanceTo(rest.get(b)!) * k, leg = (far('thigh_l', 'calf_l') + far('calf_l', 'foot_l')) * 0.965, arm = (far('upperarm_l', 'lowerarm_l') + far('lowerarm_l', 'hand_l')) * 0.945 + 0.07 * k, closed = post.roof < Infinity;
    const wide = Math.abs(rest.get('thigh_l')!.x) * k, drop = (rest.get('pelvis')!.y - rest.get('thigh_l')!.y) * k, reach = (dx: number, dy: number, dz: number, l: number) => dz - Math.sqrt(Math.max(0, l * l - dx * dx - dy * dy));
    let ahead = 0; for (const [q, s, add] of [[post.rest, 1, 0], [post.gas, -1, closed && !post.guest ? 0.13 : 0]] as const) ahead = Math.max(ahead, reach(q[0] + add - own.hip.x - s * wide, own.hip.y - drop - q[1], q[2] + (closed ? 0.035 : 0) - own.hip.z, leg));
    if (closed) own.hip.z += Math.min(0.3, ahead); else for (let i = 0; i < 4; i++) for (const [q, s] of [[post.rest, 1], [post.gas, -1]] as const) { TO.set(own.hip.x + s * wide - q[0], own.hip.y - drop - q[1], own.hip.z - q[2]); const over = TO.length() - leg; if (over > 0) own.hip.addScaledVector(TO, -over / TO.length()); }
    const up = (rest.get('upperarm_l')!.y - low) * k, side = Math.max(0.03, Math.abs(post.r - rest.get('upperarm_l')!.x * k)), lacks = (lean: number) => reach(side + 0.05, own.hip.y + up * Math.cos(lean) - post.wheel[1] + (closed ? 0.13 : 0), post.wheel[2] + (closed ? 0.03 : post.r * 0.4) - own.hip.z + up * Math.sin(lean), arm);
    // no further up than the arms reach
    while (upright && back > post.back - 15 && lacks(back * MathUtils.DEG2RAD) > 0) back -= 1; const short = lacks(back * MathUtils.DEG2RAD);
    if (closed) sat.pull = post.guest ? 0 : MathUtils.clamp(short, 0, 0.36); else own.hip.z += MathUtils.clamp(short, 0, 0.2);
    own.back = post.roof < Infinity || upright || post.guest ? back : undefined; sat.hip.copy(own.hip); sat.back = back;
    for (const s of ['l', 'r'] as const) { own.hands[s].copy(hands[s]); own.feet[s].copy(feet[s]); } TURN.identity();
    own.sure = 1; if (h.climb && !closed && !post.guest) own.sure = Math.min(1, (1 - h.climb.k) * 2.5);
    if (h.climb) own.back = climbing(h.kind, post, h.climb, own, back, low * k, rest.get('foot_l')!.y * k, TURN);
    BACK.copy(TURN).invert(); for (const s of ['l', 'r'] as const) for (const at of [own.hands[s], own.feet[s]]) at.sub(own.hip).applyQuaternion(BACK).divideScalar(k).add(own.hip);
    this.shrunk = k; this.turned.copy(TURN);
    lift.matrix.copy(frame).multiply(M.makeTranslation(own.hip)).multiply(M.makeRotationFromQuaternion(TURN)).multiply(M.makeScale(k, k, k)).multiply(M.makeTranslation(-own.hip.x, -own.hip.y, -own.hip.z)).multiply(M.compose(SPOT.set(p.x, ALOFT, p.z), Q.setFromAxisAngle(UP, p.heading), ONE).invert());
    lift.matrix.decompose(lift.position, lift.quaternion, lift.scale);
  }
  /** the way the body looks in this picture */
  get turn(): number { return this.faces ?? 0; }

  /** `act`: what it does instead of standing or walking; `calm`: and nobody is angry about it. */
  update(dt: number, time: number, p: Placed, visible: boolean, act: Play | null = null, calm = !act) {
    const { view: v, xf, state: f, lift } = this, high = p.grounded ? 0 : Math.max(0, p.y - p.floor), { stature } = v.body.anim;
    this.clothes?.update(time);
    f.y = high; f.vy = p.grounded ? 0 : p.rise / 60; f.dir = p.speed > 1 ? 1 : 0;
    if (p.grounded) { f.state = 'IDLE'; f.sf = 0; } else { if (f.state !== 'JUMPING') { f.state = 'JUMPING'; f.sf = JUMP_SQUAT + 1; } f.sf += dt * 60; }

    // whoever runs faster than the recording takes quicker steps, not longer ones
    const clip = this.gait(dt, p), usual = clip ? speedOf(motion(clip)) : 1, step = stepAt(p.speed / stature.scale, usual, clip === RUN ? clamp(STRIDE.most / sizeOf(stature), 1, STRIDE.short) : undefined);
    // a new gait begins with the picture that fits the legs best, see Animator.gait: nothing may be added to that
    if (clip !== this.clip) { if (!clip) this.from = time; this.way = 0; this.clip = clip; }
    if (clip && p.grounded) this.way += (p.speed * dt) / (stature.scale * sizeOf(stature) * step);
    const scene = act ?? (!p.grounded ? null : clip ? { clip, frame: 0, way: this.way, step } : { clip: REST, frame: (time - this.from) * 60 });

    const most = p.lean ? Infinity : Math.max(4, COMES_ROUND.still - COMES_ROUND.less * p.speed) * dt, faces = this.faces = this.faces === null || !p.grounded || p.held ? p.heading : this.faces + clamp(round(p.heading - this.faces), -most, most);
    lift.position.set(0, 0, 0); lift.quaternion.identity(); lift.scale.setScalar(1); lift.matrixWorld.identity();
    xf.x = p.x; xf.z = p.z; xf.y = p.held ? ALOFT : 0; /* the view may still face the other way before its first picture */ xf.yaw = round(faces - (f.facing * Math.PI) / 2); xf.visible = visible;
    // whoever has just got in or out is in the new pose at once
    const fresh = !p.held !== !v.body.hold; if (fresh) { v.body.cut(); const open = !p.held || p.held.post.roof === Infinity; lift.traverse((o) => { if (o instanceof Mesh) o.receiveShadow = open; }); }
    const { held, frame } = p; if (held && frame) this.sit(p, held, frame); v.body.hold = p.held ? this.own : null; lift.position.set(0, 0, 0); lift.quaternion.identity(); lift.scale.setScalar(1);
    v.update({
      prev: f, cur: f, alpha: 1, df: dt * 60, dt, time, freeze: 0, target: { x: p.x + Math.sin(p.heading) * 4, eye: v.eye, z: p.z + Math.cos(p.heading) * 4 },
      look: p.grounded ? 0.35 : undefined, scene, transform: xf, face: calm ? { angry: 0.06, smile: 0.14 } : { angry: 0.7 },
    });
    v.body.rig.joints.bones.get('head')?.scale.setScalar(held && p.within ? 0.001 : 1);
    this.tip(dt, p, faces);
    if (held) {
      // the camera is where the head really is. On two wheels a little further back: the hands are in the picture then, and the neck is not yet. Whoever stands on a scooter would see their own chest from there
      const open = held.post.roof === Infinity, eye = v.body.joint('head', AHEAD).applyMatrix4(M.compose(SPOT.set(p.x, ALOFT, p.z), Q.setFromAxisAngle(UP, p.heading), ONE).invert()).sub(this.own.hip).multiplyScalar(this.shrunk).applyQuaternion(this.turned).add(this.own.hip);
      const stands = held.kind === 'scooter'; eye.y += stands ? 0.04 : open ? 0 : 0.08; eye.z += stands ? 0.05 : open ? -0.04 : 0.09; if (fresh) held.sat.eye.copy(eye); else held.sat.eye.lerp(eye, 1 - Math.exp(-dt * 12));
    }
    if (held && frame) this.sit(p, held, frame); else lift.position.y += p.y - high;
  }

  dispose() { this.clothes?.dispose(); this.clothes = null; this.view.dispose(); this.lift.removeFromParent(); }
}
