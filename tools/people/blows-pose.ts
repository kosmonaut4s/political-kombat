import { attackClip, sceneClip, STANCES } from '../../src/game/animation/clips';
import { motion, motionLength, sampleMotion } from '../../src/game/animation/motion';
import { lerpPose, P, type Pose, POSE_SIZE, sampleClip } from '../../src/game/animation/pose';
import { BASE_MOVES, moveLength } from '../../src/game/combat/baseMoves';

/** Seconds of the recording in which somebody is knocked off their feet, the same as in Animator.ts, and those in which they come to rest. */
export const FALL = [0.24, 0.64, 1.05] as const;
const smooth = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

/** The pose of a clip of blows.ts in one of sixty pictures a second. */
export function blowPose(id: string, frame: number, frames: number): Pose {
  const p: Pose = new Float32Array(POSE_SIZE), stance = STANCES.guard, last = frames - 1;
  const m = Object.values(BASE_MOVES).find((e) => e.anim === id);
  if (id === 'guard') {
    // breathing and a little bounce, which ends as it began
    const a = (frame / last) * Math.PI * 2; p.set(stance); p[P.hipY] -= 0.012 * (1 - Math.cos(a * 2)); p[P.hipX] += 0.012 * Math.sin(a); p[P.lhY] += 0.012 * Math.sin(a); p[P.rhY] += 0.012 * Math.sin(a + 1); p[P.spP] += 1.2 * Math.sin(a);
  } else if (id === 'fall') sampleMotion(p, motion('rugpull')!, FALL[0] + (FALL[2] - FALL[0]) * (frame / last));
  else if (id === 'rise') {
    const r = motion('rise')!; sampleMotion(p, r, (frame / last) * motionLength(r)); lerpPose(p, p, stance, smooth((frame / last - 0.56) / 0.44));
    // it begins the way the fall has ended
    const lies: Pose = new Float32Array(POSE_SIZE); sampleMotion(lies, motion('rugpull')!, FALL[2]); lerpPose(p, lies, p, smooth(frame / 14));
  } else if (m) sampleClip(p, attackClip(id, 'guard', { s: m.startup, a: m.active, r: m.recovery, T: moveLength(m) }), frame);
  else sampleClip(p, sceneClip(id, 'guard'), frame);
  return p;
}
