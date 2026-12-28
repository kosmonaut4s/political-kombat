import { AdditiveBlending, Color, DoubleSide, type IUniform, MeshLambertMaterial, MeshStandardMaterial, ShaderMaterial } from 'three';
import { NEON, SURF } from '../../city/format';
import { GLOW_GLSL } from './shared';
import { FINE, TRACE_REACH } from './StreetsTexture';

/** 0: phones, without anything that costs much per pixel. 1: the mirror only shows the figures. 2: it shows the city. */
export type Level = 0 | 1 | 2;
export type Uniforms = Record<'uTime' | 'uGlow' | 'uFine' | 'uFloor' | 'uMe' | 'tRefl' | 'uReflMatrix' | 'uReflLod', IUniform>;

const vec = (c: readonly number[]) => `vec3( ${c.map((v) => v.toFixed(3)).join(', ')} )`, layer = ([l, tile]: readonly [number, number]) => `${l}.0, 1.0 / ${tile.toFixed(2)}`;

const COMMON = (level: Level) => /* glsl */`
#define LEVEL ${level}
uniform mediump sampler2DArray uFine; uniform float uTime, uFloor;
const vec3 PINK = ${vec(NEON[0])}, CYAN = ${vec(NEON[1])}, TEAL = vec3( 0.01, 0.62, 0.5 );
vec2 gDx, gDy;
/** a layer of the fine picture; the slopes are handed over because this is used inside of branches */
vec4 fine( vec2 p, float l, float s ) { return textureGrad( uFine, vec3( p * s, l ), gDx * s, gDy * s ); }
float cover( float d, float f ) { return clamp( d / f + 0.5, 0.0, 1.0 ); }
/** a line of half the width w; thinner than a pixel it gets darker instead of breaking up */
float line( float d, float w, float f ) { return clamp( ( w - abs( d ) ) / f + 0.5, 0.0, 1.0 ) * min( 1.0, 2.0 * w / f ); }
vec2 hash2( vec2 c ) { return fract( sin( vec2( dot( c, vec2( 127.1, 311.7 ) ), dot( c, vec2( 269.5, 183.3 ) ) ) ) * 43758.5453 ); }
/** 0 around the memorial and on the streets beside it, where nothing shines that has no reason to */
float loud( vec2 p ) { vec2 d = max( vec2( -200.0, 485.0 ) - p, p - vec2( 70.0, 645.0 ) ); return smoothstep( 14.0, 36.0, max( d.x, d.y ) ); }
/** lights that run along something, u in metres */
float comet( float u, float gap ) { return exp( -9.0 * fract( u / gap ) ); }
${GLOW_GLSL}
/** what a wet surface shows where there is no mirror image: haze, and the lamps behind it drawn out towards the viewer */
vec3 city( vec2 p, vec3 eye, float reach ) {
  vec2 away = -eye.xz / max( length( eye.xz ), 0.001 ) * reach;
  #if LEVEL > 0
  vec3 g = glowAt( p + away * 0.4 ) * 0.4 + glowAt( p + away ) * 0.35 + glowAt( p + away * 2.1 ) * 0.3;
  #else
  vec3 g = glowAt( p + away * 0.8 ) * 0.9;
  #endif
  return fogColor * ( 1.9 - 1.2 * eye.y ) + g * 0.55;
}
#if LEVEL > 0
varying vec4 vMir; uniform sampler2D tRefl; uniform float uReflLod;
/** the mirror image, drawn out upwards and downwards the rougher the ground is; alpha fades it out at the edges of the picture */
vec4 mirror( vec2 push, float rough ) {
  vec2 at = vMir.xy / vMir.w + push; float lod = 0.4 + rough * uReflLod, st = 0.003 + rough * 0.045;
  vec4 c = textureLod( tRefl, at, lod ) * 0.24;
  for ( int i = 1; i < 4; i ++ ) { vec2 o = vec2( 0.0, st * float( i ) * ( 0.8 + 0.2 * float( i ) ) ); c += ( textureLod( tRefl, at + o, lod ) + textureLod( tRefl, at - o, lod ) ) * ( 0.26 - 0.066 * float( i ) ); }
  return vec4( c.rgb, smoothstep( -0.02, 0.05, at.y ) * ( 1.0 - smoothstep( 0.95, 1.02, at.y ) ) );
}
#endif`;

const VERTEX = (level: Level) => ({
  pars: `varying vec3 vP; varying vec2 vAt; ${level ? 'varying vec4 vMir; uniform mat4 uReflMatrix;' : ''}`,
  main: `vAt = position.xz; vP = vec3( position.x + modelMatrix[ 3 ].x, position.y, position.z + modelMatrix[ 3 ].z ); ${level ? 'vMir = uReflMatrix * vec4( vP.x, 0.0, vP.z, 1.0 );' : ''}`,
});

const SURFACE = /* glsl */`
uniform sampler2D uSurf;
/** metres to the edge of road, grass and water, positive inside, and to the middle of the road */
vec4 metres( vec4 s ) { return ( s * 255.0 - vec4( 128.0, 128.0, 128.0, 0.0 ) ) / 8.0; }
vec4 plain( vec2 at ) { return metres( textureLod( uSurf, ( at * 2.0 + 0.5 ) / ${SURF}.0, 0.0 ) ); }
/** the same without the kinks between the samples, which stand half a metre apart */
vec4 smoothed( vec2 at ) {
  vec2 q = at * 2.0, i = floor( q ), f = q - i, g = 1.0 - f, w0 = g * g * g / 6.0, w1 = ( 4.0 - 3.0 * f * f * ( 2.0 - f ) ) / 6.0, w3 = f * f * f / 6.0, a = w0 + w1, b = 1.0 - a;
  vec2 l = ( i - 0.5 + w1 / a ) / ${SURF}.0, h = ( i + 1.5 + w3 / b ) / ${SURF}.0;
  return metres( ( textureLod( uSurf, l, 0.0 ) * a.x + textureLod( uSurf, vec2( h.x, l.y ), 0.0 ) * b.x ) * a.y + ( textureLod( uSurf, vec2( l.x, h.y ), 0.0 ) * a.x + textureLod( uSurf, h, 0.0 ) * b.x ) * b.y );
}`;

const GROUND = /* glsl */`
// metres from the eye, and from the kerb, within which the edges of a road are worked out properly
#define FINE_AT ( LEVEL > 0 ? 70.0 : 32.0 )
#define FINE_TO ( LEVEL > 0 ? 4.6 : 1.5 )
varying vec3 vP; varying vec2 vAt;
vec3 gAlb, gEmit; vec2 gN; float gRough, gFar;
void ground() {
  vec2 p = vP.xz; gDx = dFdx( p ); gDy = dFdy( p ); gFar = length( vViewPosition );
  vec4 d = metres( texture2D( uSurf, ( vAt * 2.0 + 0.5 ) / ${SURF}.0 ) );
  #if LEVEL > 0
  if ( gFar < FINE_AT ) d = mix( smoothed( vAt ), d, smoothstep( 45.0, 70.0, gFar ) );
  #endif
  // which side of the road this is. The edge was measured in steps of a quarter of a metre: the mean along it makes a straight line of them again
  vec2 g = vec2( 0.0, 1.0 ); float firm = 1.0;
  if ( abs( d.r ) < FINE_TO && gFar < FINE_AT * 2.0 ) {
    g = vec2( plain( vAt + vec2( 1.2, 0.0 ) ).r - plain( vAt - vec2( 1.2, 0.0 ) ).r, plain( vAt + vec2( 0.0, 1.2 ) ).r - plain( vAt - vec2( 0.0, 1.2 ) ).r ); firm = length( g ); g /= max( firm, 0.01 );
    // small in the middle of something narrow, which has no sides
    firm = smoothstep( 0.9, 1.7, firm );
    vec2 t = vec2( - g.y, g.x ); float even = ( d.r + plain( vAt + t * 0.8 ).r + plain( vAt - t * 0.8 ).r + plain( vAt + t * 1.6 ).r + plain( vAt - t * 1.6 ).r ) / 5.0;
    d.r = mix( d.r, even, firm * ( 1.0 - smoothstep( FINE_TO * 0.8, FINE_TO, abs( d.r ) ) ) * ( 1.0 - smoothstep( FINE_AT * 0.65, FINE_AT, gFar ) ) );
  }
  float hue = smoothstep( -0.12, 0.12, dot( g, vec2( 0.6, 0.8 ) ) ), along = abs( g.x ) > abs( g.y ) ? vP.z : -vP.x;
  vec4 f = max( fwidth( d ), vec4( 0.004 ) );
  if ( d.b > 0.18 ) discard;
  // the streets of the old town are turned by five degrees and a half, and so are its slabs
  vec2 r = mat2( 0.9954, 0.0958, -0.0958, 0.9954 ) * p; vec2 fr = fwidth( r ); float pix = max( fr.x, fr.y ), q = loud( p );
  vec4 big = fine( p, 0.0, 1.0 / 71.0 ), mid = fine( p.yx, 0.0, 1.0 / 17.0 );
  vec3 light = glowAt( p );
  float road = cover( d.r, f.r ), lawn = cover( d.g + ( mid.a - 0.5 ) * 0.35, f.g ) * ( 1.0 - road ), pool = 0.0, high = 0.5;
  gAlb = gEmit = vec3( 0.0 ); gN = vec2( 0.0 ); gRough = 0.5;

  vec3 side = mix( PINK, CYAN, hue ) * ( 1.0 - 0.75 * smoothstep( 50.0, 220.0, gFar ) );

  if ( road > 0.0 ) {
    vec4 a = fine( p, ${layer(FINE.tar)} ); float wide = d.a + d.r;
    vec3 alb = vec3( 0.017, 0.0155, 0.015 ) * ( 0.4 + a.b ) * ( 0.65 + 0.7 * big.g ); float rough = mix( 0.5, 0.3, mid.g ); vec3 emit = vec3( 0.0 );
    // places where the road was mended
    vec2 c = floor( r / 9.0 ), h = hash2( c ), e = abs( r - ( c + 0.35 + 0.3 * h ) * 9.0 ) - vec2( 0.7 + 2.0 * h.y, 0.5 + 1.2 * h.x ); float mend = max( e.x, e.y );
    if ( h.x > 0.55 ) { alb *= mix( 1.0, 0.55, cover( -mend, pix ) ); rough -= 0.1 * cover( -mend, pix ); alb *= 1.0 - 0.6 * line( mend, 0.025, pix ); }
    pool = smoothstep( 0.66, 0.84, big.r * 0.45 + mid.r * 0.55 + 0.14 * exp( -d.r * 1.3 ) + 0.05 * ( 0.5 - a.a ) );
    // paint in the middle, and between the lanes of a wide road
    float bar = 0.0;
    if ( d.a + d.r > 2.7 && gFar < FINE_AT * 2.0 && d.g < -1.0 && ( d.a < 0.7 || ( LEVEL > 0 && abs( d.r - 3.4 ) < 0.4 ) ) ) {
      float lane = d.a > 2.4 ? d.r - 3.4 : 9.0, u = along; vec2 w = abs( gDx ) + abs( gDy );
      if ( d.a < 0.7 ) {
        // the distance has a kink right there, so that it takes one from each side to say where the middle is
        bool across = plain( vAt + vec2( 1.0, 0.0 ) ).a + plain( vAt - vec2( 1.0, 0.0 ) ).a > plain( vAt + vec2( 0.0, 1.0 ) ).a + plain( vAt - vec2( 0.0, 1.0 ) ).a; vec2 o = across ? vec2( 1.0, 0.0 ) : vec2( 0.0, 1.0 ), t = o.yx; lane = 0.0;
        for ( int i = -1; i < 2; i ++ ) { vec2 c = vAt + t * float( i ) * 0.9; lane += ( plain( c + o ).a - plain( c - o ).a ) / 6.0; }
        u = across ? p.y : p.x;
      }
      bar = line( lane, 0.065, max( pix * 0.25, max( f.r, f.a ) ) ) * cover( 1.5 - abs( mod( u, 7.5 ) - 3.75 ), max( w.x, w.y ) );
    }
    // people cross here: marked by Streets.add as grass within a road, which exists nowhere else, and measured across instead of to the middle
    float walk = cover( d.g, f.g ) * cover( d.r - 0.7, f.r ), beam = cover( 0.28 - abs( fract( d.a / 1.1 ) - 0.5 ) * 1.1, f.a );
    float worn = smoothstep( 0.2, 0.5, a.b * 0.5 + fine( p, 0.0, 1.0 / 5.0 ).a * 0.6 ); bar = max( bar, walk * beam * 0.7 ) * worn;
    alb = mix( alb, vec3( 0.34, 0.35, 0.38 ), bar * 0.8 ); rough = mix( rough, 0.42, bar ); pool *= 1.0 - 0.6 * bar;
    emit += bar * vec3( 0.05, 0.06, 0.08 ) + walk * beam * q * mix( CYAN, vec3( 0.5, 0.8, 1.0 ), 0.35 ) * ( 0.22 + 0.5 * smoothstep( 0.8, 1.0, sin( along * 0.9 + d.a * 1.1 - uTime * 2.2 ) ) );
    // light along the kerb
    float rim = d.r - 0.34; emit += side * q * firm * ( line( rim, 0.024, f.r ) * ( 1.5 + 5.0 * comet( along + uTime * 11.0, 64.0 ) ) + exp( -abs( rim ) * 4.5 ) * 0.05 );
    alb *= 0.45 + 0.55 * smoothstep( 0.0, 0.16, d.r );
    gAlb += alb * road; gRough = mix( gRough, rough, road ); gN += ( a.rg - 0.5 ) * 0.42 * road; gEmit += emit * road;
  }
  float walk = 1.0 - road - lawn;
  if ( walk > 0.0 ) {
    // slabs in the middle of a pavement and small stones on both sides of them; a square is laid out in fields
    float open = smoothstep( 5.5, 6.5, -d.r ) * smoothstep( 1.5, 2.5, -d.g ), run = cover( -d.r - 1.5, f.r ) * cover( 3.6 + d.r, f.r ) * firm, slab = max( run, open );
    vec2 field = abs( fract( r / 8.0 ) - 0.5 ) * 8.0; float band = 4.0 - max( field.x, field.y );
    #if LEVEL > 0
    vec4 a = mix( fine( r, ${layer(FINE.mosaic)} ), fine( r, ${layer(FINE.slab)} ), slab * cover( band - 0.3, pix ) );
    #else
    vec4 a = slab > 0.5 ? fine( r, ${layer(FINE.slab)} ) : fine( r, ${layer(FINE.mosaic)} );
    #endif
    vec3 alb = mix( vec3( 0.044, 0.044, 0.05 ), vec3( 0.074, 0.069, 0.07 ), slab ) * ( 0.25 + a.b ) * ( 0.7 + 0.5 * big.g ); float rough = mix( 0.52, 0.34, big.r ) + 0.12 * ( a.b - 0.5 ); vec3 emit = vec3( 0.0 );
    alb *= mix( 1.0, 0.5, open * cover( 0.3 - band, pix ) );
    // the kerb is a long stone of its own
    float kerb = cover( d.r + 0.3, f.r ); alb = mix( alb, vec3( 0.1, 0.096, 0.095 ) * ( 0.6 + 0.4 * mid.a ) * ( 1.0 - 0.8 * line( d.r + 0.29, 0.015, f.r ) ) * ( 1.0 - 0.7 * line( fract( along ) - 0.5, 0.012, pix ) ), kerb ); rough = mix( rough, 0.3, kerb );
    emit += side * q * kerb * exp( d.r * 7.0 ) * 0.12;
    pool = max( pool, smoothstep( 0.74, 0.88, big.r * 0.6 + mid.g * 0.4 + 0.12 * ( 0.6 - a.a ) ) * ( 1.0 - kerb ) );
    // traces of light in the joints, here and there; on a square everywhere
    float some = max( smoothstep( 0.62, 0.72, big.g ), open * 0.8 ) * ( 1.0 - kerb ) * q * smoothstep( 0.4, 0.8, -d.r );
    if ( some > 0.0 ) {
      vec4 t = fine( r, ${layer(FINE.trace)} ); float w = t.a * ${TRACE_REACH.toFixed(2)}, thin = max( abs( t.r - 0.5 ) * ${(TRACE_REACH * 2).toFixed(2)}, w - 0.05 ), on = comet( t.g * 9.0 - uTime * 1.6 + t.b * 40.0, 14.0 );
      vec3 tint = mix( CYAN, mix( PINK, vec3( 0.42, 0.08, 1.0 ), 0.5 ), step( 0.62, t.b ) );
      emit += tint * some * ( line( thin, 0.007, max( pix, 0.005 ) ) * ( 0.55 + 6.0 * on ) + exp( -w * 11.0 ) * ( 0.02 + 0.16 * on ) * ( 1.0 - smoothstep( 0.2, ${TRACE_REACH.toFixed(2)}, w ) ) );
    }
    gAlb += alb * walk; gRough = mix( gRough, rough, walk ); gN += ( a.rg - 0.5 ) * ( 0.9 - 0.4 * slab ) * ( 1.0 - kerb ) * walk; gEmit += emit * walk; high = a.a;
  }
  if ( lawn > 0.0 ) {
    vec4 a = fine( p, ${layer(FINE.grass)} ); float bare = smoothstep( 0.6, 0.85, big.r );
    vec3 alb = mix( vec3( 0.016, 0.034, 0.02 ), vec3( 0.034, 0.029, 0.024 ), bare ) * ( 0.2 + 1.5 * a.b ) * ( 0.4 + 0.6 * big.g + 0.6 * mid.r );
    // it shines a little by itself, in waves that walk over the lawn
    float wave = 0.5 + 0.5 * sin( p.x * 0.11 + p.y * 0.07 + big.g * 9.0 - uTime * 0.5 ), tip = smoothstep( 0.55, 0.95, a.a );
    gEmit += lawn * q * TEAL * ( 1.0 - bare ) * ( tip * ( 0.004 + 0.07 * wave * wave * smoothstep( 0.5, 0.95, mid.g ) ) + 0.7 * smoothstep( 0.965, 0.99, mid.b ) * smoothstep( 0.8, 1.0, a.a ) * wave );
    gAlb += alb * lawn; gRough = mix( gRough, 0.85, lawn ); gN += ( a.rg - 0.5 ) * 1.3 * lawn; pool *= 1.0 - lawn;
  }
  // the edge above the water is covered with a stone
  float bank = cover( d.b + 0.35, f.b ); gAlb = mix( gAlb, vec3( 0.13 ), bank ); gRough = mix( gRough, 0.36, bank ); pool *= 1.0 - bank;
  // water in the joints and over everything that lies deep enough
  gRough = mix( gRough, 0.16, ( 1.0 - lawn ) * ( 1.0 - smoothstep( 0.2, 0.5, high ) ) * 0.7 );
  gAlb *= 1.0 - 0.55 * pool; gN *= 1.0 - pool; gRough = mix( gRough, 0.035, pool );
  gEmit += gAlb * light * 1.7;
  #if LEVEL == 0
  // the sky that the better levels get from their environment map
  gEmit += gAlb * vec3( 0.3, 0.3, 0.5 );
  #endif
}`;

const SHEEN = /* glsl */`
{
  vec3 eye = inverseTransformDirection( normalize( vViewPosition ), viewMatrix ); vec3 up = normalize( vec3( gN.x, 1.0, gN.y ) );
  float shine = ( 0.04 + 0.96 * pow( 1.0 - saturate( dot( up, eye ) ), 4.0 ) ) * pow( 1.0 - gRough, 2.0 ) * 1.3;
  vec3 seen = city( vP.xz, eye, 5.0 + gFar * 0.35 );
  #if LEVEL > 0
  // the mirror lies where the player stands: a slope of more than a few in a hundred would show something wrong
  vec4 m = mirror( ( viewMatrix * vec4( up.x, 0.0, up.z, 0.0 ) ).xz * vec2( 0.05, 0.09 ), gRough ); m.a *= 1.0 - smoothstep( 0.025, 0.08, abs( vP.y - uFloor ) / max( gFar, 1.0 ) );
  seen = mix( seen, LEVEL > 1 ? m.rgb : seen + m.rgb, m.a );
  #endif
  outgoingLight += seen * shine;
}
#include <opaque_fragment>`;

/** Everything one can walk on. There is one material for each piece, because of its picture, but they all share a program. */
export function groundMaterial(level: Level, u: Uniforms, surf: IUniform): MeshStandardMaterial | MeshLambertMaterial {
  const mat = level ? new MeshStandardMaterial() : new MeshLambertMaterial(), v = VERTEX(level);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uSurf: surf });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${v.pars}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${v.main}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${COMMON(level)}${SURFACE}`).replace('void main() {', `${GROUND}\nvoid main() {`)
      .replace('#include <color_fragment>', 'ground(); diffuseColor.rgb = gAlb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max( gRough, 0.12 );')
      .replace('#include <normal_fragment_maps>', level ? 'normal = normalize( normal + ( viewMatrix * vec4( gN.x, 0.0, gN.y, 0.0 ) ).xyz );' : '')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEmit;')
      .replace('#include <opaque_fragment>', SHEEN);
  };
  mat.customProgramCacheKey = () => `pk-ground-${level}`;
  return mat;
}

const PROJECT = 'vec4 mvPosition = viewMatrix * modelMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mvPosition;';

/** Spree and ponds. `uSurf` is set for each piece before it is drawn. */
export const waterMaterial = (level: Level, u: Uniforms) => new ShaderMaterial({
  uniforms: { ...u, uSurf: { value: null }, fogColor: { value: new Color() }, fogDensity: { value: 0 } }, fog: true,
  vertexShader: `attribute float aOpen; varying float vOpen, vFogDepth; varying vec3 vEye; ${VERTEX(level).pars}
    void main() { ${VERTEX(level).main} vOpen = aOpen; vEye = cameraPosition - ( modelMatrix * vec4( position, 1.0 ) ).xyz; ${PROJECT} vFogDepth = -mvPosition.z; }`,
  fragmentShader: `uniform vec3 fogColor; uniform float fogDensity; varying float vOpen, vFogDepth; varying vec3 vEye; varying vec3 vP; varying vec2 vAt;
    #define saturate( a ) clamp( a, 0.0, 1.0 )
    ${COMMON(level)}${SURFACE}
    void main() {
      vec2 p = vP.xz; gDx = dFdx( p ); gDy = dFdy( p ); float bank = -plain( vAt ).b;
      if ( vOpen < 0.5 && bank > 0.4 ) discard;
      float far = length( vEye ); vec3 eye = vEye / far;
      vec2 n = fine( p + vec2( 0.5, 0.2 ) * uTime, 1.0, 1.0 / 23.0 ).rg + fine( p.yx - vec2( 0.3, 0.45 ) * uTime, 1.0, 1.0 / 9.0 ).rg - 1.0;
      vec3 up = normalize( vec3( n.x * 0.35, 1.0, n.y * 0.35 ) ); float shine = 0.03 + 0.97 * pow( 1.0 - saturate( dot( up, eye ) ), 4.0 );
      vec3 seen = city( p + n * 5.0, eye, 16.0 );
      #if LEVEL > 0
      vec4 m = mirror( ( viewMatrix * vec4( up.x, 0.0, up.z, 0.0 ) ).xz * vec2( 0.16, 0.34 ), 0.24 ); seen = mix( seen, LEVEL > 1 ? m.rgb : seen + m.rgb, m.a );
      #endif
      vec3 c = vec3( 0.002, 0.007, 0.014 ) + glowAt( p ) * vec3( 0.01, 0.03, 0.035 ) + seen * shine * 0.95;
      // light that dances where the water touches the wall
      c += loud( p ) * CYAN * 0.12 * exp( min( bank, 0.0 ) * 1.6 ) * smoothstep( 0.05, 0.3, n.x + n.y );
      gl_FragColor = vec4( mix( c, fogColor, 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ) ), 1.0 );
    }`,
});

/** Walls along the water and the railings on them. aPart: 0 stone, 1 metal, 2 light. */
export function wallMaterial(level: Level, u: Uniforms): MeshStandardMaterial | MeshLambertMaterial {
  const mat = level ? new MeshStandardMaterial({ side: DoubleSide }) : new MeshLambertMaterial({ side: DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uGlow: u.uGlow, uTime: u.uTime });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; varying float vPart; attribute vec2 aWall; varying vec2 vWall; varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = aPart; vWall = aWall; vP = vec3( position.x + modelMatrix[ 3 ].x, position.y, position.z + modelMatrix[ 3 ].z );');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vPart; varying vec2 vWall; varying vec3 vP; uniform float uTime; float gRough;\n${GLOW_GLSL}`)
      .replace('#include <color_fragment>', `gRough = 0.4;
        if ( vPart < 0.5 ) {
          // courses of granite, every second one moved by half a block; dark and green where the water reaches
          vec2 b = vec2( vWall.x / 1.3 + 0.5 * floor( mod( vWall.y / 0.55, 2.0 ) ), vWall.y / 0.55 ), k = floor( b ), e = ( 0.5 - abs( fract( b ) - 0.5 ) ) * vec2( 1.3, 0.55 ), w = fwidth( b ) * vec2( 1.3, 0.55 );
          float joint = max( 1.0 - smoothstep( 0.012, 0.03 + w.x, e.x ), 1.0 - smoothstep( 0.012, 0.03 + w.y, e.y ) ) * ( 1.0 - smoothstep( 0.3, 1.2, max( w.x, w.y ) * 4.0 ) ), wet = 1.0 - smoothstep( 0.9, 1.5, vWall.y );
          diffuseColor.rgb = mix( vec3( 0.13, 0.125, 0.135 ), vec3( 0.03, 0.05, 0.045 ), wet ) * ( 0.7 + 0.5 * fract( sin( dot( k, vec2( 12.99, 78.23 ) ) ) * 43758.5 ) ) * ( 1.0 - 0.7 * joint ); gRough = mix( 0.75, 0.3, wet );
        } else diffuseColor.rgb = vec3( 0.045, 0.048, 0.06 );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * glowAt( vP.xz ) * 1.4;
        if ( vPart > 1.5 ) totalEmissiveRadiance = ${vec(NEON[1])} * ( 1.5 + 3.0 * exp( -9.0 * fract( ( vWall.x - uTime * 7.0 ) / 46.0 ) ) );`);
  };
  mat.customProgramCacheKey = () => `pk-wall-${level}`;
  return mat;
}

/** What is left where nothing is loaded: a dark plain behind everything else, as far away as a picture can show. */
export const plainMaterial = () => new ShaderMaterial({
  uniforms: { fogColor: { value: new Color() }, fogDensity: { value: 0 } }, fog: true,
  vertexShader: `varying float vFogDepth; void main() { ${PROJECT} vFogDepth = -mvPosition.z; gl_Position.z = gl_Position.w * 0.999999; }`,
  fragmentShader: 'uniform vec3 fogColor; uniform float fogDensity; varying float vFogDepth; void main() { gl_FragColor = vec4( mix( fogColor * 0.7, fogColor, 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ) ), 1.0 ); }',
});

/** The border of the surveyed area: a wall of light that is only there for whoever comes close. */
export const borderMaterial = (u: Uniforms) => new ShaderMaterial({
  uniforms: { uTime: u.uTime, uMe: u.uMe }, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
  vertexShader: `varying vec3 vP; varying vec2 vWall; void main() { vP = position; vWall = vec2( position.x + position.z, position.y ); ${PROJECT} }`,
  fragmentShader: `varying vec3 vP; varying vec2 vWall; uniform float uTime; uniform vec3 uMe;
    const vec3 PINK = ${vec(NEON[0])}, CYAN = ${vec(NEON[1])};
    void main() {
      float d = distance( vP, uMe ), near = 1.0 - smoothstep( 5.0, 25.0, d ); if ( near <= 0.0 ) discard;
      // hexagons: the nearer one of two shifted nets
      vec2 q = vWall / 1.15, s = vec2( 1.0, 1.7320508 ), a = mod( q, s ) - s * 0.5, b = mod( q - s * 0.5, s ) - s * 0.5, h = dot( a, a ) < dot( b, b ) ? a : b, id = q - h, t = abs( h );
      float e = 0.5 - max( t.x, dot( t, vec2( 0.5, 0.8660254 ) ) ), w = max( fwidth( q.x ), fwidth( q.y ) ), rnd = fract( sin( dot( floor( id * 2.0 + 0.5 ), vec2( 12.99, 78.23 ) ) ) * 43758.5 );
      float net = clamp( ( 0.02 - e ) / w + 0.5, 0.0, 1.0 ) * min( 1.0, 0.04 / w ), ring = exp( -6.0 * abs( fract( d * 0.09 - uTime * 0.35 ) - 0.5 ) ), cell = pow( 0.5 + 0.5 * sin( uTime * ( 0.6 + rnd ) + rnd * 40.0 ), 6.0 );
      vec3 c = mix( CYAN, PINK, smoothstep( 1.0, 9.0, vP.y - uMe.y + 2.0 * rnd ) );
      gl_FragColor = vec4( c * near * near * 0.6 * ( net * ( 0.5 + 1.6 * ring ) + 0.05 + 0.16 * cell * smoothstep( 0.0, 0.2, e ) + 0.5 * exp( -40.0 * e * e ) * ring * 0.3 ), 1.0 );
    }`,
});
