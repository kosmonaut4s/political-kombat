import type { CityScene } from './CityFilm';
import { act, cam, flash, glide, look, ride, shake, smile, sound, walk } from './shots';

/**
 * What the hole in the budget is and why gold belongs into it, told once, when somebody comes to it for the first time. Hole, gold and notes are those of the square itself: view/HoleShow.ts moves them
 * by the seconds of the film. As for the vote, +z goes towards the lobby of guide/vote.ts, and the ground is at 0.
 */
/** Seconds of the film: the street falls in, the player has a bar and throws it in, and comes too near. */
export const HOLE_CUES = { opens: 3.4, lifts: 11, gives: 14.1, out: 21.5 } as const;
/** Where the player stands, where the bar lies, from where it is thrown, how near is too near, and where one comes down. */
const SPOTS = { first: [-3.6, 10.6], bar: [-3, 9.5], throws: [-2.5, 8.2], near: [-2.1, 6.9], lands: [-4.4, 11.4] } as const;
/** When each of the ways begins, seconds until the figure is under way, and metres in a second: as measured for cinema/vote.ts. */
const WAYS = [[11.9, SPOTS.first, SPOTS.throws], [19, SPOTS.throws, SPOTS.near]] as const, LATE = 0.55, SPEED = 1.76;
/** Where the player is in the film: the bar floats over them until they throw it. */
export function payerAt(s: number): [side: number, ahead: number] {
  let at: readonly [number, number] = SPOTS.first; for (const [from, a, b] of WAYS) { const k = Math.min(1, Math.max(0, ((s - from - LATE) * SPEED) / Math.hypot(b[0] - a[0], b[1] - a[1]))); if (k > 0) at = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }
  return [at[0], at[1]];
}
/** Where the bar lies until then. */
export const BAR = SPOTS.bar;
export const HOLE: CityScene = {
  text: ['Jeder Haushalt hat ein Loch. Dieses hier ist neu, es ist tief, und niemand war es. Ringsum liegt noch Gold aus besseren Jahren. Wirf es hinein. Das Loch wird davon erst einmal größer. Das ist normal. Geh nur nicht zu nah ran, sonst wirst Du eingespart.'],
  plan: { cast: { hero: { at: SPOTS.first, heading: 160, rest: 'stand' } }, beats: [{ say: 0.9, rest: 1.6, cues: [
    look(0, 'hero', [0, 0, 0]),
    // light comes out of the cracks, and the street falls in
    glide(0, 5.2, cam([0, 1.3, 0], 30, 17, 23, 13, { fov: 52, up: { wide: 13 } }), cam([0, 0.9, 0], 15, 22, 19, 10.7, { fov: 52, up: { wide: 12 } })), sound(0.2, 'thunder', 0.3), shake(0.3, 0.2), shake(1.6, 0.25), sound(1.7, 'thunder', 0.35), shake(2.7, 0.3),
    sound(HOLE_CUES.opens, 'thunder', 0.7), sound(HOLE_CUES.opens + 0.05, 'land', 1), shake(HOLE_CUES.opens, 0.8), flash(HOLE_CUES.opens, 0.3, [1, 0.75, 0.3]), sound(HOLE_CUES.opens + 0.5, 'whoosh', 0.7), act(HOLE_CUES.opens + 0.1, 'hero', 'brace'),
    // how deep it is
    glide(5.2, 4.2, cam([0, -0.8, 0], -18, 38, 12, 6.8, { fov: 54, up: { wide: 8 } }), cam([0, -1.6, 0], -52, 66, 11, 6.2, { fov: 58, up: { wide: 8 } })), sound(5.4, 'whoosh', 0.4), sound(7.4, 'noEnergy', 0.35),
    // the gold, and the player with it
    glide(9.4, 3, cam([-3.3, 1.55, 10.1], 152, 5, 6.2, 3.5, { fov: 42, up: { wide: 3 } }), cam([-3.3, 1.65, 10.1], 138, 4, 5.6, 3.2, { fov: 42, up: { wide: 2.8 } })), look(9.5, 'hero', [SPOTS.bar[0], 0.3, SPOTS.bar[1]]), sound(HOLE_CUES.lifts, 'hitMetal', 0.4), sound(HOLE_CUES.lifts + 0.1, 'heal', 0.5), smile(HOLE_CUES.lifts, 'hero'), look(11.5, 'hero', [0, 0, 0]),
    walk(WAYS[0][0], 'hero', [SPOTS.throws], 163, { pace: 1 }), sound(WAYS[0][0], 'tick', 0.3),
    // across the hole: in with it
    ride(12.4, 2.3, cam([-2.5, 1.6, 7.9], 164, 11, 12, 6.8, { fov: 46, up: { wide: 6 } }), cam([-2.1, 1.5, 7.2], 171, 13, 10.6, 6, { fov: 46, up: { wide: 5.4 } })), act(HOLE_CUES.gives - 0.35, 'hero', 'point'), sound(HOLE_CUES.gives, 'whoosh', 0.8),
    // and it grows
    glide(14.7, 4.3, cam([0, 0.2, 0], 24, 44, 19, 10.7, { fov: 50, up: { wide: 13 } }), cam([0, 0.2, 0], 8, 50, 17.5, 9.9, { fov: 50, up: { wide: 12.5 } })), sound(14.85, 'land', 0.9), shake(14.85, 0.5), sound(15, 'noEnergy', 0.6), sound(15.1, 'thunder', 0.4),
    walk(WAYS[1][0], 'hero', [SPOTS.near], 163, { pace: 1 }),
    glide(19, 3.1, cam([-2.1, 1.5, 7], 78, 4, 7.4, 4.2, { fov: 44, up: { at: [-1.6, 1.8, 6], wide: 6.4 } }), cam([-2.1, 1.5, 6.7], 66, 3, 6.6, 3.7, { fov: 44, up: { at: [-1.6, 1.8, 5.8], wide: 6 } })), look(19.2, 'hero', [-1, -1, 3]),
    sound(HOLE_CUES.out, 'whoosh', 1), sound(HOLE_CUES.out + 0.05, 'hitEnergy', 0.7), shake(HOLE_CUES.out, 0.9), flash(HOLE_CUES.out, 0.45, [1, 0.8, 0.4]), act(HOLE_CUES.out, 'hero', 'flail'),
    // it rains money, and there they are again
    { at: 22.1, do: 'stand', who: 'hero', on: SPOTS.lands, heading: 30, rest: 'stand' }, look(22.1, 'hero', 'camera'), sound(22.1, 'land', 0.7), act(22.5, 'hero', 'shrug'),
    glide(22.1, 3, cam([-4.2, 1.5, 11.2], 24, 5, 7, 3.9, { fov: 44, up: { wide: 2.5 } }), cam([-4.2, 1.5, 11.2], 15, 4, 6.2, 3.5, { fov: 44, up: { wide: 2.2 } })),
  ] }] },
};
