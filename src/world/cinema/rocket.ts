import { LANDING, LAUNCH, climb } from '../view/RocketSite';
import { PAD, AXIS } from '../rocket/plan';
import type { Spot } from '../fight/spot';
import type { CityScene } from './CityFilm';
import { act, cam, flash, glide, look, ride, shake, smile, sound, walk } from './shots';

/** How a flight leaves Berlin and how one arrives. The rocket, its fire and its clouds are those of the space port: view/RocketSite.ts moves them by the seconds of the film. The middle is the foot of its axis, +z looks to the city. */
export const PORT_SPOT: Spot = { ...AXIS, y: PAD.top, yaw: 0, tilt: 0 };
const { fire, lift } = LAUNCH, { down } = LANDING, FACE = [3.6, 10.9] as const;
const at = (t: number, more = 0): readonly [number, number, number] => [0, 20 + climb(t - lift) + more, 0];
/** Seconds after which the city is left behind and the sky takes over. */
export const LEAVES = 17.2;
export const LAUNCHING: CityScene = {
  text: ['Der erste Raumhafen von Berlin-Mitte. Genehmigt wurde er aus Versehen, gebaut hast ihn Du. Drei. Zwei. Eins. Und diesmal hebt wirklich etwas ab.'],
  plan: { cast: { hero: { at: FACE, heading: 200, rest: 'stand' } }, beats: [{ say: 0.6, rest: 9.5, cues: [
    // the figure in its suit is there a moment after the city
    { at: 0, do: 'fade', to: 1, for: 0 }, { at: 0.4, do: 'fade', to: 0, for: 0.6 }, glide(0, 3, cam([FACE[0], 1.45, FACE[1]], 18, 2, 4.6, 2.6, { fov: 46, up: { wide: 2.2 } }), cam([FACE[0], 1.6, FACE[1]], 32, -3, 5.4, 3.1, { fov: 50, up: { wide: 2.6 } })), look(0, 'hero', [0, 30, 0]), smile(0.8, 'hero'), sound(0.3, 'tick', 0.5),
    walk(2.4, 'hero', [[3.2, 9.2]], 195, { pace: 1 }),
    // once around it
    glide(3, 2.9, cam([1, 12, 0], 52, 3, 44, 25, { fov: 50, up: { wide: 24 } }), cam([0, 21, 0], 16, 7, 50, 28, { fov: 50, up: { wide: 26 } })), sound(3.1, 'whoosh', 0.5), { at: 4.2, do: 'leave', who: 'hero' },
    ...[5.2, 6.2, 7.2].map((t) => sound(t, 'gong', 0.55)),
    ride(5.9, 2.3, cam([0, 30, 0], -28, -8, 15, 8.4, { fov: 44, up: { wide: 9 } }), cam([0, 34, 0], -14, -4, 18, 10, { fov: 44, up: { wide: 11 } })),
    // it lights
    glide(8.2, 2.2, cam([0, 6.5, 0], 24, 1, 27, 15, { fov: 44, up: { wide: 16 } }), cam([0, 8, 0], 36, -1, 33, 19, { fov: 46, up: { wide: 19 } })), sound(fire, 'thunder', 1), sound(fire + 0.1, 'hitEnergy', 0.6), flash(fire, 0.35, [1, 0.7, 0.35]), shake(fire, 0.5), shake(fire + 0.8, 0.5), shake(fire + 1.5, 0.6), sound(fire + 1.3, 'thunder', 0.9),
    // and rises over the meadow, the tower and the houses
    glide(lift, 3.3, cam([0, 20, 0], 30, -5, 62, 35, { fov: 54, up: { wide: 32 } }), cam([at(lift + 3.3)[0], at(lift + 3.3)[1], 0], 20, -9, 74, 42, { fov: 56, up: { wide: 36 } })), sound(lift, 'thunder', 1), sound(lift + 0.2, 'whoosh', 1), shake(lift, 0.8), shake(lift + 1, 0.6), shake(lift + 2, 0.4), sound(lift + 2, 'thunder', 0.8), sound(lift + 2.5, 'cheer', 0.5),
    glide(lift + 3.3, 3.5, cam(at(lift + 3.3, 4), -35, 38, 80, 45, { fov: 58, up: { wide: 42 } }), cam(at(lift + 6.8, 4), -15, 58, 120, 68, { fov: 62, up: { wide: 62 } })), sound(lift + 3.4, 'whoosh', 0.8), sound(lift + 4.6, 'thunder', 0.5), ...[0.3, 0.2, 0.1, 0, -0.1, -0.2, -0.3].map((s) => flash(LEAVES - s, 1, [0.8, 0.95, 1])),
  ] }] },
};
export const ARRIVING: CityScene = {
  text: ['Berlin, von oben. Aus Würfeln sind Häuser geworden. Die Landung ist sanft, die Einreise wird es nicht.'],
  plan: { cast: { hero: { at: [40, 40], heading: 0, rest: 'stand' } }, beats: [{ say: 0.5, rest: 5, cues: [
    flash(0, 0.8, [0.75, 0.92, 1]), glide(0, 3.1, cam([0, 20 + climb(down * 1.05), 0], -20, 52, 110, 62, { fov: 60, up: { wide: 58 } }), cam([0, 20 + climb((down - 3.1) * 1.05), 0], 8, 24, 70, 40, { fov: 56, up: { wide: 36 } })), sound(0.1, 'whoosh', 0.9), sound(0.4, 'thunder', 0.5), shake(0.5, 0.3),
    glide(3.1, 4.3, cam([0, 20 + climb((down - 3.1) * 1.05) * 0.5, 0], 34, -6, 76, 43, { fov: 56, up: { wide: 36 } }), cam([0, 18, 0], 24, -2, 58, 33, { fov: 52, up: { wide: 30 } })), sound(3.2, 'thunder', 0.8), shake(4, 0.4), sound(5.4, 'thunder', 0.9), shake(5.6, 0.6), shake(6.6, 0.7),
    sound(down, 'land', 1), shake(down, 0.9), glide(down, 2, cam([0, 6, 0], 30, 5, 26, 15, { fov: 48, up: { wide: 18 } }), cam([0, 7, 0], 20, 6, 23, 13, { fov: 48, up: { wide: 16 } })), sound(down + 0.5, 'whoosh', 0.6),
    { at: 9.4, do: 'stand', who: 'hero', on: [4, 9], heading: 0, rest: 'stand' }, look(9.4, 'hero', 'camera'), walk(9.5, 'hero', [[4, 10.4]], 0, { pace: 1 }), act(11, 'hero', 'wave'), smile(10.8, 'hero'), sound(10.9, 'cheer', 0.5),
    glide(9.4, 4, cam([4, 1.5, 10.2], 20, -4, 7.5, 4.2, { fov: 50, up: { wide: 3 } }), cam([4, 1.55, 10.4], 8, -7, 5.6, 3.2, { fov: 50, up: { wide: 2.4 } })),
  ] }] },
};
