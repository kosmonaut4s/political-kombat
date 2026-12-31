import { roofSolids } from '../city/places';
import { DECK, ON_DECK, type Roof, upstairs } from '../city/roofs';
import { guestsOf, type RoofGuest } from '../people/roofGuests';
import type { Clip } from '../people/cast';
import { BENCH, block, DEEP, HALL, hallOf, inRoom, KIND, PLATFORM, RAILS, type Room, STANDS } from './area';
import { CAR, carSolids, fromCar, type Train } from './trains';

/**
 * The siding: a platform below that of the U6 from which nobody has ever left. No line leads there and no map knows it. Whoever knocks at the back of a machine on the platform
 * above is let in. The deck of the parties on the roofs lies on it, and beside that an old train stands with its doors open.
 */
const ABOVE = hallOf('U6', 'friedrichstrasse'), FLOOR = DEEP + PLATFORM.high, KNOCK = STANDS.vending.at[0];
export const CLUB: Room = { ...ABOVE, id: null, floor: DEEP, long: 19 };
/** Metres along it: the middle of the deck and that of the train, the pit in which the train stands, and the benches at the wall. */
const DECK_AT = -10.6, /* its open end is in the wall */ CAR_AT = CLUB.long - CAR.long - 0.3, PIT = [CAR_AT - CAR.long - 0.12, CLUB.long, PLATFORM.wide, RAILS + CAR.wide + 0.12] as const, SEATS = { at: [2.6, 8.4, 14.2], c: -6.7 } as const, WALL = 0.6;
export const PLAN = { PIT, SEATS } as const;
const turn = Math.atan2(CLUB.dx, CLUB.dz), [px, pz] = inRoom(CLUB, DECK_AT, 0), [cx, cz] = inRoom(CLUB, CAR_AT, RAILS);
export const PARTY: Roof = { id: 'abstellgleis', title: 'Abstellgleis', line: 'Nächste Abfahrt: nie. Nächster Song: jetzt.', x: px, z: pz, y: FLOOR, turn, foot: { x: px, z: pz } };
export const OLD_TRAIN: Train = { line: 'U6', k: 5, back: 0, v: 0, at: null, next: null, to: 'hallesches-tor', left: Infinity, open: 1, side: -1, cars: [{ x: cx, y: DEEP, z: cz, yaw: turn + Math.PI }] };

const within = (r: Room, x: number, z: number): [number, number] => { const dx = x - r.x, dz = z - r.z; return [dx * r.dx + dz * r.dz, dz * r.dx - dx * r.dz]; };
export const inClub = (x: number, y: number, z: number): boolean => { const [a, c] = within(CLUB, x, z); return Math.abs(a) < CLUB.long + 1 && Math.abs(c) < CLUB.wide + 1 && y > DEEP - 1 && y < DEEP + HALL.high; };
/** Everything there that is in the way. */
export function clubWalls(): ReturnType<typeof block>[] {
  const { long: L, wide: W } = CLUB, [p0, p1, edge, back] = PIT, top = DEEP + HALL.high + 1, slab = (a0: number, a1: number, c0: number, c1: number) => block(CLUB, a0, a1, c0, c1, DEEP - 0.5, FLOOR, KIND.platform), stand = (s: object) => ({ ...(s as ReturnType<typeof block>), kind: KIND.stand });
  return [
    ...[-1, 1].flatMap((s) => [block(CLUB, -L - WALL, L + WALL, Math.min(s * W, s * (W + WALL)), Math.max(s * W, s * (W + WALL)), DEEP - 0.5, top, KIND.wall), block(CLUB, Math.min(s * L, s * (L + WALL)), Math.max(s * L, s * (L + WALL)), -W, W, DEEP - 0.5, top, KIND.wall)]),
    block(CLUB, -L, L, -W, W, DEEP + 6.6, top, KIND.roof), slab(-L, p0, -W, W), slab(p0, p1, -W, edge), slab(p0, p1, back, W),
    // nobody falls beside the train: only its inside is lower than the platform, and it has a floor of its own
    slab(p0, CAR_AT - CAR.long, edge, back), slab(CAR_AT + CAR.long, p1, edge, back),
    ...roofSolids(PARTY, true).map(stand), ...carSolids(OLD_TRAIN, 0).map(stand),
    ...SEATS.at.flatMap((a) => [block(CLUB, a - BENCH.long, a + BENCH.long, SEATS.c - BENCH.wide, SEATS.c + BENCH.wide, FLOOR, FLOOR + BENCH.high, KIND.bench, true), block(CLUB, a - BENCH.long, a + BENCH.long, SEATS.c - 0.07, SEATS.c + 0.07, FLOOR + BENCH.high, FLOOR + 0.95, KIND.bench, true)]),
  ];
}

/** Where one comes in, and where one is put out again: behind the machine, with the back to it. */
export const ARRIVES = upstairs(PARTY);
const [bx, bz] = inRoom(ABOVE, KNOCK, -1.3);
export const LEAVES = { x: bx, y: ABOVE.floor + PLATFORM.high, z: bz, heading: turn + Math.PI / 2 };
/** The machine that hums with the beat: where it is heard from. */
export const HUMS = { x: bx, y: LEAVES.y, z: bz };
export type ClubOffer = { kind: 'knock' | 'leave' | 'bar' } | { kind: 'bench'; x: number; y: number; z: number; turn: number };
/** What there is to do for somebody who stands there, in the club or behind the machine. */
export function clubOffer(x: number, y: number, z: number, reach: number): ClubOffer | null {
  if (Math.abs(y - LEAVES.y) < 0.4) { const [a, c] = within(ABOVE, x, z); return Math.abs(a - KNOCK) < STANDS.vending.long && c < 0 && c > -STANDS.vending.wide - reach ? { kind: 'knock' } : null; }
  if (!inClub(x, y, z)) return null; if (Math.hypot(ARRIVES.x - x, ARRIVES.z - z) < 1.7) return { kind: 'leave' };
  // on the deck one is at its bar; the deck counts to the left of whoever looks along the platform
  const [a, c] = within(CLUB, x, z), [u, v, w, d] = ON_DECK.bar, gap = u - w + c; if (gap > 0 && gap < 0.3 + reach * 0.6 && Math.abs(a - DECK_AT - v) < d + 0.2) return { kind: 'bar' };
  const m = SEATS.at.find((b) => Math.abs(a - b) < BENCH.long + 0.3); if (m === undefined || c < SEATS.c || c > SEATS.c + BENCH.wide + reach * 0.6) return null;
  const [sx, sz] = inRoom(CLUB, m, SEATS.c + 0.2); return { kind: 'bench', x: sx, y: FLOOR, z: sz, turn: turn - Math.PI / 2 };
}

const SITS: readonly Clip[] = ['sit', 'sittext'], TALKS: readonly Clip[] = ['talk', 'laugh', 'listen', 'drink'], LOOKS: readonly Clip[] = ['drink', 'photo', 'laugh', 'look'], R = Math.PI / 2;
/** In the old train: to its left, ahead, and where they look; and on the platform: along, across, and the same. */
const IN_TRAIN: readonly (readonly [number, number, number, readonly Clip[]])[] = [[0.99, 2.3, -R, SITS], [-0.99, 2.9, R, SITS], [-0.99, -2.2, R, SITS], [0.99, -3.1, -R, SITS], [0.35, -1.2, 2.9, TALKS], [-0.3, -2, -0.3, TALKS], [-0.99, 1.9, R, SITS]];
const BESIDE: readonly (readonly [number, number, number, readonly Clip[]])[] = [[3.2, 0.6, 0.15, TALKS], [4.3, 0.75, Math.PI, TALKS], [8.4, SEATS.c + 0.2, -R, SITS], [10.1, 1.9, -0.9, TALKS], [10.8, 1.1, 2.1, TALKS], [15.6, -2.2, -2.6, LOOKS], [2.1, SEATS.c + 0.2, -R, SITS], [-1.9, -3.4, Math.PI, LOOKS], [14.7, SEATS.c + 0.2, -R, SITS], [6.4, -3.3, -2.9, LOOKS]];
/** Those who are there: with `most` of them seven of ten dance. */
export function clubGuests(most: number, kinds: number): RoofGuest[] {
  const like = guestsOf(PARTY, Infinity, kinds), rest = [...IN_TRAIN.map(([l, a, face, clips]) => ({ at: fromCar(OLD_TRAIN.cars[0], l, a), face: face + Math.PI, clips })), ...BESIDE.map(([a, c, face, clips]) => ({ at: inRoom(CLUB, a, c), face, clips }))];
  // from both places in turn, so that few of them are not all in the train
  const order = rest.map((_, i) => (i * 5) % rest.length), many = Math.min(rest.length, Math.round(most * 0.3));
  return [...like.slice(0, most - many), ...order.slice(0, many).map((k, i): RoofGuest => { const { at: [x, z], face, clips } = rest[k], base = like[(i * 7 + 3) % like.length]; return { ...base, avatar: (base.avatar + 1 + i) % kinds, own: (base.own + 0.37 * (i + 1)) % 1, x, px: x, y: FLOOR, z, pz: z, heading: turn + face, clips, off: base.off + 31 * i }; })];
}
/** How high the deck is on which one dances. */
export const STAGE = FLOOR + DECK.high;
