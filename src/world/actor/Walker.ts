import { Group, type Object3D } from 'three';
import { identityTransform } from '@/game/animation/Body';
import { sizeOf, stepAt } from '@/game/animation/locomotion';
import { motion, speedOf } from '@/game/animation/motion';
import { createFighter } from '@/game/combat/sim';
import { JUMP_SQUAT } from '@/game/combat/constants';
import type { FighterState } from '@/game/combat/types';
import type { FighterView } from '@/game/rendering/FighterView';

/** Where somebody is in this picture. `y` are the feet, `floor` what is below them. */
export interface Placed { x: number; y: number; z: number; floor: number; heading: number; /** metres a second */ speed: number; rise: number; grounded: boolean }

const WALK = 'brisk', RUN = 'run', REST = 'stand';
/** Metres a second below which nobody walks, and between which they change from walking to running and back. */
const STILL = 0.25, FAST = 3.3, SLOW = 2.7;
const round = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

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

  constructor(readonly view: FighterView) { this.state = createFighter(view.def, 0); this.state.x = 0; view.addTo(this.lift); }
  addTo(o: Object3D): this { o.add(this.lift); return this; }

  /** The gait for a speed; whoever is in one keeps it for a little longer. */
  private gait(speed: number): string | null { return speed < STILL ? null : speed > (this.clip === RUN ? SLOW : FAST) ? RUN : WALK; }

  update(dt: number, time: number, p: Placed, visible: boolean) {
    const { view: v, xf, state: f, lift } = this, high = p.grounded ? 0 : Math.max(0, p.y - p.floor), { stature } = v.body.anim;
    f.y = high; f.vy = p.grounded ? 0 : p.rise / 60; f.dir = p.speed > 1 ? 1 : 0;
    if (p.grounded) { f.state = 'IDLE'; f.sf = 0; } else { if (f.state !== 'JUMPING') { f.state = 'JUMPING'; f.sf = JUMP_SQUAT + 1; } f.sf += dt * 60; }

    const clip = this.gait(p.speed), usual = clip ? speedOf(motion(clip)) : 1, step = stepAt(p.speed / stature.scale, usual);
    if (clip !== this.clip) { if (!clip) this.from = time; if (!clip || !this.clip) this.way = 0; this.clip = clip; }
    if (clip && p.grounded) this.way += (p.speed * dt) / (stature.scale * sizeOf(stature) * step);
    const scene = !p.grounded ? null : clip ? { clip, frame: 0, way: this.way, step } : { clip: REST, frame: (time - this.from) * 60 };

    lift.position.y = 0; lift.matrixWorld.identity();
    xf.x = p.x; xf.z = p.z; xf.yaw = round(p.heading - (v.direction * Math.PI) / 2); xf.visible = visible;
    v.update({
      prev: f, cur: f, alpha: 1, df: dt * 60, dt, time, freeze: 0, target: { x: p.x + Math.sin(p.heading) * 4, eye: v.eye, z: p.z + Math.cos(p.heading) * 4 },
      look: p.grounded ? 0.35 : undefined, scene, transform: xf, face: { angry: 0.06, smile: 0.14 },
    });
    lift.position.y = p.y - high;
  }

  dispose() { this.view.dispose(); this.lift.removeFromParent(); }
}
