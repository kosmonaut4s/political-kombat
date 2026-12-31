import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ABOUT, KINDS as ENTRIES } from '@/components/office/AccountTab';
import { KIND_NAMES, REASONS } from '@/components/office/desk';
import { costOf, KINDS, limits } from '@/components/office/missionKinds';
import { translate } from '@/i18n';
import { act, newKey, WRONG } from '@/services/economy';
import { buy, claim, loadShop, owns, pay, refresh, sanitizeEconomy, send, startEconomy, startJob, useEconomy } from '@/store/economy';
import { enterArena, loadArenas, useArenas } from '@/store/arenas';
import { useEnergy } from '@/store/energy';
import { useProfile } from '@/store/profile';
import { putSave, readSave, takeSave } from '@/store/saveGame';
import { useThings } from '@/store/things';
import { useWallet } from '@/store/wallet';
import { ARENAS as CITY_ARENAS } from '@/world/city/arenas';
import { dutyOf, goalOf } from '@/world/guide/duties';
// @ts-expect-error plain JavaScript of the server
import { ARENAS, ITEMS } from '../../server/src/catalog.js';

type Sent = { method: string; path: string; body: Record<string, unknown> };
let sent: Sent[] = [], answer: (s: Sent) => [number, object] | null = () => null;
const wallet = (credits: number) => ({ credits, gift: 0, xp: 0, level: 1, next: 100 });
/** A server with an account of 500 that knows nothing special. */
const usual = (s: Sent): [number, object] => s.path === '/wallet' ? [200, wallet(500)] : s.path === '/shop' ? [200, { items: [], things: [], offered: [] }] : s.path === '/missions/mine' ? [200, { made: [], doing: [] }] : s.path === '/profile/save' ? [200, { rev: 2 }] : [404, { error: 'unknown' }];
const paths = () => sent.map((s) => s.path);
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  sent = []; answer = usual;
  vi.stubGlobal('location', { hostname: 'localhost' }); vi.stubGlobal('window', globalThis);
  vi.stubGlobal('fetch', vi.fn(async (url: string, o: RequestInit) => {
    const s = { method: o.method!, path: new URL(url).pathname, body: o.body ? JSON.parse(o.body as string) as Record<string, unknown> : {} }; sent.push(s);
    const r = answer(s); if (!r) throw new Error('away');
    return new Response(JSON.stringify({ ok: r[0] < 300, ...r[1] }), { status: r[0] });
  }));
  useWallet.setState({ server: false }); putSave(readSave({ wallet: { credits: 100 } }));
  useEconomy.setState({ nick: 'Anna', opened: true, owned: [], queue: [], live: false, wallet: null, items: [], things: [], doing: [], made: [] });
  useProfile.setState({ nick: 'Anna', token: 'tok', password: false, rev: 1, dirty: false, problem: null, away: false });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const patient = async <T,>(p: Promise<T>): Promise<T> => { await vi.advanceTimersByTimeAsync(5000); return p; };

describe('credits on the server', () => {
  it('without a server everything stays in the browser, and nothing is handed in later', async () => {
    useProfile.setState({ nick: '', token: null });
    expect(await claim('fight', true)).toEqual({ n: 10, why: '' }); expect(await claim('offered', false)).toMatchObject({ n: expect.any(Number) as number });
    const now = useWallet.getState().credits; expect(await pay('tip', 5)).toBe(''); expect(useWallet.getState().credits).toBe(now - 5); expect(await pay('taxi', 9999)).toMatch(/reichen/);
    expect((await startJob('parcel').done()).n).toBeGreaterThan(0);
    expect(sent).toEqual([]); expect(useEconomy.getState().queue).toEqual([]);
  });
  it('sends the save before it asks for the first wallet, and not again after that', async () => {
    useEconomy.setState({ opened: false }); useProfile.setState({ dirty: true });
    await refresh(); expect(paths().indexOf('/profile/save')).toBeGreaterThanOrEqual(0); expect(paths().indexOf('/profile/save')).toBeLessThan(paths().indexOf('/wallet'));
    expect(useWallet.getState()).toMatchObject({ credits: 500, server: true }); expect(useEconomy.getState()).toMatchObject({ live: true, opened: true });
    sent = []; await refresh(); expect(paths()[0]).toBe('/wallet');
  });
  it('asks for no wallet while the save has not arrived', async () => {
    useEconomy.setState({ opened: false }); useProfile.setState({ dirty: true }); answer = (s) => (s.path.startsWith('/profile') ? null : usual(s));
    await refresh(); expect(paths()).not.toContain('/wallet'); expect(useWallet.getState()).toMatchObject({ credits: 100, server: false });
  });
  it('the number of the server is the only one: a save from elsewhere does not change it', async () => {
    await refresh(); putSave(readSave({ wallet: { credits: 7 } })); useWallet.getState().reset(); expect(useWallet.getState().credits).toBe(500); expect(takeSave().wallet.credits).toBe(500);
  });
  it('takes the balance out of every answer and does not add up itself', async () => {
    await refresh(); answer = () => [200, { moved: 30, wallet: wallet(444) }];
    expect(await claim('fight', true)).toEqual({ n: 30, why: '' }); expect(useWallet.getState().credits).toBe(444); expect(sent.at(-1)!.body).toMatchObject({ kind: 'fight', won: true });
  });
  it('sends again with the same key when the line fails for a moment', async () => {
    await refresh(); sent = []; let n = 0; answer = () => (n++ ? [200, { moved: -5, wallet: wallet(495) }] : null);
    expect(await patient(pay('tip', 5))).toBe(''); expect(sent).toHaveLength(2); expect(sent[0].body.key).toBe(sent[1].body.key);
  });
  it('keeps what has not arrived and hands it in with the same key', async () => {
    await refresh(); sent = []; answer = () => null;
    expect((await patient(claim('player', true))).why).toMatch(/nachgereicht/);
    const { key } = sent[0].body, { queue, live } = useEconomy.getState(); expect(live).toBe(false); expect(queue).toMatchObject([{ path: '/wallet/claim', key }]);
    // what is earned from here on counts in this browser only
    await claim('fight', true); expect(useEconomy.getState().queue).toHaveLength(1);
    sent = []; answer = (s) => (s.path === '/wallet/claim' ? [200, { moved: 60, wallet: wallet(560) }] : s.path === '/wallet' ? [200, wallet(560)] : usual(s));
    await refresh(); expect(sent[0]).toMatchObject({ path: '/wallet/claim', body: { key } }); expect(useEconomy.getState().queue).toEqual([]); expect(useWallet.getState().credits).toBe(560);
  });
  it('a purchase of which nobody knows is tried again with its key, and one that was refused with a new one', async () => {
    await refresh(); sent = []; answer = () => null; await patient(send('/shop/buy', { item: 'plus-akku' })); const { key } = sent[0].body;
    answer = () => [402, { error: 'poor' }]; expect(await send('/shop/buy', { item: 'plus-akku' })).toMatchObject({ error: 'poor' }); expect(sent.at(-1)!.body.key).toBe(key);
    await send('/shop/buy', { item: 'plus-akku' }); expect(sent.at(-1)!.body.key).not.toBe(key); expect(useEconomy.getState().queue).toEqual([]);
  });
  it('says in a friendly way that there is nothing more today', async () => {
    await refresh(); answer = () => [429, { error: 'day' }]; expect(await claim('fight', true)).toEqual({ n: 0, why: WRONG.day, later: true }); expect(useEconomy.getState()).toMatchObject({ live: true, queue: [] });
  });
  it('the end of the story is kept for later by a server that does not know it yet', async () => {
    await refresh(); let old = true; answer = (s) => (s.path === '/wallet/claim' ? (old ? [400, { error: 'claim' }] : [200, { moved: 60, wallet: wallet(560) }]) : usual(s));
    expect((await claim('tale', true, 'licht')).n).toBe(0); await refresh(); expect(useEconomy.getState().queue.map((q) => q.body.file)).toEqual(['licht']);
    old = false; sent = []; await refresh(); expect(sent[0]).toMatchObject({ path: '/wallet/claim', body: { kind: 'tale', won: true, file: 'licht' } }); expect(useEconomy.getState().queue).toEqual([]);
    // whatever else it does not know is not asked for again
    old = true; await claim('fight', true); expect(useEconomy.getState().queue).toEqual([]);
  });
  it('a find that is refused waits until the server takes it, one after the other, and is not asked for twice', async () => {
    await refresh(); let error = 'day'; const files = () => sent.filter((s) => s.path === '/wallet/claim').map((s) => s.body.file); answer = (s) => (s.path === '/wallet/claim' ? (error ? [429, { error, ...(error === 'soon' && { wait: 5000 }) }] : [200, { moved: 30, wallet: wallet(530) }]) : usual(s));
    expect(await claim('file', true, 'ente')).toEqual({ n: 0, why: 'Die Verwaltung zahlt später, spätestens morgen.' }); await claim('file', true, 'uhr'); expect(useEconomy.getState().queue.map((q) => q.body.file)).toEqual(['ente', 'uhr']);
    sent = []; await refresh(); expect(files()).toEqual(['ente']); expect(useEconomy.getState().queue).toHaveLength(2); // full: asked once
    error = 'soon'; sent = []; await refresh(); expect(files()).toEqual(['ente']); error = ''; sent = []; await vi.advanceTimersByTimeAsync(5000); expect(files()).toEqual(['ente', 'uhr']); expect(useEconomy.getState().queue).toEqual([]);
    // a find has no end, a fight has
    const old = (body: object) => ({ path: '/wallet/claim', body, key: newKey(), at: 5 }); expect(sanitizeEconomy({ queue: [old({ kind: 'file', file: 'ente' }), old({ kind: 'fight' })] }).queue).toHaveLength(1);
  });
  it('the reward of a district: what the server has not heard of is handed in, and it can be asked for again', async () => {
    await refresh(); let known = false; const all: unknown[] = []; answer = (s) => { if (s.path !== '/wallet/claim') return usual(s); if (s.body.kind === 'file') { all.push(s.body.file); known = all.length > 1; return [200, { moved: 30, wallet: wallet(530) }]; } return known ? [200, { moved: 100, wallet: wallet(660) }] : [409, { error: 'missing', missing: ['ente', 'uhr'] }]; };
    expect(await claim('set', true, 'satz-ost')).toEqual({ n: 0, why: WRONG.missing, later: true }); await vi.advanceTimersByTimeAsync(100); expect(all).toEqual(['ente', 'uhr']); expect(await claim('set', true, 'satz-ost')).toEqual({ n: 100, why: '' });
    answer = (s) => (s.path === '/wallet/claim' ? [409, { error: 'again' }] : usual(s)); expect((await claim('set', true, 'satz-ost')).later).toBeUndefined();
    answer = () => null; expect(await patient(claim('set', true, 'satz-ost'))).toMatchObject({ why: WRONG.away, later: true }); expect(useEconomy.getState().queue).toEqual([]);
  });
  it('a job is begun and ended there', async () => {
    await refresh(); sent = []; answer = (s) => (s.path === '/jobs/start' ? [200, { id: 'j1', until: 1 }] : [200, { moved: 30, wallet: wallet(530) }]);
    expect(await startJob('race').done()).toEqual({ n: 30, why: '' }); expect(sent.map((s) => [s.path, s.body.kind ?? s.body.id])).toEqual([['/jobs/start', 'race'], ['/jobs/done', 'j1']]);
  });
  it('what is worn and owned comes from the server; the large battery holds more', async () => {
    const items = [{ id: 'muster-karo', kind: 'pattern', name: 'Kleinkariert', price: 100, level: 1, trade: true }, { id: 'plus-akku', kind: 'upgrade', name: 'Großer Akku', price: 700, level: 3, trade: false }], things = [{ item: 'muster-karo', bound: true, worn: true }, { item: 'plus-akku', bound: true, worn: false }];
    answer = (s) => (s.path === '/shop' ? [200, { items, things, offered: [] }] : s.path === '/shop/buy' ? [200, { item: 'plus-akku', bound: true, wallet: wallet(1) }] : usual(s));
    await refresh(); await buy('plus-akku'); await loadShop();
    expect(useThings.getState().worn).toEqual({ pattern: 'muster-karo' }); expect(owns('plus-akku')).toBe(true); expect(useEnergy.getState().most).toBe(125); useEnergy.getState().fill(); expect(useEnergy.getState().has(125)).toBe(true);
  });
  it('after a logout nothing of the account is left', async () => {
    startEconomy(); await refresh(); useThings.getState().set({ pattern: 'muster-karo' });
    useProfile.setState({ nick: '', token: null }); expect(useWallet.getState().server).toBe(false); expect(useEconomy.getState()).toMatchObject({ live: false, opened: false, wallet: null, queue: [] }); expect(useThings.getState().worn).toEqual({});
  });
  it('takes only sensible things from the browser', () => {
    const now = Date.now(), key = newKey(); expect(key).toMatch(/^[\w-]{8,64}$/);
    expect(sanitizeEconomy({ owned: ['plus-akku', 5, '<b>'], queue: [{ path: '/wallet/claim', body: { kind: 'fight' }, key, at: now }, { path: '/shop/buy', key, at: now }, { path: '/jobs/done', key, at: 5 }] }, now)).toMatchObject({ nick: '', opened: false, owned: ['plus-akku'], queue: [{ key }] });
    expect(sanitizeEconomy('x')).toEqual({ nick: '', opened: false, owned: [], queue: [] });
  });
  it('an answer nobody can read counts as none, and an old server is told apart', async () => {
    vi.stubGlobal('fetch', async () => new Response('<html>', { status: 502 })); expect(await act('/wallet/spend', 't', {}, newKey(), [])).toEqual({ ok: false, error: 'away' });
    vi.stubGlobal('fetch', async () => new Response('Not found', { status: 404 })); expect(await act('/wallet/spend', 't', {}, newKey(), [])).toMatchObject({ error: 'unknown' });
  });
});

describe('missions', () => {
  it('lead to the nearest place, or to the next one where the order counts', () => {
    const points = [{ x: 100, z: 0 }, { x: 10, z: 0 }, { x: 50, z: 0 }];
    expect(goalOf(dutyOf({ id: 'a', type: 'explore', points, part: { seen: [0, 0, 0] } }), 0, 0)).toEqual(points[1]); expect(goalOf(dutyOf({ id: 'a', type: 'timed', points, part: { seen: [1, 0, 0] } }), 60, 0)).toEqual(points[1]);
    expect(goalOf(dutyOf({ id: 'a', type: 'search', area: { x: 5, z: 5, r: 150 }, part: { seen: [0] } }), 0, 0)).toEqual({ x: 5, z: 5, r: 150 }); expect(goalOf(dutyOf({ id: 'a', type: 'explore', points, part: { seen: [1, 1, 1] } }), 0, 0)).toBeNull();
  });
  it('cost what is paid at most', () => {
    expect(costOf({ type: 'explore', reward: 20, slots: 3, winners: 1 })).toBe(60); expect(costOf({ type: 'contest', reward: 20, slots: 5, winners: 2 })).toBe(40);
    expect(limits('contest', 'winners', 3)).toEqual([1, 2]); expect(limits('explore', 'wins')).toBeNull();
  });
});
describe('arenas', () => {
  const list = (more: object = {}, own: object | null = null) => ({ price: 800, days: 7, early: 2, fee: 10, share: 8, each: 3, cap: 240, level: 2, arenas: [{ id: 'mitte', name: 'Mitte', owner: 'Bernd', until: 1, open: false, ...more }], mine: own });
  const withArena = (a: object, enter: [number, object] | null) => (s: Sent): [number, object] | null => (s.path === '/arenas' ? [200, a] : s.path === '/arenas/enter' ? enter : usual(s));
  beforeEach(() => useArenas.setState({ list: null }));
  it('without a line a fight is free and nothing is sent; the list comes without a login', async () => {
    expect(await enterArena('mitte')).toEqual({ ok: true, paid: 0, why: '' }); expect(sent).toEqual([]);
    answer = withArena(list(), null); await loadArenas(); expect(useArenas.getState().list?.arenas[0].owner).toBe('Bernd');
    expect(vi.mocked(fetch).mock.calls.at(-1)![1]!.headers).toMatchObject({ authorization: 'Bearer ' });
  });
  it('says the fee that was seen, and takes the balance of the server', async () => {
    await refresh(); answer = withArena(list(), [200, { moved: -10, wallet: wallet(490) }]);
    expect(await enterArena('mitte')).toEqual({ ok: true, paid: 10, why: '' }); expect(sent.at(-1)!.body).toMatchObject({ arena: 'mitte', fee: 10 }); expect(useWallet.getState().credits).toBe(490);
    for (const l of [list({ owner: null }), list({ owner: 'Anna' }, { id: 'mitte' })]) { answer = withArena(l, [200, { moved: 0, wallet: wallet(490) }]); await loadArenas(); expect((await enterArena('mitte')).paid).toBe(0); expect(sent.at(-1)!.body).toMatchObject({ fee: 0 }); }
  });
  it('no fight without the credits or at another price; trouble of the server stops nobody', async () => {
    await refresh();
    for (const [code, error, ok] of [[402, 'poor', false], [409, 'price', false], [404, 'unknown', true], [429, 'rate', true]] as const) { answer = withArena(list(), [code, { error }]); const r = await enterArena('mitte'); expect(r.ok, error).toBe(ok); expect(!r.why, error).toBe(ok); }
    answer = withArena(list(), null); expect(await patient(enterArena('mitte'))).toEqual({ ok: true, paid: 0, why: '' });
  });
});
it('the server knows the same arenas as the city', () => {
  expect((ARENAS as { id: string; name: string }[]).map(({ id, name }) => ({ id, name }))).toEqual(CITY_ARENAS.map((a) => ({ id: a.id, name: a.title })));
});
it('everything in tables, and what the shop sells, is there in English', () => {
  const all = [...Object.values(WRONG), ...Object.values(ENTRIES), ...Object.values(ABOUT), ...Object.values(KIND_NAMES), ...Object.values(REASONS), ...Object.values(KINDS).flatMap((k) => [k.name, k.say]), ...(ITEMS as { name: string }[] | Map<string, { name: string }>).values()].map((e) => (typeof e === 'string' ? e : e.name));
  const same = ['Boss', 'Spam', 'Taxi']; expect(all.length).toBeGreaterThan(80); expect(all.filter((s) => !same.includes(s) && translate(s, 'en') === s)).toEqual([]);
});
