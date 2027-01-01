import { front, hangs, lies, OFFICES, SIZES, taskOf, titled } from '../guide/office';
import type { CityScene } from './CityFilm';
import { act, cam, flash, glide, look, ride, shake, smile, sound, turn, walk } from './shots';

/**
 * An appointment before Bellevue Palace, a film for every office. Candleholders, certificate and stamp are those of the place itself: view/OfficeShow.ts moves them by the seconds of the film.
 * +z goes from the palace to whoever looks at it, and the ground is at 0.
 */
/** Seconds: each pair of candleholders is lit; the certificate comes down and lies there; the stamp falls, hits and is lifted; the certificate rises; its gold is lit; and everything else is. */
export const OFFICE_CUES = { pairs: [0.5, 1.1, 1.7, 2.3], comes: 3.2, lies: 6.5, falls: 7.5, hits: 8.5, lifts: 9.6, rises: 9.9, gold: 10.8, party: 11.7, ends: 20.5 } as const;
const T = OFFICE_CUES;
/** As far to the side as somebody can go back by `far` metres without standing in the candles. */
const aside = (yaw: number, far: number): number => Math.sign(yaw) * Math.min(Math.abs(yaw), (Math.asin(Math.min(1, 4.4 / far)) * 180) / Math.PI);
/** A shot from between the candleholders. `tall`: how wide it is on an upright phone, which has to go back much further for it. */
const lane = (at: readonly [number, number, number], yaw: number, pitch: number, wide: number, high: number, tall: number): ReturnType<typeof cam> => cam(at, aside(yaw, Math.max(high * 1.2, wide * 0.55)), pitch, wide, high, { fov: 46, up: { wide: tall, yaw: aside(yaw, tall * 2.2) } });
/** What somebody does at the end: everybody for their own office. */
const DOES: readonly string[] = ['wave', 'sleeves', 'fistup', 'explain', 'argue', 'chest', 'adjust', 'wrist', 'salute', 'wave', 'bow', 'taunt'];

/** Somebody is appointed to the office `n` of STEPS: the camera goes as far back as the certificate is large, and as near as the task on it is small. */
export function appointment(n: number): CityScene {
  const S = SIZES[n], up = hangs(S), down = lies(S), at = front(S), task = taskOf(n), wide = Math.max(task.wide * 1.45, 0.62), line = up + task.y + task.gap * 0.45, tall = Math.max(wide * 0.42, task.gap * 2.1), { top } = titled(S), turned = S < 4 ? 24 : 9;
  return {
    text: [OFFICES[n].says],
    plan: { cast: { hero: { at: [0, at + 7], heading: 180, rest: 'stand' } }, beats: [{ say: 0.8, rest: 1, cues: [
      look(0, 'hero', [0, up, 0]), walk(0.1, 'hero', [[0, at]], 180, { pace: 1.25 }),
      // down the avenue, and pair after pair of candles is lit
      glide(0, 4.2, cam([0, 3.4, 9], 16, 5, 25, 14, { fov: 52, up: { wide: 15 } }), cam([0, 2.6, at - 1], 7, 4, 17, 9.5, { fov: 52, up: { wide: 10 } })), ...T.pairs.flatMap((t) => [sound(t, 'hitEnergy', 0.45), sound(t + 0.06, 'heal', 0.4), flash(t, 0.06, [1, 0.75, 0.4])]),
      // it comes out of the sky, and lies down
      ride(4.2, 2.4, lane([0, 5 + S * 1.3, 0], 24, -13, 9 + S * 1.5, 5.4 + S * 0.95, 6 + S), lane([0, down + S * 0.16, S * 0.1], 31, 20, 4.4 + S * 1.5, 2.6 + S * 0.86, 3.2 + S * 1.15)), sound(4.3, 'whoosh', 0.6), sound(T.lies - 0.1, 'heal', 0.6),
      // the horse
      glide(6.95, 1.5, lane([0, down + S * 0.42, S * 0.15], -36, 14, 3.4 + S * 1.5, 2.4 + S * 1.05, 2.6 + S * 1.1), lane([0, down + S * 0.3, S * 0.16], -33, 18, 3 + S * 1.35, 2 + S * 0.92, 2.4 + S)), sound(T.falls, 'whoosh', 0.9),
      ride(8.45, 1.6, lane([0, down + S * 0.3, S * 0.16], -33, 18, 3 + S * 1.35, 2 + S * 0.92, 2.4 + S), lane([0, down + S * 0.3, S * 0.14], -27, 26, 3.1 + S * 1.5, 2.1 + S, 2.5 + S * 1.08), false), sound(T.hits, 'gong', 1), sound(T.hits, 'hitHeavy', 1), sound(T.hits + 0.05, 'ultimate', 0.5), flash(T.hits, 0.36, [1, 0.72, 0.4]), shake(T.hits, 0.8),
      // it is lifted, and its gold is lit
      ride(10.05, 3.2, lane([0, up, 0], 15, 1, 4.5 + S * 1.5, 2.6 + S * 1.2, 2 + S * 1.06), lane([0, (up - S / 2 + top) / 2, 0], 5, 1, 3.3 + S * 1.28, (top - up + S / 2) * 1.07, 2.4 + S * 1.1)), sound(T.lifts, 'whoosh', 0.7), sound(T.gold, 'heal', 0.7), sound(T.party, 'cheer', 0.8), flash(T.party, 0.25, [1, 0.8, 0.45]),
      // what it is all about can only be read from very near
      ride(13.25, 2.9, cam([0, line, 0.05], 2, 0, wide * 2.1, tall * 2.1, { fov: 40, up: { wide: wide * 1.5 } }), cam([0, line, 0.05], 0, 0, wide, tall, { fov: 40, up: { wide: wide * 1.05 } })), sound(13.3, 'whoosh', 0.4), ...[14.2, 14.7, 15.2].map((t) => sound(t, 'tick', 0.5)),
      turn(15.2, 'hero', 12), ride(16.15, 4.3, lane([0, 1.5 + S * 0.24, at * 0.7], -turned, -3, 3.4 + S * 0.8, 2.5 + S * 0.5, 2.2 + S * 0.45), lane([0, top * 0.5, at * 0.3], turned, -2, 8 + S * 1.7, top * 1.14, 5 + S * 1.15)), look(16.15, 'hero', 'camera'), sound(16.3, 'cheer', 0.6), smile(16.2, 'hero'), act(16.6, 'hero', DOES[n]),
    ] }] },
  };
}
