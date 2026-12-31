import { beforeAll, expect, it } from 'vitest';
import type { Desk } from '@/game/audio/AudioManager';
import { Ground } from '@/world/core/Ground';
import { createMover, move, type Mover, type Wish } from '@/world/core/mover';
import { BEHIND, Track } from '@/world/online/cityNet';
import { UnderSound } from '@/world/sound/UnderSound';
import { allChunks, hallOf, PLATFORM } from '@/world/under/area';
import type { StationId } from '@/world/under/net';
import { Fellow, Rider } from '@/world/under/Rider';
import { arrives, CAR, DAY, fromCar, toCar, type Train, trainAt, trainsNear } from '@/world/under/trains';

const g = new Ground(), DT = 1 / 60; beforeAll(() => { for (const c of allChunks()) g.add(c); });
const still = (): Wish => ({ x: 0, z: 0, run: false, jump: false });
/** Somebody on the platform where a door will be, and the time at which the train is there. */
function waits(line: string, id: StationId, back: 0 | 1, from = 0) {
  const r = hallOf(line, id), due = from + arrives(line, id, back, from), t = trainsNear(due + 5, r.x, r.floor, r.z, 10).find((e) => e.at === id && e.back === back)!, [x, z] = fromCar(t.cars[1], t.side * 2.4, 0);
  return { due, t, m: createMover(x, r.floor + PLATFORM.high, z) };
}
/** Time goes by; `wish` says what is done at each moment. The clock of the city begins anew every hour. */
function live(r: Rider, m: Mover, from: number, seconds: number, wish: (day: number) => Wish, each?: (day: number) => void) {
  let day = from; for (let i = 0; i < seconds * 60; i++) { day = (day + DT) % DAY; const w = wish(day); r.step(day, m, w, g, () => move(m, w, g)); each?.(day); } return day;
}
const towards = (m: Mover, [x, z]: readonly [number, number]): Wish => { const d = Math.hypot(x - m.x, z - m.z); return d < 0.05 ? still() : { ...still(), x: (x - m.x) / d, z: (z - m.z) / d }; };

it('takes somebody along to the next station and lets them out there', () => {
  const r = new Rider(), { due, t, m } = waits('U6', 'friedrichstrasse', 0), told: string[] = []; r.onBoard = (e) => told.push(e ? `in ${e.line}` : 'out'); r.onNext = (e) => told.push(e.next!);
  let day = live(r, m, due - 3, 6, still); expect(r.aboard).toBeNull(); day = live(r, m, day, 3, (now) => towards(m, fromCar(trainAt('U6', t.k, now).cars[1], 0, 0))); expect(r.aboard).toEqual({ line: 'U6', k: t.k, car: 1 });
  const there = toCar(trainAt('U6', t.k, day).cars[1], m.x, m.z); let slip = 0, fast = 0; const next = arrives('U6', 'unter-den-linden', 0, day);
  day = live(r, m, day, next + 3, still, (now) => { const e = trainAt('U6', t.k, now), [l, a] = toCar(e.cars[1], m.x, m.z); fast = Math.max(fast, e.v); slip = Math.max(slip, Math.hypot(l - there[0], a - there[1])); });
  expect(fast).toBeGreaterThan(12); expect(slip).toBeLessThan(0.01); expect(m.y).toBeCloseTo(hallOf('U6', 'unter-den-linden').floor + PLATFORM.high, 2);
  live(r, m, day, 5, (now) => { const c = trainAt('U6', t.k, now); return towards(m, fromCar(c.cars[1], Math.abs(toCar(c.cars[1], m.x, m.z)[1]) > 0.1 ? 0 : c.side * 3, 0)); });
  expect(r.aboard).toBeNull(); expect(told).toEqual(['in U6', 'unter-den-linden', 'out']);
});
it('keeps somebody in their car when the clock of the city begins anew', () => {
  const r = new Rider(), id = 'U5', from = DAY - 4, k = 1, c = trainAt(id, k, from).cars[2], [x, z] = fromCar(c, 0.2, 1), m = createMover(x, c.y + PLATFORM.high, z), day = live(r, m, from, 8, still);
  expect(day).toBeLessThan(5); expect(r.aboard?.line).toBe(id); const [l, a] = toCar(trainAt(id, r.aboard!.k, day).cars[2], m.x, m.z); expect(l).toBeCloseTo(0.2, 1); expect(a).toBeCloseTo(1, 1);
});
it('sends whoever stands on the rails out of the way before a train is there', () => {
  for (const ahead of [30, 60, 95]) {
    const r = new Rider(), { due, t } = waits('U6', 'friedrichstrasse', 0), front = t.cars[0], [x, z] = fromCar(front, 0, ahead), m = createMover(x, front.y + 0.2, z); let horns = 0, hit = 0; r.onHorn = () => horns++;
    live(r, m, due + 4, 40, still, (now) => { for (const c of trainAt('U6', t.k, now).cars) { const [l, a] = toCar(c, m.x, m.z); if (Math.abs(l) < CAR.wide && Math.abs(a) < CAR.long) hit++; } }); expect(horns, `${ahead}`).toBeGreaterThan(0); expect(hit, `${ahead}`).toBe(0);
  }
});
it('shows somebody else in their car where they stand in it, although they are heard of late', () => {
  const k = 0, line = 'U6', at = (day: number, ahead: number) => { const c = trainAt(line, k, day).cars[1], [x, z] = fromCar(c, 0.3, ahead); return { x, y: c.y + PLATFORM.high, z, heading: c.yaw, grounded: true, ride: null, car: 0 }; };
  const start = arrives(line, 'friedrichstrasse', 0, 0) + 5, first = Array.from({ length: 12 }, (_, i) => i).find((n) => trainAt(line, n, start).at === 'friedrichstrasse')!; expect(first).toBeDefined();
  const track = new Track(), f = new Fellow(), line2: { due: number; at: Parameters<Track['add']>[0] }[] = []; let stood = 0, walked = 0, worst = 0;
  for (let i = 0; i < 60 * 45; i++) {
    const s = i / 60, day = start + s, walks = s > 25 && s < 28, ahead = walks ? 2 + (s - 25) * 1.4 : s >= 28 ? 6.2 : 2;
    // ten times a second, some 30 to 90 ms on the way
    if (i % 6 === 0) line2.push({ due: s + 0.03 + ((i * 7) % 60) / 1000, at: { ...at(day, ahead), speed: walks ? 1.4 : 0 } }); while (line2.length && line2[0].due <= s) track.add(line2.shift()!.at, s * 1000);
    const told = track.at(s * 1000); if (!told || s < 1) continue; const seen = { ...told }; f.put(seen, (BEHIND + 50) / 1000, day, DT);
    const c = trainAt(line, k, day).cars[1], [l, a] = toCar(c, seen.x, seen.z), off = Math.abs(a - ahead); expect(Math.abs(l)).toBeLessThan(CAR.inner); expect(Math.abs(a)).toBeLessThan(CAR.long); worst = Math.max(worst, Math.abs(l - 0.3)); if (s < 25) stood = Math.max(stood, off); else walked = Math.max(walked, off);
  }
  expect(worst).toBeLessThan(0.05); expect(stood).toBeLessThan(0.05); expect(walked).toBeLessThan(0.8);
});
it('keeps somebody in place whose device is half a second late', () => {
  const line = 'U6', start = arrives(line, 'friedrichstrasse', 0, 0) + 12, k = Array.from({ length: 12 }, (_, i) => i).find((n) => trainAt(line, n, start).at === 'friedrichstrasse')!, f = new Fellow(); let worst = 0;
  for (let i = 0; i < 60 * 20; i++) { const day = start + i / 60, old = trainAt(line, k, day - 0.8).cars[1], [x, z] = fromCar(old, 0, 2), at = { x, y: old.y + PLATFORM.high, z, heading: old.yaw, speed: 0 }; f.put(at, 0.3, day, DT); worst = Math.max(worst, Math.abs(toCar(trainAt(line, k, day).cars[1], at.x, at.z)[1] - 2)); }
  expect(worst).toBeLessThan(0.02);
});
it('is heard: brakes, doors, the warning before they shut, and nothing twice', () => {
  const node = (): unknown => new Proxy({}, { get: (_, key) => (key === 'connect' ? node : key === 'then' ? undefined : key === 'currentTime' ? 0 : ['gain', 'pan', 'playbackRate'].includes(String(key)) ? { value: 0, setTargetAtTime() {} } : () => node()), set: () => true });
  const desk = { ctx: node(), out: {}, city: async () => [{ buffer: {}, from: 0, seconds: 1 }], sfx: () => [] } as unknown as Desk, s = new UnderSound(() => desk), heard: string[] = []; s.shot = (id) => { heard.push(id); };
  const { due, m } = waits('U2', 'stadtmitte', 1), other = (t: Train) => !(t.line === 'U2' && t.back === 1); for (let day = due - 12; day < due + 24; day += 0.05) if (trainsNear(day, m.x, m.y, m.z, 170).filter(other).every((t) => !t.at)) s.update(0.05, day, m, 0, null); else heard.push('?');
  expect(heard.filter((e) => e !== '?').join(' ')).toMatch(/squeal.*doors.*warn.*doors/); expect(heard.filter((e) => e === 'warn').length).toBeLessThanOrEqual(2); s.dispose();
});
