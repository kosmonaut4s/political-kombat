import { create } from 'zustand';

export interface Cheats {
  /** nothing hurts the player */
  god: boolean;
  energy: boolean;
  /** the player's hits are worth this many times as much */
  damage: 1 | 2 | 5 | 99;
  slow: boolean;
  fly: boolean;
  speed: 1 | 3 | 10;
  leap: boolean;
  /** how far one is in the city, to see what opens when; null: as far as one really is */
  reach: number | null;
  /** a cheat acted on the running fight: it does not count any more. Whoever begins a fight sets it to false. */
  used: boolean;
  /** the panel is open: whoever shows the fight or the world gives the keys to the menus meanwhile */
  open: boolean;
}
interface CheatStore extends Cheats { set(patch: Partial<Cheats>): void; /** everything off, the panel stays as it is */ reset(): void }

const OFF: Omit<Cheats, 'open'> = { god: false, energy: false, damage: 1, slow: false, fly: false, speed: 1, leap: false, reach: null, used: false };

/** Admin cheats. Deliberately not kept: after a reload everything is off. */
export const useCheats = create<CheatStore>()((set) => ({ ...OFF, open: false, set: (patch) => set(patch), reset: () => set((s) => ({ ...OFF, used: s.used })) }));
