import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { PerspectiveCamera } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { placesIn } from '@/world/city/places';
import type { Ground } from '@/world/core/Ground';
import { calm } from '@/world/fight/passerby';
import { Drones, PORTS } from '@/world/guide/drones';
import { NOTES, noteOf, ROOF_NOTES } from '@/world/guide/droneTexts';
import { ROOF_PLACES } from '@/world/guide/roofPlaces';
import { homeAt, roofOf, SCOUT, Scout } from '@/world/guide/Scout';
import { packRows, unpackRows } from '@/world/online/creatures';
import { Haunts } from '@/world/view/city/Life';

const DIR = 'public/assets/world/', haunts = new Haunts(), ground = (haunts as unknown as { ground: Ground }).ground, dry = () => null, DT = 1 / 60;
beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); }, 200_000);
const top = (x: number, z: number) => { let t = -Infinity; ground.near(x, z, 0.05, (s, e) => { if (e.d < 0 && s.kind !== 1 && !s.thin) t = Math.max(t, s.top); }); return t; };
/** Somebody who flies to the roof and looks at it, as the display tells them. */
function fly(port: number, seconds: number, steer: (s: Scout, eyes: { yaw: number; pitch: number }) => void = (s, eyes) => {
  const r = s.roof!, { m } = s, to = Math.atan2(r.x - m.x, r.z - m.z), off = Math.atan2(Math.sin(to - m.heading), Math.cos(to - m.heading)), far = Math.hypot(r.x - m.x, r.z - m.z); s.reins = { gas: far > 24 ? 1 : far < 14 ? -0.6 : 0, right: Math.max(-1, Math.min(1, -off * 2)), up: m.y < r.y + 16 ? 1 : 0, turbo: false }; eyes.yaw = to; eyes.pitch = -Math.atan2(m.y + 0.5 - r.y, far + 2.4);
}) {
  const d = new Drones(); for (let i = 0; i < 20; i++) d.update(DT, (x, z) => haunts.height(x, z), (...w) => ground.sweep(...w)); const s = d.scout = new Scout(port, d.height(port)!, false), lens = new PerspectiveCamera(), eyes = { yaw: 0, pitch: 0 }; let far = 0;
  for (let t = 0; t < seconds && s.steers; t += DT) { d.update(DT, (x, z) => haunts.height(x, z), (...w) => ground.sweep(...w)); if (s.phase === 'flies') steer(s, eyes); s.update(DT, ground, dry, calm); s.look(lens, eyes, ground, DT); far = Math.max(far, s.away); } return { d, s, lens, eyes, far };
}

describe('the drone with the camera', () => {
  it('has a flat roof at each port that it can reach, with something written on it', () => {
    expect(ROOF_PLACES.map((r) => r.id)).toEqual(PORTS.map((p) => p.id)); expect(NOTES.map((n) => n.id)).toEqual(PORTS.map((p) => noteOf(p.id)));
    for (const [i, p] of PORTS.entries()) {
      const r = roofOf(i)!, y = top(r.x, r.z), c = Math.cos(r.yaw), s = Math.sin(r.yaw); expect(Math.hypot(r.x - p.x, r.z - p.z), p.id).toBeLessThan(SCOUT.reach * 0.88); expect(y - haunts.height(p.x, p.z)!, p.id).toBeGreaterThan(6.5); expect(calm(r.x, r.z), p.id).toBe(false);
      for (const u of [-0.5, 0, 0.5]) for (const v of [-0.2, 0, 0.2]) expect(Math.abs(top(r.x + (u * c + v * s) * r.wide, r.z + (v * c - u * s) * r.wide) - y), `${p.id} ${u} ${v}`).toBeLessThan(0.4); for (const line of ROOF_NOTES[p.id].lines) expect(line.length).toBeLessThan(15);
    }
  });
  it('reads every roof on one battery, and only what it looks at from above', () => {
    for (const i of PORTS.keys()) { const { s, d } = fly(i, SCOUT.long - 20); expect(d.roofs.get(i)!, PORTS[i].id).toBeCloseTo(top(roofOf(i)!.x, roofOf(i)!.z), 0); expect(s.read, PORTS[i].id).toBe(true); expect(s.left).toBeGreaterThan(0); }
    const { s } = fly(0, 30, (it, eyes) => { it.reins = { gas: 0, right: 0, up: 0, turbo: false }; eyes.pitch = -0.2; }); expect(s.read).toBe(false);
  }, 120_000);
  it('never gets out of reach, comes home by itself, and the player looks where they looked before', () => {
    const { s, far, lens, eyes } = fly(0, 999, (it) => { it.reins = { gas: 1, right: 0, up: 1, turbo: true }; }); expect(far).toBeLessThanOrEqual(SCOUT.reach + 0.01); expect(s.phase).toBe('lands'); expect(s.left).toBeLessThanOrEqual(0); expect(s.signal).toBeLessThan(0.5); expect(s.look(lens, eyes, ground, DT)).toBe(false); expect(eyes).toEqual({ yaw: 0, pitch: 0 });
    const { x, z } = PORTS[0], h = haunts.height(x, z)!, end = homeAt(0, SCOUT.lands, h); expect(Math.hypot(end.x - x, end.z - z)).toBeLessThan(0.01); expect(end.y - h).toBeLessThan(0.5); for (let t = 0; t < SCOUT.lands + SCOUT.rests + 0.1; t += DT) s.update(DT, ground, dry, calm); expect(s.phase).toBe('over');
  });
  it('is seen by the others where it is, and nobody else can claim that it is somewhere else', () => {
    const { d, s } = fly(3, 12), other = new Drones(), p = PORTS[3], pass = () => other.hear(7, unpackRows(packRows(d.tell(), p.x, p.z)[0], p.x, p.z)); pass(); const g = other.guests.get(7)!; expect(g.port).toBe(3); expect(Math.hypot(g.now.x - s.m.x, g.now.y - s.m.y, g.now.z - s.m.z)).toBeLessThan(0.4); expect(other.jobs.size).toBe(0); expect(other.order(3, 0)).toBe(true);
    for (let i = 0; i < 120; i++) other.update(DT, () => 0); expect(other.guests.size).toBe(0); other.hear(7, [{ ...d.tell()[0], x: p.x + 900 }]); expect(other.guests.size).toBe(0);
  });
});
