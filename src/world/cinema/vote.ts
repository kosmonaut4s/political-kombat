import type { CityScene } from './CityFilm';
import { act, cam, flash, glide, look, ride, shake, smile, sound } from './shots';

/**
 * What a "Hammelsprung" is, told once, when somebody comes to the three doors for the first time. Doors, ram and light are those of the square itself: view/VoteShow.ts moves them by the seconds of the film.
 * As on the square, +z goes from the doors to the lobby, and the ground is at 0.
 */
/** Seconds of the film: all of it rises out of the ground, the doors open, somebody votes at the door with that number, the player gets an opinion and runs off with it. */
export const VOTE_CUES = { up: 4.8, opens: 10.4, votes: [[12.5, 0], [13.3, 1], [14, 2], [14.8, 0], [15.5, 1]], idea: 17, goes: 25.25 } as const;
/** Where the player stands then. */
export const VOTER = [-2.8, 9.7] as const;
/** The way from there through the door, when it begins, seconds until the figure is under way, and metres in a second: both measured in the game. */
const RUN = { from: 19.2, way: [VOTER, [-4.6, 4.2], [-5.8, -2], [-5.8, -11]], late: 0.55, speed: 3.08 } as const;
/** Where the player is in the film: the opinion floats over them until they are through. */
export function voterAt(s: number): [side: number, ahead: number] {
  let left = Math.max(0, s - RUN.from - RUN.late) * RUN.speed; for (let i = 1; i < RUN.way.length; i++) { const [a, b] = [RUN.way[i - 1], RUN.way[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (left < l) return [a[0] + ((b[0] - a[0]) * left) / l, a[1] + ((b[1] - a[1]) * left) / l]; left -= l; }
  return [-5.8, -11];
}
export const VOTE: CityScene = {
  text: ['Niemand weiß, wer die Abstimmung gewonnen hat? Dann müssen alle raus und durch eine von drei Türen wieder rein. Das heißt Hammelsprung. Odysseus kannte das schon: Er entkam dem Riesen unter einem Widder. Hol Dir eine Meinung und lauf los. Was herauskommt, gilt in ganz Berlin.'],
  plan: { cast: { hero: { at: VOTER, heading: 176, rest: 'stand' } }, beats: [{ say: 0.9, rest: 1.2, cues: [
    look(0, 'hero', [0, 4, -7]),
    glide(0, 4.8, cam([0, 3.5, -1.5], 36, 3, 26, 14.6, { fov: 52, up: { wide: 15 } }), cam([0, 3.9, -2.5], 22, 1, 23, 13, { fov: 52, up: { wide: 14 } })), sound(0.1, 'thunder', 0.35), shake(0.2, 0.3), shake(1.5, 0.3), sound(1.4, 'thunder', 0.3), sound(3.1, 'land', 0.7), sound(3.5, 'hitMetal', 0.5),
    // he who hangs below the ram
    glide(4.8, 4.6, cam([-0.1, 2.1, 7], 26, 3, 5.6, 3.15, { fov: 40, up: { wide: 3.4 } }), cam([-0.55, 1.55, 7.2], -8, -3, 3.3, 1.86, { fov: 38, up: { wide: 2 } })), sound(5.2, 'heal', 0.35),
    ride(9.4, 3, cam([0, 3.4, -7], 15, -7, 15, 8.4, { fov: 52, up: { wide: 8 } }), cam([0, 3.7, -7], 4, -8, 13.4, 7.5, { fov: 52, up: { wide: 7.6 } })), flash(10.5, 0.25, [0.6, 0.9, 1]), shake(10.5, 0.35), sound(10.4, 'gong', 0.9), sound(10.5, 'whoosh', 0.8),
    // from behind: they come towards us
    glide(12.4, 3.9, cam([-1.6, 2.5, -8.5], 158, 2, 13.5, 7.6, { fov: 52, up: { wide: 7 } }), cam([0.4, 2.7, -8.5], 176, 2, 15, 8.4, { fov: 52, up: { wide: 7.6 } })),
    ...VOTE_CUES.votes.flatMap(([at]) => [sound(at, 'whoosh', 0.7), sound(at + 0.3, 'hitEnergy', 0.35), sound(at + 0.6, 'heal', 0.35)]),
    glide(16.3, 3.1, cam([-2.9, 1.9, 9.6], -24, 4, 5, 2.8, { fov: 42, up: { wide: 2.5 } }), cam([-2.9, 1.95, 9.4], -12, 3, 4.5, 2.55, { fov: 42, up: { wide: 2.4 } })), sound(17, 'tick', 0.6), sound(17.05, 'heal', 0.6), smile(17, 'hero'), act(17.5, 'hero', 'fistup'),
    { at: RUN.from, do: 'walk', who: 'hero', path: RUN.way.slice(1), heading: 180, gait: 'driven', pace: 1.75 },
    ride(19.4, 3.3, cam([-3.4, 2.3, 5], -10, 4, 10.5, 5.9, { fov: 52, up: { wide: 5.4 } }), cam([-1.5, 4.4, -4], -4, 0, 20, 11.2, { fov: 54, up: { wide: 12 } })),
    // through the light, towards us
    ride(22.7, 3.6, cam([-5.6, 2.3, -7], 163, 3, 7.4, 4.2, { fov: 50, up: { wide: 3.6 } }), cam([-5.7, 1.9, -8.2], 170, 2, 6.2, 3.5, { fov: 48, up: { wide: 2.9 } })), sound(25, 'whoosh', 0.8), flash(25.05, 0.2, [0.6, 0.9, 1]), sound(25.3, 'heal', 0.5), sound(25.3, 'cheer', 0.5), shake(25.05, 0.2),
  ] }] },
};
