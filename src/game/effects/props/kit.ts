/** Shared helpers for the procedural props: geometry building, canvas textures and cached materials. */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, type ColorRepresentation, DoubleSide, Euler, ExtrudeGeometry, FrontSide,
  Group, IcosahedronGeometry, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, type Material, NoColorSpace, NormalBlending, type Object3D, Path, PlaneGeometry, Quaternion, RepeatWrapping, Shape, SRGBColorSpace, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getLanguage, tr } from '@/i18n';

export type Vec3 = [number, number, number];
export interface PropInstance {
  object: Object3D;
  /** t = seconds, optional idle motion (spin, flicker, scrolling) */
  update?(t: number): void;
}
/** Built once per prop: shared geometry plus a function that assembles a coloured instance. */
export type Maker = (accent: Color) => PropInstance;

// ---------------------------------------------------------------- geometry
const geometries = new Set<BufferGeometry>();
const m4 = new Matrix4(), qt = new Quaternion(), eu = new Euler();

export interface Place { p?: Vec3; r?: Vec3; s?: Vec3 | number }
export function place<T extends BufferGeometry>(g: T, o: Place): T {
  const s = o.s ?? 1;
  m4.compose(new Vector3(...(o.p ?? [0, 0, 0])), qt.setFromEuler(eu.set(...(o.r ?? [0, 0, 0]))), typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s));
  g.applyMatrix4(m4);
  if (typeof s !== 'number' && s[0] * s[1] * s[2] < 0) flip(g);
  return g;
}

/** Reverses the triangle winding (after mirroring). */
export function flip(g: BufferGeometry): BufferGeometry {
  const i = g.index;
  if (i) for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 2)); i.setX(k + 2, a); }
  return g;
}

/** Writes a vertex colour; a second colour gives a vertical gradient. */
export function tint<T extends BufferGeometry>(g: T, color: ColorRepresentation, top?: ColorRepresentation): T {
  const pos = g.getAttribute('position'), a = new Color(color), b = top === undefined ? a : new Color(top), c = new Color();
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) c.lerpColors(a, b, top === undefined ? 0 : (pos.getY(i) - min.y) / Math.max(max.y - min.y, 1e-6)).toArray(out, i * 3);
  g.setAttribute('color', new BufferAttribute(out, 3));
  return g;
}

/** Colour per vertex from a function of position (and uv). */
export function paint<T extends BufferGeometry>(g: T, fn: (p: Vector3, out: Color, u: number, v: number) => void): T {
  const pos = g.getAttribute('position'), uv = g.getAttribute('uv'), out = new Float32Array(pos.count * 3), c = new Color(), p = new Vector3();
  for (let i = 0; i < pos.count; i++) { fn(p.fromBufferAttribute(pos, i), c, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0); c.toArray(out, i * 3); }
  g.setAttribute('color', new BufferAttribute(out, 3));
  return g;
}

export interface Surface {
  metal?: number;
  rough?: number;
  /** HDR light emitted in the colour of the part */
  glow?: number;
  /** 0..1, how much the part takes on the accent colour of the instance */
  accent?: number;
}
export function surf<T extends BufferGeometry>(g: T, o: Surface): T {
  const n = g.getAttribute('position').count, a = new Float32Array(n * 4), v = [o.metal ?? 0, o.rough ?? 0.5, o.glow ?? 0, o.accent ?? 0];
  for (let i = 0; i < n; i++) a.set(v, i * 4);
  g.setAttribute('surf', new BufferAttribute(a, 4));
  return g;
}
/** Colour (optionally a vertical gradient) and surface of one part for the `solid` material. */
export const part = <T extends BufferGeometry>(g: T, color: ColorRepresentation, o: Surface = {}, top?: ColorRepresentation): T => surf(tint(g, color, top), o);

/** Merges parts into one indexed geometry (position, normal, uv, colour, surface) and frees the sources. */
export function merge(parts: BufferGeometry[]): BufferGeometry {
  const rich = parts.some((g) => g.getAttribute('surf'));
  const ready = parts.map((g) => {
    if (rich && !g.getAttribute('surf')) surf(g, {});
    const x = g.index ? g : mergeVertices(g);
    if (!x.getAttribute('color')) tint(x, '#ffffff');
    if (!x.getAttribute('normal')) x.computeVertexNormals();
    if (!x.getAttribute('uv')) x.setAttribute('uv', new BufferAttribute(new Float32Array(x.getAttribute('position').count * 2), 2));
    for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'uv', 'color', 'surf'].includes(k)) x.deleteAttribute(k);
    x.morphAttributes = {};
    return x;
  });
  const out = mergeGeometries(ready, false);
  if (!out) throw new Error('prop geometry could not be merged');
  for (const g of parts) g.dispose();
  return keep(out);
}

export function keep<T extends BufferGeometry>(g: T): T { geometries.add(g); return g; }

/** Box with softened edges. */
export const rbox = (w: number, h: number, d: number, r = 0.02, seg = 1): BufferGeometry => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2));

/** Board with chamfered front edges (+z). Only 18 triangles; the back stays open because it touches something. */
export function plank(w: number, h: number, d: number, c = 0.008): BufferGeometry {
  const x = w / 2, y = h / 2, z = d / 2, a = x - c, b = y - c, k = z - c;
  const quads: [Vec3, Vec3, Vec3, Vec3][] = [
    [[-a, -b, z], [a, -b, z], [a, b, z], [-a, b, z]],
    [[-x, -y, k], [x, -y, k], [a, -b, z], [-a, -b, z]], [[x, -y, k], [x, y, k], [a, b, z], [a, -b, z]], [[x, y, k], [-x, y, k], [-a, b, z], [a, b, z]], [[-x, y, k], [-x, -y, k], [-a, -b, z], [-a, b, z]],
    [[-x, -y, -z], [x, -y, -z], [x, -y, k], [-x, -y, k]], [[x, -y, -z], [x, y, -z], [x, y, k], [x, -y, k]], [[x, y, -z], [-x, y, -z], [-x, y, k], [x, y, k]], [[-x, y, -z], [-x, -y, -z], [-x, -y, k], [-x, y, k]],
  ];
  const g = new BufferGeometry(), pos = quads.flat(2);
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(quads.flat().flatMap(([px, py, pz]) => [px / w + 0.5, py / h + 0.5 + (pz < z ? 0.02 : 0)])), 2));
  g.setIndex(quads.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((q) => i * 4 + q)));
  g.computeVertexNormals();
  return g;
}

/** Extrusion centred on z = 0 whose outline keeps its size despite the bevel. */
export function extrude(shape: Shape | Shape[], depth: number, bevel = 0, o: { curve?: number; steps?: number; crease?: number } = {}): BufferGeometry {
  const inner = Math.max(depth - 2 * bevel, 1e-3);
  const g = new ExtrudeGeometry(shape, {
    depth: inner, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: o.steps ?? 1, curveSegments: o.curve ?? 10,
  });
  g.translate(0, 0, -inner / 2);
  const c = toCreasedNormals(g, o.crease ?? 0.6), p = c.getAttribute('position'), n = c.getAttribute('normal'), cap = inner / 2 + bevel - 1e-5;
  // front and back stay perfectly flat, otherwise their triangulation becomes visible in reflections
  for (let i = 0; i < p.count; i += 3) {
    const z = Math.sign(p.getZ(i));
    if (p.getZ(i) * z > cap && p.getZ(i + 1) * z > cap && p.getZ(i + 2) * z > cap) for (let k = i; k < i + 3; k++) n.setXYZ(k, 0, 0, z);
  }
  return mergeVertices(c);
}

export const poly = (pts: [number, number][]): Shape => { const s = new Shape(); s.moveTo(...pts[0]); for (const p of pts.slice(1)) s.lineTo(...p); s.closePath(); return s; };
export const hole = (s: Shape, pts: [number, number][]): Shape => { const h = new Path(); h.moveTo(...pts[0]); for (const p of pts.slice(1)) h.lineTo(...p); h.closePath(); s.holes.push(h); return s; };
export const roundRect = (w: number, h: number, r: number): Shape => {
  const s = new Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
};
export const ellipse = (rx: number, ry: number, n = 40, a0 = 0): [number, number][] => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * Math.PI * 2; return [Math.cos(a) * rx, Math.sin(a) * ry]; });

/** Tube with variable radius along a smooth curve; open ends are closed with small domes. */
export function tube(points: Vec3[], radius: number | ((t: number) => number), o: { seg?: number; radial?: number; closed?: boolean; flat?: number } = {}): BufferGeometry {
  const { seg = 32, radial = 8, closed = false, flat = 1 } = o;
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed, 'centripetal');
  const fr = curve.computeFrenetFrames(seg, closed);
  const rad = typeof radius === 'number' ? () => radius : radius;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], n = new Vector3(), c = new Vector3();
  for (let i = 0; i <= seg; i++) {
    const k = closed && i === seg ? 0 : i, r = rad(i / seg);
    curve.getPointAt(i / seg, c);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      n.copy(fr.normals[k]).multiplyScalar(-Math.cos(a)).addScaledVector(fr.binormals[k], Math.sin(a) * flat);
      pos.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r);
      n.normalize();
      nor.push(n.x, n.y, n.z);
      uv.push(i / seg, j / radial);
      if (i < seg && j < radial) { const q = i * (radial + 1) + j; idx.push(q, q + radial + 1, q + 1, q + radial + 1, q + radial + 2, q + 1); }
    }
  }
  if (!closed) for (const end of [0, 1]) {
    const t = fr.tangents[end ? seg : 0].clone().multiplyScalar(end ? 1 : -1), r = rad(end);
    curve.getPointAt(end, c).addScaledVector(t, r * 0.55);
    const tip = pos.length / 3, ring = end * seg * (radial + 1);
    pos.push(c.x, c.y, c.z); nor.push(t.x, t.y, t.z); uv.push(end, 0);
    for (let j = 0; j < radial; j++) idx.push(...(end ? [ring + j, tip, ring + j + 1] : [ring + j, ring + j + 1, tip]));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  return g;
}

/** Irregular round lump (foam, spray). */
export function lump(r: number): BufferGeometry {
  const g = new IcosahedronGeometry(r, 1), p = g.getAttribute('position'), a = rnd() * 9, b = rnd() * 9;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r, k = 1 + 0.12 * Math.sin(x * 3.1 + a) * Math.cos(z * 2.7 + b) + 0.08 * Math.sin(y * 4.3 + a + b); p.setXYZ(i, x * r * k, y * r * k, z * r * k); }
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const m = mergeVertices(g);
  m.computeVertexNormals();
  return m;
}

/** Grid surface from a parametric function; normals are averaged. */
export function surface(nu: number, nv: number, fn: (u: number, v: number, out: Vector3) => void): BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], p = new Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    fn(i / nu, j / nv, p);
    pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv);
    if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- textures
const textures = new Map<string, CanvasTexture>();
type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

function finish(key: string, cv: HTMLCanvasElement, srgb: boolean, repeat?: [number, number]): CanvasTexture {
  const t = new CanvasTexture(cv);
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(...repeat); }
  textures.set(key, t);
  return t;
}
function canvas(w: number, h: number, draw: Draw): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  draw(c, w, h);
  return [cv, c];
}
export function drawn(key: string, w: number, h: number, draw: Draw, o: { srgb?: boolean; repeat?: [number, number] } = {}): CanvasTexture {
  return textures.get(key) ?? finish(key, canvas(w, h, draw)[0], o.srgb ?? true, o.repeat);
}
/** Turns a painted height field into a tangent-space normal map. */
export function embossed(key: string, w: number, h: number, draw: Draw, strength = 2, repeat?: [number, number]): CanvasTexture {
  const hit = textures.get(key);
  if (hit) return hit;
  const [cv, c] = canvas(w, h, draw);
  const src = c.getImageData(0, 0, w, h), out = c.createImageData(w, h), at = (x: number, y: number) => src.data[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength, l = 1 / Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    out.data[i] = (dx * l * 0.5 + 0.5) * 255; out.data[i + 1] = (dy * l * 0.5 + 0.5) * 255; out.data[i + 2] = (l * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
  }
  c.putImageData(out, 0, 0);
  return finish(key, cv, false, repeat);
}

let seed = 1;
/** Repeatable noise for textures and scatter. */
export const rnd = (): number => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
export const reseed = (n: number): void => { seed = n; };

/** Scratches and stains: roughness in G, used to break up every hard surface. */
export const grunge = (repeat = 1): CanvasTexture => drawn(`grunge${repeat}`, 256, 256, (c, w, h) => {
  reseed(5);
  c.fillStyle = '#8c8c8c'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) {
    const x = rnd() * w, y = rnd() * h, r = 4 + rnd() * 26, g = c.createRadialGradient(x, y, 0, x, y, r), v = rnd() > 0.5 ? 255 : 0;
    g.addColorStop(0, `rgba(${v},${v},${v},0.09)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`);
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 240; i++) {
    const v = rnd() > 0.4 ? 230 : 40; c.strokeStyle = `rgba(${v},${v},${v},${0.1 + rnd() * 0.22})`; c.lineWidth = 0.5 + rnd();
    const x = rnd() * w, y = rnd() * h, a = rnd() * 6.3, l = 6 + rnd() * 46; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
  }
}, { srgb: false, repeat: [repeat, repeat] });

export const FONT = 'Impact, "Arial Narrow", "Helvetica Neue Condensed", "Liberation Sans Narrow", "DejaVu Sans Condensed", sans-serif';
/** Largest text that fits into the given width, centred. */
export function label(c: CanvasRenderingContext2D, raw: string, x: number, y: number, maxW: number, size: number, o: { font?: string; weight?: number; stroke?: string; lw?: number; spacing?: number } = {}) {
  const text = tr(raw);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const set = (s: number) => { c.font = `${o.weight ?? 700} ${s}px ${o.font ?? FONT}`; };
  if ('letterSpacing' in c) c.letterSpacing = `${o.spacing ?? 0}px`;
  set(size);
  const w = c.measureText(text).width;
  if (w > maxW) set(Math.floor(size * maxW / w));
  if (o.stroke) { c.strokeStyle = o.stroke; c.lineWidth = o.lw ?? 4; c.lineJoin = 'round'; c.strokeText(text, x, y); }
  c.fillText(text, x, y);
}

// ---------------------------------------------------------------- materials
const materials = new Map<string, Material>();
export function cached<T extends Material>(key: string, make: () => T): T {
  let m = materials.get(key) as T | undefined;
  if (!m) { m = make(); m.name = `prop:${key}`; materials.set(key, m); }
  return m;
}

/** Painted, plastic, paper or ceramic surfaces, coloured per vertex. */
export const matte = (rough = 0.6, coat = 0): MeshStandardMaterial => cached(`matte${rough}|${coat}`, () => (coat
  ? new MeshPhysicalMaterial({ vertexColors: true, roughness: rough, metalness: 0, clearcoat: coat, clearcoatRoughness: 0.18, roughnessMap: grunge() })
  : new MeshStandardMaterial({ vertexColors: true, roughness: Math.min(1, rough * 1.6), metalness: 0, roughnessMap: grunge() })));
export const metal = (rough = 0.3): MeshStandardMaterial => cached(`metal${rough}`, () => new MeshStandardMaterial({
  vertexColors: true, roughness: Math.min(1, rough * 1.7), metalness: 1, roughnessMap: grunge(), bumpMap: grunge(), bumpScale: 0.35,
}));

const clock = { value: 0 };
export const tick = (t: number): void => { clock.value = t; };

/** One draw call for steel, paint, rubber and lights together: every part carries its surface as a vertex attribute (see `part`). */
export const solid = (key: string, accent = new Color('#ffffff'), pulse = '1.0'): MeshStandardMaterial => cached(`solid:${key}|${accent.getHexString()}`, () => {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1.75, metalness: 1, roughnessMap: grunge(), bumpMap: grunge(), bumpScale: 0.3 });
  const tone = { value: accent.clone() };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = clock; sh.uniforms.uTone = tone;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 surf; varying vec4 vSurf; varying vec3 vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf; vGlow = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uT; uniform vec3 uTone; varying vec4 vSurf; varying vec3 vGlow;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix( vec3( 1.0 ), uTone, vSurf.w );')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vSurf.y;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vSurf.x;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance = diffuseColor.rgb * vSurf.z * ( ${pulse} );`);
  };
  m.customProgramCacheKey = () => `pk-solid|${pulse}`;
  return m;
});

export interface GlowOptions {
  /** HDR strength of the light */
  power?: number;
  /** light where the surface faces the camera, relative to the silhouette: below 1 = shell, above 1 = neon tube with a bright centre */
  core?: number;
  edge?: number;
  /** 0..1, white-hot centre with a coloured rim like a neon tube */
  hot?: number;
  opacity?: number;
  additive?: boolean;
  /** GLSL factor, may use uT, vGlow (object space position) and vGlowUv */
  pulse?: string;
  rough?: number;
  base?: ColorRepresentation;
  metalness?: number;
  double?: boolean;
  flat?: boolean;
}
/** Emissive material: colour comes from the accent times the vertex colour, brightness exceeds 1 so that it blooms. */
export function glow(key: string, color: Color, o: GlowOptions = {}): MeshStandardMaterial {
  return cached(`glow:${key}|${color.getHexString()}`, () => {
    const see = o.opacity !== undefined || o.additive;
    const m = new MeshStandardMaterial({
      color: o.base ?? '#05070a', emissive: color, emissiveIntensity: o.power ?? 3, vertexColors: true, roughness: o.rough ?? 0.25, metalness: o.metalness ?? 0, flatShading: !!o.flat,
      transparent: !!see, opacity: o.opacity ?? 1, depthWrite: !see, blending: o.additive ? AdditiveBlending : NormalBlending, side: o.double ? DoubleSide : FrontSide,
      forceSinglePass: true, fog: !o.additive,
    });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uT = clock;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow; varying vec2 vGlowUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = position; vGlowUv = uv;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uT; varying vec3 vGlow; varying vec2 vGlowUv;')
        .replace('#include <emissivemap_fragment>', `
          float pkEdge = pow( max( 0.0, 1.0 - abs( dot( normalize( normal ), normalize( vViewPosition ) ) ) ), ${(o.edge ?? 2).toFixed(2)} );
          float pkGlow = mix( ${(o.core ?? 1).toFixed(3)}, 1.0, pkEdge ) * ( ${o.pulse ?? '1.0'} );
          totalEmissiveRadiance *= vColor.rgb * pkGlow;
          ${o.hot ? `totalEmissiveRadiance = mix( totalEmissiveRadiance, vec3( max( totalEmissiveRadiance.r, max( totalEmissiveRadiance.g, totalEmissiveRadiance.b ) ) ), ${o.hot.toFixed(3)} * pow( max( 0.0, 1.0 - pkEdge ), 3.0 ) );` : ''}
          ${o.additive ? 'diffuseColor.a *= clamp( pkGlow, 0.0, 1.0 );' : ''}`);
    };
    m.customProgramCacheKey = () => `pk-glow|${key}`;
    return m;
  });
}

/** Clear glass that relies on reflections instead of an expensive transmission pass. */
export const glass = (color: ColorRepresentation = '#dfeeff', opacity = 0.24): MeshPhysicalMaterial => cached(`glass${String(color)}${opacity}`, () => new MeshPhysicalMaterial({
  color, vertexColors: true, roughness: 0.04, metalness: 0, transparent: true, opacity, depthWrite: false, side: DoubleSide, forceSinglePass: true, specularIntensity: 1, ior: 1.6, envMapIntensity: 2.2,
}));

/** Printed or stamped sheet lying just above a surface. */
export function sheet(key: string, w: number, h: number, px: [number, number], draw: Draw, o: { metal?: boolean; rough?: number; opaque?: boolean; emissive?: number } = {}): { geo: BufferGeometry; mat: MeshStandardMaterial } {
  const map = drawn(`sheet:${key}:${getLanguage()}`, px[0], px[1], draw);
  return {
    geo: new PlaneGeometry(w, h),
    mat: cached(`sheet:${key}:${getLanguage()}`, () => new MeshStandardMaterial({
      map, transparent: !o.opaque, alphaTest: o.opaque ? 0 : 0.02, roughness: o.rough ?? 0.6, metalness: o.metal ? 1 : 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      emissive: o.emissive ? '#ffffff' : '#000000', emissiveMap: o.emissive ? map : null, emissiveIntensity: o.emissive ?? 0,
    })),
  };
}

export function mesh(g: BufferGeometry, m: Material, shadow = true): Mesh {
  const x = new Mesh(g, m);
  x.castShadow = shadow;
  x.receiveShadow = shadow;
  return x;
}
export const group = (...c: Object3D[]): Group => { const g = new Group(); g.add(...c); return g; };

export function disposeKit() {
  for (const g of geometries) g.dispose();
  for (const m of materials.values()) m.dispose();
  for (const t of textures.values()) t.dispose();
  geometries.clear(); materials.clear(); textures.clear();
}
