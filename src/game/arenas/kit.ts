import {
  AdditiveBlending, BackSide, BoxGeometry, type BufferGeometry, CanvasTexture, Color, type ColorRepresentation, ConeGeometry, CylinderGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedBufferAttribute,
  InstancedBufferGeometry, InstancedMesh, LinearFilter, type Material, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, type MeshStandardMaterialParameters, NormalBlending, Object3D, PlaneGeometry, PMREMGenerator, Quaternion, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, type Texture, Vector2, Vector3, type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadTexture, releaseTexture } from '@/game/engine/assets';
import { Rng } from '@/utils/random';
import { outline, SEATED, spectator, STANDING } from './kitPeople';

const m4 = new Matrix4(), q4 = new Quaternion(), v3a = new Vector3(), v3b = new Vector3();

/** Keeps track of everything an arena allocates so that leaving it frees all GPU memory. */
export class Disposer {
  private items: { dispose(): void }[] = [];
  private shared: Texture[] = [];
  add<T extends { dispose(): void }>(x: T): T { this.items.push(x); return x; }
  async env(name: string, o: { srgb?: boolean } = {}): Promise<Texture> {
    const t = await loadTexture(`env/${name}`, { srgb: o.srgb ?? true, repeat: 1 });
    this.shared.push(t);
    return t;
  }
  dispose() {
    for (const i of this.items) i.dispose();
    for (const t of this.shared) releaseTexture(t);
    this.items = [];
    this.shared = [];
  }
}

export interface SurfaceOptions extends MeshStandardMaterialParameters { /** metres covered by one texture tile */ tile?: number }

/** Loads `<name>`, optional `<name>_n` and `<name>_r` and builds a tiling PBR material. */
export async function surface(d: Disposer, name: string, o: SurfaceOptions & { normal?: boolean; rough?: boolean } = {}): Promise<MeshStandardMaterial> {
  const { tile = 4, normal, rough, ...rest } = o;
  const [map, normalMap, roughnessMap] = await Promise.all([d.env(name), normal ? d.env(`${name}_n`, { srgb: false }) : null, rough ? d.env(`${name}_r`, { srgb: false }) : null]);
  const m = d.add(new MeshStandardMaterial({ map, normalMap, roughnessMap, roughness: rough ? 1 : 0.8, ...rest }));
  m.userData.tile = tile;
  return m;
}
/** Facade lighting from floor spots: warm light that fades out with height. `flat` calms the texture for distant walls. */
export function uplight(m: MeshStandardMaterial, color: ColorRepresentation, power: number, y0: number, falloff: number, flat = 0): MeshStandardMaterial {
  const u = { uUpF: { value: flat }, uUpC: { value: new Color(color).multiplyScalar(power) }, uUpR: { value: new Vector2(y0, falloff) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vUpP;').replace('#include <project_vertex>', '#include <project_vertex>\nvUpP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vUpP; uniform vec3 uUpC; uniform vec2 uUpR; uniform float uUpF;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = mix( diffuseColor.rgb, diffuse * textureLod( map, vMapUv, 7.0 ).rgb, uUpF );`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float h = max( 0.0, vUpP.y - uUpR.x ); vec3 wn = inverseTransformDirection( normal, viewMatrix );
          float pool = 0.62 + 0.38 * cos( vUpP.x * 1.366 ); float up = exp( -h / uUpR.y ) * pool * ( 0.45 + 0.55 * saturate( wn.z ) ) * ( wn.y > 0.7 ? 0.1 : 1.0 ) + 0.5 * saturate( -wn.y ) * exp( -h / ( uUpR.y * 2.5 ) );
          totalEmissiveRadiance += diffuseColor.rgb * uUpC * up; }`);
  };
  m.customProgramCacheKey = () => 'pk-uplight';
  return m;
}
export const plain = (d: Disposer, o: MeshStandardMaterialParameters): MeshStandardMaterial => d.add(new MeshStandardMaterial(o));
/** Unlit, HDR-bright surface for lamps, screens and windows. */
export const glowing = (d: Disposer, color: ColorRepresentation, power = 2, map: Texture | null = null): MeshBasicMaterial =>
  d.add(new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), map, fog: true }));

/** Projects UVs from the dominant axis in world space, so textures keep their real scale on every block. */
export function worldUV(g: BufferGeometry, tile: number): BufferGeometry {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay >= ax && ay >= az ? [p.getX(i), p.getZ(i)] : ax >= az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile;
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return g;
}

export interface Placement { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number }
const place = (p: Placement): Matrix4 => {
  const o = new Object3D();
  o.position.set(p.x ?? 0, p.y ?? 0, p.z ?? 0); o.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0); o.scale.setScalar(p.s ?? 1); o.updateMatrix();
  return o.matrix;
};

/** Collects static geometry and merges it into one mesh per material. Positions are the centre of the bottom face. */
export class Builder {
  private parts = new Map<Material, BufferGeometry[]>();
  private d: Disposer;
  constructor(d: Disposer) { this.d = d; }

  add(mat: Material, g: BufferGeometry, p: Placement = {}): this {
    const h = g.index ? g.toNonIndexed() : g;
    if (h !== g) g.dispose();
    for (const k of Object.keys(h.attributes)) if (!['position', 'normal', 'uv'].includes(k)) h.deleteAttribute(k);
    h.applyMatrix4(place(p));
    if (typeof mat.userData.tile === 'number') worldUV(h, mat.userData.tile);
    const l = this.parts.get(mat);
    if (l) l.push(h); else this.parts.set(mat, [h]);
    return this;
  }
  box(mat: Material, w: number, h: number, d: number, p: Placement = {}): this { return this.add(mat, new BoxGeometry(w, h, d).translate(0, h / 2, 0), p); }
  cyl(mat: Material, top: number, bottom: number, h: number, seg: number, p: Placement = {}): this { return this.add(mat, new CylinderGeometry(top, bottom, h, seg).translate(0, h / 2, 0), p); }
  cone(mat: Material, r: number, h: number, seg: number, p: Placement = {}): this { return this.add(mat, new ConeGeometry(r, h, seg).translate(0, h / 2, 0), p); }
  /** Triangular prism (gable, pediment): width x, height y, depth z. */
  gable(mat: Material, w: number, h: number, d: number, p: Placement = {}): this {
    const a = w / 2, z = d / 2;
    const v = [-a, 0, z, a, 0, z, 0, h, z, a, 0, -z, -a, 0, -z, 0, h, -z, -a, 0, -z, -a, 0, z, 0, h, z, -a, 0, -z, 0, h, z, 0, h, -z, a, 0, z, a, 0, -z, 0, h, -z, a, 0, z, 0, h, -z, 0, h, z];
    const g = new BoxGeometry(1, 1, 1).toNonIndexed();
    g.setAttribute('position', new Float32BufferAttribute(v, 3)); g.setAttribute('uv', new Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2)); g.deleteAttribute('normal');
    g.computeVertexNormals();
    return this.add(mat, g, p);
  }
  build(parent: Object3D, o: { cast?: boolean; receive?: boolean } = {}): Mesh[] {
    const out: Mesh[] = [];
    for (const [mat, list] of this.parts) {
      const g = this.d.add(mergeGeometries(list));
      for (const l of list) l.dispose();
      const m = new Mesh(g, mat);
      m.castShadow = o.cast ?? false; m.receiveShadow = o.receive ?? false;
      parent.add(m);
      out.push(m);
    }
    this.parts.clear();
    return out;
  }
}

/** Instanced copies of one geometry. `f` writes position, rotation (y) and scale per index. */
export function instances(d: Disposer, parent: Object3D, g: BufferGeometry, mat: Material, count: number, f: (i: number, o: Object3D, tint: Color) => void, colored = false): InstancedMesh {
  const mesh = new InstancedMesh(d.add(g), mat, count), o = new Object3D(), c = new Color();
  for (let i = 0; i < count; i++) {
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); c.set('#fff');
    f(i, o, c);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    if (colored) mesh.setColorAt(i, c);
  }
  mesh.computeBoundingSphere();
  d.add(mesh);
  parent.add(mesh);
  return mesh;
}

export function canvasTexture(d: Disposer, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, repeat = false): CanvasTexture {
  const el = document.createElement('canvas');
  el.width = w; el.height = h;
  draw(el.getContext('2d')!, w, h);
  const t = d.add(new CanvasTexture(el));
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

// ------------------------------------------------------------------ sky and environment lighting
export interface Sky { mesh: Mesh; uniforms: { uGain: { value: number }; uFlash: { value: Color }; uTint: { value: Color }; uTurn: { value: number } } }
export function skyDome(d: Disposer, map: Texture, gain = 1, turn = 0): Sky {
  map.generateMipmaps = false; map.minFilter = LinearFilter; map.needsUpdate = true;
  const uniforms = { tMap: { value: map }, uGain: { value: gain }, uFlash: { value: new Color(0, 0, 0) }, uTint: { value: new Color(1, 1, 1) }, uTurn: { value: turn } };
  const mat = d.add(new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4( mat3( modelViewMatrix ) ) * vec4( position, 1.0 ); gl_Position = p; }',
    fragmentShader: `varying vec3 vDir; uniform sampler2D tMap; uniform float uGain, uTurn; uniform vec3 uFlash, uTint;
      void main(){ vec3 n = normalize( vDir ); vec2 uv = vec2( fract( atan( n.x, -n.z ) / 6.2831853 + 0.5 + uTurn ), 1.0 - ( asin( clamp( n.y, -1.0, 1.0 ) ) / 3.1415927 + 0.5 ) );
      vec3 c = texture2D( tMap, uv ).rgb * uTint; float l = dot( c, vec3( 0.33 ) );
      gl_FragColor = vec4( c * uGain + uFlash * ( 0.25 + l * 2.2 ) * smoothstep( -0.05, 0.4, n.y ), 1.0 ); }`,
  }));
  const mesh = new Mesh(d.add(new SphereGeometry(60, 40, 20)), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -100;
  return { mesh, uniforms };
}

/** Bakes image-based lighting from a small stand-in scene (sky plus bright cards). */
export function bakeEnvironment(d: Disposer, r: WebGLRenderer, fill: (s: Scene) => void): Texture {
  const s = new Scene();
  fill(s);
  const gen = new PMREMGenerator(r);
  const rt = gen.fromScene(s, 0.02, 0.1, 200);
  gen.dispose();
  s.traverse((o) => { const x = o as Mesh; if (x.isMesh && x.userData.temporary) { x.geometry.dispose(); (x.material as Material).dispose(); } });
  d.add(rt);
  return rt.texture;
}
/** Bright rectangle for `bakeEnvironment`, facing the origin. */
export function card(color: ColorRepresentation, power: number, w: number, h: number, x: number, y: number, z: number): Mesh {
  const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: DoubleSide }));
  m.position.set(x, y, z);
  m.lookAt(0, 1, 0);
  m.userData.temporary = true;
  return m;
}

// ------------------------------------------------------------------ flags
export type FlagKind = 'de' | 'eu' | 'berlin';
const flagArt: Record<FlagKind, (c: CanvasRenderingContext2D, w: number, h: number) => void> = {
  de: (c, w, h) => { for (const [i, k] of ['#111', '#c1121c', '#f2b600'].entries()) { c.fillStyle = k; c.fillRect(0, (i * h) / 3, w, h / 3 + 1); } },
  eu: (c, w, h) => {
    c.fillStyle = '#0b3a96'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffcc00';
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6, cx = w / 2 + Math.sin(a) * h * 0.33, cy = h / 2 - Math.cos(a) * h * 0.33;
      c.beginPath();
      for (let k = 0; k < 10; k++) { const r = k % 2 ? h * 0.021 : h * 0.055, b = (k * Math.PI) / 5; c.lineTo(cx + Math.sin(b) * r, cy - Math.cos(b) * r); }
      c.fill();
    }
  },
  berlin: (c, w, h) => { c.fillStyle = '#c8102e'; c.fillRect(0, 0, w, h); c.fillStyle = '#f4f4f4'; c.fillRect(0, h * 0.2, w, h * 0.6); },
};
export interface Flags { group: Group; update(t: number): void }
/** Cloth with travelling waves on a pole. All flags of an arena share one time uniform. */
export function flags(d: Disposer, list: { kind: FlagKind; x: number; z: number; y?: number; pole: number; w?: number; dir?: number; speed?: number }[], poleMat: Material, wind = 1): Flags {
  const group = new Group(), uT = { value: 0 }, mats = new Map<FlagKind, MeshStandardMaterial>(), b = new Builder(d);
  for (const [i, f] of list.entries()) {
    let mat = mats.get(f.kind);
    if (!mat) {
      const tex = canvasTexture(d, 256, 154, flagArt[f.kind]);
      mat = d.add(new MeshStandardMaterial({ map: tex, side: DoubleSide, roughness: 0.72, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.06 }));
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uT = uT;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; attribute float aPhase;')
          .replace('#include <beginnormal_vertex>', `
            float fx = uv.x, ph = uT * 5.2 * ${wind.toFixed(2)} + aPhase, k = 7.5;
            float amp = 0.16 * smoothstep( 0.0, 0.7, fx ) * ( 0.7 + 0.3 * sin( uT * 0.9 + aPhase ) );
            float wv = sin( fx * k - ph + uv.y * 1.3 ) + 0.45 * sin( fx * k * 1.9 - ph * 1.6 - uv.y * 2.0 );
            float dw = ( cos( fx * k - ph + uv.y * 1.3 ) * k + 0.85 * k * cos( fx * k * 1.9 - ph * 1.6 - uv.y * 2.0 ) ) * amp;
            vec3 objectNormal = normalize( vec3( -dw * 0.7, 0.12 * dw, 1.0 ) );`)
          .replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.z += wv * amp; transformed.y -= fx * fx * 0.1 * ( 1.0 + 0.3 * sin( uT + aPhase ) );');
      };
      mats.set(f.kind, mat);
    }
    const w = f.w ?? 2.6, h = w * 0.6, g = d.add(new PlaneGeometry(w, h, 26, 10).translate(w / 2, h / 2, 0));
    g.setAttribute('aPhase', new Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(i * 1.7), 1));
    const cloth = new Mesh(g, mat);
    cloth.position.set(f.x, (f.y ?? 0) + f.pole - h - 0.1, f.z);
    cloth.rotation.y = f.dir ?? 0;
    group.add(cloth);
    b.cyl(poleMat, 0.02 * w, 0.032 * w, f.pole, 8, { x: f.x, y: f.y ?? 0, z: f.z });
    b.add(poleMat, new SphereGeometry(0.05 * w, 10, 8), { x: f.x, y: (f.y ?? 0) + f.pole, z: f.z });
  }
  b.build(group);
  return { group, update: (t) => { uT.value = t; } };
}

// ------------------------------------------------------------------ ambient particles (GPU animated, no CPU cost)
export type AmbientKind = 'ember' | 'rain' | 'dust' | 'snow' | 'leaf' | 'mist' | 'paper';
export interface AmbientOptions { kind: AmbientKind; count: number; box: [number, number, number]; at: [number, number, number]; velocity: [number, number, number]; size: number; color: ColorRepresentation; opacity?: number; turbulence?: number; seed?: number }
export interface Ambient { mesh: Mesh; update(t: number): void; uniforms: { uOpacity: { value: number } } }
export function ambient(d: Disposer, o: AmbientOptions): Ambient {
  const rng = new Rng(o.seed ?? 5), n = Math.max(1, Math.floor(o.count)), g = d.add(new InstancedBufferGeometry()), quad = new PlaneGeometry(1, 1);
  g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv); g.instanceCount = n;
  g.setAttribute('aSeed', new InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => rng.next()), 4));
  const additive = o.kind === 'ember' || o.kind === 'rain', soft = o.kind === 'mist', stretch = o.kind === 'rain' ? 1 : o.kind === 'ember' ? 0.5 : 0;
  const uniforms = { uT: { value: 0 }, uBox: { value: new Vector3(...o.box) }, uAt: { value: new Vector3(...o.at) }, uVel: { value: new Vector3(...o.velocity) }, uSize: { value: o.size }, uColor: { value: new Color(o.color) }, uOpacity: { value: o.opacity ?? 1 }, uTurb: { value: o.turbulence ?? 0.3 } };
  const tumble = o.kind === 'leaf' || o.kind === 'paper';
  const mat = d.add(new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: additive ? AdditiveBlending : NormalBlending, side: DoubleSide,
    vertexShader: `attribute vec4 aSeed; varying vec2 vUv; varying float vA; varying float vS; uniform float uT, uSize, uTurb; uniform vec3 uBox, uAt, uVel;
      void main(){ vUv = uv * 2.0 - 1.0; vS = aSeed.w;
        float sp = 0.6 + aSeed.w * 0.8; vec3 p = aSeed.xyz * uBox + uVel * uT * sp;
        p += uTurb * vec3( sin( uT * 1.3 * sp + aSeed.y * 40.0 ), sin( uT * 0.9 + aSeed.z * 30.0 ), cos( uT * 1.1 * sp + aSeed.x * 50.0 ) );
        p = mod( p, uBox ); vec3 e = abs( p / uBox - 0.5 ) * 2.0; vA = ( 1.0 - smoothstep( 0.75, 1.0, max( e.x, max( e.y, e.z ) ) ) );
        vec4 mv = viewMatrix * vec4( p - uBox * 0.5 + uAt, 1.0 ); float s = uSize * ( 0.5 + aSeed.w );
        ${tumble ? `float a = uT * ( 2.0 + aSeed.x * 3.0 ) + aSeed.y * 6.28, b = uT * 1.7 + aSeed.z * 6.28; vec3 off = vec3( position.x * cos( a ), position.y * sin( b ), 0.0 ) + vec3( 0.0, position.x * sin( a ) * 0.7, 0.0 ); mv.xyz += off * s;`
    : stretch > 0 ? `vec3 vv = ( viewMatrix * vec4( uVel * sp, 0.0 ) ).xyz; vec2 dir = normalize( vv.xy + 1e-5 ); vec2 nr = vec2( -dir.y, dir.x ); mv.xy += dir * position.y * s * ${o.kind === 'rain' ? '1.0' : '2.2'} + nr * position.x * s * ${o.kind === 'rain' ? '0.018' : '0.8'};`
      : 'mv.xy += position.xy * s;'}
        gl_Position = projectionMatrix * mv; vA *= smoothstep( 0.4, 1.6, -mv.z ); }`,
    fragmentShader: `varying vec2 vUv; varying float vA, vS; uniform vec3 uColor; uniform float uOpacity, uT;
      void main(){ float r = length( vUv ); float a;
        ${o.kind === 'rain' ? 'a = ( 1.0 - abs( vUv.x ) ) * ( 1.0 - abs( vUv.y ) );' : tumble ? 'a = step( abs( vUv.x ), 0.8 );' : soft ? 'a = pow( max( 0.0, 1.0 - r ), 1.6 );' : 'a = exp( - r * r * 5.0 );'}
        ${o.kind === 'ember' ? 'a *= 0.55 + 0.45 * sin( uT * ( 8.0 + vS * 14.0 ) + vS * 50.0 );' : ''}
        if ( a < 0.01 ) discard;
        gl_FragColor = vec4( uColor * ( 0.75 + 0.5 * vS ), a * uOpacity * vA ); }`,
  }));
  const mesh = new Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 20;
  return { mesh, update: (t) => { uniforms.uT.value = t; }, uniforms };
}

// ------------------------------------------------------------------ light helpers
/** Soft additive glow that always faces the camera. */
export function glow(d: Disposer, color: ColorRepresentation, size: number, power: number, at: [number, number, number]): Mesh {
  const uniforms = { uC: { value: new Color(color).multiplyScalar(power) }, uS: { value: size } };
  const m = new Mesh(d.add(new PlaneGeometry(1, 1)), d.add(new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'varying vec2 vUv; uniform float uS; void main(){ vUv = uv * 2.0 - 1.0; vec4 p = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ); p.xy += position.xy * uS; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec2 vUv; uniform vec3 uC; void main(){ float r = length( vUv ); float a = pow( max( 0.0, 1.0 - r ), 2.4 ) + 0.6 * exp( - r * r * 40.0 ); gl_FragColor = vec4( uC * a, 1.0 ); }',
  })));
  m.position.set(...at);
  m.renderOrder = 15;
  m.frustumCulled = false;
  return m;
}
/** Volumetric looking light cone, apex at the origin, pointing down -y. */
export function beam(d: Disposer, color: ColorRepresentation, power: number, length: number, radius: number): Mesh {
  const g = d.add(new CylinderGeometry(radius * 0.06, radius, length, 28, 1, true).translate(0, -length / 2, 0));
  return new Mesh(g, d.add(new ShaderMaterial({
    uniforms: { uC: { value: new Color(color).multiplyScalar(power) } }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: 'varying vec3 vN, vV; varying float vH; void main(){ vH = uv.y; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( -p.xyz ); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec3 vN, vV; varying float vH; uniform vec3 uC; void main(){ float f = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 1.6 ); gl_FragColor = vec4( uC * f * pow( max( 0.0, vH ), 1.4 ), 1.0 ); }',
  })));
}

// ------------------------------------------------------------------ people in the background
/** Dark standing or sitting silhouettes with a rim of light: the spectators of `people` seen from the front. They sway, and they applaud and raise fists or telephones with `excitement`. */
export interface Crowd { mesh: Mesh; update(t: number, excitement: number): void }
export function crowd(d: Disposer, spots: { x: number; y: number; z: number; s?: number; ry?: number }[], o: { rim: ColorRepresentation; base?: ColorRepresentation; seated?: boolean; phones?: number }): Crowd {
  // below everybody in peace, above them the same people carried away; the last two hold a telephone. A lamp is painted without green.
  const COLS = 8, tex = canvasTexture(d, 1024, 512, (c, w, h) => {
    const cw = w / COLS, px = h / 4;
    for (const [i, kind] of (o.seated ? SEATED : STANDING).entries()) {
      const g = spectator(kind, o.seated ?? false);
      for (const [col, row, pose] of [[0, 0, 'calm'], [1, 0, 'aOther'], [0, 1, 'aWild'], [1, 1, 'aWay']] as const) {
        const x = (i * 2 + col) * cw;
        c.save(); c.beginPath(); c.rect(x, row ? 0 : h / 2, cw, h / 2); c.clip();
        c.fillStyle = '#fff'; const lamp = outline(c, g, pose, x + cw / 2, row ? h / 2 : h, px);
        if (lamp) { c.fillStyle = '#f0f'; c.beginPath(); c.arc(...lamp, 2.4, 0, 7); c.fill(); }
        c.restore();
      }
      g.dispose();
    }
  });
  // nobody who sits reaches higher than 1.6 of the 2 metres
  const rng = new Rng(9), n = spots.length, g = d.add(new InstancedBufferGeometry()), quad = new PlaneGeometry(1, 2).translate(0, 1, 0), high = o.seated ? '0.8' : '1.0';
  g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv); g.instanceCount = n;
  const pos = new Float32Array(n * 4), seed = new Float32Array(n * 3);
  for (const [i, s] of spots.entries()) { pos.set([s.x, s.y, s.z, s.s ?? 0.9 + rng.next() * 0.16], i * 4); seed.set([rng.next(), rng.chance(o.phones ?? 0) ? COLS - 2 + rng.int(2) : rng.int(COLS - 2), rng.next()], i * 3); }
  g.setAttribute('aPos', new InstancedBufferAttribute(pos, 4)); g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 3).setUsage(DynamicDrawUsage));
  const uniforms = { tMap: { value: tex }, uT: { value: 0 }, uE: { value: 0 }, uUp: { value: 0 }, uRim: { value: new Color(o.rim) }, uBase: { value: new Color(o.base ?? '#0a0b0f') }, uTexel: { value: new Vector2(1 / 1024, 1 / 512) } };
  const mat = d.add(new ShaderMaterial({
    uniforms, side: DoubleSide, alphaToCoverage: true,
    vertexShader: `attribute vec4 aPos; attribute vec3 aSeed; varying vec2 vUv; varying vec3 vSeed; varying float vY; uniform float uT, uE, uUp;
      void main(){ vSeed = aSeed; vY = uv.y; float flip = aSeed.z > 0.5 ? 1.0 : -1.0, wild = step( 0.13 + aSeed.x * 0.7, uUp ); vUv = vec2( ( aSeed.y + 0.5 + ( uv.x - 0.5 ) * flip ) / ${COLS}.0, ( uv.y * ${high} + wild ) * 0.5 );
        float hop = abs( sin( uT * ( 5.0 + aSeed.x * 3.0 ) + aSeed.x * 40.0 ) ) * uE * ${o.seated ? '0.03' : '0.16'}; float sway = sin( uT * ( 0.8 + aSeed.x ) + aSeed.z * 30.0 ) * ( 0.015 + 0.03 * uE );
        vec4 c = modelViewMatrix * vec4( aPos.xyz + vec3( 0.0, hop, 0.0 ), 1.0 ); c.xy += vec2( position.x + sway * position.y, position.y * ${high} ) * aPos.w; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vSeed; varying float vY; uniform sampler2D tMap; uniform vec3 uRim, uBase; uniform vec2 uTexel;
      void main(){ vec4 body = texture2D( tMap, vUv ); if ( body.a < 0.5 ) discard;
        float e = 1.0 - texture2D( tMap, vUv + vec2( 0.0, 5.0 ) * uTexel ).a + 0.5 * ( 1.0 - texture2D( tMap, vUv + vec2( 4.0, 2.0 ) * uTexel ).a ) + 0.5 * ( 1.0 - texture2D( tMap, vUv + vec2( -4.0, 2.0 ) * uTexel ).a );
        vec3 cloth = uBase * ( 0.7 + vSeed.x * 0.9 ) + vec3( vSeed.z, vSeed.x, 1.0 - vSeed.z ) * 0.006;
        vec3 c = cloth + uRim * e * ( 0.35 + 0.65 * smoothstep( 0.35, 0.95, vY ) );
        // at the rim both fade alike, only a lamp has less green
        c += vec3( 0.7, 0.85, 1.0 ) * max( 0.0, 1.0 - body.g / body.a ) * 3.0;
        gl_FragColor = vec4( c, 1.0 ); }`,
  }));
  const mesh = new Mesh(g, mat);
  mesh.frustumCulled = false;
  // arms that are up stay up for a while, or they would jump up and down with every blow
  let before = 0;
  return { mesh, update: (t, e) => { uniforms.uUp.value = Math.max(e, uniforms.uUp.value - Math.min(Math.max(t - before, 0), 0.5) * 0.08); before = t; uniforms.uT.value = t; uniforms.uE.value = e; } };
}

// ------------------------------------------------------------------ vegetation
/** Broad-leaved trees: trunk plus a crown of many small, lit leaf cards. */
export function trees(d: Disposer, parent: Object3D, spots: { x: number; z: number; s: number }[], o: { leaf: ColorRepresentation; trunk: ColorRepresentation; cards: number }): void {
  const rng = new Rng(77), b = new Builder(d), trunk = plain(d, { color: o.trunk, roughness: 0.95 });
  const tex = canvasTexture(d, 128, 128, (c) => {
    const r = new Rng(4);
    for (let i = 0; i < 46; i++) {
      const a = r.next() * 7, q = Math.sqrt(r.next()) * 48, v = 150 + r.int(105);
      c.fillStyle = `rgb(${v},${v},${v})`;
      c.save(); c.translate(64 + Math.cos(a) * q, 64 + Math.sin(a) * q); c.rotate(r.next() * 7); c.beginPath(); c.ellipse(0, 0, 10, 5, 0, 0, 7); c.fill(); c.restore();
    }
  });
  const leaf = d.add(new MeshStandardMaterial({ map: tex, color: o.leaf, alphaTest: 0.5, side: DoubleSide, roughness: 0.85 }));
  const list: { p: Vector3; n: Vector3; s: number }[] = [];
  for (const t of spots) {
    b.cyl(trunk, 0.11 * t.s, 0.2 * t.s, 2.6 * t.s, 7, { x: t.x, z: t.z });
    for (let i = 0; i < 4; i++) b.cyl(trunk, 0.03 * t.s, 0.08 * t.s, 1.6 * t.s, 5, { x: t.x, y: 2.2 * t.s, z: t.z, rz: 0.55 * Math.cos(i * 1.57), rx: 0.55 * Math.sin(i * 1.57) });
    for (let i = 0; i < o.cards; i++) {
      const u = rng.next() * 6.283, w = Math.acos(1 - 1.7 * rng.next()), rr = (0.55 + 0.45 * Math.cbrt(rng.next())) * t.s;
      const n = new Vector3(Math.sin(w) * Math.cos(u), Math.cos(w), Math.sin(w) * Math.sin(u));
      list.push({ p: new Vector3(t.x + n.x * rr * 1.75, (4.1 + n.y * 1.75 * rr / t.s) * t.s, t.z + n.z * rr * 1.75), n, s: (0.8 + rng.next() * 0.5) * t.s });
    }
  }
  b.build(parent);
  if (!list.length) return;
  const mesh = new InstancedMesh(d.add(new PlaneGeometry(1.05, 1.05)), leaf, list.length), c = new Color();
  for (const [i, l] of list.entries()) {
    q4.setFromUnitVectors(v3a.set(0, 0, 1), v3b.copy(l.n).add(new Vector3(rng.range(-0.6, 0.6), rng.range(-0.3, 0.6), rng.range(-0.6, 0.6))).normalize());
    mesh.setMatrixAt(i, m4.compose(l.p, q4, v3a.setScalar(l.s)));
    mesh.setColorAt(i, c.setScalar(0.55 + 0.45 * (l.n.y * 0.5 + 0.5) + rng.range(-0.1, 0.1)));
  }
  d.add(mesh);
  parent.add(mesh);
}

// ------------------------------------------------------------------ fire and mist
/** Camera-facing flames driven by a scrolling noise texture. */
export function fire(d: Disposer, noise: Texture, w: number, h: number, at: [number, number, number], power = 3): { mesh: Mesh; update(t: number): void } {
  const uniforms = { tN: { value: noise }, uT: { value: 0 }, uW: { value: new Vector2(w, h) }, uP: { value: power }, uSeed: { value: at[0] * 0.37 + at[2] * 0.11 } };
  const mesh = new Mesh(d.add(new PlaneGeometry(1, 1).translate(0, 0.5, 0)), d.add(new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'varying vec2 vUv; uniform vec2 uW; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4( 0.0, position.y * uW.y, 0.0, 1.0 ); p.x += position.x * uW.x; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D tN; uniform float uT, uP, uSeed;
      void main(){ vec2 q = vUv; float n = texture2D( tN, vec2( q.x * 0.35 + uSeed, q.y * 0.4 - uT * 0.55 ) ).r; float n2 = texture2D( tN, vec2( q.x * 0.8 - uSeed, q.y * 0.7 - uT * 0.95 ) ).g;
        float x = ( q.x - 0.5 ) * 2.0 + ( n - 0.5 ) * 1.1 * q.y; float body = 1.0 - smoothstep( 0.0, 0.85 - 0.62 * q.y, abs( x ) );
        float f = body * smoothstep( 0.0, 0.06, q.y ) * ( 1.0 - smoothstep( 0.15, 1.0, q.y + ( n2 - 0.5 ) * 0.9 ) ); f = pow( max( 0.0, f ), 1.25 ) * ( 0.55 + n );
        vec3 c = mix( vec3( 1.0, 0.16, 0.02 ), vec3( 1.0, 0.62, 0.18 ), smoothstep( 0.15, 0.7, f ) ); c = mix( c, vec3( 1.0, 0.92, 0.7 ), smoothstep( 0.75, 1.1, f ) );
        gl_FragColor = vec4( c * f * uP, 1.0 ); }`,
  })));
  mesh.position.set(...at);
  mesh.frustumCulled = false; mesh.renderOrder = 16;
  return { mesh, update: (t) => { uniforms.uT.value = t; } };
}
/** Large drifting haze card; a few of them layer the depth of a scene cheaply. */
export function haze(d: Disposer, noise: Texture, color: ColorRepresentation, w: number, h: number, at: [number, number, number], opacity = 0.4, speed = 0.01): { mesh: Mesh; update(t: number): void } {
  const uniforms = { tN: { value: noise }, uT: { value: 0 }, uC: { value: new Color(color) }, uO: { value: opacity } };
  const mesh = new Mesh(d.add(new PlaneGeometry(w, h).translate(0, h / 2, 0)), d.add(new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D tN; uniform float uT, uO; uniform vec3 uC;
      void main(){ float n = texture2D( tN, vUv * vec2( 1.4, 0.5 ) + vec2( uT * ${speed.toFixed(4)}, 0.0 ) ).r * 0.65 + texture2D( tN, vUv * vec2( 3.1, 1.2 ) - vec2( uT * ${(speed * 1.7).toFixed(4)}, 0.02 * uT ) ).r * 0.35;
        float a = smoothstep( 0.2, 0.85, n ) * smoothstep( 0.0, 0.12, vUv.y ) * pow( max( 0.0, 1.0 - vUv.y ), 1.6 ) * smoothstep( 0.0, 0.18, vUv.x ) * ( 1.0 - smoothstep( 0.82, 1.0, vUv.x ) );
        gl_FragColor = vec4( uC, a * uO ); }`,
  })));
  mesh.position.set(...at);
  mesh.renderOrder = 5;
  return { mesh, update: (t) => { uniforms.uT.value = t; } };
}

/** Texture of a facade with rows of windows, some of them lit. Returns colour and emissive maps. */
export function windowMaps(d: Disposer, o: { cols: number; rows: number; wall: string; glass: string; lit: string; ratio: number; w?: number; h?: number; seed?: number }): { map: Texture; emissive: Texture } {
  const r = new Rng(o.seed ?? 3), W = 512, H = 512, cw = W / o.cols, ch = H / o.rows, on = Array.from({ length: o.cols * o.rows }, () => (r.chance(o.ratio) ? 0.35 + r.next() * 0.65 : 0));
  const fw = o.w ?? 0.62, fh = o.h ?? 0.6;
  const paint = (emissive: boolean) => (c: CanvasRenderingContext2D) => {
    c.fillStyle = emissive ? '#000' : o.wall; c.fillRect(0, 0, W, H);
    for (let y = 0; y < o.rows; y++) for (let x = 0; x < o.cols; x++) {
      const k = on[y * o.cols + x], px = (x + (1 - fw) / 2) * cw, py = (y + (1 - fh) / 2) * ch;
      if (emissive && !k) continue;
      c.globalAlpha = emissive ? k : 1; c.fillStyle = emissive ? o.lit : o.glass; c.fillRect(px, py, cw * fw, ch * fh); c.globalAlpha = 1;
      if (!emissive) { c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(px, py, cw * fw, ch * fh * 0.35); c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(px + (cw * fw) / 2 - 1, py, 2, ch * fh); }
    }
  };
  return { map: canvasTexture(d, W, H, paint(false), true), emissive: canvasTexture(d, W, H, paint(true), true) };
}
