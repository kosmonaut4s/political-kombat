import { ENERGY_MAX, STAGE_HALF } from '@/game/combat/constants';
import { canEnter, enter } from '@/game/combat/stateMachine';
import type { FighterState, MatchState } from '@/game/combat/types';
import type { RuleId } from '../city/arenas';

/**
 * What each arena adds to a fight. Everything follows from the state and from the frames of the fight (`pf`) alone, and is only used in fights on one
 * machine: online nobody knows of it. A rule never knocks somebody out by itself, since only the fight decides about that; it leaves 1 of health.
 */

/** What a rule does at a moment, for the picture as well: where, how strong (0 to 1 is a warning, above 1 it is happening), and how high the files still are (below 0: none). */
export interface Signal { x: number; k: number; h: number }
/** Seconds of the round where the train leaves. */
export const DEPARTURE = 40;
export const WALL = 4.3, REACH = { files: 0.95, spot: 1.15 };
const FILES = { every: 300, warn: 100, fall: 26 }, SHOCK = { every: 420, warn: 100 }, WIND = { every: 480, calm: 220, warn: 60, push: 0.021 };
const NARROW = { least: 2.3, frames: 3300 }, THIN = 0.0034;

/** 0 to 1, another number for every n. */
const dice = (n: number) => { const v = Math.sin(n * 91.345 + 1.7) * 47453.5453; return v - Math.floor(v); };

export function signal(rule: RuleId, pf: number): Signal {
  switch (rule) {
    case 'wall': return { x: WALL, k: 1, h: -1 };
    case 'shrink': return { x: STAGE_HALF - (STAGE_HALF - NARROW.least) * Math.min(1, pf / NARROW.frames), k: 1, h: -1 };
    case 'files': { const t = pf % FILES.every, left = FILES.every - 1 - t; return { x: (dice(Math.floor(pf / FILES.every)) - 0.5) * 6, k: left < FILES.warn ? 1 - left / FILES.warn : 0, h: left < FILES.fall ? (left / FILES.fall) * 7 : -1 }; }
    case 'shock': { const t = pf % SHOCK.every, left = SHOCK.every - 1 - t; return { x: 0, k: left === 0 || (t < 16 && pf >= SHOCK.every) ? 2 : left < SHOCK.warn ? 1 - left / SHOCK.warn : 0, h: -1 }; }
    case 'clock': return { x: Math.max(0, 1 - pf / (DEPARTURE * 60)), k: 1, h: -1 };
    case 'spot': return { x: Math.sin(pf * 0.007) * 3.4, k: 1, h: -1 };
    case 'wind': { const n = Math.floor(pf / WIND.every), t = pf % WIND.every; return { x: n % 2 ? -1 : 1, k: t < WIND.calm ? 0 : t < WIND.calm + WIND.warn ? (t - WIND.calm) / WIND.warn : 2, h: -1 }; }
    default: return { x: 0, k: 1, h: -1 };
  }
}
/** What is called out while a warning runs. */
export const WARNINGS: Partial<Record<RuleId, string>> = { shock: 'Strom! Spring!', files: 'Akten von oben!', wind: 'Böe! Blocken!' };

const held = (s: MatchState) => s.f.some((f) => f.state === 'GRABBED');
const hurt = (f: FighterState, hp: number) => { f.hp = Math.max(1, f.hp - hp); };
function stagger(f: FighterState, stun: number, vx: number): boolean {
  if (!canEnter(f.state, 'HITSTUN') || f.state === 'BLOCKSTUN' && f.stun > stun) return false;
  enter(f, 'HITSTUN'); f.stun = stun; f.vx = vx; f.crouch = false; f.heavyHit = true; return true;
}
const clamp = (f: FighterState, most: number) => { f.x = Math.max(-most, Math.min(most, f.x)); };

/** Called after every step of the fight. */
export function applyRule(rule: RuleId, s: MatchState): void {
  if (s.phase !== 'fight') return;
  // the blows of a frame are there also while the picture stands still for them
  if (rule === 'drain') for (const e of s.events) if (e.t === 'hit') {
    const f = s.f[e.by]; f.hp = Math.min(f.maxHp, f.hp + e.dmg * 0.35);
    if (e.heavy) s.events.push({ t: 'heal', who: e.by });
  }
  if (s.freeze || s.flash) return;
  const { x, k } = signal(rule, s.pf);
  if (rule === 'wall' && !held(s)) for (const [i, f] of s.f.entries()) {
    if (Math.abs(f.x) < WALL) continue;
    const side = Math.sign(f.x); clamp(f, WALL);
    if (f.state === 'LAUNCHED') f.vx = -side * Math.max(0.05, Math.abs(f.vx) * 0.8); else if (f.y > 0 || !stagger(f, 24, -side * 0.24)) continue;
    hurt(f, 25); s.events.push({ t: 'armor', who: i as 0 | 1, x: side * WALL, y: f.y + 1.1 });
  }
  else if (rule === 'shrink' && !held(s)) for (const f of s.f) clamp(f, x);
  else if (rule === 'files' && s.pf % FILES.every === FILES.every - 1) for (const [i, f] of s.f.entries()) {
    if (Math.abs(f.x - x) > REACH.files || f.state === 'DODGING' || !canEnter(f.state, 'LAUNCHED')) continue;
    s.events.push({ t: 'armor', who: i as 0 | 1, x: f.x, y: f.y + 1.5 });
    if (f.state === 'BLOCKING') { hurt(f, 15); continue; }
    enter(f, 'LAUNCHED'); f.y = Math.max(f.y, 0.001); f.vy = 0.1; f.vx = (f.x < x ? -1 : 1) * 0.035; f.crouch = false; hurt(f, 60);
  }
  else if (rule === 'light') { for (const f of s.f) if (f.y > 0.001 && f.state !== 'GRABBED') f.vy += THIN; }
  else if (rule === 'shock' && s.pf % SHOCK.every === SHOCK.every - 1 && !held(s)) for (const [i, f] of s.f.entries()) {
    if (f.y > 0 || f.state === 'DODGING' || !stagger(f, 30, 0)) continue;
    hurt(f, 50); s.events.push({ t: 'armor', who: i as 0 | 1, x: f.x, y: 0.4 });
  }
  else if (rule === 'spot') { for (const f of s.f) if (Math.abs(f.x - x) < REACH.spot) { f.buffAtk = Math.max(f.buffAtk, 2); f.energy = Math.min(ENERGY_MAX, f.energy + 0.12); } }
  else if (rule === 'wind' && k > 1 && !held(s)) { for (const f of s.f) if (!['BLOCKING', 'BLOCKSTUN', 'CROUCHING', 'KNOCKDOWN'].includes(f.state)) { f.x += x * WIND.push * (f.y > 0 ? 1.5 : 1); clamp(f, STAGE_HALF); } }
  else if (rule === 'charge') for (const f of s.f) f.energy = Math.min(ENERGY_MAX, f.energy + 0.14);
}
