import { LIFE_GLSL, uLife } from './LifeField';
import { AdditiveBlending, Box3, BufferGeometry, Color, Group, InterleavedBuffer, InterleavedBufferAttribute, Mesh, type MeshLambertMaterial, Points, ShaderMaterial, Sphere, Vector3 } from 'three';
import type { CityData } from '../../city/source';
import { CHUNK, type Chunk } from '../../core/chunk';
import { artExtra } from './BuildingsArt';
import { cyExtra } from './BuildingsCyber';
import { ltExtra } from './BuildingsLight';
import { Fittings } from './BuildingsFittings';
import { Surroundings } from './BuildingsMirror';
import { fitExtra } from './BuildingsParts';
import { houseMaterial } from './BuildingsShader';
import { NEON } from '../../city/format';
import { blocksOf, BULB_SIZE, housesOf } from './BuildingsShape';
import { wlExtra } from './BuildingsWalls';
import { wnExtra } from './BuildingsWindows';
import type { Frame, Layer, Shared } from './shared';

/** What the files of the builders add to the shapes. */
const EXTRAS = [wlExtra, wnExtra, artExtra, ltExtra, cyExtra, fitExtra];
/** So many metres around the camera sills, gutters and pipes are drawn; further away they are thinner than a dot. The second is for LOW, whose dots are larger. */
const CLOSE = [90, 36] as const;
/** The horizon is cut into fields of so many pieces each way, so that what lies behind the player is not drawn. Few large ones: each costs as much time as a thousand blocks. */
const FIELD = 10;

/** The houses with the shapes of their roofs, and behind them the plain blocks of the horizon. */
export class Buildings implements Layer {
  private readonly pieces = new Map<string, { m: Mesh; c: Chunk; small: { mesh: Mesh; box: Box3 }[] }>();
  private readonly root = new Group();
  private readonly material: MeshLambertMaterial;
  private readonly texture: { sharpen(): void; dispose(): void };
  /** red lights that keep aircraft away from the towers, and the small ones on the cables across the streets */
  private readonly lamps: ShaderMaterial;
  private horizon: { all: Uint16Array | Uint32Array; fields: { mesh: Mesh; box: Box3; parts: [string, number, number][] }[] } | null = null;
  /** what the glass shows */
  private readonly around: Surroundings;
  /** doors, lamps, machines and chimneys around the player */
  private readonly fittings: Fittings;
  private gone = false;
  private fine = true;
  private readonly eye = new Vector3();
  /** from where the small parts were chosen last; they are chosen again a few steps further on, or when pieces came or the level changed */
  private readonly seen = new Vector3(NaN, 0, 0);

  constructor(s: Shared, city: CityData) {
    this.root.userData.layer = true; s.world.add(this.root);
    this.around = new Surroundings(s, this.root); this.fittings = new Fittings(s, this.around.uniforms); ({ material: this.material, texture: this.texture } = houseMaterial(s, this.around.uniforms, this.fittings.near)); this.quality(s);
    this.lamps = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: s.uniforms.uTime, uCalm: s.uniforms.uCalm, uLife, uHue: { value: [new Color(2.6, 0.09, 0.05), new Color(2.3, 1.15, 0.36), new Color(...NEON[1]).multiplyScalar(2.4), new Color(...NEON[0]).multiplyScalar(2.4)] } },
      vertexShader: `attribute vec2 aBulb; uniform float uTime, uCalm; uniform vec3 uHue[ 4 ]; varying vec3 vC; ${LIFE_GLSL}
        void main() {
          vec4 p = modelViewMatrix * vec4( position, 1.0 ); vec2 at = ( modelMatrix * vec4( position, 1.0 ) ).xz; gl_Position = projectionMatrix * p; bool red = aBulb.x < 0.5;
          float want = 1500.0 * aBulb.y / - p.z, size = clamp( want, red ? 7.0 * sqrt( aBulb.y ) : 3.0, 34.0 ), t = uTime * 1.7 + position.y;
          gl_PointSize = size; vC = uHue[ int( aBulb.x + 0.5 ) ] * woken( lifeAt( at ).r, luckAt( at ) ) * ( 1.0 - uCalm ) * exp( p.z * ( red ? 0.0011 : 0.004 ) ) * ( red ? 0.25 + 0.75 * smoothstep( -0.2, 0.7, sin( t ) ) : min( 1.0, want / size + 0.15 ) * ( 0.85 + 0.15 * sin( t * 0.7 + position.x * 3.0 ) ) );
        }`,
      fragmentShader: 'varying vec3 vC; void main() { float d = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( vC * ( exp( - d * d * 9.0 ) + 0.9 * ( 1.0 - smoothstep( 0.12, 0.28, d ) ) ) * ( 1.0 - smoothstep( 0.7, 1.0, d ) ), 1.0 ); }',
    });
    city.far().then((far) => {
      if (this.gone) return;
      const { geometry, parts } = blocksOf(far), { index, attributes } = geometry, at = attributes.position, fields = new Map<string, NonNullable<Buildings['horizon']>['fields'][number]>(), p = new Vector3();
      for (const [key, [start, count]] of parts) {
        const name = key.split('_').map((n) => Math.floor(Number(n) / FIELD)).join(); let f = fields.get(name);
        if (!f) { const g = new BufferGeometry(); g.index = index; Object.assign(g.attributes, attributes); f = { mesh: new Mesh(g, this.material), box: new Box3(), parts: [] }; f.mesh.matrixAutoUpdate = false; fields.set(name, f); this.root.add(f.mesh); }
        f.parts.push([key, start, count]); for (let i = start; i < start + count; i++) f.box.expandByPoint(p.fromBufferAttribute(at, index!.getX(i)));
      }
      for (const { mesh, box } of fields.values()) mesh.geometry.boundingSphere = box.getBoundingSphere(new Sphere());
      this.horizon = { all: index!.array.slice() as Uint16Array | Uint32Array, fields: [...fields.values()] }; this.outline();
    }, (e: unknown) => { console.warn('Der Horizont von Berlin ließ sich nicht laden.', e); });
  }

  /** Only the blocks whose piece is not there stay in the index of the horizon. */
  private outline() {
    if (!this.horizon) return;
    const { all, fields } = this.horizon; let n = 0;
    for (const { mesh, parts } of fields) {
      const index = mesh.geometry.index!, from = n;
      for (const [key, start, count] of parts) if (!this.pieces.has(key)) { (index.array as Uint32Array).set(all.subarray(start, start + count), n); n += count; }
      index.needsUpdate = true; mesh.geometry.setDrawRange(from, n - from); mesh.visible = n > from;
    }
  }

  quality(s: Shared) {
    const { q } = s; this.around.active = q.detail; this.texture.sharpen(); this.fittings.quality(s);
    const level = q.detail ? 'ROOMS' : q.id === 'LOW' ? 'PLAIN' : 'FRAMES', fine = q.id !== 'LOW';
    if (fine !== this.fine) { this.fine = fine; for (const [key, { c }] of [...this.pieces]) { this.remove(key); this.add(c, key); } }
    if (this.material.defines && level in this.material.defines) return;
    this.material.defines = { [level]: '' }; this.material.needsUpdate = true;
  }
  add(c: Chunk, key: string) {
    const { geometry, trifles, bulbs, fits } = housesOf(c, this.fine, EXTRAS), m = new Mesh(geometry, this.material);
    // the same corners, another stretch of their index; they throw no shadow that anybody could see
    const small = trifles.map(({ from, count, box }) => { const g = new BufferGeometry(); g.index = geometry.index; Object.assign(g.attributes, geometry.attributes); g.setDrawRange(from, count); g.boundingSphere = box.getBoundingSphere(new Sphere()); const mesh = new Mesh(g, this.material); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix(); return { mesh, box }; });
    m.castShadow = m.receiveShadow = true; m.position.set((c.cx + 0.5) * CHUNK, 0, (c.cz + 0.5) * CHUNK); this.root.add(m); this.pieces.set(key, { m, c, small }); this.around.add(c, key, m); this.fittings.add(key, m.position.x, m.position.z, fits); this.seen.x = NaN;
    if (bulbs.length) { const all = new InterleavedBuffer(new Float32Array(bulbs), BULB_SIZE); m.add(new Points(new BufferGeometry().setAttribute('position', new InterleavedBufferAttribute(all, 3, 0)).setAttribute('aBulb', new InterleavedBufferAttribute(all, 2, 3)), this.lamps)); }
    this.outline();
  }
  remove(key: string) {
    const piece = this.pieces.get(key); if (!piece) return; const { m, small } = piece;
    m.geometry.dispose(); for (const { mesh } of small) mesh.geometry.dispose(); for (const o of m.children) (o as Points).geometry.dispose();
    m.removeFromParent(); this.pieces.delete(key); this.around.remove(key); this.fittings.remove(key); this.outline();
  }
  update(f: Frame) {
    this.around.update(f); this.fittings.update(f);
    if (this.seen.distanceToSquared(f.lens.position) < 4) return; this.seen.copy(f.lens.position);
    for (const { m, small } of this.pieces.values()) { const p = this.eye.copy(f.lens.position).sub(m.position); for (const { mesh, box } of small) if (box.distanceToPoint(p) < CLOSE[this.fine ? 0 : 1]) { if (!mesh.parent) m.add(mesh); } else if (mesh.parent) m.remove(mesh); } // what hangs in the city costs time even while it is hidden
  }
  /** the wet ground shows the houses without them */
  hidden() { return [this.fittings.root]; }
  dispose() {
    this.gone = true;
    for (const k of [...this.pieces.keys()]) this.remove(k);
    for (const { mesh } of this.horizon?.fields ?? []) mesh.geometry.dispose(); this.material.dispose(); this.texture.dispose(); this.lamps.dispose(); this.around.dispose(); this.fittings.dispose(); this.root.removeFromParent();
  }
}
