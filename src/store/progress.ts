import { create } from 'zustand';
import { CHARACTER_IDS } from '@/game/characters/roster';
import { asNumber, asObject, readJson, writeJson } from '@/services/storage';

export interface Progress {
  fights: number;
  wins: number;
  finishers: number;
  /** longest combo ever landed by the player */
  combo: number;
  /** finished arcade runs per character */
  arcade: Record<string, number>;
  survival: { best: number; by: string };
  tournaments: number;
  /** number of finished story chapters */
  story: number;
}
const KEY = 'political-kombat/progress/1';
const count = (v: unknown, max = 1e6) => Math.floor(asNumber(v, 0, 0, max));

export function sanitizeProgress(raw: unknown): Progress {
  const r = asObject(raw), a = asObject(r.arcade), s = asObject(r.survival);
  return {
    fights: count(r.fights), wins: count(r.wins), finishers: count(r.finishers), combo: count(r.combo, 999), tournaments: count(r.tournaments), story: count(r.story, 99),
    arcade: Object.fromEntries(CHARACTER_IDS.map((id) => [id, count(a[id])]).filter(([, n]) => n)),
    survival: { best: count(s.best, 9999), by: CHARACTER_IDS.includes(s.by as string) ? (s.by as string) : '' },
  };
}

interface ProgressStore extends Progress {
  recordFight(r: { won: boolean; finisher: boolean; combo: number }): void;
  finishArcade(id: string): void;
  /** returns true for a new record */
  recordSurvival(by: string, rounds: number): boolean;
  winTournament(): void;
  finishChapter(n: number): void;
  clear(): void;
}

export const useProgress = create<ProgressStore>()((set, get) => ({
  ...sanitizeProgress(readJson(KEY)),
  recordFight: ({ won, finisher, combo }) => set((s) => ({ fights: s.fights + 1, wins: s.wins + (won ? 1 : 0), finishers: s.finishers + (finisher ? 1 : 0), combo: Math.max(s.combo, combo) })),
  finishArcade: (id) => set((s) => ({ arcade: { ...s.arcade, [id]: (s.arcade[id] ?? 0) + 1 } })),
  recordSurvival: (by, best) => { const better = best > get().survival.best; if (better) set({ survival: { best, by } }); return better; },
  winTournament: () => set((s) => ({ tournaments: s.tournaments + 1 })),
  finishChapter: (n) => set((s) => ({ story: Math.max(s.story, n) })),
  clear: () => set(sanitizeProgress(null)),
}));
useProgress.subscribe((s) => writeJson(KEY, sanitizeProgress(s)));
