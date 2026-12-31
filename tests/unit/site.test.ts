import { describe, expect, it } from 'vitest';
import { ago, sanitizeSite } from '@/store/site';
// @ts-expect-error a tool without types
import { update } from '../../tools/werkstatt.mjs';

const AT = '2026-12-31T02:00:00.000Z', LATER = '2026-12-31T03:00:00.000Z';

describe('the board of the building site', () => {
  it('keeps what a change does not name, and puts the newest item first', () => {
    let s = update({}, { now: { title: 'Dom', step: 'Säulen', steps: ['Säulen', 'Kuppel'], done: 0, place: { x: 1, z: 2, heading: 0 } }, items: [{ id: 'a', title: 'A', what: 'w', state: 'TESTED' }, { id: 'b', title: 'B', state: 'PLANNED' }] }, AT);
    s = update(s, { now: { step: 'Kuppel', done: 1 }, item: { id: 'a', state: 'VERIFIED' } }, LATER);
    expect(s.now).toMatchObject({ title: 'Dom', step: 'Kuppel', done: 1, at: LATER, place: { x: 1 } });
    expect(s.items.map((i: { id: string }) => i.id)).toEqual(['a', 'b']); expect(s.items[0]).toMatchObject({ what: 'w', state: 'VERIFIED' });
    expect(update(s, { now: null }, LATER).now).toBeNull();
  });
  it('takes the last answer of the player, and asks anew once it was mended', () => {
    const says = (text: string, at: string) => ({ text, at }), made = update({}, { item: { id: 'dom', title: 'Dom', state: 'TESTED' } }, AT);
    const s = update(made, {}, LATER, [says('[Baustelle dom] NEEDS FIX: zu dunkel', LATER), says('[Baustelle dom] APPROVED: ', AT), says('Baustelle dom', LATER)]);
    expect(s.items[0]).toMatchObject({ verdict: 'NEEDS FIX', words: 'zu dunkel', state: 'NEEDS FIX' });
    const again = update(s, { item: { id: 'dom', state: 'TESTED' } }, '2026-12-31T04:00:00.000Z', [says('[Baustelle dom] NEEDS FIX: zu dunkel', LATER)]);
    expect(again.items[0]).toMatchObject({ verdict: null, state: 'TESTED' });
  });
  it('reads a board that is half written or not one at all', () => {
    expect(sanitizeSite(null)).toMatchObject({ now: null, items: [], build: { points: [] } });
    const s = sanitizeSite({ now: { title: 'Dom' }, items: [{ id: 'a', title: 'A', state: 'nonsense', images: ['x.jpg', '../../x.jpg', 'http://x/y.png'], path: 'https://x' }, { title: 'no id' }] });
    expect(s.items).toHaveLength(1); expect(s.items[0]).toMatchObject({ state: 'PLANNED', images: ['x.jpg'], path: '', place: null }); expect(s.now).toMatchObject({ steps: [], done: 0 });
  });
  it('says how long ago something was', () => { const t = Date.parse(AT); expect([ago(AT, t + 9000), ago(AT, t + 180_000), ago(AT, t + 7_200_000), ago('', t)]).toEqual(['vor 9 Sekunden', 'vor 3 Minuten', 'vor 2 Stunden', '']); });
});
