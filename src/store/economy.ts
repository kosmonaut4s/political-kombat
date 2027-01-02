import { create } from 'zustand';
import { act, ask, type Item, type Mission, newKey, type Offer, type Point, type Refusal, type Reply, type Thing, type Wallet, wrong } from '@/services/economy';
import { asNumber, asObject, readJson, writeJson } from '@/services/storage';
import type { JobKind } from '@/world/guide/jobs';
import { ENERGY, useEnergy } from './energy';
import { useProfile } from './profile';
import { useThings } from './things';
import { useWallet } from './wallet';

/**
 * Credits, things and missions on the server. As long as it answers (`live`) its balance is the only one, and it stands in `useWallet` like the local number
 * of somebody who plays without a profile or without a line. What is earned while it does not answer counts in this browser only and is never handed in later;
 * only what was on its way when the line broke is sent again, with the same key. A find is there once and waits as long as it takes until the server has written it down.
 */
const KEY = 'political-kombat/economy/1';
/** Days the server knows a key, and how many claims wait at most. */
const KEPT = 7 * 86_400_000, MOST = 80;
/** Milliseconds until a server that has not answered is asked again; while it answers it is asked every fourth time. */
const LOOK = 30_000;
interface Waiting { path: string; body: Record<string, unknown>; key: string; at: number }
/** The server pays for it once, whatever the key. */
const isFind = (body: Record<string, unknown>) => body.kind === 'file' || body.kind === 'tale';
interface Kept { nick: string; /** the server has an account, so the save does not have to arrive first any more */ opened: boolean; owned: string[]; queue: Waiting[] }
export function sanitizeEconomy(raw: unknown, now = Date.now()): Kept {
  const r = asObject(raw), words = (v: unknown) => (Array.isArray(v) ? v.filter((e): e is string => typeof e === 'string' && /^[a-z-]{3,40}$/.test(e)).slice(0, 200) : []);
  const queue = (Array.isArray(r.queue) ? r.queue : []).map(asObject).flatMap((q): Waiting[] => { const at = asNumber(q.at, 0, 0, now); return (q.path === '/wallet/claim' || q.path === '/jobs/done') && typeof q.key === 'string' && /^[\w-]{8,64}$/.test(q.key) && (now - at < KEPT || isFind(asObject(q.body))) ? [{ path: q.path, body: asObject(q.body), key: q.key, at }] : []; });
  return { nick: typeof r.nick === 'string' ? r.nick : '', opened: r.opened === true, owned: words(r.owned), queue: queue.slice(-MOST) };
}

/** What somebody is putting together: it stays while they walk to the next place. */
export interface Draft { id?: string; type: Mission['type']; title: string; text: string; points: Point[]; slots: number; reward: number; minutes: number; days: number; seconds: number; wins: number; winners: number }
export const NEW_DRAFT: Draft = { type: 'explore', title: '', text: '', points: [], slots: 3, reward: 20, minutes: 15, days: 3, seconds: 180, wins: 1, winners: 1 };
interface Economy extends Kept {
  live: boolean; wallet: Wallet | null; items: Item[]; things: Thing[]; offered: string[]; doing: Mission[]; made: Mission[];
  /** null: nobody is writing one */ draft: Draft | null;
}
const NOBODY = { nick: '', opened: false, owned: [], queue: [], live: false, wallet: null, things: [], offered: [], doing: [], made: [], draft: null };
export const useEconomy = create<Economy>()(() => ({ ...NOBODY, items: [], ...sanitizeEconomy(readJson(KEY)) }));
const get = useEconomy.getState, set = useEconomy.setState;
export const owns = (item: string): boolean => get().owned.includes(item);
/** The large battery holds more, also without a line. */
const boost = (owned: readonly string[]) => { const most = ENERGY.most + (owned.includes('plus-akku') ? ENERGY.plus : 0); if (useEnergy.getState().most !== most) useEnergy.setState({ most }); };
boost(get().owned);
useEconomy.subscribe(({ nick, opened, owned, queue }, was) => {
  if (owned !== was.owned) boost(owned);
  if (nick !== was.nick || opened !== was.opened || owned !== was.owned || queue !== was.queue) writeJson(KEY, { nick, opened, owned, queue });
});

/** The balance of the server is shown everywhere at once. */
function take(wallet: Wallet) {
  const { credits, server } = useWallet.getState();
  if (credits !== wallet.credits || !server) useWallet.setState({ credits: wallet.credits, server: true });
  // the answer to an action does not say how others have rated somebody
  set((s) => ({ live: true, opened: true, wallet: { ...wallet, reputation: wallet.reputation ?? s.wallet?.reputation } }));
}
function offline() { if (useWallet.getState().server) useWallet.setState({ server: false }); if (get().live) set({ live: false }); }
const own = (things: Thing[]) => {
  const { items } = get(); set({ things, owned: things.map((o) => o.item) });
  const worn = Object.fromEntries(things.flatMap((o) => { const i = o.worn && items.find((e) => e.id === o.item); return i ? [[i.kind, i.id]] : []; })), { worn: was, set: dress } = useThings.getState();
  // the figure is made anew with every change, so only a real one counts
  if (Object.keys({ ...worn, ...was }).some((k) => worn[k] !== was[k as keyof typeof was])) dress(worn);
};

/** One after the other: an older balance never comes after a newer one. */
let line: Promise<unknown> = Promise.resolve();
const queued = <T,>(f: () => Promise<T>): Promise<T> => { const p = line.then(f); line = p.catch(() => undefined); return p; };
/** Actions of which nobody knows whether they were done: whoever tries the same again uses the same key. */
const open = new Map<string, string>();
const tokenNow = () => { const { token, problem } = useProfile.getState(); return problem ? null : token; };
let timer = 0;
const soon = (ms: number) => { clearTimeout(timer); timer = window.setTimeout(() => void refresh(), ms); };

/** `later`: when nobody answers it is sent again by itself, with the same key. */
export function send<T = object>(path: string, body: Record<string, unknown> = {}, later = false): Promise<Reply<T>> {
  const id = `${path} ${JSON.stringify(body)}`, key = (!later && open.get(id)) || newKey();
  return queued(async () => {
    const token = tokenNow(); if (!token) return { ok: false, error: 'token' };
    const r = await act<T>(path, token, body, key);
    if (tokenNow() !== token) return r;
    if (r.ok) { open.delete(id); if (r.wallet) take(r.wallet); return r; }
    if (r.error !== 'away') { open.delete(id); return r; }
    if (later) set((s) => ({ queue: [...s.queue, { path, body, key, at: Date.now() }].slice(-MOST) })); else open.set(id, key);
    offline(); soon(5000);
    return r;
  });
}
export const read = <T,>(path: string): Promise<Reply<T>> => { const token = tokenNow(); return token ? ask<T>('GET', path, token) : Promise.resolve({ ok: false, error: 'token' }); };

/** What waits goes first. False when nobody answers. */
async function flush(token: string): Promise<boolean> {
  let full = false;
  for (const w of get().queue) {
    if (full && isFind(w.body)) continue;
    if (Date.now() - w.at < KEPT || isFind(w.body)) {
      const r = await act(w.path, token, w.body, w.key, []);
      if (tokenNow() !== token) return false;
      if (!r.ok && r.error === 'away') return false;
      // wins may not come faster than one can fight
      // nothing more today: a find stays until there is
      if (!r.ok && r.error === 'day' && isFind(w.body)) { full = true; continue; }
      // a server that is older than the story does not know this reward yet
      if (!r.ok && r.error === 'claim' && w.body.kind === 'tale') continue;
      if (!r.ok && (r.error === 'soon' || r.error === 'rate')) { soon(Math.max(1000, r.wait ?? LOOK)); return true; }
    }
    set((s) => ({ queue: s.queue.filter((e) => e.key !== w.key) }));
  }
  return true;
}
let turn: Promise<void> | null = null;
/** Asks the server for everything. The first time ever the save goes ahead, since the account is opened from it. */
export const refresh = (): Promise<void> => (turn ??= look().finally(() => { turn = null; }));
/** The same when something has changed since the last question was asked. */
const afresh = (): void => { void (turn ? turn.then(refresh) : refresh()); };
async function look() {
  if (!tokenNow() && !useProfile.getState().nick) return;
  if (!get().opened) {
    const { sync } = useProfile.getState();
    for (let i = 0; i < 2 && (!i || useProfile.getState().dirty); i++) await sync();
    const { away, dirty } = useProfile.getState(); if (away || dirty) return;
  }
  const token = tokenNow(); if (!token) return;
  const here = await queued(async () => {
    if (!await flush(token)) { if (tokenNow() === token) offline(); return false; }
    const r = await ask<Wallet>('GET', '/wallet', token);
    if (tokenNow() !== token) return false;
    if (r.ok) take(r.value); else if (r.error !== 'rate') offline();
    return r.ok;
  });
  if (here) await Promise.all([loadShop(), loadMissions()]);
}
export async function loadShop() {
  const r = await read<{ items: Item[]; things: Thing[]; offered: string[] }>('/shop');
  if (r.ok && Array.isArray(r.value.items) && Array.isArray(r.value.things)) { set({ items: r.value.items, offered: r.value.offered ?? [] }); own(r.value.things); }
}
export async function loadMissions() {
  const r = await read<{ made: Mission[]; doing: Mission[] }>('/missions/mine');
  if (r.ok && Array.isArray(r.value.made) && Array.isArray(r.value.doing)) set({ made: r.value.made, doing: r.value.doing });
}
/** One has got further with a mission: the city says so. */
export function hearMission(m: { id: string; state: string; seen: number[]; began?: number; time?: number }) {
  set((s) => ({ doing: s.doing.map((e) => (e.id === m.id && e.part ? { ...e, part: { ...e.part, state: m.state, seen: m.seen, began: m.began === undefined ? null : e.part.began ?? m.began, time: m.time ?? null } } : e)) }));
  if (m.state !== 'IN_PROGRESS') afresh();
}
/** Missions somebody is on just now. */
export const running = (all: readonly Mission[], now = Date.now()): Mission[] => all.filter((m) => m.part && ['ACCEPTED', 'IN_PROGRESS'].includes(m.part.state) && m.part.until > now);

export type Claim = 'fight' | 'boss' | 'rival' | 'player' | 'provoked' | 'offered' | 'attacked' | 'arena' | 'masked' | 'street' | 'tough' | 'file' | 'set' | 'tale';
/** What has really moved, and what there is to say about it. */
export interface Moved { n: number; why: string; /** nothing was moved now, but it can be asked for again */ later?: boolean }
const LATER = 'Der Server antwortet nicht. Das wird nachgereicht, sobald er wieder da ist.';
const SLOW = 'Die Verwaltung zahlt später, spätestens morgen.';
const unpaid = (r: Refusal): Moved => ({ n: 0, why: r.error === 'away' ? LATER : wrong(r), ...((r.error === 'soon' || r.error === 'day') && { later: true }) });
/** Finds the server has not written down yet are handed in one after the other, see `flush`. */
function handIn(files: readonly string[], kind = 'file') {
  set(({ queue }) => ({ queue: [...queue, ...files.filter((file) => !queue.some((w) => isFind(w.body) && w.body.file === file)).map((file) => ({ path: '/wallet/claim', body: { kind, won: true, file }, key: newKey(), at: Date.now() }))].slice(-MOST) }));
}
function local(kind: Claim, won: boolean): number {
  const w = useWallet.getState();
  if (kind === 'provoked' || kind === 'offered' || kind === 'attacked' || kind === 'arena') return w.settle(kind, false, won ? 0 : 1);
  if (kind === 'masked') return w.settle('provoked', true, won ? 0 : 1);
  if (kind === 'street' || kind === 'tough') return w.brawl(won, kind === 'tough');
  return won ? w.earn(kind) : 0;
}
/** After a fight that is won or lost, or for a found file. A draw is nothing to report. */
export async function claim(kind: Claim, won: boolean, file?: string): Promise<Moved> {
  if (!get().live) return { n: local(kind, won), why: '' };
  // the reward of a district is asked for again by whoever wants it, everything else goes again by itself
  const r = await send<{ moved: number }>('/wallet/claim', { kind, won, ...(file && { file }) }, kind !== 'set');
  if (r.ok) return { n: r.value.moved, why: '' };
  if (kind === 'set') { if (r.missing) { handIn(r.missing); afresh(); } return { n: 0, why: wrong(r), ...(r.error !== 'again' && { later: true }) }; }
  if ((kind === 'file' || kind === 'tale') && file && ['soon', 'day', 'rate', ...(kind === 'tale' ? ['claim'] : [])].includes(r.error)) { handIn([file], kind); if (r.wait) soon(r.wait); return { n: 0, why: SLOW }; }
  return unpaid(r);
}
/** The piggy bank of the square is full and the player has helped. Whoever has a profile is paid by the server, which has seen it: `paid` is what it gave. */
export function shareOut(paid?: number): Moved {
  if (!get().live) return { n: useWallet.getState().earn('fest'), why: '' };
  if (paid) afresh();
  return { n: paid ?? 0, why: paid ? '' : paid === 0 ? 'Für heute hast Du genug davon eingesteckt.' : 'Die Stadt war kurz nicht erreichbar. Dafür gibt es leider nichts.' };
}
/** Pays for something: empty when it is paid, otherwise what to say. What was bought comes only after that. */
export async function pay(kind: 'tip' | 'tour' | 'rival' | 'file' | 'energy' | 'taxi' | 'vending' | 'stall' | `rocket-${string}`, price: number): Promise<string> {
  if (!get().live) return useWallet.getState().spend(price) ? '' : wrong({ ok: false, error: 'poor' });
  const r = await send('/wallet/spend', { kind });
  return r.ok ? '' : wrong(r);
}
/** A job of the city. Whoever begins it without a line is paid without one. */
export function startJob(kind: JobKind): { done(): Promise<Moved> } {
  const began = get().live ? send<{ id: string }>('/jobs/start', { kind }) : null;
  return { done: async () => {
    const r = await began;
    if (r?.ok) { const d = await send<{ moved: number }>('/jobs/done', { id: r.value.id }, true); return d.ok ? { n: d.value.moved, why: '' } : unpaid(d); }
    if (r && r.error !== 'away') return unpaid(r);
    return get().live ? { n: 0, why: 'Der Auftrag begann ohne Server und zählt dort nicht.' } : { n: useWallet.getState().earn('job'), why: '' };
  } };
}
export const buy = async (item: string): Promise<Reply<{ item: string; bound: boolean }>> => { const r = await send<{ item: string; bound: boolean }>('/shop/buy', { item }); if (r.ok) await loadShop(); return r; };
export const wear = async (kind: Item['kind'], item: string | null): Promise<Reply<{ things: Thing[] }>> => { const r = await send<{ things: Thing[] }>('/shop/wear', { kind, item }); if (r.ok) own(r.value.things); return r; };
export const readMarket = (q: { kind?: string; item?: string; sort: 'new' | 'price'; page: number }) => read<{ offers: Offer[]; next: number | null }>(`/market?${new URLSearchParams(Object.entries(q).flatMap(([k, v]) => (v === '' || v === undefined ? [] : [[k, String(v)]])))}`);

/** For the start of the program, after the profile. */
export function startEconomy(): void {
  const clear = () => { open.clear(); clearTimeout(timer); if (useWallet.getState().server) useWallet.setState({ server: false }); set({ ...NOBODY }); useThings.getState().set({}); };
  if (get().nick && get().nick !== useProfile.getState().nick) clear();
  set({ nick: useProfile.getState().nick });
  useProfile.subscribe(({ nick, token, problem }, was) => {
    // another player; whoever only takes another name keeps the login
    if (nick !== was.nick) { if (token !== was.token || !token) clear(); set({ nick }); }
    if (problem && problem !== was.problem) offline();
    if (token && (token !== was.token || (!problem && was.problem))) afresh();
  });
  void refresh();
  let n = 0; setInterval(() => { if (document.visibilityState === 'visible' && (!get().live || ++n % 4 === 0)) void refresh(); }, LOOK);
}
