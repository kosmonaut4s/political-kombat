import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, type ColorRepresentation, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, type Material, Matrix4,
  Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, ShaderMaterial, Shape, SphereGeometry, type Texture, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng } from '@/utils/random';
import { type Builder, canvasTexture, type Disposer, type Placement } from './kit';
import { type ArmPose, type Build, Flesh, inHand, limbs, type Pose, POSES } from './kitPeople';

/** Building blocks for halls: curved boxes, furniture, stage technology and light shafts. */
export const RAD = Math.PI / 180;

/** Point on a circle around (cx, cz). 0 degrees points to -z, positive angles to +x; `ry` turns an object towards the centre. */
export const polar = (r: number, deg: number, cz = 0, cx = 0) => ({ x: cx + r * Math.sin(deg * RAD), z: cz - r * Math.cos(deg * RAD), ry: -deg * RAD });

const matrix = (p: Placement): Matrix4 => {
  const o = new Object3D();
  o.position.set(p.x ?? 0, p.y ?? 0, p.z ?? 0); o.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0); o.scale.setScalar(p.s ?? 1); o.updateMatrix();
  return o.matrix;
};

/** Collects quads and orients every one of them along its normals. */
class Quads {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  add(p: Vector3[], n: Vector3[], uv: [number, number][]) {
    const c = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]));
    for (const i of c.dot(n[0]) >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { this.pos.push(...p[i].toArray()); this.nor.push(...n[i].toArray()); this.uv.push(...uv[i]); }
  }
  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    return g;
  }
}

/** Ring segment with a rectangular cross-section between two angles (degrees, see `polar`). `tile` = metres per texture tile, otherwise the UVs run from 0 to 1. */
export function arcBox(r0: number, r1: number, y0: number, y1: number, a0: number, a1: number, o: { seg?: number; cx?: number; cz?: number; bottom?: boolean; tile?: number } = {}): BufferGeometry {
  const q = new Quads(), cx = o.cx ?? 0, cz = o.cz ?? 0, seg = o.seg ?? Math.max(1, Math.ceil(Math.abs(a1 - a0) / 4));
  const at = (r: number, y: number, a: number) => new Vector3(cx + r * Math.sin(a), y, cz - r * Math.cos(a));
  const radial = (a: number, s: number) => new Vector3(s * Math.sin(a), 0, -s * Math.cos(a));
  const up = new Vector3(0, 1, 0), down = new Vector3(0, -1, 0);
  for (let i = 0; i < seg; i++) {
    const a = (a0 + ((a1 - a0) * i) / seg) * RAD, b = (a0 + ((a1 - a0) * (i + 1)) / seg) * RAD, u = i / seg, v = (i + 1) / seg;
    const m = ((r0 + r1) / 2) / (o.tile ?? 1), box = (l: number, h: number): [number, number][] => (o.tile ? [[a * m, l / o.tile], [a * m, h / o.tile], [b * m, h / o.tile], [b * m, l / o.tile]] : [[u, 0], [u, 1], [v, 1], [v, 0]]);
    const uv = box(r0, r1), side = box(y0, y1);
    q.add([at(r0, y1, a), at(r1, y1, a), at(r1, y1, b), at(r0, y1, b)], [up, up, up, up], uv);
    if (o.bottom) q.add([at(r0, y0, a), at(r1, y0, a), at(r1, y0, b), at(r0, y0, b)], [down, down, down, down], uv);
    for (const [r, s] of [[r0, -1], [r1, 1]]) q.add([at(r, y0, a), at(r, y1, a), at(r, y1, b), at(r, y0, b)], [radial(a, s), radial(a, s), radial(b, s), radial(b, s)], side);
  }
  for (const [e, s] of [[a0, -1], [a1, 1]]) {
    const a = e * RAD, k = s * Math.sign(a1 - a0), n = new Vector3(k * Math.cos(a), 0, k * Math.sin(a));
    q.add([at(r0, y0, a), at(r0, y1, a), at(r1, y1, a), at(r1, y0, a)], [n, n, n, n], o.tile ? [[r0, y0], [r0, y1], [r1, y1], [r1, y0]].map(([x, y]) => [x / o.tile!, y / o.tile!] as [number, number]) : [[0, 0], [0, 1], [1, 1], [1, 0]]);
  }
  return q.geometry();
}

/**
 * Tames highlights on polished floors. Call after `makeReflective`. `direct` scales the mirror of directional
 * lights, `ambient` the blurry environment reflection that stands in for the real one on lower quality levels.
 */
export function calmSpecular(m: MeshStandardMaterial, direct: number, ambient = 1) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.directSpecular *= ${direct.toFixed(3)}; reflectedLight.indirectSpecular *= ${ambient.toFixed(3)};`);
  };
  m.customProgramCacheKey = () => `${key}-calm${direct}-${ambient}`;
}

/** Round body swept along a smooth curve with changing thickness: beaks, claws, cables, goosenecks. */
export function horn(points: [number, number, number][], radii: number[], seg = 10, radial = 8): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p))), f = curve.computeFrenetFrames(seg), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, c = curve.getPoint(t), k = t * (radii.length - 1), j = Math.min(radii.length - 2, Math.floor(k)), r = radii[j] + (radii[j + 1] - radii[j]) * (k - j);
    for (let a = 0; a <= radial; a++) {
      const w = (a / radial) * Math.PI * 2, n = f.normals[i].clone().multiplyScalar(Math.cos(w)).addScaledVector(f.binormals[i], Math.sin(w));
      pos.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r); nor.push(n.x, n.y, n.z); uv.push(a / radial, t);
      if (i < seg && a < radial) { const o = i * (radial + 1) + a; idx.push(o, o + 1, o + radial + 1, o + 1, o + radial + 2, o + radial + 1); }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

/** Slab with rounded corners, centred, extruded towards +z. */
export function slab(w: number, h: number, depth: number, r: number, bevel = 0.012, curve = 3): BufferGeometry {
  const s = new Shape(), a = w / 2, b = h / 2;
  s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
  return new ExtrudeGeometry(s, { depth, curveSegments: curve, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 });
}

/** A small object made of several materials. Stamp it into a `Builder` or draw many copies as instances. */
export class Assembly {
  private parts: { mat: Material; g: BufferGeometry }[] = [];
  add(mat: Material, g: BufferGeometry, p: Placement = {}): this { this.parts.push({ mat, g: g.applyMatrix4(matrix(p)) }); return this; }
  box(mat: Material, w: number, h: number, d: number, p: Placement = {}): this { return this.add(mat, new BoxGeometry(w, h, d).translate(0, h / 2, 0), p); }
  cyl(mat: Material, top: number, bottom: number, h: number, seg: number, p: Placement = {}): this { return this.add(mat, new CylinderGeometry(top, bottom, h, seg).translate(0, h / 2, 0), p); }
  ball(mat: Material, r: number, p: Placement = {}, scale: [number, number, number] = [1, 1, 1], seg = 12): this { return this.add(mat, new SphereGeometry(r, seg, Math.ceil(seg * 0.7)).scale(...scale), p); }
  stamp(b: Builder, ...at: Placement[]): this { for (const p of at) for (const x of this.parts) b.add(x.mat, x.g.clone(), p); return this; }
  instanced(d: Disposer, parent: Object3D, spots: Placement[], tint?: (i: number, c: Color) => void): InstancedMesh[] {
    const by = new Map<Material, BufferGeometry[]>(), c = new Color();
    for (const { mat, g } of this.parts) {
      const h = g.index ? g.toNonIndexed() : g.clone();
      for (const k of Object.keys(h.attributes)) if (!['position', 'normal', 'uv'].includes(k)) h.deleteAttribute(k);
      const l = by.get(mat); if (l) l.push(h); else by.set(mat, [h]);
    }
    return [...by].map(([mat, list], n) => {
      const mesh = new InstancedMesh(d.add(mergeGeometries(list)), mat, spots.length);
      for (const l of list) l.dispose();
      for (const [i, p] of spots.entries()) { mesh.setMatrixAt(i, matrix(p)); if (tint && n === 0) { tint(i, c.set('#fff')); mesh.setColorAt(i, c); } }
      mesh.computeBoundingSphere(); d.add(mesh); parent.add(mesh);
      return mesh;
    });
  }
  /** Stores a random phase and the height of every vertex in the UVs, for shaders that animate merged people. */
  tag(phase: number): this {
    for (const { g } of this.parts) { const p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = phase; uv[i * 2 + 1] = Math.max(0, p.getY(i)); } g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); }
    return this;
  }
  dispose() { for (const p of this.parts) p.g.dispose(); this.parts = []; }
}

// ------------------------------------------------------------------ furniture and technology
/** Upholstery: stitched seams and darker edges. Laid out for the centred outline UVs of `slab`. */
export function upholstery(d: Disposer): Texture {
  return canvasTexture(d, 128, 128, (c, w, h) => {
    const im = c.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / w > 0.5 ? x / w - 1 : x / w, v0 = 1 - y / h, v = v0 > 0.5 ? v0 - 1 : v0, e = Math.min(1, Math.abs(u) / 0.29), seam = Math.exp(-(((Math.abs(u) - 0.115) * 128) ** 2) / 1.6);
      const k = (0.93 - 0.42 * e ** 5 + 0.2 * v - 0.3 * seam) * (0.97 + 0.03 * Math.sin(x * 2.1) * Math.sin(y * 2.3)), i = (y * w + x) * 4;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = Math.max(0, Math.min(255, k * 255)); im.data[i + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  }, true);
}
/** Swivel armchair in the style of a parliament hall. Front faces +z, first part is the fabric. */
export function armchair(fabric: Material, metal: Material, back = 0.66, foot = true): Assembly {
  const a = new Assembly();
  a.add(fabric, slab(0.56, back, 0.07, 0.13), { y: 0.5 + back / 2, z: -0.27, rx: -0.13 }).add(fabric, slab(0.54, 0.5, 0.09, 0.09, 0, 2), { y: 0.47, z: 0.0, rx: Math.PI / 2 - 0.04 });
  for (const s of [-1, 1]) a.add(fabric, slab(0.42, 0.24, 0.05, 0.08, 0, 1), { x: s * 0.3 - 0.025, y: 0.56, z: 0.0, ry: Math.PI / 2 });
  return foot ? a.add(metal, new CylinderGeometry(0.035, 0.035, 0.36, 6, 1, true), { y: 0.2 }).cyl(metal, 0.05, 0.24, 0.05, 8) : a;
}

/** Gooseneck microphone; (x, y, z) is the foot, `lean` the reach towards -z. */
export function microphone(a: Assembly, metal: Material, foam: Material, p: { x: number; y: number; z: number; len: number; lean: number; side?: number; r?: number; tag?: Material }) {
  const s = p.side ?? 0, r = p.r ?? 0.022, tip: [number, number, number] = [p.x + s, p.y + p.len, p.z - p.lean];
  a.add(metal, horn([[p.x, p.y, p.z], [p.x + s * 0.25, p.y + p.len * 0.6, p.z - p.lean * 0.15], tip], [0.008, 0.006], 7, 5));
  a.add(foam, new CapsuleGeometry(r, r * 1.6, 3, 9), { x: tip[0], y: tip[1] + r * 0.4, z: tip[2] - r, rx: -0.95 });
  if (p.tag) a.box(p.tag, r * 2.7, r * 2.1, r * 2.7, { x: tip[0], y: tip[1] - r * 1.9, z: tip[2] + r * 0.9, rx: -0.4 });
}

/** Broadcast camera on a tripod, lens towards +z. */
export function tvCamera(body: Material, metal: Material, lens: Material, tally: Material, h = 1.5): Assembly {
  const a = new Assembly();
  for (let k = 0; k < 3; k++) {
    const w = (k * 2 * Math.PI) / 3 + 0.5, fx = Math.sin(w) * 0.55, fz = Math.cos(w) * 0.55;
    a.add(metal, horn([[fx, 0.02, fz], [fx * 0.55, h * 0.45, fz * 0.55], [fx * 0.1, h - 0.16, fz * 0.1]], [0.018, 0.028], 3, 6)).ball(metal, 0.035, { x: fx, y: 0.03, z: fz }, [1, 0.8, 1], 8);
  }
  a.cyl(metal, 0.09, 0.07, 0.16, 12, { y: h - 0.18 }).box(metal, 0.12, 0.04, 0.3, { y: h - 0.02 });
  a.add(metal, horn([[-0.06, h - 0.02, -0.1], [-0.16, h - 0.1, -0.35], [-0.2, h - 0.18, -0.58]], [0.012, 0.016], 4, 6));
  a.add(body, slab(0.17, 0.22, 0.42, 0.03, 0.01, 2), { y: h + 0.14, z: -0.24 }).box(body, 0.14, 0.17, 0.12, { y: h + 0.05, z: -0.36 }).box(body, 0.03, 0.03, 0.3, { y: h + 0.33, z: -0.05 }).box(body, 0.03, 0.07, 0.03, { y: h + 0.26, z: 0.08 }).box(body, 0.03, 0.07, 0.03, { y: h + 0.26, z: -0.18 });
  a.add(body, new CylinderGeometry(0.075, 0.062, 0.28, 16).rotateX(Math.PI / 2), { y: h + 0.14, z: 0.32 }).add(lens, new CylinderGeometry(0.066, 0.066, 0.01, 16).rotateX(Math.PI / 2), { y: h + 0.14, z: 0.462 }).add(body, new CylinderGeometry(0.1, 0.082, 0.09, 4, 1, true).rotateY(Math.PI / 4).rotateX(Math.PI / 2), { y: h + 0.14, z: 0.5 });
  a.add(body, new BoxGeometry(0.1, 0.09, 0.16), { x: -0.14, y: h + 0.27, z: -0.02 }).ball(tally, 0.016, { x: 0.04, y: h + 0.285, z: 0.15 }, [1, 1, 1], 8);
  return a;
}

/** Studio softbox on a light stand, glowing side towards +z and tilted down. */
export function softbox(frame: Material, metal: Material, light: Material, h = 3): Assembly {
  const a = new Assembly();
  for (let k = 0; k < 3; k++) { const w = (k * 2 * Math.PI) / 3; a.add(metal, horn([[Math.sin(w) * 0.5, 0.02, Math.cos(w) * 0.5], [0, 0.5, 0]], [0.013, 0.013], 1, 5)); }
  a.cyl(metal, 0.014, 0.022, h - 0.2, 7, { y: 0.15 }).cyl(metal, 0.03, 0.03, 0.12, 8, { y: h * 0.5 });
  a.add(frame, new CylinderGeometry(0.74, 0.16, 0.42, 4, 1, true).rotateY(Math.PI / 4).rotateX(Math.PI / 2), { y: h, z: 0.02, rx: 0.32 }).add(light, new PlaneGeometry(1.0, 1.0), { y: h - 0.065, z: 0.21, rx: 0.32 });
  a.add(frame, new CylinderGeometry(0.1, 0.1, 0.3, 12).rotateX(Math.PI / 2), { y: h + 0.1, z: -0.32, rx: 0.32 });
  return a;
}

export type BannerKind = 'de' | 'eu';
/** Flag on an indoor stand: the cloth hangs in folds instead of waving. */
export function drapedFlag(d: Disposer, b: Builder, pole: Material, tip: Material, kind: BannerKind, p: Placement, h = 2.7): Mesh {
  const tex = canvasTexture(d, 192, 128, (c, w, k) => {
    if (kind === 'de') { for (const [i, f] of ['#141414', '#c1121c', '#f0b400'].entries()) { c.fillStyle = f; c.fillRect(0, (i * k) / 3, w, k / 3 + 1); } return; }
    c.fillStyle = '#0b3a96'; c.fillRect(0, 0, w, k); c.fillStyle = '#ffcc00';
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, cx = w * 0.46 + Math.sin(a) * k * 0.3, cy = k / 2 - Math.cos(a) * k * 0.3; c.beginPath(); for (let j = 0; j < 10; j++) { const r = j % 2 ? k * 0.024 : k * 0.062, q = (j * Math.PI) / 5; c.lineTo(cx + Math.sin(q) * r, cy - Math.cos(q) * r); } c.fill(); }
  });
  const nu = 36, nv = 18, g = new PlaneGeometry(1, 1, nu, nv), pos = g.attributes.position, uv = g.attributes.uv, L = h * 0.66;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i), v = 1 - uv.getY(i), end = Math.min(1, 0.7 + 0.34 * u + 0.03 * Math.sin(u * 19)), y = v * end, amp = 0.02 + 0.075 * Math.min(1, y * 1.6), w = 0.24 + 0.36 * Math.sqrt(y);
    pos.setXYZ(i, u * w + 0.02 * Math.sin(y * 5 + u * 9), h - 0.1 - y * L - 0.1 * u * (1 - y), Math.sin(u * 21 + y * 1.4) * amp * (0.55 + 0.45 * u) + 0.02 * Math.sin(u * 47));
    uv.setXY(i, 0.1 + 0.75 * u, 1 - Math.min(0.995, v * (kind === 'de' ? 1.0 - 0.36 * u : 1)));
  }
  g.computeVertexNormals();
  const cloth = new Mesh(d.add(g), d.add(new MeshStandardMaterial({ map: tex, side: DoubleSide, roughness: 0.62, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.05 })));
  cloth.applyMatrix4(matrix(p));
  const stand = new Assembly().cyl(pole, 0.018, 0.018, h, 8).cyl(pole, 0.05, 0.19, 0.1, 16).add(tip, new SphereGeometry(0.045, 10, 8).scale(0.7, 1.7, 0.7), { y: h + 0.05 });
  stand.stamp(b, p); stand.dispose();
  return cloth;
}

/** LED wall: static picture, optional scrolling ticker in the lower part, visible pixel grid at close range. */
export function ledScreen(d: Disposer, map: Texture, w: number, h: number, o: { power?: number; ticker?: Texture; tickerHeight?: number; tickerRepeat?: number; speed?: number; pixels?: number } = {}): { mesh: Mesh; update(t: number): void } {
  const uniforms = { tMap: { value: map }, tTick: { value: o.ticker ?? map }, uT: { value: 0 }, uP: { value: o.power ?? 1.2 }, uTk: { value: new Vector2(o.ticker ? o.tickerHeight ?? 0.16 : 0, o.tickerRepeat ?? 1) }, uPx: { value: new Vector2((o.pixels ?? 90) * w, (o.pixels ?? 90) * h) } };
  const speed = (o.speed ?? 0.04).toFixed(4);
  const mesh = new Mesh(d.add(new PlaneGeometry(w, h)), d.add(new ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( -p.xyz ); gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec2 vUv; varying vec3 vN, vV; uniform sampler2D tMap, tTick; uniform float uT, uP; uniform vec2 uTk, uPx;
      void main(){ vec3 c = texture2D( tMap, vUv ).rgb;
        if ( vUv.y < uTk.x ) { float e = smoothstep( 0.0, 0.03, vUv.y / uTk.x ) * ( 1.0 - smoothstep( 0.97, 1.0, vUv.y / uTk.x ) ); c = texture2D( tTick, vec2( vUv.x * uTk.y + uT * ${speed}, vUv.y / uTk.x ) ).rgb * e; }
        vec2 g = vUv * uPx, f = fwidth( g ); float grid = mix( 1.0, 0.55 + 0.9 * pow( abs( sin( g.x * 3.14159 ) * sin( g.y * 3.14159 ) ), 0.6 ), clamp( 1.0 - max( f.x, f.y ) * 1.6, 0.0, 1.0 ) );
        float roll = 0.96 + 0.04 * sin( vUv.y * 9.0 - uT * 2.3 ) + 0.015 * sin( uT * 47.0 );
        c = c * c * ( 0.6 + 0.4 * c ) * grid * roll * mix( 0.55, 1.0, pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 0.7 ) );
        gl_FragColor = vec4( c * uP + vec3( 0.004, 0.005, 0.008 ), 1.0 ); }`,
  })));
  return { mesh, update: (t) => { uniforms.uT.value = t; } };
}

/** Visible daylight or spotlight shafts: soft cards with drifting dust. All of them share one draw call. */
export function lightShafts(d: Disposer, noise: Texture, color: ColorRepresentation, power: number, list: { x: number; y: number; z: number; w: number; h: number; tilt: number; k?: number; spread?: number }[]): { mesh: Mesh; update(t: number): void; uniforms: { uK: { value: number } } } {
  const pos: number[] = [], uv: number[] = [], ks: number[] = [], idx: number[] = [];
  for (const [i, s] of list.entries()) {
    const sn = Math.sin(s.tilt), cs = Math.cos(s.tilt), sp = s.spread ?? 1.5, o = i * 4;
    for (const [u, v] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      const w = u * s.w * (v ? 1 : sp), l = -(1 - v) * s.h;
      pos.push(s.x + w * cs - l * sn, s.y + l * cs + w * sn, s.z); uv.push(u + 0.5, v); ks.push(s.k ?? 1, i * 0.37);
    }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = d.add(new BufferGeometry());
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('aK', new Float32BufferAttribute(ks, 2)); g.setIndex(idx);
  const uniforms = { tN: { value: noise }, uT: { value: 0 }, uC: { value: new Color(color).multiplyScalar(power) }, uK: { value: 1 } };
  const mesh = new Mesh(g, d.add(new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: 'attribute vec2 aK; varying vec2 vUv, vK; void main(){ vUv = uv; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `varying vec2 vUv, vK; uniform sampler2D tN; uniform float uT, uK; uniform vec3 uC;
      void main(){ float x = vUv.x * 2.0 - 1.0; float edge = pow( max( 0.0, 1.0 - x * x ), 1.8 );
        float streak = texture2D( tN, vec2( vUv.x * 0.55 + vK.y, 0.13 + uT * 0.002 ) ).r; float dust = texture2D( tN, vec2( vUv.x * 0.8 + vK.y - uT * 0.004, vUv.y * 1.3 + uT * 0.008 ) ).r;
        float a = edge * smoothstep( 0.0, 0.28, vUv.y ) * ( 0.45 + 0.75 * vUv.y ) * ( 0.35 + 1.1 * streak ) * ( 0.65 + 0.7 * dust );
        gl_FragColor = vec4( uC * a * vK.x * uK, 1.0 ); }`,
  })));
  mesh.frustumCulled = false; mesh.renderOrder = 6;
  return { mesh, update: (t) => { uniforms.uT.value = t; }, uniforms };
}

/** Many flash lights in one draw call. `fire(i)` lights one of the spots, `update` lets them die away. */
export interface FlashField { mesh: Mesh; fire(i: number, power?: number): void; update(dt: number): void; count: number }
export function flashField(d: Disposer, spots: [number, number, number][], color: ColorRepresentation, size: number): FlashField {
  const g = d.add(new InstancedBufferGeometry()), quad = new PlaneGeometry(1, 1), n = spots.length, level = new InstancedBufferAttribute(new Float32Array(n * 2), 2);
  g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv); g.instanceCount = n;
  g.setAttribute('aPos', new InstancedBufferAttribute(new Float32Array(spots.flat()), 3)); g.setAttribute('aLevel', level);
  const mesh = new Mesh(g, d.add(new ShaderMaterial({
    uniforms: { uC: { value: new Color(color) }, uS: { value: size } }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `attribute vec3 aPos; attribute vec2 aLevel; varying vec2 vUv; varying vec2 vL; uniform float uS;
      void main(){ vUv = uv * 2.0 - 1.0; vL = aLevel; vec4 p = modelViewMatrix * vec4( aPos, 1.0 ); p.xy += position.xy * uS * ( 0.5 + 0.8 * aLevel.x ); gl_Position = aLevel.x < 0.004 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * p; }`,
    fragmentShader: `varying vec2 vUv, vL; uniform vec3 uC;
      void main(){ float r = length( vUv ); float c = cos( vL.y ), s = sin( vL.y ); vec2 q = mat2( c, -s, s, c ) * vUv; float star = exp( -abs( q.x ) * 26.0 ) * exp( -abs( q.y ) * 2.6 ) + exp( -abs( q.y ) * 26.0 ) * exp( -abs( q.x ) * 2.6 );
        float a = pow( max( 0.0, 1.0 - r ), 3.0 ) * 0.7 + exp( -r * r * 90.0 ) * 7.0 + star * 0.8 * max( 0.0, 1.0 - r );
        gl_FragColor = vec4( uC * a * vL.x * 3.4, 1.0 ); }`,
  })));
  mesh.frustumCulled = false; mesh.renderOrder = 17;
  const a = level.array as Float32Array;
  return {
    mesh, count: n,
    fire: (i, power = 1) => { a[i * 2] = power; a[i * 2 + 1] = Math.random() * 1.5; level.needsUpdate = true; },
    update: (dt) => { let dirty = false; for (let i = 0; i < n; i++) if (a[i * 2] > 0) { a[i * 2] = a[i * 2] < 0.01 ? 0 : a[i * 2] * Math.exp(-dt * 13); dirty = true; } if (dirty) level.needsUpdate = true; },
  };
}

/** Lattice girder along x with triangular bracing, centred at the origin. */
export function truss(mat: Material, length: number, size = 0.34, step = 0.6): Assembly {
  const a = new Assembly(), h = size / 2, bar = (p: [number, number, number], q: [number, number, number], r: number) => a.add(mat, horn([p, q], [r, r], 1, 5));
  for (const y of [-h, h]) for (const z of [-h, h]) bar([-length / 2, y, z], [length / 2, y, z], 0.022);
  const n = Math.round(length / step);
  for (let i = 0; i < n; i++) {
    const x0 = -length / 2 + (i * length) / n, x1 = x0 + length / n, up = i % 2 ? h : -h;
    for (const z of [-h, h]) bar([x0, up, z], [x1, -up, z], 0.011);
    bar([x0, -h, i % 2 ? h : -h], [x1, -h, i % 2 ? -h : h], 0.011); bar([x0, h, i % 2 ? -h : h], [x1, h, i % 2 ? h : -h], 0.011);
  }
  return a;
}

/** Stage spotlight with a yoke, beam direction -y; origin is the clamp above it. */
export function spotHead(body: Material, light: Material): Assembly {
  const a = new Assembly();
  a.cyl(body, 0.03, 0.03, 0.12, 6, { y: -0.12 }).box(body, 0.36, 0.03, 0.05, { y: -0.15 });
  for (const s of [-1, 1]) a.box(body, 0.03, 0.26, 0.05, { x: s * 0.17, y: -0.38 });
  return a.cyl(body, 0.13, 0.155, 0.36, 14, { y: -0.6 }).add(light, new CylinderGeometry(0.135, 0.135, 0.012, 16), { y: -0.605 });
}

/** Many static lamp halos in one draw call. */
export function glowField(d: Disposer, list: { x: number; y: number; z: number; size: number; color: ColorRepresentation; power: number }[]): Mesh {
  const g = d.add(new InstancedBufferGeometry()), quad = new PlaneGeometry(1, 1), c = new Color();
  g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv); g.instanceCount = list.length;
  g.setAttribute('aPos', new InstancedBufferAttribute(new Float32Array(list.flatMap((l) => [l.x, l.y, l.z, l.size])), 4));
  g.setAttribute('aCol', new InstancedBufferAttribute(new Float32Array(list.flatMap((l) => c.set(l.color).multiplyScalar(l.power).toArray())), 3));
  const mesh = new Mesh(g, d.add(new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'attribute vec4 aPos; attribute vec3 aCol; varying vec2 vUv; varying vec3 vC; void main(){ vUv = uv * 2.0 - 1.0; vC = aCol; vec4 p = modelViewMatrix * vec4( aPos.xyz, 1.0 ); p.xy += position.xy * aPos.w; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec2 vUv; varying vec3 vC; void main(){ float r = length( vUv ); float a = pow( max( 0.0, 1.0 - r ), 2.4 ) + 0.6 * exp( - r * r * 40.0 ); gl_FragColor = vec4( vC * a, 1.0 ); }',
  })));
  mesh.frustumCulled = false; mesh.renderOrder = 15;
  return mesh;
}

export interface Extra { x: number; y: number; z: number; ry: number; s?: number; /** photo: camera at the eye, check: looks at what is on it, ask: microphone and notepad, write: takes notes, watch: idle */ kind: 'photo' | 'check' | 'ask' | 'write' | 'watch' }
/** Fully modelled bystanders in dark everyday clothes. Static mesh, swaying and jostling happens in the vertex shader. */
export function bystanders(d: Disposer, b: Builder, list: Extra[]): { update(t: number, excitement: number): void } {
  const rng = new Rng(63), uT = { value: 0 }, uE = { value: 0 }, v = new Vector3(), LIFT = 0.03;
  const cloth = (color: string, roughness: number, metalness = 0) => {
    const m = d.add(new MeshStandardMaterial({ color, roughness, metalness }));
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uT, uE });
      // uv carries (phase, height above the feet)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT, uE;').replace('#include <begin_vertex>', `vec3 transformed = position;
        { float ph = uv.x * 37.0, sw = sin( uT * ( 0.7 + uv.x * 0.8 ) + ph ) + 0.4 * sin( uT * 2.3 + ph * 1.7 ); transformed.x += sw * uv.y * ( 0.012 + 0.014 * uE ); transformed.y += uE * 0.05 * uv.y * max( 0.0, sin( uT * ( 6.0 + uv.x * 3.0 ) + ph ) ); }`);
    };
    m.customProgramCacheKey = () => 'pk-bystander';
    return m;
  };
  const coats = ['#1d2430', '#2b2d33', '#3a2f2b', '#26323f', '#40242a'].map((c) => cloth(c, 0.85)), trousers = cloth('#14161c', 0.9), skins = [cloth('#a87358', 0.6), cloth('#6f4632', 0.6)], hairs = ['#1a1310', '#4a3524', '#8a7a68'].map((c) => cloth(c, 0.7)), gear = cloth('#0c0d11', 0.4, 0.3);
  for (const e of list) {
    const a = new Assembly(), coat = rng.pick(coats), skin = rng.chance(0.75) ? skins[0] : skins[1], hair = rng.pick(hairs), w = 0.92 + rng.next() * 0.2, lean = rng.range(-0.05, 0.05), phase = rng.next();
    for (const s of [-1, 1]) a.add(trousers, horn([[s * 0.12, 0.03, 0.03], [s * 0.105, 0.47, 0.035], [s * 0.08, 0.9, 0]], [0.062, 0.076, 0.098], 5, 8)).ball(gear, 1, { x: s * 0.12, y: 0.035, z: 0.07 }, [0.055, 0.05, 0.14], 7);
    a.add(coat, horn([[0, 0.74, 0], [0, 0.9, 0], [0, 1.04, 0], [lean * 0.5, 1.27, 0.01], [lean, 1.41, 0], [lean, 1.52, 0]], [0.212, 0.204, 0.166, 0.186, 0.156, 0.06], 12, 12).scale(w, 1, 0.72 * w)).ball(trousers, 1, { y: 0.82 }, [0.165 * w, 0.13, 0.112 * w], 9);
    // whoever writes or looks at a picture bows the head
    const bow = e.kind === 'check' || e.kind === 'write' ? 0.4 : e.kind === 'ask' ? 0.08 : 0;
    const head = (mat: Material, r: number, y: number, z: number, size: [number, number, number], seg: number) => a.ball(mat, r, { x: lean, y: 1.54 + (y - 1.54) * Math.cos(bow) - z * Math.sin(bow), z: (y - 1.54) * Math.sin(bow) + z * Math.cos(bow), rx: bow }, size, seg);
    a.cyl(skin, 0.048, 0.052, 0.12, 7, { x: lean, y: 1.47 }); head(skin, 0.1, 1.655, 0.02, [0.84, 1.16, 1], 10); head(hair, 0.107, 1.685, -0.012, [0.9, 1.05, 1], 10);
    if (rng.chance(0.4)) head(hair, 0.105, 1.58, -0.045, [0.95, 1.35, 0.7], 9);
    const build: Build = { shoulder: [0.17 * w, 1.408 - LIFT, 0], upper: 0.31, fore: 0.256, sleeve: [0.064, 0.053, 0.049, 0.037], hand: 0.186, sides: 7, fine: true };
    /** `tilt` turns both hands and what they hold about the middle of the camera and carries them to `to` */
    const pose = (p: Pose, move?: Matrix4) => {
      const sleeves = new Flesh(), hands = new Flesh(), turned = (q: ArmPose): ArmPose => (move ? { ...q, wrist: v.set(...q.wrist).applyMatrix4(move).toArray(), fingers: v.set(...q.fingers).transformDirection(move).toArray(), palm: v.set(...q.palm).transformDirection(move).toArray() } : q);
      limbs(sleeves, hands, build, 1, turned(p.l)); limbs(sleeves, hands, build, -1, turned(p.r));
      const at = { x: lean, y: LIFT }; a.add(coat, sleeves.geometry(), at).add(skin, hands.geometry(), at);
    };
    /** something in the hands, placed like them */
    const thing = (mat: Material, g: BufferGeometry, p: Placement = {}, move?: Matrix4) => { g.applyMatrix4(matrix(p)); if (move) g.applyMatrix4(move); a.add(mat, g, { x: lean, y: LIFT }); };
    if (e.kind === 'photo' || e.kind === 'check') {
      const m = e.kind === 'check' ? new Matrix4().makeTranslation(0.01, 1.2, 0.3).multiply(new Matrix4().makeRotationX(0.62)).multiply(new Matrix4().makeTranslation(0, -1.62, -0.17)) : undefined;
      pose(POSES.shoot, m);
      thing(gear, new BoxGeometry(0.142, 0.096, 0.046), { y: 1.622, z: 0.158 }, m); thing(gear, new BoxGeometry(0.032, 0.088, 0.03), { x: -0.056, y: 1.618, z: 0.19 }, m);
      thing(gear, new CylinderGeometry(0.047, 0.04, 0.15, 10).rotateX(Math.PI / 2), { y: 1.622, z: 0.255 }, m); thing(gear, new BoxGeometry(0.06, 0.05, 0.05), { y: 1.692, z: 0.158 }, m);
    } else if (e.kind === 'watch') pose(POSES[rng.pick(['hang', 'clasp', 'crossed', 'waist'] as const)]);
    else {
      // the pad lies in the left hand, microphone or pen in the right one, all measured in the millimetres of the hand
      const both = e.kind === 'ask' ? POSES.ask : POSES.write, left = inHand(both.l, build.hand), right = inHand(both.r, build.hand);
      pose(both); thing(hairs[2], new BoxGeometry(100, 9, 148), { x: 93, y: -27, z: 8 }, left);
      if (e.kind === 'ask') { thing(gear, new CylinderGeometry(14, 18, 200, 7).rotateX(Math.PI / 2), { x: 90, y: -31, z: -20 }, right); thing(gear, new SphereGeometry(36, 7, 5), { x: 90, y: -31, z: -134 }, right); }
      else thing(gear, new CylinderGeometry(4, 3, 140, 5), { x: 96.5, y: -52.3, z: -28.4, rx: -0.24, rz: 0.13 }, right);
    }
    a.tag(phase).stamp(b, { x: e.x, y: e.y, z: e.z, ry: e.ry, s: e.s }).dispose();
  }
  return { update: (t, x) => { uT.value = t; uE.value = x; } };
}
