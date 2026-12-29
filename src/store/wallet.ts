import { create } from 'zustand';
import { asNumber, asObject, readJson, writeJson } from '@/services/storage';
import type { How } from '@/world/fight/rivalList';

export const WALLET_KEY = 'political-kombat/wallet/1';
/** Points of the game in this browser, worth no money. For every kind of meeting: what a win brings and what a defeat costs. */
export const CREDITS = { start: 100, most: 999_999, provoked: [25, 15], offered: [25, 15], attacked: [35, 10], masked: [120, 45], /** wins only: a fight of the other modes, one with a boss, a politician in Berlin, another player */ fight: 10, boss: 30, rival: 25, player: 20 } as const;
export const stake = (how: How, masked: boolean): readonly [win: number, loss: number] => CREDITS[masked ? 'masked' : how];

export const sanitizeWallet = (raw: unknown): { credits: number } => ({ credits: Math.floor(asNumber(asObject(raw).credits, CREDITS.start, 0, CREDITS.most)) });

interface WalletStore {
  credits: number;
  /** After a fight with a passer-by. `winner` as in the fight: 0 the player, 1 the opponent, everything else a draw. Gives back what has really moved: nobody owes anything. */
  settle(how: How, masked: boolean, winner: number): number;
  /** After a won fight that costs nothing when it is lost. Gives back what has really moved. */
  earn(kind: 'fight' | 'boss' | 'rival' | 'player'): number;
  reset(): void;
}
export const useWallet = create<WalletStore>()((set, get) => ({
  ...sanitizeWallet(readJson(WALLET_KEY)),
  settle: (how, masked, winner) => {
    const { credits: old } = get(), [win, loss] = stake(how, masked), { credits } = sanitizeWallet({ credits: old + (winner === 0 ? win : winner === 1 ? -loss : 0) });
    set({ credits }); return credits - old;
  },
  earn: (kind) => { const { credits: old } = get(), { credits } = sanitizeWallet({ credits: old + CREDITS[kind] }); set({ credits }); return credits - old; },
  reset: () => set({ credits: CREDITS.start }),
}));
useWallet.subscribe(({ credits }) => writeJson(WALLET_KEY, { credits }));
