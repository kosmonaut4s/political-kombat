import { describe, expect, it } from 'vitest';
import { BACK, DOOR, ENOUGH, FINE, FRONT, FURNITURE, Hours, lineAt, type News, PEOPLE, placeAt, SECONDS, type Thing, THINGS, VERDICTS, verdictOf, type Visitor, WISHES } from '@/world/guide/hours';
import { quiet } from '@/world/people/routes';
import { Rng } from '@/utils/random';

const dice = (n: number) => { const r = new Rng(n); return () => r.next(); };
/** What somebody does about the one at the desk: gives them something, sends them on, or waits. */
type Play = (who: Visitor, h: Hours) => Thing | 'send' | null;
/** Spends a whole hour in steps of a picture. */
function spent(seed: number, play: Play, step = 1 / 60) {
  const h = new Hours(dice(seed)), news: News[] = []; h.on = (e) => { news.push(e); }; let time = 0;
  while (h.phase !== 'end' && time < 300) { h.update(step); time += step; if (h.open) { const what = play(h.who!, h); if (what === 'send') h.send(); else if (what) h.give(what); } }
  return { h, news, time, phases: news.flatMap((e) => ('phase' in e ? [e.phase] : [])) };
}
/** Listens to the end, thinks for a moment and helps. */
const kind: Play = (who, h) => (h.at > who.long + 1.5 ? who.wish.needs : null), hasty: Play = (who) => (who.back ? null : 'send');

describe('the consultation hour', () => {
  it('ten people come, every thing is needed, three only want to talk, and nobody needs the same as the one before', () => {
    for (let s = 1; s < 60; s++) { const { people } = new Hours(dice(s)), needs = people.map((p) => p.wish.needs); expect(people).toHaveLength(PEOPLE); expect(new Set(people.map((p) => p.wish)).size).toBe(PEOPLE); for (const k of THINGS) expect(needs).toContain(k); expect(needs.filter((k) => !k)).toHaveLength(3); expect(needs[0]).not.toBeNull(); for (let i = 1; i < PEOPLE; i++) expect(needs[i], `${s}/${i}`).not.toBe(needs[i - 1]); }
  });
  it('whoever listens to everybody has helped all ten, with time to spare', () => {
    for (let s = 1; s < 20; s++) { const { h, phases, time } = spent(s, kind); expect(h.done, String(s)).toBe(PEOPLE); expect(h.won).toBe(true); expect(h.count('heard')).toBe(3); expect(phases).toEqual(['serve', 'end']); expect(h.left).toBeGreaterThan(40); expect(h.left).toBeLessThan(110); expect(time).toBeLessThan(SECONDS); }
  });
  it('sending on is quickest, and then all ten are back and room 12 is closed', () => {
    const { h, phases, news } = spent(4, hasty); expect(phases).toEqual(['serve', 'back', 'serve', 'end']); expect(news.filter((e) => 'sent' in e)).toHaveLength(PEOPLE); expect(h.people.every((p) => p.back)).toBe(true); expect(h.send()).toBe(false);
    // the three who only want to talk are content with that the second time as well, until somebody stands there who needs something
    expect(h.won).toBe(false); expect(h.left).toBe(0); expect(h.done).toBeLessThan(4);
    const late = spent(4, (who, now) => (who.back ? kind(who, now) : 'send')).h; expect(late.done).toBe(PEOPLE); expect(late.won).toBe(true); expect(late.people[0].say).toEqual([BACK[0], late.people[0].wish.say[2]]);
  });
  it('the wrong thing costs ten seconds and the person stays; guessing does not get far', () => {
    const h = new Hours(dice(7)); while (!h.open) h.update(0.05); const who = h.who!, { left } = h, wrong = THINGS.find((k) => k !== who.wish.needs)!; expect(h.give(wrong)).toBe(false); expect(h.left).toBeCloseTo(left - FINE); expect(h.who).toBe(who); expect(h.word?.mark).toBe('wrong'); expect(h.give(who.wish.needs!)).toBe(true); expect(who).toMatchObject({ mark: 'solved', wrong: 1 }); expect(h.open).toBe(false); expect(h.give(wrong)).toBe(false);
    const wins = Array.from({ length: 30 }, (_, s) => { let n = s; return spent(s + 1, () => THINGS[n++ % 6]).h.won; }); expect(wins.filter(Boolean).length).toBeLessThan(10);
  });
  it('nothing counts before somebody stands at the desk, and nothing after the end', () => {
    const h = new Hours(dice(3)); expect(h.open).toBe(false); expect(h.send()).toBe(false); expect(h.give('duck')).toBe(false); h.update(3.5); expect(h.phase).toBe('serve'); expect(h.left).toBe(SECONDS); expect(h.give('duck')).toBe(false); h.update(SECONDS); expect(h.phase).toBe('end'); expect(h.send()).toBe(false); h.update(1); expect(h.left).toBe(0); expect(h.line).toHaveLength(PEOPLE);
  });
  it('has room on the square: nobody stands in anything or in anybody, and no memorial or church is near', () => {
    const at = [...Array.from({ length: PEOPLE }, (_, i) => lineAt(i)), FRONT, DOOR]; for (const a of at) for (const b of at) if (a !== b) expect(Math.hypot(a.side - b.side, a.ahead - b.ahead)).toBeGreaterThan(0.6);
    for (const a of at) { const p = placeAt(a.side, a.ahead); expect(quiet(p.x, p.z, 9)).toBe(false); } expect(placeAt(0, 5).z).toBeLessThan(594); expect(placeAt(2, 0).x).toBeLessThan(921);
    const [desk] = FURNITURE(0), xs = desk.ring.filter((_, i) => i % 2 === 0), zs = desk.ring.filter((_, i) => i % 2); expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(2.02); expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(0.96);
  });
  it('has something to say about every end, and what somebody tells can be read', () => {
    expect([0, ENOUGH - 1, ENOUGH, PEOPLE].map(verdictOf)).toEqual(VERDICTS.map(([, says]) => says)); for (const w of WISHES) { expect(w.say).toHaveLength(3); expect(w.say.join(' ').length, w.say[0]).toBeLessThan(150); } for (const k of THINGS) expect(WISHES.filter((w) => w.needs === k)).toHaveLength(2);
  });
});
