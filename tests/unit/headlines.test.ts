import { describe, expect, it } from 'vitest';
import { AIR, type Deed, Newsroom, REST, STALE, STORIES } from '@/world/guide/headlines';
import { LAWS } from '@/world/guide/vote';

const all = Object.entries(STORIES).flatMap(([deed, list]) => list.map(([head, more]) => ({ deed, head, more })));
describe('breaking news', () => {
  it('every headline fits on a wall: three short lines, and one sentence or two below', () => {
    for (const { head, more } of all) { const lines = head.split('|'); expect(lines, head).toHaveLength(3); for (const l of lines) { expect(l.length, l).toBeLessThanOrEqual(15); expect(l).toBe(l.toUpperCase()); } expect(more.length, more).toBeLessThanOrEqual(95); expect(more).toMatch(/[.]$/); expect(more, 'nobody is quoted').not.toMatch(/[„“"»«]/); }
    expect(new Set(all.map((s) => s.head)).size).toBe(all.length); expect(new Set(all.map((s) => s.more)).size).toBe(all.length);
  });
  it('something large comes at once, and waits while a film is on or the walls have just reported', () => {
    const d = new Newsroom(); expect(d.air(0, true)).toBeNull(); d.report('won', 1, 'Bebelplatz'); expect(d.air(1, false)).toBeNull(); expect(d.air(9, true)).toMatchObject({ deed: 'won', head: STORIES.won[0][0], place: 'Bebelplatz' }); expect(d.air(9.1, true)).toBeNull();
    d.report('job', 12, 'Berlin'); expect(d.air(13, true)).toBeNull(); expect(d.air(9 + AIR + REST.large - 0.1, true)).toBeNull(); expect(d.air(9 + AIR + REST.large, true)?.deed).toBe('job');
    // the newest of two is the one that is told
    d.report('pig', 50, 'Berlin'); d.report('lost', 51, 'Berlin'); expect(d.air(100, true)?.deed).toBe('lost'); expect(d.air(200, true)).toBeNull();
    d.report('won', 300, ''); expect(d.air(300 + STALE + 1, true), 'nobody wants to read yesterday\'s news').toBeNull();
  });
  it('it tells another story each time', () => { const d = new Newsroom(), heads = STORIES.won.map((_, i) => { d.report('won', i * 100, ''); return d.air(i * 100, true)!.head; }); expect(new Set(heads).size).toBe(STORIES.won.length); d.report('won', 1000, ''); expect(d.air(1000, true)!.head).toBe(heads[0]); });
  it('a trifle never pushes anything aside, and the same one is no news for ten minutes', () => {
    const d = new Newsroom(); d.report('won', 0, ''); d.report('wave', 0, ''); expect(d.air(0, true)?.deed).toBe('won'); d.report('wave', AIR + 50, ''); expect(d.air(AIR + 60, true)).toBeNull();
    const t = AIR + REST.small; d.report('wave', t, ''); expect(d.air(t, true)?.deed).toBe('wave'); d.report('wave', t + AIR + REST.small, ''); expect(d.air(t + AIR + REST.small, true)).toBeNull(); d.report('bench', t + AIR + REST.small, ''); expect(d.air(t + AIR + REST.small, true)?.deed).toBe('bench'); d.report('wave', t + REST.same, ''); expect(d.air(t + REST.same, true)?.deed).toBe('wave');
  });
  it('after a vote it says what holds now, unless nothing does', () => { const at = (deed: Deed) => { const d = new Newsroom(); d.report(deed, 0, '', LAWS[0]); return d.air(0, true)!.more; }; expect(at('yes')).toBe(LAWS[0].holds); expect(at('half')).toBe(LAWS[0].holds); expect(at('no')).toBe(STORIES.no[0][1]); });
});
