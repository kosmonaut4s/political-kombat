import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { sanitizeGuide } from '@/store/guide';
import { readCity } from '@/world/city/City';
import { placesIn } from '@/world/city/places';
import type { Ground } from '@/world/core/Ground';
import { calm } from '@/world/fight/passerby';
import { PORTS } from '@/world/guide/dronePorts';
import { boxAt, deskOf, DRONE, Drones, GIFTS_MOST, OPENS, PAD, parcelAt, reach, TRIP } from '@/world/guide/drones';
import { GIFT_IDS, giftOf, GIVEN, nextGift } from '@/world/guide/droneTexts';
import { ROUNDS } from '@/world/guide/workerRounds';
import { Course } from '@/world/guide/workers';
import { packRows, unpackRows } from '@/world/online/creatures';
import { Haunts } from '@/world/view/city/Life';

const DIR = 'public/assets/world/', haunts = new Haunts(), flat = () => 0;
beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); }, 60_000);
const run = (d: Drones, seconds: number) => { for (let t = 0; t < seconds - 1e-6; t += 0.05) d.update(0.05, flat); };
/** What one of them tells, as it arrives at the other. */
const tell = (a: Drones, b: Drones, { x, z }: { x: number; z: number }) => { for (const text of packRows(a.tell(), x, z)) b.hear(7, unpackRows(text, x, z)); };

describe('the ports of the drones', () => {
  it('stand on free paving, never where it is quiet, and in no robot’s way', () => {
    expect(PORTS.length).toBeGreaterThan(9); expect(new Set(PORTS.map((p) => p.id)).size).toBe(PORTS.length); const rounds = ROUNDS.flatMap((r) => { const c = new Course(r); return Array.from({ length: Math.ceil(c.all) }, (_, s) => c.place(s)); });
    for (const p of PORTS) {
      const h = haunts.height(p.x, p.z)!; expect(h, p.id).not.toBeNull(); expect(calm(p.x, p.z), p.id).toBe(false); expect(Math.min(...rounds.map((r) => Math.hypot(r.x - p.x, r.z - p.z))), p.id).toBeGreaterThan(4);
      for (const r of [PAD.r, PAD.desk, PAD.stand + 0.5]) for (let i = 0; i < 16; i++) { const x = p.x + Math.sin((i * Math.PI) / 8) * r, z = p.z + Math.cos((i * Math.PI) / 8) * r; expect(haunts.roll(x, z), `${p.id} at ${r} m, ${i}`).toBe(1); expect(Math.abs(haunts.height(x, z)! - h), p.id).toBeLessThan(0.2); }
    }
  });
  it('the drones find a way between the houses', () => {
    const { ground } = haunts as unknown as { ground: Ground };
    for (const p of PORTS) { const h = haunts.height(p.x, p.z)!; for (let k = 0; k < 40; k++) { const [ax, ay, az] = reach(p, k / 40), [bx, by, bz] = reach(p, (k + 1) / 40), l = Math.hypot(bx - ax, by - ay, bz - az); if (l > 0.01) expect(ground.sweep(ax, h + ay, az, (bx - ax) / l, (by - ay) / l, (bz - az) / l, l, 1.2), `${p.id} at ${k}`).toBeGreaterThan(l - 0.05); } }
  });
});

describe('a delivery', () => {
  it('flies without a jump, and the parcel ends on the pad', () => {
    for (const p of PORTS) {
      let a = parcelAt(p, 0, 0)!, b = boxAt(p, 0, 0)!; for (let t = 0.05; t < TRIP.back; t += 0.05) {
        const f = parcelAt(p, t, 0), q = boxAt(p, t, 0)!; if (f) { expect(Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z), `${p.id} at ${t}`).toBeLessThan(2.2); expect(Math.abs(Math.sin(f.yaw - a.yaw))).toBeLessThan(0.2); a = f; }
        expect(Math.hypot(q.x - b.x, q.y - b.y, q.z - b.z), `${p.id} at ${t}`).toBeLessThan(2.2); b = q;
      }
      expect(Math.hypot(b.x - p.x, b.z - p.z)).toBeLessThan(0.01); expect(b.y).toBeGreaterThan(PAD.high); expect(b.held).toBe(false); expect(parcelAt(p, TRIP.gone + 0.1, 0)).toBeNull();
    }
  });
  it('is opened once, by whoever has ordered it, and not before it is there', () => {
    const d = new Drones(), [p] = PORTS, at = deskOf(p, PAD.stand); run(d, 0.1); expect(d.desk(at.x, at.z)).toBe(0); expect(d.order(0, 3)).toBe(true); expect(d.order(0, 4)).toBe(false); run(d, TRIP.down - 1); expect(d.open(0)).toBeNull(); expect(d.box(p.x, p.z)).toBeNull();
    run(d, 2); expect(d.box(p.x + 1.5, p.z)).toBe(0); expect(d.open(0)?.gift).toBe(3); expect(d.open(0)).toBeNull(); run(d, OPENS.over + 0.2); expect(d.jobs.size).toBe(0); expect(d.order(0, 5)).toBe(true); run(d, TRIP.back + 0.2); expect(d.jobs.size).toBe(0);
  });
  it('the others see the same, and cannot open it', () => {
    const a = new Drones(), b = new Drones(); run(a, 0.1); run(b, 0.1); a.order(2, 9, true); for (let t = 0; t < 15; t += 0.5) { run(a, 0.5); run(b, 0.5); tell(a, b, PORTS[2]); }
    const [mine, seen] = [a.jobs.get(2)!, b.jobs.get(2)!]; expect(seen).toMatchObject({ gift: 9, gold: true, from: 7 }); expect(Math.abs(seen.age - mine.age)).toBeLessThan(0.4); expect(b.open(2)).toBeNull(); expect(b.order(2, 1)).toBe(false); expect(b.tell()).toEqual([]);
    a.open(2); run(a, 1); run(b, 1); tell(a, b, PORTS[2]); expect(Math.abs(seen.open - mine.open)).toBeLessThan(0.4); run(b, 2); expect(b.jobs.size).toBe(0);
  });
  it('nonsense from another player changes nothing', () => {
    const d = new Drones(); run(d, 0.1); d.order(1, 2); const row = { kind: DRONE, id: 1, turn: 0, busy: false, up: false, x: 0, y: 5, z: 0, yaw: 0, a: 0, b: 0, c: 0 };
    d.hear(3, [row, { ...row, id: 15 }, { ...row, y: -4 }, { ...row, id: 0, y: 400 }, { ...row, kind: 1, id: 3 }]); expect([...d.jobs.keys()]).toEqual([1]); expect(d.jobs.get(1)).toMatchObject({ gift: 2, from: null });
  });
});

describe('the presents', () => {
  it('come each once before one comes twice, and are kept with the other finds', () => {
    let had: string[] = []; for (let i = 0; i < GIFT_IDS.length; i++) had = [...had, giftOf(GIFT_IDS[nextGift(had, i * 13 + 5)])]; expect(new Set(had).size).toBe(GIFT_IDS.length); expect(GIFT_IDS[nextGift(had, 4)]).toBeDefined(); expect(GIFT_IDS.length).toBeLessThan(GIFTS_MOST);
    expect(sanitizeGuide({ found: [...had, 'geschenk-nichts'] }).found).toEqual(GIVEN.map((g) => g.id));
  });
});
