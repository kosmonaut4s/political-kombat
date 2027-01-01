import { describe, expect, it } from 'vitest';
import { ago, sanitizeSite, stageOf } from '@/store/site';
// @ts-expect-error a tool without types
import { asAnswer, update } from '../../tools/werkstatt.mjs';

const AT = '2026-12-31T02:00:00.000Z', LATER = '2026-12-31T03:00:00.000Z';

describe('the board of the building site', () => {
  it('keeps what a change does not name, and puts the newest item first', () => {
    let s = update({}, { now: { title: 'Dom', step: 'Säulen', steps: ['Säulen', 'Kuppel'], done: 0, place: { x: 1, z: 2, heading: 0 } }, items: [{ id: 'a', title: 'A', what: 'w', state: 'TESTED' }, { id: 'b', title: 'B', state: 'PLANNED' }] }, AT);
    s = update(s, { now: { step: 'Kuppel', done: 1 }, item: { id: 'a', state: 'VERIFIED' } }, LATER);
    expect(s.now).toMatchObject({ title: 'Dom', step: 'Kuppel', done: 1, at: LATER, place: { x: 1 } });
    expect(s.items.map((i: { id: string }) => i.id)).toEqual(['a', 'b']); expect(s.items[0]).toMatchObject({ what: 'w', state: 'VERIFIED' });
    expect(update(s, { now: null }, LATER).now).toBeNull();
  });
  it('takes what the player said once, and asks anew when it was mended', () => {
    const says = (verdict: string, at: string, words = '') => ({ ids: ['dom'], verdict, words, at }), THEN = '2026-12-31T04:00:00.000Z', made = update({}, { item: { id: 'dom', title: 'Dom', state: 'TESTED' } }, AT), stage = (b: unknown) => stageOf(sanitizeSite(b).items[0]);
    expect(stage(made)).toBe('test');
    const old = [says('NEEDS FIX', LATER, 'zu dunkel'), says('APPROVED', AT)], s = update(made, {}, LATER, old);
    expect(s.items[0]).toMatchObject({ verdict: 'NEEDS FIX', words: 'zu dunkel', state: 'NEEDS FIX' }); expect(stage(s)).toBe('open');
    // mended before the board had heard of the words: they are old now and do not come back
    for (const from of [made, s]) {
      const again = update(update(from, { item: { id: 'dom', state: 'TESTED', reply: 'Jetzt heller.' } }, THEN, old), {}, THEN, old);
      expect(again.items[0]).toMatchObject({ verdict: null, state: 'TESTED' }); expect(stage(again)).toBe('test'); expect(sanitizeSite(again).items[0].talk.map((t) => t.reply || t.words || t.verdict)).toEqual(['APPROVED', 'zu dunkel', 'Jetzt heller.']);
    }
    // approved after all without a change in between: nothing is left to mend
    const fine = update(s, {}, THEN, [says('APPROVED', THEN), ...old]); expect(fine.items[0]).toMatchObject({ state: 'TESTED' }); expect(stage(fine)).toBe('done');
    // a better text does not take the approval back
    expect(stage(update(fine, { item: { id: 'dom', what: 'neu' } }, THEN))).toBe('done');
  });
  it('makes an entry of a wish, puts first what is wanted first, and a comment changes nothing else', () => {
    const at = (n: number) => `2026-12-31T05:00:0${n}.000Z`, s = update(update({}, { items: [{ id: 'a', title: 'A', state: 'PLANNED' }, { id: 'b', title: 'B', state: 'IN DEVELOPMENT' }] }, AT), {}, at(4), [{ ids: [], verdict: 'WISH', words: 'Mehr Tauben\nam Dom', at: at(3), place: { x: 1, z: 2, heading: 0 }, image: 'antwort-1.jpg' }, { ids: ['a'], verdict: 'FIRST', words: '', at: at(2) }, { ids: ['a', 'b'], verdict: 'NOTE', words: 'in Blau', at: at(1) }]);
    const { items } = sanitizeSite(s); expect(items.map((i) => [i.title, stageOf(i), i.first, i.talk.length])).toEqual([['Mehr Tauben', 'open', false, 1], ['B', 'build', false, 1], ['A', 'plan', true, 2]]);
    expect(items[0]).toMatchObject({ place: { x: 1, z: 2 }, images: ['antwort-1.jpg'], what: 'Mehr Tauben\nam Dom' });
  });
  it('knows by itself whether the game contains something', () => {
    const made = update({}, { item: { id: 'ton', title: 'Ton', state: 'TESTED', commit: 'abc' } }, AT, [], () => false); expect(stageOf(sanitizeSite(made).items[0])).toBe('wait');
    const there = update(made, {}, LATER, [], (c: string) => c === 'abc'); expect(stageOf(sanitizeSite(there).items[0])).toBe('test');
    expect(stageOf(sanitizeSite(update(there, { item: { id: 'ton', commit: 'def' } }, LATER, [], () => false)).items[0])).toBe('wait');
  });
  it('takes from the page only what belongs there', () => {
    expect(asAnswer(null)).toBeNull(); expect(asAnswer({ ids: ['a'], verdict: 'DELETE' })).toBeNull(); expect(asAnswer({ ids: [], verdict: 'APPROVED' })).toBeNull(); expect(asAnswer({ ids: [], verdict: 'WISH', words: '  ' })).toBeNull();
    expect(asAnswer({ ids: ['a', '../b', 7], verdict: 'NEEDS FIX', words: ' x ', place: { x: 1, z: 'n', heading: 0 }, image: 'data:image/png;base64,AAAA', more: 1 })).toEqual({ ids: ['a'], verdict: 'NEEDS FIX', words: 'x', place: null, about: '', picture: null });
    expect(asAnswer({ ids: ['a'], verdict: 'APPROVED', image: 'data:image/jpeg;base64,/9j/AA==' })?.picture).toBe('/9j/AA==');
  });
  it('reads a board that is half written or not one at all', () => {
    expect(sanitizeSite(null)).toMatchObject({ now: null, items: [], build: { points: [] } });
    const s = sanitizeSite({ now: { title: 'Dom' }, items: [{ id: 'a', title: 'A', state: 'nonsense', images: ['x.jpg', '../../x.jpg', 'http://x/y.png'], path: 'https://x' }, { title: 'no id' }] });
    expect(s.items).toHaveLength(1); expect(s.items[0]).toMatchObject({ state: 'PLANNED', images: ['x.jpg'], path: '', place: null }); expect(s.now).toMatchObject({ steps: [], done: 0 });
  });
  it('says how long ago something was', () => { const t = Date.parse(AT); expect(ago(AT, t + 60_000)).toBe('vor 1 Minute'); expect([ago(AT, t + 9000), ago(AT, t + 180_000), ago(AT, t + 7_200_000), ago('', t)]).toEqual(['vor 9 Sekunden', 'vor 3 Minuten', 'vor 2 Stunden', '']); });
});
