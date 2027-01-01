import type { Ground } from '../core/Ground';

/** Whom the camera of the press looks at: the middle of their head, which way they look, and how many times as far away it has to stay, for somebody in a car. */
export interface Face { x: number; y: number; z: number; heading: number; far: number }
/** Where the camera is, what it looks at, and its angle in degrees. */
export interface Aim { eye: [number, number, number]; at: [number, number, number]; fov: number }
/** From which side it looks, in radians from the way they look: from the front if there is room, or else from wherever there is. */
const SIDES = [0.42, -0.42, 1, -1, 0, 1.8, -1.8, 2.6];
const AWAY = 2.25, ROOM = 0.22;

/** Goes around somebody slowly with its eye on their face. It stays on its side for as long as nothing comes in between: a picture that jumps to and fro shows nobody anything. */
export function cameraman(ground: Pick<Ground, 'sweep' | 'height'>, face: () => Face): (seconds: number) => Aim {
  let side = -1;
  return (seconds) => {
    const f = face(), away = AWAY * f.far, sway = 0.16 * Math.sin(seconds * 0.45), rise = 0.1 * f.far;
    const look = (i: number) => { const a = f.heading + SIDES[i] + sway, dx = Math.sin(a), dz = Math.cos(a), dy = rise / away; return { dx, dy, dz, room: ground.sweep(f.x, f.y, f.z, dx, dy, dz, away, ROOM) }; };
    let to = side < 0 ? null : look(side);
    if (!to || to.room < away * 0.9) { const all = SIDES.map((_, i) => look(i)), i = all.findIndex((l) => l.room >= away * 0.98); side = i >= 0 ? i : all.reduce((best, l, j) => (l.room > all[best].room + 0.05 ? j : best), 0); to = all[side]; }
    const { dx, dy, dz } = to, far = Math.max(0.9, Math.min(away, to.room)), low = 0.2 * f.far;
    // the head is in the upper half of the picture: the headline is below
    return { eye: [f.x + dx * far, f.y + dy * far, f.z + dz * far], at: [f.x, f.y - low, f.z], fov: 34 };
  };
}
