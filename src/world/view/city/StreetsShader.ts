import { LIFE_GLSL, uLife, WAKE_GLSL } from './LifeField';
import { AdditiveBlending, Color, DoubleSide, type IUniform, MeshLambertMaterial, MeshStandardMaterial, ShaderChunk, ShaderMaterial, type Texture, Vector4 } from 'three';
import { MEMORIAL, NEON, SURF } from '../../city/format';
import { WAR_MEMORIAL, WAR_PLAN } from '../../city/places';
import { TENT_GLSL } from './LandmarksTent';
import { GLOW_GLSL } from './shared';
import { WAY, WAY_GAP } from './StreetsLine';
import { DICE } from './StreetsDice';
import { STEPS } from './StreetsSteps';
import { FINE, TRACE_REACH } from './StreetsTexture';

/** 0: phones, without anything that costs much per pixel. 1: the mirror only shows the figures. 2: it shows the city. */
export type Level = 0 | 1 | 2;
export type Uniforms = Record<'uTime' | 'uGlow' | 'uFine' | 'uLife' | 'uVeil' | 'uWake' | 'uFloor' | 'uMe' | 'uSteps' | 'uWay' | 'uFoe' | 'uRide' | 'uStill' | 'tRefl' | 'uReflMatrix' | 'uReflLod', IUniform>;

const vec = (c: readonly number[]) => `vec3( ${c.map((v) => v.toFixed(3)).join(', ')} )`, layer = ([l, tile]: readonly [number, number]) => `${l}.0, 1.0 / ${tile.toFixed(2)}`;

/** What grows where on a lawn, from the two pictures of clouds at a place: the colour of it, and how bare the ground is. The blades of PropsGrass ask the same. */
export const LAWN_GLSL = /* glsl */`
float baldAt( vec4 big, vec4 mid ) { return smoothstep( 0.74, 0.96, big.r * 0.75 + mid.b * 0.25 ); }
/** moonlight and the glow of the sky between the trees, so that the parks are dim and not black */
const vec3 PARK = vec3( 0.42, 0.62, 0.8 );
vec3 lawnAt( vec4 big, vec4 mid ) {
  vec3 c = mix( vec3( 0.019, 0.042, 0.017 ), vec3( 0.047, 0.078, 0.024 ), big.g * 0.6 + mid.r * 0.4 );
  return mix( c, vec3( 0.086, 0.079, 0.032 ), smoothstep( 0.55, 1.0, mid.g * 0.55 + big.b * 0.45 ) * 0.6 );
}`;

const COMMON = (level: Level) => /* glsl */`
#define LEVEL ${level}
uniform mediump sampler2DArray uFine; uniform float uTime, uFloor;
${LIFE_GLSL}${WAKE_GLSL}
const vec3 PINK = ${vec(NEON[0])}, CYAN = ${vec(NEON[1])}, TEAL = vec3( 0.01, 0.62, 0.5 );
vec2 gDx, gDy;
/** a layer of the fine picture; the slopes are handed over because this is used inside of branches */
vec4 fine( vec2 p, float l, float s ) { return textureGrad( uFine, vec3( p * s, l ), gDx * s, gDy * s ); }
float cover( float d, float f ) { return clamp( d / f + 0.5, 0.0, 1.0 ); }
/** a line of half the width w; thinner than a pixel it gets darker instead of breaking up */
float line( float d, float w, float f ) { return clamp( ( w - abs( d ) ) / f + 0.5, 0.0, 1.0 ) * min( 1.0, 2.0 * w / f ); }
vec2 hash2( vec2 c ) { return fract( sin( vec2( dot( c, vec2( 127.1, 311.7 ) ), dot( c, vec2( 269.5, 183.3 ) ) ) ) * 43758.5453 ); }
${DICE}
/** 0 up to 60 metres around the memorial and at the graves of the Soviet one, where nothing shines that has no reason to */
float loud( vec2 p ) { return smoothstep( 60.0, 95.0, length( max( max( vec2( ${MEMORIAL.x0}.0, ${MEMORIAL.z0}.0 ) - p, p - vec2( ${MEMORIAL.x1}.0, ${MEMORIAL.z1}.0 ) ), 0.0 ) ) ) * smoothstep( 40.0, ${WAR_PLAN.quiet}.0, distance( p, vec2( ${WAR_MEMORIAL.x}, ${WAR_MEMORIAL.z} ) ) ); }
/** lights that run along something, u in metres */
float comet( float u, float gap ) { return exp( -9.0 * fract( u / gap ) ); }
/** squares where the rain stands: Pariser Platz and Potsdamer Platz */
float flooded( vec2 p ) { return max( ( 1.0 - smoothstep( 35.0, 75.0, distance( p, vec2( -25.0, 298.0 ) ) ) ), ( 1.0 - smoothstep( 60.0, 110.0, distance( p, vec2( -175.0, 1045.0 ) ) ) ) ); }
${GLOW_GLSL} ${LAWN_GLSL}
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
${TENT_GLSL}
#if LEVEL > 0
varying vec4 vMir; uniform sampler2D tRefl; uniform float uReflLod;
/** a single invalid pixel would fill a whole square of the smaller levels */
vec4 image( vec2 at, float lod ) { return clamp( textureLod( tRefl, at, lod ), 0.0, 60.0 ); }
/** the mirror image, drawn out upwards and downwards the rougher the ground is; alpha fades it out at the edges of the picture */
vec4 mirror( vec2 at, float rough ) {
  float lod = rough * ( uReflLod + 3.0 ), st = rough * 0.075;
  vec4 c = image( at, lod ) * 0.24;
  for ( int i = 1; i < 4; i ++ ) { vec2 o = vec2( 0.0, st * float( i ) * ( 0.8 + 0.2 * float( i ) ) ); c += ( image( at + o, lod ) + image( at - o, lod ) ) * ( 0.26 - 0.066 * float( i ) ); }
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
#if LEVEL > 0
const float KERB[ 6 ] = float[ 6 ]( 0.2075, 0.3916, 0.3217, 0.2052, 0.042, -0.168 );
// how far the road lies below the pavement, in metres: nobody walks lower there, but the side of the kerb is seen
#define DEEP 0.085
#else
const float KERB[ 3 ] = float[ 3 ]( 0.4, 0.4, 0.2 );
#endif
varying vec3 vP; varying vec2 vAt;
vec3 gAlb, gEmit; vec2 gN, gWave; float gRough, gFar;
uniform vec4 uSteps[ ${STEPS} ], uWay[ ${WAY} ]; uniform vec3 uMe, uFoe; uniform float uStill, uRide;
/** the two squares with light in their joints, and where the waves come from that wander over them: the Brandenburg Gate and the middle of Potsdamer Platz */
float art( vec2 p, out vec2 heart ) {
  vec2 a = abs( p - vec2( 0.0, 300.0 ) ) - vec2( 76.0, 46.0 ), b = abs( p - vec2( -190.0, 1045.0 ) ) - vec2( 72.0, 66.0 ); heart = p.y < 700.0 ? vec2( -92.0, 297.0 ) : vec2( -190.0, 1045.0 );
  return 1.0 - smoothstep( 0.0, 7.0, min( max( a.x, a.y ), max( b.x, b.y ) ) );
}
#if LEVEL > 1
/** Drops that fall into standing water: the slope of the rings around them. One for each square and turn, not in all of them. */
vec2 drops( vec2 p, float size, float beat ) {
  vec2 c = floor( p / size ); float t = uTime / beat + hash2( c ).x * 9.0, n = floor( t ), age = t - n; vec2 h = hash2( c + n * 17.3 ), d = p / size - c - 0.3 - 0.4 * h;
  float r = length( d ) + 0.001, x = ( r - age * 0.29 ) * 40.0;
  return d / r * sin( x ) * exp( - x * x * 0.07 ) * ( 1.0 - age ) * step( 0.35, h.x );
}
#endif
/** Light that is awake here. x: the front of a wave, y: what glows on behind it. It runs along the joints of the slabs, which lie turned, so a ring is a little square; \`late\` holds it back, for every stone a little longer or shorter. */
vec2 awake( vec2 p, vec2 heart, float late ) {
  vec2 w = vec2( 0.0 );
  if ( distance( p, uMe.xz ) < 14.0 ) for ( int i = 0; i < ${STEPS}; i ++ ) {
    vec4 s = uSteps[ i ]; float age = ( uTime - s.z ) / ( 1.2 + 0.4 * s.w );
    if ( age < 0.0 || age > 1.0 ) continue;
    vec2 d = abs( mat2( 0.9954, 0.0958, -0.0958, 0.9954 ) * ( p - s.xy ) ); float rest = 1.0 - age, behind = 3.2 * s.w * ( 1.0 - rest * rest * rest ) - mix( length( d ), d.x + d.y, 0.22 ) - late, power = s.w * rest * rest;
    w += power * vec2( exp( - behind * behind * mix( 22.0, 3.0, uStill ) ), step( 0.0, behind ) * exp( - max( behind, 0.0 ) * 1.5 ) );
  }
  // now and then the square breathes by itself
  float swell = mod( uTime * 3.4 - distance( p, heart ) + 2.6 * sin( p.y * 0.13 + p.x * 0.07 ) + 1.4 * sin( p.y * 0.31 ) - late * 2.0 + 5.0, 74.0 ) - 5.0;
  return ( w + vec2( 0.32 * exp( - swell * swell * 0.7 ), 0.3 * smoothstep( -1.5, 1.5, swell ) * exp( - max( swell, 0.0 ) * 0.4 ) ) ) * ( 1.0 - 0.5 * uStill );
}
/** What the line of light in the kerb has to say here, if anything. Along a way that is known lights run to its end, in the colour that the route has on the maps; near somebody who is to be feared it beats in red. */
void lead( vec2 p, inout vec3 side, inout float run ) {
  if ( uWay[ 0 ].w > 0.0 ) {
    float least = 1e4, at = 0.0;
    for ( int i = 1; i < ${WAY}; i ++ ) {
      vec2 a = uWay[ i - 1 ].xy, b = uWay[ i ].xy - a; float l = dot( b, b ); if ( l < 0.01 ) continue;
      float t = clamp( dot( p - a, b ) / l, 0.0, 1.0 ); vec2 o = p - a - b * t; float s = dot( o, o ); if ( s < least ) { least = s; at = mix( uWay[ i - 1 ].z, uWay[ i ].z, t ); }
    }
    float on = uWay[ 0 ].w * ( 1.0 - smoothstep( 300.0, 800.0, least ) ) * ( 1.0 - smoothstep( ${(WAY_GAP * (WAY - 3)).toFixed(1)}, ${(WAY_GAP * (WAY - 1)).toFixed(1)}, at - uWay[ 0 ].z ) );
    side = mix( side, vec3( 0.5, 1.0, 0.07 ), on ); run = mix( run, 1.5 * comet( uTime * 15.0 - at, 21.0 ), on );
  }
  float fear = uFoe.z * ( 1.0 - smoothstep( 9.0, 27.0, distance( p, uFoe.xy ) ) ); side = mix( side, vec3( 1.0, 0.03, 0.02 ), fear ); run = mix( run, 0.6 + 0.6 * sin( uTime * 7.0 ) * ( 1.0 - uStill ), fear );
}
#if LEVEL > 0
/** The lid of a drain, q from its middle: a ring of iron around a plate with studs, and round holes. x: how much of the pixel it is, y: how much of that a gap or a hole, z: the part of it that is a hole; the slope of the iron goes to n. */
vec3 lid( vec2 q, float px, out vec2 n ) {
  float l = length( q ), gap = max( line( l - 0.315, 0.005, px ), line( l - 0.375, 0.004, px ) ); vec2 c = ( fract( q / 0.052 ) - 0.5 ) * 0.052; float stud = cover( 0.016 - max( abs( c.x ), abs( c.y ) ), px ) * step( l, 0.295 );
  float turn = atan( q.y, q.x ) * 1.2732, hole = cover( 0.017 - length( vec2( ( fract( turn ) - 0.5 ) * 0.7854 * l, l - 0.215 ) ), px );
  n = c / 0.026 * ( 1.0 - stud ) * 0.4 * step( l, 0.295 ); return vec3( cover( 0.375 - l, px ), max( gap, max( hole, 0.45 * ( 1.0 - stud ) * step( l, 0.295 ) ) ), hole );
}
#endif
void ground() {
  vec2 p = vP.xz; gDx = dFdx( p ); gDy = dFdy( p ); gFar = length( vViewPosition );
  vec4 d = metres( texture2D( uSurf, ( vAt * 2.0 + 0.5 ) / ${SURF}.0 ) );
  #if LEVEL > 0
  if ( gFar < FINE_AT ) d = mix( smoothed( vAt ), d, smoothstep( 45.0, 70.0, gFar ) );
  #endif
  // Which side of the road this is. The distance is stored in steps of an eighth of a metre, and a kerb that is almost parallel to the picture jumps
  // by one every few metres. A parabola through what lies up to three and a half metres along it makes a line of that, also where the kerb bends.
  vec2 g = vec2( 0.0, 1.0 ); float firm = 1.0;
  if ( abs( d.r ) < FINE_TO && gFar < FINE_AT * 2.0 ) {
    g = vec2( plain( vAt + vec2( 1.2, 0.0 ) ).r - plain( vAt - vec2( 1.2, 0.0 ) ).r, plain( vAt + vec2( 0.0, 1.2 ) ).r - plain( vAt - vec2( 0.0, 1.2 ) ).r ); firm = length( g ); g /= max( firm, 0.01 );
    // small in the middle of something narrow, which has no sides
    firm = smoothstep( 0.9, 1.7, firm );
    vec2 t = vec2( - g.y, g.x ); float even = d.r * KERB[ 0 ];
    // each pair lies a little to both sides as well: that cancels out, but the steps are others there
    for ( int i = 1; i < KERB.length(); i ++ ) { vec2 o = t * float( i ) * 0.7 + g * ( i % 2 == 1 ? 0.31 : -0.53 ); even += ( plain( vAt + o ).r + plain( vAt - o ).r ) * 0.5 * KERB[ i ]; }
    even -= d.r; even = d.r + even / ( 1.0 + 9.0 * even * even );
    d.r = mix( d.r, even, firm * ( 1.0 - smoothstep( FINE_TO * 0.8, FINE_TO, abs( d.r ) ) ) * ( 1.0 - smoothstep( FINE_AT * 0.65, FINE_AT, gFar ) ) );
  }
  float hue = smoothstep( -0.4, 0.4, dot( g, vec2( 0.6, 0.8 ) ) ), along = abs( g.x ) > abs( g.y ) ? vP.z : -vP.x;
  vec4 f = max( fwidth( d ), vec4( 0.004 ) );
  if ( d.b > 0.18 ) discard;
  // the streets of the old town are turned by five degrees and a half, and so are its slabs
  vec2 r = mat2( 0.9954, 0.0958, -0.0958, 0.9954 ) * p; vec2 fr = fwidth( r ); float pix = max( fr.x, fr.y ); vec4 life = lifeAt( p ); float free = loud( p ), q = free * life.r * life.r;
  vec4 big = fine( p, 0.0, 1.0 / 71.0 ), mid = fine( p.yx, 0.0, 1.0 / 17.0 );
  vec3 light = glowAt( p ) + tentAt( p, uTime ) * 0.9;
  float flood = flooded( p ), road = cover( d.r, f.r ), lawn = cover( d.g + ( mid.a - 0.5 ) * 0.35, f.g ) * cover( - d.r - 0.33 + ( mid.a - 0.5 ) * 0.08, f.r ), pool = 0.0, high = 0.5;
  gAlb = gEmit = vec3( 0.0 ); gN = gWave = vec2( 0.0 ); gRough = 0.5;

  // Light sleeps in the ground of the two squares, in the joints of the stones and in the grains of the asphalt. Every step wakes it, and it runs away from the foot.
  vec2 heart, wake = vec2( 0.0 ), slot = vec2( r.x + 0.5 * mod( floor( r.y ), 2.0 ), r.y ), own = hash2( floor( slot ) ); float lit = lawn < 1.0 ? art( p, heart ) * q : 0.0; vec3 shine = vec3( 0.0 );
  if ( lit > 0.0 ) {
    wake = awake( p, heart, ( own.x - 0.5 ) * 0.5 * ( 1.0 - road ) ) * lit;
    // two colours of the neon, one for the front and one for what stays behind it, with a tinge of whatever shines near by
    vec3 near = light / ( max( light.r, max( light.g, light.b ) ) + 0.05 ), rose = mix( PINK, vec3( 0.42, 0.08, 1.0 ), 0.4 ); float turn = smoothstep( 0.35, 0.65, big.r ); near *= near;
    shine = mix( mix( CYAN, rose, turn ), near, 0.3 ) * wake.x + mix( mix( rose, CYAN, turn ), near, 0.3 ) * wake.y * 0.3;
  }

  // what is only seen from close by: the grain of the stone, how wide a pixel is along both sides of a slab, and the way to the eye
  #if LEVEL > 0
  float close = 1.0 - smoothstep( 13.0, 24.0, gFar ), seamPix = clamp( pix, 0.0015, 0.02 ); float grain = lawn < 1.0 ? 1.0 - smoothstep( 6.0, 11.0, gFar ) : 0.0; vec4 grit = grain > 0.0 ? mix( vec4( 0.5 ), fine( r, ${layer(FINE.grit)} ), grain ) : vec4( 0.5 ); // its crystals are 4 mm wide, nobody sees them from further away
  // Cracks run across the road and along it, and a cloud makes them wander. In metres to the next one, more or less.
  float bent = mid.r - 0.5; vec2 net = abs( fract( r / vec2( 9.7, 7.3 ) + bent * vec2( 0.1, 0.14 ) ) - 0.5 ) * vec2( 9.7, 7.3 ); float crack = min( net.x, net.y );
  vec3 toEye = inverseTransformDirection( normalize( vViewPosition ), viewMatrix ); float lean = clamp( dot( toEye.xz, g ) / max( toEye.y, 0.05 ), -5.0, 7.0 ) * firm * ( 1.0 - smoothstep( FINE_AT * 0.5, FINE_AT * 0.9, gFar ) );
  // along the kerb, measured so that a joint stands at a right angle to it
  float stoneAt = along + ( abs( g.x ) > abs( g.y ) ? - g.y : g.x ) * ( d.r + 0.15 );
  vec4 kerbTurn = vec4( dFdx( vec2( stoneAt, d.r ) ), dFdy( vec2( stoneAt, d.r ) ) ); float stone1 = fract( stoneAt + 0.5 ), tech = free * firm * ( 1.0 - step( 0.5, mod( floor( stoneAt + 0.5 ), 12.0 ) ) );
  #endif
  // the light of the kerb: its colour, how it swells just here, and how it flares around whoever runs along it
  vec3 side = mix( PINK, CYAN, hue ); float run1 = comet( along + uTime * 9.0, 72.0 ), flare = uRide * exp( - 0.05 * dot( p - uMe.xz, p - uMe.xz ) );
  if ( q > 0.0 && abs( d.r ) < 3.2 ) lead( p, side, run1 );
  side *= 1.0 - 0.75 * smoothstep( 50.0, 220.0, gFar );

  if ( road > 0.0 ) {
    vec4 a = fine( p, ${layer(FINE.tar)} ); float wide = d.a + d.r;
    vec3 alb = vec3( 0.017, 0.0155, 0.015 ) * ( 0.4 + a.b ) * ( 0.65 + 0.7 * big.g ); float rough = mix( 0.5, 0.3, mid.g ); vec3 emit = vec3( 0.0 );
    // places where the road was mended
    vec2 c = floor( r / 9.0 ), h = hash2( c ), e = abs( r - ( c + 0.35 + 0.3 * h ) * 9.0 ) - vec2( 0.7 + 2.0 * h.y, 0.5 + 1.2 * h.x ); float mend = max( e.x, e.y );
    #if LEVEL > 0
    // wheels have polished two tracks in every lane; the stones of the asphalt stand out between them
    float lane2 = abs( abs( mod( d.r - 0.2, 3.4 ) - 1.7 ) - 0.85 ), worn2 = ( 1.0 - smoothstep( 0.12, 0.5, lane2 ) ) * step( 2.4, wide ); alb *= mix( 0.75 + 0.5 * grit.b, 1.0, 0.4 ) * ( 1.0 - 0.22 * worn2 ); rough -= 0.07 * worn2; rough += ( a.b - 0.45 ) * 0.25 * close;
    #endif
    if ( h.x > 0.55 ) { alb *= mix( 1.0, 0.55, cover( -mend, pix ) ); rough -= 0.1 * cover( -mend, pix ); alb *= 1.0 - 0.6 * line( mend, 0.025, pix ); }
    // side streets have kept their big stones, and here and there they show where the asphalt has broken off
    float bare = wide < 4.6 ? ( 1.0 - smoothstep( 3.5, 4.5, wide ) ) * smoothstep( 0.4, 0.55, fine( p, 0.0, 1.0 / 331.0 ).g ) : 0.0; if ( h.y > 0.85 ) bare = max( bare, smoothstep( -0.2, 0.35, - mend + 1.1 * ( mid.a - 0.5 ) ) );
    float laid = smoothstep( 0.35, 0.65, bare + 0.3 * ( a.a - 0.7 ) );
    if ( laid > 0.0 ) { vec4 k = fine( r, ${layer(FINE.cobble)} ); alb = mix( alb, vec3( 0.054, 0.052, 0.055 ) * ( 0.16 + 1.3 * k.b ) * ( 0.7 + 0.5 * big.g ), laid ); rough = mix( rough, 0.5 - 0.2 * k.b, laid ); a = mix( a, k, laid ); high = mix( high, k.a, laid * road ); }
    pool = smoothstep( 0.66, 0.84, big.r * 0.45 + mid.r * 0.55 + 0.14 * exp( -d.r * 1.3 ) + 0.05 * ( 0.5 - a.a ) + 0.17 * flood );
    #if LEVEL > 0
    float flat3 = 1.0; vec2 dent = vec2( 0.0 );
    if ( close > 0.0 ) {
      // where the road is old it has cracks; every second one was closed with a band of bitumen, black and smooth
      float old = smoothstep( 0.42, 0.55, big.b * 0.75 + mid.r * 0.25 ) * close * ( 1.0 - laid ), shut = step( 0.5, big.r ), wideness = mix( 0.003 + 0.004 * mid.g, 0.017 + 0.008 * mid.g, shut ) * old, fill = clamp( ( wideness - crack ) / max( pix, 0.002 ) + 0.5, 0.0, 1.0 ) * min( 1.0, 2.0 * wideness / pix );
      alb *= 1.0 - fill * mix( 0.85, 0.7, shut ); rough = mix( rough, mix( 0.7, 0.2, shut ), fill ); flat3 = 1.0 - fill * shut;
      // lids of iron over the drains, in the middle of a lane or of the road; light comes up through their holes
      vec2 k = floor( r / 11.0 ), o = hash2( k + 5.0 ), q2 = r - ( k + 0.2 + 0.6 * o ) * 11.0;
      if ( o.x > 0.35 && dot( q2, q2 ) < 0.17 ) {
        vec4 there = plain( vAt - q2 * mat2( 0.9954, 0.0958, -0.0958, 0.9954 ) );
        if ( there.r > 1.1 && there.g < -1.5 ) {
          vec2 n; vec3 m = lid( q2, seamPix, n ); m.x *= close; alb = mix( alb, vec3( 0.05, 0.047, 0.05 ) * ( 0.6 + 0.8 * grit.b ) * ( 1.0 - 0.85 * m.y ), m.x ); rough = mix( rough, 0.3 + 0.4 * m.y, m.x ); flat3 *= 1.0 - m.x; dent = n * m.x; pool *= 1.0 - m.x;
          emit += m.x * m.z * q * mix( CYAN, PINK, step( 0.7, o.y ) ) * ( 0.5 + 0.35 * sin( uTime * 0.8 + o.y * 40.0 ) );
        }
      }
    }
    #endif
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
      bar = line( lane, 0.065, max( pix * 0.25, max( f.r, f.a ) ) ) * cover( 1.5 - abs( mod( u, 7.5 ) - 3.75 ), max( w.x, w.y ) ) * ( 1.0 - laid );
      #if LEVEL > 0
      // a stud of light before and behind every stroke, as on a runway: one after the other lights up
      float stud = length( vec2( lane, abs( mod( u, 7.5 ) - 3.75 ) - 1.85 ) ), wide2 = max( pix, 0.004 ); emit += q * ( 1.0 - laid ) * mix( CYAN, vec3( 1.0 ), 0.4 ) * ( cover( 0.045 - stud, wide2 ) * min( 1.0, 0.08 / wide2 ) + 0.03 * exp( - stud * 7.0 ) ) * ( 0.7 + 7.0 * comet( uTime * 24.0 - u, 60.0 ) );
      #endif
    }
    // people cross here: marked by Streets.add as grass within a road, which exists nowhere else, and measured across instead of to the middle
    float walk = cover( d.g, f.g ) * cover( d.r - 0.7, f.r ), beam = cover( 0.28 - abs( fract( d.a / 1.1 ) - 0.5 ) * 1.1, f.a );
    bar = max( bar, walk * beam * 0.7 ); if ( bar > 0.0 ) bar *= smoothstep( 0.2, 0.5, a.b * 0.5 + fine( p, 0.0, 1.0 / 5.0 ).a * 0.6 );
    alb = mix( alb, vec3( 0.34, 0.35, 0.38 ), bar * 0.8 ); rough = mix( rough, 0.42, bar ); pool *= 1.0 - 0.6 * bar;
    emit += bar * vec3( 0.05, 0.06, 0.08 ) + walk * beam * q * mix( CYAN, vec3( 0.5, 0.8, 1.0 ), 0.35 ) * ( 0.22 + 0.5 * smoothstep( 0.8, 1.0, sin( along * 0.9 + d.a * 1.1 - uTime * 2.2 ) ) );
    emit += shine * mix( 1.8 * smoothstep( 0.6, 1.0, a.b ), 0.17, smoothstep( 0.003, 0.012, pix ) );
    #if LEVEL > 1
    // rain runs off along the kerb, and its light glints on it
    if ( d.r < 0.8 && gFar < 40.0 ) {
      float gutter = ( 1.0 - smoothstep( 0.06, 0.34, d.r + 0.16 * ( mid.a - 0.5 ) ) ) * firm * ( 1.0 - smoothstep( 20.0, 40.0, gFar ) ); vec2 u = vec2( along * 0.4 - uTime * 0.36, d.r * 2.6 ), flow = vec2( fine( u, 0.0, 1.0 / 2.6 ).a, fine( u + vec2( 0.1 * uTime, 1.7 ), 0.0, 1.0 / 1.9 ).a ) - 0.5;
      pool = max( pool, gutter ); gWave += flow * gutter * 0.3; emit += side * q * gutter * ( 0.03 + 0.035 * smoothstep( -0.5, 0.9, flow.x + flow.y ) );
    }
    #endif
    // what the light in the kerb throws on the wet road
    emit += ( side * 0.82 + 0.1 ) * q * firm * exp( -d.r * 3.2 ) * ( 0.07 + 0.04 * run1 + 0.5 * flare );
    #if LEVEL > 0
    // Seen from the road the kerb has a side: the look goes on below the pavement until it meets the stone or the asphalt. A shadow lies where both meet.
    float foot = d.r - DEEP * lean * ( 1.0 - smoothstep( 0.6, 2.6, d.r ) ), stone = lean > 0.0 ? cover( - foot, f.r * 1.4 ) : 0.0; alb *= 0.3 + 0.7 * smoothstep( 0.0, 0.14, max( foot, 0.0 ) );
    vec2 bumps = ( a.rg - 0.5 ) * ( 0.42 + 0.7 * close + 0.7 * laid ) * flat3 + dent;
    if ( stone > 0.0 ) {
      float up = 1.0 - clamp( d.r / max( DEEP * lean, 0.001 ), 0.0, 1.0 ), joint = line( fract( stoneAt ) - 0.5, 0.006, pix );
      alb = mix( alb, vec3( 0.085, 0.08, 0.082 ) * ( 0.35 + 0.65 * up ) * ( 0.45 + 1.1 * grit.b ) * ( 1.0 - 0.8 * joint ), stone ); rough = mix( rough, 0.62, stone ); pool *= 1.0 - stone; emit = mix( emit, side * q * ( 0.05 * up + tech * ( 0.5 + run1 ) * cover( 0.3 - abs( stone1 - 0.5 ), pix ) * cover( 0.16 - abs( up - 0.55 ), 0.1 ) ), stone ); bumps = mix( bumps, ( grit.rg - 0.5 ) * 0.5, stone ); gWave *= 1.0 - stone;
    }
    gN += bumps * road;
    #else
    alb *= 0.45 + 0.55 * smoothstep( 0.0, 0.16, d.r ); gN += ( a.rg - 0.5 ) * 0.42 * road;
    #endif
    gAlb += alb * road; gRough = mix( gRough, rough, road ); gEmit += emit * road;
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
    // Modules: one field in seven of a square is a floor of metal, and along the kerb there is a piece of it every 24 metres, which has the colour of the line. Steps on them sound hollow: sound/underfoot.ts works with the same numbers.
    vec2 lot = dice( floor( r / 8.0 ) + 3.0 ); float metal = free * open * step( 0.86, lot.x ) * cover( band - 0.34, pix ), rimmed = line( band - 0.36, 0.012, pix ) * step( 0.01, metal ); vec3 below = mix( CYAN, PINK, step( 0.6, lot.y ) );
    #if LEVEL > 0
    float unitAt = mod( stoneAt, 24.0 ) - 12.0, unit = free * firm * step( 0.3, dice( vec2( floor( stoneAt / 24.0 ), step( 0.5, hue ) ) ).y ) * cover( 1.2 - abs( unitAt ), pix ) * cover( 0.6 - abs( d.r + 0.95 ), f.r );
    if ( unit > 0.0 ) { metal = unit; rimmed = line( max( abs( unitAt ) - 1.2, abs( d.r + 0.95 ) - 0.6 ) + 0.035, 0.011, max( pix, f.r ) ); below = side; }
    vec2 tip2 = vec2( 0.0 );
    if ( close > 0.0 ) {
      // Slabs from close by: no two of one colour, none quite level, with sharp joints and worn edges; a few are cracked, and there is chewing gum on them. Small stones are of all kinds of rock with sand between them.
      vec2 s2 = fract( slot ) - 0.5, e = 0.5 - abs( s2 ), edge = ( 1.0 - smoothstep( 0.003, 0.016, e ) ) * sign( s2 ); float flag = slab * cover( band - 0.3, pix ) * close, gap = max( line( e.x, 0.0035, max( fr.x, 0.001 ) ), line( e.y, 0.0035, max( fr.y, 0.001 ) ) );
      vec2 gum = hash2( floor( r * 2.3 ) + 9.0 ); float spot = step( 0.62, gum.x ) * cover( 0.009 + 0.012 * gum.y - length( ( fract( r * 2.3 ) - 0.2 - 0.6 * gum.yx ) / 2.3 ), seamPix ), broken = own.x > 0.88 ? line( dot( s2, vec2( cos( own.y * 6.3 ), sin( own.y * 6.3 ) ) ) + bent * 0.4, 0.0022, seamPix ) : 0.0;
      vec3 rock = mix( vec3( 1.07, 1.0, 0.92 ), vec3( 0.94, 0.99, 1.05 ), own.y ) * ( 0.72 + 0.5 * own.x ) * ( 0.42 + 1.16 * grit.b ) * ( 1.0 - 0.82 * gap ) * ( 1.0 - 0.7 * broken ) * ( 1.0 - 0.45 * spot );
      vec3 small = mix( vec3( 0.97, 0.98, 1.03 ), vec3( 1.16, 1.06, 0.92 ), smoothstep( 0.3, 0.62, a.b ) ) * ( 0.6 + 0.8 * grit.b ); small = mix( vec3( 0.75, 0.62, 0.48 ), small, smoothstep( 0.15, 0.6, a.a ) );
      alb *= mix( mix( vec3( 1.0 ), small, close ), rock, flag ); rough += flag * ( 0.16 * ( grit.b - 0.5 ) + 0.1 * ( own.y - 0.5 ) ) + 0.3 * gap * flag;
      tip2 = flag * ( ( grit.rg - 0.5 ) * 0.5 + edge * 0.3 + ( own - 0.5 ) * 0.045 ) + ( 1.0 - flag ) * close * ( ( a.rg - 0.5 ) * 0.5 + ( grit.rg - 0.5 ) * 0.3 );
    }
    #endif
    if ( metal > 0.0 ) {
      #if LEVEL > 0
      vec4 t = unit > 0.0 ? textureGrad( uFine, vec3( vec2( unitAt, d.r + 0.35 ) * ${(1 / FINE.plate[1]).toFixed(4)}, ${FINE.plate[0]}.0 ), kerbTurn.xy * ${(1 / FINE.plate[1]).toFixed(4)}, kerbTurn.zw * ${(1 / FINE.plate[1]).toFixed(4)} ) : fine( r, ${layer(FINE.plate)} ); tip2 *= 1.0 - metal;
      #else
      vec4 t = fine( r, ${layer(FINE.plate)} );
      #endif
      // light comes up through the grates, most of it under whoever walks there, and the lower fields between are of glass: a slow wave runs under them
      float glass = smoothstep( 0.58, 0.64, t.a ) * ( 1.0 - smoothstep( 0.72, 0.8, t.a ) ), deep = 1.0 - smoothstep( 0.1, 0.45, t.a ), here = exp( - 0.3 * dot( p - uMe.xz, p - uMe.xz ) ), beat = 0.6 + 0.4 * sin( uTime * 0.9 + 40.0 * lot.y );
      alb = mix( alb, vec3( 0.05, 0.056, 0.067 ) * ( 0.2 + 1.5 * t.b ) * ( 0.75 + 0.5 * mid.g ), metal ); rough = mix( rough, 0.42 - 0.24 * t.b, metal ); a = mix( a, t, metal );
      emit += q * metal * below * ( deep * ( 0.9 * beat + 4.0 * here ) + glass * ( 0.05 + 0.22 * comet( r.x + r.y * 0.6 + uTime * 2.4, 19.0 ) + 0.4 * here ) + 0.05 * here + rimmed * ( 0.7 + 1.6 * here ) );
    }
    // the kerb is a long stone of its own
    float kerb = cover( d.r + 0.3, f.r );
    #if LEVEL > 0
    float mine = hash2( vec2( floor( stoneAt + 0.5 ), step( 0.5, hue ) ) ).x, chip = 0.006 + 0.012 * mid.g * grit.a;
    alb = mix( alb, vec3( 0.1, 0.096, 0.095 ) * ( 0.75 + 0.4 * mine ) * mix( 0.6 + 0.4 * mid.a, 0.45 + 1.05 * grit.b, close ) * ( 1.0 - 0.8 * line( d.r + 0.29, 0.007, f.r ) ) * ( 1.0 - 0.8 * line( fract( stoneAt ) - 0.5, 0.006, pix ) ), kerb );
    // every twelfth one is a module: dark metal with slits behind the line
    alb = mix( alb, vec3( 0.03, 0.034, 0.042 ) * ( 0.6 + 0.8 * grit.b ), kerb * tech * cover( 0.47 - abs( stone1 - 0.5 ), pix ) ); emit += side * q * tech * ( 0.5 + 1.5 * run1 ) * cover( 0.3 - abs( stone1 - 0.5 ), pix ) * cover( 0.04 - abs( d.r + 0.235 ), f.r ) * mix( cover( 0.22 - abs( fract( stoneAt * 14.0 ) - 0.5 ), pix * 14.0 ), 0.44, smoothstep( 0.02, 0.05, pix ) );
    // its edges are worn round, and they glint
    tip2 = mix( tip2, ( grit.rg - 0.5 ) * 0.4 * close + g * firm * ( smoothstep( -0.03 - chip, 0.0, d.r ) - 0.6 * ( 1.0 - smoothstep( -0.29, -0.27, d.r ) ) ) * 0.4, kerb );
    #else
    alb = mix( alb, vec3( 0.1, 0.096, 0.095 ) * ( 0.6 + 0.4 * mid.a ) * ( 1.0 - 0.8 * line( d.r + 0.29, 0.015, f.r ) ) * ( 1.0 - 0.7 * line( fract( along ) - 0.5, 0.012, pix ) ), kerb );
    #endif
    rough = mix( rough, 0.3, kerb );
    // a thin tube of light in a groove of the kerb, with a slow swell that runs along it
    float rim = d.r + 0.15, tube = q * firm; alb *= 1.0 - 0.75 * line( rim, 0.035, f.r ) * tube;
    emit += side * tube * ( line( rim, 0.011, f.r ) * ( 2.6 + 3.2 * run1 ) + exp( -abs( rim ) * 9.0 ) * ( 0.09 + 0.05 * run1 ) ) + ( side * 0.7 + 0.3 ) * tube * flare * ( line( rim, 0.022, f.r ) * 9.0 + exp( - abs( rim ) * 6.0 ) * 0.5 );
    pool = max( pool, smoothstep( 0.74, 0.88, big.r * 0.6 + mid.g * 0.4 + 0.12 * ( 0.6 - a.a ) + 0.2 * flood ) * ( 1.0 - kerb ) );
    if ( lit > 0.0 && kerb < 1.0 ) {
      vec2 e = 0.5 - abs( fract( slot ) - 0.5 ); float gap = min( e.x, e.y );
      // slabs of a metre, or the seams of the small stones, which from afar are only a shimmer
      float seam = mix( mix( 1.0 - smoothstep( 0.1, 0.6, a.a ), 0.2, smoothstep( 0.008, 0.03, pix ) ) * 0.55, line( gap, 0.0065, max( pix, 0.004 ) ), slab );
      vec3 glow = seam * ( shine * 4.8 + 0.03 * lit * CYAN + wake.x * wake.x * 0.5 );
      #if LEVEL > 0
      // it lights the stones from their edges, and where joints meet a point stays awake a little longer
      glow += shine * slab * ( 0.22 * exp( - gap * 7.0 ) * ( 0.3 + a.b ) + 7.0 * step( 0.5, own.y ) * ( 1.0 - smoothstep( 0.012, 0.022 + pix, max( e.x, e.y ) ) ) );
      #endif
      emit += glow * ( 1.0 - kerb ) * ( 1.0 - metal );
    }
    // traces of light in the joints, here and there; on a square everywhere
    float some = max( smoothstep( 0.62, 0.72, big.g ), open * 0.8 ) * ( 1.0 - kerb ) * ( 1.0 - metal ) * q * smoothstep( 0.4, 0.8, -d.r );
    if ( some > 0.0 ) {
      vec4 t = fine( r, ${layer(FINE.trace)} ); float w = t.a * ${TRACE_REACH.toFixed(2)}, thin = max( abs( t.r - 0.5 ) * ${(TRACE_REACH * 2).toFixed(2)}, w - 0.05 ), on = comet( t.g * 9.0 - uTime * 1.6 + t.b * 40.0, 14.0 ) + wake.x * 0.9 + wake.y * 0.35;
      vec3 tint = mix( CYAN, mix( PINK, vec3( 0.42, 0.08, 1.0 ), 0.5 ), step( 0.62, t.b ) );
      emit += tint * some * ( line( thin, 0.007, max( pix, 0.005 ) ) * ( 0.55 - 0.3 * lit + 6.0 * on ) + exp( -w * 11.0 ) * ( 0.02 + 0.16 * on ) * ( 1.0 - smoothstep( 0.2, ${TRACE_REACH.toFixed(2)}, w ) ) );
    }
    // paths in a park: moss that glows along both edges, in waves
    float path = q * ( 1.0 - smoothstep( -11.0, -7.0, d.r ) ) * smoothstep( -2.6, -0.1, d.g ) * step( d.b, -1.0 );
    emit += path * TEAL * ( line( d.g + 0.12, 0.024, f.g ) * ( 0.5 + 1.2 * mid.b ) + 0.16 * exp( d.g * 1.7 ) ) * ( 0.65 + 0.35 * sin( p.x * 0.31 + p.y * 0.23 - uTime * 0.7 ) );
    gAlb += alb * walk; gRough = mix( gRough, rough, walk ); gN += ( a.rg - 0.5 ) * ( 0.9 - 0.4 * slab ) * ( 1.0 - kerb ) * walk; gEmit += emit * walk; high = a.a;
    #if LEVEL > 0
    gN += tip2 * walk;
    #endif
  }
  if ( lawn > 0.0 ) {
    // Blades finer than a pixel would twinkle with every step of the camera: a little softer than sharp, and from afar only what they give together.
    gDx *= 1.7; gDy *= 1.7; float near = 1.0 - smoothstep( 0.004, 0.014, pix );
    vec4 a = fine( p, ${layer(FINE.grass)} ); float bare = baldAt( big, mid );
    vec3 alb = mix( lawnAt( big, mid ), vec3( 0.04, 0.031, 0.022 ), bare ) * mix( 0.95, 0.2 + 1.5 * a.b, 0.4 + 0.6 * near );
    #if LEVEL > 0
    // between the blades that stand there it is dark
    alb *= mix( 0.45, 0.9, smoothstep( 5.0, 45.0, gFar ) );
    #else
    alb *= 0.8;
    #endif
    // it shines a little by itself, in waves that walk over the lawn
    // what nobody waters is straw and dust; it comes back in patches
    float dead = 1.0 - smoothstep( 0.0, 0.25, life.b * 1.25 - 0.5 * mid.r - 0.5 * big.b ); alb = mix( alb, mix( vec3( 0.105, 0.082, 0.045 ), vec3( 0.05, 0.043, 0.034 ), mid.g ) * ( 0.5 + 0.8 * a.b ), dead );
    float wave = 0.5 + 0.5 * sin( p.x * 0.11 + p.y * 0.07 + big.g * 9.0 - uTime * 0.5 ), tip = pow( max( smoothstep( 0.3, 1.0, a.a ), 0.0 ), 1.6 ) * ( 0.55 + 0.45 * mid.g );
    // deep in a park more of it, and flowers of light in drifts
    float park = ( 1.0 - smoothstep( -13.0, -5.0, d.r ) ), drift = smoothstep( 0.55, 0.9, mid.r * 0.6 + big.b * 0.4 );
    gEmit += lawn * q * TEAL * 0.22 * ( 1.0 - 0.8 * bare ) * ( tip * ( 0.004 + ( 0.07 + 0.12 * park ) * wave * wave * smoothstep( 0.5 - 0.25 * park, 0.95, mid.g ) + 0.03 * park ) + 0.7 * smoothstep( 0.965, 0.99, mid.b ) * mix( 0.05, smoothstep( 0.8, 1.0, a.a ), near ) * wave );
    // the light between the trees, and moss that creeps from the paths into the lawn
    gEmit += lawn * park * alb * PARK + lawn * q * park * TEAL * exp( - max( d.g, 0.0 ) * 1.1 ) * ( 0.03 + 0.05 * a.b + 0.04 * tip ) * 0.4;
    gEmit += lawn * q * park * drift * mix( 0.03, smoothstep( 0.86, 0.97, a.a ), near ) * mix( vec3( 0.05, 0.55, 1.0 ), vec3( 0.75, 0.12, 1.0 ), smoothstep( 0.4, 0.6, big.r ) ) * ( 0.35 + 0.65 * wave );
    gAlb += alb * lawn; gRough = mix( gRough, 0.85, lawn ); gN += ( a.rg - 0.5 ) * ( 0.35 + 0.95 * near ) * lawn; pool *= 1.0 - lawn;
  }
  // the edge above the water is covered with a stone
  float bank = cover( d.b + 0.35, f.b ); gAlb = mix( gAlb, vec3( 0.13 ), bank ); gRough = mix( gRough, 0.36, bank ); pool *= 1.0 - bank;
  // water in the joints and over everything that lies deep enough
  gRough = mix( gRough, 0.16, ( 1.0 - lawn ) * ( 1.0 - smoothstep( 0.2, 0.5, high ) ) * 0.7 );
  #if LEVEL > 1
  if ( pool > 0.1 && gFar < 16.0 ) gWave += ( drops( p, 0.52, 0.9 ) + drops( p.yx + 3.7, 0.37, 0.7 ) ) * 0.3 * pool * ( 1.0 - smoothstep( 7.0, 16.0, gFar ) );
  #endif
  if ( life.a < 1.0 ) {
    // dust, old leaves in the corners of the slabs, and a few weeds
    float mess = 1.0 - smoothstep( 0.0, 0.3, life.a * 1.3 - 0.6 * mid.g - 0.4 * big.r ), leaf = smoothstep( 0.66, 0.8, fine( p.yx, 0.0, 1.0 / 3.1 ).b * 0.6 + mid.b * 0.5 );
    gAlb = mix( gAlb, gAlb * 0.55 + vec3( 0.03, 0.027, 0.021 ) * ( 0.5 + mid.r ), mess * 0.8 * ( 1.0 - lawn ) ); gAlb = mix( gAlb, vec3( 0.1, 0.05, 0.018 ) * ( 0.4 + mid.g ), mess * leaf * 0.7 ); gRough = mix( gRough, 0.9, mess * 0.75 );
  }
  gAlb *= 1.0 - 0.55 * pool; gN *= 1.0 - pool; gRough = mix( gRough, 0.012, pool );
  gEmit += gAlb * light * 1.7 + wakeFloor( p );
  #if LEVEL == 0
  // the sky that the better levels get from their environment map
  gEmit += gAlb * vec3( 0.3, 0.3, 0.5 );
  #endif
}`;

const SHEEN = /* glsl */`
{
  vec3 eye = inverseTransformDirection( normalize( vViewPosition ), viewMatrix ); vec3 up = normalize( vec3( gN.x + gWave.x, 1.0, gN.y + gWave.y ) );
  float shine = ( 0.04 + 0.96 * pow( 1.0 - saturate( dot( up, eye ) ), 4.0 ) ) * pow( 1.0 - saturate( gRough ), 2.0 ) * 1.3;
  vec3 seen = city( vP.xz, eye, 5.0 + gFar * 0.35 );
  // Where no houses are in the mirror, on phones and on ground that lies higher or lower than the feet, still water would show nothing but bright sky and haze
  // around the lamps, as pale as spilt milk.
  float still = LEVEL > 1 ? max( 0.75, 1.0 - smoothstep( 0.02, 0.2, gRough ) ) : 1.0 - smoothstep( 0.02, 0.2, gRough ); seen = ( seen - fogColor * ( 1.9 - 1.2 * eye.y ) * 0.7 * still ) * ( 1.0 - 0.45 * still );
  #if LEVEL > 0
  // the mirror lies where the player stands: a slope of more than a few in a hundred would show something wrong
  vec2 at = vMir.xy / vMir.w + ( viewMatrix * vec4( up.x, 0.0, up.z, 0.0 ) ).xz * vec2( 0.05, 0.09 ); vec4 m = mirror( at, gRough ); m.a *= 1.0 - smoothstep( 0.025, 0.08, abs( vP.y - uFloor ) / max( gFar, 1.0 ) );
  #if LEVEL > 1
  // signs and lamps are drawn out to long soft streaks, as on every wet street; many of them together stay coloured and never turn into a white sheet
  vec3 streak = vec3( 0.0 ); for ( int i = 1; i < 5; i ++ ) { vec2 o = vec2( 0.0, 0.026 * float( i ) + 0.004 * float( i * i ) ); streak += max( image( at + o, 2.8 ).rgb + image( at - o, 2.8 ).rgb - 2.4, 0.0 ) * ( 0.5 - 0.1 * float( i ) ); }
  m.rgb += streak * 0.2 / ( 1.0 + 0.6 * ( streak.r + streak.g + streak.b ) );
  #endif
  seen = mix( seen, LEVEL > 1 ? m.rgb : seen + m.rgb, m.a );
  #endif
  outgoingLight += seen * shine;
  #if LEVEL > 0
  // The moon is in the mirror already. A second time, as the highlight of a lamp, it would lie on wet stone as a white patch of several metres.
  outgoingLight -= reflectedLight.directSpecular - lamps;
  // on dark stone its light is so weak that nobody saw a shadow: where it gets to the ground there is more of it, and in the shade nothing changes
  outgoingLight += ( reflectedLight.directDiffuse - unlit ) * 2.4;
  #endif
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
      // what shines on the ground before the moon is counted
      .replace('#include <lights_fragment_begin>', ShaderChunk.lights_fragment_begin.replace('#if ( NUM_DIR_LIGHTS > 0 )', 'vec3 lamps = reflectedLight.directSpecular, unlit = reflectedLight.directDiffuse;\n#if ( NUM_DIR_LIGHTS > 0 )'))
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
  fragmentShader: `uniform vec3 fogColor; uniform float fogDensity; varying float vOpen, vFogDepth; varying vec3 vEye; varying vec3 vP; varying vec2 vAt; uniform mat4 uReflMatrix;
    #define saturate( a ) clamp( a, 0.0, 1.0 )
    ${COMMON(level)}${SURFACE}
    void main() {
      vec2 p = vP.xz; gDx = dFdx( p ); gDy = dFdy( p ); float bank = -plain( vAt ).b;
      if ( vOpen < 0.5 && bank > 0.4 ) discard;
      float far = length( vEye ); vec3 eye = vEye / far;
      vec2 n = fine( p + vec2( 0.5, 0.2 ) * uTime, 1.0, 1.0 / 23.0 ).rg + fine( p.yx - vec2( 0.3, 0.45 ) * uTime, 1.0, 1.0 / 9.0 ).rg - 1.0;
      // more than real water would show from above: the river carries the light of the city
      vec3 up = normalize( vec3( n.x * 0.3, 1.0, n.y * 0.3 ) ); float shine = 0.2 + 0.55 * pow( 1.0 - saturate( dot( up, eye ) ), 3.0 );
      // where the ray that leaves the water passes the lamps and signs behind it; the waves draw them out to long streaks
      float flat2 = max( length( eye.xz ), 0.02 ), slope = max( eye.y / flat2, 0.035 ); vec2 dir = -eye.xz / flat2, over = vec2( -dir.y, dir.x ) * n.x * 7.0;
      vec3 streak = vec3( 0.0 ); float high = 1.6 + n.y * 1.4;
      for ( int i = 0; i < ( LEVEL > 0 ? 6 : 3 ); i ++ ) { streak += glowAt( p + over + dir * min( high / slope, 150.0 ) ); high *= LEVEL > 0 ? 1.62 : 2.6; }
      // many lamps together stay coloured and never turn into a white sheet
      streak *= LEVEL > 0 ? 0.36 : 0.4; float sum = dot( streak, vec3( 0.3, 0.5, 0.2 ) ); streak = max( mix( vec3( sum ), streak, 1.7 ), 0.0 ) / ( 1.0 + 1.5 * sum );
      vec3 seen = fogColor * ( 1.5 - 0.9 * eye.y );
      #if LEVEL > 0
      // The mirror lies at the feet of the player and the river below them: look up what stands some 40 metres behind this place instead of the place itself.
      vec3 far3 = vec3( p.x, vP.y - uFloor, p.y ) + vec3( dir.x, slope, dir.y ) * 40.0; vec4 q4 = uReflMatrix * vec4( far3, 1.0 );
      vec4 m = mirror( q4.xy / max( q4.w, 0.01 ) + n * vec2( 0.012, 0.035 ), 0.12 ); seen = mix( seen, LEVEL > 1 ? m.rgb * 1.15 : seen + m.rgb, m.a );
      #endif
      seen += streak; float glint = smoothstep( 0.62, 0.8, fine( p * 1.7 + n * 0.8 - uTime * 0.22, 0.0, 1.0 / 6.0 ).b * 0.6 + n.x * 0.5 + 0.25 );
      vec3 c = vec3( 0.002, 0.009, 0.018 ) + glowAt( p ) * vec3( 0.03, 0.07, 0.08 ) + seen * shine * ( 0.85 + 1.1 * glint );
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

/** What is left where nothing is loaded: a dark plain behind everything else, as far away as a picture can show. From high above (`uUp`) it has the parks, the water and the squares of the plan of the city (`uPlan`, over `uArea`: x, z and how far), as dark as the places are. */
export const plainMaterial = () => new ShaderMaterial({
  uniforms: { fogColor: { value: new Color() }, fogDensity: { value: 0 }, uLife, uUp: { value: 0 }, uPlan: { value: null as Texture | null }, uArea: { value: new Vector4(0, 0, 1, 1) } }, fog: true,
  vertexShader: `varying float vFogDepth; varying vec2 vAt; void main() { vAt = ( modelMatrix * vec4( position, 1.0 ) ).xz; ${PROJECT} vFogDepth = -mvPosition.z;
#ifdef USE_REVERSED_DEPTH_BUFFER
 gl_Position.z = 0.0;
#else
 gl_Position.z = gl_Position.w * 0.999999;
#endif
 }`,
  fragmentShader: `uniform vec3 fogColor; uniform float fogDensity, uUp; uniform sampler2D uPlan; uniform vec4 uArea; varying float vFogDepth; varying vec2 vAt; ${LIFE_GLSL}
    void main() {
      vec3 c = fogColor * 0.7;
      if ( uUp > 0.0 ) { vec2 at = ( vAt - uArea.xy ) / uArea.zw, in_ = step( abs( at - 0.5 ), vec2( 0.5 ) ); vec3 own = texture2D( uPlan, vec2( at.x, 1.0 - at.y ) ).rgb; float park = smoothstep( 0.008, 0.015, own.g ) * ( 1.0 - smoothstep( 0.03, 0.06, own.b ) ); /* the meadows go on where the real ones end */ own = ( own * 0.5 + park * vec3( 0.017, 0.056, 0.026 ) ) * ( 0.3 + 0.7 * lifeAt( vAt ).r ); c = mix( c, mix( vec3( 0.003, 0.002, 0.008 ), own, in_.x * in_.y ), uUp ); }
      gl_FragColor = vec4( mix( c, fogColor, 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ) ), 1.0 );
    }`,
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
      float net = clamp( ( 0.02 - e ) / w + 0.5, 0.0, 1.0 ) * min( 1.0, 0.04 / w ), ring = exp( -6.0 * abs( fract( d * 0.09 - uTime * 0.35 ) - 0.5 ) ), cell = pow( max( 0.5 + 0.5 * sin( uTime * ( 0.6 + rnd ) + rnd * 40.0 ), 0.0 ), 6.0 );
      vec3 c = mix( CYAN, PINK, smoothstep( 1.0, 9.0, vP.y - uMe.y + 2.0 * rnd ) );
      gl_FragColor = vec4( c * near * near * 0.6 * ( net * ( 0.5 + 1.6 * ring ) + 0.05 + 0.16 * cell * smoothstep( 0.0, 0.2, e ) + 0.5 * exp( -40.0 * e * e ) * ring * 0.3 ), 1.0 );
    }`,
});
