import { create } from 'zustand';
import { adminToken } from '@/app/admin';
import { ask, type Reply } from '@/services/economy';
import { type Levels, type Lit, parseLife, SENT, type Told } from '@/world/city/life';
import { send } from './economy';
import { useProfile } from './profile';

interface Life {
  /** what the server says of the districts; empty without one, and then nothing is broken */ all: readonly Told[];
  /** how far a district is shown to the admin instead, only in this browser */ shown: Levels | null;
  /** the places that are repaired in what is shown */ lit: Lit;
  hear(now: readonly Told[]): void;
  load(): Promise<void>;
}
/** How far the districts of Berlin have come back to life. */
export const useLife = create<Life>()((set) => ({
  all: [], shown: null, lit: {},
  // what is said to everybody lacks what one player has done
  hear: (now) => { if (now.length) set(({ all }) => ({ all: now.map((d) => ({ ...all.find((e) => e.id === d.id), ...d })) })); },
  load: async () => { const r = await ask<{ districts: unknown }>('GET', '/life', useProfile.getState().token ?? ''); if (r.ok) useLife.getState().hear(parseLife(r.value.districts)); },
}));
/** The player repairs something. Only the server knows whether that counts. */
export async function repair(district: string, spot: string): Promise<Reply<{ points: number }>> {
  const r = await send<{ points: number; districts: unknown }>('/life/do', { district, spot }); if (r.ok) useLife.getState().hear(parseLife(r.value.districts));
  return r;
}
/** The admin sets how far a district is, for everybody. */
export async function putLife(district: string, levels: Levels): Promise<Reply<object>> {
  const r = await ask<{ districts: unknown }>('PUT', '/admin/life', adminToken() ?? '', { district, points: SENT.map((c) => Math.round(levels[c] * 100)) }); if (r.ok) useLife.getState().hear(parseLife(r.value.districts));
  return r;
}
