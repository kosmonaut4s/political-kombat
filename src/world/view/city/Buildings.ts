import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { WIDE } from '../../city/format';
import type { CityData } from '../../city/source';
import { CHUNK, type Chunk } from '../../core/chunk';
import type { Layer, Shared } from './shared';

/** The houses with the shapes of their roofs, and behind them the plain blocks of the horizon. */
export class Buildings implements Layer {
  private readonly pieces = new Map<string, Mesh>();
  private readonly root = new Group();
  private readonly wall = new MeshStandardMaterial({ color: '#4a4c63', roughness: 0.8 });
  constructor(s: Shared, _city: CityData) { this.root.userData.layer = true; s.world.add(this.root); }

  add(c: Chunk, key: string) {
    const { a } = c.city!, g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(Float32Array.from(a.pos, (v) => v / WIDE), 3)); g.setAttribute('normal', new BufferAttribute(new Int8Array(a.n), 3, true)); g.setIndex(new BufferAttribute(a.idx as Uint16Array, 1));
    const m = new Mesh(g, this.wall);
    m.castShadow = m.receiveShadow = true; m.position.set((c.cx + 0.5) * CHUNK, 0, (c.cz + 0.5) * CHUNK); this.root.add(m); this.pieces.set(key, m);
  }
  remove(key: string) { const m = this.pieces.get(key); if (m) { m.geometry.dispose(); m.removeFromParent(); this.pieces.delete(key); } }
  dispose() { for (const k of [...this.pieces.keys()]) this.remove(k); this.wall.dispose(); this.root.removeFromParent(); }
}
