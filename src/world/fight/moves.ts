import type { Play } from '@/game/animation/Animator';
import { BASE_MOVES, moveLength, TOKEN_MOVE } from '@/game/combat/baseMoves';
import type { ComboRoute, FighterDef, MoveDef, Token } from '@/game/combat/types';
import { type BlowClip, BLOW_RATE, BLOWS } from '../people/blows';
import type { Clip } from '../people/cast';

/** The first normal attack with this movement: passers-by have it with exactly this timing. */
export const BY_ANIM: ReadonlyMap<string, MoveDef> = new Map(Object.values(BASE_MOVES).filter((m) => m.anim in BLOWS).map((m) => [m.anim, m]));
export const secondsOf = (c: BlowClip): number => (BLOWS[c] - 1) / BLOW_RATE;
const timing = (m: MoveDef) => ({ s: m.startup, a: m.active, r: m.recovery, T: moveLength(m) });
/** A blow of a figure with a body like in the fight. */
export const blowPlay = (m: MoveDef, seconds: number): Play => ({ clip: m.anim, frame: seconds * 60, attack: timing(m) });
/** Fists up, waiting. */
export const GUARD: Play = blowPlay(BASE_MOVES.lp1, 0);
/** Seconds the body is in the air when it falls, and that it needs to get up. */
const FLIES = 0.4, UP = 0.7;
export const fallPlay = (seconds: number): Play => (seconds < FLIES ? { clip: 'thrown', frame: (seconds / FLIES) * 100 } : { clip: 'fallen', frame: (seconds - FLIES) * 60 });
/** On the ground for `lasts` seconds, the last of them getting up. */
export const downPlay = (seconds: number, lasts: number): Play => (seconds < lasts - UP ? fallPlay(seconds) : { clip: 'getup', frame: ((seconds - lasts + UP) / UP) * 22 });

/** What a figure like in the fight does while the passer-by it stands for does this; null: nothing of a fight. */
export function playOf(clip: Clip, at: number): Play | null {
  if (!(clip in BLOWS)) return null;
  if (clip === 'guard') return GUARD;
  if (clip === 'fall') return fallPlay(at);
  if (clip === 'rise') return { clip: 'getup', frame: (at / secondsOf('rise')) * 22 };
  const m = BY_ANIM.get(clip); return m ? blowPlay(m, at) : { clip, frame: at * 60 };
}

/** Which move a button is after those before it, by the rules of the fight (tryMove in combat/sim.ts): `chain` are the tokens so far, `route` the combo that is complete with it. */
export function follow(def: FighterDef, chain: string, token: Exclude<Token, 'SP' | 'CT' | 'UL'>): { move: MoveDef; chain: string; route: ComboRoute | null } {
  const next = `${chain},${token}`, live = chain ? def.routes.filter((r) => `${r.seq.join()},`.startsWith(`${next},`)) : [];
  if (!live.length) return { move: def.moves[TOKEN_MOVE[token]], chain: token, route: null };
  const route = live.find((r) => r.seq.join() === next) ?? null;
  const id = route?.ender?.id ?? (token !== 'LP' ? TOKEN_MOVE[token] : !route && next.split(',').length % 2 === 0 ? 'lp2' : 'lp3');
  return { move: def.moves[id], chain: next, route };
}
type Street = Exclude<Token, 'SP' | 'CT' | 'UL'>;
/** Combos that can be begun standing in the street: no throw and nothing that needs a jump or a caught blow first. */
export const standing = (def: FighterDef): ComboRoute[] => def.routes.filter((r) => r.seq.every((t) => /^d?[LH][PK]$/.test(t)));
/** A whole combo, blow for blow. */
export function steps(def: FighterDef, route: ComboRoute): MoveDef[] {
  let chain = ''; return route.seq.map((t) => { const f = follow(def, chain, t as Street); chain = f.chain; return f.move; });
}
