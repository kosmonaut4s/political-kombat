/**
 * Shaders of the skill effects. Ring, glow, helix ribbon, hexagon shield, dark trail and glowing rock started from the effect modules
 * the project was given (see ASSET_REGISTER.md); here they work with one instanced draw call per shape, a noise texture instead of
 * computed noise, and colours beyond white so that the bloom has something to work with.
 *
 * Every instance brings: vCol = linear colour and strength, vPar = time, seed and two values of its own, vExt = four more.
 */
const HEAD = /* glsl */`
varying vec2 vUv; varying vec3 vP, vN, vV; varying vec4 vCol, vPar, vExt; uniform sampler2D tN;
const float PI = 3.14159265;
/** r soft noise, g fine noise, b clouds, a distance to the borders of irregular cells */
vec4 nz( vec2 p ) { return textureLod( tN, p, 0.0 ); }
vec3 hot( vec3 c, float k ) { return mix( c, vec3( 1.0, 0.97, 0.91 ) * max( c.r, max( c.g, c.b ) ), k ); }
/** Hotter without going pale: orange turns yellow, blue turns light blue. k = 1 leaves the colour alone, 0 is white. */
vec3 ramp( vec3 c, float k ) { float m = max( c.r, max( c.g, c.b ) ) + 0.0001; return pow( max( c / m, vec3( 0.0004 ) ), vec3( k ) ) * m; }
/** Light that partly covers what lies behind it, otherwise it would drown in front of a bright background. */
void light( vec3 c, float f, float cover ) { f = max( 0.0, f ); if ( f < 0.003 ) discard; gl_FragColor = vec4( c * f, clamp( f * cover, 0.0, 0.8 ) ); }
/** Upright sheets fade towards the ground, otherwise the street would cut them off along a straight line. */
float ground() { return mix( smoothstep( 0.0, 0.32, cameraPosition.y - vV.y ), 1.0, step( 0.7, abs( normalize( vN ).y ) ) ); }
`;

/** Instance data for the sheets: three rows of a matrix, colour, parameters. */
export const SHEET_VERT = /* glsl */`
attribute vec4 iR0, iR1, iR2, iCol, iPar, iExt; varying vec2 vUv; varying vec3 vP, vN, vV; varying vec4 vCol, vPar, vExt;
void main() {
  vUv = uv; vP = position; vCol = iCol; vPar = iPar; vExt = iExt;
  vec4 p = vec4( position, 1.0 ); vec3 w = vec3( dot( iR0, p ), dot( iR1, p ), dot( iR2, p ) );
  vN = vec3( dot( iR0.xyz, normal ), dot( iR1.xyz, normal ), dot( iR2.xyz, normal ) );
  vV = cameraPosition - w;
  gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 );
}`;

/** Shock ring at 0.7 of the plane. Par: ticks, roughness. */
export const RING = /* glsl */`${HEAD}
void main() {
  vec2 p = vUv * 2.0 - 1.0; float r = length( p ); if ( r > 1.0 ) discard;
  float a = atan( p.y, p.x ), t = vPar.x; vec4 n = nz( vec2( a / PI * 1.5, r * 0.7 - t * 0.5 ) + vPar.y );
  float d = r - 0.7 - ( n.b - 0.5 ) * 0.1 * vPar.w;
  float core = exp( - abs( d ) * 95.0 ), edge = exp( - abs( d + 0.045 ) * 20.0 ) * ( 0.2 + 0.9 * n.b );
  float ticks = exp( - abs( d - 0.051 ) * 90.0 ) * pow( max( 0.0, cos( a * 42.0 ) ), 12.0 ) * vPar.z;
  float haze = exp( - abs( d + 0.1 ) * 8.0 ) * 0.34 * n.r;
  float sparks = pow( max( 0.0, sin( 52.0 * a + n.g * 9.0 ) ), 6.0 ) * exp( - abs( d - 0.03 ) * 12.0 ) * n.r;
  light( mix( vCol.rgb * 2.0, hot( vCol.rgb, 0.42 ) * 3.4, core * 0.7 ), ( core + edge * 0.6 + ticks * 0.4 + haze + sparks * 0.8 ) * vCol.a * ground(), 0.2 );
}`;

/** Soft light. Par: strength of the white centre. */
export const GLOW = /* glsl */`${HEAD}
void main() {
  vec2 p = vUv * 2.0 - 1.0; float r = length( p ); if ( r > 1.0 ) discard;
  float n = nz( p * 0.35 + vec2( vPar.y, vPar.x * 0.12 ) ).b, f = pow( max( 0.0, 1.0 - r ), 2.6 ) * ( 0.5 + 0.75 * n ), c = pow( max( 0.0, 1.0 - r * 2.4 ), 2.0 ) * vPar.z;
  light( mix( vCol.rgb * 1.3, hot( vCol.rgb, 0.62 ) * 3.0, clamp( c, 0.0, 1.0 ) ), ( f + c ) * vCol.a * ground(), 0.1 );
}`;

/** Bands that wind round a body. */
export const RIBBON = /* glsl */`${HEAD}
void main() {
  float d = abs( vUv.y * 2.0 - 1.0 ), t = vPar.x, end = pow( max( 0.0, sin( PI * clamp( vUv.x, 0.0, 1.0 ) ) ), 0.7 );
  float n = nz( vec2( vUv.x * 2.4 - t * 0.75, vUv.y * 0.55 + vPar.y ) ).b, l = pow( max( 0.0, 1.0 - d ), 1.5 );
  float wire = exp( - abs( d - 0.45 ) * 27.0 ) * ( 0.3 + n * 0.7 ), str = pow( max( 0.0, sin( vUv.x * 66.0 + t * 19.0 + 7.0 * n ) ), 8.0 );
  // where the band turns away from the eye it would show a hard outline
  float side = smoothstep( 0.04, 0.6, abs( dot( normalize( vN ), normalize( vV ) ) ) );
  float f = end * side * ( l * smoothstep( 0.3, 0.95, n ) * 1.15 + wire * 0.42 + str * l * 0.4 );
  light( mix( vCol.rgb * 1.4, hot( vCol.rgb, 0.36 ) * 2.7, smoothstep( 0.42, 0.95, l * n * 1.2 + str * 0.35 ) ), f * vCol.a * ground(), 0.26 );
}`;

/** Curved shield of hexagons with gold edges. Par: how much of it has already dissolved. Ext: place of the last blow, seconds since then, its strength. */
export const SHIELD = /* glsl */`${HEAD}
void main() {
  vec2 p = vUv * 2.0 - 1.0; float r = length( p ), a = atan( p.y, p.x ), t = vPar.x; if ( r > 1.0 ) discard;
  vec2 q = p * vec2( 6.0, 7.4 ), s = vec2( 1.0, 1.73205 ), q1 = mod( q, s ) - s * 0.5, q2 = mod( q - s * 0.5, s ) - s * 0.5;
  vec2 h2 = abs( dot( q1, q1 ) < dot( q2, q2 ) ? q1 : q2 ), id = q - ( dot( q1, q1 ) < dot( q2, q2 ) ? q1 : q2 );
  float h = max( h2.x, dot( h2, vec2( 0.5, 0.866 ) ) ), hex = smoothstep( 0.42, 0.495, h ), cell = nz( id * 0.137 + vPar.y ).g;
  float flow = 0.35 + 0.65 * pow( max( 0.0, 0.5 + 0.5 * sin( r * 23.0 - t * 11.0 + sin( a * 6.0 ) ) ), 3.0 ), rim = smoothstep( 0.78, 0.98, r );
  float gleam = pow( max( 0.0, 0.5 + 0.5 * cos( ( q.x - q.y ) * 1.2 + t * 6.0 ) ), 12.0 );
  // a blow runs through the cells as a wave
  float far = distance( p, vExt.xy ), wave = exp( - abs( far - vExt.z * 2.6 ) * 9.0 ) * exp( - vExt.z * 4.0 ) * vExt.w, dent = exp( - far * 3.2 ) * exp( - vExt.z * 5.0 ) * vExt.w;
  // it breaks cell by cell, glowing at the edge of what is still there
  float gone = vPar.z * 1.25 - 0.1, left = clamp( ( cell * 0.7 + nz( p * 0.4 + vPar.y ).b * 0.3 - gone ) * 14.0, 0.0, 1.0 ), burn = left * ( 1.0 - left ) * 4.0;
  float band = exp( - abs( r - 0.93 ) * 42.0 ), thin = exp( - abs( r - 0.86 ) * 95.0 );
  vec3 gold = vec3( 1.0, 0.44, 0.07 ), b = vCol.rgb * ( ( 0.04 + 0.12 * cell + 0.46 * r * r * r ) * 1.5 + rim * 0.7 + gleam * 0.3 ) + hot( vCol.rgb, 0.3 ) * band * 1.9;
  vec3 c = ( b + gold * ( hex * ( 0.22 + flow ) * 1.25 + thin * 2.2 ) ) * left;
  c += hot( vCol.rgb, 0.4 ) * ( wave * ( 0.5 + hex * 3.2 ) + dent * ( 0.7 + hex * 1.6 ) ) * left + mix( vCol.rgb, gold, cell ) * burn * 2.6 * step( 0.02, vPar.z );
  float k = vCol.a * ground(), a1 = clamp( ( 0.06 + 0.2 * r * r * r + hex * 0.16 + band * 0.4 ) * left, 0.0, 0.7 ); if ( left + burn < 0.004 ) discard;
  gl_FragColor = vec4( c * k, a1 * clamp( k, 0.0, 1.0 ) );
}`;

/** Bubble of lozenges round a whole body. Par: dissolved share, size of the pattern. Ext: direction of the last blow and seconds since then. */
export const BUBBLE = /* glsl */`${HEAD}
void main() {
  vec3 n = normalize( vN ), v = normalize( vV ); float ndv = abs( dot( n, v ) ), t = vPar.x, fr = pow( max( 0.0, 1.0 - ndv ), 2.4 );
  vec2 q = vec2( atan( vP.z, vP.x ) / PI * 9.0, vP.y * 5.2 * vPar.w ), l = abs( fract( vec2( q.x + q.y, q.x - q.y ) * 0.5 ) - 0.5 );
  vec2 id = floor( vec2( q.x + q.y, q.x - q.y ) * 0.5 ); float line = smoothstep( 0.44, 0.5, max( l.x, l.y ) ), check = mod( id.x + id.y, 2.0 );
  float cloud = nz( vec2( q.x * 0.11, vP.y * 0.45 - t * 0.22 ) + vPar.y ).b, far = acos( clamp( dot( normalize( vP ), normalize( vExt.xyz + vec3( 1e-4 ) ) ), -1.0, 1.0 ) );
  float wave = exp( - abs( far - vExt.w * 5.0 ) * 6.0 ) * exp( - vExt.w * 3.4 ), dent = exp( - far * 3.0 ) * exp( - vExt.w * 5.0 );
  float gone = vPar.z * 1.25 - 0.1, left = clamp( ( nz( q * 0.07 + vPar.y ).b - gone ) * 12.0, 0.0, 1.0 ), burn = left * ( 1.0 - left ) * 4.0 * step( 0.02, vPar.z );
  float f = ( fr * 0.95 + line * ( 0.1 + 0.45 * cloud * cloud + fr * 0.4 ) + check * ( 0.012 + cloud * 0.05 ) + 0.006 ) * left + wave * ( 0.3 + line ) + dent * 0.6 + burn * 0.5;
  float y = cameraPosition.y - vV.y; f = f * smoothstep( 0.0, 0.12, y ) + exp( - abs( y - 0.02 ) * 40.0 ) * 0.5 * left;
  light( mix( mix( vCol.rgb, vec3( 0.75, 0.9, 1.0 ), check * 0.6 ) * 1.8, hot( vCol.rgb, 0.6 ) * 3.8, clamp( fr * fr + wave + dent, 0.0, 1.0 ) ), f * vCol.a, 0.2 );
}`;

/** Comet of flames, head at the right end of the plane. Par: length divided by width, share of the head. */
export const FLAME = /* glsl */`${HEAD}
void main() {
  float x = vUv.x, y = vUv.y * 2.0 - 1.0, t = vPar.x, back = 1.0 - x;
  float n1 = nz( vec2( x * 0.55 + t * 1.15, y * 0.24 + vPar.y ) ).b, n2 = nz( vec2( x * 1.1 + t * 1.9, y * 0.5 + vPar.y * 1.7 + n1 * 0.22 ) ).b, n3 = nz( vec2( x * 2.3 + t * 2.6, y * 1.1 - vPar.y + n2 * 0.2 ) ).g;
  float tip = clamp( ( x - 0.66 ) / 0.33, 0.0, 1.0 ), w = ( 0.2 + 0.52 * smoothstep( 0.0, 0.78, x ) ) * sqrt( 1.0 - tip * tip );
  float body = 1.0 - abs( y + ( n1 - 0.5 ) * 1.1 * back ) / max( 0.02, w ), f = clamp( body * 1.15 + ( n2 - 0.52 ) * ( 0.6 + 2.1 * back ) + ( n3 - 0.5 ) * 0.7 * back, 0.0, 1.0 ) * smoothstep( 0.0, 0.3, x ) * ( 1.0 - smoothstep( 0.93, 1.0, x ) );
  float hx = ( x - 0.87 ) * vPar.z, core = exp( - ( hx * hx * 11.0 + y * y * 17.0 ) ) * vPar.w, bow = exp( - abs( length( vec2( hx, y ) ) - 0.42 ) * 20.0 ) * smoothstep( -0.05, 0.3, hx ) * vPar.w;
  // pale colours get less strength, otherwise sand would burn brighter than fire
  float g = 1.0 / ( 0.5 + 1.3 * dot( vCol.rgb, vec3( 0.21, 0.72, 0.07 ) ) );
  vec3 c = mix( vCol.rgb * vCol.rgb * 0.7, ramp( vCol.rgb, 0.85 ) * 1.75 * g, smoothstep( 0.08, 0.5, f ) ); c = mix( c, ramp( vCol.rgb, 0.52 ) * 2.3 * g, smoothstep( 0.5, 1.0, f + ( n3 - 0.5 ) * 0.5 ) );
  c = mix( c, ramp( vCol.rgb, 0.26 ) * 4.2, clamp( core + bow * 0.75, 0.0, 1.0 ) );
  light( c, ( smoothstep( 0.05, 0.4, f ) + core * 0.7 + bow * 0.8 ) * vCol.a * ground(), 0.5 );
}`;

/** Star-shaped explosion that faces the camera. Par: progress 0..1, 0 = thin spikes, 1 = cloud of flames. */
export const BURST = /* glsl */`${HEAD}
void main() {
  vec2 p = vUv * 2.0 - 1.0; float r = length( p ), a = atan( p.y, p.x ) / PI, u = vPar.z, s = vPar.w; if ( r > 1.0 ) discard;
  float fine = nz( vec2( a * 1.5, vPar.y ) ).g, wide = nz( vec2( a * 0.5, vPar.y + 0.37 ) ).r, reach = ( 0.22 + 0.78 * wide * fine * 1.7 ) * ( 0.45 + 0.6 * sqrt( u ) );
  float spike = pow( max( 0.0, fine * 1.9 - 0.75 ), 1.6 ) * ( 1.0 - smoothstep( 0.0, 1.0, r / max( 0.05, reach ) ) ) * smoothstep( 0.0, 0.2, r + 0.12 - u * 0.75 );
  float n = nz( vec2( a * 1.0, r * 0.5 - u * 0.55 ) + vPar.y ).b, front = 0.25 + 0.62 * ( 1.0 - ( 1.0 - u ) * ( 1.0 - u ) );
  float cloud = clamp( ( 1.0 - r / front ) * 1.5 + ( n - 0.5 ) * 2.4, 0.0, 1.0 ) * smoothstep( 0.0, 0.35, r / front + 0.3 - u * 0.55 );
  float core = exp( - r * r * ( 130.0 + 260.0 * u ) ) * ( 1.0 - u ), fade = ( 1.0 - u ) * ( 1.0 - u );
  float f = mix( spike * 1.7, cloud + spike * 0.7, s );
  vec3 c = mix( vCol.rgb * 1.6, ramp( vCol.rgb, 0.5 ) * 2.9, clamp( f * ( 1.0 - r ) * 1.3 - u * 0.5, 0.0, 1.0 ) ); c = mix( c, hot( vCol.rgb, 0.62 ) * 3.6, core );
  light( c, ( f * fade + core ) * vCol.a * ground(), mix( 0.2, 0.42, s ) );
}`;

/** Broken ground, lies on the floor: long jagged cracks, crushed in the middle, plates that have shifted. Par: progress 0..1, heat of the gaps. */
export const CRACK = /* glsl */`${HEAD}
float rnd( float i ) { return fract( sin( i * 12.9898 + vPar.y * 78.233 ) * 43758.5453 ); }
/** One set of cracks that run outwards: x strength, y number of the plate. */
vec2 star( vec2 p, float r, float count, float from, float len, float wide ) {
  float wob = ( nz( p * 0.36 + vPar.y ).r - 0.5 ) * 1.5 + ( nz( p * 1.35 - vPar.y ).g - 0.5 ) * 0.55;
  float k = ( atan( p.y, p.x ) / PI * 0.5 + 0.5 ) * count + wob * ( 0.25 + r ), id = mod( floor( k + 0.5 ), count ), h = rnd( id + count );
  float far = len * ( 0.42 + 0.58 * h ), w = wide * ( 1.0 - r / max( 0.01, far ) ) + 0.0015, d = abs( k - floor( k + 0.5 ) ) / count * 2.0 * PI * r;
  return vec2( ( 1.0 - smoothstep( 0.35, 1.0, d / w ) ) * step( r, far ) * step( from * h, r ), mod( floor( k ), count ) );
}
void main() {
  vec2 p = vUv * 2.0 - 1.0; float r = length( p ), u = vPar.z; if ( r > 1.0 ) discard;
  float grow = 1.0 - pow( max( 0.0, 1.0 - min( 1.0, u * 7.0 ) ), 3.0 );
  vec2 s1 = star( p, r, 9.0, 0.0, grow, 0.034 ), s2 = star( p, r, 17.0, 0.55, grow * 0.8, 0.02 );
  float crush = 1.0 - smoothstep( 0.12, 0.42, r / max( 0.02, grow ) ), cells = ( 1.0 - smoothstep( 0.02, 0.1, nz( p * 0.75 + vPar.y ).a ) ) * crush;
  float inside = 1.0 - smoothstep( 0.3, 0.95, r / max( 0.02, grow ) ), c = max( max( s1.x, s2.x * 0.85 ), cells * 0.9 );
  float fade = 1.0 - smoothstep( 0.62, 1.0, u ), heat = pow( max( 0.0, 1.0 - u ), 2.0 ) * vPar.w * ( 0.35 + 1.1 * nz( p * 0.9 - vPar.x * 0.05 ).b ) * ( 1.0 - 0.6 * r );
  float plate = inside * ( 0.12 + 0.3 * rnd( s1.y + 3.0 ) * smoothstep( 0.06, 0.3, r ) + 0.3 * crush ); vec3 glow = mix( vCol.rgb * 2.4, hot( vCol.rgb, 0.5 ) * 4.6, clamp( ( 1.0 - 1.6 * r ) * heat, 0.0, 1.0 ) );
  float k = clamp( c + plate, 0.0, 1.0 ) * fade * vCol.a; if ( k < 0.004 ) discard;
  gl_FragColor = vec4( glow * ( c + 0.05 * inside ) * heat * fade * vCol.a + vec3( 0.012, 0.011, 0.013 ) * k, k * 0.9 );
}`;

/** Cone of light from a lamp, plane from the lamp (uv.y = 1) to the floor. */
export const CONE = /* glsl */`${HEAD}
void main() {
  float y = 1.0 - vUv.y, w = 0.12 + 0.88 * y, x = abs( vUv.x * 2.0 - 1.0 ) / w, n = nz( vec2( vUv.x * 0.6 / w, y * 0.4 - vPar.x * 0.06 ) + vPar.y ).b;
  float f = pow( max( 0.0, 1.0 - x ), 0.8 ) * ( 0.3 + 0.5 * n ) * smoothstep( 0.0, 0.08, y ) * ( 1.0 - 0.45 * y );
  light( hot( vCol.rgb, 0.4 ) * 1.5, f * vCol.a, 0.06 );
}`;

/** Ice that grows out of the ground: bright edges, milky inside. Par: how far it has melted. */
export const CRYSTAL = /* glsl */`${HEAD}
void main() {
  vec3 n = normalize( cross( dFdx( vV ), dFdy( vV ) ) ), v = normalize( vV ); float ndv = abs( dot( n, v ) ), fr = pow( max( 0.0, 1.0 - ndv ), 2.0 );
  float e = min( fract( vUv.x * 6.0 ), 1.0 - fract( vUv.x * 6.0 ) ), edge = 1.0 - smoothstep( 0.0, 0.11, e ); vec4 m = nz( vec2( vUv.x * 0.9, vP.y * 0.55 ) + vPar.y );
  float flaw = 1.0 - smoothstep( 0.0, 0.14, m.a ), sky = 0.5 + 0.5 * n.y; float a = vCol.a * ( 1.0 - vPar.z ); if ( m.b < vPar.z * 0.9 ) discard;
  vec3 c = vCol.rgb * ( 0.1 + 0.3 * sky + 0.35 * m.b * ndv ) + mix( vCol.rgb, vec3( 1.0 ), 0.65 ) * ( edge * 0.75 + fr * 0.55 + flaw * 0.4 + pow( max( 0.0, dot( reflect( - v, n ), normalize( vec3( 0.3, 0.8, 0.6 ) ) ) ), 18.0 ) * 1.8 );
  c += vCol.rgb * 0.5 * smoothstep( 0.0, 1.0, 1.0 - vP.y );
  gl_FragColor = vec4( c * a, clamp( 0.66 + edge * 0.3 + fr * 0.2, 0.0, 1.0 ) * a );
}`;

/** Leaf that is carried by the wind. */
export const LEAF = /* glsl */`${HEAD}
void main() {
  float mid = 1.0 - smoothstep( 0.01, 0.07, abs( vUv.y - 0.5 ) ), veins = pow( max( 0.0, 0.5 + 0.5 * sin( vUv.x * 43.0 - abs( vUv.y - 0.5 ) * 24.0 ) ), 8.0 ), d = 0.6 + 0.4 * sin( vUv.x * PI );
  vec3 n = normalize( vN ); vec3 c = mix( vCol.rgb * vCol.rgb * 0.5, vCol.rgb * 1.5, mid * 0.5 + veins * 0.2 + 0.3 * abs( n.y ) + 0.2 );
  gl_FragColor = vec4( c * d, 1.0 );
}`;

/** Bands that are bent on the processor: 0 lightning, 1 dark trail with a glowing seam, 2 streak of light, 3 wind, 4 the arc of something that is swung. */
export const STRIP_VERT = /* glsl */`
attribute vec4 aCol; attribute vec4 aUv; varying vec4 vCol, vU;
void main() { vCol = aCol; vU = aUv; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }`;
export const STRIP_FRAG = /* glsl */`
varying vec4 vCol, vU; uniform sampler2D tN; uniform float uT;
vec4 nz( vec2 p ) { return textureLod( tN, p, 0.0 ); }
vec3 hot( vec3 c, float k ) { return mix( c, vec3( 1.0, 0.97, 0.91 ) * max( c.r, max( c.g, c.b ) ), k ); }
vec3 ramp( vec3 c, float k ) { float m = max( c.r, max( c.g, c.b ) ) + 0.0001; return pow( max( c / m, vec3( 0.0004 ) ), vec3( k ) ) * m; }
void main() {
  float v = abs( vU.y ), a = vCol.a; vec3 c = vCol.rgb;
  if ( vU.z < 0.5 ) {
    float core = exp( - v * v * 70.0 ), halo = pow( max( 0.0, 1.0 - v ), 3.0 ) * 0.3;
    gl_FragColor = vec4( mix( c * 2.4, hot( c, 0.85 ) * 7.5, core ) * ( core + halo ) * a, clamp( core * 0.5 * a, 0.0, 0.6 ) );
  } else if ( vU.z < 1.5 ) {
    float n = nz( vec2( vU.x * 1.3 - uT * 1.1, vU.y * 0.45 + vU.w ) ).b, n2 = nz( vec2( vU.x * 2.9 - uT * 1.9, vU.y * 0.9 - vU.w ) ).b, e = v + ( n2 - 0.5 ) * 0.7;
    float f = ( 1.0 - smoothstep( 0.45, 1.0, e ) ) * clamp( 0.35 + n * 1.1, 0.0, 1.0 ) * a, seam = exp( - abs( e - 0.62 ) * 13.0 ) * smoothstep( 0.35, 0.8, n ) + exp( - abs( vU.y - ( n - 0.5 ) * 0.9 ) * 16.0 ) * 0.55 * n2;
    gl_FragColor = vec4( vec3( 0.02, 0.009, 0.013 ) * f + mix( c * 2.6, hot( c, 0.45 ) * 4.4, seam * seam ) * seam * a, f * 0.94 );
  } else if ( vU.z < 2.5 ) {
    float n = nz( vec2( vU.x * 1.6 - uT * 1.6, vU.y * 0.4 + vU.w ) ).b, l = pow( max( 0.0, 1.0 - v ), 1.6 ), f = l * ( 0.25 + 1.2 * n * n ) * a;
    gl_FragColor = vec4( mix( c * 1.9, hot( c, 0.66 ) * 4.0, l * l * a ) * f, clamp( f * 0.22, 0.0, 0.6 ) );
  } else if ( vU.z > 3.5 ) {
    // fine lines along the way, dense in the middle, and one bright edge
    float n = nz( vec2( vU.x * 0.16 - uT * 0.22, vU.y * 1.35 + vU.w ) ).g, n2 = nz( vec2( vU.x * 0.42 - uT * 0.6, vU.y * 0.5 - vU.w ) ).b, soft = pow( max( 0.0, 1.0 - v ), 0.9 );
    float lines = smoothstep( 0.42, 0.86, n ) * soft, core = exp( - vU.y * vU.y * 46.0 ), f = ( lines * ( 0.35 + 1.1 * n2 ) + core * 0.75 + soft * soft * 0.1 ) * a;
    gl_FragColor = vec4( mix( c * 2.0, ramp( c, 0.38 ) * 3.0, clamp( core * a + lines * lines * 0.35, 0.0, 1.0 ) ) * f, clamp( f * 0.14, 0.0, 0.5 ) );
  } else {
    float n = nz( vec2( vU.x * 1.2 - uT * 1.4, vU.y * 0.7 + vU.w ) ).b, f = pow( max( 0.0, 1.0 - v ), 0.8 ) * smoothstep( 0.42, 0.8, n ) * a;
    gl_FragColor = vec4( mix( c, vec3( 0.9 ), 0.35 ) * 1.3 * f, clamp( f * 0.12, 0.0, 0.5 ) );
  }
}`;
