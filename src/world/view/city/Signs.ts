import { LIFE_GLSL, uLife } from './LifeField';
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, ShaderMaterial, UniformsLib, UniformsUtils, Vector2, Vector3, Vector4 } from 'three';
import { NEON, SIGN } from '../../city/format';
import type { Chunk } from '../../core/chunk';
import type { Frame, Layer, Shared } from './shared';
import { type Art, type Cell, drawArt, KINDS, lettersReady, LOOK, SHEET } from './SignsArt';
import { HOLOS, Holos, SIGHT } from './SignsHolo';
import { Hangings, type Hung, Sideways } from './SignsPlace';
import { type End, SignShape } from './SignsShape';

/** What is mounted, as the shader knows it: a long sign flat on the wall, a blade that sticks out, a notice beside the door. */
const MOUNT = { band: 0, blade: 1, notice: 2 } as const;
/** Numbers per sign: middle and turn | width, height, both of the writing | place on the sheet | hue, look, mount, chance. */
const WIDE = 16;
// shortcut: more than this many at once are not drawn, the whole centre has fewer; raise it when the map grows
const MOST = 640, MOST_HOLOS = 64;

/** The housing with all mounts. */
function housing(): BufferGeometry {
  const shape = new SignShape(), block = shape.block.bind(shape), cable = shape.cable.bind(shape);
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
  return shape.done();
}
/** Two cards per sign that only shine: one on the wall behind it and, for a blade, one in the air around it. */
function shine(): BufferGeometry {
  const g = new BufferGeometry(), card = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
  g.setAttribute('position', new BufferAttribute(new Float32Array([...card, ...card]), 3)); g.setAttribute('aPart', new BufferAttribute(new Float32Array([0, 0, 0, 0, 1, 1, 1, 1]), 1)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  return g;
}

const NOISE = /* glsl */`float dice( float n ) { return fract( sin( n * 91.345 ) * 47453.5453 ); }
float flutter( float x ) { float i = floor( x ), f = x - i; return mix( dice( i ), dice( i + 1.0 ), f * f * ( 3.0 - 2.0 * f ) ); }`;
const SHARE = /* glsl */`
uniform float uTime, uCalm; uniform vec3 uNeon[ 6 ];
flat varying vec3 vA, vB; flat varying vec4 vWhat; ${LIFE_GLSL}
${NOISE}
const float PAIR[ 6 ] = float[ 6 ]( 1.0, 0.0, 1.0, 1.0, 0.0, 3.0 );
mat3 about( float a ) { float c = cos( a ), s = sin( a ); return mat3( c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c ); }
void colours() {
  vec4 w = instanceMatrix[ 3 ]; vA = uNeon[ int( w.x ) ]; vB = uNeon[ int( PAIR[ int( w.x ) ] ) ];
  if ( w.z == 1.0 && fract( w.w * 7.0 ) < 0.6 ) { vec3 c = vA; vA = vB; vB = c; } // band and blade of a house have the same hue, so most blades wear it the other way round
  // one in eight has a loose contact: calm for a while, then it wavers, slowly enough for everybody's eyes
  float ill = step( 0.875, w.w ) * smoothstep( 0.35, 0.5, sin( uTime * 0.6 + w.w * 80.0 ) ), power = mix( 1.0, 0.3 + 0.7 * smoothstep( 0.35, 0.6, flutter( uTime * 4.0 + w.w * 170.0 ) ), ill );
  vWhat = vec4( w.y, w.z, w.w, power * ( 1.0 - 0.8 * uCalm ) * woken( min( lifeAt( instanceMatrix[ 0 ].xz ).r, lifeAt( instanceMatrix[ 0 ].xz ).g ), fract( w.w * 13.7 ) ) );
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
${NOISE}
/** a tube at this distance: its body, and how far it shines on what is around it */
vec2 tube( float d, float r ) { float w = fwidth( d ); return vec2( ( 1.0 - smoothstep( max( r - w, 0.0 ), r + w + 1e-4, d ) ) * min( 1.0, r / max( w, 1e-4 ) + 0.35 ), exp( - d / ( r * 4.5 ) ) ); }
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
        // the share of blue says when a tube burns: red ones join in one after the other, green ones pass a light along, and all of it is a loose contact
        float f = t.b / max( max( t.r, t.g ), 0.08 ), timed = smoothstep( 0.05, 0.09, f ) * ( 1.0 - smoothstep( 0.84, 0.92, f ) ), order = clamp( ( f - 0.1 ) / 0.7, 0.0, 1.0 ), now = fract( uTime / 7.0 + vWhat.z * 5.0 ) * 1.7;
        float join = smoothstep( order, order + 0.04, now ) * ( 1.0 - smoothstep( 1.55, 1.7, now ) ), pass = 0.1 + 0.9 * exp( - 3.5 * fract( uTime * 0.8 - order ) );
        vec2 burns = vec2( mix( 1.0, join, timed ) * ( 1.0 - smoothstep( 0.88, 0.96, f ) * smoothstep( 0.4, 0.6, flutter( uTime * 4.0 + vWhat.z * 90.0 ) ) ), mix( 1.0, pass, timed ) );
        on.rg *= burns; halo.rg *= burns; on.z *= max( burns.x, on.g ); light += vec3( 0.05, 0.05, 0.07 ) * smoothstep( 0.05, 0.18, t.r ) * ( 1.0 - on.r );
      }
    }
    if ( vWhat.x < 0.5 ) {
      c = vec3( 0.012, 0.011, 0.02 ) * ( 0.75 + 0.25 * step( 0.12, fract( p.y * 8.0 ) ) ) + ( vA * halo.r + vB * halo.g ) * 0.5;
      // only a thin tube is hot in the middle, broad letters keep their colour
      float broad = smoothstep( 0.45, 1.0, max( halo.r, halo.g ) ); light += ( vA * on.r * 2.2 + vB * on.g * 1.9 ) * ( 1.0 - 0.45 * broad ) + on.z * mix( vA, vec3( 1.0 ), 0.5 ) * 0.7 * ( 1.0 - broad );
      vec2 b = abs( q ) - hf + 0.13; float frame = abs( length( max( b, 0.0 ) ) + min( max( b.x, b.y ), 0.0 ) - 0.06 );
      // around it a tube, or bulbs with a light that runs from one to the next
      float round_ = ( b.x > b.y ? - q.y * sign( q.x ) : q.x * sign( q.y ) ) / 0.17, wide = max( fwidth( q.x ), fwidth( q.y ) ), bulb = length( vec2( frame, ( fract( round_ ) - 0.5 ) * 0.17 ) ); vec3 one = glass( vB, tube( frame, 0.014 ) );
      // where a pixel is as wide as the way from bulb to bulb, a line as bright as all of them; and the same for the rows of tubes below
      float many = smoothstep( 0.05, 0.12, wide );
      if ( vWhat.z < 0.4 ) light += one;
      else if ( vWhat.z < 0.75 ) light += mix( vB, vec3( 1.0, 0.8, 0.5 ), 0.35 ) * mix( ( ( 1.0 - smoothstep( 0.028 - wide * 0.5, 0.034 + wide, bulb ) ) * 2.6 + 0.5 * exp( - bulb * 26.0 ) ) * ( 0.22 + 0.78 * pow( max( cos( 6.2832 * ( floor( round_ ) * 0.25 - uTime * 0.9 ) ), 0.0 ), 2.0 ) ), ( 1.0 - smoothstep( 0.028 - wide * 0.5, 0.034 + wide, frame ) ) * 0.62 + 0.12 * exp( - frame * 26.0 ), many );
      // what the writing leaves free is filled with tubes that light up one after the other
      vec2 rest = hf - k; bool tall = vWhat.y == 1.0; float along = tall ? abs( q.y ) - k.y : abs( q.x ) - k.x, across = tall ? abs( q.x ) : abs( q.y ), room = ( tall ? rest.y : rest.x ) - 0.26;
      // worked out everywhere: how fast something changes from pixel to pixel is not known at the edge of a branch
      bool arrow = ! tall && fract( vWhat.z * 37.0 ) < 0.55; float lane = ( along + across * 0.8 ) / 0.2, n = floor( arrow ? lane : along / 0.17 ), d = tall ? length( vec2( max( across - 0.34 + 0.05 * n, 0.0 ), ( fract( along / 0.17 ) - 0.5 ) * 0.17 ) ) : length( vec2( min( abs( across ), abs( across - 0.13 ) ), max( abs( along - room * 0.5 - 0.05 ) - room * 0.5 + 0.12, 0.0 ) ) );
      if ( arrow ) d = max( abs( fract( lane ) - 0.5 ) * 0.156, across - 0.15 );
      vec3 more = glass( tall || arrow ? vA : vB, tube( d, 0.014 ) ) * ( tall ? 0.22 + 0.78 * pow( max( fract( n * 0.14 - uTime * 0.55 ), 0.0 ), 3.0 ) : arrow ? 0.15 + 0.85 * pow( max( fract( n * 0.25 + uTime * 0.9 ), 0.0 ), 2.0 ) : 1.0 );
      if ( tall || arrow ) more = mix( more, ( tall ? vA * 0.24 : vA * 0.26 ) * ( 1.0 - smoothstep( 0.0, wide + 0.06, across - ( tall ? 0.24 : 0.12 ) ) ), many );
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
        // from afar the writing itself, with the smaller pictures of the sheet: lamp by lamp it would only sparkle
        vec2 whole = vCell.xy + vec2( mod( g.x + floor( uTime * 11.0 + vWhat.z * 200.0 ), vSize.z ), g.y ) / vec2( vSize.z, 11.0 ) * vCell.zw; float melt = smoothstep( 0.25, 0.7, wide );
        float lit = smoothstep( 0.2, 0.6, mix( textureLod( uMap, uv, 0.0 ).r, textureLod( uMap, whole, log2( max( wide * uSheet.y * vCell.w / 11.0, 1.0 ) ) ).r, melt ) ), dot_ = mix( 1.0 - smoothstep( 0.34, 0.5, length( d ) ), 0.6, melt );
        c = vec3( 0.008 ); light += ( vA * 3.4 + 0.2 ) * lit * dot_ + vA * 0.035 * dot_ + vA * lit * 0.2;
      }
    }
    c += light * power; if ( vWhat.x > 0.5 ) c *= 0.4 + 0.6 * power;
  } else if ( vPart < 0.5 ) { float edge = 1.0 - smoothstep( 0.0, 0.02, 0.1 - abs( vP.z ) ); c += vB * 0.05 * edge * power; }
  gl_FragColor = vec4( c, 1.0 );
  #include <fog_fragment>
}`;
const SHINE_V = /* glsl */`uniform float fogDensity; ${SHARE}
attribute float aPart; varying vec2 vQ; flat varying vec3 vHalf; varying float vFade; const float REACH = 2.8;
void main() {
  colours(); vec4 at = instanceMatrix[ 0 ]; vec2 hf = instanceMatrix[ 1 ].xy * 0.5; bool blade = vWhat.y == 1.0; float reach = vWhat.y > 1.5 ? 0.5 : REACH; vec3 p;
  if ( aPart > 0.5 ) { p = blade ? vec3( position.xy * ( hf + reach ), 0.0 ) : vec3( 0.0 ); vHalf = vec3( hf, reach ); vQ = p.xy; }
  // behind a blade the light falls on the wall it is fixed to, at a right angle to it
  else if ( blade ) { vHalf = vec3( 0.1, hf.y, reach ); p = vec3( - hf.x - 0.14, position.y * ( hf.y + reach ), - position.x * ( 0.1 + reach ) ); vQ = vec2( p.z, p.y ); }
  else { vHalf = vec3( hf, reach ); p = vec3( position.xy * ( hf + reach ), vWhat.y > 1.5 ? -0.02 : -0.07 ); vQ = p.xy; }
  vec4 mv = modelViewMatrix * vec4( at.xyz + about( at.w ) * p, 1.0 );
  vFade = exp( - fogDensity * fogDensity * mv.z * mv.z ) * vWhat.w * ( vWhat.y > 1.5 ? 0.3 : aPart > 0.5 ? 0.18 : 1.0 );
  gl_Position = projectionMatrix * mv;
}`;
const SHINE_F = /* glsl */`uniform float uShine;
flat varying vec3 vA, vB; flat varying vec4 vWhat; varying vec2 vQ; flat varying vec3 vHalf; varying float vFade;
void main() {
  float d = length( max( abs( vQ ) - vHalf.xy, 0.0 ) ) / vHalf.z, g = exp( - d * 3.0 ) * ( 1.0 - smoothstep( 0.4, 1.0, d ) );
  gl_FragColor = vec4( mix( vA, vB, 0.25 ) * g * vFade * uShine, 1.0 );
}`;

const chance = (x: number, z: number) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };

/**
 * Gives every house of a piece a shop that no other one there has. Band and blade of a house come with the same number and stay together; the second
 * half of the bands are other names for the same trades.
 */
function spread(l: Hung[]) {
  const used = new Set<number>(), given = new Map<string, number>();
  for (const g of l) {
    if (g.type !== SIGN.band && g.type !== SIGN.blade) continue;
    const house = `${g.slot}/${g.hue}/${g.turn}`; let k = given.get(house);
    if (k === undefined) { k = (g.slot * 11 + g.hue * 5) % (KINDS * 2); if (used.size === KINDS) used.clear(); while (used.has(k % KINDS)) k = (k + 7) % (KINDS * 2); used.add(k % KINDS); given.set(house, k); }
    g.slot = k;
  }
}

/** Neon signs, blades and holograms on the houses. All signs of the city are one call, their gleam a second; what lies behind the camera is left out. */
export class Signs implements Layer {
  private readonly root = new Group();
  private readonly pieces = new Hangings(spread);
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
  private readonly view = new Sideways();

  constructor(private readonly s: Shared) {
    const u = this.uniforms = {
      ...UniformsUtils.clone(UniformsLib.fog), uTime: s.uniforms.uTime, uCalm: s.uniforms.uCalm, uLife, uMap: { value: null as Art['texture'] | null }, uLod: { value: 3 }, uSheet: { value: new Vector2() }, uShine: { value: 0.3 }, uNeon: { value: NEON.map((c) => new Vector3(...c)) },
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
    u.uShine.value = q.bloom ? 0.5 : 0.62;
    if (k === this.scale) return;
    this.art?.texture.dispose(); this.scale = k; const art = this.art = drawArt(k, q.anisotropy), at = (v: Vector4, c: Cell) => v.set(c.u, c.v, c.du, c.dv);
    u.uMap.value = art.texture; u.uLod.value = 3 + Math.log2(k); u.uSheet.value.set(SHEET.w * k, SHEET.h * k); at(u.uPanel.value, art.panel); at(u.uDigits.value, art.digits);
    u.uRing.value = art.rings.map((c) => c.v); u.uRow.value = art.rings[0].dv;
    this.gather();
  }

  // a piece without signs may still have the house for one of the next piece
  add(c: Chunk, key: string) { this.pieces.add(c, key); this.gather(); }
  remove(key: string) { if (this.pieces.remove(key)) this.gather(); }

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
    for (const { x, y, z, turn, nx, nz, w, h, type, slot, hue } of this.pieces.all()) {
      const luck = chance(z, x);
      if (type === SIGN.band) {
        this.put(x, y, z, turn, w, h, art.bands[slot], art.bands[slot].look, hue, MOUNT.band);
        if (luck < 0.7 && w > 4) { const a = (luck < 0.35 ? -1 : 1) * (w / 2 + 0.05); this.put(x + nz * a - nx * 0.06, y - 1.95, z - nx * a - nz * 0.06, turn, 0.92, 1.28, art.notices[Math.floor(luck * 1000) % art.notices.length], LOOK.box, (hue + 1) % NEON.length, MOUNT.notice); }
      } else if (type === SIGN.blade) this.put(x, y, z, turn - Math.PI / 2, w, h, art.blades[slot % KINDS], LOOK.tube, hue, MOUNT.blade);
      else if (type === SIGN.holo && this.figureCount < MOST_HOLOS) {
        // the figure turns, so it needs room between itself and the wall: no figure reaches further out than 0.81 of half its height
        const r = Math.min(w * 0.42, h * 0.38), out = h * 0.38 + 0.6;
        this.figures.set([x + nx * out, y, z + nz * out, turn, r, h, out + 0.7, slot % HOLOS, hue, luck, 0, 0, 0, 0, 0, 0], this.figureCount++ * WIDE);
      }
    }
  }

  update({ lens }: Frame) {
    const { signs, figures, body, gleam, holos, view } = this, { x, z } = lens.position, to = body.instanceMatrix.array;
    view.look(lens, this.s.rear?.on);
    let n = 0;
    for (let i = 0; i < this.count; i++) { const o = i * WIDE; if (view.sees(signs[o], signs[o + 2], 6)) { for (let k = 0; k < WIDE; k++) to[n * WIDE + k] = signs[o + k]; n++; } }
    body.count = gleam.count = n; body.visible = gleam.visible = n > 0; body.instanceMatrix.needsUpdate = true;
    holos.clear();
    for (let o = 0; o < this.figureCount * WIDE; o += WIDE) if (view.sees(figures[o], figures[o + 2], 16) && Math.hypot(figures[o] - x, figures[o + 2] - z) < SIGHT) holos.show(figures, o);
    holos.done();
  }

  dispose() {
    this.gone = true;
    for (const m of [this.body, this.gleam]) { m.geometry.dispose(); (m.material as ShaderMaterial).dispose(); m.dispose(); }
    this.holos.dispose(); this.art?.texture.dispose(); this.pieces.clear(); this.root.removeFromParent();
  }
}
