import { create } from 'zustand';
import { asNumber, asObject, readJson, writeJson } from '@/services/storage';
import { ARENAS } from '@/world/city/arenas';
import { DISTRICTS, type Light, lightKey, lightPrize, parseWalk, type Walked } from '@/world/city/life';
import { BOARDS } from '@/world/city/places';
import { ROOFS } from '@/world/city/roofs';
import { GIVEN, NOTES } from '@/world/guide/droneTexts';
import { EGG_SETS, EGGS, prizeOf } from '@/world/guide/eggs';
import { FILES } from '@/world/guide/guide';
import { JOB_KINDS } from '@/world/guide/jobs';
import { BAGS } from '@/world/guide/lobby';
import { START } from '@/world/guide/poll';
import { LAST } from '@/world/guide/tale';
import { STAMPED } from '@/world/guide/workerTexts';
import { PARTY } from '@/world/under/club';

const KEY = 'political-kombat/guide/1';
/** Everything that can be found once: the files, the odd things in the street, the stamps of the robots that work, the presents that drones bring, what is written on roofs, and the reward for each district of them. */
const FINDS = [...FILES, ...EGGS, PARTY, ...STAMPED, ...GIVEN, ...NOTES, ...EGG_SETS.map((s) => ({ id: prizeOf(s) })), ...DISTRICTS.map((d) => ({ id: lightPrize(d.id) }))];
/** Famous places and parties on roofs that somebody can have been to. Memorials are not collected. */
const SIGHTS = [...BOARDS.filter((b) => !b.calm), ...ROOFS.map((r) => ({ id: `dach-${r.id}` }))], KINDS = JOB_KINDS.map((id) => ({ id })), LIGHTS = DISTRICTS.flatMap((d) => d.spots.map((s) => lightKey(d.id, s.id)));
/** What the robots have told and shown: what of FINDS was found, famous places of the tour, how many tips, and how many jobs were taken. */
export interface Guided { found: readonly string[]; shown: readonly string[]; tips: number; jobs: number; /** the arenas somebody has won in */ arenas: Readonly<Record<string, ArenaWins>>; /** where they have been, and the kinds of jobs they have done */ seen: readonly string[]; done: readonly string[]; /** how often they have repaired each place, where it stays light for them; null as long as nobody knows */ light: Light | null; /** where they have walked by, which is light for them as well */ walked: Walked; /** chapters of the story of the light that are over */ tale: number; /** briefcases of the lobby they have caught in this round, and rounds that are over */ bags: readonly string[]; hunts: number; /** what Berlin thinks of them, in per cent, and the last Sunday that was counted, as a number of days */ poll: number; sunday: number }
/** How many different opponents have been beaten in an arena, and the day (since 1970) of the last win that was paid. */
export interface ArenaWins { wins: number; day: number }
export const LEVELS = 5;
export const today = (now = Date.now()): number => Math.floor(now / 86_400_000);
function arenas(v: unknown): Record<string, ArenaWins> {
  const r = asObject(v);
  return Object.fromEntries(ARENAS.flatMap(({ id }) => { const a = asObject(r[id]), wins = Math.floor(asNumber(a.wins, 0, 0, LEVELS)); return wins ? [[id, { wins, day: Math.floor(asNumber(a.day, 0, 0, 99_999)) }]] : []; }));
}
function lights(v: unknown): Light { const r = asObject(v); return Object.fromEntries(LIGHTS.flatMap((id) => { const n = Math.floor(asNumber(r[id], 0, 0, 999_999)); return n ? [[id, n]] : []; })); }
const known = (v: unknown, all: readonly { id: string }[]): string[] => (Array.isArray(v) ? all.map((e) => e.id).filter((id) => v.includes(id)) : []);
/** A place a robot has led to counts as one somebody has been to: until 0.18 nothing else was written down. */
export function sanitizeGuide(raw: unknown): Guided { const r = asObject(raw), list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []); return { found: known(r.found, FINDS), shown: known(r.shown, BOARDS), tips: Math.floor(asNumber(r.tips, 0, 0, 9999)), jobs: Math.floor(asNumber(r.jobs, 0, 0, 999_999)), arenas: arenas(r.arenas), seen: known([...list(r.seen), ...list(r.shown)], SIGHTS), done: known(r.done, KINDS), light: r.light && typeof r.light === 'object' ? lights(r.light) : null, walked: parseWalk(r.walked), tale: Math.floor(asNumber(r.tale, 0, 0, LAST)), bags: known(r.bags, BAGS), hunts: Math.floor(asNumber(r.hunts, 0, 0, 999_999)), poll: Math.round(asNumber(r.poll, START, 1, 99)), sunday: Math.floor(asNumber(r.sunday, 0, 0, 99_999)) }; }

interface GuideStore extends Guided { mark(patch: Partial<Guided>): void; reset(): void }
export const useGuide = create<GuideStore>()((set) => ({
  ...sanitizeGuide(readJson(KEY)),
  mark: (patch) => set((s) => sanitizeGuide({ ...s, ...patch })),
  reset: () => set(sanitizeGuide(null)),
}));
useGuide.subscribe((s) => writeJson(KEY, sanitizeGuide(s)));
