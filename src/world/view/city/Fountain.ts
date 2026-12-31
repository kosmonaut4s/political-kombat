import { AdditiveBlending, BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, type Object3D, Points, ShaderMaterial, Sphere, type Texture, Vector3, Vector4 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Disposer } from '@/game/arenas/kit';
import { readSheet } from '@/game/engine/assets';
import { assetUrl } from '@/services/assetUrl';
import { BASIN, FOUNTAIN_Y } from '../../city/fountain';
import { FOUNTAIN } from '../../city/life';
import { CELLS, CHUNK, type Chunk, chunkOf } from '../../core/chunk';
import { ALL_ON, SPRING_GLSL, stoneAndCopper } from './FountainLook';
import { later } from './bake';
import { dents, plan, type Water, water } from './FountainWater';
import { life } from './LifeField';
import { type Frame, type Layer, type Shared, uFine, uStill } from './shared';

/** Metres from the player up to which it is there, and from the camera up to which water, drops and mist are drawn. */
const SIGHT = 420, FALLS = 150, DROPS = 60, MIST = 110;
/** How far its light gets on the ground, from the middle. */
const LIT = 24;
const SHEETS = ['light', 'band', 'band-fine'] as const;

/**
 * The Brunnen der Völkerfreundschaft on Alexanderplatz. Its form and its light come from Blender (tools/fountain), the water is calculated: it follows real throws from shell to
 * shell and comes down where those end. As long as nobody has opened the valve it is dry and dark; then the water runs down the spiral, and the lamps go on with it.
 */
export class Fountain implements Layer {
  private readonly d = new Disposer();
  /** Seconds since the valve was opened: it goes down again when the square falls back; -1: nobody has looked yet. */
  private readonly clock = { value: -1 };
  private readonly own: Record<string, { value: unknown }>;
  private readonly me = new Vector3();
  private readonly wet: Water; private readonly body: Mesh; private readonly pools: Mesh; private readonly falls: Mesh; private readonly drops: Points; private readonly mist: Mesh; private readonly shine: Mesh; private readonly all: Object3D[];
  private readonly here = new Map<string, Chunk>(); private readonly sheets = new Map<string, Texture>();
  private coming?: Promise<void>; private gone = false; private drawn = 0; private most = 0;

  constructor(private readonly s: Shared) {
    const { d } = this, foot = new Vector3(FOUNTAIN.x, FOUNTAIN_Y, FOUNTAIN.z), sheet = () => ({ value: null as Texture | null });
    this.own = { uClock: this.clock, uFoot: { value: foot }, uFit: { value: new Vector4(0, 0, 0, 1) }, uMe: { value: this.me }, uLight: sheet(), uBand: sheet(), uBandFine: sheet(), uDents: { value: d.add(later(dents(null), 'dents')) } };
    this.wet = water(d, s, this.own, { value: d.add(later(plan(null), 'plan')) }); const { pools, falls, drops, mist } = this.wet, mesh = <T extends Object3D>(o: T, order = 0) => { o.matrixAutoUpdate = false; o.visible = false; o.renderOrder = order; s.world.add(o); return o; };
    // a speck of it is there from the beginning, so that its shader is made while the city loads
    const speck = d.add(new BufferGeometry()); speck.setAttribute('position', new Float32BufferAttribute(new Float32Array(9), 3)); speck.setAttribute('normal', new Float32BufferAttribute(new Float32Array(9), 3)); speck.setAttribute('uv', new Float32BufferAttribute(new Float32Array(6), 2)); speck.setAttribute('uv1', new Float32BufferAttribute(new Float32Array(6), 2)); speck.setAttribute('color', new Float32BufferAttribute(new Float32Array(12), 4));
    this.body = mesh(new Mesh(speck, stoneAndCopper(d, s, this.own))); this.pools = mesh(new Mesh(pools.geometry, pools.material)); this.falls = mesh(new Mesh(falls.geometry, falls.material), 11); this.drops = mesh(new Points(drops.geometry, drops.material), 12); this.mist = mesh(new Mesh(mist.geometry, mist.material), 13);
    this.shine = mesh(new Mesh(d.add(new BufferGeometry()), this.glow()), 1); this.all = [this.body, this.pools, this.falls, this.drops, this.mist, this.shine];
    for (const o of [this.pools, this.falls, this.drops, this.mist, this.shine] as Mesh[]) o.geometry.boundingSphere = new Sphere(foot.clone().setY(FOUNTAIN_Y + 2), o === this.shine ? LIT + 6 : 12);
    this.quality(s);
  }

  /** What falls on the paving around it: gold from the shells, and the colours of the water between. */
  private glow(): ShaderMaterial {
    return this.d.add(new ShaderMaterial({
      uniforms: { uClock: this.clock, uTime: this.s.uniforms.uTime, uStill, uFine, uFoot: this.own.uFoot }, transparent: true, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'uniform vec3 uFoot; varying vec2 vP; varying float vFar; void main() { vP = position.xz - uFoot.xz; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vFar = - p.z; gl_Position = projectionMatrix * p; }',
      fragmentShader: /* glsl */`varying vec2 vP; varying float vFar; ${SPRING_GLSL}
        void main() {
          float r = length( vP ), a = atan( vP.y, vP.x ), k = max( 0.0, r - ${BASIN.step.toFixed(1)} ), end = step( ${(BASIN.step + 0.02).toFixed(2)}, r ) * ( 1.0 - smoothstep( ${(LIT - 7).toFixed(1)}, ${LIT.toFixed(1)}, r ) ), grain = 0.55 + 0.6 * texture( uFine, vec3( vP / 1.3, 0.0 ) ).a;
          vec3 c = vec3( 1.0, 0.62, 0.26 ) * lampAt( 3.4 ) * 0.17 * exp( - k * 0.16 ) + tint( a ) * seaAt( a ) * ( 0.2 * exp( - k * 0.42 ) + 0.05 ) * ( 0.75 + 0.8 * dance( vP * 0.5 ) );
          gl_FragColor = vec4( c * end * grain * exp( - vFar * vFar * 0.0000044 ), 1.0 );
        }`,
    }));
  }

  private load() {
    return this.coming ??= (async () => {
      const [{ scene }] = await Promise.all([new GLTFLoader().loadAsync(assetUrl('assets/fountain/fountain.glb')), this.dress()]); if (this.gone) return;
      const from = scene.children[0] as Mesh, { body } = this, foot = this.own.uFoot.value as Vector3; this.d.add(from.geometry); (this.own.uFit.value as Vector4).set(from.position.x, from.position.y, from.position.z, from.scale.x);
      from.geometry.boundingSphere = new Sphere(new Vector3(), 1.1); body.geometry = from.geometry; body.matrix.copy(new Matrix4().compose(from.position.clone().add(foot), from.quaternion, from.scale)); body.matrixWorldNeedsUpdate = true; body.castShadow = true; this.drawn = 1;
    })().catch((e: unknown) => console.error('Brunnen', e));
  }
  /** The sheets for this device; those that are there already stay. */
  private async dress() {
    const fine = this.s.q.texture > 1024, names = SHEETS.filter((n) => fine || n !== 'band-fine').map((n) => (fine ? n : `${n}-low`)), fresh = names.filter((n) => !this.sheets.has(n));
    const got = await Promise.all(fresh.map((n) => readSheet(assetUrl(`assets/fountain/${n}.webp`), false))); for (const t of got) this.d.add(t).anisotropy = 8; if (this.gone) { this.d.dispose(); return; }
    await this.s.gr.upload(got); fresh.forEach((n, i) => this.sheets.set(n, got[i])); for (const [i, key] of (['uLight', 'uBand', 'uBandFine'] as const).entries()) { const t = this.sheets.get(names[i]); if (t) this.own[key].value = t; }
  }
  quality(s: Shared) {
    const { falls, drops } = this.wet, fine = s.q.detail, most = fine ? 1 : s.q.id === 'LOW' ? 0.6 : 0.8; this.most = s.q.density;
    for (const m of [this.body.material, this.pools.material] as ShaderMaterial[]) if (('FINE' in m.defines) !== fine) { m.defines = fine ? { FINE: 1 } : {}; m.needsUpdate = true; }
    falls.geometry.instanceCount = Math.round(this.wet.all.length * most); drops.geometry.setDrawRange(0, Math.round(this.wet.all.length * (fine ? 4 : 1.5)));
    if (this.coming) void this.coming.then(() => this.dress()).catch((e: unknown) => console.error('Brunnen', e));
  }

  add(c: Chunk) {
    const reach = (at: number, i: number) => at + LIT > i * CHUNK && at - LIT < (i + 1) * CHUNK; if (!reach(FOUNTAIN.x, c.cx) || !reach(FOUNTAIN.z, c.cz)) return;
    this.here.set(`${c.cx},${c.cz}`, c); this.floor(); void this.load();
  }
  remove(key: string) { if (this.here.delete(key)) this.floor(); }
  /** The ground around it once more, a finger's breadth higher, for its light. */
  private floor() {
    const side = CHUNK / CELLS, at: number[] = [], index: number[] = [], { shine } = this;
    for (const { cx, cz, heights } of this.here.values()) for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
      const x = cx * CHUNK + i * side, z = cz * CHUNK + j * side, d = Math.hypot(x + side / 2 - FOUNTAIN.x, z + side / 2 - FOUNTAIN.z); if (d > LIT + 2 || d < BASIN.step - 6) continue;
      const k = at.length / 3; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) at.push(x + u * side, heights[(j + v) * (CELLS + 1) + i + u] + 0.03, z + v * side); index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
    shine.geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); shine.geometry.setIndex(index);
  }
  hidden(): Object3D[] { return [this.drops, this.mist, this.shine]; }

  update({ dt, x, y, z, lens }: Frame) {
    const { clock, me } = this, near = this.here.has(`${chunkOf(FOUNTAIN.x)},${chunkOf(FOUNTAIN.z)}`) && Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < SIGHT, eye = Math.hypot(lens.position.x - FOUNTAIN.x, lens.position.y - FOUNTAIN_Y, lens.position.z - FOUNTAIN.z), first = this.drawn < 3;
    if (near) {
      const on = life.at(FOUNTAIN.x, FOUNTAIN.z, 'platz', true) > 0.4;
      clock.value = clock.value < 0 ? (on ? 99 : 0) : on ? Math.min(99, clock.value + dt) : Math.max(0, Math.min(clock.value, ALL_ON) - dt * 3);
      const r = Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z), wades = r < BASIN.inner - 0.2 ? y < FOUNTAIN_Y + BASIN.wInner && y > FOUNTAIN_Y + 1 : r < BASIN.pool && r > BASIN.inner && y < FOUNTAIN_Y + BASIN.wPool; me.set(x - FOUNTAIN.x, Math.max(0, Math.min(1, me.y + (wades ? dt * 4 : -dt * 1.5))), z - FOUNTAIN.z);
    }
    if (first) this.drawn++; const runs = clock.value > 0;
    [near, near, near && runs && eye < FALLS, near && runs && eye < DROPS, near && runs && eye < MIST && this.most > 0.9, near && runs && eye < 260].forEach((v, i) => { this.all[i].visible = v || first; });
  }
  dispose() { this.gone = true; for (const o of this.all) o.removeFromParent(); this.d.dispose(); }
}
