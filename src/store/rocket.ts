import { create } from 'zustand';
import { asBool, asNumber, asObject, readJson, writeJson } from '@/services/storage';
import { endOf } from '@/world/rocket/links';
import { ALL, FRESH, FUEL, PARTS, type Rocket } from '@/world/rocket/plan';

const KEY = 'political-kombat/rocket/1';
/** With so many of the first five parts somebody had built as much as with so many of today's ten. */
const ONCE = [0, 2, 3, 4, 7, PARTS.length];
export function sanitizeRocket(raw: unknown): Rocket {
  const r = asObject(raw), got = Array.isArray(r.got) ? (r.got as unknown[]) : [], count = (v: unknown, most: number) => Math.floor(asNumber(v, 0, 0, most));
  // a save without a tank is from before there were ten parts
  const built = r.begun === true && r.fuel === undefined ? ONCE[count(r.built, 5)] : count(r.built, PARTS.length), been = Array.isArray(r.been) ? (r.been as unknown[]) : [];
  return {
    begun: asBool(r.begun, false), got: ALL.filter((p, i) => 'find' in p.how && (got.includes(p.id) || i < built)).map((p) => p.id), built, jobs: count(r.jobs, 999), street: count(r.street, 999), arena: count(r.arena, 999), lights: count(r.lights, 999),
    suited: asBool(r.suited, false) && got.includes('anzug'), fuel: count(r.fuel, 100), checked: asBool(r.checked, false), aloft: typeof r.aloft === 'string' ? endOf(r.aloft) : null, starts: count(r.starts, 99_999), been: (['lobby', 'lt'] as const).filter((e) => been.includes(e)), flights: count(r.flights, 99_999),
  };
}
interface RocketStore extends Rocket {
  mark(patch: Partial<Rocket>): void;
  /** something was done that a part is given for; before the site is taken over nobody counts */
  count(what: 'jobs' | 'street' | 'arena' | 'lights'): void;
  reset(): void;
  /** for the admin: everything is there and built */
  finish(): void;
}
/** How far somebody is with their rocket. It is kept in this browser, like the finds in the street. */
export const useRocket = create<RocketStore>()((set) => ({
  ...sanitizeRocket(readJson(KEY)),
  mark: (patch) => set((s) => sanitizeRocket({ ...s, ...patch })),
  count: (what) => set((s) => (s.begun ? { [what]: s[what] + 1, /* whoever works for the city gets fuel once there is a tank for it */ ...(what === 'jobs' && s.built >= PARTS.length && { fuel: Math.min(100, s.fuel + FUEL.job) }) } : s)),
  reset: () => set(FRESH),
  finish: () => set({ begun: true, got: ALL.filter((p) => 'find' in p.how).map((p) => p.id), built: PARTS.length, fuel: 100, checked: true }),
}));
useRocket.subscribe((s) => writeJson(KEY, sanitizeRocket(s)));
