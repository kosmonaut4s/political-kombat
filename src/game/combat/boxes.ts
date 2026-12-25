import type { Box, FighterDef, FighterState, HitDef, Projectile, ProjectileDef } from './types';

/** Body zones that can be hit, relative to the feet and mirrored by facing. */
export function hurtboxes(f: FighterState, def: FighterDef): Box[] {
  if (f.state === 'LAUNCHED') return [{ x0: -0.45, x1: 0.45, y0: 0, y1: 1.15 }];
  if (f.state === 'KNOCKDOWN' || f.state === 'GETTING_UP' || f.state === 'DEFEAT') return [];
  if (f.y > 0) return [{ x0: -0.26, x1: 0.3, y0: 0.25, y1: 1.65 }];
  const boxes: Box[] = f.crouch || f.state === 'CROUCHING'
    ? [{ x0: -0.3, x1: 0.32, y0: 0, y1: 0.7 }, { x0: -0.2, x1: 0.34, y0: 0.7, y1: 1.12 }]
    : [{ x0: -0.3, x1: 0.32, y0: 0, y1: 0.85 }, { x0: -0.26, x1: 0.26, y0: 0.85, y1: 1.4 }, { x0: -0.12, x1: 0.24, y0: 1.4, y1: 1.72 }];
  // an extended limb can be hit too
  const h = f.move ? def.moves[f.move].hits.find((d) => f.mf >= d.at - 2 && f.mf < d.at + d.dur + 4) : undefined;
  if (h) boxes.push({ x0: 0.2, x1: h.box.x0 + (h.box.x1 - h.box.x0) * 0.6, y0: Math.max(h.box.y0, 0.1), y1: Math.min(h.box.y1, 1.7) });
  return boxes;
}

export function toWorld(b: Box, x: number, y: number, facing: number): Box {
  return facing > 0
    ? { x0: x + b.x0, x1: x + b.x1, y0: y + b.y0, y1: y + b.y1 }
    : { x0: x - b.x1, x1: x - b.x0, y0: y + b.y0, y1: y + b.y1 };
}

export const overlaps = (a: Box, b: Box): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/** Point where two boxes touch, used to place impact effects. */
export function contactPoint(a: Box, b: Box): { x: number; y: number } {
  return { x: (Math.max(a.x0, b.x0) + Math.min(a.x1, b.x1)) / 2, y: (Math.max(a.y0, b.y0) + Math.min(a.y1, b.y1)) / 2 };
}

export const activeHits = (f: FighterState, def: FighterDef): { h: HitDef; i: number }[] =>
  f.state !== 'ATTACKING' || !f.move
    ? []
    : def.moves[f.move].hits.map((h, i) => ({ h, i })).filter(({ h, i }) => f.mf >= h.at && f.mf < h.at + h.dur && !(f.hitMask & (1 << i)) && (!h.then || f.contact > 0));

export const projectileBox = (p: Projectile, d: ProjectileDef): Box => ({ x0: p.x - d.w / 2, x1: p.x + d.w / 2, y0: p.y - d.h / 2, y1: p.y + d.h / 2 });
