import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { subtitles } from '@/game/cinematic/Dialogue';
import { AGREED, DEAL, DEAL_CUES } from '@/world/cinema/deal';
import { readCity } from '@/world/city/City';
import { placesIn } from '@/world/city/places';
import { beside, CHAPTERS, COURT, Deal, EVEN, FURNITURE, MOODS, MOST, SEATED, startsOf, tableAt, TABLES, TALKS, WHO } from '@/world/guide/deal';
import { inStreet, Job, JOB_KINDS, plan } from '@/world/guide/jobs';
import { DESKS } from '@/world/guide/ladder';
import { Haunts } from '@/world/view/city/Life';

type Three = readonly [number, number, number];
const turned = (s: Three): Three[] => [0, 1, 2].map((k) => [s[k % 3], s[(k + 1) % 3], s[(k + 2) % 3]]);
/** Plays these signatures from that start on. */
const played = (start: Three, signs: readonly number[]) => { const d = new Deal([start]); return { d, how: signs.map((i) => d.sign(i)) }; };
/** The fewest signatures after which everybody is equally unhappy, from where `signs` has led; null: there is no way. */
function shortest(start: Three, signs: readonly number[] = []): number[] | null {
  const seen = new Set<string>(), ways: number[][] = [[]];
  for (let way = ways.shift(); way; way = ways.shift()) for (let i = 0; i < 3; i++) {
    const all = [...signs, ...way, i], { d, how } = played(start, all), last = how[how.length - 1]; if (last === 'done') return [...way, i]; if (last !== 'signed') continue;
    const key = `${d.moods} ${i}`; if (!seen.has(key)) { seen.add(key); ways.push([...way, i]); }
  }
  return null;
}

describe('coalition talks', () => {
  it('every signature pleases one and annoys the next, and the whole stays as it was', () => {
    const { d, how } = played([3, 3, 0], [2, 0]); expect(how).toEqual(['signed', 'signed']); expect(d.moods).toEqual([3, 2, 1]);
    for (const { start } of CHAPTERS) { expect(start.reduce((a, b) => a + b)).toBe(3 * EVEN); expect(Math.max(...start)).toBeLessThanOrEqual(MOST); }
    expect(MOODS).toHaveLength(MOST + 1); expect(WHO).toHaveLength(3);
  });
  it('nobody signs twice running, nobody gives way who has nothing left, and being refused changes nothing', () => {
    const { d, how } = played([3, 3, 0], [0, 0, 1]); expect(how).toEqual(['signed', 'again', 'leaves']); expect(d.moods).toEqual([4, 2, 0]); expect(d.why(2)).toBeNull();
  });
  it('a chapter ends when all three are equally unhappy, and the last one ends the talks', () => {
    const d = new Deal([[3, 2, 1], [3, 2, 1]]); expect(d.sign(2)).toBe('chapter'); expect([d.chapter, d.moods]).toEqual([1, [3, 2, 1]]);
    // the one who signed last may begin the next chapter
    expect(d.sign(2)).toBe('done');
  });
  it('can be solved in every part everybody may have, with time enough to walk', () => {
    for (const { name, start } of CHAPTERS) for (const s of turned(start)) { const way = shortest(s); expect(way, `${name} ${s}`).not.toBeNull(); expect(way!.length, `${name} ${s}`).toBeLessThanOrEqual(8); }
    // 14 m from one table to the next but one is the longest way there is
    const most = CHAPTERS.reduce((n, { start }) => n + Math.max(...turned(start).map((s) => shortest(s)!.length)), 0); expect(most * (14 / 5 + 1.5)).toBeLessThan(TALKS);
  });
  it('whatever somebody has done, there is always a way out', () => {
    for (const { start } of CHAPTERS) {
      const seen = new Set<string>(), open: number[][] = [[]];
      for (let way = open.pop(); way; way = open.pop()) { expect(shortest(start, way), `${start}: ${way}`).not.toBeNull(); for (let i = 0; i < 3; i++) { const { d, how } = played(start, [...way, i]), key = `${d.moods} ${i}`; if (how[how.length - 1] === 'signed' && !seen.has(key)) { seen.add(key); open.push([...way, i]); } } }
      expect(seen.size).toBeGreaterThan(10);
    }
  });
  it('gives everybody another part, but never another sum', () => {
    const all = new Set(Array.from({ length: 30 }, (_, i) => startsOf(() => ((i * 7 + 3) % 30) / 30).join(' '))); expect(all.size).toBe(3);
    for (let i = 0; i < 9; i++) startsOf(() => i / 9).forEach((s, k) => expect([...s].sort()).toEqual([...CHAPTERS[k].start].sort()));
  });
});

describe('the job on the court', () => {
  const DIR = 'public/assets/world/', haunts = new Haunts();
  beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); });
  it('is only to be had there, and nobody in the street offers it', () => {
    expect(JOB_KINDS.filter((k) => !inStreet(k))).toEqual(['deal', 'speech', 'hours']); expect(plan('deal', () => 1, DESKS.deal.x, DESKS.deal.z)).toMatchObject({ kind: 'deal', stops: [], seconds: TALKS }); expect(plan('deal', () => 1, COURT.x + 41, COURT.z)).toBeNull();
  });
  it('is won with the last signature and lost when the time is over', () => {
    const job = () => new Job({ kind: 'deal', stops: [], seconds: 5, starts: [[3, 2, 1]] }), a = job(), b = job();
    expect(a.update(1, 0, 0)).toBe(false); expect(a.state).toBe('on'); expect(a.sign(2)).toBe('done'); expect(a.state).toBe('won'); b.update(6, 0, 0); expect(b.state).toBe('lost');
  });
  it('has room for the tables, and somebody can stand before each of them without being in it', () => {
    const solids = FURNITURE(0);
    TABLES.forEach((t, i) => {
      for (const [u, v] of [[0, 0], [0, -SEATED], [0, 2]]) { const p = beside(t, u, v); expect(haunts.roll(p.x, p.z), `${WHO[i].id} ${u} ${v}`).toBe(1); }
      const me = beside(t, 0, 1.6); expect(tableAt(me.x, me.z)).toBe(i); for (const { ring } of solids) for (let k = 0; k < ring.length; k += 2) expect(Math.hypot(ring[k] - me.x, ring[k + 1] - me.z)).toBeGreaterThan(0.5);
    });
    expect(tableAt(COURT.x, COURT.z)).toBe(-1); expect(tableAt(DESKS.deal.x, DESKS.deal.z)).toBe(-1);
  });
});

describe('the film', () => {
  it('plays by the rules and ends with everybody equally unhappy, before the light comes', () => {
    const { d, how } = played(DEAL_CUES.moods as unknown as Three, []); expect(how).toEqual([]);
    DEAL_CUES.signs.forEach(([at, who, moods], k) => { expect(d.sign(who)).toBe(k === DEAL_CUES.signs.length - 1 ? 'done' : 'signed'); if (k < DEAL_CUES.signs.length - 1) expect(d.moods).toEqual(moods); else expect(moods).toEqual([EVEN, EVEN, EVEN]); expect(at).toBeLessThan(AGREED); });
  });
  it('no subtitle ends within a name', () => { const lines = subtitles(DEAL.text[0]); expect(lines.join(' ')).toBe(DEAL.text[0]); for (const l of lines) expect(l).not.toMatch(/\bDr\.$/); });
});
