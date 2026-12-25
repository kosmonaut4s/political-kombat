import { BASE_MOVES, BASE_ROUTES } from '@/game/combat/baseMoves';
import type { DerivedStats, FighterDef, MoveDef } from '@/game/combat/types';
import type { CharacterConfig, CharacterStats } from './types';
import { ultimate } from './ultimates';

/** Converts the 1-10 scale into simulation values. 5 is the neutral reference. */
export function deriveStats(s: CharacterStats, finishers: number): DerivedStats {
  const d = (v: number, k: number) => 1 + (v - 5) * k;
  return {
    maxHp: Math.round(1000 * d(s.health, 0.027)),
    walk: 0.037 * d(s.speed, 0.055),
    back: 0.03 * d(s.speed, 0.05),
    run: 0.083 * d(s.speed, 0.04),
    dmgOut: d(s.strength, 0.024),
    dmgIn: d(s.defense, -0.022),
    energyGain: d(s.energy, 0.06),
    decay: 0.135 - s.combo * 0.009,
    minScale: 0.3 + s.combo * 0.02,
    knockdown: Math.round(36 - s.recovery * 1.5),
    getup: Math.round(27 - s.recovery),
    finishers,
  };
}

/** Attack speed only changes recovery frames, so startup (reaction game) stays the same for everyone. */
function tune(m: MoveDef, attackSpeed: number): MoveDef {
  if (m.kind === 'throw' || m.kind === 'air' || m.flash) return m;
  return { ...m, recovery: Math.max(5, Math.round(m.recovery * (1 - (attackSpeed - 5) * 0.05))) };
}

/** Compiles a character file into the table the simulation works with. */
export function buildFighterDef(c: CharacterConfig): FighterDef {
  const moves: Record<string, MoveDef> = {};
  const extra = c.combos.flatMap((r) => (r.ender ? [r.ender] : [])), ult = ultimate(c.id);
  for (const m of [...Object.values(BASE_MOVES), ...c.specials, ...(c.answer ? [c.answer] : []), ...(ult ? [ult] : []), ...extra]) moves[m.id] = tune(m, c.stats.attackSpeed);
  const routes = [...c.combos, ...BASE_ROUTES.filter((b) => !c.combos.some((r) => r.seq.join() === b.seq.join()))];
  return { id: c.id, moves, routes, stats: deriveStats(c.stats, c.finishers.length) };
}
