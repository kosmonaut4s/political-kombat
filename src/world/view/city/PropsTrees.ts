import {
  AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, Mesh, NoColorSpace, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, type Texture, Vector3, WebGLRenderTarget,
} from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { Rng } from '@/utils/random';
import { copies } from './PropsNear';
import { GLOW_GLSL, type Shared } from './shared';

/** What the shaders of this layer share: where the player is, and whether this is the mirror image, in which even near trees are flat pictures. */
export interface Own { uAt: { value: { x: number; y: number } }; uMirror: { value: number } }
export const fog = () => ({ fogColor: { value: new Color() }, fogDensity: { value: 0 } });

/** Light of the night on something dull: the sky, the moon and what the lamps and the neon throw up from the ground. The numbers are those of the lights in CityView. */
export const DUSK_GLSL = /* glsl */`
vec3 dusk( vec3 n, vec3 g, float h, float ao ) {
  vec3 sky = mix( vec3( 0.144, 0.058, 0.188 ), vec3( 0.292, 0.371, 0.791 ), n.y * 0.5 + 0.5 ) * 2.1;
  vec3 moon = vec3( 0.397, 0.503, 1.0 ) * 1.7 * max( 0.0, dot( n, vec3( -0.465, 0.788, 0.404 ) ) * 0.72 + 0.28 );
  return ( ( sky + moon ) * ( 0.3 + 0.7 * ao ) + g * ( 2.3 - 1.3 * n.y ) * ( 0.35 + 0.65 * ao ) / ( 1.0 + h * h * 0.022 ) ) * 0.318;
}`;
/** A tree is stored in a space of its own: the crown reaches from -1 to 1 and from 0 to 1 in height, the trunk below it from -1 to 0. This gives it its real size and one of four forms. */
const TREE_GLSL = /* glsl */`
attribute vec4 aAt, aBy;
uniform vec2 uAt; uniform float uTime;
vec3 turned( vec3 v ) { float c = cos( aAt.w ), s = sin( aAt.w ); return vec3( v.x * c + v.z * s, v.y, v.z * c - v.x * s ); }
float bare() { return max( aBy.x * ( aBy.z < 1.5 ? 0.3 : 0.14 ), min( 2.3, aBy.x * 0.5 ) ); }
vec3 grown( vec3 u ) {
  float b = bare(), y = clamp( u.y, 0.0, 1.0 ), s = aBy.z;
  float w = s < 0.5 ? 1.0 : s < 1.5 ? 1.16 - 0.4 * y : s < 2.5 ? 0.9 - 0.3 * y : min( 2.0, ( 1.05 - y ) / ( 0.16 + 2.0 * sqrt( y * ( 1.0 - y ) ) ) );
  u += y * vec3( 0.2, 0.09, 0.2 ) * sin( aAt.w * vec3( 7.0, 3.0, 5.0 ) + u.yzx * vec3( 4.0, 3.1, 3.6 ) );
  vec3 p = turned( vec3( u.x * aBy.y * w, 0.0, u.z * aBy.y * w ) );
  p.y = u.y < 0.0 ? ( 1.0 + u.y ) * b : b + u.y * ( aBy.x - b );
  p.xz += smoothstep( 2.0, 18.0, p.y ) * 0.2 * vec2( sin( uTime * 0.9 + aAt.x * 0.11 + p.y * 0.2 ), cos( uTime * 0.73 + aAt.z * 0.13 ) );
  return p;
}
vec3 tint() { return aBy.w < 0.5 ? vec3( 0.0 ) : aBy.w < 1.5 ? vec3( 1.5, 0.72, 0.2 ) : aBy.w < 2.5 ? vec3( 0.1, 0.9, 1.3 ) : aBy.w < 3.5 ? vec3( 0.2, 1.3, 2.6 ) : aBy.w < 4.5 ? vec3( 1.5, 0.4, 4.2 ) : vec3( 2.5, 0.22, 2.1 ); }
/** Light of a lamp at the foot of the tree, or of the chain in it. */
vec3 accent( float h, vec3 n ) {
  float b = bare(), up = exp( - max( 0.0, h - b * 0.6 ) / ( 0.42 * ( aBy.x - b ) ) ) * ( 0.62 - 0.38 * n.y );
  return tint() * up * ( aBy.w > 2.5 ? 0.55 + 0.6 * dot( n, turned( vec3( 0.0, 0.0, 1.0 ) ) ) : 1.0 );
}`;
/** `murk` is what the air between the leaves takes from the glowing sky: without it a wood at night is a black wall. */
const LEAF_GLSL = 'const vec3 murk = vec3( 0.006, 0.0105, 0.025 ); vec3 leaf( float bright, float hue ) { return mix( vec3( 0.024, 0.052, 0.05 ), vec3( 0.105, 0.145, 0.078 ), bright ) * mix( vec3( 0.82, 1.0, 1.15 ), vec3( 1.35, 0.98, 0.72 ), hue ); }';

/** Leaves on their twigs: red is where there are some, green how bright and blue how yellow. The last of the four pictures has needles. */
function foliage(d: Disposer, size: number): Texture {
  const t = canvasTexture(d, size, size, (c, w) => {
    const rng = new Rng(12), s = w / 2;
    c.fillStyle = 'rgb(0,110,120)'; c.fillRect(0, 0, w, w); c.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      c.save(); c.translate((k % 2) * s, Math.floor(k / 2) * s); c.beginPath(); c.rect(1, 1, s - 2, s - 2); c.clip(); c.scale(s, s);
      const twigs = k === 3 ? 26 : 17;
      for (let i = 0; i < twigs; i++) {
        const a = (i / twigs) * 6.28 + rng.next() * 0.6, long = 0.24 + rng.next() * 0.22, x = 0.5 + Math.cos(a) * 0.06, y = 0.5 + Math.sin(a) * 0.06, bend = (rng.next() - 0.5) * 0.9;
        const at = (u: number): [number, number, number] => [x + Math.cos(a + bend * u) * long * u, y + Math.sin(a + bend * u) * long * u, a + bend * u];
        c.strokeStyle = 'rgb(255,26,90)'; c.lineWidth = 0.007; c.beginPath(); c.moveTo(x, y); for (let u = 0.2; u <= 1; u += 0.2) { const p = at(u); c.lineTo(p[0], p[1]); } c.stroke();
        if (k === 3) { for (let u = 0.1; u < 1; u += 0.035) for (const e of [-1, 1]) { const [px, py, pa] = at(u), n = pa + e * 0.75; c.strokeStyle = `rgb(255,${Math.round(60 + rng.next() * 150)},70)`; c.lineWidth = 0.008; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(n) * 0.07, py + Math.sin(n) * 0.07); c.stroke(); } continue; }
        for (let u = 0.14; u <= 1.01; u += 0.095) for (const e of u > 0.95 ? [0] : [-1, 1]) {
          const [px, py, pa] = at(u), l = 0.034 + rng.next() * 0.026, g = Math.round(50 + rng.next() * 190);
          c.save(); c.translate(px, py); c.rotate(pa + e * (0.75 + rng.next() * 0.5)); c.fillStyle = `rgb(255,${g},${Math.round(40 + rng.next() * 170)})`;
          c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(l * 0.1, -l * 0.62, l * 0.75, -l * 0.5, l * 1.25, 0); c.bezierCurveTo(l * 0.75, l * 0.5, l * 0.1, l * 0.62, 0, 0); c.fill();
          c.strokeStyle = `rgb(255,${Math.round(g * 0.6)},120)`; c.lineWidth = 0.003; c.beginPath(); c.moveTo(0, 0); c.lineTo(l * 1.1, 0); c.stroke(); c.restore();
        }
      }
      c.restore();
    }
  });
  t.colorSpace = NoColorSpace;
  return t;
}

/** The clumps a crown is made of; the big branches lead to them. */
const CLUMPS: readonly Vector3[] = (() => {
  const rng = new Rng(4), list = [new Vector3(0.05, 0.6, -0.04), new Vector3(-0.1, 0.05, 0.12)], n = 13;
  for (let i = 0; i < n; i++) { const y = 0.78 - (1.5 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.4 + rng.next() * 0.5, k = 0.54 + rng.next() * 0.2; list.push(new Vector3(Math.cos(a) * r * k, y * k * 1.06, Math.sin(a) * r * k)); }
  return list;
})();
/** The space of the crown is a ball here and gets its height between 0 and 1 at the end. */
const up = (v: Vector3): [number, number, number] => [v.x, Math.max(0.01, (v.y + 0.84) / 1.84), v.z];

/** The first `count` of `all` cards with leaves. A tree that is farther away does with fewer but larger ones, so the order goes round the clumps. */
function leaves(all: number, count: number): BufferGeometry {
  const at = new Float32Array(count * 12), normal = new Float32Array(count * 12), edge = new Float32Array(count * 12), uv = new Float32Array(count * 8), rank = new Float32Array(count * 8), index = new Uint16Array(count * 6);
  const rng = new Rng(77), out = new Vector3(), p = new Vector3(), n = new Vector3(), a = new Vector3(), b = new Vector3(), e = new Vector3(), dir = () => { const y = rng.range(-1, 1), t = rng.next() * 6.283, r = Math.sqrt(1 - y * y); return e.set(Math.cos(t) * r, y, Math.sin(t) * r); };
  for (let i = 0; i < count; i++) {
    const c = CLUMPS[i % CLUMPS.length];
    out.copy(dir()).addScaledVector(n.copy(c).normalize(), 0.55).normalize(); p.copy(c).addScaledVector(out, 0.2 + rng.next() * 0.16);
    const deep = p.length(), light = Math.min(1, 0.22 + 0.9 * Math.max(0, deep - 0.3)) * (0.74 + 0.26 * out.y);
    n.copy(out).multiplyScalar(0.62).addScaledVector(p, 0.6 / (deep || 1)).normalize();
    a.copy(dir()).cross(out).normalize(); b.copy(out).addScaledVector(dir(), 0.7).normalize().cross(a).normalize(); a.copy(b).cross(out).normalize();
    const tile = rng.int(3), big = 0.8 + rng.next() * 0.45, place = up(p);
    for (let k = 0; k < 4; k++) {
      const sx = k % 2 ? 1 : -1, sy = k < 2 ? -1 : 1, v = i * 4 + k;
      at.set(place, v * 3); n.toArray(normal, v * 3); e.set(0, 0, 0).addScaledVector(a, sx * big).addScaledVector(b, sy * big).toArray(edge, v * 3);
      uv.set([((tile % 2) + (sx + 1) / 2) / 2, (1 - Math.floor(tile / 2) + (sy + 1) / 2) / 2], v * 2); rank.set([i / all, light], v * 2);
    }
    index.set([0, 1, 2, 2, 1, 3].map((k) => i * 4 + k), i * 6);
  }
  const g = new BufferGeometry();
  for (const [name, list, size] of [['position', at, 3], ['normal', normal, 3], ['aEdge', edge, 3], ['uv', uv, 2], ['aRank', rank, 2]] as const) g.setAttribute(name, new Float32BufferAttribute(list, size));
  g.setIndex(Array.from(index));
  return g;
}

/** Trunk and branches: rings around a line. The line is in the space of the tree, the thickness in parts of that of the trunk. */
function wood(sides: number): BufferGeometry {
  const at: number[] = [], normal: number[] = [], thick: number[] = [], uv: number[] = [], index: number[] = [], t = new Vector3(), a = new Vector3(), b = new Vector3();
  const limb = (line: [Vector3, number][], around: number) => {
    const first = at.length / 3;
    line.forEach(([p, r], i) => {
      t.copy(line[Math.min(i + 1, line.length - 1)][0]).sub(line[Math.max(i - 1, 0)][0]).normalize(); a.set(1, 0, 0.3).cross(t).normalize(); b.copy(t).cross(a);
      for (let k = 0; k <= around; k++) { const w = (k / around) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w); at.push(p.x, p.y, p.z); normal.push(a.x * c + b.x * s, a.y * c + b.y * s, a.z * c + b.z * s); thick.push(r); uv.push(k / around, i); }
    });
    for (let i = 0; i < line.length - 1; i++) for (let k = 0; k < around; k++) { const q = first + i * (around + 1) + k, o = q + around + 1; index.push(q, q + 1, o, o, q + 1, o + 1); }
  };
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
  limb([[v(0, -1.06, 0), 1.75], [v(0, -0.93, 0), 1.12], [v(0.015, -0.5, 0.01), 0.92], [v(-0.01, 0, 0.02), 0.8], [v(0.03, 0.3, -0.02), 0.52], [v(0.02, 0.68, 0), 0.2]], sides);
  CLUMPS.slice(2).forEach((c, i) => {
    if (sides < 6 && i % 2) return;
    const end = up(c.clone().multiplyScalar(0.92)), from = Math.max(-0.04, end[1] - 0.34);
    limb([[v(0, from, 0), 0.46], [v(end[0] * 0.5, from + (end[1] - from) * 0.42, end[2] * 0.5), 0.3], [v(...end), 0.1]], sides < 6 ? 3 : 4);
    if (sides > 5) for (const e of [-1, 1]) limb([[v(end[0] * (0.62 + e * 0.12), from + (end[1] - from) * (0.6 + e * 0.12), end[2] * (0.62 + e * 0.12)), 0.17], [v(end[0] + e * end[2] * 0.42, Math.min(0.97, end[1] + 0.05 + e * 0.05), end[2] - e * end[0] * 0.42), 0.05]], 3);
  });
  const g = new BufferGeometry();
  for (const [name, list, size] of [['position', at, 3], ['normal', normal, 3], ['aThick', thick, 1], ['uv', uv, 2]] as const) g.setAttribute(name, new Float32BufferAttribute(list, size));
  g.setIndex(index);
  return g;
}

/** Small lamps that are wound round the trunk and hang in the crown. */
function chain(count: number): BufferGeometry {
  const at: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [], rng = new Rng(21), p = new Vector3();
  for (let i = 0; i < count; i++) {
    const own = i / count, on = own < 0.26, w = i * 0.62;
    if (on) p.set(0, -0.86 + (own / 0.26) * 0.98, 0); else { const c = CLUMPS[2 + rng.int(CLUMPS.length - 2)]; p.set(...up(p.copy(c).multiplyScalar(0.98 + rng.next() * 0.34).add(new Vector3(rng.range(-0.2, 0.2), rng.range(-0.34, 0.08), rng.range(-0.2, 0.2))))); }
    for (let k = 0; k < 4; k++) { at.push(p.x, p.y, p.z); normal.push(on ? Math.cos(w) : 0, own, on ? Math.sin(w) : 0); uv.push(k % 2 ? 1 : -1, k < 2 ? -1 : 1); }
    index.push(...[0, 1, 2, 2, 1, 3].map((k) => i * 4 + k));
  }
  const g = new BufferGeometry();
  for (const [name, list, size] of [['position', at, 3], ['normal', normal, 3], ['uv', uv, 2]] as const) g.setAttribute(name, new Float32BufferAttribute(list, size));
  g.setIndex(index);
  return g;
}

export interface Trees { near: BufferGeometry; middle: BufferGeometry; wood: BufferGeometry; chain: BufferGeometry; far: BufferGeometry; leaf: ShaderMaterial; bark: ShaderMaterial; lamp: ShaderMaterial; pool: ShaderMaterial; picture: ShaderMaterial; leafShade: ShaderMaterial; barkShade: ShaderMaterial }
/** Half the width of the picture of a tree in crowns, and its height in trees. */
const FRAME = 1.4, TALL = 1.1;

/** `close` and `reach` are the metres up to which a tree has all of its leaves, and any at all. */
export function makeTrees(d: Disposer, s: Shared, own: Own, close: number, reach: number): Trees {
  const { q } = s, all = Math.round(640 * q.density), few = Math.round(230 * q.density), smooth = q.msaa > 0, common = { uTime: s.uniforms.uTime, uGlow: s.uniforms.uGlow, uAt: own.uAt }, tLeaf = { value: foliage(d, q.texture / 2) };
  const define = { CLOSE: close.toFixed(1), REACH: reach.toFixed(1), SWAP: (reach * 0.84).toFixed(1), FEW: (few / all).toFixed(4), GROW: Math.pow(all / few, 0.42).toFixed(3), CARD: (0.235 * Math.pow(440 / all, 0.42)).toFixed(4), ...(smooth ? { SMOOTH: 1 } : {}) };
  const leafVertex = /* glsl */`
    attribute vec3 aEdge; attribute vec2 aRank; varying vec2 vUv; varying vec3 vLight, vN, vEye; varying float vAo, vHue;
    ${TREE_GLSL} ${GLOW_GLSL} ${DUSK_GLSL}
    #include <fog_pars_vertex>
    void main() {
      #ifdef PORTRAIT
      float d = 0.0, gone = 0.0;
      #else
      float d = distance( aAt.xz, uAt ), gone = smoothstep( SWAP, REACH, d );
      #endif
      float far = smoothstep( CLOSE * 0.62, CLOSE, d ), size = CARD * pow( max( aBy.y * aBy.y * aBy.x, 0.0 ), 0.3333 ) * mix( 1.0, GROW, far ) * clamp( ( mix( 1.1, FEW, far ) * ( 1.0 - gone ) - aRank.x ) * 12.0, 0.0, 1.0 );
      // the last leaves draw back into the picture that takes over from them
      vec3 p = grown( mix( position, vec3( 0.0, 0.45, 0.0 ), gone * 0.5 ) ), n = turned( normal ), e = turned( aEdge );
      e += cross( e, n ) * 0.12 * sin( uTime * 1.7 + position.x * 20.0 + aAt.z ) + n * 0.1 * sin( uTime * 2.3 + position.z * 17.0 + aAt.x );
      vec3 at = aAt.xyz + p;
      vec3 eye = cameraPosition - ( modelMatrix * vec4( at, 1.0 ) ).xyz;
      size *= smoothstep( 0.7, 2.4, length( eye ) );
      at += e * size;
      vUv = aBy.z > 2.5 ? mod( uv, 0.5 ) + vec2( 0.5, 0.0 ) : uv; vN = n; vAo = aRank.y; vHue = fract( aAt.w * 5.3 ) - 0.5;
      #if !defined( SHADE ) && !defined( PORTRAIT )
      vEye = eye - e * size;
      vLight = dusk( n, glowAt( at.xz + n.xz * 1.5 ), p.y, aRank.y ) + accent( p.y, n ) * ( 0.25 + 0.75 * aRank.y ) + vec3( 0.1, 0.06, 0.26 ) * pow( max( 0.0, 1.0 - abs( dot( n, normalize( eye ) ) ) ), 3.0 );
      #endif
      vec4 mvPosition = modelViewMatrix * vec4( at, 1.0 ); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`, leafFragment = /* glsl */`
    uniform sampler2D tLeaf; varying vec2 vUv; varying vec3 vLight, vN, vEye; varying float vAo, vHue;
    ${LEAF_GLSL}
    #include <fog_pars_fragment>
    void main() {
      vec4 t = texture2D( tLeaf, vUv ); float a = t.r;
      #if !defined( SHADE ) && !defined( PORTRAIT )
      // a card that is seen from its edge would be a line
      a *= smoothstep( 0.05, 0.3, abs( dot( normalize( cross( dFdx( vEye ), dFdy( vEye ) ) ), normalize( vEye ) ) ) );
      #endif
      #ifdef SMOOTH
      a = ( a - 0.42 ) / max( fwidth( a ), 0.01 ) + 0.5; if ( a < 0.05 ) discard;
      #else
      if ( a < 0.42 ) discard; a = 1.0;
      #endif
      #if defined( SHADE )
      gl_FragColor = vec4( 1.0 );
      #elif defined( PORTRAIT )
      gl_FragColor = vec4( vN.xy * 0.5 + 0.5, vAo * ( 0.45 + 0.55 * t.g ), 1.0 );
      #else
      gl_FragColor = vec4( leaf( t.g, t.b + vHue ) * vLight + murk * ( 0.4 + t.g ), clamp( a, 0.0, 1.0 ) );
      #include <fog_fragment>
      #endif
    }`;
  const barkVertex = /* glsl */`
    attribute float aThick; varying vec2 vUv; varying vec3 vN, vLit; varying vec4 vAt;
    ${TREE_GLSL} ${GLOW_GLSL}
    #include <fog_pars_vertex>
    void main() {
      vec3 p = grown( position ), n = turned( normal ); p += n * aThick * ( 0.07 + 0.0105 * aBy.x );
      #ifdef PORTRAIT
      p.y = max( p.y, 0.05 ); // the roots would reach into the picture below
      #endif
      vUv = uv; vN = n; vAt = vec4( aAt.xyz + p, p.y ); vLit = glowAt( vAt.xz + n.xz * 1.5 ) + accent( p.y, n - vec3( 0.0, 0.6, 0.0 ) ) * 0.8;
      vec4 mvPosition = modelViewMatrix * vec4( vAt.xyz, 1.0 ); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`, barkFragment = /* glsl */`
    varying vec2 vUv; varying vec3 vN, vLit; varying vec4 vAt;
    ${DUSK_GLSL} ${LEAF_GLSL}
    #include <fog_pars_fragment>
    void main() {
      vec3 n = normalize( vN );
      #if defined( SHADE )
      gl_FragColor = vec4( 1.0 );
      #elif defined( PORTRAIT )
      gl_FragColor = vec4( n.xy * 0.5 + 0.5, 0.16, 1.0 );
      #else
      // long plates with cracks between them
      float w = vUv.x * 75.4 + sin( vAt.w * 6.0 + vUv.x * 25.1 ) * 1.6 + sin( vAt.w * 17.0 ) * 0.5, r = smoothstep( 0.0, 0.8, abs( sin( w * 0.5 ) ) ) * ( 0.75 + 0.25 * sin( vAt.w * 9.0 + floor( w / 6.2832 ) * 2.4 ) );
      r = mix( r, 0.55, smoothstep( 0.7, 2.2, fwidth( w ) ) );
      gl_FragColor = vec4( mix( vec3( 0.03, 0.025, 0.026 ), vec3( 0.085, 0.07, 0.06 ), r ) * dusk( n, vLit, vAt.w, 0.55 + 0.45 * r ) + murk * ( 0.25 + 0.5 * r ), 1.0 );
      #include <fog_fragment>
      #endif
    }`;
  const make = (vertexShader: string, fragmentShader: string, defines: Record<string, string | number>, more = {}) => d.add(new ShaderMaterial({ vertexShader, fragmentShader, defines: { ...define, ...defines }, uniforms: { ...common, ...fog(), tLeaf, ...more }, fog: !defines.SHADE && !defines.PORTRAIT, side: DoubleSide, alphaToCoverage: smooth && !defines.SHADE && !defines.PORTRAIT }));
  const leaf = make(leafVertex, leafFragment, {}), bark = make(barkVertex, barkFragment, {});
  bark.alphaToCoverage = false;

  const tNear = leaves(all, all), tWood = wood(q.density > 0.5 ? 7 : 5), far = new PlaneGeometry(2, 1).translate(0, 0.5, 0);
  const tTree = { value: portraits(d, s, tNear, tWood, make(leafVertex, leafFragment, { PORTRAIT: 1 }), make(barkVertex, barkFragment, { PORTRAIT: 1 })) };
  const picture = make(/* glsl */`
    uniform float uMirror; varying vec2 vUv; varying vec3 vRight, vTo, vGlow, vUp; varying float vH, vHue;
    ${TREE_GLSL} ${GLOW_GLSL}
    #include <fog_pars_vertex>
    void main() {
      float d = distance( aAt.xz, uAt ), flip = fract( aAt.w * 3.7 ) > 0.5 ? 1.0 : -1.0;
      vec2 to = normalize( cameraPosition.xz - aAt.xz ); vTo = vec3( to.x, 0.0, to.y ); vRight = vec3( to.y, 0.0, -to.x );
      // the cards of a slender tree are wide for it
      float wide = aBy.y * ( 0.95 + CARD * GROW * pow( max( aBy.x / aBy.y, 0.0 ), 0.3333 ) ) / ( 0.95 + CARD * 1.494 );
      vec3 p = vRight * position.x * wide * ${FRAME.toFixed(2)}; p.y = position.y * aBy.x * ${TALL.toFixed(2)};
      vH = p.y; vHue = fract( aAt.w * 5.3 ) - 0.5; vGlow = glowAt( aAt.xz + p.xz + vTo.xz * 2.0 ); vUp = accent( p.y, vTo * 0.6 + vRight * position.x * 0.6 - vec3( 0.0, 0.2, 0.0 ) );
      p += vRight * 0.18 * smoothstep( 2.0, 18.0, p.y ) * sin( uTime * 0.9 + aAt.x * 0.11 );
      vUv = vec2( ( aBy.z + position.x * flip * 0.5 + 0.5 ) / 4.0, ( position.y + ( fract( aAt.w * 1.9 ) > 0.5 ? 1.0 : 0.0 ) ) / 2.0 ); vRight *= flip;
      vec4 mvPosition = modelViewMatrix * vec4( aAt.xyz + p, 1.0 ); gl_Position = projectionMatrix * mvPosition;
      // it is there before the last leaves in front of it are gone
      if ( uMirror < 0.5 && d < SWAP ) gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 );
      #include <fog_vertex>
    }`, /* glsl */`
    uniform sampler2D tTree; varying vec2 vUv; varying vec3 vRight, vTo, vGlow, vUp; varying float vH, vHue;
    ${DUSK_GLSL} ${LEAF_GLSL}
    #include <fog_pars_fragment>
    void main() {
      vec4 t = texture2D( tTree, vUv ); float a = t.a;
      #ifdef SMOOTH
      a = ( a - 0.4 ) / max( fwidth( a ), 0.01 ) + 0.5; if ( a < 0.05 ) discard;
      #else
      if ( a < 0.4 ) discard; a = 1.0;
      #endif
      vec2 e = t.xy * 2.0 - 1.0; vec3 n = normalize( vRight * e.x + vec3( 0.0, e.y, 0.0 ) + vTo * sqrt( max( 0.05, 1.0 - dot( e, e ) ) ) );
      float ao = min( 1.0, t.z * 1.32 );
      gl_FragColor = vec4( leaf( 0.3 + 0.4 * t.z, 0.45 + vHue ) * ( dusk( n, vGlow, vH, ao ) + vUp * ( 0.25 + 0.75 * ao ) ) + murk * ( 0.5 + 0.8 * t.z ), clamp( a, 0.0, 1.0 ) );
      #include <fog_fragment>
    }`, {}, { tTree, uMirror: own.uMirror });
  picture.side = DoubleSide;

  const lamp = d.add(new ShaderMaterial({
    uniforms: { ...common, ...fog() }, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: true, defines: define,
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vC;
      ${TREE_GLSL}
      #include <fog_pars_vertex>
      void main() {
        vec3 p = grown( position ); p += turned( vec3( normal.x, 0.0, normal.z ) ) * ( 0.09 + 0.0098 * aBy.x );
        vec4 mvPosition = modelViewMatrix * vec4( aAt.xyz + p, 1.0 );
        float need = - mvPosition.z * 0.0024, size = max( 0.04, need ), own = fract( normal.y * 61.7 + aAt.w );
        mvPosition.xy += uv * size; vUv = uv;
        vC = mix( vec3( 1.0, 0.5, 0.13 ), vec3( 0.06, 0.72, 1.0 ), step( 1.5, aBy.w ) ) * ( 2.1 + 0.9 * sin( uTime * ( 0.6 + own ) + own * 40.0 ) ) * min( 1.0, 0.04 / size + 0.25 );
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying vec3 vC;
      #include <fog_pars_fragment>
      void main() { float r = dot( vUv, vUv ); gl_FragColor = vec4( vC * max( 0.0, exp( - r * 4.0 ) - 0.02 ) * exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ), 1.0 ); }`,
  }));
  // what the lamps at the feet of some trees throw on the grass, a little in front of it because it is not flat
  const pool = d.add(new ShaderMaterial({
    uniforms: { ...common, ...fog() }, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: true, defines: define,
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vC;
      ${TREE_GLSL}
      #include <fog_pars_vertex>
      void main() {
        vUv = position.xy; vC = tint() * 0.12;
        vec4 mvPosition = modelViewMatrix * vec4( aAt.xyz + turned( vec3( 0.0, 0.0, 0.5 ) ) + vec3( position.x * 4.2, 0.08, position.y * 4.2 ), 1.0 );
        mvPosition.xyz *= 0.985; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying vec3 vC;
      #include <fog_pars_fragment>
      void main() { float r = 1.0 - min( 1.0, length( vUv ) ); gl_FragColor = vec4( vC * r * r * ( 0.5 + 2.0 * r * r * r ) * exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ), 1.0 ); }`,
  }));
  pool.side = DoubleSide;
  return { near: tNear, middle: leaves(all, few), wood: tWood, chain: chain(q.density > 0.5 ? 150 : 56), far, leaf, bark, lamp, pool, picture, leafShade: make(leafVertex, leafFragment, { SHADE: 1 }), barkShade: make(barkVertex, barkFragment, { SHADE: 1 }) };
}

/** Takes a picture of every form of tree, twice: which way its leaves look in red and green, how much light gets to them in blue. */
function portraits(d: Disposer, s: Shared, leaf: BufferGeometry, trunk: BufferGeometry, leafMat: ShaderMaterial, barkMat: ShaderMaterial): Texture {
  const { gl } = s.gr, size = s.q.density > 0.5 ? 1024 : 512, H = 12, R = 3.6, w = 2 * R * FRAME, h = H * TALL, scene = new Scene(), old = gl.getRenderTarget(), color = gl.getClearColor(new Color()), alpha = gl.getClearAlpha();
  const list = new Float32Array(Array.from({ length: 8 }, (_, i) => [(i % 4) * w, i < 4 ? 0 : h, 0, i < 4 ? 0.4 : 2.9, H, R, i % 4, 0]).flat()), shapes = [copies(leaf, list).geometry, copies(trunk, list).geometry];
  shapes.forEach((g, i) => { const m = new Mesh(g, i ? barkMat : leafMat); m.frustumCulled = false; scene.add(m); });
  const lens = new OrthographicCamera(-w / 2, 3.5 * w, 2 * h, 0, 0.1, 60); lens.position.z = 30;
  const target = d.add(new WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, samples: 4 }));
  target.texture.anisotropy = 4;
  gl.setRenderTarget(target); gl.setClearColor(new Color(0.5, 0.6, 0.35), 0); gl.clear(); gl.render(scene, lens);
  gl.setRenderTarget(old); gl.setClearColor(color, alpha);
  for (const g of shapes) g.dispose();
  return target.texture;
}
