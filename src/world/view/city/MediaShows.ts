import { BEAR_SIZE, CELLS, HEADS, INK, INK_GLSL, LOUDS, ROWS } from './MediaArt';
import { NEWS } from './MediaNews';

/**
 * What runs on the walls of lamps. Every wall has a small picture of its own with one point for each lamp, and one of these shows paints it anew all
 * the time. In a show p goes from -a to a and from -1 to 1, e is one lamp, A and B are the two colours of the wall, o is the eye of the player and d
 * the way it looks through this lamp: whatever has depth moves against the frame when somebody walks by.
 */
const SHARE = /* glsl */`
uniform float uTime, uStill; uniform sampler2D uInk; uniform vec4 uCell[ ${CELLS} ]; uniform float uWide[ ${CELLS} ]; uniform vec3 uNeon[ 6 ];
flat varying vec4 vShow, vEye; varying vec2 vLamp;
${INK_GLSL}
const vec3 W = vec3( 0.86, 0.93, 1.0 );
float t, a, e; vec2 N; vec3 A, B;
float h1( float n ) { n = fract( n * 0.1031 ); n *= n + 33.33; n *= n + n; return fract( n ); }
float h2( vec2 p ) { vec3 q = fract( p.xyx * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float n1( float x ) { float i = floor( x ), f = x - i; return mix( h1( i ), h1( i + 1.0 ), f * f * ( 3.0 - 2.0 * f ) ); }
float n2( vec2 p ) { vec2 i = floor( p ), f = p - i; f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + 1.0 ), f.x ), f.y ); }
/** how much of a lamp lies within something, from its distance */
float on( float d ) { return clamp( 0.5 - d / e, 0.0, 1.0 ); }
float box( vec2 p, vec2 b ) { p = abs( p ) - b; return length( max( p, 0.0 ) ) + min( max( p.x, p.y ), 0.0 ); }
float rod( vec2 p, vec2 u, vec2 v ) { p -= u; v -= u; return length( p - v * clamp( dot( p, v ) / dot( v, v ), 0.0, 1.0 ) ); }
/** a text that fills a box of the size s around c */
float ink( int i, vec2 p, vec2 c, vec2 s ) {
  vec2 q = ( p - c ) / s + 0.5; if ( q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 ) return 0.0;
  vec4 at = uCell[ i ]; return smoothstep( 0.3, 0.7, textureLod( uInk, at.xy + q * at.zw, log2( max( at.w * ${INK.h}.0 * e / s.y, 1.0 ) ) ).r );
}
vec2 fit( int i, vec2 most ) { float h = min( most.y, most.x / uWide[ i ] ); return vec2( h * uWide[ i ], h ); }
/** a text as large as the box allows without being stretched */
float word( int i, vec2 p, vec2 c, vec2 most ) { return ink( i, p, c, fit( i, most ) ); }
/** one that runs through, by whole lamps */
float strip( int i, vec2 p, float y, float h, float speed ) {
  vec2 q = vec2( ( floor( ( p.x + t * speed ) / e ) * e ) / ( h * uWide[ i ] ), ( p.y - y ) / h + 0.5 ); if ( q.y < 0.0 || q.y > 1.0 ) return 0.0;
  vec4 at = uCell[ i ]; return smoothstep( 0.3, 0.7, textureLod( uInk, vec2( q.x, at.y + q.y * at.w ), log2( max( at.w * ${INK.h}.0 * e / h, 1.0 ) ) ).r );
}
float mark( float i, vec2 q ) { if ( q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 ) return 0.0; vec4 at = uCell[ MARKS ]; return textureLod( uInk, at.xy + vec2( ( mod( i, 9.0 ) + q.x ) / 9.0, q.y ) * at.zw, 1.0 ).r; }
float digit( float i, vec2 q ) { if ( q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 ) return 0.0; vec4 at = uCell[ DIGITS ]; return smoothstep( 0.3, 0.7, textureLod( uInk, at.xy + vec2( ( i + q.x ) / 10.0, q.y ) * at.zw, 0.7 ).r ); }
/** stripes of a building site, they run */
float stripes( vec2 p, float w ) { return step( 0.5, fract( ( p.x + p.y ) / w - t * 0.25 ) ); }
`;

const FLAT = /* glsl */`
vec3 news( vec2 p ) {
  float k = floor( t / 8.0 ), f = t - k * 8.0; vec2 s = p - vec2( 0.0, -0.66 ); vec3 c = mix( B * 0.06, A * 0.2, smoothstep( -0.8, 0.7, p.y ) );
  // rays of a sun that goes down behind the headline
  c += A * 0.22 * step( 0.5, fract( atan( s.x, s.y ) * 3.5 + t * 0.05 ) ) * exp( - length( s ) * 0.8 ); c = mix( c, mix( A, vec3( 1.0, 0.5, 0.1 ), 0.5 ) * step( 0.24, fract( s.y * 9.0 - t * 0.2 ) ) * 0.7, on( length( s ) - 0.42 ) );
  if ( p.y > 0.6 ) c = mix( A * 0.62, vec3( 0.0 ), word( PAPER, p, vec2( 0.0, 0.8 ), vec2( a * 1.84, 0.27 ) ) );
  else if ( p.y < -0.66 ) c = vec3( 0.012, 0.01, 0.02 ) + vec3( 1.0, 0.5, 0.06 ) * strip( STRIP, p, -0.835, 0.23, 0.55 ) * 0.95 + B * on( abs( p.y + 0.67 ) - e ) * 0.8;
  else {
    int i = HEAD + int( mod( k, ${HEADS}.0 ) ); vec2 most = vec2( a * 1.8, 1.1 ), at = vec2( 0.0, -0.03 );
    // it is built up slat by slat, and goes the same way
    float slat = floor( ( p.y + 0.66 ) * 8.0 ) * 0.06, there = step( slat, f ) * step( f, 7.4 + slat ), m = word( i, p, at, most ) * there;
    c = mix( mix( c, A * 0.02, 0.75 * there * word( i, p, at + vec2( 0.035, -0.035 ), most ) ), W * 0.95, m );
  }
  return c;
}
vec3 number( vec2 p ) {
  float beat = t * 1.7, n = 2148350.0 + floor( beat ), f = smoothstep( 0.0, 0.55, fract( beat ) ), w = min( a * 1.86 / 7.0, 0.62 ), h = w * 1.33; vec3 c = B * 0.05 * ( 0.6 + 0.4 * step( 0.5, fract( p.y / e * 0.25 ) ) );
  c += A * 0.55 * on( 0.68 - p.y ) * ( 1.0 - word( OFFICE, p, vec2( 0.0, 0.84 ), vec2( a * 1.7, 0.2 ) ) );
  c += W * 0.75 * word( YOURS, p, vec2( 0.0, 0.52 ), vec2( a * 1.7, 0.16 ) );
  vec2 q = vec2( p.x / w + 3.5, p.y / h + 0.5 ); float place = floor( q.x );
  if ( place >= 0.0 && place < 7.0 && abs( p.y ) < h * 0.5 ) {
    // a wheel only turns on when all wheels to the right of it go from nine to nought
    float ten = 1.0; for ( int i = 0; i < 6; i++ ) if ( float( i ) < 6.0 - place ) ten *= 10.0;
    float was = mod( floor( n / ten ), 10.0 ), next = mod( floor( ( n + 1.0 ) / ten ), 10.0 ), r = was == next ? 0.0 : f, y = q.y * 1.25 - 0.125, x = fract( q.x ) * 1.12 - 0.06;
    float m = max( digit( was, vec2( x, y - r * 1.25 ) ), digit( next, vec2( x, y + ( 1.0 - r ) * 1.25 ) ) ), round_ = sqrt( max( 0.0, 1.0 - 3.2 * ( q.y - 0.5 ) * ( q.y - 0.5 ) ) );
    c = mix( B * 0.16, mix( B, W, 0.35 ) * 0.95, m ) * round_ * ( 1.0 - 0.8 * on( abs( fract( q.x + 0.5 ) - 0.5 ) * w - e ) );
  }
  // a queue of points in which nobody moves, and the only one that is served
  vec2 g = vec2( ( p.x + a ) / 0.1, ( p.y + 0.63 ) / 0.1 ), id = floor( g ); if ( id.y >= 0.0 && id.y < 2.0 ) c += mix( A, B, h2( id ) ) * on( ( length( fract( g ) - 0.5 ) - 0.3 ) * 0.1 ) * ( 0.25 + 0.6 * step( fract( id.x * 0.043 + id.y * 0.5 ), fract( t * 0.05 ) ) );
  c += A * 0.9 * word( SERVED, p, vec2( 0.0, -0.76 ), vec2( a * 1.5, 0.13 ) ); c += vec3( 1.0, 0.5, 0.06 ) * 0.8 * word( PATIENCE, p, vec2( 0.0, -0.92 ), vec2( a * 1.8, 0.1 ) );
  return c;
}
vec3 clauses( vec2 p, vec3 o, vec3 d ) {
  vec3 c = B * 0.025; float big = word( CLAUSE, p, vec2( 0.0, 0.08 ), vec2( a * 1.7, 1.55 ) );
  // three curtains of falling signs, one behind the other
  for ( int i = 2; i >= 0; i-- ) {
    float z = float( i ) * 0.5, cell = 0.17 - 0.03 * float( i ); vec2 at = ( o + d * ( ( - z - o.z ) / d.z ) ).xy, g = vec2( at.x / cell, at.y / ( cell * 1.2 ) ), id = floor( g ); float lane = h2( vec2( id.x, float( i ) * 7.0 ) ), fall = 5.0 + 6.0 * lane, y = id.y + t * fall, run = 14.0 + 8.0 * lane, tail = mod( y, run ) / run;
    float m = mark( floor( h2( id + floor( t * 1.5 + lane * 9.0 ) ) * 9.0 ), fract( g ) * 1.1 - 0.05 ), light = ( 1.0 - tail ) * ( 1.0 - tail ); light *= light; vec3 hue = mix( mix( B, A, big ), W, 0.75 * step( tail, 1.0 / run ) ); c += hue * m * ( light * 1.1 + 0.05 + 0.3 * big ) / ( 1.0 + z );
  }
  c += A * 0.1 * big; if ( p.y < -0.78 ) c = mix( A * 0.6, vec3( 0.0 ), word( RULE, p, vec2( 0.0, -0.89 ), vec2( a * 1.8, 0.13 ) ) );
  return c;
}
/** somebody who waits, one unit high; s is where he is in his step */
float person( vec2 p, float s, float bag ) {
  float d = min( length( p - vec2( 0.0, 0.88 ) ) - 0.115, rod( p, vec2( 0.0, 0.64 ), vec2( 0.0, 0.42 ) ) - 0.14 );
  d = min( d, min( rod( p, vec2( -0.05, 0.36 ), vec2( -0.06 - s, 0.05 ) ), rod( p, vec2( 0.05, 0.36 ), vec2( 0.06 + s, 0.05 ) ) ) - 0.055 );
  return bag > 0.6 ? min( d, box( p - vec2( 0.2, 0.24 ), vec2( 0.09, 0.11 ) ) ) : d;
}
vec3 queue( vec2 p ) {
  vec3 c = mix( A * 0.3, B * 0.12, smoothstep( -0.6, 0.9, p.y ) ); c *= 0.75 + 0.25 * step( 0.5, fract( length( p - vec2( 0.0, 0.1 ) ) * 5.0 - t * 0.3 ) );
  float beat = t / 2.4, moved = floor( beat ) + smoothstep( 0.0, 0.3, fract( beat ) ), walk = sin( min( fract( beat ) / 0.3, 1.0 ) * 6.2832 ) * 0.09;
  for ( int i = 0; i < 3; i++ ) { // from the back to the front, each row the other way
    float r = float( i ), high = 0.42 + 0.2 * r, foot = -0.28 - 0.21 * r - 0.06 * r * r, way = mod( r, 2.0 ) < 0.5 ? 1.0 : -1.0, gap = high * 0.62, x = p.x * way / gap + moved + r * 3.7, id = floor( x );
    c = mix( c, vec3( 0.01, 0.0, 0.02 ), 0.5 * on( p.y - foot ) ); float who = h1( id + r * 50.0 ), m = on( person( vec2( ( fract( x ) - 0.5 ) * gap, p.y - foot ) / high / ( 0.9 + 0.12 * who ), walk, who ) * high );
    c = mix( c, mix( mix( A, B, step( 0.45, who ) ), W, step( 0.86, who ) * 0.8 ) * ( 0.3 + 0.24 * r ), m );
  }
  c = mix( c, W * 0.95, word( STAND, p, vec2( 0.0, 0.8 ), vec2( a * 1.84, 0.3 ) ) );
  vec2 s = fit( PREMIUM, vec2( a * 1.2, 0.2 ) ); vec2 q = p - vec2( 0.0, 0.5 ); c = mix( c, vec3( 1.0, 0.55, 0.05 ) * ( 0.75 + 0.35 * exp( - 30.0 * abs( fract( ( q.x - q.y ) * 0.35 - t * 0.3 ) - 0.5 ) ) ) * ( 1.0 - word( PREMIUM, q, vec2( 0.0 ), s ) ), on( box( q, s * 0.5 + 0.045 ) ) );
  float k = step( 4.0, mod( t, 8.0 ) ); return mix( c, W * 0.9, k > 0.5 ? word( LONGER, p, vec2( 0.0, 0.26 ), vec2( a * 1.6, 0.17 ) ) : word( FEE, p, vec2( 0.0, 0.26 ), vec2( a * 1.6, 0.17 ) ) );
}
float price( float x ) { return 0.34 * n1( x * 1.3 ) + 0.2 * n1( x * 3.1 + 7.0 ) + 0.09 * n1( x * 8.0 ) + 0.03 * n1( x * 23.0 ); }
vec3 sausage( vec2 p ) {
  vec2 g = abs( fract( vec2( p.x + t * 0.12, p.y ) / 0.25 ) - 0.5 ) * 0.25; vec3 c = B * 0.03 + B * 0.16 * on( 0.125 - max( g.x, g.y ) - e * 0.2 );
  float now = a * 0.62, x = min( p.x, now ), s = x + t * 0.12, y = -0.72 + price( s ) * 1.2 + 0.24 * ( x / a + 1.0 ), slope = ( price( s + 0.01 ) - price( s - 0.01 ) ) * 60.0 + 0.2, d = abs( p.y - y ) / sqrt( 1.0 + slope * slope ); vec3 hue = mix( vec3( 1.0, 0.2, 0.02 ), vec3( 1.0, 0.62, 0.08 ), smoothstep( -0.8, 0.5, p.y ) );
  if ( p.x < now ) { c += hue * on( p.y - y ) * ( 0.1 + 0.4 * max( 0.0, 1.0 - ( y - p.y ) * 1.4 ) ) * ( 0.7 + 0.3 * step( 0.5, fract( p.x / e * 0.25 ) ) ); c += hue * ( on( d - 0.016 ) + 0.4 * exp( - d * 16.0 ) ); }
  else { float rise = y + ( p.x - now ) * 1.9; c += W * 0.6 * on( abs( p.y - rise ) * 0.46 - 0.012 ) * step( 0.5, fract( p.x * 14.0 - t ) ); }
  float r = length( p - vec2( now, y ) ), ring = fract( t * 0.7 ); if ( p.y < 0.5 ) c += W * on( r - 0.035 ) + hue * on( abs( r - ring * 0.25 ) - 0.008 ) * ( 1.0 - ring );
  if ( p.y > 0.52 ) c *= 0.25;
  c += vec3( 1.0, 0.5, 0.06 ) * 0.95 * word( SAUSAGE, p, vec2( 0.0, 0.83 ), vec2( a * 1.84, 0.24 ) ); vec2 k = vec2( - a * 0.42, 0.55 ); c = mix( c, W * 0.95, word( COST, p, k, vec2( a * 0.95, 0.24 ) ) );
  c = mix( c, vec3( 0.1, 1.0, 0.42 ) * 0.9, max( word( RISE, p, vec2( a * 0.55, 0.55 ), vec2( a * 0.6, 0.2 ) ), on( max( abs( p.x - a * 0.17 ) * 1.6 + ( p.y - 0.62 ), 0.48 - p.y ) - 0.0 ) ) );
  if ( p.y < -0.82 ) c = mix( vec3( 1.0, 0.25, 0.02 ) * 0.6, vec3( 0.0 ), word( ADVICE, p, vec2( 0.0, -0.91 ), vec2( a * 1.85, 0.12 ) ) );
  return c;
}
vec3 permit( vec2 p ) {
  // a test card, dimmed: bars, below them a scale, over it the text
  float bar = floor( ( p.x / a + 1.0 ) * 3.5 ); vec3 c = 0.34 * ( bar < 1.0 ? W : bar < 2.0 ? vec3( 1.0, 0.5, 0.05 ) : bar < 3.0 ? B : bar < 4.0 ? vec3( 0.1, 1.0, 0.42 ) : bar < 5.0 ? A : bar < 6.0 ? vec3( 1.0, 0.06, 0.06 ) : vec3( 0.12, 0.12, 1.0 ) );
  if ( p.y < -0.35 ) c = vec3( 0.3 ) * floor( ( p.x / a + 1.0 ) * 5.0 ) / 10.0 * mix( A, W, 0.5 ); c *= 0.8 + 0.2 * step( 0.5, fract( p.y / e * 0.25 + t * 2.0 ) ); c *= 1.0 + 1.4 * exp( - 40.0 * abs( fract( p.y * 0.5 - t * 0.12 ) - 0.5 ) );
  vec2 s = fit( PERMIT, vec2( a * 1.55, 0.95 ) ), q = p - vec2( 0.0, 0.06 ); c = mix( c, vec3( 0.008, 0.006, 0.02 ), on( box( q, s * 0.5 + 0.09 ) ) ); c += B * on( abs( box( q, s * 0.5 + 0.06 ) ) - 0.008 ); c = mix( c, W * 0.95, word( PERMIT, q, vec2( 0.0 ), s ) );
  // the stamp comes down and is taken away again
  float f = mod( t, 7.0 ), z = 1.0 + 2.5 * ( 1.0 - smoothstep( 0.0, 0.18, f ) ); vec2 r = mat2( 0.96, 0.28, -0.28, 0.96 ) * ( p - vec2( a * 0.2, -0.36 ) ) / z, w = fit( CHECK, vec2( a * 1.15, 0.24 ) );
  float stamp = max( ink( CHECK, r, vec2( 0.0 ), w ), on( abs( box( r, w * 0.5 + 0.07 ) ) - 0.02 ) ) * step( f, 5.6 ) * smoothstep( 0.22, 0.4, 0.3 + n2( r * 9.0 ) ); c = mix( c, vec3( 1.0, 0.04, 0.05 ), stamp );
  if ( abs( p.y ) > 0.84 ) c = vec3( 1.0, 0.55, 0.03 ) * 0.62 * stripes( p, 0.26 ); if ( p.y < -0.66 && p.y > -0.84 ) c = mix( c * 0.2, W * 0.8, word( SINCE, p, vec2( 0.0, -0.75 ), vec2( a * 1.3, 0.12 ) ) );
  return c;
}
vec3 loud( vec2 p ) {
  // rows of huge words, every second one inside out; they breathe, so one is always larger than the others
  float rows = a > 2.4 ? 2.0 : a > 1.45 ? 3.0 : 5.0, y = ( p.y + 1.0 ) * 0.5; y += 0.045 * sin( y * 6.2832 - t * 0.9 ); float r = clamp( floor( y * rows ), 0.0, rows - 1.0 ), v = y * rows - r, way = mod( r, 2.0 ) < 0.5 ? 1.0 : -1.0, k = floor( t / 7.0 );
  int i = LOUD + int( mod( r + k * 2.0, ${LOUDS}.0 ) ); float w = 2.0 / rows * uWide[ i ] * 0.95, x = ( p.x + way * t * ( 0.24 + 0.05 * r ) ) / ( w + 0.16 ), m = ink( i, vec2( ( fract( x ) - 0.5 ) * ( w + 0.16 ), v ), vec2( 0.0, 0.5 ), vec2( w, 0.86 ) );
  vec3 hue = mod( r + k, 3.0 ) < 1.0 ? A : mod( r + k, 3.0 ) < 2.0 ? B : W * 0.8; return way > 0.0 ? hue * ( 0.04 + 0.9 * m ) : hue * 0.66 * ( 1.0 - m );
}
vec3 board( vec2 p ) {
  float rows = a > 2.0 ? 3.0 : a > 1.45 ? 4.0 : 6.0, h = 1.68 / rows, r = floor( ( 0.72 - p.y ) / h ), v = ( 0.72 - p.y ) / h - r; vec3 c = vec3( 0.004, 0.006, 0.014 );
  if ( p.y > 0.72 ) c = mix( A * 0.6, vec3( 0.0 ), max( word( CITY, p, vec2( - a * 0.62, 0.86 ), vec2( a * 0.6, 0.22 ) ), word( WAITS, p, vec2( a * 0.35, 0.86 ), vec2( a * 1.1, 0.19 ) ) ) );
  else if ( r < rows ) {
    // now and then a row turns over, its flaps fall one after the other from left to right
    float beat = t / 6.0 + r * 0.37 - ( p.x / a + 1.0 ) * 0.06, turn_ = clamp( fract( beat ) * 12.0, 0.0, 1.0 ), fall = abs( cos( turn_ * 3.1416 ) ), n = mod( floor( beat ) + r * 3.0 - ( turn_ < 0.5 ? 1.0 : 0.0 ), ${ROWS}.0 );
    float m = ink( BOARD + int( n ), vec2( p.x, ( 0.5 - v ) / max( fall, 0.08 ) ), vec2( 0.0 ), vec2( a * 1.88, 0.62 ) ); vec2 g = vec2( fract( ( p.x / a + 1.0 ) * 14.0 ), v );
    c = B * 0.07 * ( 0.7 + 0.5 * v ) * on( ( 0.04 - min( min( g.x, 1.0 - g.x ) * 0.6, min( g.y, 1.0 - g.y ) ) ) * h ); c += mix( p.x < - a * 0.7 ? B : vec3( 1.0, 0.56, 0.08 ), vec3( 1.0, 0.08, 0.06 ), step( a * 0.28, p.x ) * step( 0.5, fract( n * 0.5 ) ) ) * m * ( 0.4 + 0.55 * fall );
    c *= 1.0 - 0.55 * on( abs( v - 0.5 ) * h - e * 0.3 );
  }
  return c;
}
vec3 show( vec2 p, vec3 o, vec3 d ) {
  switch ( int( vShow.x ) ) {
    case 0: return news( p ); case 1: return number( p ); case 2: return clauses( p, o, d ); case 3: return queue( p );
    case 4: return sausage( p ); case 5: return permit( p ); case 6: return loud( p ); default: return board( p );
  }
}`;

const DEEP = /* glsl */`
vec3 eye( vec2 p, vec3 o, vec3 d ) {
  float f = mod( t, 5.3 ), shut = smoothstep( 0.0, 0.14, f ) * ( 1.0 - smoothstep( 0.2, 0.42, f ) ), wide = min( a, 1.35 ), x = p.x / wide, y = p.y - 0.12, open = 0.8 * ( 1.0 - 0.97 * shut ) * max( 0.0, 1.0 - x * x * ( 1.0 - 0.2 * x * x ) ), gap = abs( y ) - open; vec3 c;
  if ( gap < 0.0 ) {
    vec3 m = vec3( 0.0, 0.12, -0.8 ), q = o - m; float b = dot( q, d ), k = b * b - dot( q, q ) + 1.25; c = vec3( 0.01, 0.01, 0.03 );
    if ( k > 0.0 ) {
      // it looks at whoever looks at it, with little jumps
      vec3 n = normalize( q + d * ( - b - sqrt( k ) ) ), jump = vec3( n1( floor( t * 0.9 ) * 3.1 ) - 0.5, n1( floor( t * 0.9 ) * 5.7 ) - 0.5, 0.0 ) * 0.16, g = normalize( q * vec3( 1.0, 1.0, 0.8 ) + jump * length( q ) ), u = normalize( cross( vec3( 0.0, 1.0, 0.0 ), g ) ), v = cross( g, u );
      float r = acos( clamp( dot( n, g ), -1.0, 1.0 ) ), w = atan( dot( n, v ), dot( n, u ) ), hole = 0.2 + 0.05 * sin( t * 0.7 ) + 0.03 * n1( t * 2.0 ), fibre = n2( vec2( w * 14.0, r * 5.0 ) ) * 0.6 + n2( vec2( w * 40.0, r * 9.0 + 5.0 ) ) * 0.4;
      c = vec3( 0.2, 0.22, 0.34 ) * ( 0.5 + 0.5 * n.z ) + vec3( 1.0, 0.05, 0.12 ) * 0.4 * smoothstep( 0.62, 0.75, n2( vec2( w * 9.0, r * 3.0 ) ) ) * smoothstep( 0.6, 1.0, r );
      vec3 iris = mix( mix( W, B, smoothstep( hole, hole + 0.1, r ) ), A, smoothstep( 0.32, 0.56, r + 0.12 * fibre ) ) * ( 0.25 + 1.1 * fibre * fibre + 0.35 * step( 0.8, fract( r * 9.0 - t * 0.25 ) ) );
      c = mix( c, iris, 1.0 - smoothstep( 0.57, 0.6, r ) ); c *= 1.0 - 0.85 * exp( - 900.0 * ( r - 0.585 ) * ( r - 0.585 ) ); c = mix( c, vec3( 0.0 ), 1.0 - smoothstep( hole - 0.01, hole + 0.012, r ) );
      if ( r < hole ) c += A * 0.9 * step( 0.55, fract( r * 16.0 + t * 0.4 ) ) * step( 0.07, r ) * step( fract( w * 0.9549 + t * 0.2 ), 0.5 ) * 0.5 + vec3( 1.0, 0.03, 0.03 ) * step( r, 0.035 );
      vec2 s = vec2( dot( n - g, u ), dot( n - g, v ) ) - vec2( -0.2, 0.22 ); c += W * 0.8 * on( box( s, vec2( 0.055, 0.075 ) ) ) * step( 0.012, abs( s.x ) ) * step( 0.012, abs( s.y ) );
    }
    c *= smoothstep( -0.02, 0.28, - gap );
  } else { // lids of light that follow its outline
    float l = gap * 7.0 + 0.3; c = mix( A, B, smoothstep( 0.0, 0.7, gap ) ) * ( 0.75 * smoothstep( 0.45, 0.7, abs( fract( l - t * 0.22 ) - 0.5 ) * 2.0 ) * exp( - gap * 1.6 ) + 0.04 );
  }
  c += A * on( abs( gap ) - 0.02 ) * 0.9;
  int i = mod( t, 10.6 ) < 5.3 ? SEEN : IDLE; if ( p.y < -0.76 ) c = mix( c * 0.12, W * 0.95, word( i, p, vec2( 0.0, -0.88 ), vec2( a * 1.7, 0.17 ) ) );
  return c;
}
float cone( vec3 p ) { float r = length( p.xz ); return max( min( max( r * 0.94 + p.y * 0.31 - 0.13, - p.y - 0.42 ), max( max( abs( p.x ), abs( p.z ) ) - 0.33, abs( p.y + 0.45 ) - 0.035 ) ), p.y - 0.36 ); }
float blend( float x, float y, float k ) { float h = max( k - abs( x - y ), 0.0 ) / k; return min( x, y ) - h * h * k * 0.25; }
float cloud( vec3 p ) { return blend( blend( length( p ) - 0.25, length( p - vec3( 0.3, -0.05, 0.03 ) ) - 0.19, 0.1 ), blend( length( p + vec3( 0.29, 0.06, 0.0 ) ) - 0.18, length( p - vec3( 0.1, 0.1, -0.05 ) ) - 0.2, 0.1 ), 0.1 ); }
vec3 weather( vec2 p, vec3 o, vec3 d ) {
  vec3 c = mix( A * 0.28, vec3( 0.02, 0.03, 0.16 ), smoothstep( -0.9, 0.6, p.y ) ) + B * 0.05 * step( 0.5, fract( p.y * 7.0 + 0.12 * sin( p.x * 5.0 + t ) ) );
  // it rains little cones
  for ( int i = 2; i >= 0; i-- ) {
    float z = 0.3 + 0.5 * float( i ), s = 0.34 - 0.04 * float( i ); vec2 at = ( o + d * ( ( - z - o.z ) / d.z ) ).xy / s; at.y += t * ( 2.6 - 0.4 * float( i ) ) + h1( floor( at.x ) + 9.0 * float( i ) ) * 7.0; vec2 id = floor( at ), q = ( fract( at ) - 0.5 ) * s; if ( h2( id + 0.5 ) < 0.7 ) continue;
    float m = max( abs( q.x ) * 2.4 + q.y - 0.07, - q.y - 0.06 ), foot = box( q + vec2( 0.0, 0.07 ), vec2( 0.075, 0.01 ) ); c = mix( c, ( abs( q.y - 0.01 ) < 0.016 ? W * 0.7 : vec3( 1.0, 0.3, 0.02 ) ) / ( 1.0 + z * 0.9 ), on( min( m * 0.4, foot ) ) );
  }
  float k = max( 0.0, ( 1.1 - o.z ) / d.z ), hit = 0.0, turn_ = t * 0.8, near = 9.0; mat2 r = mat2( cos( turn_ ), sin( turn_ ), - sin( turn_ ), cos( turn_ ) ); vec3 q, u = vec3( a * 0.42, 0.55 + 0.02 * sin( t ), -0.1 ), m = vec3( - a * 0.02, 0.06, 0.1 );
  for ( int i = 0; i < 40; i++ ) { q = o + d * k; vec3 b = ( q - m ) / 1.25; b.xz = r * b.xz; float x = min( cone( b ) * 1.25, cloud( ( q - u ) / 1.1 ) * 1.1 ); near = min( near, x ); if ( x < 0.004 ) { hit = 1.0; break; } k += x; if ( q.z < -2.0 ) break; }
  if ( hit > 0.5 ) {
    vec3 b = ( q - m ) / 1.25; b.xz = r * b.xz; bool wet = cloud( ( q - u ) / 1.1 ) < 0.02; vec3 n; vec2 g = vec2( 0.01, -0.01 );
    if ( wet ) { vec3 w = ( q - u ) / 1.1; n = normalize( g.xyy * cloud( w + g.xyy ) + g.yyx * cloud( w + g.yyx ) + g.yxy * cloud( w + g.yxy ) + g.xxx * cloud( w + g.xxx ) ); }
    else { n = normalize( g.xyy * cone( b + g.xyy ) + g.yyx * cone( b + g.yyx ) + g.yxy * cone( b + g.yxy ) + g.xxx * cone( b + g.xxx ) ); n.xz = n.xz * r; }
    float key = max( 0.0, dot( n, normalize( vec3( -0.5, 0.6, 0.7 ) ) ) ), edge = 1.0 - max( 0.0, - dot( n, d ) ); vec3 skin = wet ? mix( B, W, 0.5 ) * 0.7 : abs( b.y - 0.06 ) < 0.075 || abs( b.y + 0.24 ) < 0.07 ? W * 0.9 : vec3( 1.0, 0.27, 0.015 );
    c = skin * ( 0.14 + 0.9 * key ) + A * edge * edge * edge * 0.9;
  } else c += vec3( 1.0, 0.3, 0.02 ) * 0.22 * exp( - near * 7.0 );
  c = mix( c, W * 0.95, word( TOMORROW, p, vec2( - a * 0.42, 0.8 ), vec2( a * 1.0, 0.2 ) ) );
  if ( p.y < -0.5 ) c = mix( vec3( 1.0, 0.36, 0.03 ) * 0.78 * step( -0.53, - abs( p.y + 0.75 ) - 0.28 ), vec3( 0.0 ), max( word( SITE, p, vec2( 0.0, -0.65 ), vec2( a * 1.8, 0.25 ) ), word( LATER, p, vec2( 0.0, -0.89 ), vec2( a * 1.8, 0.16 ) ) ) );
  return c;
}
vec3 tunnel( vec2 p, vec3 o, vec3 d ) {
  vec2 k = ( vec2( d.x < 0.0 ? - a : a, d.y < 0.0 ? -1.0 : 1.0 ) - o.xy ) / d.xy; bool side = k.x < k.y; vec3 at = o + d * min( k.x, k.y ); float s = max( - at.z, 0.0 ), run = s + t * 1.5, along = side ? at.y : at.x / a, thin = 1.0 / ( 1.0 + s * s * e * 2.0 );
  vec3 hue = mix( A, B, 0.5 + 0.5 * sin( s * 0.5 - t * 0.7 ) ), other = mix( B, A, 0.5 + 0.5 * sin( s * 0.5 - t * 0.7 ) ); float gate = abs( fract( run / 1.6 ) - 0.5 ) * 1.6, edge = ( 1.0 - abs( along ) ) * ( side ? 1.0 : a );
  vec2 cell = vec2( floor( run * 5.0 ), floor( ( along + 1.0 ) * 4.0 ) + ( side ? 10.0 : 0.0 ) + ( ( side ? d.x : d.y ) < 0.0 ? 20.0 : 0.0 ) ), g = abs( vec2( fract( run * 5.0 ), fract( ( along + 1.0 ) * 4.0 ) ) - 0.5 );
  vec3 c = hue * ( smoothstep( 0.71, 0.78, gate ) + 0.35 * exp( - ( 0.8 - gate ) * 9.0 ) ) * thin + other * ( exp( - edge * 26.0 ) * 0.9 + 0.12 * exp( - edge * 5.0 ) );
  c += mix( hue, W, 0.15 ) * 0.75 * step( 0.8, h2( cell ) ) * step( max( g.x, g.y ), 0.38 ) * thin * ( 0.5 + 0.5 * sin( t * 1.5 + h2( cell ) * 40.0 ) );
  // lights that shoot past, faster than the walls
  float lane = floor( ( along + 1.0 ) * 9.0 ), dash = fract( ( s + t * ( 5.0 + 4.0 * h1( lane + cell.y ) ) ) / 9.0 + h1( lane * 3.1 ) ); c += W * 0.8 * step( 0.93, dash ) * step( 0.55, h1( lane * 1.7 + 3.0 ) ) * step( abs( fract( ( along + 1.0 ) * 9.0 ) - 0.5 ), 0.16 ) * thin;
  return ( c + hue * 0.05 ) * exp( - s * 0.12 ) + mix( hue, W, 0.12 ) * 0.7 * smoothstep( 7.0, 30.0, s );
}
/** ridges of a noise, one behind the other, each hides what is behind it */
vec3 waves( vec2 p, vec3 o ) {
  vec2 q = p - vec2( clamp( o.x * 0.1, - a * 0.4, a * 0.4 ), 0.34 ); float r = length( q ); vec3 c = mix( A * 0.16, B * 0.03, smoothstep( -0.2, 1.0, p.y ) ) + mix( A, vec3( 1.0, 0.55, 0.1 ), smoothstep( -0.4, 0.5, q.y ) ) * 0.8 * on( r - 0.5 ) * step( 0.22, fract( q.y * 7.0 - t * 0.15 ) ) + A * 0.3 * exp( - abs( r - 0.5 ) * 7.0 );
  // on a low wall fewer of them, or they run into each other
  float gap = max( 0.062, 7.0 * e );
  for ( int i = 0; i < 20; i++ ) {
    float n = float( i ), x = p.x + o.x * 0.012 * n, k = x / ( a * 0.75 ), high = -0.95 + n * gap, tall = 0.12 + 0.88 * exp( - k * k * 2.2 );
    high += tall * ( 0.5 * abs( n1( x * 2.6 + n * 3.7 + t * 0.3 ) - 0.45 ) + 0.62 * abs( n1( x * 6.0 - n * 1.9 - t * 0.55 ) - 0.5 ) * n1( n * 0.5 + t * 1.1 ) + 0.05 * n1( x * 17.0 + n * 11.0 + t ) );
    if ( p.y < high ) { if ( n * gap > 1.24 ) break; float m = on( high - p.y - 0.016 ); c = mix( B, A, n * gap * 0.8 ) * ( m + 0.3 * exp( ( p.y - high ) * 13.0 ) ) + W * m * 0.15; break; }
  }
  return c;
}
/** a room with lit tiles behind the wall, and in it a bear of cubes; he stands so far in front that he covers the frame */
vec3 bear( vec2 p, vec3 o, vec3 d ) {
  float beat = t * 1.9, step_ = floor( beat ), hop = abs( sin( fract( beat ) * 3.1416 ) ), kind = mod( step_, 4.0 ); vec3 c;
  vec2 k = ( vec2( d.x < 0.0 ? - a : a, d.y < 0.0 ? -1.0 : 1.0 ) - o.xy ) / d.xy; float back = ( -1.7 - o.z ) / d.z, m = min( min( k.x, k.y ), back ); vec3 at = o + d * m; float s = max( - at.z, 0.0 );
  if ( m == back ) { float x = floor( ( at.x + a ) * 5.0 ), high = 0.25 + 0.9 * n1( x * 7.3 + step_ * 1.7 ) * ( 1.0 - 0.5 * fract( beat ) ), y = ( at.y + 1.0 ) * 8.0; c = mix( A, B, y / 16.0 ) * ( 0.05 + 0.6 * step( at.y + 1.0, high * 1.5 ) * step( 0.25, fract( y ) ) * step( 0.2, fract( ( at.x + a ) * 5.0 ) ) ); }
  else if ( m == k.y && d.y < 0.0 ) { vec2 g = vec2( at.x + a, s ) * 3.0, id = floor( g ), q = abs( fract( g ) - 0.5 ); float lit = h2( id + step_ * 3.0 ); c = ( lit < 0.33 ? A : lit < 0.66 ? B : vec3( 1.0, 0.5, 0.05 ) ) * ( 0.12 + 0.7 * step( 0.5, h2( id * 1.7 + step_ ) ) ) * step( max( q.x, q.y ), 0.44 ); }
  else { float l = k.x < k.y ? at.y : at.x; c = mix( B, A, s / 1.7 ) * ( 0.05 + 0.5 * smoothstep( 0.42, 0.47, abs( fract( s * 2.4 - t * 0.4 ) - 0.5 ) ) + 0.12 * step( 0.9, fract( l * 4.0 ) ) ); }
  if ( p.y > 0.72 ) c = mix( c * 0.2, W * 0.95, word( DANCE, p, vec2( 0.0, 0.85 ), vec2( a * 1.8, 0.2 ) ) );
  c = mix( c, B * 0.75, on( min( a - abs( p.x ), 1.0 - abs( p.y ) ) - 0.035 ) );
  // cube by cube along the ray
  float size = 1.56 / ${BEAR_SIZE[1]}.0; vec3 grid = vec3( ${BEAR_SIZE[0]}.0, ${BEAR_SIZE[1]}.0, 4.0 ), low = vec3( - grid.x * 0.5 * size, -0.97 + 0.1 * hop, 0.05 ); vec3 q = ( o - low ) / size, w = d; if ( kind == 2.0 ) { q.x = grid.x - q.x; w.x = - w.x; }
  vec3 inv = 1.0 / ( abs( w ) + 1e-5 ) * sign( w + 1e-9 ), t0 = - q * inv, t1 = ( grid - q ) * inv, lo = min( t0, t1 ), hi = max( t0, t1 ); float enter = max( max( lo.x, lo.y ), lo.z ), leave = min( min( hi.x, hi.y ), hi.z );
  if ( leave > max( enter, 0.0 ) ) {
    vec3 x = q + w * ( enter + 1e-3 ), id = floor( x ), way = sign( w + 1e-9 ), next = ( id + max( way, 0.0 ) - q ) * inv, n = lo.x == enter ? vec3( 1, 0, 0 ) : lo.y == enter ? vec3( 0, 1, 0 ) : vec3( 0, 0, 1 ); float dist = enter; ivec2 from = ivec2( uCell[ mod( kind, 2.0 ) < 0.5 ? BRUIN : BRUIN + 1 ].xy * vec2( ${INK.w}.0, ${INK.h}.0 ) + 0.5 );
    for ( int i = 0; i < 34; i++ ) {
      if ( id.x < 0.0 || id.y < 0.0 || id.z < 0.0 || id.x >= grid.x || id.y >= grid.y || id.z >= grid.z ) break;
      float fur = texelFetch( uInk, from + ivec2( id.xy ), 0 ).r;
      if ( fur > 0.1 && ( fur < 0.9 || id.z > 0.5 ) ) {
        vec3 f = abs( fract( q + w * dist ) - 0.5 ) * ( 1.0 - n ); float seam = 1.0 - 0.45 * smoothstep( 0.4, 0.5, max( f.x, max( f.y, f.z ) ) ), lit = n.z > 0.5 ? 0.85 : n.y > 0.5 ? 1.0 : 0.42;
        vec3 skin = fur > 0.9 ? mix( vec3( 1.0, 0.72, 0.42 ), W, 0.3 ) : fur > 0.5 ? vec3( 0.62, 0.2, 0.05 ) : vec3( 0.02, 0.01, 0.04 ); c = ( skin * lit + ( n.x > 0.5 ? ( way.x > 0.0 ? A : B ) * 0.45 : vec3( 0.0 ) ) + ( fur < 0.4 ? B * 0.12 * step( 0.6, fract( ( id.x + id.y ) * 0.13 - t * 0.5 ) ) : vec3( 0.0 ) ) ) * seam; break;
      }
      if ( next.x < next.y && next.x < next.z ) { dist = next.x; id.x += way.x; next.x += abs( inv.x ); n = vec3( 1, 0, 0 ); } else if ( next.y < next.z ) { dist = next.y; id.y += way.y; next.y += abs( inv.y ); n = vec3( 0, 1, 0 ); } else { dist = next.z; id.z += way.z; next.z += abs( inv.z ); n = vec3( 0, 0, 1 ); }
    }
  }
  return c;
}
vec3 dusk( vec2 p, vec3 o ) {
  float high = -0.24, vx = clamp( o.x * 0.22, - a * 0.45, a * 0.45 ), y = high - p.y; vec3 c;
  if ( y > 0.0 ) {
    float z = 0.3 / ( y + 0.003 ); vec2 at = vec2( ( p.x - vx ) * z * 1.5, z + t * 0.7 ) / 0.45, w = e * z * vec2( 1.5, z / 0.3 ) / 0.45, l = ( 1.0 - smoothstep( 0.02 + w * 0.4, 0.03 + w * 1.1, abs( fract( at ) - 0.5 ) ) ) * ( 1.0 - smoothstep( 0.2, 0.6, w ) );
    c = B * max( l.x, l.y ) * 0.9 + mix( A * 0.4, A * 0.03, smoothstep( 0.0, 0.3, y ) ) + mix( A, vec3( 1.0, 0.5, 0.1 ), 0.6 ) * 0.7 * exp( - 12.0 * ( p.x - vx ) * ( p.x - vx ) - y * 2.5 ) * step( 0.45, n2( vec2( p.x * 3.0, y * 50.0 / ( 1.0 + y * 4.0 ) + t * 2.0 ) ) );
  } else {
    vec2 q = p - vec2( vx, high + 0.34 ), u = vec2( p.x - vx * 0.6, - y ); float r = length( q ); c = mix( vec3( 0.02, 0.01, 0.1 ), A * 0.36, exp( y * 1.5 ) ) + W * 0.8 * step( 0.9985, h2( floor( p / e ) ) );
    c = mix( c, mix( A, vec3( 1.0, 0.62, 0.08 ), smoothstep( -0.3, 0.42, q.y ) ) * 0.95, on( r - 0.46 ) * ( q.y < 0.18 ? step( 0.2 - q.y * 0.6, fract( q.y * 11.0 - t * 0.14 ) ) : 1.0 ) ); c += A * 0.35 * exp( - abs( r - 0.46 ) * 7.0 );
    // the town in front of it, with the tower
    float id = floor( u.x * 11.0 ), roof = 0.05 + 0.24 * h1( id + 40.0 ) * h1( id * 3.0 + 7.0 ), x = abs( u.x + a * 0.42 ), tower = min( u.y < 0.42 ? x - max( 0.012, 0.03 - u.y * 0.05 ) : max( x - 0.007, u.y - 0.68 ), length( vec2( x, u.y - 0.42 ) ) - 0.052 );
    vec2 cell = floor( u / ( e * 3.0 ) ), pane = fract( u / ( e * 3.0 ) ); vec3 lit = u.y < roof - e * 2.0 ? mix( B, vec3( 1.0, 0.6, 0.15 ), h2( cell ) ) * 0.7 * step( 0.66, h2( cell + 3.0 ) ) * step( 0.34, min( pane.x, pane.y ) ) : vec3( 0.0 );
    c = mix( c, vec3( 0.012, 0.006, 0.05 ) + lit, max( step( u.y, roof ), on( tower ) ) ); c += B * 0.85 * on( abs( tower ) - 0.004 ) * step( roof, u.y ) + vec3( 1.0, 0.04, 0.04 ) * ( 0.6 + 0.4 * sin( t * 2.6 ) ) * exp( - 60.0 * length( u - vec2( - a * 0.42, 0.7 ) ) );
  }
  float m = word( CITY, p, vec2( 0.0, 0.62 ), vec2( a * 1.7, 0.5 ) ), l = word( CITY, p, vec2( 0.03, 0.59 ), vec2( a * 1.7, 0.5 ) ); c = mix( c, A * 0.1, l * 0.85 ); vec3 chrome = p.y > 0.62 ? mix( W, B, ( p.y - 0.62 ) * 3.4 ) : mix( A * 0.35, vec3( 1.0, 0.6, 0.5 ), ( 0.62 - p.y ) * 3.6 );
  c = mix( c, ( chrome + 0.7 * exp( - 60.0 * abs( fract( ( p.x + p.y ) * 0.22 - t * 0.16 ) - 0.5 ) ) ) * 0.95, m );
  return mix( c * ( 1.0 - 0.8 * on( box( p - vec2( 0.0, -0.84 ), vec2( a, 0.13 ) ) ) ), W * 0.9, word( WAITS, p, vec2( 0.0, -0.84 ), vec2( a * 1.7, 0.2 ) ) );
}
vec3 show( vec2 p, vec3 o, vec3 d ) {
  switch ( int( vShow.x ) - 8 ) {
    case 0: return eye( p, o, d ); case 1: return weather( p, o, d ); case 2: return tunnel( p, o, d ); case 3: return waves( p, o ); case 4: return bear( p, o, d ); default: return dusk( p, o );
  }
}`;

const MAIN = /* glsl */`
void main() {
  N = vShow.zw; e = 2.0 / N.y; a = N.x / N.y; t = uTime * ( 1.0 - 0.75 * uStill ) + vEye.w; int i = int( vShow.y ); A = uNeon[ i ]; B = uNeon[ i == 0 ? 1 : i == 1 ? 0 : i == 2 ? 1 : i == 3 ? 0 : i == 4 ? 2 : 1 ];
  // around the picture its edge goes on for some lamps, for the smaller pictures that are made of it
  vec2 lamp = clamp( floor( vLamp ), vec2( 0.0 ), N - 1.0 ) + 0.5;
  // once in a while the signal is torn, for a moment and only a little: the lines slide apart and back again
  float torn = ( 1.0 - uStill ) * step( 0.97, h1( floor( t * 2.5 ) ) ) * sin( 3.1416 * fract( t * 2.5 ) ); lamp.x = clamp( lamp.x + floor( torn * ( h1( floor( lamp.y / 7.0 ) + floor( t * 2.5 ) ) - 0.5 ) * 14.0 + 0.5 ), 0.5, N.x - 0.5 );
  vec2 p = ( lamp * 2.0 - N ) / N.y; vec3 c = clamp( show( p, vEye.xyz, normalize( vec3( p, 0.0 ) - vEye.xyz ) ), 0.0, 1.0 );
  // white burns out first, colour hardly ever
  gl_FragColor = vec4( c * ( 1.0 - 0.34 * min( c.r, min( c.g, c.b ) ) ), 1.0 );
}`;
/** The first shows are flat and full of writing, the others look into a depth. Two programs, because one with all of it takes the driver too long. */
export const SHOWS = { flat: 8, all: 14 } as const, FLAT_F = SHARE + FLAT + MAIN, DEEP_F = SHARE + DEEP + MAIN, /** breaks into all of them */ NEWS_F = SHARE + NEWS + MAIN;
/** Corner of the picture on the large one and its size in lamps | show, hue, size again | eye, time that goes before. */
export const SHOW_V = /* glsl */`
uniform vec2 uAll; flat varying vec4 vShow, vEye; varying vec2 vLamp;
void main() {
  vec4 at = instanceMatrix[ 0 ]; vShow = vec4( instanceMatrix[ 1 ].xy, at.zw ); vEye = instanceMatrix[ 2 ]; const float EDGE = 4.0;
  vLamp = mix( vec2( - EDGE ), at.zw + EDGE, position.xy ); gl_Position = vec4( ( at.xy + vLamp ) / uAll * 2.0 - 1.0, 0.0, 1.0 );
}`;
