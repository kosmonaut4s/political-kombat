import { beforeEach, describe, expect, it, vi } from 'vitest';
import { packWalk, readWalk, TILES } from '@/world/city/life';
import { nickFits, sanitizeKept, useProfile } from '@/store/profile';
import { useProgress } from '@/store/progress';
import { mergeSaves, putSave, readSave, takeSave } from '@/store/saveGame';
import { useScenes } from '@/store/scenes';
import { useWallet } from '@/store/wallet';

type Reply = [status: number, body: Record<string, unknown>];
const sent: { method: string; path: string; body: Record<string, unknown> | null }[] = [];
let answers: ((path: string, method: string) => Reply | null)[] = [];
/** Every request takes the next answer; null: the line is dead. */
const server = (...a: (Reply | null)[]) => { answers = a.map((r) => () => r); };
const save = (story: number, credits: number) => readSave({ progress: { story }, wallet: { credits } }, 1000);

beforeEach(() => {
  sent.length = 0; answers = []; putSave(readSave(null)); useProfile.setState({ nick: '', token: null, password: false, rev: 0, dirty: false, problem: null, away: false });
  vi.stubGlobal('location', { hostname: 'localhost' });
  vi.stubGlobal('fetch', vi.fn(async (url: string, o: RequestInit) => {
    sent.push({ method: o.method!, path: new URL(url).pathname, body: o.body ? JSON.parse(o.body as string) as Record<string, unknown> : null });
    const r = answers.shift()?.(url, o.method!); if (!r) throw new Error('away');
    return new Response(JSON.stringify({ ok: r[0] < 300, ...r[1] }), { status: r[0] });
  }));
});
const me = (more = {}) => useProfile.setState({ nick: 'Anna', token: 'tok', rev: 3, ...more });

describe('a profile', () => {
  it('takes only sensible things from the browser', () => {
    expect(nickFits('Žydrė 1')).toBe(true); expect(nickFits('ab')).toBe(false); expect(nickFits('<Anna>')).toBe(false);
    expect(sanitizeKept({ nick: '<x>', token: 'tok', dirty: 1 })).toEqual({ nick: '', token: null, password: false, rev: 0, dirty: false, problem: null });
    expect(readSave({ progress: 'x', wallet: { credits: -5 }, avatar: 7, style: {} }).wallet.credits).toBe(0);
  });
  it('takes along what has been played before', async () => {
    putSave(save(10, 340)); server([201, { nick: 'Anna', token: 'tok', password: false, rev: 1, save: {} }]);
    expect(await useProfile.getState().register(' Anna ')).toBeNull();
    expect(sent[0].body).toMatchObject({ nick: 'Anna', save: { progress: { story: 10 }, wallet: { credits: 340 } } });
    expect(useProfile.getState()).toMatchObject({ nick: 'Anna', token: 'tok', dirty: false }); expect(useProgress.getState().story).toBe(10);
  });
  it('lets everybody play without a server, and asks again later', async () => {
    server(null); expect(await useProfile.getState().register('Anna')).toBeNull();
    expect(useProfile.getState()).toMatchObject({ nick: 'Anna', token: null, dirty: true, problem: null });
    server([409, { error: 'taken' }]); await useProfile.getState().sync(); expect(useProfile.getState().problem).toBe('taken');
    server([201, { nick: 'Anna 2', token: 'tok', password: false, rev: 1, save: {} }]);
    expect(await useProfile.getState().rename('Anna 2')).toBeNull(); expect(useProfile.getState()).toMatchObject({ nick: 'Anna 2', token: 'tok', problem: null });
  });
  it('says when a name is taken, and nothing has changed then', async () => {
    server([409, { error: 'taken' }]); expect(await useProfile.getState().register('Anna')).toBe('taken'); expect(useProfile.getState().nick).toBe('');
  });
  it('fetches what was played elsewhere, and loses nothing when both have gone on', async () => {
    me(); server([200, { nick: 'Anna', password: true, rev: 4, save: save(5, 200) }]);
    await useProfile.getState().sync(); expect(useProgress.getState().story).toBe(5); expect(useWallet.getState().credits).toBe(200);
    useProgress.setState({ wins: 9 }); useWallet.setState({ credits: 230 }); me({ dirty: true, rev: 4 });
    server([409, { error: 'rev', nick: 'Anna', password: true, rev: 6, save: save(8, 50) }], [200, { rev: 7 }]);
    await useProfile.getState().sync();
    expect(sent.at(-1)).toMatchObject({ method: 'PUT', body: { rev: 6, save: { progress: { story: 8, wins: 9 }, wallet: { credits: 230 } } } });
    expect(useProfile.getState()).toMatchObject({ rev: 7, dirty: false });
  });
  it('stays unsaved while the server is silent, and knows when it has been signed out', async () => {
    me({ dirty: true }); server(null); await useProfile.getState().sync(); expect(useProfile.getState()).toMatchObject({ dirty: true, away: true, token: 'tok' });
    server([401, { error: 'token' }]); await useProfile.getState().sync(); expect(useProfile.getState()).toMatchObject({ token: null, problem: 'login', nick: 'Anna' });
  });
  it('leaves nothing behind for the next one, but only once everything has been saved', async () => {
    putSave(save(10, 340)); useScenes.getState().mark({ arrived: true }); me({ dirty: true, password: true }); server(null, null);
    expect(await useProfile.getState().logout()).toBe('away'); expect(useProgress.getState().story).toBe(10);
    server([200, { rev: 4 }], [200, {}]); expect(await useProfile.getState().logout()).toBeNull();
    expect(useProfile.getState().nick).toBe(''); expect(takeSave()).toMatchObject({ progress: { story: 0 }, wallet: { credits: 100 }, scenes: { arrived: false } });
    // the next one gets their own save and nothing else
    server([200, { nick: 'Bert', token: 'b', password: true, rev: 2, save: save(1, 7) }], [200, { nick: 'Bert', password: true, rev: 2, save: save(1, 7) }]);
    expect(await useProfile.getState().login('Bert', 'geheimes-wort')).toBeNull(); expect(useProgress.getState().story).toBe(1); expect(useWallet.getState().credits).toBe(7);
  });
  it('puts two ways together without inventing credits', () => {
    const lit = (light: Record<string, number> | null) => { const s = save(1, 1); return { ...s, guide: { ...s.guide, light } }; }; expect(mergeSaves(lit({ 'alexanderplatz:kasten': 3, 'alexanderplatz:beet': 1 }), lit({ 'alexanderplatz:kasten': 2, 'alexanderplatz:baum': 1 })).guide.light).toEqual({ 'alexanderplatz:kasten': 3, 'alexanderplatz:beet': 1, 'alexanderplatz:baum': 1 }); expect(mergeSaves(lit(null), lit(null)).guide.light).toBeNull();
    // where somebody has been on one device is light on the other one as well
    const went = (i: number) => { const s = save(1, 1), n = TILES.alexanderplatz.length; return { ...s, guide: { ...s.guide, walked: { alexanderplatz: packWalk(Array.from({ length: n }, (_, k) => k === i)) } } }; }; expect(readWalk('alexanderplatz', mergeSaves(went(4), went(9)).guide.walked.alexanderplatz).flatMap((on, i) => (on ? [i] : []))).toEqual([4, 9]);
    const m = mergeSaves(save(3, 10), save(7, 999)); expect(m.progress.story).toBe(7); expect(m.wallet.credits).toBe(10);
  });
});
