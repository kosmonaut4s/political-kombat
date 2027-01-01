import { Euler, type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { Ground } from '../core/Ground';
import type { Trade } from './workers';

/** Metres that have to be seen: how high and how wide. */
type Seen = readonly [high: number, wide: number];

/** Metres that have to be seen of each of them with all its light: how high and how wide. */
export const SIZE: Readonly<Record<Trade | 'small', Seen>> = { small: [1.75, 1.9], sweep: [1.55, 2.5], lamp: [3.3, 2.8], vote: [3.05, 2.5], office: [2.15, 2.4], demo: [3, 2.8] };
/** Seconds in which the camera goes there, and the angles from which one may look at it, the best first. */
const GOES = 0.9, ANGLES = [0.45, 0.9, 1.4, 2.1, 2.8] as const;
const soft = (v: number) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };

/**
 * Looks at a robot while somebody talks to it, so that the card does not lie over it. `free` says how much of the width on the left and of the height at the
 * top stays free, `size` may change while one looks, `front` where its face is or will be, `wave` from 0 to 1 that more of the square has to be seen, `sky` something high above that is looked at as long as it is there. `still`: without any movement of its own.
 */
export function watchRobot(w: { x: number; y: number; z: number }, size: Seen | (() => Seen), front: number, from: { x: number; z: number }, g: Ground, free: () => readonly [wide: number, high: number], still: boolean, wave = () => 0, sky: () => { x: number; y: number; z: number } | null = () => null): (lens: PerspectiveCamera) => boolean {
  let up_ = 0, last = performance.now(), over: { x: number; y: number; z: number } | null = null; const low = new Vector3(), tilt = new Quaternion(), first = performance.now(), old = { at: new Vector3(), turn: new Quaternion() }, to = new Vector3(), turn = new Quaternion(), side = Math.sin(Math.atan2(from.x - w.x, from.z - w.z) - front) > 0 ? -1 : 1, cy = w.y + 1.5; let angle: number | null = null;
  return (lens) => {
    const [high, wide] = typeof size === 'function' ? size() : size, [fx, fy] = free(), v = Math.tan((lens.fov * Math.PI) / 360), h = v * lens.aspect, t = (performance.now() - first) / 1000, far = Math.max(2.6, high / (2 * v * fy), wide / (2 * h * fx)) * (1.12 + (still ? 0 : 0.7 * soft(wave()))), mid = w.y + high * 0.5, up = high * 0.16 + 0.12;
    const room = (a: number) => { const x = Math.sin(a), z = Math.cos(a), y = (mid + up - cy) / far, l = Math.hypot(1, y), past = Math.min(1.1, far * 0.4); return past + g.sweep(w.x + x * past, cy + y * past, w.z + z * past, x / l, y / l, z / l, (far - past) * l, 0.25) / l; };
    // from the front if there is room, on the side where nobody stands; and there it stays
    if (angle === null) { let most = 0; angle = front + side * ANGLES[0]; for (const a of ANGLES.flatMap((k) => [k * side, -k * side])) { const r = room(front + a); if (r > most + 0.4) { most = r; angle = front + a; } if (r > far - 0.3) break; } old.at.copy(lens.position); old.turn.copy(lens.quaternion); }
    const a = angle + (still ? 0 : Math.sin(t * 0.35) * 0.09), r = Math.min(far, room(a)), x = w.x + Math.sin(a) * r, z = w.z + Math.cos(a) * r, y = cy + ((mid + up - cy) * r) / far; to.set(x, y, z);
    // turned a little away from it, so that it stands in the middle of what is free
    const yaw = Math.atan2(x - w.x, z - w.z) - Math.atan((1 - fx) * h), pitch = Math.atan2(mid - y, r) - Math.atan((1 - fy) * v); turn.setFromEuler(new Euler(pitch, yaw, 0, 'YXZ'));
    // what is high in the sky is looked at from below, from where whoever has asked for it stands
    const top = sky(), now = performance.now(); up_ = Math.max(0, Math.min(1, up_ + ((top ? 1 : -1) * (still ? 9 : (now - last) / 1000)) / 1.7)); last = now; over = top ?? over;
    if (up_ > 0 && over) { const b = Math.atan2(w.x - over.x, w.z - over.z), d = Math.hypot(over.x - w.x, over.z - w.z), past = d < 1 ? front : b, r2 = Math.min(5.5, room(past)); low.set(w.x + Math.sin(past) * r2, w.y + 1.62, w.z + Math.cos(past) * r2); const y2 = Math.atan2(low.x - over.x, low.z - over.z) - Math.atan((1 - fx) * h), p2 = Math.atan2(over.y - 3 - low.y, Math.hypot(over.x - low.x, over.z - low.z)) - Math.atan((1 - fy) * v); tilt.setFromEuler(new Euler(p2, y2, 0, 'YXZ')); const k2 = soft(up_); to.lerp(low, k2); turn.slerp(tilt, k2); }
    const k = still ? 1 : soft(t / GOES); lens.position.lerpVectors(old.at, to, k); lens.quaternion.slerpQuaternions(old.turn, turn, k); lens.updateMatrixWorld(); return true;
  };
}
