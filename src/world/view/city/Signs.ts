import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, ShaderMaterial, UniformsLib, UniformsUtils, Vector2, Vector3, Vector4 } from 'three';
import { NEON, SIGN } from '../../city/format';
import { CHUNK, type Chunk } from '../../core/chunk';
import type { Frame, Layer, Shared } from './shared';
import { type Art, type Cell, drawArt, lettersReady, LOOK, SHEET } from './SignsArt';
import { HOLOS, Holos, SIGHT } from './SignsHolo';

/** What is mounted, as the shader knows it: a long sign flat on the wall, a blade that sticks out, a notice beside the door. */
const MOUNT = { band: 0, blade: 1, notice: 2 } as const;
/** Numbers per sign: middle and turn | width, height, both of the writing | place on the sheet | hue, look, mount, chance. */
const WIDE = 16;
// shortcut: more than this many at once are not drawn, the whole centre has fewer; raise it when the map grows
const MOST = 640, MOST_HOLOS = 64;

/** The housing with all mounts. Every corner is a part of the size of the sign plus metres, so that thicknesses stay the same on all of them. */
function housing(): BufferGeometry {
  const pos: number[] = [], off: number[] = [], nor: number[] = [], part: number[] = [], idx: number[] = [];
  type End = [number, number];
  const face = (id: number, n: [number, number, number], corners: [End, End, number][]) => {
    const first = pos.length / 3;
    for (const [x, y, z] of corners) { pos.push(x[0], y[0], 0); off.push(x[1], y[1], z); nor.push(...n); part.push(id); }
    idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  const block = (id: number, x0: End, x1: End, y0: End, y1: End, z0: number, z1: number, front = id) => {
    face(front, [0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]); face(front, [0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]);
    face(id, [1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]); face(id, [-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]);
    face(id, [0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]); face(id, [0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
  };
  /** Cable or rod, square, through points that lie in the plane of the sign. */
  const cable = (id: number, points: [End, End, number][], r: number) => {
    for (let i = 1; i < points.length; i++) for (const s of [-1, 1]) {
      const [[ax, ay, az], [bx, by, bz]] = [points[i - 1], points[i]], up = (y: End, k: number): End => [y[0], y[1] + k * r];
      face(id, [0, s * 0.5, 0.8], s > 0 ? [[ax, up(ay, -1), az], [bx, up(by, -1), bz], [bx, up(by, 1), bz], [ax, up(ay, 1), az]] : [[bx, up(by, -1), bz], [ax, up(ay, -1), az], [ax, up(ay, 1), az], [bx, up(by, 1), bz]]);
      face(id, [s, 0, 0], [[[ax[0], ax[1] - r * s], ay, az], [[bx[0], bx[1] - r * s], by, bz], [[bx[0], bx[1] + r * s], by, bz], [[ax[0], ax[1] + r * s], ay, az]]);
    }
  };
  const L: End = [-0.5, 0], R: End = [0.5, 0], B: End = [-0.5, 0], T: End = [0.5, 0], band = 3 + MOUNT.band, blade = 3 + MOUNT.blade, notice = 3 + MOUNT.notice;
  block(0, L, R, B, T, -0.1, 0.1, 1);
  // band: the transformer on top, its cable up the wall, a rail below that everything hangs on
  block(band, [0.5, -1.05], [0.5, -0.6], [0.5, 0], [0.5, 0.17], -0.1, 0.06); block(band, [0.5, -0.12], [0.5, 0.04], [0.5, 1.22], [0.5, 1.42], -0.12, -0.03);
  cable(band, [[[0.5, -0.8], [0.5, 0.16], -0.05], [[0.5, -0.74], [0.5, 0.42], -0.08], [[0.5, -0.5], [0.5, 0.55], -0.1], [[0.5, -0.2], [0.5, 0.72], -0.1], [[0.5, -0.04], [0.5, 1.24], -0.08]], 0.014);
  cable(band, [[[-0.5, 0.02], [0.5, -0.16], -0.06], [[-0.5, -0.22], [0.5, -0.42], -0.09], [[-0.5, -0.3], [0.5, -0.1], -0.1], [[-0.5, -0.26], [0.5, 0.9], -0.1]], 0.012);
  for (const x of [-0.36, 0.36]) block(band, [x, -0.03], [x, 0.03], [-0.5, -0.07], [0.5, 0.07], -0.12, -0.09);
  // blade: two arms through to the outer edge, plates on the wall, a stay from the tip and a cable that sags
  for (const s of [-1, 1]) { block(blade, [-0.5, -0.2], [0.5, -0.1], [s * 0.5, s * 0.06 - 0.025], [s * 0.5, s * 0.06 + 0.025], -0.025, 0.025); block(blade, [-0.5, -0.21], [-0.5, -0.16], [s * 0.5, s * 0.06 - 0.17], [s * 0.5, s * 0.06 + 0.17], -0.09, 0.09); }
  for (const y of [-0.18, 0.18]) block(blade, [-0.5, -0.2], [-0.5, 0], [y, -0.03], [y, 0.03], -0.03, 0.03);
  cable(blade, [[[0.5, -0.14], [0.5, 0.08], 0], [[-0.5, -0.19], [0.5, 1.15], 0]], 0.012); block(blade, [-0.5, -0.21], [-0.5, -0.1], [0.5, 1.05], [0.5, 1.25], -0.06, 0.06);
  cable(blade, [[[-0.5, 0.25], [0.5, 0.08], 0.05], [[-0.5, 0.12], [0.5, 0.3], 0.05], [[-0.5, -0.06], [0.5, 0.34], 0.05], [[-0.5, -0.18], [0.5, 0.62], 0.05]], 0.014);
  // notice: a hood with a lamp
  block(notice, [-0.5, -0.03], [0.5, 0.03], [0.5, 0.05], [0.5, 0.085], -0.06, 0.22); for (const x of [-0.4, 0.4]) block(notice, [x, -0.012], [x, 0.012], [0.5, 0], [0.5, 0.05], -0.05, -0.02);
  const g = new BufferGeometry();
  for (const [name, a, n] of [['position', pos, 3], ['aOff', off, 3], ['normal', nor, 3], ['aPart', part, 1]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(a), n));
  g.setIndex(idx);
  return g;
}
/** Two cards per sign that only shine: one on the wall behind it and, for a blade, one in the air around it. */
function shine(): BufferGeometry {
  const g = new BufferGeometry(), card = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
  g.setAttribute('position', new BufferAttribute(new Float32Array([...card, ...card]), 3)); g.setAttribute('aPart', new BufferAttribute(new Float32Array([0, 0, 0, 0, 1, 1, 1, 1]), 1)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  return g;
}

const SHARE = /* glsl */`
uniform float uTime; uniform vec3 uNeon[ 6 ];
flat varying vec3 vA, vB; flat varying vec4 vWhat;
const float PAIR[ 6 ] = float[ 6 ]( 1.0, 0.0, 1.0, 1.0, 0.0, 3.0 );
float dice( float n ) { return fract( sin( n * 91.345 ) * 47453.5453 ); }
mat3 about( float a ) { float c = cos( a ), s = sin( a ); return mat3( c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c ); }
void colours() {
  vec4 w = instanceMatrix[ 3 ]; vA = uNeon[ int( w.x ) ]; vB = uNeon[ int( PAIR[ int( w.x ) ] ) ];
  // one in eight has a loose contact: calm for a while, then it stutters
  float ill = step( 0.875, w.w ) * step( 0.35, sin( uTime * 0.6 + w.w * 80.0 ) ), power = mix( 1.0, 0.25 + 0.75 * step( 0.45, dice( floor( uTime * 16.0 ) + w.w * 17.0 ) ), ill );
  vWhat = vec4( w.y, w.z, w.w, power );
}`;
const VERT = /* glsl */`${SHARE}
#include <fog_pars_vertex>
attribute vec3 aOff; attribute float aPart;
varying vec3 vP, vE; flat varying vec3 vN; flat varying vec4 vSize, vCell; flat varying float vPart;
void main() {
  colours(); vSize = instanceMatrix[ 1 ]; vCell = instanceMatrix[ 2 ]; vPart = aPart;
  vec3 p = vec3( position.xy * vSize.xy, 0.0 ) + aOff; mat3 turn = about( instanceMatrix[ 0 ].w );
  if ( vWhat.y > 1.5 && aPart < 2.0 ) p.z *= 0.5;
  // the mounts of the other kinds shrink to a point
  if ( aPart > 2.0 && aPart - 3.0 != vWhat.y ) p = vec3( 0.0 );
  vec4 mvPosition = modelViewMatrix * vec4( instanceMatrix[ 0 ].xyz + turn * p, 1.0 );
  vP = p; vN = normal; vE = transpose( turn ) * ( transpose( mat3( modelViewMatrix ) ) * - mvPosition.xyz );
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform float uTime, uLod; uniform sampler2D uMap; uniform vec2 uSheet;
flat varying vec3 vA, vB; flat varying vec4 vWhat; varying vec3 vP, vE; flat varying vec3 vN; flat varying vec4 vSize, vCell; flat varying float vPart;
float dice( float n ) { return fract( sin( n * 91.345 ) * 47453.5453 ); }
/** a tube at this distance: its body, and how far it shines on what is around it */
vec2 tube( float d, float r ) { float w = fwidth( d ); return vec2( smoothstep( r + w, max( r - w, 0.0 ), d ) * min( 1.0, r / max( w, 1e-4 ) + 0.35 ), exp( - d / ( r * 4.5 ) ) ); }
vec3 glass( vec3 hue, vec2 t ) { return hue * ( t.x * 2.1 + t.y * 0.42 ) + t.x * 0.22; }
vec3 metal() {
  vec3 n = normalize( vN ); // seen from outside the turn of the sign does not matter: light comes from the sky and from the street
  return vec3( 0.03, 0.03, 0.05 ) * ( 0.55 + 0.45 * n.y ) + vA * 0.012;
}
void main() {
  vec3 c = metal(); float power = vWhat.w;
  if ( vPart > 0.5 && vPart < 1.5 ) {
    float side = sign( vN.z ); vec2 p = vec2( vP.x * side, vP.y ), hf = vSize.xy * 0.5, e = vec2( vE.x * side, vE.y ) / max( abs( vE.z ), 0.3 * length( vE ) );
    // the tubes hang in front of the metal, so they shift against it when one walks by
    vec2 q = p + e * 0.055, k = vSize.zw * 0.5, r = q / vSize.zw + 0.5; vec3 on = vec3( 0.0 ), halo = vec3( 0.0 ), light = vec3( 0.0 );
    float rim = min( hf.x - abs( p.x ), hf.y - abs( p.y ) );
    if ( vWhat.x < 1.5 ) {
      vec2 uv = vCell.xy + r * vCell.zw, flat_ = vCell.xy + ( p / vSize.zw + 0.5 ) * vCell.zw, much = 10.0 / ( vec2( ${SHEET.w}.0, ${SHEET.h}.0 ) * vCell.zw ); float px = max( fwidth( uv.x ) * uSheet.x, fwidth( uv.y ) * uSheet.y );
      if ( all( greaterThan( r, - much ) ) && all( lessThan( r, 1.0 + much ) ) ) {
        vec3 t = texture2D( uMap, uv ).rgb * 0.6 + texture2D( uMap, uv, 1.0 ).rgb * 0.4; float soft = clamp( px * 0.4, 0.17, 0.5 );
        on = vec3( smoothstep( 0.5 - soft, 0.5 + soft, t.rg ), smoothstep( 0.72, 1.0, max( t.r, t.g ) ) );
        halo.rg = textureLod( uMap, flat_, uLod - 0.6 ).rg * 0.55 + textureLod( uMap, flat_, uLod + 0.3 ).rg * 0.75;
        // letters that flicker, and those that have gone out
        float blink = 1.0 - smoothstep( 0.3, 0.6, t.b ) * step( 0.42, dice( floor( uTime * 11.0 ) + vWhat.z * 9.0 ) ); on.r *= blink; on.z *= max( blink, on.g ); light += vec3( 0.05, 0.05, 0.07 ) * smoothstep( 0.05, 0.18, t.r ) * ( 1.0 - on.r );
      }
    }
    if ( vWhat.x < 0.5 ) {
      c = vec3( 0.012, 0.011, 0.02 ) * ( 0.75 + 0.25 * step( 0.12, fract( p.y * 8.0 ) ) ) + ( vA * halo.r + vB * halo.g ) * 0.5;
      // only a thin tube is hot in the middle, broad letters keep their colour
      float broad = smoothstep( 0.45, 1.0, max( halo.r, halo.g ) ); light += ( vA * on.r * 2.2 + vB * on.g * 1.9 ) * ( 1.0 - 0.45 * broad ) + on.z * mix( vA, vec3( 1.0 ), 0.5 ) * 0.7 * ( 1.0 - broad );
      vec2 b = abs( q ) - hf + 0.13; float frame = abs( length( max( b, 0.0 ) ) + min( max( b.x, b.y ), 0.0 ) - 0.06 );
      if ( vWhat.z < 0.75 ) light += glass( vB, tube( frame, 0.014 ) );
      // what the writing leaves free is filled with tubes that light up one after the other
      vec2 rest = hf - k; bool tall = vWhat.y == 1.0; float along = tall ? abs( q.y ) - k.y : abs( q.x ) - k.x, across = tall ? abs( q.x ) : abs( q.y ), room = ( tall ? rest.y : rest.x ) - 0.26;
      // worked out everywhere: how fast something changes from pixel to pixel is not known at the edge of a branch
      float n = floor( along / 0.17 ), d = tall ? length( vec2( max( across - 0.34 + 0.05 * n, 0.0 ), ( fract( along / 0.17 ) - 0.5 ) * 0.17 ) ) : length( vec2( min( abs( across ), abs( across - 0.13 ) ), max( abs( along - room * 0.5 - 0.05 ) - room * 0.5 + 0.12, 0.0 ) ) );
      vec3 more = glass( tall ? vA : vB, tube( d, 0.014 ) ) * ( tall ? 0.22 + 0.78 * pow( fract( n * 0.14 - uTime * 0.55 ), 3.0 ) : 1.0 );
      if ( room > 0.3 && along > 0.02 && along < room + 0.08 && ( ! tall || n < 6.0 ) ) light += more;
    } else if ( vWhat.x < 1.5 ) {
      // a lit box: lamps behind milky glass, dark letters in front of it
      bool paper = vWhat.y > 1.5; vec3 pane = mix( vA, vec3( 1.0 ), paper ? 0.45 : 0.16 ) * ( paper ? 0.72 : 0.8 ) * ( 0.72 + 0.28 * cos( p.x * 6.2832 / 0.9 ) * cos( p.y * 3.0 ) ) * smoothstep( 0.0, 0.16, rim );
      c = mix( pane, vB * 0.75, on.g ) * ( 1.0 - 0.97 * on.r );
      if ( rim < 0.035 ) c = metal() * 1.6;
    } else {
      // lamps in a grid; the writing moves on by whole lamps, as such signs do
      float pitch = vSize.w / 11.0, wide = fwidth( p.x ) / pitch; vec2 g = ( p + vec2( hf.x, vSize.w * 0.5 ) ) / pitch, lamp = floor( g ), d = g - lamp - 0.5;
      if ( lamp.y >= 0.0 && lamp.y < 11.0 && abs( p.x ) < hf.x - 0.08 ) {
        vec2 uv = vCell.xy + vec2( mod( lamp.x + floor( uTime * 11.0 + vWhat.z * 200.0 ), vSize.z ) + 0.5, lamp.y + 0.5 ) / vec2( vSize.z, 11.0 ) * vCell.zw;
        float lit = smoothstep( 0.2, 0.6, textureLod( uMap, uv, 0.0 ).r ), dot_ = mix( smoothstep( 0.5, 0.34, length( d ) ), 0.6, smoothstep( 0.25, 0.7, wide ) );
        c = vec3( 0.008 ); light += ( vA * 3.4 + 0.2 ) * lit * dot_ + vA * 0.035 * dot_ + vA * lit * 0.2;
      }
    }
    c += light * power; if ( vWhat.x > 0.5 ) c *= 0.4 + 0.6 * power;
  } else if ( vPart < 0.5 ) { float edge = smoothstep( 0.02, 0.0, 0.1 - abs( vP.z ) ); c += vB * 0.05 * edge * power; }
  gl_FragColor = vec4( c, 1.0 );
  #include <fog_fragment>
}`;
const SHINE_V = /* glsl */`uniform float fogDensity; ${SHARE}
attribute float aPart; varying vec2 vQ; flat varying vec3 vHalf; varying float vFade; const float REACH = 1.5;
void main() {
  colours(); vec4 at = instanceMatrix[ 0 ]; vec2 hf = instanceMatrix[ 1 ].xy * 0.5; bool blade = vWhat.y == 1.0; float reach = vWhat.y > 1.5 ? 0.5 : REACH; vec3 p;
  if ( aPart > 0.5 ) { p = blade ? vec3( position.xy * ( hf + reach ), 0.0 ) : vec3( 0.0 ); vHalf = vec3( hf, reach ); vQ = p.xy; }
  // behind a blade the light falls on the wall it is fixed to, at a right angle to it
  else if ( blade ) { vHalf = vec3( 0.1, hf.y, reach ); p = vec3( - hf.x - 0.14, position.y * ( hf.y + reach ), - position.x * ( 0.1 + reach ) ); vQ = vec2( p.z, p.y ); }
  else { vHalf = vec3( hf, reach ); p = vec3( position.xy * ( hf + reach ), vWhat.y > 1.5 ? -0.02 : -0.07 ); vQ = p.xy; }
  vec4 mv = modelViewMatrix * vec4( at.xyz + about( at.w ) * p, 1.0 );
  vFade = exp( - fogDensity * fogDensity * mv.z * mv.z ) * vWhat.w * ( vWhat.y > 1.5 ? 0.3 : aPart > 0.5 ? 0.35 : 1.0 );
  gl_Position = projectionMatrix * mv;
}`;
const SHINE_F = /* glsl */`uniform float uShine;
flat varying vec3 vA, vB; flat varying vec4 vWhat; varying vec2 vQ; flat varying vec3 vHalf; varying float vFade;
void main() {
  float d = length( max( abs( vQ ) - vHalf.xy, 0.0 ) ) / vHalf.z, g = exp( - d * 3.6 ) * smoothstep( 1.0, 0.4, d );
  gl_FragColor = vec4( mix( vA, vB, 0.25 ) * g * vFade * uShine, 1.0 );
}`;

const chance = (x: number, z: number) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };

/** Metres between the wall and the middle of a sign, by kind, and how far a part of the same house may stand in front of the wall the sign was put on. */
const BACK = [0.12, 0.85, 0.7], BULGE = 3.6;
/**
 * Many houses are measured as several bodies that overlap, and a sign can end up behind the wall of another one. This finds the outermost wall in
 * front of each sign, from the outlines of the bodies: metres to go outwards, in the order of the signs.
 */
export function outward({ solids, city }: Chunk): Float32Array {
  const s = city!.a.signs, out = new Float32Array(s.length / 9);
  for (const { ring, base, top, thin } of solids) {
    if (thin) continue;
    const n = ring.length; let area = 0;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) area += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
    for (let k = 0; k < s.length; k += 9) {
      const y = s[k + 1] / 100; if (y < base || y > top) continue;
      const t = s[k + 3] / 1e4, nx = Math.sin(t), nz = Math.cos(t), back = BACK[s[k + 6]] - 0.03, x = s[k] / 100 - nx * back, z = s[k + 2] / 100 - nz * back;
      for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
        // both ends seen from the sign: sideways and ahead
        const ax = ring[j] - x, az = ring[j + 1] - z, bx = ring[i] - x, bz = ring[i + 1] - z, sa = ax * nz - az * nx, sb = bx * nz - bz * nx;
        if (sa < 0 === sb < 0 || (sb - sa) * area > 0) continue; // passes by, or goes into the body and not out of it
        const pa = ax * nx + az * nz, pb = bx * nx + bz * nz, d = pa + ((pb - pa) * sa) / (sa - sb);
        if (d > 0.05 && d < BULGE) out[k / 9] = Math.max(out[k / 9], d);
      }
    }
  }
  return out;
}

/** Neon signs, blades and holograms on the houses. All signs of the city are one call, their gleam a second; what lies behind the camera is left out. */
export class Signs implements Layer {
  private readonly root = new Group();
  private readonly pieces = new Map<string, { c: Chunk; out: Float32Array }>();
  private readonly uniforms;
  private readonly body: InstancedMesh;
  private readonly gleam: InstancedMesh;
  private readonly holos: Holos;
  private art: Art | null = null;
  private scale = 0;
  private level: Shared['q'];
  private ready = false;
  private gone = false;
  /** all that are loaded, before those out of sight are left out */
  private signs = new Float32Array(MOST * WIDE);
  private figures = new Float32Array(MOST_HOLOS * WIDE);
  private count = 0;
  private figureCount = 0;
  private readonly ahead = new Vector3();

  constructor(s: Shared) {
    const u = this.uniforms = {
      ...UniformsUtils.clone(UniformsLib.fog), uTime: s.uniforms.uTime, uMap: { value: null as Art['texture'] | null }, uLod: { value: 3 }, uSheet: { value: new Vector2() }, uShine: { value: 0.3 }, uNeon: { value: NEON.map((c) => new Vector3(...c)) },
      uPanel: { value: new Vector4() }, uDigits: { value: new Vector4() }, uRing: { value: Array.from({ length: HOLOS }, () => 0) }, uRow: { value: 0 },
    };
    this.root.userData.layer = true; s.world.add(this.root);
    this.body = new InstancedMesh(housing(), new ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, fog: true }), MOST);
    this.gleam = new InstancedMesh(shine(), new ShaderMaterial({ uniforms: u, vertexShader: SHINE_V, fragmentShader: SHINE_F, fog: true, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, forceSinglePass: true }), MOST);
    this.body.instanceMatrix.setUsage(DynamicDrawUsage); this.gleam.instanceMatrix = this.body.instanceMatrix; this.gleam.renderOrder = 10;
    for (const m of [this.body, this.gleam]) { m.frustumCulled = false; m.count = 0; this.root.add(m); }
    this.holos = new Holos(this.root, u, MOST_HOLOS);
    this.level = s.q;
    const draw = () => { this.ready = true; if (!this.gone) this.draw(); };
    lettersReady().then(draw, draw);
  }

  quality({ q }: Shared) { this.level = q; if (this.ready) this.draw(); }

  private draw() {
    const q = this.level, k = 0.5 + 0.25 * Math.log2(q.texture / 512), u = this.uniforms;
    // without bloom the gleam has to do its work
    u.uShine.value = q.bloom ? 0.26 : 0.42;
    if (k === this.scale) return;
    this.art?.texture.dispose(); this.scale = k; const art = this.art = drawArt(k, q.anisotropy), at = (v: Vector4, c: Cell) => v.set(c.u, c.v, c.du, c.dv);
    u.uMap.value = art.texture; u.uLod.value = 3 + Math.log2(k); u.uSheet.value.set(SHEET.w * k, SHEET.h * k); at(u.uPanel.value, art.panel); at(u.uDigits.value, art.digits);
    u.uRing.value = art.rings.map((c) => c.v); u.uRow.value = art.rings[0].dv;
    this.gather();
  }

  add(c: Chunk, key: string) { if (c.city?.a.signs.length) { this.pieces.set(key, { c, out: outward(c) }); this.gather(); } }
  remove(key: string) { if (this.pieces.delete(key)) this.gather(); }

  private put(x: number, y: number, z: number, turn: number, w: number, h: number, cell: Cell, look: number, hue: number, mount: number) {
    if (this.count >= MOST) return;
    const wide = w - (mount === MOUNT.notice ? 0.08 : 0.34), high = h - (mount === MOUNT.band ? 0.17 : mount === MOUNT.blade ? 0.5 : 0.08), k = Math.min(wide / cell.w, high / cell.h);
    // a blade may stretch its letters a little; running text is measured in lamps
    this.signs.set([x, y, z, turn, w, h, look === LOOK.lamps ? cell.w / 4 : cell.w * k, look === LOOK.lamps ? h - 0.16 : cell.h * k * (mount === MOUNT.blade ? Math.min(1.25, high / (cell.h * k)) : 1), cell.u, cell.v, cell.du, cell.dv, hue, look, mount, chance(x, z)], this.count++ * WIDE);
  }

  /** Works out the numbers of everything that is loaded; there are never more than some hundred. */
  private gather() {
    const art = this.art; if (!art) return;
    this.count = this.figureCount = 0;
    for (const { c, out: far } of this.pieces.values()) {
      const s = c.city!.a.signs;
      for (let i = 0; i < s.length; i += 9) {
        const turn = s[i + 3] / 1e4, nx = Math.sin(turn), nz = Math.cos(turn), more = far[i / 9], x = s[i] / 100 + c.cx * CHUNK + nx * more, y = s[i + 1] / 100, z = s[i + 2] / 100 + c.cz * CHUNK + nz * more, w = s[i + 4] / 100, h = s[i + 5] / 100, type = s[i + 6], slot = s[i + 7], hue = s[i + 8], luck = chance(z, x);
        if (type === SIGN.band) {
          this.put(x, y, z, turn, w, h, art.bands[slot], art.bands[slot].look, hue, MOUNT.band);
          if (luck < 0.7 && w > 4) { const a = (luck < 0.35 ? -1 : 1) * (w / 2 + 0.05); this.put(x + nz * a - nx * 0.06, y - 1.95, z - nx * a - nz * 0.06, turn, 0.92, 1.28, art.notices[Math.floor(luck * 1000) % art.notices.length], LOOK.box, (hue + 1) % NEON.length, MOUNT.notice); }
        } else if (type === SIGN.blade) this.put(x, y, z, turn - Math.PI / 2, w, h, art.blades[slot % art.blades.length], LOOK.tube, hue, MOUNT.blade);
        else if (this.figureCount < MOST_HOLOS) {
          // the figure turns, so it needs room between itself and the wall: no figure reaches further out than 0.81 of half its height
          const r = Math.min(w * 0.42, h * 0.38), out = h * 0.38 + 0.6;
          this.figures.set([x + nx * out, y, z + nz * out, turn, r, h, out + 0.7, slot % HOLOS, hue, luck, 0, 0, 0, 0, 0, 0], this.figureCount++ * WIDE);
        }
      }
    }
  }

  update({ lens }: Frame) {
    const { signs, figures, body, gleam, holos } = this, { x, z } = lens.position, d = lens.getWorldDirection(this.ahead), to = body.instanceMatrix.array;
    // left and right of the picture, seen from above: height does not count, the wet street mirrors what hangs over the upper edge
    const flat = Math.hypot(d.x, d.z), up = Math.tan((lens.fov * Math.PI) / 360), room = flat - up * Math.abs(d.y), wide = room > 0.05 ? (up * lens.aspect) / room : Infinity, slant = Math.hypot(1, wide);
    const seen = (a: Float32Array, o: number, spare: number) => { const px = a[o] - x, pz = a[o + 2] - z; return wide === Infinity || Math.abs(px * d.z - pz * d.x) - (px * d.x + pz * d.z) * wide < spare * slant * flat; };
    let n = 0;
    for (let i = 0; i < this.count; i++) { const o = i * WIDE; if (seen(signs, o, 6)) { for (let k = 0; k < WIDE; k++) to[n * WIDE + k] = signs[o + k]; n++; } }
    body.count = gleam.count = n; body.visible = gleam.visible = n > 0; body.instanceMatrix.needsUpdate = true;
    holos.clear();
    for (let o = 0; o < this.figureCount * WIDE; o += WIDE) if (seen(figures, o, 16) && Math.hypot(figures[o] - x, figures[o + 2] - z) < SIGHT) holos.show(figures, o);
    holos.done();
  }

  dispose() {
    this.gone = true;
    for (const m of [this.body, this.gleam]) { m.geometry.dispose(); (m.material as ShaderMaterial).dispose(); m.dispose(); }
    this.holos.dispose(); this.art?.texture.dispose(); this.pieces.clear(); this.root.removeFromParent();
  }
}
