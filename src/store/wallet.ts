import { create } from 'zustand';
import { asNumber, asObject, readJson, writeJson } from '@/services/storage';
import type { How } from '@/world/fight/rivalList';

export const WALLET_KEY = 'political-kombat/wallet/1';
/** Points of the game in this browser, worth no money. For every kind of meeting: what a win brings and what a defeat costs. */
export const CREDITS = { start: 100, most: 999_999, provoked: [25, 15], offered: [25, 15], attacked: [35, 10], /** one in an arena; each pays one win a day */ arena: [40, 15], masked: [120, 45], /** wins only: a fight of the other modes, one with a boss, a politician in Berlin, another player */ fight: 10, boss: 30, rival: 25, player: 20, /** a secret file that somebody has found, and a job that was done in time */ file: 30, job: 30, /** all the odd things of a district, once */ set: 100, /** the piggy bank is full, and one has helped */ fest: 40, /** the story of the light is told to its end, once */ tale: 60, /** a fight in the street without any question, and against one who had only looked harmless */ street: [8, 15], tough: [40, 15] } as const;
export const stake = (how: How, masked: boolean): readonly [win: number, loss: number] => CREDITS[masked ? 'masked' : how];

export const sanitizeWallet = (raw: unknown): { credits: number } => ({ credits: Math.floor(asNumber(asObject(raw).credits, CREDITS.start, 0, CREDITS.most)) });

interface WalletStore {
  credits: number;
  /** The number is the balance on the server (store/economy.ts): nothing here changes it then. */
  server: boolean;
  /** After a fight with a passer-by. `winner` as in the fight: 0 the player, 1 the opponent, everything else a draw. Gives back what has really moved: nobody owes anything. */
  settle(how: How, masked: boolean, winner: number): number;
  /** After a won fight that costs nothing when it is lost. Gives back what has really moved. */
  earn(kind: 'fight' | 'boss' | 'rival' | 'player' | 'file' | 'job' | 'set' | 'fest' | 'tale'): number;
  /** After a fight in the middle of the street. Gives back what has really moved. */
  brawl(won: boolean, tough: boolean): number;
  /** Pays for something. False, and nothing is taken, if there is not enough. */
  spend(price: number): boolean;
  reset(): void;
}
export const useWallet = create<WalletStore>()((set, get) => ({
  ...sanitizeWallet(readJson(WALLET_KEY)), server: false,
  settle: (how, masked, winner) => {
    const { credits: old } = get(), [win, loss] = stake(how, masked), { credits } = sanitizeWallet({ credits: old + (winner === 0 ? win : winner === 1 ? -loss : 0) });
    set({ credits }); return credits - old;
  },
  earn: (kind) => { const { credits: old } = get(), { credits } = sanitizeWallet({ credits: old + CREDITS[kind] }); set({ credits }); return credits - old; },
  brawl: (won, tough) => { const [win, loss] = CREDITS[tough ? 'tough' : 'street'], { credits: old } = get(), { credits } = sanitizeWallet({ credits: old + (won ? win : -loss) }); set({ credits }); return credits - old; },
  spend: (price) => { const { credits } = get(); if (credits < price) return false; set({ credits: credits - price }); return true; },
  reset: () => { if (!get().server) set({ credits: CREDITS.start }); },
}));
useWallet.subscribe(({ credits }) => writeJson(WALLET_KEY, { credits }));
