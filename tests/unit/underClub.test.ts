import { beforeAll, expect, it } from 'vitest';
import { ARENAS } from '@/world/city/arenas';
import { toStill } from '@/world/city/format';
import { DECK, OUTLINE } from '@/world/city/roofs';
import { Ground } from '@/world/core/Ground';
import { createMover, type Mover, move } from '@/world/core/mover';
import { CAST } from '@/world/people/cast';
import { party } from '@/world/people/roofGuests';
import { allChunks, DEEP, HALL, inRoom, PLATFORM, UPPER } from '@/world/under/area';
import { ARRIVES, CLUB, clubGuests, clubOffer, clubWalls, inClub, LEAVES, OLD_TRAIN, PARTY, PLAN, STAGE } from '@/world/under/club';
import { fromCar, toCar } from '@/world/under/trains';
import { deckShape, lightShape } from '@/world/view/city/RoofParties';

const g = new Ground(), FLOOR = DEEP + PLATFORM.high; beforeAll(() => { for (const c of allChunks(clubWalls())) g.add(c); });
const start = (x: number, y: number, z: number): Mover => createMover(x, y, z, 0);
/** Walks straight towards a place, for so many seconds at most; gives back how near it came. */
const walk = (m: Mover, [x, z]: readonly [number, number], seconds = 12) => { for (let i = 0; i < seconds * 60 && Math.hypot(x - m.x, z - m.z) > 0.15; i++) { const d = Math.hypot(x - m.x, z - m.z); move(m, { x: (x - m.x) / d, z: (z - m.z) / d, run: false, jump: false }, g); } return Math.hypot(x - m.x, z - m.z); };
const at = (a: number, c: number) => inRoom(CLUB, a, c), hall = (x: number, z: number) => [(x - CLUB.x) * CLUB.dx + (z - CLUB.z) * CLUB.dz, (z - CLUB.z) * CLUB.dx - (x - CLUB.x) * CLUB.dz];

it('lies below the platform of the U6, with rock between them, and far from every place of silence', () => {
  expect(DEEP + HALL.high + 1).toBeLessThan(UPPER - 0.8); expect(toStill(CLUB.x, CLUB.z)).toBeGreaterThan(60); expect(inClub(LEAVES.x, LEAVES.y, LEAVES.z)).toBe(false); expect(inClub(ARRIVES.x, ARRIVES.y, ARRIVES.z)).toBe(true);
});
it('only the back of one machine lets somebody in, and the lift puts them out behind it', () => {
  expect(clubOffer(LEAVES.x, LEAVES.y, LEAVES.z, 1.4)?.kind).toBe('knock'); expect(clubOffer(ARRIVES.x, ARRIVES.y, ARRIVES.z, 1.4)?.kind).toBe('leave');
  const from = inRoom({ ...CLUB, floor: UPPER }, -18, 1.3); expect(clubOffer(from[0], LEAVES.y, from[1], 1.4)).toBeNull();
  // whoever is put down there is stuck in nothing
  const m = start(LEAVES.x, LEAVES.y, LEAVES.z), way = inRoom({ ...CLUB, floor: UPPER }, -21, -1.3); expect(walk(m, way)).toBeLessThan(0.2); expect(m.y).toBeCloseTo(LEAVES.y, 1);
});
it('one walks from the lift over the dance floor to the bar, to the benches and into the old train, and nowhere out', () => {
  const m = start(ARRIVES.x, ARRIVES.y, ARRIVES.z); expect(walk(m, at(-9.6, 0))).toBeLessThan(0.2); expect(m.y).toBeCloseTo(STAGE, 1);
  walk(m, at(-9.6, -7), 4); expect(clubOffer(m.x, m.y, m.z, 1.4)?.kind).toBe('bar'); expect(walk(m, at(-7, 0))).toBeLessThan(0.2); expect(walk(m, at(-1.5, 0))).toBeLessThan(0.2); expect(m.y).toBeCloseTo(FLOOR, 1);
  walk(m, at(PLAN.SEATS.at[0], PLAN.SEATS.c + 0.5), 8); expect(clubOffer(m.x, m.y, m.z, 1.4)?.kind).toBe('bench');
  // through the middle door of the train, and to the seats
  const car = OLD_TRAIN.cars[0], [door, inside] = [fromCar(car, 2.4 * OLD_TRAIN.side, 0), fromCar(car, 0, 0)]; walk(m, at(hall(...door)[0], 0)); expect(walk(m, door)).toBeLessThan(0.2); expect(walk(m, inside)).toBeLessThan(0.2); expect(walk(m, fromCar(car, 0, 3))).toBeLessThan(0.2); expect(m.y).toBeCloseTo(FLOOR, 1);
  for (const [a, c] of [[60, 0], [-60, 0], [8, 30], [8, -30], [-12, 30]]) { const [x, z] = at(-1.5, 0), o = start(x, FLOOR, z); walk(o, at(a, c), 9); expect(inClub(o.x, o.y, o.z)).toBe(true); expect(o.y).toBeGreaterThan(FLOOR - 0.1); }
});
it('everybody there has a place of their own, on the floor, and most of them dance', () => {
  const all = clubGuests(46, CAST.length), inTrain = all.filter((p) => { const [l, a] = toCar(OLD_TRAIN.cars[0], p.px, p.pz); return Math.abs(l) < 1.3 && Math.abs(a) < 8; }); expect(all.length).toBeGreaterThan(40); expect(inTrain.length).toBeGreaterThan(3);
  for (const p of all) { expect(inClub(p.px, p.y, p.pz)).toBe(true); expect(p.avatar).toBeLessThan(CAST.length); for (const o of all) if (o !== p) expect(Math.hypot(o.px - p.px, o.pz - p.pz)).toBeGreaterThan(0.45); }
  expect(clubGuests(12, 3).filter((p) => p.y === STAGE).length).toBeGreaterThanOrEqual(8);
  // whoever sits stays there when the player comes close
  const sits = all.find((p) => p.clips[0] === 'sit')!; for (let t = 0; t < 40; t += 3) { party([sits], t, sits.px + 0.2, sits.y, sits.pz); expect([sits.x, sits.z]).toEqual([sits.px, sits.pz]); }
});
it('its deck is open to the rest of the platform, and its beams come down from the ceiling', () => {
  const rail = (open: boolean) => { const { position: p } = deckShape(false, open).attributes; let n = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - DECK.rail) < 0.05 && Math.abs(p.getZ(i) - DECK.half) < 0.04 && Math.abs(p.getX(i)) < OUTLINE[3][0] + 0.05) n++; return n; }; expect(rail(true)).toBeLessThan(rail(false));
  const { position: b, aWhat: k } = lightShape(4, 0, true).attributes; let low = Infinity, high = -Infinity; for (let i = 0; i < b.count; i++) if (k.getX(i) === 1) { low = Math.min(low, b.getY(i)); high = Math.max(high, b.getY(i)); } expect(low).toBeCloseTo(-6, 1); expect(high).toBeLessThan(0.01); expect(ARENAS.some((a) => a.id === PARTY.id || a.title === PARTY.title)).toBe(false);
});
