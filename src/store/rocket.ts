import { create } from 'zustand';
import { asBool, asNumber, asObject, readJson, writeJson } from '@/services/storage';
import { ALL, FRESH, PARTS, type Rocket } from '@/world/rocket/plan';

const KEY = 'political-kombat/rocket/1';
export function sanitizeRocket(raw: unknown): Rocket {
  const r = asObject(raw), got = Array.isArray(r.got) ? (r.got as unknown[]) : [], count = (v: unknown, most: number) => Math.floor(asNumber(v, 0, 0, most));
  return { begun: asBool(r.begun, false), got: ALL.filter((p) => 'find' in p.how && got.includes(p.id)).map((p) => p.id), built: count(r.built, PARTS.length), jobs: count(r.jobs, 999), street: count(r.street, 999), arena: count(r.arena, 999), suited: asBool(r.suited, false) && got.includes('anzug'), flights: count(r.flights, 99_999) };
}
interface RocketStore extends Rocket {
  mark(patch: Partial<Rocket>): void;
  /** something was done that a part is given for; before the site is taken over nobody counts */
  count(what: 'jobs' | 'street' | 'arena'): void;
  reset(): void;
  /** for the admin: everything is there and built */
  finish(): void;
}
/** How far somebody is with their rocket. It is kept in this browser, like the finds in the street. */
export const useRocket = create<RocketStore>()((set) => ({
  ...sanitizeRocket(readJson(KEY)),
  mark: (patch) => set((s) => sanitizeRocket({ ...s, ...patch })),
  count: (what) => set((s) => (s.begun ? { [what]: s[what] + 1 } : s)),
  reset: () => set(FRESH),
  finish: () => set({ begun: true, got: ALL.filter((p) => 'find' in p.how).map((p) => p.id), built: PARTS.length }),
}));
useRocket.subscribe((s) => writeJson(KEY, sanitizeRocket(s)));
