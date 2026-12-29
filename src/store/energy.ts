import { create } from 'zustand';
import { BOSS_IDS } from '@/game/characters/roster';
import { asNumber, asObject, readJson, writeJson } from '@/services/storage';

const KEY = 'political-kombat/energy/1';
/** Strength for fights in Berlin. `minutes`: until it is full again all by itself, from nothing; the other numbers are what a fight takes. */
export const ENERGY = { most: 100, /** what the large battery adds */ plus: 25, minutes: 50, fight: 10, boss: 25, /** for everybody who is beaten in the street */ street: 4 } as const;
const MS = (ENERGY.minutes * 60_000) / ENERGY.most;

/** `energy` is what there was at the time `at`; since then it has grown. */
export interface Charge { energy: number; at: number }
/** A clock that was set back does not make anybody wait longer. */
export const sanitizeEnergy = (raw: unknown, now: number): Charge => { const r = asObject(raw); return { energy: asNumber(r.energy, ENERGY.most, 0, ENERGY.most + ENERGY.plus), at: asNumber(r.at, now, 0, now) }; };
export const energyAt = ({ energy, at, most = ENERGY.most }: Charge & { most?: number }, now: number): number => Math.min(most, energy + Math.max(0, now - at) / MS);
/** What a fight takes. Whoever wears a mask fights like a boss, which is only known once it has come off. */
export const effort = (id: string, masked = false): number => (masked || BOSS_IDS.includes(id) ? ENERGY.boss : ENERGY.fight);
/** Minutes until there is so much. */
export const minutesTo = (c: Charge & { most?: number }, much: number, now: number): number => Math.ceil(Math.max(0, much - energyAt(c, now)) * MS / 60_000);

interface EnergyStore extends Charge { /** how much fits in */ most: number; /** is there enough for this? */ has(much: number): boolean; use(much: number): void; /** something to eat, or a rest */ add(much: number): void; fill(): void }
export const useEnergy = create<EnergyStore>()((set, get) => ({
  ...sanitizeEnergy(readJson(KEY), Date.now()), most: ENERGY.most,
  has: (much) => energyAt(get(), Date.now()) >= much,
  use: (much) => { const now = Date.now(); set({ energy: Math.max(0, energyAt(get(), now) - much), at: now }); },
  add: (much) => { const now = Date.now(); set({ energy: Math.min(get().most, energyAt(get(), now) + much), at: now }); },
  fill: () => set((s) => ({ energy: s.most, at: Date.now() })),
}));
useEnergy.subscribe(({ energy, at }) => writeJson(KEY, { energy, at }));
