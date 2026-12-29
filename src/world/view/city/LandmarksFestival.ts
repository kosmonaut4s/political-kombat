import { tr } from '@/i18n';
import { BufferAttribute, BufferGeometry, CanvasTexture, CustomBlending, DoubleSide, MathUtils, Mesh, NoColorSpace, OneFactor, OneMinusSrcAlphaFactor, RedFormat, ShaderMaterial, Vector2, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { Rng } from '@/utils/random';
import { GATE, GATE_PLAN, REICHSTAG_PLAN, WAR_MEMORIAL, WAR_PLAN } from '../../city/places';
import { type Frame, type Shared, uStill } from './shared';

/** Seconds from the beginning of one picture to that of the next, and how long the one takes to turn into the other. */
const EACH = 16, TURN = 2.5;
/** The six pictures in their order. The parliament, and a weak chip, get the three that are only light on stone. */
const DESK = 0, SILK = 1, STONES = 2, BEAR = 3, OFFICE = 4, GOLD = 5;
export const ALL = [DESK, SILK, STONES, BEAR, OFFICE, GOLD] as const, FEW = [DESK, SILK, GOLD] as const;
/** When the great stamp falls, in seconds of its picture, and when the lines of gold have reached the Quadriga. */
const SLAM = 11.4, FLARE = 8.8;

/** Which picture is on for how many seconds and how strong it is: first the one that comes, then the one that goes. */
export function program(list: readonly number[], t: number, out: readonly Vector3[]) {
  const k = Math.floor(t / EACH), s = t - k * EACH, w = MathUtils.smoothstep(s, 0, TURN), n = list.length;
  out[0].set(list[k % n], s, w); out[1].set(list[(k + n - 1) % n], s + EACH, 1 - w);
}

const f = (v: number) => v.toFixed(3);
/** What the pictures share: their colours, the columns of the building, and how high each of those is filled. */
const COMMON = (at: readonly number[], house: boolean) => /* glsl */`
uniform vec3 uNow[ 2 ]; uniform float uFest, uStill;
const vec3 CYAN = vec3( 0.03, 0.58, 1.0 ), PINK = vec3( 1.0, 0.045, 0.42 ), GOLD = vec3( 1.0, 0.54, 0.12 ), VIOLET = vec3( 0.26, 0.08, 1.0 );
float dice( vec2 p ) { return fract( sin( dot( p, vec2( 12.99, 78.23 ) ) ) * 437.5 ); }
float bump( float x ) { return exp( - x * x ); }
/** from the cold end below to the hot one above */
vec3 ramp( float v ) { v = clamp( v, 0.0, 1.0 ) * 3.0; return v < 1.0 ? mix( CYAN, VIOLET, v ) : v < 2.0 ? mix( VIOLET, PINK, v - 1.0 ) : mix( PINK, GOLD, v - 2.0 ); }
/** number of the column that stands here */
float post( float x ) { return step( ${f((at[0] + at[1]) / 2)}, x ) + step( ${f((at[1] + at[2]) / 2)}, x ) + step( 0.0, x ) + step( ${f((at[3] + at[4]) / 2)}, x ) + step( ${f((at[4] + at[5]) / 2)}, x ); }
float level( float i, float s ) {
  float fill = smoothstep( 0.0, 1.0, ( s - 1.2 - i * 0.6 ) / 1.1 );
  return fill * ${house ? '( 1.0 - 0.16 * ( 0.5 + 0.5 * sin( s * 1.3 - i * 0.9 ) ) * smoothstep( 6.0, 8.0, s ) )' : 'mix( 1.03, clamp( 0.56 + 0.3 * sin( s * 3.1 - i * 1.05 ) + 0.2 * sin( s * 6.3 + i * 2.4 ) * sin( s * 1.7 + i ), 0.1, 1.0 ), smoothstep( 5.6, 7.0, s ) )'}; }
float bearAt( float s ) { return ( s - 8.0 ) * 4.05; }`;

/** For the shader of the stone: what the pictures throw on it. Everything is in the coordinates of the model, so it lies exactly on the architecture. */
export function festivalLight(house: boolean): string {
  const at = house ? REICHSTAG_PLAN.posts : GATE_PLAN.across, [foot, neck, crown, wide] = house ? [5.5, 22.9, 37, 16.6] : [1.2, 14.1, 27.5, 16.95];
  return `${COMMON(at, house)}
varying vec3 vWay;
const float FOOT = ${f(foot)}, NECK = ${f(neck)}, CROWN = ${f(crown)}, WIDE = ${f(wide)};
/** light that falls on the stone, light of its own, and what is left of the floodlight */
struct Show { vec3 light, own; float keep; };
${house ? '' : `#ifdef FINE
const float AT[ 6 ] = float[ 6 ]( ${at.map(f).join(', ')} );
/** how far a stone has slid into the wall, 0 to 1: it waits, goes, waits and comes back */
float slid( vec2 c, float s ) { return smoothstep( 1.8, 4.2, s ) * ( 1.0 - smoothstep( 13.0, 15.6, s ) ) * smoothstep( 0.42, 0.8, 0.5 + 0.5 * sin( s * 0.95 + dice( c ) * 3.4 + c.x * 0.5 - c.y * 0.45 ) ); }
#endif`}
Show picture( int k, float s, vec3 n, float front, float edge, float hit, float px ) {
  Show o = Show( vec3( 0.0 ), vec3( 0.0 ), 0.0 ); float x = vAt.x, y = vAt.y, i = post( x ), v = ( y - FOOT ) / ( NECK - FOOT );
  bool wing = abs( x ) > WIDE || ${house ? 'vAt.z < 42.0' : 'false'}, shaft = vKind == 1 && ! wing, lamp = vKind == 3 || vKind == 6;
  if ( k == ${DESK} ) { // the columns fill one after another like the bars of a mixing desk, then they dance and a wave runs over the beam
    float l = level( i, s ), run = bump( ( mod( x + s * ${house ? '3.0' : '9.0'}, 46.0 ) - 23.0 ) / 3.4 ) * smoothstep( 4.4, 6.0, s );
    ${house ? `vec3 hue = mix( vec3( 1.0, 0.62, 0.3 ), vec3( 0.34, 0.6, 1.0 ), smoothstep( 0.0, 1.0, v ) );
    if ( shaft ) o.light = hue * ( 0.2 + 2.3 * ( 1.0 - smoothstep( l - 0.05, l + 0.02, v ) ) ) * hit + vec3( 1.0, 0.86, 0.7 ) * 2.0 * bump( ( v - l ) / 0.02 ) * hit;
    else if ( wing || y < NECK ) o.light = vec3( 0.3, 0.46, 0.95 ) * hit * ( wing ? 1.3 : 0.5 );
    else o.light = vec3( 0.42, 0.56, 1.0 ) * hit * ( 0.8 + 1.1 * run );
    if ( lamp ) o.own = vec3( 0.4, 0.72, 1.0 ) * ( 0.7 + run );` : `vec3 hue = ramp( v ); float cell = v * 24.0, soft = px * 24.0 / ( NECK - FOOT ), up = fract( cell ), rung = mix( smoothstep( 0.05, 0.14 + soft, min( up, 1.0 - up ) ), 0.85, smoothstep( 0.3, 0.8, soft ) );
    float on = 1.0 - smoothstep( l - 0.02, l + 0.02, ( floor( cell ) + 0.5 ) / 24.0 ), cap = 1.0 - step( 0.5, abs( floor( cell ) - floor( min( l + 0.09, 0.99 ) * 24.0 ) ) );
    if ( shaft ) o.light = hue * ( 0.2 + rung * ( 5.6 * on + 4.0 * cap * step( 0.02, l ) ) ) * hit;
    else if ( wing ) o.light = mix( CYAN, VIOLET, clamp( y / 11.0, 0.0, 1.0 ) ) * hit * ( 1.1 + 0.7 * sin( s * 3.1 - abs( x ) * 0.35 ) );
    else if ( y < NECK + 0.3 ) o.light = hue * hit * ( 0.12 + 2.0 * on );
    else if ( y > 18.5 && y < 20.34 ) { // a display of the whole tune
      float q = ( y - 18.5 ) / 1.84, b = floor( x / 0.94 ), side = abs( fract( x / 0.94 ) - 0.5 ), high = smoothstep( 4.4, 6.4, s ) * ( 0.18 + 0.78 * abs( sin( s * 2.3 + b * 0.55 ) * cos( s * 1.3 - b * 0.23 ) ) );
      o.light = ramp( q * 0.9 + 0.1 ) * hit * ( 0.2 + 4.6 * step( q, high ) * ( 1.0 - smoothstep( 0.36, 0.42 + px, side ) ) ); }
    else o.light = mix( VIOLET, PINK, 0.5 + 0.5 * sin( x * 0.22 - s * 1.2 ) ) * hit * ( 1.1 + 0.4 * sin( s * 3.1 ) + 3.4 * run );
    if ( lamp ) o.own = mix( CYAN, PINK, 0.5 + 0.5 * sin( s * 3.1 - x * 0.2 ) ) * ( 0.8 + 0.8 * run );`} }
  else if ( k == ${SILK} ) { // silk of light comes down from the crown over everything
    float r = max( 0.0, CROWN - y ) + abs( x ) * 0.26, t = s * 0.85, a = ( x + 0.55 * vAt.z * abs( n.x ) ) / ( 5.0 + r * 0.42 );
    a += 0.17 * sin( r * 0.27 - t * 1.3 ) + 0.06 * sin( r * 0.7 + a * 6.0 - t * 2.2 );
    float ph = a * 9.0 + 1.3 * sin( r * 0.19 - t + a * 2.2 ), fold = 0.5 + 0.5 * sin( ph ), sheen = pow( max( fold, 0.0 ), 8.0 ), thread = pow( max( 0.5 + 0.5 * sin( ph * 2.0 + r * 0.3 - t * 1.7 ), 0.0 ), 10.0 ), turn = smoothstep( -0.55, 0.55, sin( a * 2.3 + t * 0.55 + r * 0.09 ) );
    vec3 c = mix( ${house ? 'vec3( 0.12, 0.3, 1.0 ), vec3( 1.0, 0.6, 0.24 )' : 'PINK, CYAN'}, turn ) * ( 0.16 + 1.15 * fold * fold ) + vec3( 1.0, 0.86, 0.94 ) * 0.55 * sheen; c = mix( c, GOLD * 1.5, 0.75 * thread * smoothstep( 0.1, 0.6, fold ) );
    float down = ( s - 0.8 ) * ${house ? '4.6' : '4.3'} - r + 1.4 * sin( a * 5.0 + s ), seen = smoothstep( 0.0, 3.5, down ), hem = bump( ( down - 0.9 ) / 1.2 ) * ( 1.0 - smoothstep( 10.0, 13.0, s ) );
    o.light = ( c * 2.5 * seen + mix( GOLD, vec3( 1.0 ), 0.25 ) * hem * 2.4 + VIOLET * 0.14 ) * hit;
    if ( lamp ) o.own = mix( mix( PINK, CYAN, 0.5 + 0.5 * sin( s * 1.3 + x * 0.12 - y * 0.2 ) ), GOLD, 0.35 ) * ( 0.35 + 1.0 * seen ); }
${house ? '' : `  #ifdef FINE
  else if ( k == ${STONES} ) { // the stones slide into the wall and back: a ray looks for the one that is seen from here, through walls that are not there
    vec3 w = n, t; float most = 1.25; vec2 size = vec2( 2.55, 1.29 ), p;
    if ( shaft ) { vec2 c = vAt.xz - vec2( AT[ int( i ) ], ${f(GATE_PLAN.row)} * sign( vAt.z ) ); w = vec3( normalize( c ), 0.0 ).xzy; t = vec3( - w.z, 0.0, w.x ); size = vec2( 0.9425, 1.075 ); most = 0.36; p = vec2( atan( w.z, w.x ) * 0.9, y - FOOT ); }
    else if ( abs( n.x ) > 0.7 ) { t = vec3( 0.0, 0.0, 1.0 ); w = vec3( sign( n.x ), 0.0, 0.0 ); p = vec2( vAt.z, y ); }
    else { t = vec3( 1.0, 0.0, 0.0 ); w = vec3( 0.0, 0.0, front ); p = vec2( x, y ); }
    vec3 d = vec3( dot( vWay, t ), vWay.y, max( - dot( vWay, w ), 0.02 * length( vWay ) ) ); vec2 g = d.xy / d.z / size; g += vec2( 1e-4 ); vec2 q = p / size, c, b; float z = 0.0; int face = 0;
    for ( int j = 0; j < 6; j ++ ) {
      float row = floor( q.y ), u = q.x + ( shaft ? 0.0 : 0.5 * mod( row, 2.0 ) ), own; c = vec2( floor( u ), row ); b = vec2( u - c.x, q.y - row ); own = most * slid( c, s );
      if ( own <= z ) break; // one that stands further out: this is its side
      vec2 to = ( step( vec2( 0.0 ), g ) - b ) / g; float go = min( to.x, to.y );
      if ( z + go >= own ) { b += g * ( own - z ); z = own; face = 0; break; }
      face = to.x < to.y ? 1 : 2; go += 0.0006; z += go; q += g * go; }
    float deep = z / most, open = smoothstep( 1.2, 2.6, s ) * ( 1.0 - smoothstep( 14.6, 16.0, s ) ); vec2 rim = min( b, 1.0 - b ) * size; float near = min( rim.x, rim.y );
    vec3 hot = mix( PINK, GOLD, 0.5 + 0.5 * sin( s * 0.7 + c.y * 0.3 + c.x * 0.2 ) );
    if ( n.y > 0.5 ) o.light = vec3( 0.2, 0.3, 0.8 ) * hit;
    else if ( face == 0 ) { // lit from above and from the left: an edge on that side shines, the one across from it lies in the shade
      vec2 e = ( b - 0.5 ) * size, f = size * 0.5 - abs( e ), l = ( 1.0 - smoothstep( vec2( 0.05 ), vec2( 0.11 + px ), f ) ) * sign( e ) * vec2( - front, 1.0 ); float bevel = ( f.x < f.y ? l.x : l.y ) * open;
      o.light = mix( vec3( 1.0, 0.8, 0.58 ) * ( 1.9 + 0.5 * dice( c + 3.0 ) ), vec3( 0.13, 0.17, 1.0 ) * 1.1, smoothstep( 0.0, 0.7, deep ) ) * hit * mix( 1.0, smoothstep( -0.05, 0.5, near ), deep ) * ( 1.0 + bevel * ( bevel > 0.0 ? 1.1 : 0.75 ) ); o.own = hot * deep * 0.55 * exp( - near * 6.0 ) * open; }
    else o.own = hot * ( 0.25 + 1.5 * deep ) * ( face == 1 ? 1.0 : 0.55 ) * open;
    if ( lamp ) o.own = mix( vec3( 1.0, 0.8, 0.58 ), hot, 0.5 ) * 0.8; }
  else if ( k == ${BEAR} ) { // night: only what the bear shines on while he walks through behind the columns
    float b = bearAt( s ), d = abs( x - b ), lit = exp( - d * 0.3 ) * ( 1.0 - smoothstep( 19.0, 26.0, abs( b ) ) ), tread = bump( ( fract( s / 0.7 ) - 0.22 ) / 0.16 );
    o.light = vec3( 0.07, 0.17, 0.62 ) * hit * ( wing ? 1.1 : 1.5 - 0.5 * clamp( v, 0.0, 1.0 ) );
    if ( ! wing && y < NECK + 0.4 ) { if ( abs( vAt.z ) < 3.9 ) o.light += GOLD * 3.2 * exp( - d * 0.3 ) * max( 0.06, sign( b - x ) * n.x ) * exp( - abs( y - 5.8 ) * 0.12 ); else o.light += GOLD * ( 0.25 + 0.5 * tread ) * lit * hit * exp( - max( 0.0, y - 1.0 ) * 0.22 ) * 3.0; o.own = GOLD * edge * lit * 0.9; }
    if ( lamp ) o.own = mix( vec3( 0.05, 0.3, 1.0 ), GOLD, lit ) * ( 0.45 + 0.7 * lit ); }
  else if ( k == ${OFFICE} ) { // the light of an office: a form with its lines, a copier that runs over it, and at the end the great red stamp
    float after = s - ${f(SLAM)}, far = length( vec2( x, ( y - 17.2 ) * 1.25 ) ), rule = ( 1.0 - smoothstep( 0.02, 0.05 + px, abs( fract( y / 0.62 ) - 0.5 ) * 0.62 ) ) * ( 1.0 - smoothstep( 0.1, 0.3, px ) ), red = smoothstep( 0.0, 0.25, after );
    vec3 tube = vec3( 0.42, 0.72, 1.0 );
    o.light = tube * hit * ( 0.62 + 0.7 * rule + 3.2 * bump( ( x - mod( s * 7.0, 52.0 ) + 26.0 ) / 1.3 ) );
    if ( after > 0.0 ) o.light = mix( o.light, vec3( 1.0, 0.05, 0.04 ) * hit * 0.5, red * 0.94 ) + vec3( 1.0, 0.1, 0.05 ) * 4.5 * ( 1.0 - uStill ) * bump( ( far - after * 24.0 ) / 2.4 ) * exp( - after * 1.1 ) * hit;
    if ( lamp ) o.own = mix( tube * 0.8, vec3( 1.0, 0.06, 0.05 ) * 1.2, red ); }
  #endif`}
  else { // gold: dark for a breath, then lines of light draw the outline from the ground up, the light follows and the crown flares up
    float up = ( s - 3.2 ) * ${f((crown - 1.5) / (FLARE - 3.2))} - y + 1.0, drawn = smoothstep( 0.0, 0.5, up ), tip = bump( ( up - 0.3 ) / 0.8 ), fill = smoothstep( 1.5, 13.0, up ), lines = edge * 1.1, flare = smoothstep( ${f(FLARE - 0.3)}, ${f(FLARE + 0.4)}, s ) * ( 1.0 + 1.5 * ( 1.0 - uStill ) * exp( - max( 0.0, s - ${f(FLARE + 0.4)} ) * 0.9 ) );
    if ( shaft ) { float turn = abs( fract( vMapUv.x * ${f(20 / (Math.PI * 2 * (house ? 1.109 : 0.871)))} + 0.5 ) - 0.5 ); lines += ( 1.0 - smoothstep( 0.03, 0.09 + px * 3.0, turn ) ) * 0.55; }
    else if ( vKind != 1 && abs( n.y ) < 0.5 ) { vec2 q = abs( fract( vMapUv / vec2( 1.7, 0.86 ) + vec2( 0.5 * mod( floor( vMapUv.y / 0.86 ), 2.0 ), 0.0 ) + 0.5 ) - 0.5 ) * vec2( 1.7, 0.86 ); lines += ( 1.0 - smoothstep( 0.012, 0.03 + px, min( q.x, q.y ) ) ) * 0.5 * ( 1.0 - smoothstep( 0.05, 0.2, px ) ); }
    o.light = GOLD * hit * ( 1.9 * fill + 2.6 * tip ); o.own = GOLD * lines * ( drawn * ( 1.3 - 0.8 * fill ) + 2.5 * tip );
    if ( vKind == 3 ) o.own = GOLD * ( 0.05 + 1.5 * flare ); else if ( vKind == 6 ) o.own = GOLD * ( 1.8 * drawn + 3.0 * tip ); }
  return o;
}
Show festival( vec3 n, float front, float edge ) {
  Show all = Show( vec3( 0.0 ), vec3( 0.0 ), 1.0 - uFest ); float px = length( fwidth( vAt ) );
  // the projectors stand a little to the side and low, so that what is round stays round; into the passages they only reach at a slant
  float hit = 0.13 + 0.87 * max( 0.0, dot( n, normalize( vec3( 0.42, -0.1, 0.9 * front ) ) ) ); ${house ? '' : 'if ( abs( vAt.z ) < 3.9 && vAt.y < NECK + 0.3 && abs( vAt.x ) < WIDE ) hit = max( hit, 0.5 * abs( n.x ) * exp( - ( 3.9 - abs( vAt.z ) ) * 0.2 ) );'} if ( n.y > 0.5 ) hit = 0.1;
  for ( int i = 0; i < 2; i ++ ) if ( uNow[ i ].z * uFest > 0.001 ) { Show one = picture( int( uNow[ i ].x + 0.5 ), uNow[ i ].y, n, front, edge, hit, px ); all.light += one.light * uNow[ i ].z * uFest; all.own += one.own * uNow[ i ].z * uFest; }
  ${house ? 'if ( abs( vAt.y - 25.95 ) < 0.95 && vAt.z > 48.0 ) { all.light *= 0.3; all.own *= 0.3; } // the inscription stays readable' : ''}
  return all;
}`;
}

/** For the ground before the gate: the colours that the pictures leave there, 1 as bright as the warm pools. */
export const FESTIVAL_GROUND = /* glsl */`${COMMON(GATE_PLAN.across, false)}
vec3 thrown( int k, float s, vec2 p ) {
  vec3 c = GOLD * 1.4 * smoothstep( 3.4, 9.0, s );
  if ( k == ${DESK} ) { float l = level( post( p.x ), s ); c = ramp( l * 0.9 ) * ( 0.15 + 1.5 * l ); }
  else if ( k == ${SILK} ) c = mix( PINK, CYAN, 0.5 + 0.5 * sin( p.x * 0.24 + s * 0.6 + sin( p.y * 0.3 - s ) ) ) * ( 0.15 + 1.2 * smoothstep( 6.0, 9.0, s ) );
  else if ( k == ${STONES} ) c = mix( vec3( 1.0, 0.72, 0.45 ), mix( PINK, GOLD, 0.5 + 0.5 * sin( p.x * 0.7 + s ) ), smoothstep( 2.0, 4.0, s ) * ( 1.0 - smoothstep( 13.0, 15.0, s ) ) ) * 0.8;
  else if ( k == ${BEAR} ) { float b = bearAt( s ); c = vec3( 0.03, 0.084, 0.3 ) + GOLD * 2.6 * exp( - length( vec2( p.x - b, max( 0.0, abs( p.y ) - 4.0 ) * 0.7 ) ) * 0.2 ) * ( 1.0 - smoothstep( 19.0, 26.0, abs( b ) ) ); }
  else if ( k == ${OFFICE} ) c = mix( vec3( 0.216, 0.372, 0.54 ), vec3( 1.1, 0.055, 0.044 ), smoothstep( 0.0, 0.3, s - ${f(SLAM)} ) );
  return c; }`;

// ------------------------------------------------------------------ what flies in front of the gate, and who walks behind it
/** A sign, a ballot paper, two small stamps, the great one, a spark and the bear, all of them squares of one mesh. */
const SPARK = 0, CLAUSE = 1, BALLOT = 2, SEAL = 3, HASTE = 4, NO = 5, WALKER = 6;
const SHEET = { w: 1024, h: 512, cell: 256 };

/** Everything that is written on them, in one channel: how much of a point is covered. */
function marks(anisotropy: number): CanvasTexture {
  const el = document.createElement('canvas'), c = el.getContext('2d', { alpha: false })!, r = new Rng(3), { w, h, cell } = SHEET; el.width = w; el.height = h;
  const text = (t: string, font: string, x: number, y: number, most: number) => { c.font = font; c.fillText(tr(t), x, y, most); }, frame = (x: number, y: number, a: number, b: number, line: number) => { c.lineWidth = line; c.strokeRect(x, y, a, b); };
  c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = c.strokeStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  frame(22, 22, w - 44, cell - 44, 15); frame(44, 44, w - 88, cell - 88, 5); text('ABGELEHNT', '900 150px "Arial Black", Roboto, "Helvetica Neue", sans-serif', w / 2, cell / 2 + 8, w - 140);
  c.fillStyle = '#000'; for (let i = 0; i < 260; i++) { c.beginPath(); c.arc(r.next() * w, r.next() * cell, 0.6 + r.next() * 2.2, 0, 7); c.fill(); } // an ink pad that has seen a lot
  c.fillStyle = '#fff'; text('§', '700 236px Georgia, serif', cell / 2, cell * 1.5, cell);
  c.fillRect(cell + 40, cell + 6, 176, 244); c.fillStyle = c.strokeStyle = '#000'; text('STIMMZETTEL', '800 23px Arial, sans-serif', cell * 1.5, cell + 32, 160); c.fillRect(cell + 52, cell + 48, 152, 3);
  ['JA', 'JA, ABER', 'SPÄTER', 'EGAL'].forEach((t, i) => { const y = cell + 80 + i * 44; c.lineWidth = 4; c.beginPath(); c.arc(cell + 70, y, 14, 0, 7); c.stroke(); c.textAlign = 'left'; text(t, '700 24px Arial, sans-serif', cell + 96, y + 1, 110); if (i === 1) { c.lineWidth = 6; c.beginPath(); c.moveTo(cell + 60, y - 11); c.lineTo(cell + 82, y + 12); c.moveTo(cell + 82, y - 12); c.lineTo(cell + 59, y + 11); c.stroke(); } });
  c.fillStyle = c.strokeStyle = '#fff'; c.textAlign = 'center'; for (const [q, line] of [[112, 12], [88, 4]]) { c.lineWidth = line; c.beginPath(); c.arc(cell * 2.5, cell * 1.5, q, 0, 7); c.stroke(); } text('GEPRÜFT', '800 40px Arial, sans-serif', cell * 2.5, cell * 1.5, 160); text('★', '40px Arial, sans-serif', cell * 2.5, cell * 1.5 - 50, 60); text('★', '40px Arial, sans-serif', cell * 2.5, cell * 1.5 + 50, 60);
  frame(cell * 3 + 14, cell + 70, cell - 28, 116, 12); text('EILT NICHT', '800 44px Arial, sans-serif', cell * 3.5, cell * 1.5 + 2, cell - 60);
  const m = new CanvasTexture(el); m.format = RedFormat; m.colorSpace = NoColorSpace; m.anisotropy = anisotropy;
  return m;
}

const FLYING = /* glsl */`
attribute vec4 aSeed; uniform vec2 uBear, uRain, uGold; uniform float uFest, uStill; flat varying int vWhat; flat varying vec4 vLeg[ 4 ]; varying vec2 vP, vUv; varying vec3 vHue; varying float vFade;
${COMMON(GATE_PLAN.across, false).split('\n').filter((l) => /^float bearAt|^float bump/.test(l)).join('\n')}
/** a leg of the bear: it stands and is left behind, then it is lifted and set forward. Knee and paw, in metres from the middle of the bear. */
vec4 leg( vec2 hip, float when, float s, float bend ) {
  float q = fract( s / 1.4 + when ), air = clamp( ( q - 0.62 ) / 0.38, 0.0, 1.0 ); vec2 paw = vec2( hip.x + ( q < 0.62 ? mix( 1.3, -1.3, q / 0.62 ) : mix( -1.3, 1.3, smoothstep( 0.0, 1.0, air ) ) ), 0.36 + 0.7 * sin( air * 3.1416 ) ), d = paw - hip;
  float l = length( d ); return vec4( hip + d * 0.5 + vec2( - d.y, d.x ) / l * bend * sqrt( max( 0.0, 3.1 - l * l * 0.25 ) ), paw ); }
void main() {
  int what = int( position.z + 0.5 ); vec2 c = position.xy; float s, side = ( vec4( cameraPosition - modelMatrix[ 3 ].xyz, 0.0 ) * modelMatrix ).z < 0.0 ? -1.0 : 1.0; vec3 p; vWhat = what; vP = c; vUv = vec2( 0.0 ); vHue = vec3( 1.0 ); vFade = 0.0;
  if ( what == ${WALKER} ) { s = uBear.x; vFade = uBear.y; vP = vec2( c.x * 6.6, 3.5 + c.y * 3.7 ); p = vec3( bearAt( s ) + vP.x * 1.35, 0.95 + vP.y * 1.35, 0.0 );
    vLeg[ 0 ] = leg( vec2( 1.75, 3.3 ), 0.25, s, -1.0 ); vLeg[ 1 ] = leg( vec2( -2.4, 3.2 ), 0.0, s, 1.0 ); vLeg[ 2 ] = leg( vec2( 1.95, 3.3 ), 0.75, s, -1.0 ); vLeg[ 3 ] = leg( vec2( -2.2, 3.2 ), 0.5, s, 1.0 ); }
  else if ( what == ${NO} ) { // from high above the square down onto the beam
    s = uRain.x - ${f(SLAM)}; float k = clamp( 1.0 + s / 0.4, 0.0, 1.0 ), shake = exp( - max( 0.0, s ) * 5.0 ) * sin( s * 46.0 ) * step( 0.0, s ) * 0.02; if ( uStill > 0.5 ) { k = 1.0; shake = 0.0; }
    vFade = uRain.y * smoothstep( uStill > 0.5 ? -0.5 : -0.4, uStill > 0.5 ? 1.5 : -0.1, s ); c *= vec2( 13.4, 3.35 ) * mix( 3.6, 1.0, k * k ); float a = 0.07 + shake; p = vec3( ( c.x * cos( a ) - c.y * sin( a ) ), 17.3 + c.x * sin( a ) + c.y * cos( a ), 6.75 + ( 1.0 - k * k ) * 16.0 ); p.xz *= side;
    vUv = vec2( vP.x * 0.5 + 0.5, vP.y * 0.25 + 0.75 ); vHue = vec3( 1.0, 0.035, 0.03 ) * ( 1.6 + 2.4 * exp( - max( 0.0, s ) * 3.0 ) * ( 1.0 - uStill ) ); }
  else if ( what == ${SPARK} ) { // they rise from the lines, and when these have reached the top they burst out of the crown
    s = uGold.x; bool burst = aSeed.x < 0.45 && uStill < 0.5; float t, size; vec3 way;
    if ( burst ) { t = s - ${f(FLARE)} - aSeed.y * 1.6; float w = aSeed.z * 6.283, v = 5.0 + 9.0 * aSeed.w; way = vec3( cos( w ) * v, 9.0 + 8.0 * fract( aSeed.w * 7.0 ), sin( w ) * v * 0.7 ); p = vec3( 0.0, 26.0, 1.0 ) + way * t - vec3( 0.0, 3.6 * t * t, 0.0 ); way.y -= 7.2 * t; vFade = step( 0.0, t ) * ( 1.0 - smoothstep( 1.6, 3.4, t ) ) * 1.6; }
    else { float life = 3.4 + 2.0 * aSeed.y, at = s / life + aSeed.w; t = fract( at ) * life; float x = ( fract( aSeed.z + floor( at ) * 0.37 ) - 0.5 ) * 35.0; way = vec3( cos( s * 1.6 + aSeed.y * 40.0 ), 3.4 + 2.6 * aSeed.y, 0.3 ); p = vec3( x + sin( s * 1.6 + aSeed.y * 40.0 ) * 0.6, 1.0 + aSeed.x * 14.0 + way.y * t, 6.6 + aSeed.w * 3.0 ); vFade = smoothstep( 0.0, 0.5, t ) * ( 1.0 - smoothstep( life * 0.5, life, t ) ) * smoothstep( 0.0, 3.0, ( s - 3.4 ) * 4.0 - p.y + 4.0 ); }
    p.xz *= side; vFade *= uGold.y; vHue = mix( vec3( 1.0, 0.5, 0.1 ), vec3( 1.0, 0.85, 0.6 ), fract( aSeed.y * 9.0 ) ) * 3.2;
    vec4 e = modelViewMatrix * vec4( p, 1.0 ); vec2 dir = normalize( ( modelViewMatrix * vec4( way, 0.0 ) ).xy + vec2( 0.0, 1e-3 ) ); size = max( 0.07, - e.z * 0.0017 ); e.xy += dir * c.y * size * 2.6 + vec2( dir.y, - dir.x ) * c.x * size; gl_Position = projectionMatrix * e; if ( vFade < 0.004 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; }
  else { // paper and signs: down through the rain, turning, until they lie on the ledge before the attic or on the ground
    s = uRain.x; bool over = aSeed.y < 0.62; float x = ( aSeed.z - 0.5 ) * ( over ? 27.0 : 36.0 ), begin = 0.6 + aSeed.x * 8.6, y = over ? 18.75 + aSeed.x * ( 0.5 + 2.3 * bump( x / 7.5 ) ) : 0.5, left = begin + ( 39.0 - y ) / 8.5 - s, t = max( 0.0, left ), q = t * ( 1.6 + 1.6 * fract( aSeed.w * 5.0 ) ), a = ( aSeed.w - 0.5 ) * 1.7 + t * 0.9 * ( aSeed.w > 0.5 ? 1.0 : -1.0 ), size = what == ${BALLOT} ? 1.02 : 0.86;
    p = vec3( x + sin( t * 2.0 + aSeed.w * 6.0 ) * min( t, 1.0 ), y + t * 8.5, over ? 5.5 + aSeed.x * 0.85 : 7.0 + aSeed.w * 6.0 ); vFade = uRain.y * ( 1.0 - smoothstep( 33.0, 38.0, p.y ) ) * ( over ? 1.0 : smoothstep( 0.0, 0.35, left ) );
    float after = s - ${f(SLAM)}; if ( over ) { vFade *= 1.0 - ( uStill > 0.5 ? smoothstep( -0.7, 0.9, after ) : smoothstep( 0.5, 2.6, after ) ); if ( uStill < 0.5 && after > 0.0 ) { p += vec3( x * 0.32 + ( aSeed.w - 0.5 ) * 9.0, 7.0 + 7.0 * aSeed.w, 3.0 + 6.0 * fract( aSeed.w * 9.0 ) ) * after - vec3( 0.0, 4.9 * after * after, 0.0 ); q += after * 5.0; a += after * 4.0 * ( aSeed.w - 0.5 ); } }
    vec2 r = vec2( c.x * cos( a ) - c.y * sin( a ), c.x * sin( a ) + c.y * cos( a ) ) * size; p += vec3( r.x * cos( q ), r.y, r.x * sin( q ) ); p.xz *= side;
    vUv = ( vec2( float( what - 1 ), 0.0 ) + c * 0.5 + 0.5 ) * vec2( 0.25, 0.5 ); vHue = what == ${CLAUSE} ? mix( vec3( 0.1, 0.75, 1.0 ), vec3( 1.0, 0.62, 0.16 ), step( 0.5, fract( aSeed.w * 3.0 ) ) ) * 1.7 : what == ${BALLOT} ? vec3( 0.86, 0.93, 1.0 ) * ( 0.72 + 0.28 * abs( cos( q ) ) ) : what == ${SEAL} ? vec3( 0.2, 0.35, 1.0 ) * 1.8 : vec3( 1.0, 0.1, 0.2 ) * 1.6; }
  if ( vFade < 0.004 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; }
  vec4 e = modelViewMatrix * vec4( p, 1.0 ); vFade *= exp( - e.z * e.z * 0.0000044 ); gl_Position = projectionMatrix * e;
}`;
const SEEN = /* glsl */`
uniform sampler2D tMarks; uniform vec2 uBear; flat varying int vWhat; flat varying vec4 vLeg[ 4 ]; varying vec2 vP, vUv; varying vec3 vHue; varying float vFade;
float bone( vec2 p, vec2 a, vec2 b, float r, float q ) { vec2 d = b - a; float h = clamp( dot( p - a, d ) / dot( d, d ), 0.0, 1.0 ); return length( p - a - d * h ) - mix( r, q, h ); }
float melt( float a, float b, float k ) { float h = max( k - abs( a - b ), 0.0 ) / k; return min( a, b ) - h * h * k * 0.25; }
float limb( vec2 p, vec2 hip, vec4 l ) { return min( melt( bone( p, hip, l.xy, 0.95, 0.5 ), bone( p, l.xy, l.zw, 0.48, 0.34 ), 0.25 ), bone( p, l.zw, l.zw + vec2( 0.62, -0.06 ), 0.34, 0.26 ) ); }
void main() {
  if ( vWhat == ${WALKER} ) {
    vec2 p = vP; float w = length( fwidth( p ) ), b = melt( bone( p, vec2( -2.4, 3.6 ), vec2( 0.1, 3.5 ), 1.42, 1.28 ), bone( p, vec2( 0.1, 3.5 ), vec2( 1.8, 4.0 ), 1.28, 1.42 ), 0.7 );
    b = melt( b, bone( p, vec2( 2.2, 4.0 ), vec2( 3.75, 3.7 ), 1.1, 0.8 ), 0.6 ); b = melt( b, bone( p, vec2( 3.95, 3.5 ), vec2( 5.1, 3.05 ), 0.66, 0.3 ), 0.4 ); b = melt( b, length( p - vec2( 3.3, 4.56 ) ) - 0.33, 0.12 ); b = melt( b, length( p - vec2( -3.8, 3.95 ) ) - 0.28, 0.3 );
    b = melt( melt( b, limb( p, vec2( 1.75, 3.3 ), vLeg[ 0 ] ), 0.5 ), limb( p, vec2( -2.4, 3.2 ), vLeg[ 1 ] ), 0.5 ); float back = min( limb( p, vec2( 1.95, 3.3 ), vLeg[ 2 ] ), limb( p, vec2( -2.2, 3.2 ), vLeg[ 3 ] ) );
    float in1 = 1.0 - smoothstep( - w, w, b ), in2 = ( 1.0 - smoothstep( - w, w, back ) ) * ( 1.0 - in1 ), silk = 0.5 + 0.5 * sin( p.y * 4.0 + 1.6 * sin( p.x * 1.1 - uBear.x * 1.8 ) - uBear.x * 2.4 ), eye = 1.0 - smoothstep( 0.1, 0.1 + w * 2.0, length( p - vec2( 4.12, 3.86 ) ) );
    vec3 c = vec3( 1.0, 0.3, 0.035 ) * ( in1 * ( 0.16 + 0.3 * silk * silk ) + in2 * 0.07 + 0.07 * exp( - max( min( b, back ), 0.0 ) * 1.2 ) ) + vec3( 1.0, 0.6, 0.2 ) * ( 1.5 * in1 * exp( b * 9.0 ) + 0.6 * in2 * exp( back * 9.0 ) ); c *= 1.0 - 0.9 * eye;
    vec2 q = abs( p - vec2( 0.0, 3.5 ) ); gl_FragColor = vec4( c, max( in1, in2 ) * 0.8 ) * vFade * smoothstep( 0.0, 1.2, min( 6.6 - q.x, 3.7 - q.y + 0.9 ) ); return; }
  if ( vWhat == ${SPARK} ) { float r = dot( vP, vP ); gl_FragColor = vec4( vHue * ( exp( - r * 5.0 ) - 0.0067 ) * vFade, 0.0 ); if ( r > 1.0 ) discard; return; }
  float ink = texture2D( tMarks, vUv ).r, w = clamp( fwidth( ink ) * 0.7, 0.02, 0.5 ), a = smoothstep( 0.5 - w, 0.5 + w, ink );
  if ( vWhat == ${BALLOT} ) { vec2 q = abs( vP - vec2( 0.0, 0.0 ) ) - vec2( 0.6875, 0.953 ); if ( max( q.x, q.y ) > 0.0 ) discard; gl_FragColor = vec4( vHue * ( 0.05 + 0.9 * a ), 0.95 ) * vFade; return; }
  gl_FragColor = vec4( vHue * a, a * 0.75 ) * vFade; }`;

/** The show at the gate and at the Reichstag: its clock, and the one mesh of all that is not light on stone. */
export class Festival {
  readonly gate = { value: [new Vector3(), new Vector3()] };
  readonly house = { value: [new Vector3(), new Vector3()] };
  /** 0 for whoever stands at one of the two memorials: from there only the plain floodlight is on */
  readonly on = { value: 0 };
  private readonly bear = { value: new Vector2() };
  private readonly rain = { value: new Vector2() };
  private readonly gold = { value: new Vector2() };
  readonly flying: Mesh;

  constructor(d: Disposer, private readonly s: Shared) {
    const look = d.add(new ShaderMaterial({ uniforms: { uBear: this.bear, uRain: this.rain, uGold: this.gold, uFest: this.on, uStill, tMarks: { value: d.add(marks(s.q.anisotropy)) } }, vertexShader: FLYING, fragmentShader: SEEN, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }));
    const r = new Rng(1791), what = [WALKER]; for (let i = 0; i < 230; i++) what.push([CLAUSE, BALLOT, CLAUSE, SEAL, BALLOT, HASTE][i % 6]); what.push(NO); for (let i = 0; i < 420; i++) what.push(SPARK);
    const n = what.length, at = new Float32Array(n * 12), seed = new Float32Array(n * 16), index = new Uint16Array(n * 6);
    what.forEach((w, i) => { const own = [r.next(), r.next(), r.next(), r.next()]; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y], k) => { at.set([x, y, w], i * 12 + k * 3); seed.set(own, i * 16 + k * 4); }); index.set([0, 1, 2, 0, 2, 3].map((k) => i * 4 + k), i * 6); });
    const g = d.add(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('aSeed', new BufferAttribute(seed, 4)); g.setIndex(new BufferAttribute(index, 1));
    this.flying = new Mesh(g, look); this.flying.frustumCulled = false; this.flying.visible = false; this.flying.renderOrder = 14; this.flying.position.set(GATE.x, 0, GATE.z); this.flying.rotation.y = GATE.turn;
  }

  update({ time, x, z }: Frame) {
    const few = this.s.q.id === 'LOW', t = time * (uStill.value ? 0.4 : 1), { gate, house, on, bear, rain, gold } = this;
    program(few ? FEW : ALL, t, gate.value); program(FEW, t * 0.5, house.value); on.value = (1 - this.s.uniforms.uCalm.value) * MathUtils.smoothstep(Math.hypot(x - WAR_MEMORIAL.x, z - WAR_MEMORIAL.z), WAR_PLAN.quiet, WAR_PLAN.quiet + 40);
    for (const [u, k] of [[bear, BEAR], [rain, OFFICE], [gold, GOLD]] as const) { const p = gate.value.find((v) => v.x === k); u.value.set(p?.y ?? 0, (p?.z ?? 0) * on.value); }
    this.flying.visible = !few && bear.value.y + rain.value.y + gold.value.y > 0.004 && Math.hypot(x - GATE.x, z - GATE.z) < 420;
  }
}
