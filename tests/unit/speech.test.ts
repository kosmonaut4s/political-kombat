import { describe, expect, it } from 'vitest';
import { ASIDE, BAR, BEAT, Duel, EXACT, FILLERS, GAP, NEAR, type Phase, PLACE, placeAt, QUESTIONS, SEATS, VERDICTS, verdictOf } from '@/world/guide/speech';
import { TRACKS } from '@/game/audio/tracks';
import { DISTRICTS } from '@/world/city/life';
import { REICHSTAG_PLAN } from '@/world/city/places';
import { Rng } from '@/utils/random';

const dice = (n: number) => { const r = new Rng(n); return () => r.next(); };
/** Plays a whole duel in steps of a picture; `how` says for every piece how many seconds too late it is caught, or null for not at all. */
function played(seed: number, how: (fact: boolean, n: number) => number | null, step = 1 / 60) {
  const d = new Duel(dice(seed)), phases: Phase[] = []; d.on = (e) => { if ('phase' in e) phases.push(e.phase); }; let n = 0, time = 0; const due = new Map(d.turns.flatMap((t) => t.all.map((p) => [p, how(p.fact, n++)] as const)));
  while (d.phase !== 'end' && time < 200) { d.update(step); time += step; if (d.phase === 'speak') for (const p of d.now.all) { const late = due.get(p); if (!p.mark && late !== null && late !== undefined && d.t >= p.at + late) d.press(p.lane); } }
  return { d, phases, time };
}

describe('the duel of phrases', () => {
  it('whoever catches every empty phrase on the beat wins, and has said nothing at all', () => {
    for (let s = 1; s < 12; s++) {
      const { d, phases, time } = played(s, (fact) => (fact ? null : 0)); expect(d.won, String(s)).toBe(true); expect(d.content).toBe(0); expect(d.mine).toBe(100); expect(phases).toEqual([...Array(3).fill(['ask', 'speak', 'claps', 'rival']).flat(), 'end']); expect(time).toBeLessThan(75);
      for (const [i, said] of d.said.entries()) { expect(said.filter((w) => w.mark !== 'filler').map((w) => w.text)).toEqual(d.turns[i].q.parts); expect(said.filter((w) => w.mark === 'filler')).toHaveLength(2); }
    }
  });
  it('whoever is always a little late still wins mostly, but whoever says nothing or something loses', () => {
    const late = Array.from({ length: 40 }, (_, s) => played(s + 1, (fact) => (fact ? null : EXACT + 0.03)).d), none = played(3, () => null).d, facts = played(3, (fact) => (fact ? 0 : null)).d, all = played(3, () => 0).d;
    expect(late.filter((d) => d.won).length).toBeGreaterThan(30); expect(late[0].said.flat().some((w) => w.mark === 'filler')).toBe(false);
    expect(none.won).toBe(false); expect(none.said[0].map((w) => w.text)).toEqual(Array(6).fill(GAP)); expect(facts.won).toBe(false); expect(facts.content).toBe(100);
    // hammering on everything is no way either
    expect(all.won).toBe(false); expect(all.said.flat().filter((w) => w.mark === 'said')).toHaveLength(6);
  });
  it('pressing where nothing is costs applause, and a piece only counts once and only in its lane', () => {
    const d = new Duel(dice(5)); d.press(0); while (d.phase !== 'speak') d.update(0.05); const [p] = d.now.all; expect(d.press(p.lane)).toBeNull(); d.t = p.at; expect(d.press((p.lane + 1) % 3)).toBeNull(); expect(d.press(p.lane, NEAR - 0.01)).toBe(p); expect(p.mark).toBe('good'); expect(d.press(p.lane)).toBeNull(); expect(d.mine).toBe(2);
  });
  it('every turn has room to read, facts never come first or together, and no lane comes twice running', () => {
    for (let s = 1; s < 60; s++) for (const { all, fly, q } of new Duel(dice(s)).turns) {
      expect(all).toHaveLength(8); expect(all[0].fact).toBe(false); expect(all.filter((p) => p.fact).map((p) => p.text)).toEqual(q.facts); expect(all[0].at - fly).toBeGreaterThan(0.5);
      for (let i = 1; i < 8; i++) { expect(all[i].at - all[i - 1].at).toBeGreaterThan(2 * NEAR); expect(all[i].lane).not.toBe(all[i - 1].lane); expect(all[i].fact && all[i - 1].fact).toBe(false); }
    }
  });
  it.each([20, 60, 290])('the speech begins with a bar of the music and stays with it, at %i pictures a second', (fps) => {
    expect(BEAT).toBeCloseTo(60 / TRACKS.studio.bpm); const d = new Duel(dice(9)), turns = new Set<number>(); let song = 0.37;
    // the clock of the sound goes in steps of ten milliseconds, and a little faster than that of the pictures
    for (let n = 0; n < fps * 90 && d.phase !== 'end'; n++) { const was = d.phase, heard = Math.floor(song * 100) / 100; d.update(1 / fps, BAR - (heard % BAR)); if (d.phase === 'speak' && was === 'speak') { turns.add(d.turn); const off = (((heard - d.t) % BAR) + BAR) % BAR; expect(Math.min(off, BAR - off)).toBeLessThan(0.06); } song += 1.004 / fps; }
    expect(turns.size).toBe(3);
  });
  it('stands before the steps, and the chairs on them', () => {
    const foot = REICHSTAG_PLAN.to + (REICHSTAG_PLAN.steps - 1) * REICHSTAG_PLAN.tread; expect(Math.hypot(PLACE.x + 187.5, PLACE.z - 40.2)).toBeCloseTo(Math.hypot(foot + 7.5, 2.4));
    // whoever repairs the dome stands between the two
    const dome = DISTRICTS.flatMap((d) => d.spots).find((s) => s.id === 'glaskuppel')!; for (const a of [ASIDE, -ASIDE]) { const p = placeAt(a, 0); expect(Math.hypot(p.x - dome.x, p.z - dome.z)).toBeGreaterThan(2.5); } expect(Math.abs(dome.z - PLACE.z)).toBeLessThan(0.5); expect(placeAt(0, 5).x).toBeGreaterThan(PLACE.x + 4.9);
    for (const s of SEATS) { expect(Math.abs(s.side) + 0.5).toBeLessThan(REICHSTAG_PLAN.w); for (const o of SEATS) if (o !== s && o.ahead === s.ahead) expect(Math.abs(o.side - s.side)).toBeGreaterThan(0.95); }
    expect(new Set(QUESTIONS.map((q) => q.parts.length))).toEqual(new Set([6])); expect(FILLERS.length).toBeGreaterThanOrEqual(6); expect([0, 20, 50, 100].map(verdictOf)).toEqual(VERDICTS.map(([, says]) => says));
  });
});
