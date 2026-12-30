import { Group, type Object3D, Quaternion, Vector3 } from 'three';
import type { Play } from '@/game/animation/Animator';
import { identityTransform } from '@/game/animation/Body';
import { sizeOf, stepAt } from '@/game/animation/locomotion';
import { motion, speedOf } from '@/game/animation/motion';
import { createFighter } from '@/game/combat/sim';
import { JUMP_SQUAT } from '@/game/combat/constants';
import type { FighterState } from '@/game/combat/types';
import type { FighterView } from '@/game/rendering/FighterView';
import { Dress } from './Dress';
import type { Worn } from './wear';

/** Where somebody is in this picture. `y` are the feet, `floor` what is below them. */
export interface Placed { x: number; y: number; z: number; floor: number; heading: number; /** metres a second */ speed: number; rise: number; grounded: boolean; /** wants to run */ hurry?: boolean; /** what they ride says how it leans: to the right and nose up, in radians */ lean?: { roll: number; pitch: number } }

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
const AHEAD = new Vector3(), SIDE = new Vector3(), SPOT = new Vector3(), Q = new Quaternion();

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

  /** What is ridden leans with the body, over the spot it stands on. */
  carry(o: Object3D) { o.quaternion.copy(this.lift.quaternion); o.position.copy(this.lift.position); o.position.y -= this.lifted; }
  private lifted = 0;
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

    const most = p.lean ? Infinity : Math.max(4, COMES_ROUND.still - COMES_ROUND.less * p.speed) * dt, faces = this.faces = this.faces === null || !p.grounded ? p.heading : this.faces + clamp(round(p.heading - this.faces), -most, most);
    lift.position.set(0, 0, 0); lift.quaternion.identity(); lift.matrixWorld.identity();
    xf.x = p.x; xf.z = p.z; xf.yaw = round(faces - (v.direction * Math.PI) / 2); xf.visible = visible;
    v.update({
      prev: f, cur: f, alpha: 1, df: dt * 60, dt, time, freeze: 0, target: { x: p.x + Math.sin(p.heading) * 4, eye: v.eye, z: p.z + Math.cos(p.heading) * 4 },
      look: p.grounded ? 0.35 : undefined, scene, transform: xf, face: calm ? { angry: 0.06, smile: 0.14 } : { angry: 0.7 },
    });
    this.tip(dt, p, faces);
    lift.position.y += this.lifted = p.y - high;
  }

  dispose() { this.clothes?.dispose(); this.clothes = null; this.view.dispose(); this.lift.removeFromParent(); }
}
