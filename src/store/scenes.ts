import { create } from 'zustand';
import { asBool, asObject, readJson, writeJson } from '@/services/storage';
import { ARENAS } from '@/world/city/arenas';
import { RIVALS } from '@/world/fight/rivalList';
import { OFFICE_IDS } from '@/world/guide/office';

/** Which scenes of Berlin somebody has seen already: each of them is shown once. */
export interface Seen {
  arrived: boolean;
  /** opponents they have met, and those they have beaten */
  met: readonly string[];
  beaten: readonly string[];
  finale: boolean;
  /** films of the arenas: `arena-`, `champion-` and `owner-`, each with the id of one */
  films: readonly string[];
}
/** `fest` and its like: no film, but what the piggy bank is about was said once; `vote`: the film about the three doors; `deal`: the one about the coalition talks; `news`: the one about the walls that report everything; `night`: the one about the long night; `amt-`: the appointment to the step of that number */
const FILMS = [...ARENAS.flatMap(({ id }) => [`arena-${id}`, `champion-${id}`, `owner-${id}`]), 'fest', 'fest-files', 'fest-bear', 'fest-vote', 'fest-hole', 'vote', 'hole', 'deal', 'news', 'night', ...OFFICE_IDS];
const KEY = 'political-kombat/scenes/1';
/** Only opponents there are, each of them once. */
const rivals = (v: unknown): string[] => (Array.isArray(v) ? RIVALS.map((r) => r.id).filter((id) => v.includes(id)) : []);

export function sanitizeScenes(raw: unknown): Seen {
  const r = asObject(raw);
  return { arrived: asBool(r.arrived, false), met: rivals(r.met), beaten: rivals(r.beaten), finale: asBool(r.finale, false), films: Array.isArray(r.films) ? FILMS.filter((id) => (r.films as unknown[]).includes(id)) : [] };
}

interface ScenesStore extends Seen {
  mark(patch: Partial<Seen>): void;
  reset(): void;
}

export const useScenes = create<ScenesStore>()((set) => ({
  ...sanitizeScenes(readJson(KEY)),
  mark: (patch) => set((s) => sanitizeScenes({ ...s, ...patch })),
  reset: () => set(sanitizeScenes(null)),
}));
useScenes.subscribe((s) => writeJson(KEY, sanitizeScenes(s)));
