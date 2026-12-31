import { Mesh, type MeshStandardMaterial } from 'three';
import { type Door, doorsIn } from '../../under/doors';
import { CHUNK, type Chunk } from '../../core/chunk';
import { STATIONS } from '../../under/net';
import { LOOKS, underLook } from '../UnderLook';
import { entrance, Shape } from '../UnderShape';
import { signs } from '../UnderSigns';
import { type Layer, type Shared, unseen } from './shared';

/** The stairs down to the stations, in the colours of what they lead to. */
export class Entrances implements Layer {
  private readonly there = new Map<Door, { mesh: Mesh; keys: Set<string> }>();
  /** One of each kind of look: made with the first picture of an entrance, one of them stopped the game for a second. */
  private readonly first;
  constructor(private readonly s: Shared) {
    this.first = unseen(...([0, 1, 2] as const).map((sky) => underLook({ tile: '#000', glow: '#000', sky }, false, s.uniforms.uTime, signs()))); s.world.add(this.first);
  }
  add(c: Chunk, key: string) {
    if (!c.city) return;
    for (const { d } of doorsIn(c.cx * CHUNK, c.cz * CHUNK, CHUNK)) {
      const old = this.there.get(d); if (old) { old.keys.add(key); continue; }
      const { mouth: { x, y, z }, yaw, id } = d, shape = new Shape({ x, y, z, dx: Math.sin(yaw), dz: Math.cos(yaw) }); entrance(shape, STATIONS.findIndex((s) => s.id === id));
      const mesh = new Mesh(shape.geometry(), underLook(LOOKS[id], false, this.s.uniforms.uTime, signs())); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.layer = true; this.there.set(d, { mesh, keys: new Set([key]) }); this.s.world.add(mesh);
    }
  }
  remove(key: string) { for (const [d, o] of this.there) if (o.keys.delete(key) && !o.keys.size) { o.mesh.removeFromParent(); o.mesh.geometry.dispose(); (o.mesh.material as MeshStandardMaterial).dispose(); this.there.delete(d); } }
  dispose() { this.first.removeFromParent(); this.first.geometry.dispose(); for (const m of this.first.material) m.dispose(); for (const { keys } of [...this.there.values()]) for (const k of [...keys]) this.remove(k); }
}
