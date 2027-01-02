import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { SURF } from '@/world/city/format';
import { CITY_START, placesIn, WAR_MEMORIAL as WARN } from '@/world/city/places';
import { CHUNK, type Chunk, chunkOf, keyOf } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { RIVALS } from '@/world/fight/rivalList';
import { findSpot } from '@/world/fight/spot';
import { Kerb } from '@/world/guide/Taxi';
import { CAST, MOVES } from '@/world/people/cast';
import { Crowd, type Person } from '@/world/people/crowd';
import { BUMPED, REMARKS } from '@/world/people/remarks';
import { quiet } from '@/world/people/routes';
import { STANDS } from '@/world/under/doors';
import { POLES } from '@/world/view/city/RevivalWorks';

const DIR = 'public/assets/world/', open = (file: string): ArrayBuffer => new Uint8Array(gunzipSync(readFileSync(DIR + file))).buffer;
const list = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }, known = new Map<string, Chunk>(), ground = new Ground();
const pieces = (x: number, z: number): Chunk[] => {
  const out: Chunk[] = [];
  for (let cx = chunkOf(x - 130); cx <= chunkOf(x + 130); cx++) for (let cz = chunkOf(z - 130); cz <= chunkOf(z + 130); cz++) {
    const key = keyOf(cx, cz), file = list.chunks[key]; if (!file) continue;
    let c = known.get(key); if (!c) { c = readCity(open(file), placesIn); known.set(key, c); ground.add(c); }
    out.push(c);
  }
  return out;
};
/** The picture of the ground, 128 at the edge and more inside: 0 road, 2 water. */
const surf = (x: number, z: number, plane: number): number => { const cx = chunkOf(x), cz = chunkOf(z), a = known.get(keyOf(cx, cz))!.city!.a.surf; return a[(plane * SURF + Math.round((z - cz * CHUNK) * 2)) * SURF + Math.round((x - cx * CHUNK) * 2)]; };
const STEP = 1 / 60, turned = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** A crowd at a place, with a camera that looks at the player from behind, to the north. */
const crowd = (x: number, z: number, most = 45, seed = 1) => { const c = new Crowd(seed); c.most = most; for (const p of pieces(x, z)) c.add(p); c.block([STANDS]); const go = (dt: number, px = x, pz = z) => c.update(dt, px, pz, { x: px, y: (ground.height(px, pz) ?? 0) + 2.6, z: pz + 4 }); go(0); return { c, go }; };
const there = (c: Crowd) => c.people.filter((p) => p.there > 0.05);
/** What is wrong with where somebody is. */
const wrong = ({ x, y, z }: Person): string => {
  const h = ground.height(x, z)!; let say = '';
  if (Math.abs(h - y) > 0.1) say = `height ${(y - h).toFixed(2)}`;
  if (surf(x, z, 0) > 129) say = 'road'; if (surf(x, z, 2) > 129) say = 'water';
  ground.near(x, z, 0.3, (s) => { if (s.top > h + 0.1 && s.base < h + 1.9) say = s.thin ? 'post' : 'wall'; });
  return say && `${say} ${x.toFixed(1)} ${z.toFixed(1)}`;
};
const PLACES: [string, number, number][] = [['Pariser Platz', -22, 296], ['Unter den Linden', 120, 300], ['Potsdamer Platz', -198, 1040], ['the Reichstag', -255, 60], ['Leipziger Straße', 80, 1026]];

describe('people in the streets', () => {
  it.each(PLACES)('ten minutes at %s: nobody in a wall, in water or on the road, nobody jumps, spins or slides', (_, x, z) => {
    const { c, go } = crowd(x, z), was = c.people.map((p) => ({ ...p })), faults = new Set<string>(); let least = Infinity, jump = 0, spin = 0, slide = 0, cuts = 0;
    // the player stands for a while and then walks to and fro, right through everybody
    const walk = (t: number, dt: number) => { const w = t % 60 < 20 ? 0 : Math.sin(((t % 60) - 20) * (Math.PI / 20)) * 12; go(dt, x + w * 0.8, z + w * 0.6); };
    const look = () => { for (const p of there(c)) { const say = wrong(p); if (say) faults.add(say); } least = Math.min(least, there(c).length); };
    for (let i = 0; i < 4800; i++) {
      walk(i * STEP, STEP);
      for (let k = 0; k < was.length; k++) {
        const p = c.people[k], q = was[k];
        if (q.there > 0.05 && p.there > 0) {
          const way = Math.hypot(p.x - q.x, p.z - q.z), { seconds, metres } = MOVES[CAST[p.avatar].sex][p.clip];
          jump = Math.max(jump, way); spin = Math.max(spin, turned(p.heading, q.heading));
          // whoever has walking feet gets on as far as they say, and whoever stands does not
          if (p.clip === q.clip && !p.mix) slide = Math.max(slide, metres ? Math.abs((((p.at - q.at + seconds) % seconds) * metres) / seconds - way) : way);
          if (p.clip !== q.clip && (q.mix > 0.1 || p.from !== q.clip)) cuts++;
        }
        Object.assign(q, p);
      }
      if (i % 20 === 0) look();
    }
    // and the rest of the time in larger steps, as on a slow device
    for (let i = 0; i < 10_400; i++) { walk(80 + i / 20, 1 / 20); if (i % 10 === 0) look(); }
    expect([...faults]).toEqual([]); expect(jump).toBeLessThan(0.2); expect((spin * 180 * 60) / Math.PI).toBeLessThan(200); expect(slide).toBeLessThan(0.01); expect(cuts).toBe(0); expect(least).toBeGreaterThan(20);
  });

  it('somebody who is sent to the player arrives, stands before them, and goes again or is gone', () => {
    const { c, go } = crowd(-22, 296), x = -22, z = 296, d = (p: Person) => Math.hypot(p.x - x, p.z - z), faults = new Set<string>(); let met = 0;
    for (let i = 0; i < 1800 && met < 3; i++) {
      go(STEP); const p = i % 60 ? null : c.pick(8, 18, () => true); if (!p) continue;
      c.approach(p, met ? 'walk' : 'run'); expect(c.coming).toBe(p);
      for (let k = 0; k < 900 && c.coming; k++) { go(STEP); const say = wrong(p); if (say) faults.add(say); if (d(p) < (met ? 1.8 : 1.4)) break; }
      if (!c.coming) continue; // something was in the way
      met++; for (let k = 0; k < 90; k++) go(STEP);
      expect(d(p)).toBeGreaterThan(0.45); expect(turned(p.heading, Math.atan2(x - p.x, z - p.z))).toBeLessThan(0.3);
      if (met === 3) { c.take(p); for (let k = 0; k < 40; k++) go(STEP); expect(c.people.includes(p) && p.there > 0.9 && d(p) < 3).toBe(false); } else { c.release(); expect(c.coming).toBeNull(); for (let k = 0; k < 300; k++) go(STEP); expect(d(p)).toBeGreaterThan(2); }
    }
    expect(met).toBe(3); expect([...faults]).toEqual([]);
  });
  it('looking for somebody changes nothing', () => {
    const at = (ask: boolean) => { const { c, go } = crowd(-22, 296, 30, 5); for (let i = 0; i < 900; i++) { go(STEP); if (ask) { c.pick(10, 22, () => true); c.beside(3, 0, () => true); } } return c.people.map((p) => [p.avatar, p.x, p.z, p.clip]); };
    expect(at(true)).toEqual(at(false));
  });

  it('are the same with the same seed, and others with another', () => {
    const at = (seed: number) => { const { c, go } = crowd(-22, 296, 30, seed); for (let i = 0; i < 900; i++) go(STEP); return c.people.map((p) => [p.avatar, p.x, p.z, p.heading, p.clip, p.at, p.umbrella]); };
    expect(at(5)).toEqual(at(5)); expect(at(5)).not.toEqual(at(6));
  });

  it('come into being where nobody looks, all of them different, four in ten with an umbrella', () => {
    const { c, go } = crowd(120, 300, 60), was = new Map<Person, boolean>(), seen: string[] = []; let umbrellas = 0, all = 0;
    expect(there(c).length).toBeGreaterThan(50); expect(new Set(c.people.map((p) => p.avatar)).size).toBe(CAST.length);
    for (let i = 0; i < 12_000; i++) {
      // to the east, with the camera to the north all the time
      const x = 120 + i / 100; go(STEP, x, 300 - i / 500);
      for (const p of c.people) { if (i > 200 && p.there > 0 && was.get(p) === false && Math.hypot(p.x - x, p.z - 300 + i / 500) < 40) seen.push(`${i} ${(p.x - x).toFixed(0)} ${(p.z - 300).toFixed(0)}`); was.set(p, p.there > 0); if (p.there) { all++; if (p.umbrella) umbrellas++; if (p.umbrella && ['photo', 'clap', 'dance'].includes(p.clip)) seen.push(`umbrella with ${p.clip}`); } }
    }
    expect(seen).toEqual([]); expect(umbrellas / all).toBeGreaterThan(0.2); expect(umbrellas / all).toBeLessThan(0.55);
  });

  it('leave room for the opponents and for the start', () => {
    const { c, go } = crowd(CITY_START.x, CITY_START.z, 60), near: string[] = [];
    for (let i = 0; i < 6000; i++) { go(1 / 20); if (i % 5 === 0) for (const p of there(c)) { if (Math.hypot(p.x - CITY_START.x, p.z - CITY_START.z) < 2.7) near.push('start'); for (const r of RIVALS) if (Math.hypot(p.x - r.x, p.z - r.z) < 1.4) near.push(r.id); } }
    expect(near).toEqual([]);
  });

  it('make room for the player, and stumble aside when run into', () => {
    const { c, go } = crowd(-20, 294); let touched = 0, all = 0; const texts = new Set<string>();
    for (let i = 0; i < 14_400; i++) {
      // to and fro on the square, at the pace of somebody who walks
      const t = i * STEP, x = -20 + Math.sin(t / 10) * 18, z = 294 + Math.cos(t / 10) * 3; go(STEP, x, z);
      if (i > 300) for (const p of there(c)) { const d = Math.hypot(p.x - x, p.z - z); if (d < 3) all++; if (d < 0.4) touched++; }
      if (c.says && !texts.has(c.says.text)) { texts.add(c.says.text); expect(Math.hypot(c.says.who.x - x, c.says.who.z - z)).toBeLessThan(6.1); }
    }
    expect(all).toBeGreaterThan(1000); expect(touched / all).toBeLessThan(0.02); expect(texts.size).toBeGreaterThan(4);
  });

  it('are quiet at the memorials: only a few, who walk by', () => {
    const { c, go } = crowd(-60, 470, 60), loud = new Set<string>(); let most = 0, some = 0;
    for (let i = 0; i < 12_000; i++) {
      go(1 / 20); let n = 0;
      for (const p of there(c)) if (quiet(p.x, p.z)) { n++; if (!['walk', 'stroll', 'hurry', 'idle', 'look'].includes(p.clip) || p.umbrella) loud.add(`${p.clip} ${p.umbrella}`); }
      most = Math.max(most, n); if (n) some++; if (c.says) loud.add(c.says.text);
    }
    expect([...loud]).toEqual([]); expect(most).toBeLessThan(7); expect(some).toBeGreaterThan(100);
  });

  it.each([['Pariser Platz', -22, 296], ['Unter den Linden', 95, 286], ['Potsdamer Platz', -158, 1015]] as const)('make way for a fight at %s and come to watch', (_, px, pz) => {
    pieces(px, pz); const s = findSpot(ground, px, pz)!, { x, z } = s, yaw = s.yaw + Math.PI, { c, go } = crowd(x, z, 44), r = 7, sin = Math.sin(yaw), cos = Math.cos(yaw), stage = { x, z, yaw, r, cheer: true };
    for (let i = 0; i < 600; i++) go(STEP);
    c.stage = stage;
    const at = (p: Person) => { const dx = p.x - x, dz = p.z - z; return { d: Math.hypot(dx, dz), deep: dx * sin + dz * cos, side: dx * cos - dz * sin }; };
    for (let i = 0; i < 180; i++) go(STEP);
    const watch = () => there(c).filter((p) => { const { d, deep } = at(p); return d < r + 2.7 && deep > 0; });
    expect(watch().length).toBeGreaterThanOrEqual(8);
    const clips = new Set<string>(), before: string[] = [];
    for (let i = 0; i < 1800; i++) {
      go(STEP); if (i % 10) continue;
      for (const p of there(c)) { const { d, deep, side } = at(p); if (d < r - 0.05 || (deep < 0 && deep > -9 && Math.abs(side) < 4)) before.push(`${i} ${p.clip} ${deep.toFixed(1)} ${side.toFixed(1)}`); }
      if (i > 900) for (const p of watch()) clips.add(p.clip);
    }
    expect(before).toEqual([]);
    const w = watch(); expect(w.length).toBeGreaterThan(12); for (const k of ['cheer', 'clap', 'photo', 'look']) expect(clips).toContain(k); expect(c.says).toBeNull();
    // those who stand are apart from each other (somebody strolling by may pass closer), looking at the two, and not all at the same moment of the same clip
    for (const p of w) { for (const q of w) if (p !== q && !MOVES.f[p.clip].metres && !MOVES.f[q.clip].metres) expect(Math.hypot(p.x - q.x, p.z - q.z), `${p.clip} (${p.there.toFixed(2)}) beside ${q.clip} (${q.there.toFixed(2)})`).toBeGreaterThan(0.75); if (p.there === 1 && !MOVES.f[p.clip].metres) expect(turned(p.heading, Math.atan2(x - p.x, z - p.z))).toBeLessThan(0.6); }
    expect(new Set(w.map((p) => Math.round(p.at * 5))).size).toBeGreaterThan(w.length / 2);
    // then they go their ways
    c.stage = null; for (let i = 0; i < 1500; i++) go(STEP);
    expect(watch().length).toBeLessThan(w.length * 0.7); expect(there(c).some((p) => p.clip === 'cheer')).toBe(false);
  });
  it('walk around a scaffold for as long as it is there, and out of what is put where they stand', () => {
    const [x, z] = [0, 1].map((k) => POLES.reduce((n, p) => n + p.ring[k], 0) / POLES.length), near = (p: Person) => Math.min(...POLES.map(({ ring }) => Math.hypot(p.x - (ring[0] + ring[4]) / 2, p.z - (ring[1] + ring[5]) / 2)));
    const least = (built: boolean) => { let d = Infinity; for (const seed of [1, 2, 3]) { const { c, go } = crowd(x, z + 6, 45, seed); if (built) c.block([POLES]); for (let i = 0; i < 30 * 60; i++) { go(1 / 30); if (i > 60) for (const p of there(c)) d = Math.min(d, near(p)); } } return d; };
    expect(least(false)).toBeLessThan(0.2); expect(least(true)).toBeGreaterThan(0.35); // they had walked right through its poles
    const { c, go } = crowd(x, z + 6, 45); for (let i = 0; i < 90; i++) go(1 / 30);
    const p = there(c).find((q) => near(q) > 6)!, box = { ring: [p.x - 2, p.z - 2, p.x + 2, p.z - 2, p.x + 2, p.z + 2, p.x - 2, p.z + 2], base: -5, top: 20 }, within = () => there(c).filter((q) => Math.abs(q.x - box.ring[0] - 2) < 1.8 && Math.abs(q.z - box.ring[1] - 2) < 1.8).length;
    expect(within()).toBeGreaterThan(0); c.block([[box]]); for (let i = 0; i < 30; i++) go(1 / 30); expect(within()).toBe(0);
    let back = 0; c.block([]); for (let i = 0; i < 60 * 30; i++) { go(1 / 30); back = Math.max(back, within()); } expect(back).toBeGreaterThan(0); // and the way is free again
  });
  it('jump aside where a taxi forms, and walk around it while it stands there', () => {
    const { c, go } = crowd(-22, 296), kerb = new Kerb(); for (let i = 0; i < 90; i++) go(1 / 30);
    const p = there(c).reduce((a, q) => (Math.hypot(q.x + 22, q.z - 296) < Math.hypot(a.x + 22, a.z - 296) ? q : a)), cab = { x: p.x, y: p.y + 0.35, z: p.z, yaw: 0.6, pitch: 0, bank: 0, solid: 0, morph: 0 }, s = Math.sin(cab.yaw), k = Math.cos(cab.yaw);
    const within = () => there(c).filter((q) => q.there > 0.3 && Math.abs((q.x - cab.x) * k - (q.z - cab.z) * s) < 1.2 && Math.abs((q.x - cab.x) * s + (q.z - cab.z) * k) < 2.6).length, tell = () => { const a = kerb.clear([cab], c, (x, z) => ground.height(x, z)); c.block([a]); return a; };
    expect(within()).toBeGreaterThan(0); let most = 0;
    for (let i = 0; i < 30 * 40; i++) { cab.morph = Math.max(0, Math.min(1, (i / 30 - 1.5) / 3.2)); tell(); go(1 / 30); if (i > 30 * 3.2) most = Math.max(most, within()); }
    expect(most).toBe(0); expect(tell()).toBe(tell()); cab.y += 20; expect(tell()).toHaveLength(0);
  });
  it('only keep away from a film', () => {
    const { c, go } = crowd(-22, 296); for (let i = 0; i < 300; i++) go(STEP);
    c.stage = { x: -30, z: 300, yaw: 0, r: 8, cheer: false };
    let least = Infinity; for (let i = 0; i < 1200; i++) { go(STEP); if (i > 180) for (const p of there(c)) least = Math.min(least, p.clip === 'cheer' ? 0 : Math.hypot(p.x + 30, p.z - 300)); }
    expect(least).toBeGreaterThan(7.9);
  });

  it('cost next to nothing', () => {
    const { go } = crowd(-22, 296, 60); for (let i = 0; i < 600; i++) go(STEP);
    const from = performance.now(); for (let i = 0; i < 3000; i++) go(STEP);
    expect((performance.now() - from) / 3000).toBeLessThan(1.5);
  });
});

describe('what they say', () => {
  it('is short, and nothing comes twice', () => { const all = [...REMARKS, ...BUMPED]; expect(REMARKS.length).toBeGreaterThanOrEqual(40); for (const t of all) expect(t.length, t).toBeLessThanOrEqual(48); expect(new Set(all).size).toBe(all.length); });

  /** Walks to and fro among them for so many seconds, as somebody of whom they think that, and counts what they do. */
  const among = (regard: number, seconds: number, road: boolean) => {
    const { c, go } = crowd(120, 300), shown = { yes: 0, no: 0 }, clips = new Set<string>(), faults = new Set<string>(), on = new Map<Person, number>(); let most = 0, crossed = 0, lines = 0, last: unknown = null, together = 0;
    c.regard = regard; c.onShow = (_, likes) => { shown[likes ? 'yes' : 'no']++; }; c.road = () => road;
    for (let i = 0; i < seconds * 30; i++) {
      const t = i / 30; go(1 / 30, 120 + Math.sin(t / 9) * 16, 300 + Math.sin(t / 23) * 5); if (c.says && c.says !== last) { last = c.says; lines++; }
      let now = 0;
      for (const p of there(c)) {
        if (['wave', 'cheer', 'clap', 'photo', 'deny', 'scold'].includes(p.clip)) clips.add(p.clip); if (['wave', 'deny', 'scold'].includes(p.clip)) now++;
        const say = i % 5 ? '' : wrong(p), road = surf(p.x, p.z, 0) > 129; if (say && !say.startsWith('road')) faults.add(say);
        if (road) { const s = (on.get(p) ?? 0) + 1 / 30; if (!on.has(p)) crossed++; on.set(p, s); most = Math.max(most, s); } else on.delete(p);
      }
      together = Math.max(together, now);
    }
    return { shown, clips, faults: [...faults], most, crossed, lines, together };
  };
  it('whoever is liked is waved at and cheered, and nobody leaves the pavement', () => {
    const r = among(1, 240, true); expect(r.faults).toEqual([]); expect(r.shown.yes).toBeGreaterThan(8); expect(r.shown.no).toBe(0); expect(r.clips.has('wave')).toBe(true); expect(r.clips.has('deny')).toBe(false); expect(r.crossed).toBe(0); expect(r.lines).toBeGreaterThan(4); expect(r.together).toBeLessThanOrEqual(5);
  });
  it('whoever is not liked gets to see shaken heads, and some go over to the other side and never stay on the road', () => {
    const r = among(-1, 300, true); expect(r.faults).toEqual([]); expect(r.shown.yes).toBe(0); expect(r.shown.no).toBeGreaterThan(4); expect(r.clips.has('deny') || r.clips.has('scold')).toBe(true); expect(r.crossed).toBeGreaterThan(1); expect(r.most).toBeLessThan(18);
  });
  it('nobody crosses while cars come, and nobody takes notice of somebody they have no opinion of', () => {
    expect(among(-1, 120, false).crossed).toBe(0); const r = among(0, 60, true); expect(r.shown).toEqual({ yes: 0, no: 0 }); expect(r.crossed).toBe(0); expect([...r.clips].filter((c) => c === 'wave' || c === 'deny' || c === 'scold')).toEqual([]);
  });
  it('whoever waves is answered, and near the memorial nobody is', () => {
    const { c, go } = crowd(-22, 296); let n = 0; c.onShow = (_, likes) => { expect(likes).toBe(true); n++; }; for (let i = 0; i < 600 && !n; i++) { go(1 / 30); if (i % 30 === 0) c.greet(); } expect(n).toBeGreaterThan(0); expect(n).toBeLessThanOrEqual(5);
    const still = crowd(WARN.x, WARN.z); let m = 0; still.c.regard = 1; still.c.onShow = () => { m++; }; for (let i = 0; i < 900; i++) { still.go(1 / 30); if (i % 30 === 0) still.c.greet(); } expect(m).toBe(0);
  });
});
