import type { CityScene } from './CityFilm';
import { act, cam, flash, glide, look, ride, shake, smile, sound, turn } from './shots';

/**
 * What coalition talks are, told once, when somebody takes the treaty for the first time. Tables, chandeliers and people are those of the court itself: view/DealShow.ts moves them by the seconds of the film.
 * As on the court, +z goes from the Chancellery to whoever looks at it, and the ground is at 0.
 */
/** How everybody feels at first; and who signs when, and how everybody feels then. */
export const DEAL_CUES: { moods: readonly number[]; signs: readonly (readonly [at: number, who: number, moods: readonly number[]])[] } = { moods: [3, 3, 0], signs: [[14, 2, [2, 3, 1]], [17.8, 0, [3, 2, 1]], [19.7, 2, [2, 2, 2]]] };
/** From when all three are equally unhappy: the light has run on to the last one. */
export const AGREED = 20.9;
/** Where the player stands in the film, with the treaty over their head. */
export const ENVOY = [1.6, 4.4] as const;
export const DEAL: CityScene = {
  text: ['Drei, die nicht zusammenpassen, sollen zusammen regieren. Frau Mehr will von allem mehr, Herr Weniger will von allem weniger, und Dr. Später will das später klären. Jede Unterschrift freut den einen und ärgert den nächsten. Der Vertrag steht, wenn alle drei gleich unzufrieden sind. Das nennt man Kompromiss.'],
  plan: { cast: { hero: { at: ENVOY, heading: 180, rest: 'stand' } }, beats: [{ say: 0.9, rest: 1.4, cues: [
    look(0, 'hero', [0, 3, -9]),
    glide(0, 4.9, cam([0, 5, -3], 34, 2, 30, 16.9, { fov: 52, up: { wide: 17 } }), cam([0, 4.3, -3], 10, 1, 23, 12.9, { fov: 52, up: { wide: 14.5 } })), sound(0.1, 'gong', 0.6), ...[1, 1.9].flatMap((t) => [sound(t, 'hitEnergy', 0.4), sound(t + 0.1, 'heal', 0.4), flash(t, 0.08, [1, 0.8, 0.5])]),
    // one with everything, one with a page, one with a clock
    glide(4.9, 3, cam([-7.5, 1.95, 1.1], 36, 3, 6, 3.4, { fov: 42, up: { wide: 3.1 } }), cam([-7.6, 1.7, 1], 50, 4, 4.3, 2.45, { fov: 40, up: { wide: 2.2 } })), sound(5, 'whoosh', 0.4),
    glide(7.9, 2.6, cam([0, 1.75, -7.9], -20, 7, 5.2, 2.9, { fov: 42, up: { wide: 2.9 } }), cam([0, 1.45, -8], -7, 9, 3.6, 2, { fov: 40, up: { wide: 2 } })), sound(8, 'whoosh', 0.4),
    glide(10.5, 3.1, cam([8.3, 1.75, 0.6], -30, 3, 5.6, 3.15, { fov: 42, up: { wide: 3 } }), cam([8.2, 1.6, 0.7], -44, 4, 4.6, 2.6, { fov: 40, up: { wide: 2.5 } })), sound(10.6, 'whoosh', 0.4), ...[11.2, 12.2, 13.2].map((t) => sound(t, 'tick', 0.5)),
    // three dots, and the light runs on to the next one
    ride(13.6, 1.5, cam([7.3, 2.6, 1.2], -48, 2, 7.4, 4.2, { fov: 46, up: { wide: 4 } }), cam([7.2, 2.7, 1.2], -46, 2, 7.2, 4.05, { fov: 46, up: { wide: 3.9 } })), sound(14, 'whoosh', 0.6), sound(14.55, 'heal', 0.6), sound(14.7, 'whoosh', 0.5),
    ride(15.1, 2.4, cam([7.2, 2.7, 1.2], -46, 2, 7.2, 4.05, { fov: 46, up: { wide: 3.9 } }), cam([-7.3, 3, 1.1], 46, 1, 7.8, 4.4, { fov: 46, up: { wide: 4.2 } }), false), sound(15.2, 'tick', 0.7),
    // from above one sees how it goes round
    glide(17.5, 3.2, cam([0, 0.6, -0.6], 26, 38, 25, 14, { fov: 50, up: { wide: 17 } }), cam([0, 1, -0.6], 8, 30, 23, 12.9, { fov: 50, up: { wide: 16 } })), ...[17.8, 19.7].flatMap((t) => [sound(t, 'whoosh', 0.6), sound(t + 0.55, 'heal', 0.6), sound(t + 1.15, 'tick', 0.6)]),
    turn(19, 'hero', 20), ride(20.7, 4.6, cam([0.4, 3, 0], 8, 1, 19, 10.7, { fov: 54, up: { wide: 15 } }), cam([0, 5, -1], -6, -4, 26, 14.6, { fov: 56, up: { wide: 19 } })), flash(AGREED, 0.3, [1, 0.8, 0.45]), shake(AGREED, 0.3), sound(AGREED, 'gong', 0.9), sound(AGREED + 0.1, 'cheer', 0.7), sound(AGREED + 0.5, 'heal', 0.6), smile(20.9, 'hero'), act(21.2, 'hero', 'fistup'),
  ] }] },
};
