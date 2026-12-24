import {
  AdditiveBlending, BoxGeometry, type BufferGeometry, Color, type ColorRepresentation, ConeGeometry, CylinderGeometry, DoubleSide, DynamicDrawUsage, ExtrudeGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, LatheGeometry, type Material, Matrix4, Mesh, MeshStandardMaterial, Object3D, Path, PlaneGeometry, Quaternion, ShaderMaterial, Shape, SphereGeometry, type Texture, TorusGeometry, Vector2, Vector3, type WebGLProgramParametersWithUniforms,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PlanarReflection } from '@/game/rendering/PlanarReflection';
import { Rng } from '@/utils/random';
import { type Builder, canvasTexture, type Disposer, type Placement } from './kit';

type P3 = [number, number, number];
const UP = new Vector3(0, 1, 0);

/** Tube between two points, open at both ends. */
export function strut(a: P3, b: P3, r0: number, r1 = r0, seg = 6): BufferGeometry {
  const A = new Vector3(...a), d = new Vector3(...b).sub(A), len = d.length();
  return new CylinderGeometry(r1, r0, len, seg, 1, true).applyQuaternion(new Quaternion().setFromUnitVectors(UP, d.clone().normalize())).translate(A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2);
}
/** Rounded limb: a tapered tube with a ball at its start, for statues and furniture. */
export const limb = (a: P3, b: P3, r0: number, r1 = r0, seg = 8): BufferGeometry[] => [strut(a, b, r0, r1, seg), new SphereGeometry(r0, seg, 6).translate(...a)];

/** Lattice girder between two points: four chords plus zigzag bracing. */
export function truss(b: Builder, mat: Material, from: P3, to: P3, size = 0.38, step = 0.55, r = 0.025) {
  const A = new Vector3(...from), dir = new Vector3(...to).sub(A), len = dir.length();
  dir.normalize();
  const side = Math.abs(dir.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3().crossVectors(dir, UP).normalize(), up = new Vector3().crossVectors(side, dir).normalize(), h = size / 2;
  const at = (k: number, i: number): P3 => {
    const c = [[-h, -h], [h, -h], [h, h], [-h, h]][i % 4];
    return A.clone().addScaledVector(dir, k).addScaledVector(side, c[0]).addScaledVector(up, c[1]).toArray() as P3;
  };
  const n = Math.max(1, Math.round(len / step)), s = len / n;
  for (let i = 0; i < 4; i++) {
    b.add(mat, strut(at(0, i), at(len, i), r, r, 5));
    for (let k = 0; k < n; k++) b.add(mat, strut(at(k * s, k % 2 ? i : i + 1), at((k + 1) * s, k % 2 ? i + 1 : i), r * 0.6, r * 0.6, 3));
  }
}

/** Outline in x/y, extruded along z and centred on z = 0. */
export function plate(points: [number, number][] | Shape, depth: number, o: { bevel?: number; curve?: number; steps?: number } = {}): BufferGeometry {
  const shape = points instanceof Shape ? points : new Shape(points.map(([x, y]) => new Vector3(x, y, 0) as never));
  const bv = o.bevel ?? 0;
  return new ExtrudeGeometry(shape, { depth: depth - bv * 2, bevelEnabled: bv > 0, bevelSize: bv, bevelThickness: bv, bevelSegments: 2, curveSegments: o.curve ?? 12, steps: o.steps ?? 1 }).translate(0, 0, -depth / 2 + bv);
}
export function rectShape(x0: number, y0: number, x1: number, y1: number): Shape {
  const s = new Shape();
  s.moveTo(x0, y0); s.lineTo(x1, y0); s.lineTo(x1, y1); s.lineTo(x0, y1); s.closePath();
  return s;
}
/** Doorway with a semicircular top, used as a hole. */
export function archHole(x: number, y: number, w: number, h: number): Path {
  const p = new Path(), r = w / 2;
  p.moveTo(x - r, y); p.lineTo(x - r, y + h - r); p.absarc(x, y + h - r, r, Math.PI, 0, true); p.lineTo(x + r, y); p.closePath();
  return p;
}
/** Merges parts that share one material into a single geometry, for instancing. */
export function merged(parts: BufferGeometry[]): BufferGeometry {
  const flat = parts.map((g) => { const h = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(h.attributes)) if (!['position', 'normal', 'uv'].includes(k)) h.deleteAttribute(k); return h; });
  const out = mergeGeometries(flat);
  for (const g of [...parts, ...flat]) g.dispose();
  return out;
}

/** Appends shader code to a material without losing an earlier patch (for example the floor reflection). */
export function patch(mat: MeshStandardMaterial, key: string, f: (sh: WebGLProgramParametersWithUniforms) => void) {
  const before = mat.onBeforeCompile, name = mat.customProgramCacheKey.bind(mat);
  const prev = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') ? name() : '';
  mat.onBeforeCompile = (sh, r) => { before.call(mat, sh, r); f(sh); };
  mat.customProgramCacheKey = () => `${prev}|${key}`;
}

/** Like `uplight` in the shared kit, but for untextured materials and with an adjustable light pool spacing. */
export function uplit(m: MeshStandardMaterial, color: ColorRepresentation, power: number, y0: number, falloff: number, pools = 0): MeshStandardMaterial {
  const u = { uLc: { value: new Color(color).multiplyScalar(power) }, uLr: { value: new Vector3(y0, falloff, pools) } };
  patch(m, 'uplit', (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp;').replace('#include <project_vertex>', '#include <project_vertex>\nvLp = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp; uniform vec3 uLc, uLr;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float h = max( 0.0, vLp.y - uLr.x ); vec3 wn = inverseTransformDirection( normal, viewMatrix );
          float pool = uLr.z > 0.0 ? 0.7 + 0.3 * cos( ( vLp.x + vLp.z ) * uLr.z ) : 1.0;
          float up = exp( -h / uLr.y ) * pool * ( wn.y > 0.7 ? 0.12 : 0.5 + 0.5 * abs( wn.z ) ) + 0.45 * saturate( -wn.y ) * exp( -h / ( uLr.y * 2.5 ) );
          totalEmissiveRadiance += diffuseColor.rgb * uLc * up; }`);
  });
  return m;
}

/** Scales the light a floor reflects directly from lamps, which would otherwise burn out at grazing angles. */
export function calmFloor(mat: MeshStandardMaterial, direct: number, ambientSpec: ColorRepresentation = '#ffffff') {
  patch(mat, 'calm', (sh) => {
    sh.uniforms.uCalm = { value: direct }; sh.uniforms.uCalmA = { value: new Color(ambientSpec) };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCalm; uniform vec3 uCalmA;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= uCalm; reflectedLight.indirectSpecular *= uCalmA;');
  });
}

/** Mirror-like studio floor: like `makeReflective`, but with a denser vertical blur, so text does not break into copies. */
export function glossy(mat: MeshStandardMaterial, refl: PlanarReflection | null, strength: number, spread: number, distortion = 0) {
  if (!refl) return;
  const world = refl.target.width > 400;
  patch(mat, `glossy${world}`, (sh) => {
    Object.assign(sh.uniforms, refl.uniforms, { uGl: { value: new Vector3(strength, spread, distortion) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vReflPos; uniform mat4 uReflMatrix;').replace('#include <project_vertex>', '#include <project_vertex>\nvReflPos = uReflMatrix * modelMatrix * vec4( transformed, 1.0 );');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vReflPos; uniform sampler2D tRefl; uniform float uReflLod; uniform vec3 uGl;')
      .replace('#include <opaque_fragment>', `{
          vec2 rp = vReflPos.xy / vReflPos.w + inverseTransformDirection( normal, viewMatrix ).xz * uGl.z; vec4 rc = vec4( 0.0 ); float ws = 0.0;
          float depth = ( 1.0 - smoothstep( 2.0, 14.0, length( vViewPosition ) ) ), lod = 1.0 + roughnessFactor * uReflLod * 0.7;
          for ( int i = -4; i <= 4; i ++ ) { float k = float( i ), w = exp( -k * k * 0.13 ); rc += textureLod( tRefl, rp + vec2( 0.0, k * uGl.y * ( 0.4 + 0.6 * depth ) * 0.25 ), lod ) * w; ws += w; }
          rc /= ws;
          float fr = 0.06 + 0.94 * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 4.0 ), rk = fr * uGl.x * smoothstep( -0.02, 0.04, rp.y ) * ( 1.0 - smoothstep( 0.96, 1.02, rp.y ) );
          ${world ? 'outgoingLight = outgoingLight - reflectedLight.indirectSpecular + rc.rgb * rk;' : 'outgoingLight = mix( outgoingLight, outgoingLight * 0.3 + rc.rgb * rk * 1.2, saturate( rc.a ) * saturate( rk * 6.0 ) );'}
        }
        #include <opaque_fragment>`);
  });
}

// ------------------------------------------------------------------ light beams
export interface BeamSet {
  mesh: InstancedMesh;
  /** aims beam `i` from `at` along `dir`; colour is HDR */
  aim(i: number, at: P3, dir: Vector3, color: Color, power: number): void;
  commit(): void;
}
/** Many volumetric light cones in a single draw call. */
export function beams(d: Disposer, count: number, length: number, radius: number, start = 0.05): BeamSet {
  const g = d.add(new CylinderGeometry(start, radius, length, 24, 1, true).translate(0, -length / 2, 0));
  const mat = d.add(new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: `varying vec3 vN, vV, vC; varying float vH;
      void main(){ vH = uv.y; vC = instanceColor; vec4 p = modelViewMatrix * instanceMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * mat3( instanceMatrix ) * normal ); vV = normalize( -p.xyz ); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec3 vN, vV, vC; varying float vH;
      void main(){ float f = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 1.8 ); gl_FragColor = vec4( vC * f * ( 0.12 + 0.88 * vH ) * pow( max( 0.0, vH ), 1.3 ), 1.0 ); }`,
  }));
  const mesh = new InstancedMesh(g, mat, count), m = new Matrix4(), q = new Quaternion(), down = new Vector3(0, -1, 0), one = new Vector3(1, 1, 1), p = new Vector3(), c = new Color();
  for (let i = 0; i < count; i++) mesh.setColorAt(i, c.setRGB(0, 0, 0));
  mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.instanceColor!.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false; mesh.renderOrder = 14;
  d.add(mesh);
  return {
    mesh,
    aim(i, at, dir, color, power) { mesh.setMatrixAt(i, m.compose(p.set(...at), q.setFromUnitVectors(down, dir), one)); mesh.setColorAt(i, c.copy(color).multiplyScalar(power)); },
    commit() { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; },
  };
}

/** Many soft lamp glows in one draw call. */
export function glowField(d: Disposer, list: { at: P3; color: ColorRepresentation; size: number; power: number }[]): Mesh {
  const g = d.add(new InstancedBufferGeometry()), quad = new PlaneGeometry(1, 1), c = new Color();
  g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv); g.instanceCount = list.length;
  g.setAttribute('aAt', new InstancedBufferAttribute(Float32Array.from(list.flatMap((l) => [...l.at, l.size])), 4));
  g.setAttribute('aCol', new InstancedBufferAttribute(Float32Array.from(list.flatMap((l) => c.set(l.color).multiplyScalar(l.power).toArray())), 3));
  const m = new Mesh(g, d.add(new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'attribute vec4 aAt; attribute vec3 aCol; varying vec2 vUv; varying vec3 vC; void main(){ vUv = uv * 2.0 - 1.0; vC = aCol; vec4 p = modelViewMatrix * vec4( aAt.xyz, 1.0 ); p.xy += position.xy * aAt.w; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec2 vUv; varying vec3 vC; void main(){ float r = length( vUv ); gl_FragColor = vec4( vC * ( pow( max( 0.0, 1.0 - r ), 2.4 ) + 0.6 * exp( - r * r * 40.0 ) ), 1.0 ); }',
  })));
  m.renderOrder = 15; m.frustumCulled = false;
  return m;
}

// ------------------------------------------------------------------ facades and curtains
const room = (c: CanvasRenderingContext2D, r: Rng, x: number, y: number, w: number, h: number, warm: string) => {
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, warm); g.addColorStop(0.35, 'rgba(214,142,74,1)'); g.addColorStop(1, 'rgba(92,52,26,1)');
  c.fillStyle = g; c.fillRect(x, y, w, h);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  const kind = r.int(5);
  if (kind === 0) { c.fillStyle = 'rgba(70,36,16,.55)'; for (let k = 0; k < 5; k++) c.fillRect(x + w * 0.1, y + h * (0.3 + k * 0.14), w * 0.8, h * 0.02); for (let k = 0; k < 26; k++) { c.fillStyle = `rgba(${60 + r.int(90)},${30 + r.int(40)},20,.7)`; c.fillRect(x + w * (0.12 + 0.74 * r.next()), y + h * (0.22 + 0.14 * r.int(5)), w * 0.03, h * 0.08); } }
  if (kind === 1) { c.fillStyle = 'rgba(28,16,10,.8)'; const px = x + w * (0.25 + r.next() * 0.5); c.beginPath(); c.arc(px, y + h * 0.46, h * 0.055, 0, 7); c.fill(); c.beginPath(); c.moveTo(px - w * 0.13, y + h); c.quadraticCurveTo(px - w * 0.14, y + h * 0.54, px, y + h * 0.53); c.quadraticCurveTo(px + w * 0.14, y + h * 0.54, px + w * 0.13, y + h); c.fill(); }
  if (kind === 2) { c.strokeStyle = 'rgba(20,30,14,.75)'; c.lineWidth = Math.max(1, w * 0.018); const px = x + w * (0.3 + r.next() * 0.4); for (let k = 0; k < 13; k++) { const a = -Math.PI / 2 + (k - 6) * 0.2; c.beginPath(); c.moveTo(px, y + h * 0.95); c.quadraticCurveTo(px + Math.cos(a) * w * 0.12, y + h * 0.6, px + Math.cos(a) * w * 0.4, y + h * (0.62 + 0.3 * Math.sin(a) + 0.05 * Math.abs(k - 6))); c.stroke(); } }
  if (kind === 3) { c.fillStyle = 'rgba(238,206,160,.75)'; c.fillRect(x, y, w * 0.26, h); c.fillRect(x + w * 0.74, y, w * 0.26, h); c.fillStyle = 'rgba(120,80,46,.35)'; for (let k = 0; k < 5; k++) { c.fillRect(x + w * 0.05 * k, y, w * 0.014, h); c.fillRect(x + w * (0.76 + 0.05 * k), y, w * 0.014, h); } }
  c.fillStyle = 'rgba(255,244,214,.95)'; c.beginPath(); c.ellipse(x + w * (0.3 + r.next() * 0.4), y + h * 0.1, w * 0.09, h * 0.025, 0, 0, 7); c.fill();
  c.restore();
};
/** Tiling facade with framed windows, sills and lit rooms. Returns colour and emissive maps. */
export function facadeMaps(d: Disposer, o: { cols: number; rows: number; wall: string; trim: string; ratio: number; w: number; h: number; seed: number; size?: number; bars?: boolean }): { map: Texture; emissive: Texture } {
  const N = o.size ?? 512, cw = N / o.cols, ch = N / o.rows;
  const paint = (emissive: boolean) => (c: CanvasRenderingContext2D) => {
    const r = new Rng(o.seed);
    c.fillStyle = emissive ? '#000' : o.wall; c.fillRect(0, 0, N, N);
    if (!emissive) for (let i = 0; i < 260; i++) { c.fillStyle = i % 2 ? 'rgba(0,0,0,.035)' : 'rgba(255,255,255,.03)'; c.fillRect(r.next() * N, r.next() * N, 10 + r.next() * 60, 3 + r.next() * 18); } else for (let i = 0; i < 260; i++) for (let k = 0; k < 4; k++) r.next();
    for (let y = 0; y < o.rows; y++) for (let x = 0; x < o.cols; x++) {
      const w = cw * o.w, h = ch * o.h, px = (x + 0.5) * cw - w / 2, py = (y + 0.52) * ch - h / 2, lit = r.chance(o.ratio), rr = new Rng(o.seed * 97 + y * 31 + x);
      if (!emissive) {
        c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(px - 4, py - 3, w + 10, h + 9);
        c.fillStyle = o.trim; c.fillRect(px - 5, py - 6, w + 10, h + 10); c.fillRect(px - 9, py + h + 2, w + 18, 6); c.fillRect(px - 8, py - 10, w + 16, 6);
        c.fillStyle = '#0d1219'; c.fillRect(px, py, w, h);
        const g = c.createLinearGradient(px, py, px + w, py + h); g.addColorStop(0, 'rgba(120,140,180,.28)'); g.addColorStop(0.5, 'rgba(60,70,100,.05)'); g.addColorStop(1, 'rgba(90,100,130,.16)'); c.fillStyle = g; c.fillRect(px, py, w, h);
      }
      if (lit) { c.globalAlpha = emissive ? 0.45 + rr.next() * 0.55 : 0.6; room(c, rr, px, py, w, h, '#ffdca6'); c.globalAlpha = 1; }
      if (o.bars !== false) { c.fillStyle = emissive ? '#000' : o.trim; c.fillRect(px + w / 2 - 1.5, py, 3, h); c.fillRect(px, py + h * 0.3, w, 3); }
    }
  };
  return { map: canvasTexture(d, N, N, paint(false), true), emissive: canvasTexture(d, N, N, paint(true), true) };
}
/** Heavy stage curtain on an arc around (0, cz); angles are measured from -z towards +x. */
export function curtain(cz: number, radius: number, a0: number, a1: number, height: number, folds: number): BufferGeometry {
  const g = new PlaneGeometry(1, 1, folds * 6, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, a = a0 + u * (a1 - a0), k = u * folds * Math.PI * 2, r = radius + 0.2 * Math.sin(k) + 0.07 * Math.sin(k * 0.37 + 1) + 0.05 * Math.sin(k * 2 + u * 9);
    p.setXYZ(i, Math.sin(a) * r, (p.getY(i) + 0.5) * height, cz - Math.cos(a) * r);
  }
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ props
/** Moving head: fixed yoke base (merged by the caller) and a swivelling lamp housing (instanced). */
export const lampHousing = (): BufferGeometry => merged([
  new CylinderGeometry(0.13, 0.15, 0.34, 14).translate(0, -0.06, 0), new CylinderGeometry(0.155, 0.155, 0.05, 14).translate(0, -0.24, 0), new SphereGeometry(0.13, 12, 8).translate(0, 0.1, 0),
]);

/** Dark saloon car, front towards +x of the placement, about 5.2 m long. */
export function limousine(b: Builder, m: { body: Material; glass: Material; tyre: Material; rim: Material; front: Material; rear: Material }, p: Placement) {
  const o = new Object3D();
  o.position.set(p.x ?? 0, p.y ?? 0, p.z ?? 0); o.rotation.y = p.ry ?? 0; o.updateMatrix();
  const put = (mat: Material, g: BufferGeometry) => b.add(mat, g.applyMatrix4(o.matrix));
  put(m.body, plate([[-2.58, 0.34], [-2.62, 0.72], [-2.5, 0.93], [-1.7, 1.0], [1.0, 0.98], [2.1, 0.86], [2.5, 0.7], [2.6, 0.34], [1.95, 0.24], [-1.9, 0.24]], 1.88, { bevel: 0.07 }));
  const cab = plate([[-1.98, 0.96], [-1.3, 1.36], [-0.95, 1.43], [0.1, 1.45], [0.38, 1.41], [1.3, 0.94]], 1.66, { bevel: 0.05 });
  { const v = cab.attributes.position; for (let i = 0; i < v.count; i++) v.setZ(i, v.getZ(i) * (1 - Math.max(0, v.getY(i) - 0.98) * 0.42)); cab.computeVertexNormals(); }
  put(m.glass, cab);
  put(m.body, plate([[-1.22, 1.42], [-0.9, 1.465], [0.1, 1.485], [0.34, 1.44]], 1.3, { bevel: 0.02 }));
  for (const z of [-0.93, 0.93]) put(m.rim, new BoxGeometry(3.1, 0.02, 0.02).translate(-0.35, 0.985, z));
  for (const x of [-1.62, 1.62]) for (const z of [-0.86, 0.86]) {
    put(m.tyre, new CylinderGeometry(0.35, 0.35, 0.24, 20).rotateX(Math.PI / 2).translate(x, 0.35, z));
    put(m.rim, new CylinderGeometry(0.23, 0.23, 0.26, 10).rotateX(Math.PI / 2).translate(x, 0.35, z));
  }
  for (const z of [-0.68, 0.68]) {
    put(m.front, new BoxGeometry(0.06, 0.1, 0.42).translate(2.585, 0.66, z));
    put(m.rear, new BoxGeometry(0.05, 0.07, 0.44).translate(-2.61, 0.74, z));
  }
  put(m.rim, new BoxGeometry(0.04, 0.2, 0.62).translate(2.6, 0.55, 0));
}

/** Double-armed street lamp. Returns the positions of its globes. */
export function streetLamp(b: Builder, metal: Material, light: Material, x: number, z: number, h: number): P3[] {
  b.cyl(metal, 0.05, 0.09, h, 8, { x, z }).cyl(metal, 0.2, 0.26, 0.55, 8, { x, z }).cyl(metal, 0.1, 0.16, 0.35, 8, { x, y: 0.55, z }).box(metal, 1.3, 0.06, 0.06, { x, y: h - 0.35, z });
  b.add(metal, new ConeGeometry(0.09, 0.35, 8), { x, y: h + 0.15, z }).add(metal, new TorusGeometry(0.3, 0.02, 5, 14, Math.PI), { x, y: h - 0.32, z });
  return ([-0.62, 0.62] as const).map((e) => {
    b.add(light, new SphereGeometry(0.2, 12, 10), { x: x + e, y: h - 0.12, z }).cyl(metal, 0.05, 0.11, 0.14, 8, { x: x + e, y: h - 0.34, z }).cone(metal, 0.17, 0.13, 8, { x: x + e, y: h + 0.05, z });
    return [x + e, h - 0.12, z] as P3;
  });
}

// ------------------------------------------------------------------ spectators
const enum Part { Cloth, Skin, Hair, Legs, Phone }
/** Low-poly spectator with a second arm pose; `variant` 0 short hair, 1 long hair, 2 cap. */
function spectator(variant: number, seated: boolean): BufferGeometry {
  const parts: BufferGeometry[] = [], drop = seated ? -0.42 : 0;
  const add = (part: Part, g: BufferGeometry, up?: (x: number, y: number, z: number) => P3) => {
    const h = g.index ? g.toNonIndexed() : g, p = h.attributes.position, n = p.count, off = new Float32Array(n * 3);
    if (up) for (let i = 0; i < n; i++) off.set(up(p.getX(i), p.getY(i), p.getZ(i)), i * 3);
    h.setAttribute('aUp', new Float32BufferAttribute(off, 3)); h.setAttribute('aPart', new Float32BufferAttribute(new Float32Array(n).fill(part), 1)); h.deleteAttribute('uv');
    parts.push(h.translate(0, part === Part.Legs ? 0 : drop, 0));
  };
  if (seated) for (const e of [-0.1, 0.1]) { add(Part.Legs, strut([e, 0.46, 0], [e * 1.2, 0.48, 0.42], 0.09, 0.075)); add(Part.Legs, strut([e * 1.2, 0.48, 0.42], [e * 1.2, 0.03, 0.4], 0.07, 0.055)); }
  else for (const e of [-0.1, 0.1]) add(Part.Legs, strut([e * 1.15, 0.02, 0], [e * 0.9, 0.9, 0], 0.07, 0.1));
  add(Part.Cloth, new LatheGeometry([[0.15, 0.8], [0.175, 0.94], [0.155, 1.1], [0.2, 1.3], [0.185, 1.4], [0.06, 1.48]].map(([x, y]) => new Vector2(x, y)), 8).scale(1, 1, 0.64));
  add(Part.Skin, strut([0, 1.42, 0], [0, 1.56, 0.01], 0.055)); add(Part.Skin, new SphereGeometry(0.108, 8, 7).scale(0.88, 1.2, 1).translate(0, 1.63, 0.015));
  if (variant === 2) { add(Part.Cloth, new SphereGeometry(0.122, 9, 4, 0, Math.PI * 2, 0, Math.PI * 0.45).scale(0.95, 1, 1.05).translate(0, 1.655, 0)); add(Part.Cloth, new BoxGeometry(0.17, 0.015, 0.12).translate(0, 1.67, 0.15)); }
  else add(Part.Hair, new SphereGeometry(0.122, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.56).rotateX(-0.5).scale(0.93, 1.12, 1.02).translate(0, 1.645, -0.004));
  if (variant === 1) add(Part.Hair, new CylinderGeometry(0.116, 0.14, 0.32, 8, 1, true, Math.PI * 0.42, Math.PI * 1.16).translate(0, 1.55, -0.012));
  for (const s of [-1, 1]) {
    const sh: P3 = [s * 0.19, 1.37, 0], el: P3 = [s * 0.27, 1.1, 0.03], ha: P3 = seated ? [s * 0.13, 0.98, 0.27] : [s * 0.23, 0.86, 0.12], el2: P3 = [s * 0.31, 1.52, 0.1], ha2: P3 = [s * (s > 0 ? 0.2 : 0.27), 1.86, 0.18];
    const between = (a: P3, b: P3, a2: P3, b2: P3) => (x: number, y: number, z: number): P3 => {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], k = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
      return [0, 1, 2].map((i) => (a2[i] - a[i]) * (1 - k) + (b2[i] - b[i]) * k) as P3;
    };
    add(Part.Cloth, strut(sh, el, 0.062, 0.048, 5), between(sh, el, sh, el2)); add(Part.Cloth, strut(el, ha, 0.048, 0.036, 5), between(el, ha, el2, ha2));
    const move = (): P3 => [ha2[0] - ha[0], ha2[1] - ha[1], ha2[2] - ha[2]];
    add(Part.Skin, new BoxGeometry(0.06, 0.1, 0.05).translate(...ha), move);
    if (s > 0) add(Part.Phone, new BoxGeometry(0.15, 0.085, 0.012).translate(ha[0] - 0.03, ha[1] + 0.09, ha[2] + 0.01), move);
  }
  const out = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return out;
}
export interface People { group: Group; update(t: number, excitement: number): void }
/** Real geometry for the first rows of a crowd: takes scene light, raises arms and phones when the fight gets exciting. */
export function people(d: Disposer, spots: { x: number; y: number; z: number; ry?: number }[], o: { seated?: boolean; phones?: number; dim?: number; clothes?: string[]; seed?: number } = {}): People {
  const rng = new Rng(o.seed ?? 14), group = new Group(), uT = { value: 0 }, uE = { value: 0 }, uDim = { value: o.dim ?? 0.8 };
  const mat = d.add(new MeshStandardMaterial({ roughness: 0.85 }));
  patch(mat, 'people', (sh) => {
    Object.assign(sh.uniforms, { uT, uE, uDim });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aUp; attribute float aPart; attribute vec4 aSeed; uniform float uT, uE; varying float vPart; varying vec4 vSeed;')
      .replace('#include <begin_vertex>', `vec3 transformed = position; vPart = aPart; vSeed = aSeed;
        float cheer = max( clamp( ( uE - aSeed.x * 0.85 ) * 3.0, 0.0, 1.0 ) * ( 0.86 + 0.14 * sin( uT * 9.0 + aSeed.y * 40.0 ) ), aSeed.w * ( 0.82 + 0.04 * sin( uT * 1.3 + aSeed.x * 20.0 ) ) );
        transformed += aUp * cheer;
        if ( aPart > 3.5 && aSeed.w < 0.5 ) transformed = vec3( 0.0, 1.0, 0.0 );
        transformed.y += abs( sin( uT * ( 5.0 + aSeed.y * 2.5 ) + aSeed.x * 40.0 ) ) * uE * ${o.seated ? '0.03' : '0.11'} * step( aPart, 9.0 );
        transformed.x += sin( uT * ( 0.7 + aSeed.y ) + aSeed.z * 30.0 ) * ( 0.012 + 0.02 * uE ) * position.y;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDim; varying float vPart; varying vec4 vSeed;')
      .replace('#include <color_fragment>', `
        vec3 skinC = mix( vec3( 0.58, 0.36, 0.27 ), vec3( 0.24, 0.13, 0.09 ), step( 0.8, vSeed.y ) );
        vec3 hairC = vSeed.z < 0.35 ? vec3( 0.03, 0.02, 0.015 ) : vSeed.z < 0.6 ? vec3( 0.1, 0.055, 0.03 ) : vSeed.z < 0.8 ? vec3( 0.34, 0.24, 0.12 ) : vec3( 0.32, 0.31, 0.3 );
        diffuseColor.rgb = ( vPart < 0.5 ? vColor.rgb : vPart < 1.5 ? skinC : vPart < 2.5 ? hairC : vPart < 3.5 ? vec3( 0.016, 0.02, 0.035 ) : vec3( 0.01 ) ) * uDim;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vPart > 3.5 ? vec3( 0.5, 0.7, 1.0 ) * 1.6 : vec3( 0.0 );');
  });
  const palette = o.clothes ?? ['#1d2433', '#2d2a28', '#3a1f22', '#26352f', '#4a4640', '#5a5f68', '#1a1c22', '#41322a', '#6b2f2a', '#2c4160', '#777064'];
  const m = new Matrix4(), q = new Quaternion(), v = new Vector3(), sc = new Vector3(), c = new Color();
  for (let k = 0; k < 3; k++) {
    const mine = spots.filter((_, i) => (i * 7 + (i >> 2)) % 3 === k);
    if (!mine.length) continue;
    const g = d.add(spectator(k, o.seated ?? false)), seed = new Float32Array(mine.length * 4);
    const mesh = d.add(new InstancedMesh(g, mat, mine.length));
    for (const [i, s] of mine.entries()) {
      const h = (k === 1 ? 0.94 : 1.02) * rng.range(0.93, 1.08);
      mesh.setMatrixAt(i, m.compose(v.set(s.x, s.y, s.z), q.setFromAxisAngle(UP, (s.ry ?? 0) + rng.range(-0.25, 0.25)), sc.set(h * rng.range(0.95, 1.15), h, h)));
      mesh.setColorAt(i, c.set(rng.pick(palette)));
      seed.set([rng.next(), rng.next(), rng.next(), rng.chance(o.phones ?? 0) ? 1 : 0], i * 4);
    }
    g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return { group, update: (t, e) => { uT.value = t; uE.value = e; } };
}
