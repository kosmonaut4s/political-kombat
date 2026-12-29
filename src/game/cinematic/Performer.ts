import { type Quaternion, type Scene, Vector3 } from 'three';
import { type Body, identityTransform } from '@/game/animation/Body';
import { sizeOf, stepAt } from '@/game/animation/locomotion';
import { motion, speedOf } from '@/game/animation/motion';
import { RESTS } from '@/game/animation/stands';
import type { Expression } from '@/game/characters/CharacterModel';
import { buildFighterDef } from '@/game/characters/derive';
import { getCharacter } from '@/game/characters/roster';
import type { CharacterConfig } from '@/game/characters/types';
import { createFighter } from '@/game/combat/sim';
import type { FighterState } from '@/game/combat/types';
import { FighterView } from '@/game/rendering/FighterView';
import type { QualityProfile } from '@/game/rendering/quality';
import { type Gait, canPlay, gestureLength, type Manner, MANNERS, restsOf, wayInto } from './manners';

/** Nobody hurries to fold their arms when nothing is going on: how fast somebody goes over to another way of standing about. */
const LEISURE = 0.7;

export interface Spot { x: number; z: number }
/** Something round that stands on the ground and has to be walked round. */
export interface Block extends Spot { r: number }
export interface WalkOrder {
  /** corners of the way; the last one is where it ends */
  path: readonly Spot[];
  gait?: Gait;
  pace?: number;
  /** direction to turn to at the end, in radians: 0 looks to the camera, +90 degrees to the right of the picture */
  heading?: number;
  /** a pose the arms keep on the way, for somebody who carries something */
  arms?: string;
  then?: () => void;
}
/** One picture of somebody who is in a fight at the moment, see Bout. */
export interface Engaged { prev: FighterState; cur: FighterState; alpha: number; df: number; freeze: number; foe: Body; foeX: number; foeEye: number }

/** Metres a second squared somebody speeds up and slows down with, and radians a second they turn: while walking and on the spot. */
const PUSH = 2.6, BRAKE = 1.9, TURN = 2.7, SPIN = 3.4;
/** metres before its end at which a walk becomes the last small steps */
const NEARLY = 0.2;
const TAU = Math.PI * 2;
export const round = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * A figure on a free stage: it stands about, looks at things, walks where it is told, shows a gesture and can take part in a real fight.
 * Body, joints, feet and clothes are those of the fight; only what the simulation says there is said here by whoever directs the scene.
 */
export class Performer {
  readonly view: FighterView;
  readonly cfg: CharacterConfig;
  readonly manner: Manner;
  readonly side: 0 | 1;
  /** place of the feet and direction of the body */
  x = 0;
  z = 0;
  heading = 0;
  speed = 0;
  /** what the eyes are on: somebody, a place, or nothing in particular */
  gaze: Performer | Vector3 | null = null;
  /** how far the head follows the eyes, 0..1 */
  heed = 0.85;
  face: Partial<Expression> | null = null;
  /** in fighting stance while nothing else is going on */
  guard = false;
  engaged: Engaged | null = null;
  /** pose for the time in which there is nothing to do */
  rest: string;
  visible = true;
  /** the beat of the stance; a fight that follows goes on in the same one */
  beat: number | null = null;
  private restFrom = 0;
  /** frames it takes to get into that */
  private restWay = 0;
  /** what the last picture showed instead of the rest, and which picture of it */
  private away: string | null = null;
  private awayAt = 0;
  private walkOrder: WalkOrder | null = null;
  private leg = 0;
  /** what has been walked, in metres of usual steps, and how long the present ones are as a share of those */
  private way = 0;
  private pace = 1;
  private goal: number | null = null;
  private act: { id: string; t: number; length: number; then?: () => void } | null = null;
  private idle: FighterState;
  private xf = identityTransform();
  private time = 0;
  private slowed = 1;

  static async load(id: string, side: 0 | 1, q: QualityProfile, outfit = 0): Promise<Performer> {
    const cfg = getCharacter(id);
    return new Performer(await FighterView.load(cfg, buildFighterDef(cfg), outfit, side, q), side);
  }
  /** `origin`: where the simulation believes the figure to be. With the place of a fight that follows, that one takes over without a seam. */
  constructor(view: FighterView, side: 0 | 1, origin = 0) {
    this.view = view; this.cfg = view.cfg; this.side = side; this.manner = { ...MANNERS[view.cfg.id], ...view.cfg.manner };
    this.rest = this.rests[0];
    this.idle = createFighter(view.def, side); this.idle.x = origin;
  }

  get id(): string { return this.cfg.id; }
  /** How this figure stands about when nothing is going on, the first is the usual one. */
  get rests(): readonly string[] { return restsOf(this.cfg.id); }
  get walking(): boolean { return this.walkOrder !== null; }
  get playing(): string | null { return this.act?.id ?? null; }
  /** Has nothing to do at the moment and may be given something. */
  get free(): boolean { return !this.walkOrder && !this.act && !this.engaged && this.goal === null; }
  get eye(): number { return this.view.eye; }

  addTo(s: Scene): this { this.view.addTo(s); return this; }

  /** Puts the figure somewhere at once, without a way there. */
  place(x: number, z: number, heading = 0): this {
    this.x = x; this.z = z; this.heading = heading; this.speed = 0; this.walkOrder = null; this.goal = null; this.act = null; this.engaged = null; this.away = null;
    this.view.body.cut();
    return this;
  }
  walk(o: WalkOrder): this { this.walkOrder = o; this.leg = 0; this.act = null; this.goal = null; if (this.speed === 0) this.way = 0; return this; }
  /** Turns on the spot. */
  turn(heading: number): this { this.goal = heading; return this; }
  face2(at: Spot): this { return this.turn(Math.atan2(at.x - this.x, at.z - this.z)); }
  /** Shows a gesture once; `seconds` overrides how long it takes, `from` skips its beginning. */
  play(id: string, o: { seconds?: number; from?: number; rounds?: number; then?: () => void } = {}): this {
    if (!canPlay(id)) { o.then?.(); return this; }
    // whoever stands like that already goes on with it, instead of letting go and beginning anew
    const same = id === this.rest && this.away === null, from = same ? this.resting(this.time) / 60 : o.from ?? 0;
    this.act = { id, t: from, length: o.seconds ? from + o.seconds : gestureLength(id, this.view.body.anim.stance, o.rounds) + (same ? from : 0), then: o.then };
    return this;
  }
  /** What to stand in from now on. */
  settle(id: string): void { if (id !== this.rest && canPlay(id)) { this.rest = id; this.restAt(0); } }
  /** The rest is at this picture now. */
  private restAt(frame: number): void {
    // only a way of standing is taken up at leisure: somebody who is beaten comes round at the speed of the scene
    const way = (this.restWay = RESTS.has(this.rest) ? wayInto(this.rest, this.view.body.anim.stance) : 0);
    this.restFrom = this.time - (frame < way ? frame / LEISURE : frame + way * (1 / LEISURE - 1)) / 60;
  }
  /** Picture of the rest at this time: slower on the way into it, afterwards the hands talk at their usual speed. */
  private resting(time: number): number { const f = (time - this.restFrom) * 60, slow = f * LEISURE; return slow < this.restWay ? slow : f - this.restWay * (1 / LEISURE - 1); }
  /** Forgets every order; a walk ends where it is. */
  stop(): this { this.walkOrder = null; this.act = null; this.goal = null; return this; }

  /** Metres a second this figure goes when nothing holds it up. */
  usual(o: Pick<WalkOrder, 'gait' | 'pace'> = {}): number { return speedOf(motion(o.gait ?? this.manner.gait)) * (o.pace ?? this.manner.pace) * this.view.model.rig.scale; }
  /** Metres to the end of the present walk. */
  private left(o: WalkOrder): number {
    let d = 0, x = this.x, z = this.z;
    for (let i = this.leg; i < o.path.length; i++) { const p = o.path[i]; d += Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z; }
    return d;
  }

  private steer(dt: number, others: readonly Performer[], blocks: readonly Block[]) {
    const o = this.walkOrder;
    if (!o) {
      this.speed = Math.max(0, this.speed - 3 * BRAKE * dt);
      if (this.goal !== null) {
        const d = round(this.goal - this.heading), step = Math.min(Math.abs(d), SPIN * Math.min(1, 0.25 + Math.abs(d)) * dt);
        this.heading += Math.sign(d) * step;
        if (Math.abs(d) < 0.012) { this.heading = this.goal; this.goal = null; }
      }
      return;
    }
    const last = o.path.length - 1, p = o.path[this.leg], dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
    if (this.leg < last && d < 0.45) { this.leg++; return; }
    const far = this.left(o);
    let want = d > 0.02 ? Math.atan2(dx, dz) : this.heading, clear = 1;
    // nobody walks through anybody: round them on the side on which there is less to go round, and slower if there is no room
    const round2 = (q: Spot, size: number) => {
      const ox = q.x - this.x, oz = q.z - this.z, r = Math.hypot(ox, oz), wide = size + 0.36, reach = size + 1.34;
      if (r > reach || r < 1e-3 || r - size > far - 0.06) return;
      const at = round(Math.atan2(ox, oz) - want), room = Math.asin(Math.min(1, wide / Math.max(wide, r)));
      if (Math.abs(at) > room + 0.12) return;
      want += (at > 0 ? at - room - 0.12 : at + room + 0.12) * clamp((reach - r) / 0.8, 0, 1);
      if (r < wide - 0.1) clear = Math.min(clear, 0.35);
    };
    for (const q of others) if (q !== this && q.visible) round2(q, 0.36);
    for (const q of blocks) round2(q, q.r);
    const usual = this.usual(o);
    const err = round(want - this.heading);
    this.heading += clamp(err * 5, -TURN, TURN) * dt * (this.speed < 0.3 ? 1.35 : 1);
    this.slowed += (clear - this.slowed) * Math.min(1, dt * 5);
    // the way to stop is part of the walk, and nobody sets off before they look where they go
    const top = usual * this.slowed * clamp(1.15 - Math.abs(err) * 0.9, 0.08, 1), fast = Math.min(top, Math.sqrt(2 * BRAKE * Math.max(0, far - 0.02)) + 0.05);
    this.speed += clamp(fast - this.speed, -3 * BRAKE * dt, PUSH * dt);
    // the last small steps go to the place itself, whatever the body faces
    const close = this.leg === last && far < NEARLY, by = Math.min(this.speed * dt, d);
    if (close) { if (d > 1e-4) { this.x += (dx / d) * by; this.z += (dz / d) * by; } } else { this.x += Math.sin(this.heading) * by; this.z += Math.cos(this.heading) * by; }
    const { stature } = this.view.body.anim; this.pace = stepAt(this.speed / stature.scale, speedOf(motion(o.gait ?? this.manner.gait)));
    this.way += by / (stature.scale * sizeOf(stature) * this.pace);
    if (close && d < 0.03) { this.walkOrder = null; this.speed = 0; if (o.heading !== undefined) this.goal = o.heading; o.then?.(); }
  }

  /** Two who stand still leave each other room; whoever walks is the one who gives way. */
  private apart(others: readonly Performer[], dt: number) {
    if (this.engaged) return;
    for (const q of others) {
      if (q === this || !q.visible || (q.walking && !this.walking)) continue;
      const dx = this.x - q.x, dz = this.z - q.z, r = Math.hypot(dx, dz);
      if (r > 0.56 || r < 1e-3) continue;
      const by = Math.min(0.56 - r, 1.1 * dt); this.x += (dx / r) * by; this.z += (dz / r) * by;
    }
  }

  /** `others` are all who are on the stage, `blocks` what else stands in the way there. */
  update(dt: number, time: number, others: readonly Performer[], blocks: readonly Block[] = []) {
    this.time = time;
    const e = this.engaged, v = this.view, xf = this.xf;
    if (e) {
      xf.yaw = 0;
      v.update({ prev: e.prev, cur: e.cur, alpha: e.alpha, df: e.df, dt, time, freeze: e.freeze, target: { x: e.foeX, eye: e.foeEye, z: xf.z }, foe: e.foe, scene: null, transform: xf });
      this.x = v.x + xf.x; this.z = xf.z; this.heading = (v.direction * Math.PI) / 2; this.speed = 0; this.away = 'fight';
      return;
    }
    this.steer(dt, others, blocks); this.apart(others, dt);
    if (this.act) { this.act.t += dt; if (this.act.t >= this.act.length) { const { then } = this.act; this.act = null; then?.(); } }
    const { act, idle: f } = this, moving = !!this.walkOrder && (this.left(this.walkOrder) > NEARLY || this.speed > 0.5);
    f.sf = this.beat ?? Math.floor(time * 60) % 100000;
    // back from a walk or a gesture the arms take the same way into the rest as ever
    if (!moving && !act && !this.guard) { if (this.away !== null) this.restAt(this.away === this.rest ? this.awayAt : 0); this.away = null; } else { this.away = moving ? 'walk' : act?.id ?? 'guard'; this.awayAt = act ? act.t * 60 : 0; }
    const scene = moving ? { clip: this.walkOrder!.gait ?? this.manner.gait, frame: 0, way: this.way, step: this.pace, arms: this.walkOrder!.arms } : act ? { clip: act.id, frame: act.t * 60 } : this.guard ? null : { clip: this.rest, frame: this.resting(time) };
    if (!moving && !this.walkOrder) this.way = 0;
    xf.x = this.x - f.x; xf.z = this.z; xf.yaw = round(this.heading - (v.direction * Math.PI) / 2); xf.visible = this.visible;
    const g = this.gaze, to = g instanceof Performer ? g.head(at) : g ?? at.set(this.x + Math.sin(this.heading) * 4, this.eye, this.z + Math.cos(this.heading) * 4);
    v.update({
      prev: f, cur: f, alpha: 1, df: dt * 60, dt, time, freeze: 0, target: { x: to.x, eye: to.y, z: to.z }, look: g || moving ? this.heed * (act ? 0.4 : 1) : 0.35, scene, transform: xf,
      face: this.face ?? { angry: this.manner.face.angry, smile: this.manner.face.smile },
    });
  }

  /** Where the simulation of a fight has its middle; the fighters stand on a line across the picture there. */
  ring(x: number, z: number) { this.xf.x = x; this.xf.z = z; this.xf.yaw = 0; }
  /** Leaves the fight: from now on the figure stands where the fight has left it. */
  released() { this.x = this.view.x + this.xf.x; this.z = this.xf.z; this.heading = (this.view.direction * Math.PI) / 2; this.engaged = null; this.idle.facing = this.view.direction; }

  /** Middle of the head on the stage. */
  head(out: Vector3): Vector3 { return this.view.joint('head', out); }
  /** Where something is that the hand holds: y runs from the little finger to the index finger, z along the fingers. Left and right are those of the pose. */
  palm(hand: 'l' | 'r', at: Vector3, turn?: Quaternion): Vector3 { const o = this.view.palm(hand); if (turn) o.getWorldQuaternion(turn); return o.getWorldPosition(at); }
  dispose() { this.view.dispose(); }
}
const at = new Vector3();
export const behind = (heading: number): number => (heading + Math.PI) % TAU;
