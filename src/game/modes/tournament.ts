import type { ArenaId } from '@/game/arenas/types';
import { Rng } from '@/utils/random';
import { arenaTour, rivalsOf, shuffled } from './opponents';
import { simulateMatch } from './simulate';

export const ROUND_NAMES = ['Viertelfinale', 'Halbfinale', 'Finale'] as const;
export interface Tie { a: string; b: string; winner: string | null; score: [number, number] | null }
export interface Tournament { player: string; skill: number; seed: number; round: number; rounds: Tie[][]; arenas: ArenaId[]; out: boolean }

const pairs = (ids: string[]): Tie[] => ids.reduce<Tie[]>((l, id, i) => { if (i % 2) l.at(-1)!.b = id; else l.push({ a: id, b: '', winner: null, score: null }); return l; }, []);

export function createTournament(player: string, difficulty: number, seed: number): Tournament {
  const r = new Rng(seed);
  return { player, skill: 0.1 + difficulty * 0.7, seed, round: 0, rounds: [pairs(shuffled([player, ...rivalsOf(player, r).slice(0, 7)], r))], arenas: arenaTour(3, r), out: false };
}
export const playerTie = (t: Tournament): Tie => t.rounds[t.round].find((x) => x.a === t.player || x.b === t.player)!;
export const opponentOf = (t: Tournament): string => { const x = playerTie(t); return x.a === t.player ? x.b : x.a; };

/** Enters the player's result. The other pairings are really fought out by the computer players. */
export function advanceTournament(t: Tournament, won: boolean, wins: [number, number]): Tournament {
  const rounds = structuredClone(t.rounds), ties = rounds[t.round];
  for (const [i, x] of ties.entries()) {
    if (x.a === t.player || x.b === t.player) { x.winner = won ? t.player : x.a === t.player ? x.b : x.a; x.score = x.a === t.player ? wins : [wins[1], wins[0]]; }
    else { const m = simulateMatch(x.a, x.b, 0.7, t.seed + 1000 * t.round + i); x.winner = m.winner ? x.b : x.a; x.score = m.wins; }
  }
  if (!won || t.round === 2) return { ...t, rounds, out: !won };
  rounds.push(pairs(ties.map((x) => x.winner!)));
  return { ...t, rounds, round: t.round + 1, skill: Math.min(1, t.skill + 0.14) };
}
export const isChampion = (t: Tournament): boolean => t.rounds[2]?.[0]?.winner === t.player;
