import type { Bulletin } from '../guide/bulletin';
import { SAYS } from '../guide/bulletin';
import { type Pose, toWorld } from '../guide/studio';
import type { CityScene } from './CityFilm';
import type { Key } from './night';
import { cam, glide, look, smile, sound } from './shots';

/**
 * The news of the day: from the player in the street up into the studio, past the anchor, the picture of light and the numbers, and out again into the night. View/LageShow.ts moves all of it
 * and leads the camera; the player stands in the middle of the place and looks up.
 */
/** Seconds of each paragraph at least: good evening, the top story, the numbers, the outlook. */
export const PARTS = [6.6, 7.2, 6.2, 8.2] as const;
/** In metres of the studio, two places for each paragraph after the first one, which is behind the player; then the angle, and degrees it has to show on each side on a narrow screen. */
export const WAY: readonly Key[] = [
  [-2.4, 3.1, 15, 0, 1.7, -1, 46, 20], [-0.75, 1.76, 4, 0.12, 1.9, -3.6, 35, 20],
  [1.2, 1.75, 3.7, 0.95, 1.97, -3.6, 39, 24], [0.35, 1.9, 4.1, 0, 2.24, -3.5, 33, 26],
  [-0.35, 1.98, 3.7, -0.03, 2.28, -3.5, 33, 26.5], [-1.05, 1.9, 3.5, -0.1, 2.08, -3.5, 34, 27],
  [-1.05, 1.74, 2.7, 0.2, 1.74, -1.6, 34, 15], [-2.2, 3.4, 19, 0, 1.5, 0, 46, 24],
];
/** For whoever wants calm pictures: one place for each paragraph. */
export const CALM = [1, 1.45, 2.4, 2.9] as const;
/** How far a paragraph has come after so many seconds. The last one stays with the anchor until they have said good night. */
export const along = (part: number, seconds: number): number => { const u = Math.min(1, seconds / PARTS[part]); return part + (part === PARTS.length - 1 ? u ** 2.2 : part === 0 ? 1 - (1 - u) ** 1.5 : u); };
/** The same places in the world. `eye`: where the player stands, `back`: metres of room behind them. */
export function wayOf(p: Pose, eye: { x: number; y: number; z: number }, back: number): Key[] {
  const dx = p.x - eye.x, dz = p.z - eye.z, far = Math.hypot(dx, dz) || 1, [u, v] = [dx / far, dz / far];
  return [[eye.x - u * back - v * 0.55, eye.y + 1.5, eye.z - v * back + u * 0.55, p.x, p.y + 0.6, p.z, 50, 20], ...WAY.map(([x, y, z, a, b, c, fov, wide]): Key => { const e = toWorld(p, x, z), t = toWorld(p, a, c); return [e.x, p.y + y, e.z, t.x, p.y + b, t.z, fov, wide]; })];
}

// the camera of the plan only says how long each paragraph lasts at least
const whole = (part: number) => { const shot = cam([0, 2, 0], 0, 5, 12, 8); return glide(0, PARTS[part], shot, shot, false); };
/** `up` and `off`: where the studio is, as the player sees it. */
export const lageFilm = (b: Bulletin, up: number, off: number): CityScene => ({
  text: [SAYS.hello, b.top.says, SAYS.numbers, b.end],
  plan: { cast: { hero: { at: [0, 0], heading: 180, rest: 'stand' } }, beats: [
    { say: 1.3, rest: 0.3, cues: [whole(0), /* until their clothes are there */ { at: 0, do: 'fade', to: 1, for: 0 }, { at: 0.2, do: 'fade', to: 0, for: 0.6 }, look(0, 'hero', [0, up + 1, -off]), sound(0.1, 'whoosh', 0.4), sound(2.2, 'gong', 0.5)] },
    { say: 0.5, rest: 0.4, cues: [whole(1), sound(0, 'whoosh', 0.35), sound(0.35, 'combo', 0.3)] },
    { say: 0.3, rest: 0.6, cues: [whole(2), sound(0, 'whoosh', 0.35), ...[0.9, 1.5, 2.1].map((at, i) => sound(at, 'tick', 0.5, (i - 1) * 0.3))] },
    { say: 0.3, rest: 1.4, cues: [whole(3), sound(0, 'whoosh', 0.3), smile(0, 'hero'), sound(PARTS[3] - 2, 'gong', 0.35)] },
  ] },
});
