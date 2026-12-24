/** Building blocks for special attacks. Characters only combine and parameterise them. */
import { box, hit } from '@/game/combat/baseMoves';
import type { HitFx, HitLevel, MoveDef, PropId } from '@/game/combat/types';

type Slot = 0 | 1 | 2;
interface Common { slot: Slot; name: string; info: string; cost: number; fx: HitFx }
const base = (o: Common): Pick<MoveDef, 'id' | 'name' | 'info' | 'cost' | 'fx' | 'kind'> => ({ id: `sp${o.slot}`, name: o.name, info: o.info, cost: o.cost, fx: o.fx, kind: 'special' });

export const shot = (o: Common & {
  prop: PropId; dmg: number; speed: number; y?: number; w?: number; h?: number; level?: HitLevel; launch?: number; hits?: number; anim?: string; life?: number; gravity?: number; vy?: number; startup?: number; drain?: number; push?: number;
  /** tool in the hand while the shot is prepared */
  held?: PropId;
}): MoveDef => {
  const s = o.startup ?? 15;
  return {
    ...base(o), anim: o.anim ?? 'cast', startup: s, active: 4, recovery: 22, hits: [], drain: o.drain, prop: o.held,
    projectile: {
      prop: o.prop, at: s, x: 0.75, y: o.y ?? 1.2, vx: o.speed, vy: o.vy ?? 0, gravity: o.gravity, w: o.w ?? 0.5, h: o.h ?? 0.5, life: o.life ?? 110, hits: o.hits,
      hit: { dmg: o.dmg, level: o.level ?? 'mid', hitstun: 25, blockstun: 17, push: o.push ?? 0.08, pushBlock: (o.push ?? 0.08) * 0.75, launch: o.launch, stop: 8, fx: o.fx },
    },
  };
};

/** A prop falls on the opponent's position; blockable standing, avoidable by moving. */
export const drop = (o: Common & { prop: PropId; dmg: number; w?: number; h?: number; anim?: string }): MoveDef => ({
  ...base(o), anim: o.anim ?? 'summon', startup: 18, active: 4, recovery: 24, hits: [],
  projectile: {
    prop: o.prop, at: 14, x: 0, y: 4.4, vx: 0, vy: -0.03, gravity: 0.0075, overTarget: true, w: o.w ?? 0.9, h: o.h ?? 0.7, life: 80,
    hit: { dmg: o.dmg, level: 'overhead', hitstun: 34, blockstun: 20, push: 0.03, pushBlock: 0.04, launch: 0.07, knockdown: true, stop: 13, fx: o.fx },
  },
});

export const rush = (o: Common & { dmg: number; hits?: number; armor?: boolean; launch?: number; anim?: string; prop?: PropId; speed?: number }): MoveDef => {
  const n = o.hits ?? 1, s = 12, gap = 7;
  return {
    ...base(o), anim: o.anim ?? 'rush', startup: s, active: 4 + gap * (n - 1), recovery: 21, prop: o.prop,
    drive: [{ from: 6, to: s + 5 + gap * (n - 1), vx: o.speed ?? 0.115 }], armor: o.armor ? [3, s + 2] : undefined,
    hits: Array.from({ length: n }, (_, i) => hit(s + i * gap, 4, {
      dmg: Math.round(o.dmg / n), box: box(0.1, 1.0, 0.6, 1.6), hitstun: i === n - 1 ? 28 : 20, blockstun: 15, push: i === n - 1 ? 0.1 : 0.08,
      launch: i === n - 1 ? o.launch : undefined, stop: i === n - 1 ? 12 : 6, fx: o.fx,
    })),
  };
};

/** Heavy overhead slam with an oversized prop. */
export const slam = (o: Common & { prop: PropId; dmg: number }): MoveDef => ({
  ...base(o), anim: 'slam', prop: o.prop, startup: 20, active: 5, recovery: 24, armor: [6, 19], drive: [{ from: 8, to: 20, vx: 0.05 }],
  hits: [hit(20, 5, { dmg: o.dmg, box: box(0.3, 1.75, 0, 1.9), level: 'overhead', hitstun: 34, blockstun: 20, push: 0.05, pushBlock: 0.09, launch: 0.12, knockdown: true, stop: 15, fx: o.fx })],
});

/** Wide horizontal swing with a held prop. */
export const swing = (o: Common & { prop: PropId; dmg: number; launch?: number; armor?: boolean; reach?: number; anim?: string }): MoveDef => ({
  ...base(o), anim: o.anim ?? 'swing', prop: o.prop, startup: 13, active: 5, recovery: 21, drive: [{ from: 5, to: 14, vx: 0.055 }], armor: o.armor ? [3, 14] : undefined,
  hits: [hit(13, 5, { dmg: o.dmg, box: box(0.2, o.reach ?? 1.65, 0.75, 1.65), hitstun: 30, blockstun: 18, push: o.launch ? 0.06 : 0.12, pushBlock: 0.09, launch: o.launch, stop: 13, fx: o.fx })],
});

export const rising = (o: Common & { dmg: number; prop?: PropId }): MoveDef => ({
  ...base(o), anim: 'rising', startup: 8, active: 14, recovery: 30, prop: o.prop, invuln: [1, 11], leap: { at: 9, vy: 0.135, vx: 0.028 },
  hits: [
    hit(8, 4, { dmg: Math.round(o.dmg * 0.6), box: box(0.05, 1.0, 0.5, 2.0), hitstun: 34, blockstun: 18, push: 0.035, launch: 0.17, stop: 11, fx: o.fx }),
    hit(15, 6, { dmg: Math.round(o.dmg * 0.4), box: box(0, 1.0, 0.7, 2.0), hitstun: 30, blockstun: 12, push: 0.04, launch: 0.13, stop: 6, fx: o.fx }),
  ],
});

/** Full-body spin that travels and hits several times. */
export const spin = (o: Common & { dmg: number; hits?: number }): MoveDef => {
  const n = o.hits ?? 3;
  return {
    ...base(o), anim: 'spin', startup: 10, active: 9 * n, recovery: 19, drive: [{ from: 6, to: 10 + 9 * n, vx: 0.052 }],
    hits: Array.from({ length: n }, (_, i) => hit(10 + i * 9, 4, {
      dmg: Math.round(o.dmg / n), box: box(-0.2, 1.2, 0.8, 1.7), hitstun: 22, blockstun: 14, push: i === n - 1 ? 0.11 : 0.055, launch: i === n - 1 ? 0.11 : undefined, stop: i === n - 1 ? 11 : 5, fx: o.fx,
    })),
  };
};

export const stomp = (o: Common & { dmg: number; prop?: PropId }): MoveDef => ({
  ...base(o), anim: 'stomp', startup: 24, active: 14, recovery: 16, prop: o.prop, invuln: [5, 16], leap: { at: 7, vy: 0.17, vx: 0.062 },
  hits: [hit(24, 18, { dmg: o.dmg, box: box(-0.35, 0.65, -0.1, 0.9), level: 'overhead', hitstun: 32, blockstun: 19, push: 0.05, launch: 0.09, knockdown: true, stop: 13, fx: o.fx })],
});

export const stance = (o: Common & { into: MoveDef }): MoveDef => ({
  ...base(o), anim: 'counter', startup: 2, active: 28, recovery: 14, counterWindow: [2, 30], counterInto: o.into.id, hits: [],
});

/** Automatic answer after a successful special counter. */
export const answer = (name: string, dmg: number, fx: HitFx, anim = 'palm'): MoveDef => ({
  id: 'answer', name, kind: 'heavy', anim, startup: 9, active: 5, recovery: 16, invuln: [0, 15], drive: [{ from: 1, to: 9, vx: 0.06 }], fx,
  hits: [hit(9, 5, { dmg, box: box(0, 1.6, 0.4, 1.8), hitstun: 40, push: 0.1, launch: 0.13, knockdown: true, stop: 16, fx })],
});

export const vanish = (o: Common & { dmg: number; drain?: number; behind?: number }): MoveDef => ({
  ...base(o), anim: 'vanish', startup: 21, active: 4, recovery: 18, invuln: [6, 17], teleport: { at: 13, behind: o.behind ?? 0.85 }, drain: o.drain,
  hits: [hit(21, 4, { dmg: o.dmg, box: box(0.1, 1.15, 0.7, 1.7), hitstun: 30, blockstun: 17, push: 0.08, stop: 12, fx: o.fx })],
});

export const heal = (o: Common & { hp: number; prop: PropId }): MoveDef => ({
  ...base(o), anim: 'drink', prop: o.prop, startup: 30, active: 6, recovery: 18, heal: { at: 30, hp: o.hp }, hits: [],
});

export const boost = (o: Common & { stat: 'attack' | 'defense'; seconds: number; prop?: PropId }): MoveDef => ({
  ...base(o), anim: 'powerup', prop: o.prop, startup: 18, active: 6, recovery: 16, buff: { at: 18, stat: o.stat, frames: o.seconds * 60 },
  hits: [hit(18, 4, { dmg: 24, box: box(-0.3, 0.95, 0.2, 1.8), hitstun: 20, push: 0.13, pushBlock: 0.12, stop: 6, fx: o.fx })],
});

/** Finishing blow of an individual combo route. */
export const ender = (id: string, name: string, anim: string, o: { dmg: number; launch?: number; fx?: HitFx; startup?: number; low?: boolean; reach?: number }): MoveDef => {
  const s = o.startup ?? 11;
  return {
    id, name, kind: 'heavy', anim, startup: s, active: 4, recovery: 22, drive: [{ from: 3, to: s, vx: 0.045 }],
    hits: [hit(s, 4, { dmg: o.dmg, box: o.low ? box(0.2, o.reach ?? 1.3, 0, 0.6) : box(0.15, o.reach ?? 1.3, 0.7, 1.8), level: o.low ? 'low' : 'mid', hitstun: 28, blockstun: 17, push: o.launch ? 0.05 : 0.12, pushBlock: 0.09, launch: o.launch, stop: 13, fx: o.fx ?? 'heavy' })],
  };
};
