import { create } from 'zustand';
import { asNumber, asObject, readJson, writeJson } from '@/services/storage';
import { BOARDS } from '@/world/city/places';
import { EGG_SETS, EGGS, prizeOf } from '@/world/guide/eggs';
import { FILES } from '@/world/guide/guide';

const KEY = 'political-kombat/guide/1';
/** Everything that can be found once: the files, the odd things in the street, and the reward for each district of them. */
const FINDS = [...FILES, ...EGGS, ...EGG_SETS.map((s) => ({ id: prizeOf(s) }))];
/** What the robots have told and shown: what of FINDS was found, famous places of the tour, how many tips, and how many jobs were taken. */
export interface Guided { found: readonly string[]; shown: readonly string[]; tips: number; jobs: number }
const known = (v: unknown, all: readonly { id: string }[]): string[] => (Array.isArray(v) ? all.map((e) => e.id).filter((id) => v.includes(id)) : []);
export function sanitizeGuide(raw: unknown): Guided { const r = asObject(raw); return { found: known(r.found, FINDS), shown: known(r.shown, BOARDS), tips: Math.floor(asNumber(r.tips, 0, 0, 9999)), jobs: Math.floor(asNumber(r.jobs, 0, 0, 999_999)) }; }

interface GuideStore extends Guided { mark(patch: Partial<Guided>): void; reset(): void }
export const useGuide = create<GuideStore>()((set) => ({
  ...sanitizeGuide(readJson(KEY)),
  mark: (patch) => set((s) => sanitizeGuide({ ...s, ...patch })),
  reset: () => set(sanitizeGuide(null)),
}));
useGuide.subscribe((s) => writeJson(KEY, sanitizeGuide(s)));
