import { DataTexture, DoubleSide, Group, LinearFilter, Mesh, MeshStandardMaterial, RGBAFormat } from 'three';
import { SURF } from '../../city/format';
import { CHUNK, type Chunk } from '../../core/chunk';
import { groundMesh } from '../chunkMesh';
import type { Layer, Shared } from './shared';

/** Roads, pavements, grass, water and the walls along it. */
export class Streets implements Layer {
  private readonly pieces = new Map<string, Group>();
  private readonly root = new Group();
  constructor(private readonly s: Shared) { this.root.userData.layer = true; s.world.add(this.root); }

  add(c: Chunk, key: string) {
    const { a } = c.city!, n = SURF * SURF, px = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) px[i * 4 + k] = a.surf[k * n + i];
    const map = new DataTexture(px, SURF, SURF, RGBAFormat); map.magFilter = map.minFilter = LinearFilter; map.needsUpdate = true;
    const mat = new MeshStandardMaterial({ color: '#3a3d4c', roughness: 0.5, side: DoubleSide }), g = new Group();
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uSurf = { value: map };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt; uniform sampler2D uSurf;')
        .replace('#include <color_fragment>', `vec4 sf = texture2D( uSurf, ( vAt * 2.0 + 0.5 ) / ${SURF}.0 ); if ( sf.b > 0.502 ) discard;\ndiffuseColor.rgb = sf.r > 0.502 ? vec3( 0.03 ) : sf.g > 0.502 ? vec3( 0.02, 0.07, 0.05 ) : vec3( 0.09 );`);
    };
    mat.userData.map = map;
    g.add(new Mesh(groundMesh(c), mat)); g.children[0].receiveShadow = true;
    g.position.set(c.cx * CHUNK, 0, c.cz * CHUNK); this.root.add(g); this.pieces.set(key, g);
  }
  remove(key: string) {
    const g = this.pieces.get(key); if (!g) return;
    for (const m of g.children as Mesh<ReturnType<typeof groundMesh>, MeshStandardMaterial>[]) { m.geometry.dispose(); (m.material.userData.map as DataTexture).dispose(); m.material.dispose(); }
    g.removeFromParent(); this.pieces.delete(key);
  }
  hidden() { return [this.root]; }
  dispose() { for (const k of [...this.pieces.keys()]) this.remove(k); this.root.removeFromParent(); void this.s; }
}
