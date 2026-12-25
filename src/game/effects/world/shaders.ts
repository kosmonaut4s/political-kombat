/**
 * Shaders of the supplied effect lab (version 5): wave, glow, ribbon and hexagon shield with the formulas they came with. Two things
 * differ. The noise is read from the shared noise picture, because phones cannot afford to compute it for every pixel. And the lab
 * painted straight onto the screen, while here the picture is linear light that is exposed and bloomed afterwards; LIGHT translates.
 */
const LIGHT = /* glsl */`
/** Light that ends up as brightness y on the screen: the curve of the finished picture, turned round. */
vec3 back( vec3 y ) { vec3 s = y * y, q = s * s * s; return s * ( 1.25 - 0.25 * y ) * ( 1.0 + 2.2 * q * q ); }
/** The lab added the brightness y to a point of the screen. How much light that takes depends on what is there already; a street at night is the measure. */
vec3 added( vec3 y ) { return back( min( y + 0.3, vec3( 1.0 ) ) ) - 0.1058; }
`;
const HEAD = /* glsl */`
varying vec2 vUv; varying vec3 vP, vN, vV; varying vec4 vCol, vPar, vExt; uniform sampler2D tN;
const float PI = 3.14159265;
${LIGHT}
/** soft noise, 0..1, with cells one unit wide; \`z\` lets it drift */
float noise( vec2 p, float z ) { return textureLod( tN, p * 0.0625 + z * vec2( 0.031, 0.043 ), 0.0 ).g; }
/** Upright sheets fade towards the ground, otherwise the street would cut them off along a straight line. */
float ground() { return mix( smoothstep( 0.0, 0.3, cameraPosition.y - vV.y ), 1.0, step( 0.7, abs( normalize( vN ).y ) ) ); }
/** Colour c with the strength f, as the lab added it. It covers a little of what is behind it, so that it also shows in front of a bright sky. */
void glow( vec3 c, float f, float cover ) {
  f = clamp( f * ground(), 0.0, 1.5 ); if ( f < 0.004 ) discard;
  gl_FragColor = vec4( added( c * f ), clamp( f * cover, 0.0, 0.72 ) );
}
`;

/** Shock ring at 0.7 of the plane, with ticks along its outer edge. */
export const WAVE = /* glsl */`${HEAD}
void main() {
  vec2 p = vUv * 2.0 - 1.0; float a = atan( p.y, p.x ), r = length( p ), t = vPar.x; if ( r > 1.0 ) discard;
  float flame = noise( p * 9.0, t * 3.0 ), d = r - ( 0.70 + 0.007 * sin( a * 11.0 + t * 8.0 ) + 0.013 * ( flame - 0.5 ) );
  float core = exp( - abs( d ) * 108.0 ), edge = exp( - abs( d + 0.045 ) * 22.0 ) * ( 0.25 + 0.75 * flame );
  float ticks = exp( - abs( d - 0.051 ) * 90.0 ) * pow( max( 0.0, cos( a * 42.0 ) ), 12.0 ), g = exp( - abs( d + 0.10 ) * 10.0 ) * 0.18;
  float flare = noise( p * 32.0, t * 4.0 ), sparks = pow( max( 0.0, sin( 52.0 * a + flame * 5.0 ) ), 8.0 ) * exp( - abs( d - 0.018 ) * 10.0 ) * 0.55 * flare;
  glow( mix( vCol.rgb, vec3( 1.0, 0.96, 0.84 ), core * 0.63 ), clamp( core * 0.9 + edge * 0.51 + ticks * 0.32 + g + sparks, 0.0, 1.0 ) * vCol.a, 0.3 );
}`;

/** Soft light. */
export const AURA = /* glsl */`${HEAD}
void main() {
  vec2 v = vUv * 2.0 - 1.0; float r = length( v ); if ( r > 1.0 ) discard;
  float n = 0.45 + 0.55 * noise( v * 5.0, vPar.x * 0.8 );
  glow( vCol.rgb, pow( max( 0.0, 1.0 - r ), 3.0 ) * ( 0.4 + n * 0.72 ) * vCol.a, 0.22 );
}`;

/** Band that winds round an axis. */
export const CURL = /* glsl */`${HEAD}
void main() {
  float d = abs( vUv.y * 2.0 - 1.0 ), t = vPar.x, end = max( 0.0, sin( PI * clamp( vUv.x, 0.0, 1.0 ) ) );
  float n = noise( vec2( vUv.x * 19.0 - t * 6.0, vUv.y * 7.0 ), t * 1.3 ), l = pow( max( 0.0, 1.0 - d ), 1.9 );
  float wire = exp( - abs( d - 0.45 ) * 27.0 ) * ( 0.4 + n * 0.6 ), str = pow( max( 0.0, sin( vUv.x * 66.0 + t * 19.0 + 3.0 * n ) ), 8.0 );
  // where the band turns away from the eye it would show a hard outline
  float side = smoothstep( 0.02, 0.5, abs( dot( normalize( vN ), normalize( vV ) ) ) );
  glow( mix( vCol.rgb, vec3( 0.84, 1.0, 0.91 ), l * 0.46 ), end * side * ( l * ( 0.36 + n * 0.56 ) + wire * 0.24 + str * l * 0.27 ) * vCol.a * 1.25, 0.34 );
}`;

/** Curved shield of hexagons with gold edges. */
export const BARRIER = /* glsl */`${HEAD}
void main() {
  vec2 p = vUv * 2.0 - 1.0; float a = atan( p.y, p.x ), r = length( p ), t = vPar.x; if ( r > 1.0 ) discard;
  p *= vec2( 12.0, 14.0 ); vec2 s = vec2( 1.0, 1.73205 ), q1 = mod( p, s ) - s * 0.5, q2 = mod( p - s * 0.5, s ) - s * 0.5, q = abs( dot( q1, q1 ) < dot( q2, q2 ) ? q1 : q2 );
  float h = max( q.x, dot( q, vec2( 0.5, 0.866 ) ) ), hex = smoothstep( 0.447, 0.495, h ), flow = 0.4 + 0.6 * pow( max( 0.0, 0.5 + 0.5 * sin( r * 23.0 - t * 11.0 + sin( a * 6.0 ) ) ), 3.0 );
  float rim = smoothstep( 0.79, 0.99, r ), gleam = pow( max( 0.0, 0.5 + 0.5 * cos( ( p.x - p.y ) * 1.2 + t * 6.0 ) ), 12.0 );
  vec3 c = mix( vCol.rgb, vec3( 1.0, 0.61, 0.20 ), hex * flow * 0.82 );
  float f = clamp( ( 0.075 + 0.27 * hex * flow + 0.40 * rim + 0.14 * gleam ) * vCol.a * ground(), 0.0, 1.0 ); if ( f < 0.004 ) discard;
  // the lab laid it over the picture like glass instead of adding it
  gl_FragColor = vec4( max( back( mix( vec3( 0.35 ), c, f ) ) - ( 1.0 - f ) * 0.142, vec3( 0.0 ) ), f );
}`;

/** Things: a print or a plain colour. Par: strength of the light, share of the shading that comes from the way a face is turned. */
export const THING = /* glsl */`
varying vec2 vUv; varying vec3 vP, vN, vV; varying vec4 vCol, vPar, vExt;
#ifdef PRINT
uniform sampler2D tMap;
#endif
void main() {
  vec3 n = normalize( vN ); n *= dot( n, vV ) < 0.0 ? -1.0 : 1.0;
  float lit = mix( 1.0, 0.42 + 0.5 * max( 0.0, n.z ) + 0.42 * max( 0.0, n.y ) + 0.12 * abs( n.x ), vPar.y );
  vec4 c = vec4( vCol.rgb, 1.0 );
#ifdef PRINT
  c *= texture2D( tMap, vUv ); if ( c.a < 0.02 ) discard;
#endif
  float a = c.a * vCol.a; if ( a < 0.004 ) discard;
  gl_FragColor = vec4( c.rgb * lit * vPar.x * a, a );
}`;
/** Light with a hard edge: rods, arcs and pillars. Par: strength, share of what is behind it that it covers. */
export const BEAM = /* glsl */`
varying vec2 vUv; varying vec3 vP, vN, vV; varying vec4 vCol, vPar, vExt;
#ifdef PRINT
uniform sampler2D tMap;
#endif
void main() {
  float a = vCol.a;
#ifdef PRINT
  vec4 m = texture2D( tMap, vUv ); a *= m.a;
#endif
  if ( a < 0.004 ) discard;
  gl_FragColor = vec4( vCol.rgb * a * ( 0.45 + 0.55 * a ) * vPar.x, clamp( a * vPar.y, 0.0, 0.7 ) );
}`;

/** Thin triangle of light that fades towards its tip. Its colour went through the conversion of the screen once more in the lab, which makes it almost white: hence the root. */
export const SPIKE = /* glsl */`${LIGHT}
varying vec2 vUv; varying vec3 vP, vN, vV; varying vec4 vCol, vPar, vExt;
void main() {
  float f = vCol.a * ( 1.0 - vUv.x ); if ( f < 0.004 ) discard;
  gl_FragColor = vec4( added( sqrt( vCol.rgb * f ) ), clamp( f * 0.3, 0.0, 0.6 ) );
}`;

export const MOTE_VERT = /* glsl */`
attribute vec3 aColor, aStyle; attribute float aSize; uniform float uHigh; varying vec3 vCol, vStyle;
void main() {
  vec4 p = modelViewMatrix * vec4( position, 1.0 ); vCol = aColor; vStyle = aStyle; gl_Position = projectionMatrix * p;
  gl_PointSize = clamp( aSize * uHigh * 0.35 * projectionMatrix[ 1 ][ 1 ] / max( 1.0, - p.z ), 1.0, uHigh * 0.13 );
}`;
/** Spark, smoke and dot. Style: strength, turn, kind. */
export const MOTE_FRAG = /* glsl */`${LIGHT}
varying vec3 vCol, vStyle;
void main() {
  vec2 p = ( gl_PointCoord - 0.5 ) * 2.0; float s = sin( vStyle.y ), c = cos( vStyle.y ); p = mat2( c, - s, s, c ) * p;
  float r = length( p ), a = pow( max( 0.0, 1.0 - r ), 2.3 );
  if ( vStyle.z < 0.5 ) a = exp( - abs( p.x ) * 3.5 - abs( p.y ) * 14.0 ) * ( 1.0 - smoothstep( 0.67, 1.0, r ) ) + 0.35 * a;
  else if ( vStyle.z < 1.5 ) a = pow( max( 0.0, 1.0 - r ), 0.8 ) * ( 0.36 + 0.3 * cos( p.x * 11.0 + p.y * 8.0 ) + 0.28 * sin( p.x * 19.0 - p.y * 7.0 ) );
  float f = clamp( a * vStyle.x, 0.0, 1.5 ); if ( f < 0.004 ) discard;
  gl_FragColor = vec4( added( vCol * f ), clamp( f * 0.2, 0.0, 0.5 ) );
}`;
