import { create } from 'zustand';
import { readJson, writeJson } from '@/services/storage';
import { sanitizeWorn, type Worn } from '@/world/actor/wear';

export const THINGS_KEY = 'political-kombat/things/1';
interface Store { /** what the own figure wears of the things from the shop; the server knows what is owned */ worn: Worn; set(worn: Worn): void }
export const useThings = create<Store>()((set) => ({
  worn: sanitizeWorn(readJson(THINGS_KEY)),
  set: (value) => { const worn = sanitizeWorn(value); writeJson(THINGS_KEY, worn); set({ worn }); },
}));
