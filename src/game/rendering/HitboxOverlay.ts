import { BufferAttribute, BufferGeometry, DynamicDrawUsage, LineBasicMaterial, LineSegments } from 'three';
import { activeHits, hurtboxes, projectileBox, toWorld } from '@/game/combat/boxes';
import type { Box, FighterDef, MatchState } from '@/game/combat/types';

const MAX = 24;
const HURT = [0.35, 0.65, 1], HIT = [1, 0.12, 0.12], SHOT = [1, 0.65, 0.1];

/** Draws the boxes the simulation really uses. Training mode only. */
export class HitboxOverlay {
  readonly mesh: LineSegments;
  private pos = new Float32Array(MAX * 8 * 3);
  private col = new Float32Array(MAX * 8 * 3);
  private n = 0;

  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('color', new BufferAttribute(this.col, 3).setUsage(DynamicDrawUsage));
    this.mesh = new LineSegments(g, new LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, fog: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 60;
  }
  private add(b: Box, c: number[]) {
    if (this.n >= MAX) return;
    const o = this.n++ * 24, z = 0.42, p = [b.x0, b.y0, b.x1, b.y0, b.x1, b.y0, b.x1, b.y1, b.x1, b.y1, b.x0, b.y1, b.x0, b.y1, b.x0, b.y0];
    for (let i = 0; i < 8; i++) { this.pos.set([p[i * 2], p[i * 2 + 1], z], o + i * 3); this.col.set(c, o + i * 3); }
  }
  update(s: MatchState, def: [FighterDef, FighterDef]) {
    this.n = 0;
    for (const i of [0, 1] as const) {
      const f = s.f[i];
      for (const b of hurtboxes(f, def[i])) this.add(toWorld(b, f.x, f.y, f.facing), HURT);
      if (f.state === 'ATTACKING' && f.move) for (const { h } of activeHits({ ...f, hitMask: 0 }, def[i])) this.add(toWorld(h.box, f.x, f.y, f.facing), HIT);
    }
    for (const p of s.proj) { const d = def[p.owner].moves[p.move].projectile; if (d) this.add(projectileBox(p, d), SHOT); }
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.n * 8);
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as LineBasicMaterial).dispose(); }
}
