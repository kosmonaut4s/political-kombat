import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { sanitizeGuide } from '@/store/guide';
import { readCity } from '@/world/city/City';
import { placesIn } from '@/world/city/places';
import { CHUNK } from '@/world/core/chunk';
import { calm } from '@/world/fight/passerby';
import { ROUNDS } from '@/world/guide/workerRounds';
import { Course, DAY, KEEP, resultOf, ticketOf, TRADE, TRADES, type Worker, Workers } from '@/world/guide/workers';
import { stampOf, STAMPED, TRADE_LIST } from '@/world/guide/workerTexts';
import { packRows, type Row, unpackRows } from '@/world/online/creatures';
import { Haunts } from '@/world/view/city/Life';

const DIR = 'public/assets/world/', haunts = new Haunts(), flat = () => 0;
beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); }, 60_000);
/** Runs all of them for a while, with somebody at x, z. */
const run = (w: Workers, from: number, seconds: number, x = 1e6, z = 1e6) => { for (let t = 0; t < seconds; t += 0.05) w.update(0.05, from + t, flat, x, z); };
/** Somebody who stands three metres beside it, in nobody’s way. */
const beside = (w: Worker) => [w.x + Math.cos(w.yaw) * 3, w.z - Math.sin(w.yaw) * 3] as const;

describe('the rounds of the robots that work', () => {
  it('there are several of every trade, each with a name of its own', () => {
    for (const t of TRADES) expect(ROUNDS.filter((r) => r.trade === t).length, t).toBeGreaterThan(3);
    expect(new Set(ROUNDS.map((r) => r.id)).size).toBe(ROUNDS.length); expect(ROUNDS.length).toBeLessThan(63); expect([...TRADE_LIST]).toEqual([...TRADES]);
  });
  it('lie on paving with room around it, and never where it is quiet', () => {
    for (const r of ROUNDS) {
      const c = new Course(r), { room } = TRADE[r.trade];
      for (let s = 0; s < c.all; s += 0.5) { const p = c.place(s), at = `${r.id} at ${s} m: ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`; expect(haunts.roll(p.x, p.z), at).toBe(1); expect(calm(p.x, p.z), at).toBe(false); for (let i = 0; i < 8; i++) expect(haunts.roll(p.x + Math.sin(i * Math.PI / 4) * room * 0.6, p.z + Math.cos(i * Math.PI / 4) * room * 0.6), at).not.toBeNull(); }
    }
  });
  it('whoever cleans lamps stands at one each time', () => {
    const lamps: [number, number][] = []; for (const f of Object.values((JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }).chunks)) { const c = readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn), l = c.city!.a.lamps; for (let i = 0; i < l.length; i += 6) lamps.push([c.cx * CHUNK + l[i] / 100, c.cz * CHUNK + l[i + 2] / 100]); }
    for (const r of ROUNDS.filter((e) => e.trade === 'lamp')) for (const [i, x, z] of r.stops) { expect(lamps.some(([a, b]) => Math.hypot(a - x / 10, b - z / 10) < 0.2), r.id).toBe(true); const d = Math.hypot(r.way[i * 2] - x, r.way[i * 2 + 1] - z) / 10; expect(d).toBeGreaterThan(1.2); expect(d).toBeLessThan(2.4); }
  });
  it('nobody jumps, also not when the day of the city begins again', () => {
    for (const r of ROUNDS) { const c = new Course(r); let p = c.at(DAY - 60, 0); for (let t = DAY - 60 + 0.1; t < DAY + 400; t += 0.1) { const q = c.at(t % DAY, 0), turn = Math.abs(Math.atan2(Math.sin(q.yaw - p.yaw), Math.cos(q.yaw - p.yaw))); expect(Math.hypot(q.x - p.x, q.z - p.z), `${r.id} at ${t}`).toBeLessThan(0.16); expect(turn, `${r.id} turns at ${t}`).toBeLessThan(0.45); p = q; } }
  });
});

describe('whoever talks to them', () => {
  it('keeps one where it is, and it catches up afterwards', () => {
    const all = new Workers(); run(all, 100, 1); const w = all.all.find((e) => e.round.trade === 'sweep')!, { x, z } = w, at = beside(w); all.talk(w); run(all, 101, 20, ...at);
    expect(Math.hypot(w.x - x, w.z - z)).toBeLessThan(0.3); expect(w.late).toBeGreaterThan(19); all.bye(w); run(all, 121, 40, ...beside(w)); expect(w.late).toBe(0);
  });
  it('cannot keep one for ever', () => {
    const all = new Workers(); run(all, 100, 1); const w = all.all[0]; all.talk(w); run(all, 101, KEEP + 2, ...beside(w)); expect(w.held).toBe(false);
  });
  it('the others see it stand in the same place and do the same', () => {
    const here = new Workers(), there = new Workers(); run(here, 200, 1); run(there, 200, 1); const w = here.all.find((e) => e.round.trade === 'vote')!, o = there.all[w.n], at = beside(w); here.talk(w); here.do(w, 2);
    for (let t = 0; t < 6; t += 0.2) { const rows = packRows(here.tell(), w.x, w.z).flatMap((s) => unpackRows(s, w.x, w.z)); there.hear(7, rows); run(here, 201 + t, 0.2, ...at); run(there, 201 + t, 0.2, ...at); }
    expect(Math.hypot(w.x - o.x, w.z - o.z)).toBeLessThan(0.1); expect(o.act).toBe(2); expect(Math.abs(o.age - w.age)).toBeLessThan(0.5); expect(resultOf(o)).toEqual(resultOf(w)); expect(ticketOf(o)).toBe(ticketOf(w));
    // and nobody sends back what came from somebody else
    expect(there.tell()).toEqual([]);
  });
  it('nonsense from another player changes nothing', () => {
    const all = new Workers(); run(all, 100, 1); const before = all.all.map((w) => w.late), row: Row = { kind: 4, id: 0, turn: 3, busy: true, up: false, x: 0, y: 0, z: 0, yaw: 0, a: 9, b: 9, c: 0 };
    all.hear(1, [{ ...row, id: 200 }, { ...row, id: 0 }]); expect(all.all.map((w) => w.late)).toEqual(before);
  });
  it('every result has more votes than voters', () => { for (let count = 1; count < 128; count++) for (const act of [1, 2]) { const [a, b] = resultOf({ n: count % 34, count, act }); expect(a + b).toBeGreaterThan(100); expect(Math.max(a, b)).toBeLessThan(125); } });
  it('the stamps are kept with the other finds', () => { const all = STAMPED.map((s) => s.id); expect(sanitizeGuide({ found: [...all, 'stempel-nichts'] }).found).toEqual(all); expect(all).toContain(stampOf('demo')); });
});
