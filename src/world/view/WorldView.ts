import { Color, DataTexture, DirectionalLight, Fog, Group, HemisphereLight, LinearMipmapLinearFilter, LinearFilter, Mesh, MeshStandardMaterial, type PerspectiveCamera, RepeatWrapping, Scene, SRGBColorSpace } from 'three';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { defaultPost, type PostParams } from '@/game/rendering/PostPipeline';
import type { QualityId, QualityProfile } from '@/game/rendering/quality';
import { CHUNK, type Chunk, keyOf } from '../core/chunk';
import type { Keeper } from '../stream/Chunks';
import { groundMesh, solidMesh } from './chunkMesh';

/** Metres that can be seen; what is loaded reaches just as far, and the haze hides where it ends. */
export const SIGHT: Readonly<Record<QualityId, number>> = { LOW: 220, MEDIUM: 300, HIGH: 380, ULTRA: 460 };
/** Metres around the player with shadows, and steps in which these follow. */
const SHADE = 30, FOLLOW = 2;
const SKY = '#b9cbe0';

/** A square metre with a fine line round it: without any marks nobody can tell how fast they are. */
function metre(): DataTexture {
  const n = 64, px = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const x = i % n, y = Math.floor(i / n), v = x === 0 || y === 0 ? 176 : 246 + ((x * 7 + y * 13) % 5) * 2; px.set([v, v, v, 255], i * 4); }
  const t = new DataTexture(px, n, n);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = SRGBColorSpace; t.needsUpdate = true;
  return t;
}

/** The plain picture of the test area: light, haze and the pieces that are loaded. */
export class WorldView implements Keeper {
  readonly scene = new Scene();
  readonly world = this.scene;
  readonly sight = SIGHT;
  private readonly pieces = new Map<string, Group>();
  private readonly map = metre();
  private readonly earth = new MeshStandardMaterial({ map: this.map, color: '#8d9a80', roughness: 0.96 });
  private readonly stone = new MeshStandardMaterial({ map: this.map, vertexColors: true, roughness: 0.88 });
  private readonly sun = new DirectionalLight('#fff0d8', 3.4);
  private readonly fog = new Fog(SKY, 60, 300);
  private readonly post = { ...defaultPost(), bloom: 0.12, vignette: 0.2, grain: 0, exposure: 0.92 };

  constructor(private readonly gr: GameRenderer) {
    const { scene, sun } = this;
    scene.background = new Color(SKY); scene.fog = this.fog;
    Object.assign(sun.shadow.camera, { left: -SHADE, right: SHADE, top: SHADE, bottom: -SHADE, near: 1, far: 160 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target, new HemisphereLight('#cfe0f5', '#77705f', 1.7));
    this.quality(gr.quality);
  }

  quality(q: QualityProfile) {
    const { sun, fog } = this;
    fog.far = SIGHT[q.id]; fog.near = fog.far * 0.35;
    sun.castShadow = q.shadow > 0;
    if (q.shadow && sun.shadow.mapSize.x !== q.shadow) { sun.shadow.mapSize.setScalar(q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    this.map.anisotropy = q.anisotropy; this.map.needsUpdate = true;
  }

  add(c: Chunk) {
    const g = new Group(), solids = solidMesh(c);
    g.add(new Mesh(groundMesh(c), this.earth)); if (solids) g.add(new Mesh(solids, this.stone));
    for (const m of g.children) m.castShadow = m.receiveShadow = true;
    g.position.set(c.cx * CHUNK, 0, c.cz * CHUNK); g.updateMatrixWorld(true);
    this.pieces.set(keyOf(c.cx, c.cz), g); this.scene.add(g);
  }
  remove(key: string) {
    const g = this.pieces.get(key);
    if (!g) return;
    for (const m of g.children) (m as Mesh).geometry.dispose();
    g.removeFromParent(); this.pieces.delete(key);
  }

  draw(lens: PerspectiveCamera, x: number, y: number, z: number, _floor: number, time: number, _dt?: number, post?: (own: PostParams) => PostParams) {
    const { gr, sun } = this, at = (v: number) => Math.round(v / FOLLOW) * FOLLOW;
    sun.target.position.set(at(x), at(y), at(z)); sun.position.copy(sun.target.position); sun.position.x += 38; sun.position.y += 62; sun.position.z += 30;
    if (lens.aspect !== gr.aspect || lens.far !== this.fog.far + 20) { lens.aspect = gr.aspect; lens.far = this.fog.far + 20; lens.updateProjectionMatrix(); }
    gr.beginFrame(); gr.render(this.scene, lens, post ? post(this.post) : this.post, time);
  }

  dispose() {
    for (const key of [...this.pieces.keys()]) this.remove(key);
    this.sun.dispose(); this.earth.dispose(); this.stone.dispose(); this.map.dispose(); this.scene.clear();
  }
}
