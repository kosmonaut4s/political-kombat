import { AdditiveBlending, BufferGeometry, CustomBlending, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, RepeatWrapping, ShaderMaterial, SRGBColorSpace, type Texture, TextureLoader, Vector2, Vector3, Vector4 } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { assetUrl } from '@/services/assetUrl';
import { fog } from './city/LifeShape';
import { DUSK_GLSL } from './city/PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uStill } from './city/shared';
import { write } from './EggKit';
import { read } from './FestLook';

/** Metres down to where nobody has ever looked. */
export const DEEP = 11;
/** How much further out the rim is at an angle than it should be: the same here and in the shaders. */
export const ragged = (a: number): number => 1 + 0.07 * Math.sin(a * 3 + 1.3) + 0.045 * Math.sin(a * 7 + 4.1) + 0.03 * Math.sin(a * 13 + 0.7);

/** What everything in and around the hole has to know. `hole`: its middle, and how wide it is; `lean`: how much the square rises to x and to z; `lit`: how bright it is down there, how much of it a bar that has just fallen adds, and how far the cracks around it have come. */
export interface Hole { hole: { value: Vector4 }; lean: { value: Vector2 }; lit: { value: Vector3 }; time: { value: number } }
/**
 * The ground is there already when something below it is drawn. So whatever is under the street is drawn in the opening itself, where the look at it goes through: on the screen that is the same place, and
 * whoever stands before the hole still hides it. What is further away lies a little lower in the opening, so that near things hide far ones as they should.
 */
const SUNK = /* glsl */`
uniform vec4 uHole; uniform vec2 uLean;
float lidAt( vec2 p ) { return uHole.y + dot( p - uHole.xz, uLean ); }
vec4 sunk( vec3 p, out vec3 through ) {
  vec3 from = cameraPosition - modelMatrix[ 3 ].xyz; float eye = from.y - lidAt( from.xz ), low = p.y - lidAt( p.xz ); through = vec3( uHole.xz, 0.0 );
  if ( low < 0.0 ) { if ( eye < 0.02 ) { through = vec3( 1e5, 1e5, 1.0 ); return vec4( 0.0, 0.0, 2.0, 1.0 ); } vec3 q = mix( from, p, eye / ( eye - low ) ); through = vec3( q.xz, 1.0 ); p = mix( q, p, 0.0016 ); }
  return projectionMatrix * viewMatrix * modelMatrix * vec4( p, 1.0 );
}`;
const RAGGED = 'float ragged( float a ) { return 1.0 + 0.07 * sin( a * 3.0 + 1.3 ) + 0.045 * sin( a * 7.0 + 4.1 ) + 0.03 * sin( a * 13.0 + 0.7 ); }';
const THROUGH = /* glsl */`
uniform vec4 uHole; varying vec3 vThrough;
void opening() { if ( vThrough.z > 0.001 ) { vec2 d = vThrough.xy - uHole.xz; if ( length( d ) > uHole.w * ragged( atan( d.y, d.x ) ) + 0.12 ) discard; } }`;
const NOISE = /* glsl */`
float dice( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
float noise( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); vec2 e = vec2( 0.0, 1.0 ); return mix( mix( mix( dice( i ), dice( i + e.yxx ), f.x ), mix( dice( i + e.xyx ), dice( i + e.yyx ), f.x ), f.y ), mix( mix( dice( i + e.xxy ), dice( i + e.yxy ), f.x ), mix( dice( i + e.xyy ), dice( i + e.yyy ), f.x ), f.y ), f.z ); }`;
/** The fine relief of a picture on a face without tangents, as on the doors of VoteLook.ts. `p`: a place on it in small numbers. */
const RELIEF = /* glsl */`
vec3 relief( vec3 p, vec2 uv, vec3 n, vec2 m ) { vec3 a = dFdx( p ), b = dFdy( p ), u = cross( b, n ), v = cross( n, a ); vec2 s = dFdx( uv ), t = dFdy( uv ); vec3 x = u * s.x + v * t.x, y = u * s.y + v * t.y; float l = max( dot( x, x ), dot( y, y ) ), k = l > 0.0 ? inversesqrt( l ) : 0.0; return normalize( ( x * m.x + y * m.y ) * k + n * sqrt( max( 0.04, 1.0 - dot( m, m ) ) ) ); }`;
/** The light of all the money that is gone: gold, and further down the red of the figures. */
const HUE = 'const vec3 GOLD = vec3( 2.6, 1.35, 0.3 ), DEBT = vec3( 2.3, 0.16, 0.95 ), COLD = vec3( 0.1, 1.2, 2.1 );';
const own = ({ hole, lean, lit, time }: Hole) => ({ uHole: hole, uLean: lean, uLit: lit, uNowT: time, uStill });

/** The wall of the shaft, from the rim down to the bottom: `position` holds the angle and how far down. */
export function shaftShape(round: number, rows: number): BufferGeometry {
  const at: number[] = [], index: number[] = []; for (let j = 0; j <= rows; j++) for (let i = 0; i <= round; i++) at.push((i / round) * Math.PI * 2 - Math.PI, j / rows, 0);
  for (let j = 0; j < rows; j++) for (let i = 0; i < round; i++) { const a = j * (round + 1) + i; index.push(a, a + round + 1, a + 1, a + 1, a + round + 1, a + round + 2); }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setIndex(index); return g;
}
/** Rubble under the street, older layers below it, and in them rings of light with what it says in the books. `words`: what runs around. */
export function shaftLook(d: Disposer, { uniforms: { uTime, uGlow, uHaze } }: Shared, h: Hole, { rubble, layers, earth }: Art, words: Texture): ShaderMaterial {
  return d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, ...own(h), tRubble: { value: rubble }, tLayers: { value: layers }, tEarth: { value: earth }, tWords: { value: words } }, side: DoubleSide,
    vertexShader: /* glsl */`
      ${SUNK} ${RAGGED} ${NOISE} varying vec3 vThrough, vP; varying vec2 vAt;
      void main() {
        float a = position.x, v = position.y, h = v * ${DEEP.toFixed(1)}, last = smoothstep( 0.9, 1.0, v ), r = uHole.w * ragged( a ) * mix( 1.03, 0.66, smoothstep( 0.05, 0.95, v ) ); vec2 way = vec2( cos( a ), sin( a ) );
        vec3 own = vec3( way * 4.0, h ); float rough = smoothstep( 0.0, 0.05, v ) * ( 1.0 - last ); r += rough * min( 1.0, uHole.w * 0.4 ) * ( 0.95 * ( noise( own * vec3( 0.8, 0.8, 1.1 ) ) - 0.5 ) + 0.5 * ( noise( own * 2.3 + 7.0 ) - 0.5 ) );
        vec3 p = vec3( uHole.x + way.x * r * ( 1.0 - last ), 0.0, uHole.z + way.y * r * ( 1.0 - last ) ); p.y = lidAt( p.xz ) - 0.001 - h * ( 1.0 - 0.1 * last ); vAt = vec2( a, h ); vP = p - uHole.xyz; gl_Position = sunk( p, vThrough );
      }`,
    fragmentShader: /* glsl */`
      uniform float uNowT, uStill; uniform vec3 uHaze, uLit; uniform sampler2D tRubble, tLayers, tEarth, tWords; varying vec3 vP; varying vec2 vAt;
      ${RAGGED} ${THROUGH} ${NOISE} ${GLOW_GLSL} ${DUSK_GLSL} ${RELIEF} ${HUE}
      void main() {
        opening(); float h = vAt.y, t = uNowT * mix( 1.0, 0.15, uStill ), low = clamp( h / ${DEEP.toFixed(1)}, 0.0, 1.0 ), r = length( vP.xz ); vec2 way = vP.xz / max( r, 0.001 );
        if ( low > 0.93 ) {
          // the bottom is none: it turns and turns
          float in1 = clamp( r / max( uHole.w * 0.68, 0.01 ), 0.0, 1.0 ), a = vAt.x, arms = 0.5 + 0.5 * sin( a * 3.0 + 8.0 * in1 * in1 - t * 2.6 ), fine = 0.5 + 0.5 * sin( a * 13.0 + 21.0 * in1 - t * 5.2 );
          gl_FragColor = vec4( ( mix( GOLD * 2.4, DEBT, smoothstep( 0.0, 0.75, in1 ) ) * ( 0.25 + 0.9 * arms * arms + 0.25 * fine ) + vec3( 2.6, 2.0, 1.1 ) * exp( - in1 * in1 * 16.0 ) ) * ( uLit.x + uLit.y ), 1.0 ); return;
        }
        vec3 p = dFdx( vP ), q = dFdy( vP ), n = normalize( cross( p, q ) + 1e-9 ), in2 = vec3( - way.x, 0.0, - way.y ); if ( dot( n, in2 ) < 0.0 ) n = - n; n = normalize( n + in2 * 0.35 );
        vec2 uv = vec2( vAt.x / 6.28318 * 12.0, h / 2.5 ); float bend = 0.5 * noise( vec3( way * 3.0, 1.0 ) ) + 0.14 * noise( vec3( way * 13.0, h * 2.0 ) ), deep = smoothstep( 1.75, 2.05, h + bend ), street = 1.0 - smoothstep( 0.24, 0.3, h + 0.1 * bend );
        vec4 m = texture2D( tEarth, uv ); vec2 bump = mix( m.rg * 2.0 - 1.0, vec2( m.b, clamp( ( m.a - 0.251 ) * 1.335, 0.0, 1.0 ) ) * 2.0 - 1.0, deep ); n = relief( vP, uv, n, bump * vec2( 1.5, -1.5 ) );
        vec3 paint = mix( texture2D( tRubble, uv ).rgb * vec3( 0.95, 0.86, 0.78 ), texture2D( tLayers, uv * vec2( 1.0, 0.7 ) ).rgb * mix( vec3( 1.0, 0.8, 0.7 ), vec3( 0.55, 0.5, 0.75 ), smoothstep( 3.0, 8.0, h ) ), deep ); paint = mix( paint, vec3( 0.06, 0.06, 0.07 ) + 0.1 * paint, street );
        vec3 g = glowAt( uHole.xz + vP.xz * 1.3 ), c = paint * dusk( n, g, h, 0.75 ) * 2.0 * exp( - h * 0.62 );
        // everything is lit from below
        float side = dot( n, in2 ); vec3 hue = mix( GOLD, DEBT, smoothstep( 0.2, 0.85, low ) ), glow = uLit.x * hue * ( 0.08 + 0.9 * low * low ) * max( 0.0, 0.5 - 0.75 * n.y + 0.25 * side ) * ( 0.35 + 1.1 * smoothstep( 0.25, 0.75, noise( vec3( way * 7.0, h * 3.0 ) ) ) ); c += paint * glow * 2.6 + hue * uLit.y * ( 0.06 + 0.5 * paint ) * exp( - 2.0 * abs( fract( t * 1.3 ) - low ) );
        // two bands with the figures, and thin lines for every metre of debt
        for ( int i = 0; i < 2; i++ ) { float top = i == 0 ? 1.0 : 3.9, tall = i == 0 ? 0.62 : 0.95, s = i == 0 ? 1.0 : -1.0, y = ( h - top ) / tall; if ( y > -0.08 && y < 1.08 ) { float word = textureLod( tWords, vec2( vAt.x / 6.28318 * ( i == 0 ? 3.0 : 2.0 ) + s * t * 0.014, 1.0 - clamp( y, 0.0, 1.0 ) ), 0.0 ).r, edge = ( 1.0 - smoothstep( 0.0, 0.08, min( abs( y + 0.03 ), abs( y - 1.03 ) ) ) ); c = c * 0.45 + ( i == 0 ? GOLD : DEBT ) * ( word * 1.15 + edge * 0.5 + 0.03 ) * min( 1.0, uLit.x + uLit.y ); } }
        float line = abs( fract( h + 0.5 ) - 0.5 ); c += COLD * 0.5 * uLit.x * ( 1.0 - smoothstep( 0.006, 0.022, line ) ) * step( 5.2, h ) * ( 0.5 + 0.5 * step( 0.5, fract( vAt.x * 3.8 + t * 0.4 * ( mod( floor( h + 0.5 ), 2.0 ) * 2.0 - 1.0 ) ) ) );
        // haze full of light the further down it goes
        c = mix( c, hue * ( 0.3 * uLit.x + 0.3 * uLit.y ), 0.5 * pow( max( 0.0, low ), 5.0 ) ); gl_FragColor = vec4( c, 1.0 );
      }`,
  }));
}

const TURNED = /* glsl */`
attribute vec4 aAt, aBy; uniform float uUnit;
/** Nose up, over the side, and around. */
vec3 turned( vec3 p ) { float a = aBy.x, b = aBy.y, c = aAt.w; p.yz = vec2( p.y * cos( a ) - p.z * sin( a ), p.y * sin( a ) + p.z * cos( a ) ); p.xy = vec2( p.x * cos( b ) - p.y * sin( b ), p.x * sin( b ) + p.y * cos( b ) ); p.xz = vec2( p.x * cos( c ) + p.z * sin( c ), p.z * cos( c ) - p.x * sin( c ) ); return p; }`;
const LIES = /* glsl */`
#include <fog_pars_vertex>
varying vec3 vThrough, vSpot, vP, vN; varying vec2 vUv; varying float vOwn;
void main() { vec3 p = position * uUnit * aBy.z; vP = p; vUv = uv; vOwn = aBy.w; vN = turned( normal ); vSpot = turned( p ) + aAt.xyz; gl_Position = sunk( vSpot, vThrough ); vec4 mvPosition = viewMatrix * modelMatrix * vec4( vSpot, 1.0 );
  #include <fog_vertex>
}`;
/** Broken ground around the rim, lit by the hole. `aAt`: place and turn; `aBy`: nose up, over the side, metres long, and how grey it is. */
export function rockLook(d: Disposer, { uniforms: { uTime, uGlow, uHaze } }: Shared, h: Hole, { rock, rough }: Art, unit: number): ShaderMaterial {
  return d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, uUnit: { value: unit }, ...own(h), tRock: { value: rock }, tRough: { value: rough }, ...fog() }, fog: true,
    vertexShader: `${SUNK} ${TURNED} ${LIES}`,
    fragmentShader: /* glsl */`
      uniform mat4 modelMatrix; uniform vec3 uHaze, uLit; uniform sampler2D tRock, tRough; varying vec3 vSpot, vP, vN; varying vec2 vUv; varying float vOwn;
      #include <fog_pars_fragment>
      ${RAGGED} ${THROUGH} ${GLOW_GLSL} ${DUSK_GLSL} ${RELIEF} ${HUE}
      void main() {
        opening(); vec3 t = texture2D( tRock, vUv ).rgb, m = texture2D( tRough, vUv ).rgb, n = relief( vSpot - uHole.xyz, vUv, normalize( vN ), ( m.rg * 2.0 - 1.0 ) * vec2( 1.0, -1.0 ) ), to = normalize( cameraPosition - modelMatrix[ 3 ].xyz - vSpot ); float grey = dot( t, vec3( 0.3, 0.6, 0.1 ) ), up = max( 0.0, vSpot.y - uHole.y );
        vec3 paint = mix( t, vec3( grey ) * vec3( 1.0, 0.97, 0.94 ) * 1.5, vOwn ), g = glowAt( vSpot.xz + n.xz * 0.5 ), c = paint * dusk( n, g, up, m.b ) * 2.2;
        // wet from the rain, and gold from within
        vec2 in1 = uHole.xz - vSpot.xz; float far = length( in1 ), past = max( 0.0, far - uHole.w * 0.8 ); vec3 way = normalize( vec3( in1, - 0.9 ).xzy ); float wet = pow( max( 0.0, dot( reflect( - to, n ), vec3( -0.465, 0.788, 0.404 ) ) ), 22.0 );
        c += ( g * 0.5 + uHaze * 0.4 + vec3( 0.5, 0.6, 0.9 ) * wet ) * pow( clamp( 1.0 - dot( n, to ), 0.0, 1.0 ), 4.0 ) * m.b + vec3( 0.24, 0.28, 0.42 ) * wet * m.b;
        c += paint * GOLD * ( uLit.x * 1.5 + uLit.y * 2.2 ) * max( 0.0, dot( n, way ) + 0.18 ) * m.b / ( 1.0 + past * past * 1.4 );
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }`,
  }));
}
/** A bar of fine gold with its stamp. The last number of `aBy` is how much it shines by itself. */
export function barLook(d: Disposer, { uniforms: { uTime, uGlow, uHaze }, around }: Shared, h: Hole, stamp: Texture, unit: number): ShaderMaterial {
  return d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, ...around, uUnit: { value: unit }, ...own(h), tStamp: { value: stamp }, ...fog() }, fog: true,
    vertexShader: `${SUNK} ${TURNED} ${LIES}`,
    fragmentShader: /* glsl */`
      uniform mat4 modelMatrix; uniform vec3 uHaze, uLit; uniform float uNowT, uStill; uniform sampler2D tStamp; varying vec3 vSpot, vP, vN; varying vec2 vUv; varying float vOwn;
      #include <fog_pars_fragment>
      ${RAGGED} ${THROUGH} ${NOISE} ${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL} ${RELIEF} ${HUE}
      void main() {
        opening(); vec3 m = texture2D( tStamp, vUv ).rgb, n = normalize( vN ), to = normalize( cameraPosition - modelMatrix[ 3 ].xyz - vSpot ); n = relief( vSpot - uHole.xyz, vUv, n, ( m.rg * 2.0 - 1.0 ) * vec2( 1.15, -1.15 ) );
        // it was cast: no face of it is quite even, and that is what makes metal of it
        vec3 q = vP * 7.0; n = normalize( n + 0.2 * ( vec3( noise( q ), noise( q + 19.0 ), noise( q + 41.0 ) ) - 0.5 ) + 0.07 * ( vec3( noise( q * 5.0 ), noise( q * 5.0 + 19.0 ), noise( q * 5.0 + 41.0 ) ) - 0.5 ) ); vec3 r = reflect( - to, n ), g = glowAt( vSpot.xz + n.xz * 0.8 ), tint = vec3( 1.0, 0.6, 0.15 );
        float rim = pow( clamp( 1.0 - dot( n, to ), 0.0, 1.0 ), 4.0 ), line = ( r.y - 0.14 ) * 4.5, low = max( 0.0, uHole.y - vSpot.y ); vec4 city = cityIn( vSpot + modelMatrix[ 3 ].xyz, r, 2.4 ); vec3 seen = mix( mix( g * 0.6 + uHaze * 0.5, vec3( 0.07, 0.06, 0.15 ) + uHaze * 0.7, smoothstep( -0.1, 0.5, r.y ) ), city.rgb, city.a );
        vec3 c = vec3( 0.3, 0.14, 0.02 ) * dusk( n, g, 0.3, 0.9 ) * 2.0 + tint * ( seen * mix( 0.9, 1.15, rim ) + 0.8 * exp( - line * line * 2.0 ) * ( 0.3 + 0.7 * smoothstep( 0.2, 0.9, sin( atan( r.z, r.x ) * 5.0 ) ) ) + 0.5 * smoothstep( 0.72, 0.95, r.y ) + 0.05 * smoothstep( -0.2, 0.9, r.y ) ) + tint * vec3( 0.8, 0.85, 1.0 ) * 2.4 * pow( max( dot( r, vec3( -0.465, 0.788, 0.404 ) ), 0.0 ), 70.0 );
        // now and then a glint runs over it, so that nobody misses it
        // dust and soot stay in the stamp, and what stands out is rubbed bright
        c *= mix( 0.34, 1.12, smoothstep( 0.1, 0.85, m.b ) ); float run = fract( uNowT * 0.33 + vSpot.x * 0.13 ) * 5.0 - 1.0; c += tint * ( 0.05 + 1.7 * exp( - 90.0 * pow( abs( vP.x + vP.y * 0.5 - run ), 2.0 ) ) * ( 1.0 - uStill ) ) * vOwn; c += tint * GOLD * uLit.x * 0.3 * ( low > 0.0 ? 1.0 : 0.0 ) * ( 0.6 - 0.4 * n.y );
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }`,
  }));
}

/** The dirt around the rim, and the cracks in the street with the light in them. `position` holds the angle and metres from the rim; the height is that of the ground at the widest. */
export function crackLook(d: Disposer, { uniforms: { uTime, uGlow, uHaze } }: Shared, h: Hole, { rubble }: Art): ShaderMaterial {
  const look = d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, ...own(h), tRubble: { value: rubble } }, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec3 vSpot; void main() { vSpot = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */`
      uniform vec4 uHole; uniform vec3 uHaze, uLit; uniform float uNowT, uStill; uniform sampler2D tRubble; varying vec3 vSpot;
      ${RAGGED} ${NOISE} ${GLOW_GLSL} ${DUSK_GLSL} ${HUE}
      vec2 dot2( vec2 i ) { return fract( sin( vec2( dot( i, vec2( 127.1, 311.7 ) ), dot( i, vec2( 269.5, 183.3 ) ) ) ) * 43758.5453 ); }
      /** How far it is to the nearest joint between broken plates, and the number of the plate. */
      vec2 joint( vec2 p ) { vec2 i = floor( p ), f = fract( p ), best, off; float d = 8.0, own = 0.0; for ( int y = -1; y <= 1; y++ ) for ( int x = -1; x <= 1; x++ ) { vec2 g = vec2( x, y ), o = g + dot2( i + g ) - f; float k = dot( o, o ); if ( k < d ) { d = k; best = o; off = g; own = dot2( i + g ).x; } } d = 8.0; for ( int y = -2; y <= 2; y++ ) for ( int x = -2; x <= 2; x++ ) { vec2 o = off + vec2( x, y ); o += dot2( i + o ) - f; if ( dot( best - o, best - o ) > 1e-5 ) d = min( d, dot( 0.5 * ( best + o ), normalize( o - best ) ) ); } return vec2( d, own ); }
      void main() {
        vec2 p = vSpot.xz - uHole.xz; float a = atan( p.y, p.x ), r = length( p ), edge = r - uHole.w * ragged( a ), t = uNowT * ( 1.0 - 0.85 * uStill ); if ( edge < - 0.15 && uHole.w > 0.3 ) discard;
        float wild = noise( vec3( vSpot.xz * 0.9, 1.0 ) ), fine = noise( vec3( vSpot.xz * 3.1, 2.0 ) ), open = smoothstep( 0.3, 1.5, uHole.w ); vec2 bent = vSpot.xz * 0.62 + 0.24 * vec2( wild, fine ); vec2 j = joint( bent ); float reach = max( 0.0, edge ) + 1.1 * ( wild - 0.5 );
        // plates that have sunk a little are darker, the joints glow while the cracks come this far
        float front = uLit.z, near = 1.0 - smoothstep( front * 0.55, front, reach ), thin = mix( 0.008, 0.034, near * near ) * ( 0.6 + 0.8 * fine ), w = fwidth( bent.x ) + fwidth( bent.y ), core = 1.0 - smoothstep( thin, thin + w + 0.01, j.x ), deep = clamp( 1.0 - j.x / ( thin + w ), 0.0, 1.0 ), soft = exp( - j.x * 20.0 ), lip = near * ( 1.0 - smoothstep( thin, thin + 0.07, j.x ) );
        float dirt = open * ( 1.0 - smoothstep( 0.2, 2.3, reach + 0.7 * ( fine - 0.5 ) ) ); vec3 earth = texture2D( tRubble, vSpot.xz * 0.42 ).rgb * vec3( 0.8, 0.72, 0.66 ), g = glowAt( vSpot.xz );
        float shade = near * ( 0.18 + 0.3 * j.y ), pulse = 0.75 + 0.25 * sin( t * 3.0 - reach * 2.4 ); vec3 hue = mix( GOLD, DEBT, smoothstep( 0.1, 0.9, reach / max( front, 0.1 ) ) );
        vec3 c = earth * dusk( vec3( 0.0, 1.0, 0.0 ), g, 0.0, 0.7 ) * 1.5 * dirt + earth * GOLD * ( uLit.x * 0.5 + uLit.y ) * dirt * exp( - max( 0.0, edge ) * 1.5 ); float solid = max( max( dirt, shade * ( 1.0 - dirt ) ), 0.8 * lip ); c *= 1.0 - 0.75 * lip;
        c += hue * near * ( core * mix( 0.22, 0.85, deep * deep ) + soft * 0.1 ) * pulse * ( 0.55 + 0.45 * uLit.x + uLit.y ) * ( 1.0 - 0.6 * dirt );
        gl_FragColor = vec4( c, max( solid, core * near ) );
      }`,
  }));
  look.polygonOffset = true; look.polygonOffsetFactor = -2; look.polygonOffsetUnits = -2; return look;
}

/** Notes of a currency that nobody has: they are drawn into the hole, or thrown out of it. */
export function notes(d: Disposer, h: Hole, many: number, out: boolean): { mesh: Mesh; /** how many of them fly; thrown out: seconds since then */ power: { value: number }; /** thrown out: from where, and how many of them */ from: { value: Vector4 } } {
  const power = { value: 0 }, from = { value: new Vector4() }, g = new InstancedBufferGeometry(), flat = d.add(new PlaneGeometry(0.62, 0.3, 5, 2)); g.index = flat.index; for (const k of ['position', 'uv']) g.setAttribute(k, flat.getAttribute(k));
  g.setAttribute('aSeed', new InstancedBufferAttribute(Float32Array.from({ length: many * 4 }, (_, i) => { const v = Math.sin(i * 91.7 + 3.1) * 43758.5453; return v - Math.floor(v); }), 4)); g.instanceCount = many; d.add(g);
  const art = canvasTexture(d, 512, 248, (c, w, hi) => {
    const sky = c.createLinearGradient(0, 0, w, hi); sky.addColorStop(0, '#cfe6d2'); sky.addColorStop(0.5, '#f4ecc9'); sky.addColorStop(1, '#d9c7e6'); c.fillStyle = sky; c.fillRect(0, 0, w, hi); c.strokeStyle = '#2f6b57'; c.lineWidth = 1.2; c.globalAlpha = 0.5;
    for (let k = 0; k < 26; k++) { c.beginPath(); for (let x = 0; x <= w; x += 6) { const y = hi / 2 + Math.sin(x * 0.021 + k * 0.24) * (22 + k * 3.4); if (x) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); } c.globalAlpha = 1; c.lineWidth = 7; c.strokeRect(10, 10, w - 20, hi - 20); c.lineWidth = 2; c.strokeRect(20, 20, w - 40, hi - 40);
    write(c, tr('SCHULDSCHEIN'), w / 2, hi * 0.24, 40, w * 0.7, '#1f4d3f', 900); write(c, '1 000 000 000', w / 2, hi * 0.54, 74, w * 0.84, '#8c1d4a', 900); write(c, tr('Bundesamt für spätere Generationen'), w / 2, hi * 0.82, 27, w * 0.8, '#1f4d3f', 700);
  }); art.anisotropy = 4;
  const look = d.add(new ShaderMaterial({ uniforms: { ...own(h), uPower: power, uFrom: from, tArt: { value: art } }, side: DoubleSide,
    vertexShader: /* glsl */`
      ${SUNK} ${RAGGED} attribute vec4 aSeed; uniform float uNowT, uStill, uPower; uniform vec4 uFrom; varying vec3 vThrough, vN; varying vec2 vUv; varying float vLow;
      void main() {
        vec3 at; float there, spin; vec4 s = aSeed;
        ${out ? /* glsl */`
        // thrown out: up fast, and down as slowly as paper does
        float t = max( 0.0, uPower - s.z * 0.5 ), up = mix( 7.0, 15.0, s.y ) * mix( 0.55, 1.0, uFrom.w ), air = 1.0 - exp( - t * 1.5 ); there = step( 0.001, t ) * step( s.w, uFrom.w ) * ( 1.0 - smoothstep( 5.0, 7.5, uPower ) ); float a = s.x * 6.28318, far = mix( 1.0, 9.0, s.w ) * mix( 0.4, 1.0, uFrom.w );
        at = uFrom.xyz + vec3( cos( a ) * far * air, up * air * 0.8 - 1.5 * t + 0.5 * sin( t * 2.0 + s.y * 9.0 ), sin( a ) * far * air ); at.y = max( at.y, lidAt( at.xz ) + 0.04 ); spin = t * ( 2.0 + 3.0 * s.z );`
      : /* glsl */`
        float f = fract( s.x + uNowT * ( 0.1 + 0.05 * s.y ) * mix( 1.0, 0.12, uStill ) ), high = max( 0.0, 1.0 - f / 0.45 ), low = max( 0.0, ( f - 0.45 ) / 0.55 ), a = s.y * 6.28318 + f * 10.0 + low * low * 9.0, r = uHole.w * ( 0.3 + 0.48 * s.z + ( 0.5 + 0.5 * s.w ) * high * high ) * ( 1.0 - 0.55 * low );
        at = vec3( uHole.x + cos( a ) * r, 0.0, uHole.z + sin( a ) * r ); at.y = lidAt( at.xz ) + ( 1.0 + 3.4 * s.w ) * high * ( 2.0 - high ) * high + 0.12 * high - ${(DEEP * 0.84).toFixed(2)} * low * low - 0.3 * low; there = step( s.w * 0.97, uPower ) * smoothstep( 0.0, 0.07, f ) * ( 1.0 - smoothstep( 0.93, 1.0, f ) ); spin = uNowT * ( 1.0 + 2.0 * s.z ) + s.x * 40.0;`}
        vec3 p = position; p.z += 0.07 * sin( p.x * 8.0 + spin * 2.0 ); p *= there * mix( 0.8, 1.15, s.z ); float c = cos( spin ), n = sin( spin ), e = cos( spin * 0.7 + s.y * 6.0 ), k = sin( spin * 0.7 + s.y * 6.0 ); vec3 q = vec3( p.x, p.y * c - p.z * n, p.y * n + p.z * c ), m = vec3( 0.0, - n, c ); q.xz = vec2( q.x * e + q.z * k, q.z * e - q.x * k ); m.xz = vec2( m.x * e + m.z * k, m.z * e - m.x * k );
        vN = m; vUv = uv; vLow = lidAt( at.xz ) - at.y; gl_Position = sunk( at + q, vThrough );
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uLit; uniform sampler2D tArt; varying vec3 vN; varying vec2 vUv; varying float vLow; ${RAGGED} ${THROUGH} ${HUE}
      void main() { opening(); vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1.0 : -1.0 ), t = texture2D( tArt, gl_FrontFacing ? vUv : vec2( 1.0 - vUv.x, vUv.y ) ).rgb; float below = ( 1.0 - smoothstep( -1.0, 2.5, - vLow ) ), low = clamp( vLow / ${DEEP.toFixed(1)}, 0.0, 1.0 );
        gl_FragColor = vec4( t * ( ${out ? 'vec3( 0.85, 0.66, 0.42 )' : 'vec3( 0.3, 0.28, 0.38 )'} * ( 0.65 + 0.35 * n.y ) * ( 1.0 - low ) + mix( GOLD, DEBT, low ) * ( uLit.x + uLit.y ) * ( 0.24 - 0.16 * n.y ) * below ), 1.0 ); }`,
  }));
  const mesh = new Mesh(g, look); mesh.frustumCulled = false; mesh.visible = false; return { mesh, power, from };
}

/** Light that stands in the air over the opening: a cone of it in the dust, in streaks that turn. The shape is one wide and one high. */
export function shineLook(d: Disposer, h: Hole): { look: ShaderMaterial; power: { value: number } } {
  const power = { value: 0 }; return { power, look: d.add(new ShaderMaterial({ uniforms: { uPower: power, uNowT: h.time, uStill, uLit: h.lit }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: 'varying vec3 vV, vN; varying vec2 vUv; void main() { vUv = uv; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vV = - p.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * p; }',
    fragmentShader: /* glsl */`uniform float uPower, uNowT, uStill; uniform vec3 uLit; varying vec3 vV, vN; varying vec2 vUv; ${HUE}
      void main() { float t = uNowT * ( 1.0 - 0.85 * uStill ), face = abs( dot( normalize( vV ), normalize( vN ) ) ), a = vUv.x * 6.28318, rays = 0.55 + 0.45 * sin( a * 9.0 + t * 0.7 ) * sin( a * 5.0 - t * 0.45 + 1.0 ), up = pow( max( 0.0, 1.0 - vUv.y ), 1.7 ) * smoothstep( 0.0, 0.3, vUv.y ) * 1.4, dust = 0.8 + 0.2 * sin( vUv.y * 24.0 - t * 2.0 + a * 4.0 );
        gl_FragColor = vec4( mix( GOLD, DEBT, 0.55 * vUv.y ) * 0.3 * up * rays * dust * face * face * smoothstep( 3.0, 13.0, length( vV ) ) * ( uPower + uLit.y ), 1.0 ); }` })) };
}
/** Writing that runs around the hole in the air. From within one sees it from behind, and fainter; whoever looks down into the hole or stands right below it sees past it. */
export function bandLook(d: Disposer, h: Hole, art: Texture): { look: ShaderMaterial; power: { value: number }; hue: { value: Vector3 } } {
  const power = { value: 0 }, hue = { value: new Vector3(1, 1, 1) }; return { power, hue, look: d.add(new ShaderMaterial({ uniforms: { uPower: power, uHue: hue, uNowT: h.time, uStill, tArt: { value: art } }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: 'varying vec2 vUv; varying float vLow; void main() { vUv = uv; vec3 p = ( modelMatrix * vec4( position, 1.0 ) ).xyz, to = cameraPosition - p; float l = length( to ); vLow = ( 1.0 - smoothstep( 0.2, 0.5, to.y / l ) ) * smoothstep( 3.0, 8.0, l ); gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); }',
    fragmentShader: /* glsl */`uniform float uPower, uNowT, uStill; uniform vec3 uHue; uniform sampler2D tArt; varying vec2 vUv; varying float vLow;
      void main() { float t = uNowT * ( 1.0 - 0.8 * uStill ), w = fwidth( vUv.y ) * 26.0, lines = mix( 0.84, 0.7 + 0.3 * sin( vUv.y * 163.0 ), 1.0 - smoothstep( 0.3, 1.0, w ) ), edge = ( 1.0 - smoothstep( 0.0, 0.05, min( vUv.y, 1.0 - vUv.y ) ) ), sweep = exp( - 400.0 * pow( abs( fract( vUv.x + t * 0.11 ) - 0.5 ), 2.0 ) ); vec3 c = texture2D( tArt, vec2( vUv.x * 2.0 + t * 0.02, vUv.y ) ).rgb * ( 1.6 + 1.2 * sweep ) * lines + vec3( 0.9, 0.5, 0.12 ) * ( 0.55 * edge + 0.02 + 0.05 * sweep );
        gl_FragColor = vec4( c * uHue * uPower * vLow * ( gl_FrontFacing ? 1.0 : 0.22 ), 1.0 ); }` })) };
}
/** A column of light over every bar that lies there. */
export const glintLook = (d: Disposer, h: Hole): ShaderMaterial => d.add(new ShaderMaterial({ uniforms: { uNowT: h.time, uStill }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
  vertexShader: 'attribute vec4 aAt, aBy; varying vec2 vUv; varying vec3 vV, vN; varying float vOwn; void main() { vUv = uv; vOwn = aBy.w; vec4 p = modelViewMatrix * vec4( position * vec3( 1.0, aBy.z, 1.0 ) + aAt.xyz, 1.0 ); vV = - p.xyz; vN = mat3( viewMatrix ) * normal; gl_Position = projectionMatrix * p; }',
  fragmentShader: 'uniform float uNowT, uStill; varying vec2 vUv; varying vec3 vV, vN; varying float vOwn; void main() { float face = abs( dot( normalize( vV ), normalize( vN ) ) ), up = 1.0 - vUv.y, rise = 0.6 + 0.4 * sin( vUv.y * 20.0 - uNowT * 4.0 * ( 1.0 - uStill ) ); gl_FragColor = vec4( vec3( 1.5, 0.8, 0.16 ) * 0.28 * up * up * up * smoothstep( 0.0, 0.12, vUv.y ) * rise * face * face * vOwn, 1.0 ); }' }));

export interface Art { rubble: Texture; layers: Texture; earth: Texture; rock: Texture; rough: Texture; stamp: Texture }
export interface Pieces { art: Art; rocks: readonly { near: Mesh; far: Mesh }[]; bar: Mesh }
/** The files of it; `low`: a quarter of the pictures. They are read anew for every show and given back with it. */
export async function piecesOf(d: Disposer, low: boolean, gone: () => boolean): Promise<Pieces | null> {
  const load = (name: string) => new TextureLoader().loadAsync(assetUrl(holeAsset(name, low))), [all, rubble, layers, earth, rock, rough, stamp] = await Promise.all([read('assets/hole/hole.glb'), load('rubble'), load('layers'), load('earth-n'), load('rock'), load('rock-n'), load('bar')]), pics = [rubble, layers, earth, rock, rough, stamp];
  if (gone()) { for (const t of pics) t.dispose(); return null; }
  for (const t of [rubble, layers, rock]) t.colorSpace = SRGBColorSpace; for (const t of [rubble, layers, earth]) t.wrapS = t.wrapT = RepeatWrapping; for (const t of pics) { t.flipY = false; t.anisotropy = low ? 2 : 8; t.needsUpdate = true; d.add(t); }
  const from = (name: string) => { const m = all.get(name); if (!m) throw new Error(`Modell fehlt: ${name}`); return m; };
  return { art: { rubble, layers, earth, rock, rough, stamp }, rocks: ['rock_07', 'rock_09'].map((n) => ({ near: from(n), far: from(`${n}-far`) })), bar: from('bar') };
}
export const holeAsset = (name: string, low: boolean): string => `assets/hole/${name}${low ? '-low' : ''}.webp`;
