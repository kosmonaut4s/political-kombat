import type { FighterState, StateId } from './types';

const ACTIONABLE: StateId[] = ['IDLE', 'WALKING', 'RUNNING', 'CROUCHING', 'BLOCKING'];
const ANY_REACTION: StateId[] = ['HITSTUN', 'BLOCKSTUN', 'GRABBED', 'LAUNCHED', 'KNOCKDOWN', 'DIZZY', 'VICTORY', 'DEFEAT'];
const FREE: StateId[] = [...ACTIONABLE, 'JUMPING', 'DODGING', 'ATTACKING', ...ANY_REACTION];

/** The only legal transitions. `enter` throws on anything else, so illegal states fail loudly in tests. */
export const TRANSITIONS: Record<StateId, readonly StateId[]> = {
  IDLE: FREE,
  WALKING: FREE,
  RUNNING: FREE,
  CROUCHING: FREE,
  BLOCKING: FREE,
  JUMPING: ['IDLE', 'ATTACKING', ...ANY_REACTION],
  DODGING: ['IDLE', ...ANY_REACTION],
  ATTACKING: ['IDLE', 'CROUCHING', 'ATTACKING', ...ANY_REACTION],
  HITSTUN: ['IDLE', ...ANY_REACTION],
  BLOCKSTUN: ['IDLE', 'BLOCKING', ...ANY_REACTION],
  GRABBED: ['IDLE', 'HITSTUN', 'LAUNCHED', 'KNOCKDOWN', 'DEFEAT'],
  LAUNCHED: ['LAUNCHED', 'KNOCKDOWN', 'DEFEAT'],
  KNOCKDOWN: ['GETTING_UP', 'DEFEAT'],
  GETTING_UP: ['IDLE', 'DIZZY', 'VICTORY', 'DEFEAT'],
  DIZZY: ['HITSTUN', 'LAUNCHED', 'GRABBED', 'DEFEAT'],
  VICTORY: [],
  DEFEAT: [],
};

export const canEnter = (from: StateId, to: StateId): boolean => TRANSITIONS[from].includes(to);
export const isActionable = (s: StateId): boolean => ACTIONABLE.includes(s);
/** States in which a new hit continues the attacker's combo. */
export const isComboState = (s: StateId): boolean => s === 'HITSTUN' || s === 'LAUNCHED' || s === 'GRABBED';

export function enter(f: FighterState, to: StateId): void {
  if (!canEnter(f.state, to)) throw new Error(`Illegal state transition ${f.state} -> ${to}`);
  f.state = to;
  f.sf = 0;
  if (to !== 'ATTACKING') { f.move = null; f.mf = 0; }
}
