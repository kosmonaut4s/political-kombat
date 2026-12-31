import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { KIND, MEMORIAL, WIDE } from '@/world/city/format';
import { placesIn, toStill } from '@/world/city/places';
import { DECK, liftAt, ON_DECK, OUTLINE, onRoof, ROOFS, upstairs } from '@/world/city/roofs';
import { CHUNK, type Chunk, chunkOf, keyOf, type Solid } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { BODY, createMover, move, STEP_SECONDS } from '@/world/core/mover';
import { calm } from '@/world/fight/passerby';
import { CAST, MOVES } from '@/world/people/cast';
import { SWITCH } from '@/world/guide/tale';
import { guestsOf, party } from '@/world/people/roofGuests';
import { BEATS, BPM, groove, heard } from '@/world/sound/roofMusic';
import { deckShape, footShape, lightShape } from '@/world/view/city/RoofParties';
import { HOUR } from '@/world/WorldSession';

const DIR = 'public/assets/world/', { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> };
/** the city as the player has it, and the bare houses */
const ground = new Ground(), bare = new Ground(), city = new Map<string, Chunk>(), street = (x: number, z: number) => ground.height(x, z);
beforeAll(() => {
  const wanted = new Set(ROOFS.flatMap(({ x, z }) => [-30, 0, 30].flatMap((a) => [-30, 0, 30].map((b) => keyOf(chunkOf(x + a), chunkOf(z + b))))));
  for (const k of wanted) if (chunks[k]) { const data = new Uint8Array(gunzipSync(readFileSync(DIR + chunks[k]))).buffer, c = readCity(data.slice(0), placesIn); city.set(k, c); ground.add(c); bare.add(readCity(data, () => ({ solids: [], things: [] }))); }
});
/** Height of the picture of the roofs over a place, and the kind of the house. */
function drawn(x: number, z: number): { y: number; kind: number } | null {
  let best: { y: number; kind: number } | null = null;
  for (const c of city.values()) {
    const { pos, idx, n, b, kind } = c.city!.a, u = (x - (c.cx + 0.5) * CHUNK) * WIDE, v = (z - (c.cz + 0.5) * CHUNK) * WIDE; if (Math.abs(u) > CHUNK * WIDE || Math.abs(v) > CHUNK * WIDE) continue;
    for (let t = 0; t < idx.length; t += 3) {
      const i = idx[t] * 3, j = idx[t + 1] * 3, k = idx[t + 2] * 3; if (n[i + 1] < 20) continue;
      const d = (pos[j + 2] - pos[k + 2]) * (pos[i] - pos[k]) + (pos[k] - pos[j]) * (pos[i + 2] - pos[k + 2]); if (!d) continue;
      const p = ((pos[j + 2] - pos[k + 2]) * (u - pos[k]) + (pos[k] - pos[j]) * (v - pos[k + 2])) / d, q = ((pos[k + 2] - pos[i + 2]) * (u - pos[k]) + (pos[i] - pos[k]) * (v - pos[k + 2])) / d; if (p < 0 || q < 0 || p + q > 1) continue;
      const y = (p * pos[i + 1] + q * pos[j + 1] + (1 - p - q) * pos[k + 1]) / WIDE; if (!best || y > best.y) best = { y, kind: kind[b[idx[t]]] };
    }
  }
  return best;
}
const each = ROOFS.map((r) => [r.id, r] as const);

describe('the parties on the roofs', () => {
  it('are spread over the city', () => {
    expect(new Set(ROOFS.map((r) => r.id)).size).toBe(10); for (const a of ROOFS) { expect(a.id).toMatch(/^[a-z0-9-]{2,32}$/); for (const b of ROOFS) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(250); }
  });
  it.each(each)('%s lies whole on one flat roof high over the street, with nothing above it', (_, r) => {
    for (const [u, v] of [[0, 0], ...OUTLINE, [0, 7], [7, 0], [-7, 0], [0, -7]]) {
      const { x, z } = onRoof(r, u, v), at = drawn(x, z); expect(at?.y, `${u} ${v}`).toBeCloseTo(r.y, 1); expect(at!.kind).toBeLessThanOrEqual(KIND.commerce);
      let under = false; bare.near(x, z, 0.3, (s: Solid) => { expect(s.top).toBeLessThan(r.y + 0.15); if (Math.abs(s.top - r.y) < 0.03) under = true; }); expect(under, 'something to stand on').toBe(true);
    }
    expect(r.y - street(r.foot.x, r.foot.z)!).toBeGreaterThan(18);
  });
  it.each(each)('%s disturbs no calm place, neither above nor below', (_, r) => {
    for (const { x, z } of [r, r.foot]) { expect(calm(x, z)).toBe(false); expect(toStill(x, z)).toBeGreaterThan(40); expect(Math.hypot(Math.max(MEMORIAL.x0 - x, 0, x - MEMORIAL.x1), Math.max(MEMORIAL.z0 - z, 0, z - MEMORIAL.z1))).toBeGreaterThan(180); }
  });
  const walk = (from: { x: number; y: number; z: number }, x: number, z: number, seconds: number, jump = false) => { const m = createMover(from.x, from.y, from.z); for (let i = 0; i < seconds / STEP_SECONDS; i++) { const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz) || 1; move(m, { x: dx / d, z: dz / d, run: true, jump: jump && i % 60 === 0 }, ground); } return m; };
  it.each(each)('%s: both ends of the lift are free and known, and one can walk away from each', (_, r) => {
    const top = upstairs(r), low = { ...r.foot, y: street(r.foot.x, r.foot.z)! };
    for (const at of [top, low]) { let free = true; ground.near(at.x, at.z, BODY.radius + 0.1, (s) => { if (s.top > at.y + BODY.step && s.base < at.y + BODY.height) free = false; }); expect(free).toBe(true); }
    expect(liftAt(low.x, low.y, low.z, street)).toEqual({ roof: r, up: true }); expect(liftAt(top.x, top.y, top.z, street)).toEqual({ roof: r, up: false });
    expect(liftAt(low.x, r.y, low.z, street)).toBeNull(); expect(liftAt(r.x, r.y + DECK.high, r.z, street)).toBeNull();
    const m = walk(top, r.x, r.z, 3); expect(Math.hypot(m.x - r.x, m.z - r.z)).toBeLessThan(0.5); expect(m.y).toBeCloseTo(r.y + DECK.high, 3);
    const out = onRoof({ ...r.foot, turn: r.turn }, 0, 2.2), n = walk(low, out.x, out.z, 3); expect(Math.hypot(n.x - out.x, n.z - out.z)).toBeLessThan(0.6);
  });
  it.each(each)('%s: nobody falls through the deck or slips through its rail, whichever way they run', (_, r) => {
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, m = walk({ x: r.x, y: r.y + DECK.high, z: r.z }, r.x + Math.sin(a) * 40, r.z + Math.cos(a) * 40, 4); expect(m.y).toBeCloseTo(r.y + DECK.high, 3); expect(Math.hypot(m.x - r.x, m.z - r.z)).toBeLessThan(9); }
  });
});

describe('who dances there', () => {
  it('are the same for everybody, stand on the deck with room around them, and only do what their figure can', () => {
    for (const r of ROOFS) {
      const all = guestsOf(r, 36, CAST.length); expect(all).toHaveLength(36); expect(guestsOf(r, 8, 4).map((p) => [p.px, p.pz])).toEqual(all.slice(0, 8).map((p) => [p.px, p.pz]));
      all.forEach((p, i) => {
        const dx = p.px - r.x, dz = p.pz - r.z, s = Math.sin(r.turn), c = Math.cos(r.turn), u = c * dx - s * dz, v = s * dx + c * dz; expect(Math.max(Math.abs(u), Math.abs(v))).toBeLessThan(DECK.half - 0.4); expect(p.y).toBe(r.y + DECK.high);
        for (const [a, b, w, d] of Object.values(ON_DECK)) expect(Math.abs(u - a) > w || Math.abs(v - b) > d, `${i}`).toBe(true);
        for (const q of all.slice(i + 1)) expect(Math.hypot(p.px - q.px, p.pz - q.pz)).toBeGreaterThan(0.6);
      });
      const top = upstairs(r); for (const p of all) expect(Math.hypot(p.px - top.x, p.pz - top.z)).toBeGreaterThan(0.75);
    }
    // and whoever plays the story gets to the main switch
    for (const p of guestsOf(SWITCH.roof, 36, CAST.length)) expect(Math.hypot(p.px - SWITCH.x, p.pz - SWITCH.z)).toBeGreaterThan(2.4);
  });
  it('do it by the time alone, and make room for the player', () => {
    const [r] = ROOFS, a = guestsOf(r, 36, 23), b = guestsOf(r, 36, 23), seen = new Set<string>();
    for (let t = 0; t < 200; t += 0.37) party(a, t, 0, 0, 0);
    party(a, 777.7, 0, 0, 0); party(b, 777.7, 0, 0, 0); expect(a).toEqual(b);
    for (let t = 0; t < 120; t += 1.3) { party(a, t, 0, 0, 0); for (const p of a) { seen.add(p.clip); for (const [clip, at] of [[p.clip, p.at], [p.from, p.fromAt]] as const) { expect(at).toBeGreaterThanOrEqual(0); expect(at).toBeLessThanOrEqual(MOVES[CAST[p.avatar].sex][clip].seconds); } } }
    for (const c of ['dance', 'clap', 'laugh', 'drink']) expect(seen).toContain(c);
    const p = a[4]; party(a, 5, p.px + 0.1, p.y, p.pz); expect(Math.hypot(p.x - p.px - 0.1, p.z - p.pz)).toBeCloseTo(0.7, 5);
  });
});

describe('what is heard and seen of it', () => {
  it('the loop is neither silent nor cut off, has no crack at its seam, and fits the hour of the city', () => {
    const w = groove(); expect(w.length / 22050).toBeCloseTo((BEATS * 60) / BPM, 3); expect(HOUR % (w.length / 22050)).toBe(0);
    let most = 0, sum = 0; for (const v of w) { most = Math.max(most, Math.abs(v)); sum += v * v; } expect(most).toBeLessThan(1); expect(most).toBeGreaterThan(0.4); expect(Math.sqrt(sum / w.length)).toBeGreaterThan(0.08); expect(Math.abs(w[0] - w[w.length - 1])).toBeLessThan(0.2);
  });
  it('is loud on the deck, dull in the street and gone far away', () => {
    const [r] = ROOFS, on = heard(r.x, r.y, r.z)!, low = heard(r.foot.x, 1, r.foot.z)!; expect(on).toMatchObject({ roof: r, level: 1, open: 1, there: true }); expect(low.there).toBe(false); expect(low.level).toBeLessThan(0.5); expect(low.level).toBeGreaterThan(0.05); expect(low.open).toBeLessThan(0.1); expect(heard(r.x + 100, r.y, r.z)).toBeNull();
  });
  it('is one shape for all of them, small enough for a weak device', () => {
    for (const [g, most] of [[deckShape(false), 9000], [deckShape(true), 16_000], [footShape(), 600], [lightShape(8, 9), 3000]] as const) { expect(g.attributes.position.count).toBeLessThan(most); for (const v of g.attributes.position.array) if (!Number.isFinite(v)) throw new Error('no number'); }
  });
});
