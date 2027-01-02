import { describe, expect, it } from 'vitest';
import { AREAS, DOOR, idOf, Passage, postOf, pushed, ROUND, SPEED, toLocal, toWorld, WALKERS, walkerAt, wingAt } from '@/world/guide/door';

const QUARTER = Math.PI / 2, gap = (a: number, wing: number) => { const d = (((a - wing) % QUARTER) + QUARTER) % QUARTER; return Math.min(d, QUARTER - d); };

describe('the revolving door', () => {
  it('turns once in its time, and its place is one in the world', () => {
    expect(wingAt(0)).toBe(0); expect(wingAt(ROUND / 2)).toBeCloseTo(Math.PI); expect(wingAt(ROUND * 7 + 3)).toBeCloseTo(QUARTER);
    const [x, z] = toWorld(0, 5); expect(x).toBeCloseTo(DOOR.x - 5); expect(z).toBeCloseTo(DOOR.z); const [u, v] = toLocal(x, z); expect(u).toBeCloseTo(0); expect(v).toBeCloseTo(5);
  });

  it('never lets anybody through a wing', () => {
    for (let wing = 0; wing < 7; wing += 0.31) for (let a = 0; a < 6.28; a += 0.17) for (const r of [0, 0.4, 1, 2, 3, 3.45]) {
      const at: [number, number] = [r * Math.sin(a), r * Math.cos(a)], to = pushed(...at, wing) ?? at, far = Math.hypot(...to);
      expect(far).toBeGreaterThan(0.97); expect(far * Math.sin(gap(Math.atan2(...to), wing))).toBeGreaterThan(0.45);
    }
    expect(pushed(0, 3.6, 0)).toBeNull();
  });

  it('takes along whoever stands in it and lets them out on the other side with a new title', () => {
    const way = new Passage(3); const said: string[] = []; let u = 0, v = 3.3, t = 0.9;
    for (let i = 0; i < 60 * ROUND && said.length < 2; i++) { t += 1 / 60; [u, v] = pushed(u, v, wingAt(t)) ?? [u, v]; if (v < -1.5 && Math.abs(u) < 1.2) v -= 0.05; const s = way.update(u, v); if (s) said.push(s); }
    expect(said).toEqual(['in', 'new']); expect(way.post).toEqual({ side: 1, area: 3 });
    // and back: the same again, from the other side
    expect(way.update(0, -3)).toBe('in'); expect(way.left(0, -3)).toBeGreaterThan(4); expect(way.left(0, -3)).toBeLessThan(ROUND / 2); expect(way.update(0, 4)).toBe('new'); expect(way.post).toEqual({ side: 0, area: 3 });
    // whoever turns back has gained nothing, and the next time it is about something else
    expect(way.update(0, 3)).toBe('in'); expect(way.update(0, 4)).toBe('same'); expect(way.post).toEqual({ side: 0, area: 4 });
  });

  it('writes titles that can be read again, and nothing else', () => {
    AREAS.forEach((_, area) => { for (const side of [0, 1] as const) expect(postOf(idOf({ side, area }))).toEqual({ side, area }); });
    for (const id of ['', 'tuer-2-1', 'tuer-0-10', 'tuer-0-x', 'titel-ausschuss', 'xtuer-0-1']) expect(postOf(id)).toBeNull();
  });

  it('has people in it who walk on without a jump, never through a wing, the glass or each other', () => {
    let close = Infinity;
    for (let t = 0; t < ROUND * 8; t += 0.1) {
      const all = Array.from({ length: WALKERS }, (_, i) => walkerAt(i, t));
      all.forEach((w, i) => {
        const r = Math.hypot(w.u, w.v), a = Math.atan2(w.u, w.v), next = walkerAt(i, t + 0.1), step = Math.hypot(next.u - w.u, next.v - w.v);
        expect(step, `${i} at ${t}`).toBeLessThan(0.28); if (r < DOOR.r) { expect(r * Math.sin(gap(a, wingAt(t))), `${i} wing at ${t}`).toBeGreaterThan(0.45); expect(w.post === null).toBe(true); }
        if (r > 3.05 && r < 3.95) expect(Math.min(Math.abs(a), Math.PI - Math.abs(a)), `${i} glass at ${t}`).toBeLessThan(DOOR.half - 0.1);
        for (const o of all.slice(i + 1)) close = Math.min(close, Math.hypot(o.u - w.u, o.v - w.v));
      });
    }
    expect(close).toBeGreaterThan(1.2);
  });

  it('gives each of them the other office whenever they come out', () => {
    for (let i = 0; i < WALKERS; i++) { const seen: string[] = []; for (let t = 0; t < ROUND * 12; t += 0.25) { const { post } = walkerAt(i, t), id = post && idOf(post); if (id && seen.at(-1) !== id) seen.push(id); } expect(seen.length).toBeGreaterThan(4); seen.slice(1).forEach((id, k) => expect(postOf(id)!.side).not.toBe(postOf(seen[k])!.side)); }
    expect(SPEED * ROUND).toBeCloseTo(Math.PI * 2);
  });
});
