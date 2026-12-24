import { activeHits, hurtboxes, projectileBox, toWorld } from '@/game/combat/boxes';
import type { Box, FighterDef, MatchState } from '@/game/combat/types';
import { type Colour, Lines } from './Lines';

const HURT: Colour = [0.35, 0.65, 1], HIT: Colour = [1, 0.12, 0.12], SHOT: Colour = [1, 0.65, 0.1];

/** Draws the boxes the simulation really uses. Training mode only. */
export class HitboxOverlay {
  private lines = new Lines(96);
  get mesh() { return this.lines.mesh; }

  private add(b: Box, c: Colour) { this.lines.box(b.x0, b.y0, b.x1, b.y1, 0.42, c); }
  update(s: MatchState, def: [FighterDef, FighterDef]) {
    this.lines.begin();
    for (const i of [0, 1] as const) {
      const f = s.f[i];
      for (const b of hurtboxes(f, def[i])) this.add(toWorld(b, f.x, f.y, f.facing), HURT);
      if (f.state === 'ATTACKING' && f.move) for (const { h } of activeHits({ ...f, hitMask: 0 }, def[i])) this.add(toWorld(h.box, f.x, f.y, f.facing), HIT);
    }
    for (const p of s.proj) { const d = def[p.owner].moves[p.move].projectile; if (d) this.add(projectileBox(p, d), SHOT); }
    this.lines.end();
  }
  dispose() { this.lines.dispose(); }
}
