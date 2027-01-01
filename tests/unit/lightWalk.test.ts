import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sanitizeGuide } from '@/store/guide';
import { translate } from '@/i18n';
import { DISTRICTS, explored, joinWalk, middleOf, packWalk, parseWalk, PREVIEW, readWalk, TILES, within } from '@/world/city/life';
import { toStill } from '@/world/city/format';
import { AFTER, LifeField, SWIFT } from '@/world/view/city/LifeField';
import { GROWS, LightWalk } from '@/world/view/LightWalk';
import type { WorldSession } from '@/world/WorldSession';

vi.mock('@/game/audio/AudioManager', () => ({ audio: { play: vi.fn() } }));
const [D] = DISTRICTS, N = TILES[D.id].length, all = (on: boolean) => Array.from({ length: N }, () => on), dark = () => { const f = new LifeField(); for (const d of DISTRICTS) f.set(d.id, PREVIEW[0], true, {}); return f; }, run = (f: LifeField, seconds: number) => { for (let t = 0; t < seconds; t += 0.05) f.update(0.05); };

describe('where somebody has been', () => {
  it('fits into a save that has room for 12,000 letters, for this district and for ten of that size', () => { const { length } = packWalk(all(true)); expect(N).toBeGreaterThan(900); expect(length).toBeLessThan(260); expect(length * 10).toBeLessThan(2600); });
  it('comes out of the save as it went in', () => { const on = all(false).map((_, i) => i % 7 === 0 || i === N - 1); expect(readWalk(D.id, packWalk(on))).toEqual(on); expect(packWalk(all(false))).toBe(''); });
  it('believes nothing that is not whole', () => {
    for (const v of [null, 3, 'x', [], { [D.id]: 5 }, { [D.id]: 'kurz' }, { [D.id]: '!'.repeat(packWalk(all(true)).length) }, { mitte: packWalk(all(true)) }, { __proto__: { [D.id]: packWalk(all(true)) } }]) expect(parseWalk(v)).toEqual({});
    expect(sanitizeGuide({}).walked).toEqual({}); const good = { [D.id]: packWalk(all(true)) }; expect(sanitizeGuide({ walked: good }).walked).toEqual(good);
  });
  it('is joined from two devices: what one of them has seen is light', () => {
    const a = all(false), b = all(false); a[3] = b[70] = true; const one = { [D.id]: packWalk(a) }, two = { [D.id]: packWalk(b) }, both = readWalk(D.id, joinWalk(one, two)[D.id]); expect(both.flatMap((on, i) => (on ? [i] : []))).toEqual([3, 70]); expect(joinWalk({}, two)).toEqual(two);
  });
  it('is the whole district with nine tenths of it, and nobody has to go where it is quiet', () => { expect(explored(all(false))).toBe(0); expect(explored(all(true).map((_, i) => i < N * 0.91))).toBe(1); for (const k of TILES[D.id]) { const [x, z] = middleOf(k); expect(within(D, x, z)).toBeGreaterThan(0); expect(toStill(x, z)).toBeGreaterThan(0); } });
});

describe('the light around whoever walks', () => {
  it('comes a moment after the pattern, stays, and leaves the rest dark', () => {
    const f = dark(), { x, z } = D.heart; expect(f.at(x, z, 'haus')).toBe(0); expect(f.walk(x, z, 26, 17)).toBeGreaterThan(8); expect(f.walk(x, z, 26, 17)).toBe(0);
    run(f, AFTER * 0.8); expect(f.at(x, z, 'haus')).toBe(0); run(f, SWIFT + 3); expect(f.at(x, z, 'haus')).toBe(1); expect(f.at(x, z, 'strom')).toBe(1); expect(f.at(x + 80, z, 'haus')).toBe(0); expect(f.walked(x, z)).toBe(true); expect(f.walked(x + 80, z)).toBe(false);
    // what somebody has to repair there is still broken
    expect(f.at(x, z, 'haus', true)).toBe(0);
    const again = dark(); again.recall(f.walks, false); expect(again.at(x, z, 'haus')).toBe(1); expect(again.explored(D.id)).toBeCloseTo(f.explored(D.id), 5); again.recall(f.walks, true); expect(again.at(x, z, 'haus')).toBe(0); again.recall({}, false); expect(again.explored(D.id)).toBe(0);
  });
  it('lies further back in front of whoever runs than beside them', () => { const f = dark(), { x, z } = D.heart; f.walk(x, z, 30, 17, 1, 0); expect(f.walked(x - 24, z)).toBe(true); expect(f.walked(x + 24, z)).toBe(false); });
  it('says which part has changed, so that only that is painted', () => { const f = dark(), { x, z } = D.heart; f.taken(); f.walk(x, z, 20, 17); run(f, 1.5); const b = f.taken()!; expect(b.x1 - b.x0).toBeLessThan(80); expect(b.x0).toBeLessThan(x); expect(b.x1).toBeGreaterThan(x); expect(f.taken()).toBeNull(); });
  it('fills the rest by itself', () => { const f = dark(); f.fill(D.id); run(f, 14); expect(f.explored(D.id)).toBe(1); for (const s of D.spots) expect(f.at(s.x, s.z, s.cat)).toBe(1); });
});

describe('the wave', () => {
  const said = { keep: vi.fn(), wave: vi.fn(), show: vi.fn(), whole: vi.fn() };
  function city(at: { x: number; z: number }) {
    const field = dark(), did: string[] = [], mover = { x: at.x, y: 0, z: at.z, vx: 0, vz: 0, heading: 0 }, touched: number[] = [];
    const s = { mover, dials: null, camera: { shake: 0 }, ground: { height: () => 0 }, view: { districts: field, celebrate: () => did.push('feuerwerk'), revival: { wake: () => did.push('schlag'), show: (id: string) => did.push(id), shine: () => did.push('strahlen'), trail: { set: () => undefined, touch: (x: number) => touched.push(x) } } } } as unknown as WorldSession, w = new LightWalk(s, said);
    const go = (metres: number, turn: number, v = 5) => { mover.vx = Math.cos(turn) * v; mover.vz = Math.sin(turn) * v; for (let l = 0; l < metres; l += v / 60) { mover.x += mover.vx / 60; mover.z += mover.vz / 60; w.update(1 / 60, mover.x, mover.z); field.update(1 / 60); } }, wait = (t: number) => { for (let i = 0; i < t * 60; i++) { w.update(1 / 60, mover.x, mover.z); field.update(1 / 60); } };
    return { field, w, did, mover, touched, go, wait, level: () => (said.wave.mock.lastCall?.[0] as { level: number }).level };
  }
  beforeEach(() => { for (const f of Object.values(said)) f.mockClear(); });
  it('gets larger the further somebody comes in one go, and small again when they stop', () => {
    const c = city({ x: D.heart.x - 200, z: D.heart.z + 30 }), levels = GROWS.map((m, i) => { c.go((GROWS[i + 1] ?? m + 20) - m - (i ? 0 : 3), 0); return c.level(); }); expect(levels[0]).toBe(1); expect(Math.max(...levels)).toBe(5); expect([...levels].sort()).toEqual(levels); expect(levels[2]).toBe(3); expect(c.did).toContain('strahlen'); expect(c.did).toContain('feuerwerk'); c.wait(12); expect(c.level()).toBe(0);
  });
  it('does not grow for whoever runs to and fro at one place', () => { const c = city({ x: D.heart.x - 100, z: D.heart.z + 60 }); for (let i = 0; i < 14; i++) c.go(9, (i % 2) * Math.PI); expect(c.level()).toBeLessThan(3); });
  it('leaves no gap for whoever drives fast, and nothing where somebody has only jumped', () => {
    const c = city({ x: D.heart.x - 180, z: D.heart.z + 40 }); c.go(300, 0, 45); for (let x = -160; x < 100; x += 10) expect(c.field.walked(D.heart.x + x, D.heart.z + 40)).toBe(true);
    const j = city({ x: D.heart.x - 150, z: D.heart.z }); j.go(4, 0); j.mover.x += 280; j.go(4, 0); expect(j.field.walked(D.heart.x, D.heart.z)).toBe(false);
  });
  it('brings a show back once for whoever comes there', () => { const p = D.shows[0], c = city({ x: p.x - 60, z: p.z }); c.go(60, 0); expect(said.show.mock.calls.filter(([s]) => s.id === p.id)).toEqual([[p, true]]); expect(c.did).toContain(p.id); });
  it.each(DISTRICTS.flatMap((d) => d.shows).map((p) => [p.id, p] as const))('greets whoever comes to %s once, and only when its light is on', (_, p) => {
    for (const v of [3, 6, 20]) for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.3, c = city({ x: p.x - Math.cos(a) * 60, z: p.z - Math.sin(a) * 60 }), from = said.show.mock.calls.length, lit: boolean[] = [];
      for (let m = 0; m < 58; m++) { c.go(1, a, v); const n = said.show.mock.calls.slice(from).filter(([s]) => s.id === p.id).length; while (lit.length < n) lit.push(c.field.walked(p.x, p.z)); }
      expect({ v, i, lit, first: said.show.mock.calls.slice(from).filter(([s]) => s.id === p.id).map(([, first]) => first as boolean) }).toEqual({ v, i, lit: [true], first: [true] });
    }
  });
  it('celebrates the whole district once, and saves it', () => {
    const c = city({ x: D.heart.x - 220, z: D.heart.z - 220 }); for (let z = -220; z <= 220; z += 34) { c.mover.z = D.heart.z + z; c.go(440, (((z + 220) / 34) % 2) * Math.PI, 30); } expect(said.whole).toHaveBeenCalledTimes(1); expect(c.field.explored(D.id)).toBe(1); c.w.dispose(); expect(explored(readWalk(D.id, (said.keep.mock.lastCall![0] as Record<string, string>)[D.id]))).toBe(1);
  });
  it('is only there in a district, near the ground, and not in a film', () => {
    const far = city({ x: D.x - 900, z: D.z }); far.go(40, 0); expect(far.touched).toHaveLength(0); const c = city({ x: D.heart.x - 100, z: D.heart.z }); c.w.off = true; c.go(20, 0); expect(c.touched).toHaveLength(0); c.w.off = false; c.mover.y = 90; c.go(20, 0); expect(c.touched).toHaveLength(0); c.mover.y = 12; c.go(20, 0); expect(c.touched.length).toBeGreaterThan(4);
  });
  it('keeps what is not saved yet when a save comes from another device, but not when somebody puts it out', () => {
    const c = city({ x: D.heart.x - 100, z: D.heart.z }), on = all(false); on[0] = true; c.go(10, 0); c.w.recall({ [D.id]: packWalk(on) }, false); expect(c.field.walked(D.heart.x - 95, D.heart.z)).toBe(true); expect(c.field.walked(...middleOf(TILES[D.id][0]))).toBe(true); c.w.recall({}, false); expect(c.field.explored(D.id)).toBe(0);
  });
});

it('has English words for the shows', () => { for (const s of D.shows) expect(translate(s.title, 'en'), s.title).not.toBe(s.title); });
it('stands where nobody wants quiet', () => { for (const s of D.shows) expect(toStill(s.x, s.z), s.id).toBeGreaterThan(s.r + 20); });
