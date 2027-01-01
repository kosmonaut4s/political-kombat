import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { sanitizeGuide } from '@/store/guide';
import { readCity } from '@/world/city/City';
import { placesIn } from '@/world/city/places';
import type { Ground } from '@/world/core/Ground';
import { MEMORIAL } from '@/world/city/format';
import { calm } from '@/world/fight/passerby';
import { PORTS } from '@/world/guide/dronePorts';
import { boxAt, danceAt, deskOf, DRONE, Drones, type Flight, LIGHT, LIGHTS_OVER, OPENS, PAD, parcelAt, PRESS, pressAt, reach, TALKS, THINGS_MOST, TRIP } from '@/world/guide/drones';
import { GIFT_IDS, giftOf, GIVEN, HEADLINES, LIGHT_PICTURES, nextGift } from '@/world/guide/droneTexts';
import { Press } from '@/world/guide/Press';
import { ROUNDS } from '@/world/guide/workerRounds';
import { Course } from '@/world/guide/workers';
import { packRows, unpackRows } from '@/world/online/creatures';
import { DRONE_FIGURES } from '@/world/view/city/DroneFigures';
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
    run(d, 2); expect(d.box(p.x + 1.5, p.z)).toBe(0); expect(d.open(0)?.thing).toBe(3); expect(d.open(0)).toBeNull(); run(d, OPENS.over + 0.2); expect(d.jobs.size).toBe(0); expect(d.order(0, 5)).toBe(true); run(d, TRIP.back + 0.2); expect(d.jobs.size).toBe(0);
  });
  it('the others see the same, and cannot open it', () => {
    const a = new Drones(), b = new Drones(); run(a, 0.1); run(b, 0.1); a.order(2, 9, true); for (let t = 0; t < 15; t += 0.5) { run(a, 0.5); run(b, 0.5); tell(a, b, PORTS[2]); }
    const [mine, seen] = [a.jobs.get(2)!, b.jobs.get(2)!]; expect(seen).toMatchObject({ thing: 9, gold: true, from: 7 }); expect(Math.abs(seen.age - mine.age)).toBeLessThan(0.4); expect(b.open(2)).toBeNull(); expect(b.order(2, 1)).toBe(false); expect(b.tell()).toEqual([]);
    a.open(2); run(a, 1); run(b, 1); tell(a, b, PORTS[2]); expect(Math.abs(seen.open - mine.open)).toBeLessThan(0.4); run(b, 2); expect(b.jobs.size).toBe(0);
  });
  it('nonsense from another player changes nothing', () => {
    const d = new Drones(); run(d, 0.1); d.order(1, 2); const row = { kind: DRONE, id: 1, turn: 0, busy: false, up: false, x: 0, y: 5, z: 0, yaw: 0, a: 0, b: 0, c: 0 };
    d.hear(3, [row, { ...row, id: 15 }, { ...row, y: -4 }, { ...row, id: 0, y: 400 }, { ...row, kind: 1, id: 3 }]); expect([...d.jobs.keys()]).toEqual([1]); expect(d.jobs.get(1)).toMatchObject({ thing: 2, from: null });
  });
});

describe('the press', () => {
  it('comes to a port when it is called, listens for a while, and is on the air once', () => {
    const d = new Drones(), others = new Drones(); run(d, 0.1); run(others, 0.1); expect(d.order(3, 0, false, PRESS)).toBe(true); expect(d.open(3)).toBeNull(); expect(d.say(3, 1)).toBe(false); run(d, TALKS.there + 1); expect(d.open(3)).toBeNull(); expect(d.box(PORTS[3].x, PORTS[3].z)).toBeNull(); tell(d, others, PORTS[3]); expect(others.jobs.get(3)).toMatchObject({ what: PRESS, from: 7 }); expect(others.say(3, 2)).toBe(false);
    expect(d.say(3, 2)).toBe(true); expect(d.say(3, 1)).toBe(false); run(d, 1); tell(d, others, PORTS[3]); expect(others.jobs.get(3)).toMatchObject({ thing: 2 }); expect(others.jobs.get(3)!.open).toBeCloseTo(1, 1); run(d, TALKS.air + TALKS.gone); expect(d.jobs.size).toBe(0);
    d.order(3, 0, false, PRESS); run(d, TALKS.patience + TALKS.gone + 0.2); expect(d.jobs.size).toBe(0);
  });
  it('flies without a jump, whenever somebody says something', () => {
    for (const p of PORTS) for (const says of [TALKS.there + 1, TALKS.patience - 0.1, Infinity]) {
      let was = pressAt(p, { age: 0, open: -1 }, 0)!; for (let t = 0.05; t < says + TALKS.air + TALKS.gone; t += 0.05) { const f = pressAt(p, { age: t, open: t < says ? -1 : t - says }, 0); if (!f) { expect(t).toBeGreaterThan(TALKS.patience); break; } expect(Math.hypot(f.x - was.x, f.y - was.y, f.z - was.z), `${p.id} at ${t}`).toBeLessThan(3); was = f; }
    }
  });
  const fly = (p: Press, seconds: number, sweep = (...w: number[]) => w[6]) => { const way: Flight[] = []; for (let t = 0; t < seconds; t += 0.05) { p.update(0.05, 0, sweep); const f = p.flight(0); if (f) way.push(f); } return way; };
  it('comes down to a fight, stays behind the two, and leaves when it is over', () => {
    const p = new Press(), ring = { x: -6, z: 320, yaw: 1 }; p.call(ring); const way = fly(p, 40); for (const [i, f] of way.entries()) { if (i) expect(Math.hypot(f.x - way[i - 1].x, f.y - way[i - 1].y, f.z - way[i - 1].z)).toBeLessThan(1.6); if (i > 90) { expect((f.x - ring.x) * Math.sin(ring.yaw) + (f.z - ring.z) * Math.cos(ring.yaw)).toBeGreaterThan(3); expect(f.y).toBeGreaterThan(2.8); } }
    expect(p.on).toBe(1); expect(p.line).toBeLessThan(HEADLINES.length); p.call(null); expect(p.line).toBeGreaterThanOrEqual(HEADLINES.length - 2); fly(p, 15); expect(p.ring).toBeNull();
  });
  it('does not come where there is no room, nor where it has to be quiet, nor for a fight that is over at once', () => {
    const p = new Press(); p.call({ x: -6, z: 320, yaw: 0 }); fly(p, 1, () => 2); expect(p.ring).toBeNull(); p.call({ x: -6, z: 320, yaw: 0 }); fly(p, 1); p.call(null); fly(p, 4); expect(p.ring).toBeNull(); p.call({ x: (MEMORIAL.x0 + MEMORIAL.x1) / 2, z: (MEMORIAL.z0 + MEMORIAL.z1) / 2, yaw: 0 }); expect(p.ring).toBeNull();
  });
});

describe('the picture of light', () => {
  it('leaves the pad, holds its figure, and comes home, without a jump from one frame to another', () => {
    expect(DRONE_FIGURES.length).toBe(LIGHT_PICTURES.length);
    for (const { beats, turn = 0, frames } of DRONE_FIGURES) {
      let was = danceAt(beats, turn, 0); expect(was).toMatchObject({ from: 0, to: 0 }); for (let t = 0.02; t < LIGHTS_OVER; t += 0.02) { const d = danceAt(beats, turn, t); expect(Math.max(d.from, d.to)).toBeLessThanOrEqual(frames); if (d.to !== was.to) { expect(d.from, `at ${t}`).toBe(was.to); expect(was.since, `at ${t}`).toBeGreaterThan(was.move - 0.03); } expect(Math.abs(Math.sin((d.turn - was.turn) / 2)), `at ${t}`).toBeLessThan(0.04); was = d; } expect(was.to).toBe(0);
      for (const t of [8, 15, 30]) expect(danceAt(beats, turn, t, true)).toEqual(danceAt(beats, turn, 9, true));
    }
  });
  it('stands over the square, as far behind the pad as there is room, and is the same for the others', () => {
    const d = new Drones(), b = new Drones(); run(d, 0.1); run(b, 0.1); d.order(4, 3, false, LIGHT); d.update(0.05, flat, (...w) => Math.min(w[6], 20)); const p = PORTS[4], { sky } = d.jobs.get(4)!; expect(Math.hypot(sky!.x - p.x, sky!.z - p.z)).toBeCloseTo(14, 5); expect((sky!.x - p.x) * Math.sin(p.yaw) + (sky!.z - p.z) * Math.cos(p.yaw)).toBeLessThan(0);
    expect(d.open(4)).toBeNull(); expect(d.say(4, 1)).toBe(false); expect(d.box(p.x, p.z)).toBeNull(); tell(d, b, p); expect(b.jobs.get(4)).toMatchObject({ what: LIGHT, thing: 3, from: 7 }); run(d, LIGHTS_OVER + 0.2); expect(d.jobs.size).toBe(0);
  });
});

describe('the presents', () => {
  it('come each once before one comes twice, and are kept with the other finds', () => {
    let had: string[] = []; for (let i = 0; i < GIFT_IDS.length; i++) had = [...had, giftOf(GIFT_IDS[nextGift(had, i * 13 + 5)])]; expect(new Set(had).size).toBe(GIFT_IDS.length); expect(GIFT_IDS[nextGift(had, 4)]).toBeDefined(); expect(GIFT_IDS.length).toBeLessThan(THINGS_MOST);
    expect(sanitizeGuide({ found: [...had, 'geschenk-nichts'] }).found).toEqual(GIVEN.map((g) => g.id));
  });
});
