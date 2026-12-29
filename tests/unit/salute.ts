import { Quaternion, type Vector3 } from 'three';
import { P, type Pose } from '@/game/animation/pose';
import type { PoseRig } from '@/game/animation/PoseRig';

const D = 180 / Math.PI;
/** Directions from which somebody could look at the figure or take a picture of it. */
const VIEWS = Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12);

/**
 * Could a still picture of this pose be taken for a banned salute (§ 86a StGB)? That is one open hand raised forwards at the end of an
 * arm that looks long and straight, while the other arm hangs down. Judged by what the picture shows, not by the bend in space: an
 * elbow that points at the camera makes a bent arm look straight. Returns the raising angle, or 0.
 */
export function saluteLike(rig: PoseRig, pose: Pose, s: 'l' | 'r', fingers: Vector3): number {
  const o = s === 'l' ? P.lhX : P.rhX, t = s === 'l' ? 'r' : 'l';
  if (pose[o + 6] > 0.7) return 0;
  const a = rig.joint(`upperarm_${s}`), b = rig.joint(`lowerarm_${s}`), c = rig.joint(`hand_${s}`), tip = fingers.clone().applyQuaternion(rig.turn(`hand_${s}`, new Quaternion())).add(c), a2 = rig.joint(`upperarm_${t}`), c2 = rig.joint(`hand_${t}`);
  const across = rig.joint('upperarm_l').clone().sub(rig.joint('upperarm_r')), spine = rig.joint('neck_01').clone().sub(rig.joint('pelvis')).normalize(), ahead = across.cross(spine).normalize(), length = a.distanceTo(b) + b.distanceTo(c);
  if (spine.y < 0.7 || c.clone().sub(a).normalize().dot(ahead) < -0.2) return 0;
  const steep = (p: Vector3, q: Vector3) => Math.asin((q.y - p.y) / q.distanceTo(p)) * D;
  // both arms up is a cheer
  if (steep(a2, c2) > Math.max(-4, steep(a, c) - 40) && a2.distanceTo(c2) > 0.5 * length) return 0;
  for (const v of VIEWS) {
    const x = Math.cos(v), z = Math.sin(v), flat = (p: Vector3, q: Vector3): [number, number] => [(q.x - p.x) * x + (q.z - p.z) * z, q.y - p.y];
    const turn = (p: [number, number], q: [number, number]) => Math.abs(Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1])) * D;
    const whole = flat(a, tip), up = Math.atan2(whole[1], Math.abs(whole[0])) * D, upper = flat(a, b), fore = flat(b, c), hand = flat(c, tip);
    if (up > 12 && up < 68 && Math.hypot(...flat(a, c)) > 0.62 * length && turn(upper, fore) < 38 && turn(fore, hand) < 40) return up;
  }
  return 0;
}
