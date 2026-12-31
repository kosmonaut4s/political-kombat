import { beforeAll, expect, it } from 'vitest';
import { Ground } from '@/world/core/Ground';
import { CAST } from '@/world/people/cast';
import { allChunks, BENCH, hallOf, inRoom, PLATFORM } from '@/world/under/area';
import { Folk, journey, pose } from '@/world/under/folk';
import { LINES } from '@/world/under/net';
import { CAR, DAY, HEADWAY, journeysOf, toCar, trainAt, trainOf, trainsNear } from '@/world/under/trains';

const g = new Ground(); beforeAll(() => { for (const c of allChunks()) g.add(c); });
const ALL = LINES.flatMap(({ id }) => ([0, 1] as const).map((back) => ({ line: id, back }))), KINDS = CAST.length;

it('says when each journey of a line comes to its stops', () => {
  for (const { line, back } of ALL) for (const n of [0, 3, 41]) { const { begin, stops } = journeysOf(line, back); for (const { id, at } of stops) { const t = trainAt(line, trainOf(line, n), begin + n * HEADWAY + at + 4); expect([t.at, t.back]).toEqual([id, back]); } }
});
it('lets nobody jump, walk through a wall or through a door that is shut', () => {
  let people = 0, seats = 0; const bad: string[] = [];
  for (const { line, back } of ALL) for (const n of [2, 17]) {
    const { begin, stops } = journeysOf(line, back), all = journey(line, back, n), k = trainOf(line, n), last = all.map(() => null as null | { x: number; z: number; y: number; h: number; out: boolean });
    people += all.length;
    for (let t = -125; t < stops[stops.length - 1].at + 95; t += 0.1) {
      const train = trainAt(line, k, begin + n * HEADWAY + t);
      all.forEach((p, i) => {
        const old = last[i]; if (!pose(p, t, KINDS, train)) { last[i] = null; return; }
        // seen from the car for as long as the train stands or goes: that is where they are carried
        const c = train.cars[p.car], [left, ahead] = toCar(c, p.x, p.z), inside = Math.abs(left) < CAR.wide && Math.abs(ahead) < CAR.long, x = inside ? left : p.x, z = inside ? ahead : p.z, say = (what: string) => { if (bad.length < 12) bad.push(`${line} ${back} ${n} #${i} t=${t.toFixed(1)} a=${stops[p.a].at.toFixed(0)} b=${stops[p.b].at.toFixed(0)} ${what} ${p.clip} ${[left, ahead].map((v) => v.toFixed(2))}`); };
        if (p.sits) seats++;
        if (old && old.out === !inside) { if (Math.hypot(x - old.x, z - old.z) > 0.17) say(`jumps ${Math.hypot(x - old.x, z - old.z).toFixed(2)}`); if (Math.abs(Math.atan2(Math.sin(p.heading - old.h), Math.cos(p.heading - old.h))) > 1.1) say('spins'); } else if (old && (train.v > 0.01 || train.open < 0.6 || Math.min(...CAR.doors.map((d) => Math.abs(d - ahead))) > CAR.gap - 0.2)) say(`through the train at ${train.v.toFixed(1)} ${train.open.toFixed(1)}`);
        last[i] = { x, z, y: p.y, h: p.heading, out: !inside };
        if (!inside && !p.sits && p.clip !== 'sit') { let hit = ''; g.near(p.x, p.z, 0.2, (s, e) => { if (s.top > p.y + 0.62 && s.base < p.y + 1.6) hit = `wall ${e.d.toFixed(2)} ${(s.top - p.y).toFixed(1)}`; }); if (hit) say(hit); }
      });
    }
  }
  expect(bad).toEqual([]); expect(people).toBeGreaterThan(400); expect(seats).toBeGreaterThan(1000);
});
it('nobody sits down where the player sits, and whoever sits beside them stays there', () => {
  const f = new Folk(), o = new Folk(), h = hallOf('U6', 'friedrichstrasse'), y = h.floor + PLATFORM.high; let moved = 0, beside = 0;
  for (const m of BENCH.at) for (const c of [-0.22, 0.22]) for (const half of [-0.42, 0.42]) {
    const [x, z] = inRoom(h, m + half, c);
    for (let day = 100; day < 100 + HEADWAY; day += 1.5) {
      const sat = o.near(day, x, y + 90, z, 60, KINDS, 1).length ? [] : null; expect(sat).toBeNull(); // from another floor nobody is there
      const all = f.near(day, x, y, z, 60, KINDS, 1); expect(f.sitting(x, z)).toBe(false);
      for (const p of all) { const d = Math.hypot(p.x - x, p.z - z); if (p.sits && d < 1.2) beside++; if (!p.sits && p.clip === 'idle' && Math.abs(d - 0.51) < 0.05) moved++; }
    }
  }
  expect(moved).toBeGreaterThan(5); expect(beside).toBeGreaterThan(20);
});
it('fills a platform before the train comes, and shows everybody the same people at the same time', () => {
  const f = new Folk(), o = new Folk(), h = hallOf('U6', 'friedrichstrasse'), y = h.floor + PLATFORM.high, [x, z] = inRoom(h, 0, 0), counts: number[] = []; let most = 0;
  for (let day = 100; day < 100 + HEADWAY * 2; day += 4) {
    const a = f.near(day, x, y, z, 78, KINDS, 1), where = a.map((p) => [p.x, p.z, p.own]); counts.push(a.length); most = Math.max(most, a.length);
    const other = o.near(day, x + 9, y, z - 5, 78, KINDS, 1); for (const [px, pz, own] of where) { if (Math.hypot(px - x, pz - z) > 60 || Math.hypot(px - x, pz - z) < 1 || Math.hypot(px - x - 9, pz - z + 5) < 1) continue; const same = other.find((p) => p.own === own); expect(same && Math.hypot(same.x - px, same.z - pz)).toBeLessThan(1e-6); }
    expect(trainsNear(day, x, y, z, 1).length).toBeLessThanOrEqual(2);
  }
  expect(Math.min(...counts)).toBeGreaterThan(12); expect(most).toBeLessThanOrEqual(130);
  // the hour begins anew, and nobody notices
  const before = f.near(DAY - 0.01, x, y, z, 60, KINDS, 1).map((p) => `${p.own} ${p.x.toFixed(1)}`), after = f.near(0.01, x, y, z, 60, KINDS, 1).map((p) => `${p.own} ${p.x.toFixed(1)}`); expect(after.filter((v) => before.includes(v)).length).toBeGreaterThan(before.length * 0.8);
});
