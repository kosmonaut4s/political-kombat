import { create } from 'zustand';
import { ask, type ArenaList, type Reply, wrong } from '@/services/economy';
import { read, send, useEconomy } from './economy';

/** Who owns which arena, as the server says. null: it has not answered, and then every arena is free to fight in. */
export const useArenas = create<{ list: ArenaList | null }>()(() => ({ list: null }));
let asked = 0;
/** Also without a profile: then without what belongs to oneself. */
export async function loadArenas(): Promise<void> {
  // before the account is open a token must not be used: the first question opens it from the save, which has to arrive before that
  const n = ++asked, r = await (useEconomy.getState().live ? read<ArenaList>('/arenas') : ask<ArenaList>('GET', '/arenas', ''));
  if (n === asked) useArenas.setState({ list: r.ok && Array.isArray(r.value.arenas) ? r.value : null });
}
const act = async (path: string, arena: string): Promise<Reply<{ until: number }>> => { const r = await send<{ until: number }>(path, { arena, price: useArenas.getState().list?.price }); await loadArenas(); return r; };
export const buyArena = (id: string) => act('/arenas/buy', id);
export const extendArena = (id: string) => act('/arenas/extend', id);
/** What a fight there costs now: nothing without an owner, and nothing for the owner. */
export function entryOf(list: ArenaList | null, id: string): number { return list?.arenas.find((a) => a.id === id)?.owner && list.mine?.id !== id ? list.fee : 0; }

/**
 * Once before every fight in an arena, also before another round against the same opponent. `ok` false: no fight, and `why` says it. Nothing has to be said
 * after the fight. Without a profile, without an answer or in an arena the server does not know yet the fight is free.
 */
export async function enterArena(id: string): Promise<{ ok: boolean; paid: number; why: string }> {
  if (useEconomy.getState().live) {
    if (!useArenas.getState().list) await loadArenas();
    const r = await send<{ moved: number }>('/arenas/enter', { arena: id, fee: entryOf(useArenas.getState().list, id) });
    if (r.ok) return { ok: true, paid: Math.abs(r.value.moved), why: '' };
    if (r.error === 'price') await loadArenas();
    if (r.error === 'poor' || r.error === 'price') return { ok: false, paid: 0, why: wrong(r) };
  }
  return { ok: true, paid: 0, why: '' };
}
