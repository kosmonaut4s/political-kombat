import {
  type BufferGeometry, BufferAttribute, BufferGeometry as Geometry, CircleGeometry, type Color, CustomBlending, DoubleSide, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InstancedMesh,
  InterleavedBufferAttribute, Matrix4, Mesh, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, type PerspectiveCamera, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, type Texture, Vector3,
} from 'three';
import { markActor } from '@/game/rendering/PlanarReflection';
import type { QualityProfile } from '@/game/rendering/quality';
import { noiseTexture } from './noise';
import { BUBBLE, BURST, CONE, CRACK, CRYSTAL, FLAME, GLOW, LEAF, RIBBON, RING, SHEET_VERT, SHIELD, STRIP_FRAG, STRIP_VERT } from './shaders';

export interface P3 { x: number; y: number; z: number }

const STRIDE = 24, NONE = [0, 0, 0, 0] as const;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
export const FLOOR = new Quaternion().setFromAxisAngle(X, -Math.PI / 2);
const m = new Matrix4(), v0 = new Vector3(), v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), q0 = new Quaternion();
/** Fixed pseudo-random number in -1..1. */
export const jag = (i: number, j: number): number => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };

/** Premultiplied, so one shader can add light and cover what is behind it at the same time. */
const mixed = { transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true } as const;

export interface SheetOptions {
  /** a thing instead of light: it covers what is behind it */
  solid?: boolean;
  /** print on its surface */
  map?: Texture;
  /** a translucent thing that still hides what is drawn behind it later on */
  write?: boolean;
}

/** All instances of one shape, drawn with a single call. Filled anew for every picture. */
export class Sheets {
  readonly mesh: Mesh;
  private n = 0;
  private data: Float32Array;
  private buf: InstancedInterleavedBuffer;
  private geo = new InstancedBufferGeometry();
  private cap: number;

  constructor(shape: BufferGeometry, cap: number, fragmentShader: string, order: number, o: SheetOptions = {}) {
    this.cap = cap; this.data = new Float32Array(cap * STRIDE);
    this.buf = new InstancedInterleavedBuffer(this.data, STRIDE, 1); this.buf.setUsage(DynamicDrawUsage);
    this.geo.index = shape.index;
    for (const k of ['position', 'uv', 'normal']) this.geo.setAttribute(k, shape.attributes[k]);
    for (const [i, k] of ['iR0', 'iR1', 'iR2', 'iCol', 'iPar', 'iExt'].entries()) this.geo.setAttribute(k, new InterleavedBufferAttribute(this.buf, 4, i * 4));
    this.geo.instanceCount = 0;
    this.mesh = new Mesh(this.geo, new ShaderMaterial({ uniforms: { tN: { value: noiseTexture() }, ...(o.map ? { tMap: { value: o.map } } : {}) }, vertexShader: SHEET_VERT, fragmentShader, ...(o.solid ? { side: DoubleSide } : mixed), ...(o.write ? { depthWrite: true } : {}), ...(o.map ? { defines: { PRINT: '' } } : {}) }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false;
  }
  draw(p: P3, q: Quaternion, sx: number, sy: number, sz: number, c: Color, a: number, time: number, seed: number, z = 0, w = 0, ext: readonly number[] = NONE) {
    if (this.n >= this.cap || a < 0.005) return;
    const d = this.data, o = this.n++ * STRIDE, e = m.compose(v0.set(p.x, p.y, p.z), q, v1.set(sx, sy, sz)).elements;
    for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) d[o + i * 4 + k] = e[k * 4 + i];
    d[o + 12] = c.r; d[o + 13] = c.g; d[o + 14] = c.b; d[o + 15] = a; d[o + 16] = time; d[o + 17] = seed; d[o + 18] = z; d[o + 19] = w;
    for (let i = 0; i < 4; i++) d[o + 20 + i] = ext[i];
  }
  /** The same by its two edges instead of turn and size, for flat things that point anywhere. */
  span(x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, c: Color, a: number) {
    if (this.n >= this.cap || a < 0.005) return;
    const d = this.data, o = this.n++ * STRIDE; d.fill(0, o, o + STRIDE);
    d[o] = ax; d[o + 1] = bx; d[o + 3] = x; d[o + 4] = ay; d[o + 5] = by; d[o + 7] = y; d[o + 8] = az; d[o + 9] = bz; d[o + 11] = z;
    d[o + 12] = c.r; d[o + 13] = c.g; d[o + 14] = c.b; d[o + 15] = a;
  }
  begin() { this.n = 0; }
  finish() {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * STRIDE); this.buf.needsUpdate = true; }
  }
  dispose() { this.geo.dispose(); (this.mesh.material as ShaderMaterial).dispose(); }
}

export const Band = { bolt: 0, dark: 1, streak: 2, wind: 3, sweep: 4 } as const;
/** Bands with a course of their own: lightning, trails, streaks of light. They always turn their face to the camera. */
class Strips {
  readonly mesh: Mesh;
  private geo = new Geometry();
  private cap: number;
  private pos: Float32Array; private col: Float32Array; private uv: Float32Array; private idx: Uint16Array;
  private n = 0; private from = 0; private ni = 0;
  private kind = 0; private seed = 0; private c: Color | null = null;
  private time = { value: 0 };
  /** centre line, half width and strength of the open band */
  private line: Float32Array;

  constructor(cap: number, order: number) {
    this.cap = cap; this.line = new Float32Array(cap * 5);
    this.pos = new Float32Array(cap * 6); this.col = new Float32Array(cap * 8); this.uv = new Float32Array(cap * 8); this.idx = new Uint16Array(cap * 6);
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage)); this.geo.setAttribute('aCol', new BufferAttribute(this.col, 4).setUsage(DynamicDrawUsage)); this.geo.setAttribute('aUv', new BufferAttribute(this.uv, 4).setUsage(DynamicDrawUsage));
    this.geo.setIndex(new BufferAttribute(this.idx, 1).setUsage(DynamicDrawUsage));
    this.mesh = new Mesh(this.geo, new ShaderMaterial({ uniforms: { tN: { value: noiseTexture() }, uT: this.time }, vertexShader: STRIP_VERT, fragmentShader: STRIP_FRAG, ...mixed }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false;
  }
  open(kind: number, c: Color, seed = 0) { this.kind = kind; this.c = c; this.seed = seed; this.from = this.n; }
  point(x: number, y: number, z: number, half: number, a: number) {
    if (this.n >= this.cap) return;
    const l = this.line, o = this.n++ * 5;
    l[o] = x; l[o + 1] = y; l[o + 2] = z; l[o + 3] = half; l[o + 4] = a;
  }
  close(eye: Vector3) {
    const { from, n, line: l, pos, col, uv, idx, c } = this;
    if (n - from < 2 || !c) { this.n = from; return; }
    for (let i = from; i < n; i++) {
      const o = i * 5, a = Math.max(from, i - 1) * 5, b = Math.min(n - 1, i + 1) * 5;
      v0.set(l[b] - l[a], l[b + 1] - l[a + 1], l[b + 2] - l[a + 2]); v1.set(eye.x - l[o], eye.y - l[o + 1], eye.z - l[o + 2]);
      v2.crossVectors(v0, v1); const s = v2.length() || 1; v2.multiplyScalar(l[o + 3] / s);
      const u = (i - from) / (n - 1 - from);
      for (const e of [0, 1]) {
        const k = e ? 1 : -1, p = (i * 2 + e) * 3, g = (i * 2 + e) * 4;
        pos[p] = l[o] + v2.x * k; pos[p + 1] = l[o + 1] + v2.y * k; pos[p + 2] = l[o + 2] + v2.z * k;
        col[g] = c.r; col[g + 1] = c.g; col[g + 2] = c.b; col[g + 3] = l[o + 4]; uv[g] = u; uv[g + 1] = k; uv[g + 2] = this.kind; uv[g + 3] = this.seed;
      }
      if (i > from) { const t = i * 2, j = this.ni; idx[j] = t - 2; idx[j + 1] = t - 1; idx[j + 2] = t; idx[j + 3] = t; idx[j + 4] = t - 1; idx[j + 5] = t + 1; this.ni += 6; }
    }
  }
  begin() { this.n = this.ni = 0; }
  finish(now: number) {
    this.time.value = now; this.mesh.visible = this.ni > 0;
    if (!this.ni) return;
    this.geo.setDrawRange(0, this.ni);
    for (const [k, size] of [['position', 6], ['aCol', 8], ['aUv', 8]] as const) { const a = this.geo.attributes[k] as BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * size); a.needsUpdate = true; }
    const x = this.geo.index!; x.clearUpdateRanges(); x.addUpdateRange(0, this.ni); x.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); (this.mesh.material as ShaderMaterial).dispose(); }
}

/** Lumps of stone with glowing gaps. Real geometry with light and shadow, because stone made of light looks like a sticker. */
class Rocks {
  readonly mesh: InstancedMesh;
  private n = 0;
  private heat: InstancedBufferAttribute;
  private cap: number;
  constructor(cap: number) {
    this.cap = cap;
    const g = new IcosahedronGeometry(1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.78 + 0.3 * jag(Math.round(x * 40), Math.round(y * 40) * 3.1 + Math.round(z * 40) * 7.7);
      p.setXYZ(i, x * k, y * k * 0.86, z * k * 0.92);
    }
    this.heat = new InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    g.setAttribute('aHeat', this.heat); g.computeVertexNormals();
    const mat = new MeshStandardMaterial({ color: '#1f1d22', roughness: 0.78, metalness: 0.1, flatShading: true });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.tN = { value: noiseTexture() };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aHeat; varying vec4 vHeat; varying vec3 vRock;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat; vRock = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vHeat; varying vec3 vRock; uniform sampler2D tN;')
        .replace('#include <emissivemap_fragment>', 'vec4 rn = texture2D( tN, vRock.xy * 0.3 + vRock.z * vec2( 0.21, 0.17 ) + vHeat.a );\ndiffuseColor.rgb *= 0.45 + 1.0 * rn.b;\ntotalEmissiveRadiance += vHeat.rgb * ( 1.0 - smoothstep( 0.01, 0.17, rn.a ) ) * ( 0.6 + 3.4 * rn.r );');
    };
    mat.customProgramCacheKey = () => 'pk-rock';
    this.mesh = new InstancedMesh(g, mat, cap);
    this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false;
  }
  draw(p: P3, size: number, turn: number, glow: Color, heat: number, i: number) {
    if (this.n >= this.cap || size < 0.004) return;
    const k = this.n++, h = this.heat.array as Float32Array;
    q0.setFromAxisAngle(v1.set(jag(i, 1), jag(i, 2) + 0.2, jag(i, 3)).normalize(), turn + i);
    this.mesh.setMatrixAt(k, m.compose(v0.set(p.x, p.y, p.z), q0, v2.set(size * (1 + 0.25 * jag(i, 4)), size * (1 + 0.25 * jag(i, 5)), size * (1 + 0.2 * jag(i, 6)))));
    h[k * 4] = glow.r * heat; h[k * 4 + 1] = glow.g * heat; h[k * 4 + 2] = glow.b * heat; h[k * 4 + 3] = (i * 0.173) % 1;
  }
  begin() { this.n = 0; }
  finish() {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0;
    if (!this.n) return;
    for (const [a, k] of [[this.mesh.instanceMatrix, 16], [this.heat, 4]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * k); a.needsUpdate = true; }
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as MeshStandardMaterial).dispose(); this.mesh.dispose(); }
}

// ---------------------------------------------------------------- shapes
function build(pos: number[], uv: number[], index: number[]): BufferGeometry {
  const g = new Geometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
/** Band that climbs in two and a half turns: radius .36 to .82, height -.88 to .92. */
function helix(): BufferGeometry {
  const n = 84, p: number[] = [], u: number[] = [], ix: number[] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n, a = f * Math.PI * 4.9, r = 0.36 + f * 0.46;
    for (const s of [-1, 1]) { p.push(Math.cos(a) * (r + s * 0.05), f * 1.8 - 0.88 + s * 0.15, Math.sin(a) * (r + s * 0.05)); u.push(f, s * 0.5 + 0.5); }
    if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
  }
  return build(p, u, ix);
}
function dome(): BufferGeometry {
  const g = new CircleGeometry(1, 40), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.28 * (1 - p.getX(i) ** 2 - p.getY(i) ** 2));
  return g;
}
function crystal(): BufferGeometry {
  const p: number[] = [], u: number[] = [], ix: number[] = [], N = 6;
  for (let i = 0; i < N; i++) {
    const at = (k: number, r: number, y: number) => { const a = (k / N) * Math.PI * 2, w = r * (1 + 0.22 * jag(k % N, 5)); p.push(Math.cos(a) * w, y, Math.sin(a) * w); }, k = p.length / 3;
    at(i, 0.8, 0); at(i + 1, 0.8, 0); at(i, 1, 0.6 + 0.12 * jag(i, 9)); at(i + 1, 1, 0.6 + 0.12 * jag((i + 1) % N, 9)); p.push(0.12, 1, 0.05);
    u.push(i / N + 0.001, 0, (i + 1) / N - 0.001, 0, i / N + 0.001, 0.6, (i + 1) / N - 0.001, 0.6, (i + 0.5) / N, 1);
    ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3, k + 2, k + 4, k + 3);
  }
  return build(p, u, ix);
}
const leaf = () => build([-0.9, 0, 0, -0.22, -0.32, 0.11, 0.39, -0.26, 0.1, 0.95, 0, 0, 0.39, 0.28, 0.1, -0.22, 0.32, 0.11, 0, 0, 0.3], [0, 0.5, 0.35, 0, 0.69, 0.1, 1, 0.5, 0.69, 0.9, 0.35, 1, 0.5, 0.5], [0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0, 6]);

/**
 * Drawing kit of the skill effects. Everything is drawn anew for every picture: whoever paints asks where the bones are now, so
 * nothing can come off the figure it belongs to. Fixed memory, one draw call per kind of shape and none for shapes nobody uses.
 */
export class Kit {
  readonly group = new Group();
  /** clock of the effects, runs slower while a blow makes the picture stand still; `clock` is that of the trails, which hardly wait */
  now = 0;
  clock = 0;
  /** share of the small parts that are drawn, and number of large layers */
  density!: number;
  layers!: number;
  readonly eye = new Vector3();
  readonly face = new Quaternion();
  /** strength of rings, glows, flames and explosions: a contact dies down by the clock on the wall */
  gain = 1;
  private plane = new PlaneGeometry(2, 2);
  private quad = { ring: this.sheet(this.plane, 40, RING, 26), glow: this.sheet(this.plane, 28, GLOW, 29), flame: this.sheet(new PlaneGeometry(1, 1), 14, FLAME, 27), burst: this.sheet(this.plane, 10, BURST, 28), crack: this.sheet(this.plane, 6, CRACK, 3), cone: this.sheet(new PlaneGeometry(1, 1), 4, CONE, 24) };
  private body = { helix: this.sheet(helix(), 14, RIBBON, 25), shield: this.sheet(dome(), 6, SHIELD, 28), bubble: this.sheet(new SphereGeometry(1, 40, 24), 3, BUBBLE, 28), crystal: this.sheet(crystal(), 90, CRYSTAL, 21), leaf: this.sheet(leaf(), 120, LEAF, 0, true) };
  private sheets = [...Object.values(this.quad), ...Object.values(this.body)];
  private strips!: Strips;
  private rocks = new Rocks(112);

  constructor(q: QualityProfile) {
    for (const s of this.sheets) this.group.add(s.mesh);
    this.group.add(this.rocks.mesh);
    this.adapt(q);
  }
  /** How much is drawn on this quality level. Nothing is lost by it, since everything is drawn anew for the next picture anyway. */
  adapt(q: QualityProfile) {
    this.density = Math.min(1.15, q.particles); this.layers = q.id === 'LOW' ? 2 : q.id === 'MEDIUM' ? 3 : 4;
    this.strips?.mesh.removeFromParent(); this.strips?.dispose();
    this.strips = new Strips(q.id === 'LOW' ? 700 : 1600, 27); this.group.add(this.strips.mesh);
    this.rocks.mesh.castShadow = this.rocks.mesh.receiveShadow = q.shadow > 0;
    markActor(this.group);
  }
  private sheet(g: BufferGeometry, cap: number, frag: string, order: number, solid = false) { return new Sheets(g, cap, frag, order, { solid }); }

  /** number of small parts for this quality level */
  count(n: number): number { return Math.max(1, Math.round(n * this.density)); }

  begin(camera: PerspectiveCamera, dt: number, real = dt) {
    this.now += dt; this.clock += real; this.eye.copy(camera.position); this.face.copy(camera.quaternion);
    for (const s of this.sheets) s.begin();
    this.strips.begin(); this.rocks.begin();
  }
  finish() { for (const s of this.sheets) s.finish(); this.strips.finish(this.now); this.rocks.finish(); }

  /** Rotation about the vertical axis for something that faces along the stage and still shows itself to the camera. `open` in degrees, 0 = seen from the side. */
  gate(dir: number, open: number, out = new Quaternion()): Quaternion { return out.setFromAxisAngle(Y, dir * (Math.PI / 2 - (open * Math.PI) / 180)); }

  ring(p: P3, r: number, c: Color, a: number, how: Quaternion = this.face, ticks = 0, rough = 1, seed = 0) { const k = r / 0.7; this.quad.ring.draw(p, how, k, k, k, c, a * this.gain, this.now, seed, ticks, rough); }
  /** Ellipse instead of a circle. */
  oval(p: P3, rx: number, ry: number, c: Color, a: number, how: Quaternion, rough = 1, seed = 0) { this.quad.ring.draw(p, how, rx / 0.7, ry / 0.7, 1, c, a * this.gain, this.now, seed, 0, rough); }
  /** `core` is the strength of the white centre, `near` metres are taken off the way to the camera so that a hand does not cut the light in half. */
  glow(p: P3, r: number, c: Color, a: number, core = 0, near = 0.12, how: Quaternion = this.face) {
    v3.set(this.eye.x - p.x, this.eye.y - p.y, this.eye.z - p.z); const l = v3.length() || 1;
    this.quad.glow.draw(v3.multiplyScalar(near / l).add(p as Vector3), how, r, r, r, c, a * this.gain, this.now, (p.x * 0.31 + p.y * 0.17) % 1, core);
  }
  helix(p: P3, turn: number, sx: number, sy: number, c: Color, a: number, seed = 0, lean = 0) { this.body.helix.draw(p, q0.setFromAxisAngle(v3.set(0, 0, 1), lean).multiply(qy.setFromAxisAngle(Y, turn)), sx, sy, sx, c, a, this.now, seed); }
  shield(p: P3, q: Quaternion, sx: number, sy: number, c: Color, a: number, gone: number, blow: readonly number[]) { this.body.shield.draw(p, q, sx, sy, Math.max(sx, sy), c, a, this.now, 0.37, gone, 0, blow); }
  bubble(p: P3, sx: number, sy: number, c: Color, a: number, gone: number, blow: readonly number[], size = 1) { this.body.bubble.draw(p, q0.setFromAxisAngle(Y, this.now * 0.35), sx, sy, sx, c, a, this.now, 0.71, gone, size, blow); }
  /** Flames that fly towards (dx, dy, dz) and end at `p`. */
  comet(p: P3, dx: number, dy: number, dz: number, long: number, wide: number, c: Color, a: number, head = 1, seed = 0) {
    const x = v2.set(dx, dy, dz).normalize(), z = v3.set(this.eye.x - p.x, this.eye.y - p.y, this.eye.z - p.z); z.addScaledVector(x, -z.dot(x)).normalize();
    m.makeBasis(x, v1.crossVectors(z, x), z); q1.setFromRotationMatrix(m);
    const back = long * (head > 0 ? 0.37 : 0.5);
    this.quad.flame.draw(v3.set(p.x - x.x * back, p.y - x.y * back, p.z - x.z * back), q1, long, wide, 1, c, a * this.gain, this.now, seed, long / wide, head);
  }
  burst(p: P3, r: number, c: Color, a: number, u: number, cloud: number, seed = 0) { if (u < 1) this.quad.burst.draw(p, this.face, r, r, r, c, a * this.gain, this.now, seed, u, cloud); }
  crack(x: number, z: number, r: number, c: Color, a: number, u: number, heat: number, seed = 0) { if (u < 1) this.quad.crack.draw(v3.set(x, 0.014, z), FLOOR, r, r, r, c, a, this.now, seed, u, heat); }
  cone(p: P3, wide: number, high: number, c: Color, a: number) { this.quad.cone.draw(v3.set(p.x, p.y - high / 2, p.z), q0.setFromAxisAngle(Y, Math.atan2(this.eye.x - p.x, this.eye.z - p.z)), wide, high, 1, c, a, this.now, 0.2); }
  /** `lean` and `turn` in radians: how far it leans away from the vertical and to which side. */
  crystal(x: number, y: number, z: number, wide: number, high: number, lean: number, turn: number, c: Color, a: number, melted: number, seed: number) {
    q0.setFromAxisAngle(v3.set(Math.cos(turn), 0, Math.sin(turn)), lean); this.body.crystal.draw(v3.set(x, y, z), q0, wide, high, wide, c, a, this.now, seed, melted);
  }
  leaf(p: P3, size: number, turn: number, c: Color, i: number) { q0.setFromAxisAngle(v3.set(jag(i, 1), 0.6 + jag(i, 2), jag(i, 3)).normalize(), turn); this.body.leaf.draw(p, q0, size, size, size, c, 1, this.now, 0); }
  rock(p: P3, size: number, turn: number, glow: Color, heat: number, i: number) { this.rocks.draw(p, size, turn, glow, heat, i); }

  // ---------------------------------------------------------------- bands
  open(kind: keyof typeof Band, c: Color, seed = 0) { this.strips.open(Band[kind], c, seed); }
  point(x: number, y: number, z: number, half: number, a: number) { this.strips.point(x, y, z, half, a); }
  close() { this.strips.close(this.eye); }

  /** Lightning from a to b. It finds a new way several times a second, both ends stay where they are. */
  bolt(a: P3, b: P3, half: number, c: Color, alpha: number, seed = 0, rough = 1, forks = 2) {
    if (alpha < 0.02) return;
    const s = seed * 17.3 + Math.floor(this.now * 19 + seed * 0.61) * 1.37, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz) || 0.01, n = Math.min(24, Math.max(4, Math.round(4 + len * 9)));
    const e1 = q2.set(-dy, dx, 0); if (e1.lengthSq() < 1e-4) e1.set(1, 0, 0); e1.normalize();
    const e2 = v4.set(dx, dy, dz).normalize().cross(e1), amp = rough * Math.min(0.34, 0.05 + len * 0.13), flick = alpha * (0.72 + 0.28 * jag(s, 9));
    const way = (u: number, i: number, k: number) => (jag(s + Math.floor(u * 3), k) * (1 - (u * 3) % 1) + jag(s + Math.floor(u * 3) + 1, k) * ((u * 3) % 1)) * 0.75 + jag(s + i * 3.7, k + 2) * 0.42;
    const pts = this.way;
    this.open('bolt', c);
    for (let i = 0; i <= n; i++) {
      const u = i / n, pin = Math.min(1, u * 4.5, (1 - u) * 4.5) * amp, p = way(u, i, 1) * pin, r = way(u, i, 5) * pin * 0.7;
      pts[i * 3] = a.x + dx * u + e1.x * p + e2.x * r; pts[i * 3 + 1] = Math.max(0.02, a.y + dy * u + e1.y * p + e2.y * r); pts[i * 3 + 2] = a.z + dz * u + e1.z * p + e2.z * r;
      this.point(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], half * (0.75 + 0.25 * jag(s + i, 3)), flick);
    }
    this.close();
    for (let f = 0; f < forks; f++) {
      const i = 1 + Math.floor((jag(s, 20 + f) * 0.5 + 0.5) * (n - 2)), l = len * (0.16 + 0.2 * Math.abs(jag(s, 30 + f))), g = 0.5 + 0.5 * Math.abs(jag(s, 40 + f)), t1 = jag(s, 50 + f) > 0 ? 1 : -1, t2 = jag(s, 60 + f) * 0.7;
      let x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2];
      this.open('bolt', c);
      for (let j = 0; j <= 5; j++) {
        const w = 1 - j / 5.5;
        this.point(x, Math.max(0.02, y), z, half * 0.6 * (0.4 + 0.6 * w), flick * 0.85 * w);
        const st = l / 5, k = jag(s + j * 1.9, 70 + f) * 0.7;
        x += st * (dx / len + e1.x * (t1 * g + k) + e2.x * t2); y += st * (dy / len + e1.y * (t1 * g + k) + e2.y * t2); z += st * (dz / len + e1.z * (t1 * g + k) + e2.z * t2);
      }
      this.close();
    }
  }
  private way = new Float32Array(26 * 3);

  dispose() { for (const s of this.sheets) s.dispose(); this.strips.dispose(); this.rocks.dispose(); this.plane.dispose(); }
}
const qy = new Quaternion(), q1 = new Quaternion(), q2 = new Vector3(), v4 = new Vector3();
