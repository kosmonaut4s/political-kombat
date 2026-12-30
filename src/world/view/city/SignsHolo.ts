import { LIFE_GLSL } from './LifeField';
import { AdditiveBlending, BufferAttribute, BufferGeometry, CircleGeometry, CylinderGeometry, DoubleSide, DynamicDrawUsage, FrontSide, InstancedMesh, type IUniform, type Object3D, ShaderMaterial, TorusGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** x, y, z of both ends of a limb and its thickness there. Negative: it is cut out. */
type Limb = readonly [number, number, number, number, number, number, number, number];
const both = (...l: Limb[]): Limb[] => l.flatMap((v): Limb[] => [v, [-v[0], v[1], v[2], -v[3], v[4], v[5], v[6], v[7]]]);

/** The figures, two metres high, looking along z. */
const BEAR: Limb[] = [
  [0, -0.42, 0, 0, 0.12, 0, 0.36, 0.29], [0, 0.12, 0, 0, 0.36, 0.02, 0.27, 0.2], [0, 0.62, 0.03, 0, 0.64, 0.08, 0.22, 0.21], [0, 0.56, 0.2, 0, 0.54, 0.37, 0.115, 0.075], [0, -0.5, -0.34, 0, -0.46, -0.42, 0.08, 0.07],
  ...both([0.16, 0.8, 0.02, 0.18, 0.84, 0.02, 0.075, 0.07], [0.24, 0.26, 0.03, 0.5, 0.34, 0.16, 0.13, 0.105], [0.5, 0.34, 0.16, 0.52, 0.68, 0.28, 0.1, 0.09], [0.52, 0.72, 0.29, 0.53, 0.78, 0.31, 0.1, 0.085], [0.2, -0.5, 0.02, 0.27, -0.86, 0.04, 0.19, 0.14], [0.27, -0.9, 0.06, 0.29, -0.91, 0.26, 0.11, 0.09]),
];
const CLERK: Limb[] = [
  [0, 0.36, 0.05, 0, 0.42, 0.05, 0.15, 0.19], [0, 0.5, 0, 0, 0.64, -0.01, 0.22, 0.235], [0, 0.04, -0.03, 0, 0.32, 0, 0.12, 0.105], [0, 0.53, 0.22, 0, 0.43, 0.29, 0.03, 0.042], [0, -0.24, 0, 0, -0.92, 0, 0.27, 0.3],
  // hair with a parting, tie with a knot
  [-0.13, 0.82, 0.06, 0.12, 0.86, 0.03, 0.09, 0.13], [0.16, 0.8, 0.02, 0.2, 0.62, -0.06, 0.1, 0.07], [-0.17, 0.78, 0, -0.2, 0.62, -0.06, 0.09, 0.07], [0, -0.04, 0.2, 0, -0.05, 0.21, 0.06, 0.05], [0, -0.1, 0.25, 0, -0.6, 0.33, 0.035, 0.08],
  ...both([0.06, -0.06, -0.02, 0.46, -0.15, -0.02, 0.17, 0.17], [0.16, -0.3, 0.02, 0.14, -0.9, 0.04, 0.25, 0.27], [0.54, -0.2, -0.01, 0.64, -0.6, 0.04, 0.15, 0.125], [0.64, -0.62, 0.05, 0.2, -0.78, 0.42, 0.115, 0.085], [0.15, -0.8, 0.45, 0.06, -0.76, 0.5, 0.085, 0.07], [0.235, 0.52, 0, 0.245, 0.45, 0, 0.05, 0.04]),
];
/** What is too thin for the net: his glasses. */
const glasses = () => mergeGeometries([-0.1, 0.1].map((x) => new TorusGeometry(0.083, 0.013, 5, 20).translate(x, 0.555, 0.262)).concat(new TorusGeometry(0.03, 0.011, 4, 8, Math.PI).translate(0, 0.565, 0.27) as TorusGeometry));
/** Currywurst: the net holds the sauce, with what runs down on both sides, and the little fork that stands in it. */
const WURST: Limb[] = [
  [-0.46, 0.2, 0, -0.1, 0.29, 0.06, 0.1, 0.14], [-0.1, 0.29, 0.06, 0.16, 0.27, -0.05, 0.14, 0.13], [0.16, 0.27, -0.05, 0.48, 0.2, 0.03, 0.13, 0.1],
  [-0.34, 0.2, 0.2, -0.35, 0.06, 0.35, 0.1, 0.07], [0.02, 0.22, 0.2, 0.02, -0.06, 0.38, 0.12, 0.08], [0.3, 0.2, 0.2, 0.3, 0.1, 0.33, 0.1, 0.06], [-0.2, 0.2, -0.2, -0.2, -0.02, -0.37, 0.11, 0.08], [0.16, 0.2, -0.2, 0.16, 0.08, -0.35, 0.1, 0.07],
  [0.37, 0.72, 0, 0.5, 1.05, 0, 0.035, 0.06], [0.2, 0.69, 0, 0.5, 0.6, 0, 0.045, 0.045], [0.2, 0.69, 0, 0.04, 0.2, 0, 0.042, 0.03], [0.5, 0.6, 0, 0.34, 0.12, 0, 0.042, 0.03],
];
/** Its slices, and the tray of cardboard they lie in, seen from both sides. */
const meal = () => {
  const wall = new CylinderGeometry(0.88, 0.7, 0.5, 4, 1, true, Math.PI / 4).scale(1.02, 1, 0.8).translate(0, -0.45, 0);
  const all = mergeGeometries([wall, wall.clone().scale(1, 1, -1), new CircleGeometry(0.7, 4, Math.PI / 4).scale(1.02, 0.8, 1).rotateX(Math.PI / 2).translate(0, -0.7, 0), ...Array.from({ length: 4 }, (_, i) => new CylinderGeometry(0.35, 0.35, 0.2, 20).rotateZ(Math.PI / 2 - 0.2).rotateY(0.45).translate(-0.44 + i * 0.293, -0.12, 0))]), n = all.attributes.normal.array;
  // short normals tell the shader that this is flat: seen from the side a whole face would light up as if it were an edge
  for (let i = 0; i < n.length; i++) n[i] *= 0.4;
  return all;
};
const TOWER: Limb[] = [[0, -1, 0, 0, 0.2, 0, 0.12, 0.05], [0, 0.32, 0, 0, 0.33, 0, 0.19, 0.19], [0, 0.5, 0, 0, 0.62, 0, 0.06, 0.05], [0, 0.6, 0, 0, 1, 0, 0.04, 0.026]];
const SPIT: Limb[] = [
  [0, -0.98, 0, 0, 0.98, 0, 0.035, 0.035], [0, 0.84, 0, 0, 0.86, 0, 0.1, 0.09], ...both([0, -0.92, 0, 0.4, -0.92, 0, 0.05, 0.05]), [0, -0.92, -0.4, 0, -0.92, 0.4, 0.05, 0.05],
  // eight layers of meat, each a ring of lumps around a full middle
  [0, -0.6, 0, 0, 0.62, 0, 0.14, 0.36],
  ...Array.from({ length: 48 }, (_, i): Limb => { const l = Math.floor(i / 6), a = (i % 6) * 1.047 + l * 0.6, r = 0.13 + l * 0.034 + (i % 3) * 0.012, y = -0.6 + l * 0.17; return [Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a + 0.7) * r, y + 0.03, Math.sin(a + 0.7) * r, 0.1 + l * 0.008, 0.09 + l * 0.008]; }),
];

/** A body made of limbs that grow into one another, as a net over the cells its surface runs through ("surface nets"). */
function grow(limbs: readonly Limb[], soft: number, cell: number, thin?: BufferGeometry): BufferGeometry {
  const n = limbs.length, L = new Float32Array(n * 9);
  limbs.forEach(([x, y, z, X, Y, Z, r, R], i) => L.set([x, y, z, X - x, Y - y, Z - z, 1 / Math.max((X - x) ** 2 + (Y - y) ** 2 + (Z - z) ** 2, 1e-9), r, R - r], i * 9));
  const far = (x: number, y: number, z: number) => {
    let d = 9;
    for (let i = 0; i < n * 9; i += 9) {
      const px = x - L[i], py = y - L[i + 1], pz = z - L[i + 2], t = Math.min(1, Math.max(0, (px * L[i + 3] + py * L[i + 4] + pz * L[i + 5]) * L[i + 6])), qx = px - L[i + 3] * t, qy = py - L[i + 4] * t, qz = pz - L[i + 5] * t, r = L[i + 7] + L[i + 8] * t, l = Math.sqrt(qx * qx + qy * qy + qz * qz);
      if (r < 0) { d = Math.max(d, -r - l); continue; }
      const e = l - r, h = Math.max(soft - Math.abs(d - e), 0) / soft; d = Math.min(d, e) - h * h * soft * 0.25;
    }
    return d;
  };
  const lo = [0, 1, 2].map((k) => Math.min(...limbs.flatMap((l) => [l[k] - Math.abs(l[6]), l[k + 3] - Math.abs(l[7])])) - cell * 1.5), size = [0, 1, 2].map((k) => Math.ceil((Math.max(...limbs.flatMap((l) => [l[k] + Math.abs(l[6]), l[k + 3] + Math.abs(l[7])])) + cell * 1.5 - lo[k]) / cell) + 1);
  const [nx, ny, nz] = size, step = [1, nx, nx * ny], field = new Float32Array(nx * ny * nz), id = new Int32Array(field.length).fill(-1), pos: number[] = [], idx: number[] = [];
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let x = 0, d = 0, skip = 0; x < nx; x++, i++) {
    // so far from the surface that the next cells cannot touch it either: they need no number of their own
    if (skip-- <= 0) { d = far(lo[0] + x * cell, lo[1] + j * cell, lo[2] + k * cell); skip = Math.floor((Math.abs(d) * 0.7) / cell) - 1; }
    field[i] = d;
  }
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const at = i + j * nx + k * step[2]; let sx = 0, sy = 0, sz = 0, m = 0;
    for (let axis = 0; axis < 3; axis++) for (let e = 0; e < 4; e++) { // the middle of all places where an edge of the cell goes through the surface
      const o = [0, 0, 0]; o[(axis + 1) % 3] = e & 1; o[(axis + 2) % 3] = e >> 1;
      const p = at + o[0] + o[1] * nx + o[2] * step[2], a = field[p], b = field[p + step[axis]];
      if (a < 0 === b < 0) continue;
      o[axis] = a / (a - b); sx += o[0]; sy += o[1]; sz += o[2]; m++;
    }
    if (m) { id[at] = pos.length / 3; pos.push(lo[0] + (i + sx / m) * cell, lo[1] + (j + sy / m) * cell, lo[2] + (k + sz / m) * cell); }
  }
  for (let at = step[2]; at < field.length; at++) for (let axis = 0; axis < 3; axis++) {
    const a = field[at], b = field[at + step[axis]]; if (b === undefined || a < 0 === b < 0) continue;
    const u = step[(axis + 1) % 3], v = step[(axis + 2) % 3], q = [id[at], id[at - u], id[at - u - v], id[at - v]];
    if (q.some((i) => i === undefined || i < 0)) continue;
    if (a < 0) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  }
  const nor = new Float32Array(pos.length), e = 0.004;
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], gx = far(x + e, y, z) - far(x - e, y, z), gy = far(x, y + e, z) - far(x, y - e, z), gz = far(x, y, z + e) - far(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1;
    nor.set([gx / l, gy / l, gz / l], i);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setIndex(idx);
  if (!thin) return g;
  const all = mergeGeometries([g, thin.deleteAttribute('uv')]); g.dispose(); thin.dispose(); return all;
}

/** Everything around a figure: `aPart` 0 to 3 are rings of writing, 4 the light from the wall, 5 the board with the number, 6 the gleam on the wall, 7 the plate below. */
const ROUND = 44, PART = { light: 4, board: 5, gleam: 6, plate: 7 };
function stage(): BufferGeometry {
  const pos: number[] = [], uv: number[] = [], part: number[] = [], idx: number[] = [];
  const strip = (n: number, id: number, at: (u: number, v: number) => number[]) => {
    const first = pos.length / 3;
    for (let i = 0; i <= n; i++) for (const v of [0, 1]) { pos.push(...at(i / n, v)); uv.push(i / n, v); part.push(id); }
    for (let i = 0; i < n; i++) { const a = first + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  };
  const turn = (u: number, r: number, y: number) => [Math.sin(u * 2 * Math.PI) * r, y, Math.cos(u * 2 * Math.PI) * r];
  for (let j = 0; j < 4; j++) strip(ROUND, j, (u, v) => turn(u, 1, v));
  strip(24, PART.light, (u, v) => turn(u, 1, v));
  for (let k = 0; k < 3; k++) strip(1, PART.board, (u, v) => { const x = (u - 0.5) * 3.4641, a = (k * 2 * Math.PI) / 3; return [x * Math.cos(a) + Math.sin(a), v - 0.5, Math.cos(a) - x * Math.sin(a)]; });
  strip(1, PART.gleam, (u, v) => [u - 0.5, v - 0.5, 0]);
  strip(1, PART.plate, (u, v) => [u * 2 - 1, 0, 1 - v * 2]);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 1)); g.setIndex(idx);
  return g;
}

/** Metres after which a hologram has faded out; it is small by then and mostly behind houses. */
export const SIGHT = 300;
// of the matrix of an instance: middle and turn | radius, height, distance of the wall, kind of figure | hue, seed
const SHARE = /* glsl */`
uniform float uTime, uCalm; uniform vec3 uNeon[ 6 ];
flat varying vec3 vA, vB; varying float vFade; flat varying float vSeed;
float dice( float n ) { return fract( sin( n * 91.345 ) * 47453.5453 ); }
mat3 about( float a ) { float c = cos( a ), s = sin( a ); return mat3( c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c ); }
${LIFE_GLSL}
vec4 stand( vec3 p ) {
  vec4 what = instanceMatrix[ 2 ]; vSeed = what.y;
  vA = uNeon[ int( what.x ) ]; vB = uNeon[ int( what.x ) == 1 ? 0 : 1 ];
  vec4 mv = modelViewMatrix * vec4( instanceMatrix[ 0 ].xyz + about( instanceMatrix[ 0 ].w ) * p, 1.0 );
  // haze swallows light that is only added; now and then the picture stutters; nobody at the memorial sees any of it
  vFade = woken( lifeAt( instanceMatrix[ 0 ].xz ).r, 0.3 + 0.6 * what.y ) * ( 1.0 - uCalm ) * exp( - fogDensity * fogDensity * mv.z * mv.z ) * ( 0.9 + 0.1 * dice( floor( uTime * 24.0 ) + vSeed * 7.0 ) ) * ( 1.0 - 0.6 * step( 0.985, dice( floor( uTime * 9.0 ) + vSeed * 31.0 ) ) ) * ( 1.0 - smoothstep( ${SIGHT - 70}.0, ${SIGHT}.0, length( ( modelViewMatrix * vec4( instanceMatrix[ 0 ].xyz, 1.0 ) ).xyz ) ) );
  return mv;
}`;
const FIGURE_V = /* glsl */`uniform float fogDensity; ${SHARE}
varying vec3 vN, vE, vP;
void main() {
  vec4 size = instanceMatrix[ 1 ]; vP = position;
  mat3 turn = about( uTime * 0.42 + instanceMatrix[ 2 ].y * 6.0 );
  vec3 p = turn * position * size.y * 0.47;
  // slices slip aside for a moment
  float slice = floor( position.y * 9.0 ), slip = step( 0.93, dice( slice + floor( uTime * 7.0 ) * 1.7 ) ) * step( 0.8, dice( floor( uTime * 1.3 ) + instanceMatrix[ 2 ].y * 13.0 ) );
  p.x += slip * ( dice( slice * 3.1 ) - 0.5 ) * size.x * 0.35;
  vec4 mv = stand( p );
  vN = normalMatrix * about( instanceMatrix[ 0 ].w ) * turn * normal; vE = - mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const FIGURE_F = /* glsl */`uniform float uTime; flat varying vec3 vA, vB; varying float vFade; flat varying float vSeed; varying vec3 vN, vE, vP;
void main() {
  vec3 n = normalize( vN ); float edge = 1.0 - abs( dot( n, normalize( vE ) ) ), rim = edge * edge * edge * mix( 0.22, 1.0, smoothstep( 0.45, 0.8, length( vN ) ) );
  // lines of equal height, as a scanner sees them; far away they melt into one tone
  float y = vP.y * 30.0 - uTime * 0.8, wide = fwidth( y ) + 1e-4, lines = mix( 1.0 - smoothstep( 0.32 - wide, 0.32 + wide, abs( fract( y ) - 0.5 ) * 2.0 ), 0.32, smoothstep( 0.35, 0.9, wide ) );
  float sweep = fract( vP.y * 0.5 - uTime * 0.17 + vSeed ); sweep = pow( max( sweep, 0.0 ), 14.0 );
  vec3 c = vA * ( rim * 1.7 + lines * ( 0.16 + 0.5 * edge ) + 0.035 ) + vB * ( pow( max( n.x * 0.8 + n.y * 0.5, 0.0 ), 3.0 ) * 0.6 + sweep * ( 0.3 + lines ) ) + vec3( rim * rim * 0.5 );
  gl_FragColor = vec4( c * vFade * smoothstep( -1.02, -0.6, vP.y ), 1.0 );
}`;
const STAGE_V = /* glsl */`uniform float fogDensity, uRing[ 6 ]; ${SHARE}
attribute float aPart; varying vec2 vUv; flat varying float vPart, vRow; varying vec3 vP;
void main() {
  vec4 size = instanceMatrix[ 1 ]; float kind = size.w, foot = -0.5 * size.y; vec3 p = position; vUv = uv; vPart = aPart; vRow = -1.0;
  bool many = kind == 4.0;
  if ( aPart < 3.5 ) {
    float r = size.x, y = foot, high = r * 0.2;
    if ( many && aPart > 0.0 ) { r *= 1.0 - 0.17 * aPart; y = foot + size.y * ( 0.06 + 0.22 * aPart ); high = r * 0.22; }
    if ( aPart < 0.5 || many ) vRow = uRing[ int( mod( kind + aPart, 6.0 ) ) ];
    else if ( aPart < 1.5 ) { r *= 1.07; y -= high * 0.62; high *= 0.36; }
    else r = 0.0;
    p = vec3( p.x * r, y + p.y * high, p.z * r ); vUv.x += uTime * ( mod( aPart, 2.0 ) < 0.5 ? 0.018 : -0.026 );
  } else if ( aPart == 4.0 ) p = mix( vec3( p.x * 0.12, foot - 1.9, - size.z + 0.35 ), vec3( p.x * size.x * 0.93, foot, p.z * size.x * 0.93 ), p.y );
  else if ( aPart == 5.0 ) { float r = kind == 1.0 ? size.x * 0.5 : 0.0; p = about( uTime * 0.3 ) * vec3( p.x * r, p.y * r * 2.14 + size.y * 0.08, p.z * r ); }
  else if ( aPart == 6.0 ) p = vec3( p.x * size.x * 3.4, p.y * size.y * 1.5, 0.08 - size.z );
  else p = vec3( p.x * size.x, foot, p.z * size.x );
  vP = p; vec4 mv = stand( p );
  gl_Position = projectionMatrix * mv;
}`;
const STAGE_F = /* glsl */`uniform float uTime, uRow; uniform sampler2D uMap; uniform vec4 uPanel, uDigits;
flat varying vec3 vA, vB; varying float vFade; flat varying float vSeed; varying vec2 vUv; flat varying float vPart, vRow; varying vec3 vP;
void main() {
  vec3 c = vec3( 0.0 ); float scan = 0.82 + 0.18 * sin( vP.y * 38.0 - uTime * 5.0 );
  if ( vPart < 3.5 ) {
    float line = 1.0 - smoothstep( 0.03, 0.07, min( vUv.y, 1.0 - vUv.y ) );
    if ( vRow < 0.0 ) c = vB * ( step( 0.72, fract( vUv.x * 60.0 ) ) * step( 0.25, fract( vUv.x * 6.0 ) ) * 0.7 );
    // whoever looks at the inside of a ring sees no letters: they would be the wrong way round
    else if ( gl_FrontFacing ) { float t = texture2D( uMap, vec2( vUv.x, vRow + vUv.y * uRow ) ).r; c = vA * ( smoothstep( 0.25, 0.7, t ) * 1.6 + 0.07 ) + vec3( smoothstep( 0.6, 1.0, t ) * 0.16 ) + vB * line * 0.7; }
    else c = vA * ( 0.05 + 0.16 * step( 0.5, fract( vUv.x * 40.0 ) ) * step( abs( vUv.y - 0.5 ), 0.2 ) ) + vB * line * 0.35;
  } else if ( vPart < 4.5 ) { float ray = 0.55 + 0.45 * sin( vUv.x * 6.2832 * 9.0 + uTime * 0.7 ) * sin( vUv.x * 6.2832 * 5.0 - uTime * 0.43 ); c = mix( vA, vB, 0.35 ) * ( 0.34 * pow( max( 1.0 - vUv.y, 0.0 ), 1.8 ) + 0.035 ) * ray; }
  else if ( vPart < 5.5 ) {
    if ( gl_FrontFacing ) {
      vec3 t = texture2D( uMap, uPanel.xy + vUv * uPanel.zw ).rgb; vec2 d = ( vUv - vec2( 0.05, 0.27 ) ) / vec2( 0.9, 0.49 );
      c = vB * smoothstep( 0.25, 0.7, t.g ) * 1.7 + vA * ( smoothstep( 0.25, 0.7, t.r ) * 1.9 + 0.1 );
      float place = floor( d.x * 5.0 ), number = floor( 20000.0 + vSeed * 60000.0 + uTime * 0.7 ), digit = mod( floor( number / pow( abs( 10.0 ), 4.0 - place ) + 0.0001 ), 10.0 );
      vec2 uv = uDigits.xy + vec2( ( digit + clamp( ( fract( d.x * 5.0 ) - 0.08 ) * 1.02, 0.0, 1.0 ) ) / 10.0, d.y ) * uDigits.zw;
      if ( all( greaterThan( d, vec2( 0.0 ) ) ) && all( lessThan( d, vec2( 1.0 ) ) ) ) { float on = smoothstep( 0.3, 0.7, textureLod( uMap, uv, 0.0 ).r ); c += ( vA * 1.7 + 0.14 ) * on; }
    } else c = vA * 0.05;
    c *= scan;
  } else if ( vPart < 6.5 ) { vec2 q = vUv * 2.0 - 1.0; float g = max( 0.0, 1.0 - dot( q, q ) ); c = vA * g * g * 0.085; }
  else { float r = length( vUv * 2.0 - 1.0 ); c = r > 1.0 ? vec3( 0.0 ) : vA * ( 0.03 + 0.35 * smoothstep( 0.86, 1.0, r ) + 0.3 * ( 1.0 - smoothstep( 0.0, 0.06, abs( fract( r * 4.0 - uTime * 0.25 ) - 0.5 ) ) ) * r ); }
  gl_FragColor = vec4( c * vFade, 1.0 );
}`;

/** Numbers per hologram in the matrix of its instance. */
const WIDE = 16;
const FIGURES: (readonly [readonly Limb[], number, number, (() => BufferGeometry)?] | null)[] = [[BEAR, 0.13, 0.065], null, [CLERK, 0.06, 0.06, glasses], [WURST, 0.05, 0.05, meal], [TOWER, 0.05, 0.04], [SPIT, 0.05, 0.065]];
export const HOLOS = FIGURES.length;
/** The figures of light above the streets: one call for each kind and one for all that is around them, whatever their number. */
export class Holos {
  private readonly meshes: (InstancedMesh | null)[];
  private readonly around: InstancedMesh;
  private readonly skin: ShaderMaterial;
  private readonly space: ShaderMaterial;

  constructor(parent: Object3D, uniforms: Record<string, IUniform>, private readonly most: number) {
    const look = { uniforms, fog: true, transparent: true, depthWrite: false, blending: AdditiveBlending } as const;
    this.skin = new ShaderMaterial({ ...look, vertexShader: FIGURE_V, fragmentShader: FIGURE_F, side: FrontSide }); this.space = new ShaderMaterial({ ...look, vertexShader: STAGE_V, fragmentShader: STAGE_F, side: DoubleSide });
    // two passes for both sides would only double the calls: added light has no order
    this.space.forceSinglePass = true;
    const make = (g: BufferGeometry, m: ShaderMaterial) => { const mesh = new InstancedMesh(g, m, most); mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 12; parent.add(mesh); return mesh; };
    this.around = make(stage(), this.space); this.meshes = FIGURES.map((f) => f && make(grow(f[0], f[1], f[2], f[3]?.()), this.skin));
  }
  clear() { this.around.count = 0; for (const m of this.meshes) if (m) m.count = 0; }
  /** One that is to be seen in this picture: `d` holds its numbers from `at`. */
  show(d: Float32Array, at: number) {
    for (const m of [this.around, this.meshes[d[at + 7]]]) if (m && m.count < this.most) { const a = m.instanceMatrix.array, o = m.count++ * WIDE; for (let i = 0; i < WIDE; i++) a[o + i] = d[at + i]; }
  }
  done() { for (const m of [this.around, ...this.meshes]) if (m) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; } }
  dispose() { for (const m of [this.around, ...this.meshes]) if (m) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); } this.skin.dispose(); this.space.dispose(); }
}
