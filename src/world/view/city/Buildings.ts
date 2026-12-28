import { AdditiveBlending, BufferGeometry, type DataTexture, Float32BufferAttribute, Group, Mesh, type MeshLambertMaterial, Points, ShaderMaterial } from 'three';
import type { CityData } from '../../city/source';
import { CHUNK, type Chunk } from '../../core/chunk';
import { houseMaterial } from './BuildingsShader';
import { blocksOf, housesOf } from './BuildingsShape';
import type { Layer, Shared } from './shared';

/** The houses with the shapes of their roofs, and behind them the plain blocks of the horizon. */
export class Buildings implements Layer {
  private readonly pieces = new Map<string, { m: Mesh; c: Chunk }>();
  private readonly root = new Group();
  private readonly material: MeshLambertMaterial;
  private readonly texture: DataTexture;
  /** red lights that keep aircraft away from the towers */
  private readonly red: ShaderMaterial;
  private horizon: { mesh: Mesh; all: Uint16Array | Uint32Array; parts: Map<string, [number, number]> } | null = null;
  private gone = false;
  private fine = true;

  constructor(s: Shared, city: CityData) {
    this.root.userData.layer = true; s.world.add(this.root);
    ({ material: this.material, texture: this.texture } = houseMaterial(s)); this.quality(s);
    this.red = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: s.uniforms.uTime },
      vertexShader: `uniform float uTime; varying float vOn;
        void main() { vec4 p = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * p; gl_PointSize = clamp( 1500.0 / - p.z, 7.0, 34.0 ); vOn = ( 0.25 + 0.75 * smoothstep( -0.2, 0.7, sin( uTime * 1.7 + position.y ) ) ) * exp( p.z * 0.0011 ); }`,
      fragmentShader: 'varying float vOn; void main() { float d = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( vec3( 2.6, 0.09, 0.05 ) * vOn * ( exp( - d * d * 9.0 ) + 0.9 * smoothstep( 0.28, 0.12, d ) ) * smoothstep( 1.0, 0.7, d ), 1.0 ); }',
    });
    city.far().then((far) => {
      if (this.gone) return;
      const { geometry, parts } = blocksOf(far), mesh = new Mesh(geometry, this.material);
      mesh.frustumCulled = false; this.root.add(mesh); this.horizon = { mesh, all: geometry.index!.array.slice() as Uint16Array | Uint32Array, parts }; this.outline();
    }, (e: unknown) => { console.warn('Der Horizont von Berlin ließ sich nicht laden.', e); });
  }

  /** Only the blocks whose piece is not there stay in the index of the horizon. */
  private outline() {
    if (!this.horizon) return;
    const { mesh: { geometry: g }, all, parts } = this.horizon, index = g.index!; let n = 0;
    for (const [key, [start, count]] of parts) if (!this.pieces.has(key)) { (index.array as Uint32Array).set(all.subarray(start, start + count), n); n += count; }
    index.needsUpdate = true; g.setDrawRange(0, n);
  }

  quality({ q }: Shared) {
    const level = q.detail ? 'ROOMS' : q.id === 'LOW' ? 'PLAIN' : 'FRAMES', fine = q.id !== 'LOW';
    if (fine !== this.fine) { this.fine = fine; for (const [key, { c }] of [...this.pieces]) { this.remove(key); this.add(c, key); } }
    if (this.material.defines && level in this.material.defines) return;
    this.material.defines = { [level]: '' }; this.material.needsUpdate = true;
  }
  add(c: Chunk, key: string) {
    const { geometry, beacons } = housesOf(c, this.fine), m = new Mesh(geometry, this.material);
    m.castShadow = m.receiveShadow = true; m.position.set((c.cx + 0.5) * CHUNK, 0, (c.cz + 0.5) * CHUNK); this.root.add(m); this.pieces.set(key, { m, c });
    if (beacons.length) m.add(new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(beacons, 3)), this.red));
    this.outline();
  }
  remove(key: string) {
    const m = this.pieces.get(key)?.m; if (!m) return;
    m.geometry.dispose(); for (const o of m.children) (o as Points).geometry.dispose();
    m.removeFromParent(); this.pieces.delete(key); this.outline();
  }
  dispose() {
    this.gone = true;
    for (const k of [...this.pieces.keys()]) this.remove(k);
    this.horizon?.mesh.geometry.dispose(); this.material.dispose(); this.texture.dispose(); this.red.dispose(); this.root.removeFromParent();
  }
}
