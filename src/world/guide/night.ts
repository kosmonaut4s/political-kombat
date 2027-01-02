import type { Solid } from '../core/chunk';
import { CHANCELLERY } from '../city/places';

/**
 * The long night in the chancellery: what goes on behind each window of its round front, hour by hour, and in which order the lights go out at four in the morning, all but one.
 * Places and times only, no pictures. Places are metres of the building itself: x to the right of whoever stands before it, z away from it.
 */
/** Rooms side by side and above each other, each four metres wide and high, and the lower left corner of them all. */
export const COLS = 7, ROWS = 8, EACH = 4, CORNER = { x: -14, y: 4.4 } as const, CELLS = COLS * ROWS;
/** What a room is, as tools/night/rooms.py has rendered them: 7 is the one in which the light stays on, 8 the hall behind the entrance. */
export const KIND = { talks: 0, board: 1, sofa: 2, coffee: 3, phone: 4, desk: 5, files: 6, last: 7, hall: 8 } as const;
/** From the lowest floor up. The camera of the film goes along the third one and comes back on the fourth. */
const PLAN = ['4523165', '1634251', '5032164', '2415630', '6153724', '3562415', '5214363', '1465251'] as const;
export const kindOf = (cell: number): number => +PLAN[Math.floor(cell / COLS)][cell % COLS];
export const LAST = Array.from({ length: CELLS }, (_, i) => i).find((i) => kindOf(i) === KIND.last)!;
/** Middle of a room, in metres of the building. */
export const middleOf = (cell: number): { x: number; y: number } => ({ x: CORNER.x + (cell % COLS + 0.5) * EACH, y: CORNER.y + (Math.floor(cell / COLS) + 0.5) * EACH });

const dice = (a: number, b = 0): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Hours of the night, counted on past midnight: it begins, the lights go out from here to there, and then somebody comes out. */
export const HOURS = { from: 20, tired: 22.6, asleep: 25.4, dark: 27.1, done: 27.9, out: 28 } as const;
/** Pictures in an hour, as in a film that was taken one by one: nobody moves, they are just somewhere else. */
const TAKES = 5;
const ORDER = Array.from({ length: CELLS }, (_, i) => i).filter((i) => i !== LAST).sort((a, b) => dice(a, 3) - dice(b, 3));
/** At which hour the light goes out in a room, and never in the last one. */
export const offAt = (cell: number): number => { const n = ORDER.indexOf(cell); return n < 0 ? Infinity : HOURS.dark + ((n + 0.5) / ORDER.length) * (HOURS.done - HOURS.dark); };

/** What can be seen in a room: how bright it is; between which of its three moments (0 they talk, 1 they are tired, 2 nobody is awake) and how far it is from one to the other. */
export interface Window { lit: number; was: number; is: number; mix: number }
const moment = (cell: number, take: number): number => {
  const h = take / TAKES + dice(cell, 9) * 0.8 - 0.4, wild = dice(cell, take), calm = h < HOURS.tired ? 0 : h < HOURS.asleep ? 1 : 2;
  // somebody gets up once more, or sits down for a moment
  return wild < 0.16 ? Math.max(0, calm - 1) : wild > 0.9 ? Math.min(2, calm + 1) : calm;
};
/** At an hour of that night. */
export function windowAt(cell: number, hour: number): Window {
  const t = hour * TAKES, take = Math.floor(t), lit = Math.min(1, Math.max(0, (offAt(cell) - hour) / 0.008)); return { lit, was: moment(cell, take - 1), is: moment(cell, take), mix: Math.min(1, (t - take) / 0.22) };
}
/** On any other evening: some rooms are dark, and in the others something changes every half a minute. */
const SLOW = 32;
export function windowNow(cell: number, seconds: number): Window {
  const t = seconds / SLOW + dice(cell, 5) * 7, n = Math.floor(t), pick = (k: number) => { const v = dice(cell + 0.5, k); return v < 0.62 ? 0 : v < 0.92 ? 1 : 2; }, on = (k: number) => (cell === LAST || dice(cell + 0.25, Math.floor(k / 5)) > 0.1 ? 1 : 0), mix = Math.min(1, ((t - n) * SLOW) / 1.4);
  return { lit: on(n - 1) + (on(n) - on(n - 1)) * Math.min(1, mix * 6), was: pick(n - 1), is: pick(n), mix };
}

/** The film about it, in paragraphs: seconds each of them lasts at least, and the hour of the night at its end. */
export const PARTS = [[7, 20.3], [8.5, 23.2], [8, 26.2], [8.5, 28], [10.5, 28], [5.5, 28]] as const;
/** In which paragraph somebody comes out of the door, in which everything begins once more, and seconds of it until all lights are on again. */
export const OUT = 4, AGAIN = 5, RELIGHT = 2.4;
/** The hour that the clock around the window shows in the film. */
export function hourIn(part: number, seconds: number): number {
  const from = part ? PARTS[part - 1][1] : HOURS.from, [long, to] = PARTS[Math.min(part, PARTS.length - 1)], k = Math.min(1, Math.max(0, seconds / long)); return from + (to - from) * k;
}
/** What is seen in a room in the film: in its last paragraph they all sit down again. */
export function windowIn(cell: number, part: number, seconds: number): Window {
  if (part < AGAIN) return windowAt(cell, hourIn(part, seconds)); const { x, y } = middleOf(cell), far = Math.hypot(x - middleOf(LAST).x, y - middleOf(LAST).y) / 26, lit = cell === LAST ? 1 : Math.min(1, Math.max(0, (seconds - 0.5 - far * RELIGHT) / 0.1)); return { lit, was: 0, is: 0, mix: 1 };
}

/** What stands before the house: the entrance, the lectern, the cameras of the press with the way they look, and where somebody waits with them. */
export const ENTRY = 14.35, LECTERN = { x: 0, z: 18.6 }, BEHIND = 0.74, WAIT = { x: 1.7, z: 25.2, r: 2.4 } as const;
export const CAMERAS = [{ x: -3.1, z: 23.9, turn: Math.PI - 0.5 }, { x: 4.1, z: 23.6, turn: Math.PI + 0.62 }, { x: -6.3, z: 22.2, turn: Math.PI - 0.95 }] as const;
/** Who waits there: where, how far turned away from the door, and whether they have a camera. The first ones are there on every device. */
export const PRESS = [{ x: -1.3, z: 24.3, turn: 0.08, shoots: true }, { x: 0.3, z: 23.9, turn: -0.06, shoots: true }, { x: -4.6, z: 24.7, turn: 0.5, shoots: false }, { x: 2.7, z: 24.1, turn: -0.3, shoots: true }, { x: 5.7, z: 24.4, turn: -1.3, shoots: false }, { x: 6.6, z: 23.5, turn: 1.7, shoots: false }, { x: -7.7, z: 23.3, turn: 0.9, shoots: false }, { x: -2.3, z: 25.6, turn: 0.3, shoots: true }] as const;
/** Seconds of the paragraph in which somebody comes out: the doors open, they set out, and they stand at the lectern and say it. */
export const STEPS = { opens: 1.1, goes: 1.9, stands: 4.3, leaves: 1 } as const;
/** When they are photographed. */
export const FLASHES = [4.5, 4.75, 5.3, 5.5, 6.4, 7.7, 7.85] as const;
const C = Math.cos(CHANCELLERY.turn), S = Math.sin(CHANCELLERY.turn);
export const toWorld = (x: number, z: number): { x: number; z: number } => ({ x: CHANCELLERY.x + x * C + z * S, z: CHANCELLERY.z - x * S + z * C });
export const toHouse = (x: number, z: number): { x: number; z: number } => { const a = x - CHANCELLERY.x, b = z - CHANCELLERY.z; return { x: a * C - b * S, z: a * S + b * C }; };
export const isNear = (x: number, z: number): boolean => { const p = toHouse(x, z); return Math.hypot(p.x - WAIT.x, p.z - WAIT.z) < WAIT.r; };
const ring = (x: number, z: number, r: number, n = 8) => Array.from({ length: n }, (_, i) => toWorld(x + Math.sin((i / n) * Math.PI * 2) * r, z + Math.cos((i / n) * Math.PI * 2) * r)).flatMap((p) => [p.x, p.z]);
const slab = (x0: number, z0: number, x1: number, z1: number) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]].flatMap(([x, z]) => { const p = toWorld(x, z); return [p.x, p.z]; });
/** What somebody can run into, and what the passers-by walk around. */
export const blocks = (y: number): Solid[] => [{ ring: slab(-2.35, ENTRY - 0.4, 2.35, ENTRY + 1.35), base: y - 0.5, top: y + 4.4 }, { ring: ring(LECTERN.x, LECTERN.z, 0.62), base: y - 0.5, top: y + 1.25, thin: true }, ...CAMERAS.map(({ x, z }): Solid => ({ ring: ring(x, z, 0.5), base: y - 0.5, top: y + 1.7, thin: true }))];
export const around = (y: number): Solid[] => [{ ring: slab(-8.6, ENTRY, 8.2, 26.6), base: y - 0.5, top: y + 3 }];
