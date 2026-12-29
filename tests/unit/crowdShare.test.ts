import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { placesIn } from '@/world/city/places';
import { type Chunk, chunkOf, keyOf } from '@/world/core/chunk';
import { Crowd, type Person } from '@/world/people/crowd';
import { pack, type Told, unpack, wins } from '@/world/people/share';

const DIR = 'public/assets/world/', list = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }, known = new Map<string, Chunk>();
const pieces = (x: number, z: number): Chunk[] => {
  const out: Chunk[] = [];
  for (let cx = chunkOf(x - 200); cx <= chunkOf(x + 200); cx++) for (let cz = chunkOf(z - 130); cz <= chunkOf(z + 130); cz++) {
    const key = keyOf(cx, cz), file = list.chunks[key]; if (!file) continue;
    let c = known.get(key); if (!c) { c = readCity(new Uint8Array(gunzipSync(readFileSync(DIR + file))).buffer, placesIn); known.set(key, c); } out.push(c);
  }
  return out;
};
/** Some players in one street, whose messages take a tenth of a second. */
class Street {
  readonly all: { id: number; c: Crowd; x: number; z: number; on: boolean; holds: boolean }[] = [];
  private readonly post: { at: number; from: number; x: number; z: number; text: string }[] = [];
  t = 0;
  join(id: number, x: number, z: number, most = 60) { const c = new Crowd(id * 7); c.most = most; for (const p of pieces(0, 300)) c.add(p); const p = { id, c, x, z, on: true, holds: false }; this.all.push(p); return p; }
  go(seconds: number, each?: () => void) {
    for (let i = 0, n = Math.round(seconds * 30); i < n; i++) {
      this.t += 1 / 30; const here = this.all.filter((p) => p.on);
      for (const p of here) {
        const peers = new Map(here.filter((o) => o !== p).map((o) => [o.id, { x: o.x, z: o.z }]));
        if (p.holds) continue;
        p.c.with(p.id, peers.size ? peers : null); p.c.update(1 / 30, p.x, p.z, { x: p.x, y: 3, z: p.z + 4 });
        if (peers.size && i % 6 === p.id % 6) for (const text of pack(p.c.tell(), Math.round(p.x), Math.round(p.z))) this.post.push({ at: this.t + 0.1, from: p.id, x: Math.round(p.x), z: Math.round(p.z), text });
      }
      while (this.post[0]?.at <= this.t) { const m = this.post.shift()!; for (const p of here) if (p.id !== m.from) p.c.hear(m.from, unpack(m.text, m.x, m.z)); }
      each?.();
    }
  }
}
const near = (c: Crowd, x: number, z: number, r: number) => c.people.filter((p) => p.there > 0.9 && Math.hypot(p.x - x, p.z - z) < r), names = (l: Person[]) => new Set(l.map((p) => p.own));
/** Which share of the people one of them sees the other sees as well, at nearly the same place. */
const same = (a: Crowd, b: Crowd, x: number, z: number, r: number) => { const l = near(a, x, z, r), k = new Map(b.people.filter((p) => p.there > 0).map((p) => [p.own, p])); return l.filter((p) => { const o = k.get(p.own); return o && Math.hypot(o.x - p.x, o.z - p.z) < 1.2; }).length / Math.max(1, l.length); };
const twice = (c: Crowd) => { const l = c.people.filter((p) => p.there > 0).map((p) => p.own); return l.length - new Set(l).size; };

describe('the same people for all players', () => {
  const one: Told = { own: 1234567 / 2 ** 24, turn: 3, avatar: 5, guise: -1, free: true, x: 10.5, z: -20.25, heading: 1, clip: 'walk', at: 0.6, speed: 1.2, umbrella: true, tilt: false };
  it('fit into a message and come out as they went in', () => {
    const [text] = pack([one], 12, -18), [p] = unpack(text, 12, -18);
    expect(p).toMatchObject({ own: one.own, turn: 3, avatar: 5, guise: -1, free: true, x: 10.5, z: -20.25, clip: 'walk', umbrella: true, tilt: false });
    expect(p.heading).toBeCloseTo(1, 1); expect(p.at).toBeCloseTo(0.6, 1); expect(p.speed).toBeCloseTo(1.2, 1);
    const many = pack(Array.from({ length: 84 }, () => one), 0, 0); expect(many).toHaveLength(2);
    for (const all of many) { expect(all).toMatch(/^(?:[A-Za-z0-9+/]{20}){1,44}$/); expect(JSON.stringify({ t: 'crowd', x: -5000, z: -5000, all }).length).toBeLessThan(1024); }
  });
  it('believe nothing that comes from the network', () => { for (const bad of ['', '%', 'AAAA', '/'.repeat(20), 'x']) expect(unpack(bad, 0, 0)).toEqual([]); });
  it('belong to whoever took them last', () => { expect(wins(2, 9, 1, 1)).toBe(true); expect(wins(0, 9, 255, 1)).toBe(true); expect(wins(1, 1, 1, 2)).toBe(true); expect(wins(1, 2, 1, 1)).toBe(false); });

  it('two who stand together see the same ones, nobody twice', () => {
    const s = new Street(), a = s.join(1, 0, 300), b = s.join(2, 6, 302); s.go(12); let least = 1, sum = 0, n = 0, double = 0, tick = 0;
    s.go(40, () => { if (++tick % 10 === 0) { const k = Math.min(same(a.c, b.c, 3, 301, 25), same(b.c, a.c, 3, 301, 25)); least = Math.min(least, k); sum += k; n++; } double += twice(a.c) + twice(b.c); });
    console.log('gleich', (sum / n).toFixed(3), 'mindestens', least.toFixed(2), 'da', near(a.c, 3, 301, 25).length, near(b.c, 3, 301, 25).length);
    expect(sum / n).toBeGreaterThan(0.95); expect(double).toBe(0); expect(near(a.c, 3, 301, 40).length).toBeGreaterThan(10);
  });
  it('a weak device sees fewer, but the same ones', () => { const s = new Street(), a = s.join(1, 0, 300), b = s.join(2, 3, 300, 14); s.go(25); expect(same(b.c, a.c, 1, 300, 20)).toBeGreaterThan(0.9); });
  it('whoever is hit falls for everybody, and belongs to the one who has hit them', () => {
    const s = new Street(), a = s.join(1, 0, 300), b = s.join(2, 4, 300); s.go(15);
    const p = a.c.people.find((p) => p.there === 1 && !a.c.tell().some((t) => t.own === p.own) && b.c.people.some((q) => q.own === p.own))!; expect(p).toBeTruthy(); const { own } = p;
    a.c.fell(p, 2, false); s.go(0.6);
    expect(b.c.people.find((q) => q.own === own)!.tilt).toBe(1); expect(a.c.tell().some((t) => t.own === own)).toBe(true); expect(b.c.tell().some((t) => t.own === own)).toBe(false);
  });
  it('stay when the one they belong to leaves the game or opens the map', () => {
    for (const how of ['on', 'holds'] as const) {
      const s = new Street(), a = s.join(1, 0, 300), b = s.join(2, 5, 300); s.go(15); const was = names(near(b.c, 5, 300, 20)); expect(was.size).toBeGreaterThan(4);
      if (how === 'on') a.on = false; else a.holds = true;
      let least = 1; s.go(5, () => { const now = names(b.c.people.filter((p) => p.there > 0.5)); least = Math.min(least, [...was].filter((o) => now.has(o)).length / was.size); }); console.log(how, least.toFixed(2)); expect(least).toBeGreaterThan(0.85);
      if (how === 'holds') { a.holds = false; s.go(8); expect(twice(a.c) + twice(b.c)).toBe(0); expect(same(a.c, b.c, 3, 300, 20)).toBeGreaterThan(0.9); }
    }
  });
  it('two who come towards each other meet the same people, and part again', () => {
    const s = new Street(), a = s.join(1, -60, 300), b = s.join(2, 120, 300); s.go(5); let cut = 0; const was = new Map<number, Person>();
    s.go(45, () => { a.x += 1.4 / 30; b.x -= 1.6 / 30; const now = near(a.c, a.x, a.z, 12); for (const [own] of was) if (!a.c.people.some((p) => p.own === own && p.there > 0)) cut++; was.clear(); for (const p of now) was.set(p.own, p); });
    console.log('verschwunden', cut); expect(cut).toBeLessThan(2); expect(same(a.c, b.c, (a.x + b.x) / 2, 300, 20)).toBeGreaterThan(0.9);
  });
});
