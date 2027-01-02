import { AGAIN, FLASHES, OUT, PARTS, STEPS } from '../guide/night';
import type { CityScene } from './CityFilm';
import { act, cam, flash, glide, look, sound } from './shots';

/**
 * The long night in the chancellery, in one single ride of the camera: eight hours in which nothing happens. The house, those in it and the one who comes out are those of the city
 * (view/NightShow.ts moves them by the seconds of each paragraph, and the camera with them). The middle of the place is where the press waits; +z leads away from the house.
 */
/** Metres of the building at which its middle is, and where the player waits. */
export const MIDDLE = 24, WAITS = { x: 1.15, z: 26.2 } as const;
/** Metres of the building: where the camera is, and what it looks at; then its angle, and degrees it has to show on each side on a narrow screen. Two of them for each paragraph, and the first one before it begins. */
export type Key = readonly [x: number, y: number, z: number, tx: number, ty: number, tz: number, fov: number, wide: number];
export const WAY: readonly Key[] = [
  [2.9, 2.35, 31.4, 0.3, 4.4, 14, 46, 15], [1.4, 4.2, 30, -1.6, 13.6, 1, 54, 24],
  // over the low roof, and along the glass
  [-5.6, 13.4, 12.2, -7.3, 14.5, 0.7, 44, 22], [-6.7, 14.3, 7.3, -7.5, 14.25, 0.7, 42, 20], [-3.3, 14.4, 6.9, -2.9, 14.25, 0.7, 42, 20],
  [0.7, 14.5, 6.9, 1.3, 14.25, 0.7, 42, 20], [5, 14.7, 7, 5.7, 14.5, 0.7, 42, 20],
  // back, until all of it can be seen, with one light left
  [4.6, 18.4, 15, 1.6, 19.2, 0.7, 48, 24], [1.2, 12.5, 31.5, 0, 18.6, 0.7, 56, 24],
  // down to the door, and to whoever comes out
  [1.5, 3.5, 25, 0, 2.5, 16, 40, 12], [0.75, 2.62, 21.9, 0, 2.38, 17.9, 32, 9],
  [-0.9, 2.5, 27.6, -0.2, 8.5, 8, 48, 20], [-3.4, 2.5, 33.5, 0, 14.2, 0.7, 55, 24],
];
/** How fast a number changes at a place in the row: not at all where it turns, so that the camera never swings past a place and back. */
const pace = (before: number, after: number) => (before * after <= 0 ? 0 : Math.sign(before) * Math.min(Math.abs(before + after) / 2, 2.4 * Math.min(Math.abs(before), Math.abs(after))));
/** Where it is after `p` paragraphs: a smooth line through all of these places, or through those of another film that are two for each paragraph. */
export function keyAt(p: number, way: readonly Key[] = WAY): number[] {
  const t = Math.min(way.length - 1.0001, Math.max(0, p * 2)), i = Math.floor(t), u = t - i, [a, b, c, d] = [-1, 0, 1, 2].map((k) => way[Math.min(way.length - 1, Math.max(0, i + k))]);
  return b.map((v, k) => { const s = pace(v - a[k], c[k] - v), e = pace(c[k] - v, d[k] - c[k]); return ((2 * v - 2 * c[k] + s + e) * u + (-3 * v + 3 * c[k] - 2 * s - e)) * u * u + s * u + v; });
}
/** For whoever wants calm pictures it does not ride: one place for each paragraph. */
export const CALM = [0, 1.5, 2.5, 4, 5, 6] as const;

// the camera of the plan only says how long each paragraph lasts at least; the one that is seen is led by view/NightShow.ts
const whole = (part: number) => { const shot = cam([0, 2, 0], 0, 5, 22, 12); return glide(0, PARTS[part][0], shot, shot, false); };
export const NIGHT: CityScene = {
  text: [
    'Zwanzig Uhr. Im Kanzleramt wird verhandelt. Es geht um alles.',
    'Dreiundzwanzig Uhr. Es geht immer noch um alles. Nur der Kaffee ist schon weg.',
    'Zwei Uhr. Es ist nichts passiert. Das ist der spannendste Teil.',
    'Vier Uhr. Ein Licht nach dem anderen geht aus. Bis auf eins.',
    'Dann geht die Tür auf. Man hat sich geeinigt: Man trifft sich wieder.',
    'Und zwar heute. Um zwanzig Uhr.',
  ],
  plan: { cast: { hero: { at: [WAITS.x, WAITS.z - MIDDLE], heading: 176, rest: 'stand' } }, beats: [
    { say: 1.2, rest: 0.6, cues: [whole(0), sound(0.1, 'gong', 0.55), look(0, 'hero', [0, 14, -MIDDLE]), sound(3.2, 'whoosh', 0.3)] },
    { say: 0.5, rest: 0.6, cues: [whole(1), sound(0, 'gong', 0.3)] },
    { say: 0.5, rest: 0.6, cues: [whole(2), sound(0, 'gong', 0.3)] },
    { say: 0.4, rest: 0.6, cues: [whole(3), sound(0, 'gong', 0.3), sound(4, 'whoosh', 0.35)] },
    { say: 1.2, rest: 1.2, cues: [whole(OUT), sound(STEPS.opens, 'whoosh', 0.4), look(0, 'hero', [0, 1.6, -6]), ...FLASHES.flatMap((at, i) => [flash(at, i % 2 ? 0.05 : 0.09, [0.85, 0.92, 1]), sound(at, 'cameraFlash', 0.3, i % 2 ? 0.4 : -0.4)])] },
    { say: 1.5, rest: 1, cues: [whole(AGAIN), sound(0.4, 'heal', 0.4), look(0.2, 'hero', [0, 14, -MIDDLE]), act(2.2, 'hero', 'shrug')] },
  ] },
};
