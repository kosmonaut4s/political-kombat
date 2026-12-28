import { create } from 'zustand';
import { asBool, asObject, readJson, writeJson } from '@/services/storage';
import { RIVALS } from '@/world/fight/rivalList';

/** Which scenes of Berlin somebody has seen already: each of them is shown once. */
export interface Seen {
  arrived: boolean;
  /** opponents they have met, and those they have beaten */
  met: readonly string[];
  beaten: readonly string[];
  finale: boolean;
}
const KEY = 'political-kombat/scenes/1';
/** Only opponents there are, each of them once. */
const rivals = (v: unknown): string[] => (Array.isArray(v) ? RIVALS.map((r) => r.id).filter((id) => v.includes(id)) : []);

export function sanitizeScenes(raw: unknown): Seen {
  const r = asObject(raw);
  return { arrived: asBool(r.arrived, false), met: rivals(r.met), beaten: rivals(r.beaten), finale: asBool(r.finale, false) };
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
