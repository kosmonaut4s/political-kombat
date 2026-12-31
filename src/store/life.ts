import { useMemo } from 'react';
import { create } from 'zustand';
import { adminToken } from '@/app/admin';
import { ask, type Reply } from '@/services/economy';
import { DISTRICTS, type Levels, type Lit, lightKey, lightPrize, ownLife, parseLife, SENT, stageOf, type Told } from '@/world/city/life';
import type { Moment } from '@/world/view/LightRun';
import { claim, type Moved, send } from './economy';
import { useGuide } from './guide';
import { useProfile } from './profile';

interface Life {
  /** what all players have done for the districts together; empty without a server */ all: readonly Told[];
  /** how far a district is shown to the admin instead, only in this browser */ shown: Levels | null;
  /** the places that are repaired in what is shown */ lit: Lit;
  /** what has just been brought back, as long as the chain lasts */ moment: Moment | null;
  hear(now: readonly Told[]): void;
  load(): Promise<void>;
}
/** What all players have done for the districts of Berlin. How far somebody sees them is their own, see `light` in store/guide.ts. */
export const useLife = create<Life>()((set) => ({
  all: [], shown: null, lit: {}, moment: null,
  // what is said to everybody lacks what one player has done
  hear: (now) => {
    if (!now.length) return; set(({ all }) => ({ all: now.map((d) => ({ ...all.find((e) => e.id === d.id), ...d })) }));
    // whoever has repaired something before it stood in their save
    const { light, mark } = useGuide.getState(), own = now.flatMap((d) => (d.own ?? []).map((s) => lightKey(d.id, s))); if (light === null && own.length) mark({ light: own });
  },
  load: async () => { const r = await ask<{ districts: unknown }>('GET', '/life', useProfile.getState().token ?? ''); if (r.ok) useLife.getState().hear(parseLife(r.value.districts)); },
}));
/** How far the districts are for whoever plays here: their own light, or what the admin has a look at. */
export function mineNow(): Told[] { const { shown, lit } = useLife.getState(); return shown ? DISTRICTS.map(({ id }) => ({ id, levels: shown, stage: stageOf(shown), lit })) : ownLife(useGuide.getState().light); }
export function useMine(): Told[] {
  const shown = useLife((s) => s.shown), lit = useLife((s) => s.lit), light = useGuide((s) => s.light)?.join() ?? '';
  return useMemo(() => (shown ? DISTRICTS.map(({ id }) => ({ id, levels: shown, stage: stageOf(shown), lit })) : ownLife(light.split(','))), [shown, lit, light]);
}
/** A place is light for this player from now on. False when it was before. */
export function lightUp(district: string, spot: string): boolean {
  const { light, mark } = useGuide.getState(), key = lightKey(district, spot); if (light?.includes(key)) return false;
  mark({ light: [...(light ?? []), key] }); return true;
}
/** Adds a repair to what all players have done, and says how much that was. What the server has seen this week already is not sent again. */
export async function share(district: string, spot: string): Promise<number> {
  const d = useLife.getState().all.find((e) => e.id === district); if (!d?.done || d.done.includes(spot)) return 0;
  const r = await send<{ points: number; districts: unknown }>('/life/do', { district, spot }); if (!r.ok) return 0;
  useLife.getState().hear(parseLife(r.value.districts)); return r.value.points;
}
/** The district somebody can have the reward for: all of it is light, and where there is a server, `live`, it has seen every repair. */
export const lightDue = (light: readonly string[] | null, found: readonly string[], all: readonly Told[], live: boolean): string | undefined => DISTRICTS.find(({ id, spots }) => !found.includes(lightPrize(id)) && spots.every((s) => light?.includes(lightKey(id, s.id)) && (!live || all.find((d) => d.id === id)?.own?.includes(s.id))))?.id;
/** Takes it, once. What did not work now can be asked for again. */
export async function takeLight(district: string): Promise<Moved> {
  const id = lightPrize(district), r = await claim('set', true, id); if (!r.later) { const { found, mark } = useGuide.getState(); mark({ found: [...found, id] }); }
  return r;
}
/** The admin sets how far a district is, for everybody. */
export async function putLife(district: string, levels: Levels): Promise<Reply<object>> {
  const r = await ask<{ districts: unknown }>('PUT', '/admin/life', adminToken() ?? '', { district, points: SENT.map((c) => Math.round(levels[c] * 100)) }); if (r.ok) useLife.getState().hear(parseLife(r.value.districts));
  return r;
}
