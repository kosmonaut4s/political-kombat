import { Vector3 } from 'three';
import type { Limb } from '@/game/animation/Animator';
import type { Body } from '@/game/animation/Body';
import type { Anchors } from './look';

/** Moves are described for somebody who faces right; facing left it is the other hand or foot. */
export const OPPOSITE: Record<Limb, Limb> = { hand_l: 'hand_r', hand_r: 'hand_l', foot_l: 'foot_r', foot_r: 'foot_l' };
const v = new Vector3();

export function anchors(dir: 1 | -1, tall: number): Anchors {
  const p = () => new Vector3(), a = { floor: p(), hand: p(), off: p(), elbow: p(), offElbow: p(), chest: p(), head: p(), hips: p(), knee: p(), offKnee: p(), foot: p(), offFoot: p(), tip: p() };
  return { ...a, dir, tall, held: '', all: [a.head, a.chest, a.hips, a.hand, a.off, a.elbow, a.offElbow, a.knee, a.offKnee] };
}

/** Reads from the posed skeleton where the effects of a figure belong. `l` is the limb that strikes, for somebody who faces right. */
export function readAnchors(a: Anchors, body: Body, l: Limb): void {
  const lead = (l === 'hand_l') === (body.facing < 0) ? 'r' : 'l', rear = lead === 'l' ? 'r' : 'l';
  a.dir = body.facing;
  a.floor.copy(body.place);
  for (const [s, hand, elbow, knee, foot] of [[lead, a.hand, a.elbow, a.knee, a.foot], [rear, a.off, a.offElbow, a.offKnee, a.offFoot]] as const) {
    // the middle of the fist, not the wrist
    body.joint(`lowerarm_${s}`, elbow); body.joint(`hand_${s}`, hand); hand.addScaledVector(v.copy(hand).sub(elbow), 0.3);
    body.joint(`calf_${s}`, knee); body.joint(`foot_${s}`, foot);
  }
  body.joint('spine_03', a.chest); body.joint('head', a.head); a.head.y += 0.06; body.joint('pelvis', a.hips);
}

/** Where a limb strikes: with the knuckles, the toes or the shoulder, or, `armed`, with the end of a tool that has a way of its own. */
export function limbEnd(body: Body, l: Limb, anim: string | undefined, armed: boolean, out: Vector3): Vector3 {
  const limb = body.facing < 0 ? OPPOSITE[l] : l, s = limb.slice(-1);
  // whoever lands on somebody does so with both feet
  if (anim === 'stomp') { body.joint('foot_l', out).lerp(body.joint('foot_r', v), 0.5); out.y -= 0.07; return out; }
  // arms that are thrown wide do not touch anybody, the light in front of the chest does
  if (anim === 'powerup') { body.joint('spine_03', out).x += body.facing * 0.5; return out; }
  if (anim === 'shoulder') { body.joint(`upperarm_${s}`, out).x += body.facing * 0.08; return out; }
  if (armed && body.tool.k > 0 && limb.startsWith('hand')) return body.toolEnd(out);
  const hand = limb.startsWith('hand');
  body.joint(`${hand ? 'lowerarm' : 'calf'}_${s}`, v); body.joint(limb, out);
  return out.addScaledVector(v.sub(out), hand ? -0.42 : -0.3);
}
