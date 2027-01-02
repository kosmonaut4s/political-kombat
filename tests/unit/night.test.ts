import { describe, expect, it } from 'vitest';
import { CALM, keyAt, MIDDLE, NIGHT, WAITS, WAY } from '@/world/cinema/night';
import { AGAIN, around, blocks, CAMERAS, CELLS, COLS, ENTRY, FLASHES, HOURS, hourIn, isNear, KIND, kindOf, LAST, LECTERN, middleOf, offAt, OUT, PARTS, PRESS, STEPS, toHouse, toWorld, WAIT, windowAt, windowIn, windowNow } from '@/world/guide/night';

const cells = Array.from({ length: CELLS }, (_, i) => i), lit = (part: number, seconds: number) => cells.filter((i) => windowIn(i, part, seconds).lit > 0.5);
/** The camera of the whole film, in small steps. */
const ride = Array.from({ length: 601 }, (_, i) => keyAt((i / 600) * PARTS.length));

describe('the long night', () => {
  it('ends with one single light, in the one room that is there once', () => {
    expect(cells.filter((i) => kindOf(i) === KIND.last)).toEqual([LAST]); expect(offAt(LAST)).toBe(Infinity);
    const times = cells.filter((i) => i !== LAST).map(offAt); expect(new Set(times).size).toBe(CELLS - 1); expect(Math.min(...times)).toBeGreaterThan(HOURS.dark); expect(Math.max(...times)).toBeLessThan(HOURS.out);
    expect(lit(0, 0)).toHaveLength(CELLS); expect(lit(2, PARTS[2][0])).toHaveLength(CELLS); expect(lit(3, PARTS[3][0])).toEqual([LAST]); expect(lit(OUT, 5)).toEqual([LAST]);
  });
  it('switches them off one after the other, and never one on again before the last paragraph', () => {
    let before = CELLS; for (let s = 0; s <= PARTS[3][0]; s += 1 / 60) { const now = lit(3, s).length; expect(now).toBeLessThanOrEqual(before); expect(before - now).toBeLessThan(3); before = now; }
    expect(lit(AGAIN, 0)).toEqual([LAST]); expect(lit(AGAIN, PARTS[AGAIN][0])).toHaveLength(CELLS);
  });
  it('goes on hour by hour, and people get tired of it', () => {
    let last: number = HOURS.from; PARTS.forEach(([long, to], part) => { for (let s = 0; s <= long; s += 0.25) { const h = hourIn(part, s); expect(h).toBeGreaterThanOrEqual(last - 1e-9); last = h; } expect(last).toBeCloseTo(to); });
    const awake = (hour: number) => cells.filter((i) => windowAt(i, hour).is === 0).length; expect(awake(21)).toBeGreaterThan(CELLS * 0.7); expect(awake(26.5)).toBeLessThan(CELLS * 0.3);
  });
  it('is never quite dark on any other evening, and never changes everywhere at once', () => {
    for (let s = 0; s < 4000; s += 7.3) { const now = cells.map((i) => windowNow(i, s)); expect(now[LAST].lit).toBe(1); expect(now.filter((w) => w.lit > 0.5).length).toBeGreaterThan(CELLS * 0.7); expect(now.filter((w) => w.mix < 1).length).toBeLessThan(CELLS * 0.3); for (const w of now) { expect([0, 1, 2]).toContain(w.is); expect(w.mix).toBeGreaterThanOrEqual(0); } }
  });
});

describe('the one ride of the camera', () => {
  it('has two places for each paragraph, and one that stands still for whoever wants that', () => { expect(WAY).toHaveLength(PARTS.length * 2 + 1); expect(CALM).toHaveLength(PARTS.length); expect(NIGHT.text).toHaveLength(PARTS.length); expect(NIGHT.plan.beats).toHaveLength(PARTS.length); });
  it('never cuts: from one picture to the next it goes less than a few centimetres', () => {
    let fast = 0; for (let i = 1; i < ride.length; i++) { const seconds = PARTS[Math.min(PARTS.length - 1, Math.floor(((i - 1) / 600) * PARTS.length))][0] / 100; fast = Math.max(fast, Math.hypot(...[0, 1, 2].map((k) => ride[i][k] - ride[i - 1][k])) / seconds); }
    expect(fast).toBeLessThan(9);
  });
  it('stays out of the house, off the ground and clear of the walls beside the glass', () => {
    for (const [x, y, z, , , tz, fov] of ride) { expect(z).toBeGreaterThan(5.5); expect(y).toBeGreaterThan(1.7); if (z < ENTRY + 2) expect(y).toBeGreaterThan(8); if (z < 9) expect(Math.abs(x)).toBeLessThan(9.5); expect(tz).toBeLessThan(z - 2); expect(fov).toBeGreaterThan(28); }
  });
  it('passes the glass on the floor where there is something to see in each room', () => {
    const row = (y: number) => Math.floor((y - 4.4) / 4), seen = new Set(ride.slice(150, 300).map(([, , , x, y]) => row(y) * COLS + Math.floor((x + 14) / 4)).map(kindOf)); expect(seen.size).toBeGreaterThan(3); expect(middleOf(LAST).y).toBeGreaterThan(18);
  });
});

describe('the place before the door', () => {
  it('knows the way between the city and the house', () => { for (const [x, z] of [[0, 0], [3, 20], [-7, 31]]) { const p = toWorld(x, z), q = toHouse(p.x, p.z); expect(q.x).toBeCloseTo(x); expect(q.z).toBeCloseTo(z); } });
  it('has room for whoever waits, and nobody stands in anything', () => {
    const ring = (s: { ring: readonly number[] }) => Array.from({ length: s.ring.length / 2 }, (_, i) => toHouse(s.ring[i * 2], s.ring[i * 2 + 1])), box = (s: { ring: readonly number[] }) => { const all = ring(s), xs = all.map((p) => p.x), zs = all.map((p) => p.z); return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]; };
    const people = [...PRESS, { x: WAITS.x, z: WAITS.z }, { x: LECTERN.x, z: LECTERN.z - 0.74 }], things = blocks(0).slice(1).map(box);
    people.forEach((p, i) => { for (const [a, b, c, d] of things) expect(p.x < a - 0.05 || p.x > b + 0.05 || p.z < c - 0.05 || p.z > d + 0.05, `${p.x} ${p.z}`).toBe(true); for (const q of people.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(0.75); });
    const [a, b, c, d] = box(around(0)[0]); for (const p of [...PRESS, ...CAMERAS]) { expect(p.x).toBeGreaterThan(a); expect(p.x).toBeLessThan(b); expect(p.z).toBeGreaterThan(c); expect(p.z).toBeLessThan(d); }
    const at = toWorld(WAIT.x, WAIT.z), off = toWorld(0, MIDDLE + 9); expect(isNear(at.x, at.z)).toBe(true); expect(isNear(off.x, off.z)).toBe(false);
  });
  it('photographs somebody only once they stand there', () => { expect(Math.min(...FLASHES)).toBeGreaterThan(STEPS.stands); expect(Math.max(...FLASHES)).toBeLessThan(PARTS[OUT][0]); expect(STEPS.opens).toBeLessThan(STEPS.goes); });
});
