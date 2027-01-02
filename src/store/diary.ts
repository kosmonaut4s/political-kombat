import { create } from 'zustand';
import { asNumber, asObject, readJson, writeJson } from '@/services/storage';
import { type Bulletin, bulletinOf, COUNTED, type Deeds, type Diary, noted, turnedTo, yesterday } from '@/world/guide/bulletin';
import type { Heard } from '@/world/guide/poll';

/** What this player has done in Berlin today and the day before, for the news of the next day; and what the server knows of everybody, which is never kept. */
interface DiaryStore extends Diary { all: { day: number; n: Deeds } | null; note(what: Heard, day: number): void; /** the news of this day have been shown */ see(day: number): void; hear(all: { day: number; n: Deeds } | null): void }
const KEY = 'political-kombat/diary/1';
export const deedsOf = (raw: unknown): Deeds => { const o = asObject(raw); return Object.fromEntries(COUNTED.map((d) => [d, Math.floor(asNumber(o[d], 0, 0, 1e9))] as const).filter(([, n]) => n > 0)); };
export function sanitizeDiary(raw: unknown): Diary { const r = asObject(raw), b = asObject(r.before), day = (v: unknown) => Math.floor(asNumber(v, 0, 0, 1e6)); return { day: day(r.day), today: deedsOf(r.today), before: { day: day(b.day), n: deedsOf(b.n) }, seen: day(r.seen) }; }

export const useDiary = create<DiaryStore>()((set) => ({
  ...sanitizeDiary(readJson(KEY)), all: null,
  note: (what, day) => set((s) => noted(s, day, what)), see: (day) => set((s) => ({ ...turnedTo(s, day), seen: day })), hear: (all) => set({ all }),
}));
useDiary.subscribe((s) => writeJson(KEY, sanitizeDiary(s)));

let last: { s: DiaryStore; day: number; b: Bulletin } | null = null;
/** What is in the news on this day. Asked for with every picture, so it is only put together when something has changed. */
export function newsOf(day: number): Bulletin { const s = useDiary.getState(); if (last?.s !== s || last.day !== day) last = { s, day, b: bulletinOf(yesterday(s, day, s.all), day) }; return last.b; }
