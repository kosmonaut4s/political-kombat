import type { Solid } from '../core/chunk';

/**
 * The studio of "Die Lage um Viertel nach Ewig" floats: it hangs over Potsdamer Platz, and on the first visit of a day it comes to wherever the player is. Its numbers are those of
 * tools/tale/studio.py and newsdesk.py, in metres of its own: x to the right of whoever looks in, z towards them, y = 0 is its floor.
 */
export const DECK = { a: 6.5, b: 4.9, top: 4.05, roof: 4.67, keel: -1.27, open: (33 * Math.PI) / 180 } as const;
/** The wall of lamps is a piece of a cylinder. */
export const WALL = { r: 7, z: 3.35, half: (30.5 * Math.PI) / 180, low: 0.42, high: 3.62 } as const;
export const DESK = { z: -1.12, r: 1.3, high: 1.03 } as const;
/** Where the anchor stands, and where a picture of light does. */
export const ANCHOR = { x: 0, z: -0.66 } as const, HOLO = { x: 2.62, y: 0.31, z: -0.55, high: 1.5 } as const;

/** `turn`: where it is open to, as an angle in the world. */
export interface Pose { x: number; y: number; z: number; turn: number }
export const toWorld = (p: Pose, x: number, z: number): { x: number; z: number } => { const c = Math.cos(p.turn), s = Math.sin(p.turn); return { x: p.x + x * c + z * s, z: p.z - x * s + z * c }; };
/** Above the street north of the crossing, higher than the roof of a bus that floats along below it; `y` is added to the ground there. From the corner in the west one sees into it. */
export const HOME: Pose = { x: -168, y: 10.1, z: 1017, turn: -0.3 };
export const WATCH = { x: -186.5, z: 1050.5, r: 3.4 } as const;
export const isNear = (x: number, z: number): boolean => Math.hypot(x - WATCH.x, z - WATCH.z) < WATCH.r;

/** What of it somebody who flies can run into. */
export function blocks(p: Pose): Solid[] {
  const ring = (k: number, n = 14) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, q = toWorld(p, Math.sin(a) * DECK.a * k, Math.cos(a) * DECK.b * k); return [q.x, q.z]; }).flat();
  const back = [-1, -0.5, 0, 0.5, 1].map((u) => [u * WALL.half, WALL.r]).concat([1, 0.5, 0, -0.5, -1].map((u) => [u * WALL.half, WALL.r + 0.35])).map(([a, r]) => toWorld(p, r * Math.sin(a), WALL.z - r * Math.cos(a))).flatMap((q) => [q.x, q.z]);
  return [{ ring: ring(1), base: p.y + DECK.keel, top: p.y }, { ring: ring(1.03), base: p.y + DECK.top, top: p.y + DECK.roof }, { ring: back, base: p.y, top: p.y + DECK.top }];
}

/** Heights above the player at which it may hang, metres to it, and turns away from where they look: the first one that is free is taken. */
const UPS = [10.4, 14, 18, 25, 33, 58] as const, OFF = [27, 34] as const, SIDES = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI] as const;
/** Metres around its middle that have to be free. */
export const ROOM = 7.6;
/** Where there is air for it, so that the way of the camera from the player up into it is free too. `clear`: room for a ball in the city. */
export function airFor({ x, y, z, heading }: { x: number; y: number; z: number; heading: number }, clear: (x: number, y: number, z: number, r: number) => boolean): Pose | null {
  for (const up of UPS) for (const off of OFF) for (const side of SIDES) {
    const a = heading + side, [s, c] = [Math.sin(a), Math.cos(a)], p: Pose = { x: x + s * off, y: y + up, z: z + c * off, turn: a + Math.PI };
    if (!clear(p.x, p.y + 1.7, p.z, ROOM)) continue;
    // a straight line from above their head to the open front, in steps of a metre
    const long = Math.hypot(off - 6, up), free = Array.from({ length: Math.ceil(long) }, (_, i) => (i + 1) / Math.ceil(long)).every((t) => clear(x + s * (off - 6) * t, y + 2.2 + up * t, z + c * (off - 6) * t, 0.8)); if (free) return p;
  }
  return null;
}
