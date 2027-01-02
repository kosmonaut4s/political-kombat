import { AdditiveBlending, BoxGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, LatheGeometry, LinearMipmapLinearFilter, Mesh, PerspectiveCamera, PlaneGeometry, Quaternion, RingGeometry, Scene, ShaderMaterial, SRGBColorSpace, type Texture, TextureLoader, Vector2, Vector3, Vector4 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { defaultPost } from '@/game/rendering/PostPipeline';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { assetUrl } from '@/services/assetUrl';
import { COURSE, type Flight, GATES, takeOff } from '../rocket/flight';
import { jets } from './RocketFire';
import { capLook, capShape, piece, SKIN_GLSL, words } from './RocketLook';
import { RELIEF } from './VoteLook';

/** Seconds of the flight, and when the rocket of cubes turns into the real one on the way to Berlin: far out, with nothing around it but stars. The way back runs through the same seconds from their end. */
export const FLIGHT = { length: COURSE.length, from: 5, to: 11 } as const;
/** 0: all of it is made of cubes, 1: nothing is. */
export function realness(t: number, home: boolean): number { const u = home ? FLIGHT.length - t : t, k = Math.min(1, Math.max(0, (u - FLIGHT.from) / (FLIGHT.to - FLIGHT.from))); return k * k * (3 - 2 * k); }
/** Metres between a gate and the ship for each second of the way that is left, and where on the ship it is passed. */
const APART = 27, BELT = 14;
/** Metres of both rockets here, so that one can turn into the other. */
const HIGH = 32;

const HASH = /* glsl */`
float bell( float x ) { return exp( - x * x ); }
float hash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fbm( vec2 p ) { float a = 0.5, s = 0.0; for ( int i = 0; i < 5; i++ ) { s += a * noise( p ); p = p * 2.03 + 17.1; a *= 0.5; } return s; }`;
/**
 * Space, once of cubes and once as it is around Berlin. Both worlds are balls of radius 1, given in the space of the camera: `uCube` is the one of PixelMine, `uBall` is Berlin, w says how far each has turned.
 * Berlin is a globe already: in the middle lies what is built, as the picture from the air that the map of the game uses. Everything around it is only drawn on paper and dark.
 */
const BACK = /* glsl */`
uniform float uTime, uReal, uTilt; uniform vec3 uX, uY, uZ; uniform vec2 uLens; uniform vec4 uCube, uBall; uniform sampler2D tCity, tWords; varying vec2 vQ;
${HASH}
/** Where a ray from the camera meets a ball, and below 0 where it does not. */
float meets( vec3 d, vec3 c, float r ) { float b = dot( d, c ), h = b * b - dot( c, c ) + r * r; return h < 0.0 ? - 1.0 : b - sqrt( h ); }
mat3 turn( float a, float b ) { float c = cos( a ), s = sin( a ), p = cos( b ), q = sin( b ); return mat3( c, 0.0, - s, 0.0, 1.0, 0.0, s, 0.0, c ) * mat3( 1.0, 0.0, 0.0, 0.0, p, q, 0.0, - q, p ); }
const vec3 SUN = vec3( -0.55, 0.5, 0.67 );
vec3 stars( vec3 w, float many, float size ) { vec3 a = abs( w ); vec2 p = a.x > a.y && a.x > a.z ? w.yz / a.x + 3.0 : a.y > a.z ? w.xz / a.y + 9.0 : w.xy / a.z + 15.0; p *= many; vec2 i = floor( p ), f = fract( p ) - 0.5; float h = hash( i ); return step( 0.93, h ) * ( 1.0 - smoothstep( size * 0.3, size, length( f - 0.6 * ( vec2( hash( i + 3.0 ), hash( i + 7.0 ) ) - 0.5 ) ) ) ) * mix( vec3( 0.6, 0.8, 1.0 ), vec3( 1.0, 0.75, 0.9 ), hash( i + 11.0 ) ) * ( 0.35 + 0.9 * hash( i + 5.0 ) ) * ( 0.8 + 0.2 * sin( uTime * 3.0 + h * 900.0 ) ); }

/** The world of PixelMine: everything in squares, the stars as well. */
vec3 cubes( vec2 q ) {
  q = ( floor( q * 84.0 ) + 0.5 ) / 84.0; vec3 d = normalize( vec3( q.x * uLens.y, q.y * uLens.y, - 1.0 ) ), w = uX * d.x + uY * d.y + uZ * d.z; vec2 cell = floor( q * 84.0 + floor( uTime * 1.5 ) * vec2( 1.0, 0.0 ) );
  vec3 c = mix( vec3( 0.012, 0.016, 0.05 ), vec3( 0.02, 0.035, 0.11 ), floor( noise( q * 2.0 + 4.0 ) * 5.0 ) / 5.0 ) + step( 0.988, hash( cell ) ) * vec3( 0.95, 0.97, 1.0 ) * ( 0.3 + 0.7 * hash( cell + 3.0 ) );
  float t = meets( d, uCube.xyz, 1.0 ), air = length( uCube.xyz - d * dot( d, uCube.xyz ) ); if ( t < 0.0 && dot( d, uCube.xyz ) > 0.0 ) c += vec3( 0.25, 0.6, 1.0 ) * 0.55 * exp( - max( 0.0, air - 1.0 ) * 16.0 );
  if ( t > 0.0 ) {
    vec3 n = d * t - uCube.xyz, m = turn( uCube.w, 0.35 ) * n, a = abs( m ); vec2 p = a.x > a.y && a.x > a.z ? m.yz / a.x + 3.0 * sign( m.x ) : a.y > a.z ? m.xz / a.y + 11.0 * sign( m.y ) : m.xy / a.z + 19.0 * sign( m.z ); vec2 b = floor( p * 26.0 );
    float h = fbm( b * 0.13 + 3.7 ), e = fbm( ( b + 1.0 ) * 0.13 + 3.7 ), ice = step( 0.8, a.y + 0.06 * hash( b ) );
    vec3 g = h < 0.47 ? vec3( 0.05, 0.25, 0.62 ) : h < 0.5 ? vec3( 0.84, 0.74, 0.42 ) : h < 0.62 ? vec3( 0.2, 0.5, 0.13 ) : h < 0.68 ? vec3( 0.4, 0.4, 0.43 ) : vec3( 0.92, 0.95, 1.0 ); g = mix( g, vec3( 0.9, 0.95, 1.0 ), ice ) * ( 0.84 + 0.24 * hash( b ) + clamp( ( h - e ) * 4.0, -0.22, 0.22 ) );
    vec2 k = floor( p * 15.0 + vec2( uTime * 0.35, 0.0 ) ); g = mix( g, vec3( 0.97, 0.985, 1.0 ), 0.9 * step( 0.6, fbm( k * 0.3 + 40.0 ) ) );
    float day = floor( ( 0.12 + 0.95 * max( 0.0, dot( n, SUN ) ) ) * 9.0 ) / 9.0; c = g * ( 0.05 + 1.15 * day ) + vec3( 0.2, 0.5, 1.0 ) * 0.5 * pow( max( 0.0, 1.0 + dot( n, d ) ), 3.0 );
  }
  return c;
}
/** A beam that rises from a place of Berlin. */
float beam( vec3 d, vec3 foot, vec3 way, float high ) { vec3 w = - foot; float b = dot( d, way ), p = dot( d, w ), q = dot( way, w ), s = ( q - b * p ) / max( 0.0001, 1.0 - b * b ); s = clamp( s, 0.0, high ); vec3 at = foot + way * s; float l = length( at - d * dot( at, d ) ); return exp( - l * l * 9000.0 ) * ( 1.0 - s / high ) * step( dot( way, d ), 0.2 ); }
vec3 berlin( vec2 q ) {
  vec3 d = normalize( vec3( q.x * uLens.y, q.y * uLens.y, - 1.0 ) ), w = uX * d.x + uY * d.y + uZ * d.z;
  // clouds of gas in the colours of the city, and between them more stars than anybody asked for
  vec2 s = vec2( w.x * 1.5 + w.z * 0.9, w.y * 2.1 + w.z * 0.6 ); float gas = fbm( s * 2.2 + 1.5 * fbm( s * 3.1 + uTime * 0.008 ) ), veil = fbm( s * 2.3 + 21.0 + 0.7 * gas ), lane = bell( ( w.y * 0.85 + w.x * 0.5 ) * 2.6 );
  vec3 c = vec3( 0.006, 0.007, 0.02 ) + mix( vec3( 0.06, 0.28, 0.6 ), vec3( 0.75, 0.1, 0.5 ), smoothstep( 0.36, 0.64, veil ) ) * pow( max( 0.0, gas - 0.34 ), 1.8 ) * ( 0.3 + 1.3 * lane ) * ( 0.55 + 0.9 * fbm( s * 11.0 ) ) + vec3( 1.0, 0.55, 0.25 ) * 0.5 * lane * pow( max( 0.0, gas * veil - 0.18 ), 1.6 );
  c += stars( w, 30.0, 0.085 ) * 1.5 + stars( w, 78.0, 0.15 ) * ( 0.45 + lane );
  vec3 C = uBall.xyz; float along = dot( d, C ), air = length( C - d * along ), t = meets( d, C, 1.0 ); mat3 R = turn( uBall.w, uTilt );
  if ( along > 0.0 && t < 0.0 ) { float o = max( 0.0, air - 1.0 ); vec3 e = normalize( d * along - C ); float curtain = 0.55 + 0.45 * noise( vec2( atan( e.y, e.x ) * 9.0, uTime * 0.3 ) ); c += mix( vec3( 0.05, 0.65, 1.0 ), vec3( 1.0, 0.14, 0.62 ), smoothstep( -0.5, 0.7, e.x + 0.3 * e.y ) ) * ( 1.3 * exp( - o * 34.0 ) + 0.34 * curtain * exp( - o * 7.0 ) ); }
  if ( t > 0.0 ) {
    vec3 n = d * t - C, m = R * n; float far = acos( clamp( m.z, -1.0, 1.0 ) ); vec2 p = m.xy / max( 0.0001, length( m.xy ) ) * far; float face = max( 0.0, - dot( n, d ) ), px = max( 0.0004, length( vec2( fwidth( p.x ), fwidth( p.y ) ) ) );
    // not built yet: the plan of the streets on dark paper, and a few lamps of those who already dig
    vec2 g = p * 13.0 + 0.5 * vec2( noise( p * 5.0 ), noise( p * 5.0 + 9.0 ) ), big = abs( fract( g ) - 0.5 ), small = abs( fract( g * 4.0 ) - 0.5 ); float fat = px * 13.0, wide = smoothstep( 0.49 - fat, 0.5, max( big.x, big.y ) ), thin = smoothstep( 0.485 - fat * 4.0, 0.5, max( small.x, small.y ) ) * ( 1.0 - smoothstep( 0.05, 0.2, fat * 4.0 ) ), land = fbm( p * 3.3 + 5.0 );
    vec3 k = mix( vec3( 0.006, 0.01, 0.028 ), vec3( 0.014, 0.014, 0.034 ), step( 0.45, land ) ) + vec3( 0.03, 0.13, 0.26 ) * ( 0.5 * wide + 0.2 * thin ) * ( 0.25 + 0.75 * land ); vec2 i = floor( p * 30.0 ), f = fract( p * 30.0 ) - 0.5; k += step( 0.965, hash( i ) ) * vec3( 1.0, 0.5, 0.12 ) * 0.5 * exp( - dot( f, f ) * 40.0 ) * step( 0.2, sin( uTime * ( 1.0 + 2.0 * hash( i + 2.0 ) ) + hash( i + 4.0 ) * 30.0 ) );
    // what is built: the city from the air, as bright as it is at night
    vec2 uv1 = 0.5 + p / vec2( 1.5, 0.9 ); vec2 e = min( uv1, 1.0 - uv1 ); float edge = min( e.x * 1.5, e.y * 0.9 ) - 0.15 * fbm( floor( p * 34.0 ) / 34.0 * 7.0 + 2.0 ) - 0.05 * hash( floor( p * 34.0 ) ) - 0.28 * max( 0.0, length( p / vec2( 0.75, 0.45 ) ) - 0.86 ), in1 = min( min( e.x, e.y ) > 0.0 ? 1.0 : 0.0, smoothstep( -0.03, 0.05, edge ) );
    if ( in1 > 0.0 ) { vec3 city = texture2D( tCity, uv1 ).rgb, blur = textureLod( tCity, uv1, 5.0 ).rgb; float lum = dot( city, vec3( 0.3, 0.5, 0.2 ) ); city = mix( vec3( lum ), city, 1.25 ); k = mix( k, max( vec3( 0.0 ), city * ( 1.05 + 4.2 * smoothstep( 0.1, 0.5, lum ) ) + blur * ( 0.5 + blur * 5.0 ) ) * ( 0.92 + 0.08 * sin( uTime * 2.0 + p.x * 30.0 ) ), in1 ); k += vec3( 0.1, 0.55, 1.0 ) * 0.12 * in1 * pow( max( 0.0, 1.0 - abs( far - fract( uTime * 0.22 ) * 0.9 ) * 9.0 ), 4.0 ); }
    k += vec3( 1.0, 0.5, 0.14 ) * 0.5 * in1 * ( 1.0 - in1 ) * step( 0.55, hash( floor( p * 90.0 ) ) ); float cloud = smoothstep( 0.56, 0.82, fbm( p * 4.2 + vec2( uTime * 0.02, 3.0 ) ) ); k = mix( k, k * 0.5 + vec3( 0.05, 0.045, 0.1 ), cloud * 0.65 * ( 1.0 - 0.7 * in1 ) );
    float rim = pow( clamp( 1.0 - face, 0.0, 1.0 ), 3.0 ); k *= 0.35 + 0.65 * smoothstep( 0.0, 0.5, face ); c = k + mix( vec3( 0.05, 0.6, 1.0 ), vec3( 1.0, 0.14, 0.62 ), smoothstep( -0.5, 0.7, n.x + 0.3 * n.y ) ) * rim * 0.95 + vec3( 0.4, 0.5, 0.8 ) * 0.06 * max( 0.0, dot( n, SUN ) );
  }
  if ( along > 0.0 ) {
    // beams from the squares of the city
    for ( int i = 0; i < 6; i++ ) { float o = float( i ); vec2 a = vec2( -0.44 + 0.18 * o, 0.16 * sin( o * 2.4 ) ); a += 0.03 * vec2( sin( uTime * 0.7 + o ), cos( uTime * 0.6 + o * 2.0 ) ); vec3 foot = vec3( sin( a.x ), sin( a.y ), 0.0 ); foot.z = sqrt( max( 0.0, 1.0 - dot( foot.xy, foot.xy ) ) ); vec3 way = normalize( foot + 0.28 * vec3( sin( uTime * 0.5 + o * 1.7 ), cos( uTime * 0.43 + o ), 0.0 ) ); foot = foot * R; way = way * R; c += ( mod( o, 3.0 ) < 0.5 ? vec3( 0.1, 0.7, 1.0 ) : mod( o, 3.0 ) < 1.5 ? vec3( 1.0, 0.18, 0.62 ) : vec3( 1.0, 0.68, 0.2 ) ) * beam( d, C + foot, way, 0.55 ) * 0.55; }
    // the announcement that goes round the whole of it
    vec3 N = normalize( vec3( 0.28, 0.93, 0.24 ) ); float h = dot( C, N ) / ( abs( dot( d, N ) ) < 0.0001 ? 0.0001 : dot( d, N ) ); vec3 o = d * h - C; float r = length( o );
    if ( h > 0.0 && r > 1.22 && r < 1.44 && ( t < 0.0 || h < t ) ) { vec3 A = normalize( cross( N, vec3( 0.0, 0.0, 1.0 ) ) ), B = cross( N, A ); float a = atan( dot( o, B ), dot( o, A ) ) / 6.28318 + 0.5, v = ( r - 1.25 ) / 0.15, dots = 1.0; float ink = v > 0.0 && v < 1.0 ? texture2D( tWords, vec2( a * 3.0 + uTime * 0.03, ( 1.0 + 1.0 - v ) / 6.0 ) ).r : 0.0, line = bell( ( r - 1.235 ) * 260.0 ) + bell( ( r - 1.418 ) * 260.0 ); c += ( vec3( 0.1, 0.8, 1.0 ) * ink * 1.15 + vec3( 1.0, 0.2, 0.65 ) * line * 0.8 + vec3( 0.03, 0.1, 0.16 ) * step( 0.0, v ) * step( v, 1.0 ) ) * ( o.z < 0.0 ? 0.55 : 1.0 ); }
    // who is on the way there already
    for ( int i = 0; i < 9; i++ ) { float o1 = float( i ), a = uTime * ( 0.16 + 0.03 * o1 ) + o1 * 2.1, b = o1 * 0.7; vec3 P = vec3( cos( a ), sin( a ) * sin( b ), sin( a ) * cos( b ) ) * ( 1.09 + 0.02 * o1 ); vec3 at = C + P; float l = length( at - d * dot( at, d ) ); bool hid = t > 0.0 && dot( at, d ) > t; if ( ! hid ) c += mix( vec3( 0.5, 0.9, 1.0 ), vec3( 1.0, 0.6, 0.4 ), mod( o1, 2.0 ) ) * exp( - l * l * 90000.0 ) * 1.4; }
  }
  return c;
}
void main() {
  vec2 q = vQ * vec2( uLens.x / uLens.y, 1.0 ), b = floor( q * 17.0 ); float far = length( b / 17.0 ) * 0.5 + 0.2 * hash( b ), front = uReal * 1.75 - 0.12, k = step( far, front ), rim = ( 1.0 - smoothstep( 0.0, 0.13, abs( far - front ) ) ) * step( 0.001, uReal ) * step( uReal, 0.999 );
  vec3 c = k > 0.5 ? berlin( q ) : cubes( q ); c += mix( vec3( 0.1, 0.8, 1.0 ), vec3( 1.0, 0.25, 0.8 ), hash( b + 5.0 ) ) * rim * 0.3;
  gl_FragColor = vec4( c, 1.0 );
}`;
/** From below to the top one place after the other turns. It is 0 before and 1 after it. */
const TURN = /* glsl */`float turned( float high, float odd ) { return clamp( ( uReal * 1.24 - 0.78 * high - 0.2 * odd ) / 0.24, 0.0, 1.0 ); }`;
/** What falls on a rocket here: the sun, the glow of the worlds it flies between, and the fire. */
const LIT = /* glsl */`
vec3 lit( vec3 skin, float metal, float rough, vec3 n, vec3 to, float y ) {
  vec3 moon = normalize( vec3( -0.5, 0.55, 0.65 ) ), side = normalize( vec3( 0.9, 0.1, -0.35 ) ), r = reflect( - to, n ), f0 = mix( vec3( 0.04 ), skin, metal ), paint = skin * ( 1.0 - 0.8 * metal ), key = mix( vec3( 1.5, 1.42, 1.25 ), vec3( 0.95, 1.0, 1.25 ), uReal ), rim = mix( vec3( 0.25, 0.45, 0.9 ), vec3( 1.5, 0.18, 0.8 ), uReal ), low = mix( vec3( 0.16, 0.24, 0.36 ), vec3( 0.2, 0.07, 0.17 ), uReal ), high = mix( vec3( 0.16, 0.2, 0.34 ), vec3( 0.05, 0.11, 0.22 ), uReal );
  vec3 c = paint * ( key * max( 0.0, dot( n, moon ) ) + rim * max( 0.0, dot( n, side ) ) + mix( low, high, 0.5 + 0.5 * n.y ) ); float sharp = mix( 220.0, 10.0, rough ), edge = pow( max( 0.0, 1.0 - max( 0.0, dot( n, to ) ) ), 4.0 );
  c += ( f0 + ( 1.0 - f0 ) * edge * ( 1.0 - rough ) ) * ( mix( low, high, 0.5 + 0.5 * r.y ) * 1.2 + key * pow( max( 0.001, dot( r, moon ) ), sharp ) * ( 1.0 + sharp * 0.03 ) + rim * pow( max( 0.001, dot( r, side ) ), sharp ) * ( 1.0 + sharp * 0.02 ) );
  return c + paint * vec3( 1.0, 0.5, 0.18 ) * 1.5 * exp( - max( 0.0, y ) * 0.2 ) * ( 0.9 + 0.1 * sin( uTime * 40.0 ) );
}`;

/** The rocket on its way between PixelMine and Berlin: far out the cubes become a real one, and the stars and the worlds with them. */
export class FlightView {
  private readonly d = new Disposer(); private readonly scene = new Scene(); private readonly cam = new PerspectiveCamera(46, 1, 0.5, 400); private readonly lane = new Group(); private readonly ship = new Group(); private readonly post = { ...defaultPost(), vignette: 0.45, bloom: 0.85, grain: 0.02 };
  private readonly time = { value: 0 }; private readonly real = { value: 0 }; private readonly fire = { uFire: { value: 0.5 } }; private readonly heat = { value: 0 }; private readonly eye = { uX: { value: new Vector3() }, uY: { value: new Vector3() }, uZ: { value: new Vector3() }, uLens: { value: { x: 1, y: 1 } }, uCube: { value: new Vector4(0, 0, 9, 0) }, uBall: { value: new Vector4(0, 0, 9, 0) }, uTilt: { value: 0 } }; private jets: Mesh[] = []; private ring: Mesh | null = null; private gates: { mesh: Mesh; uPast: { value: number }; uWell: { value: number } }[] = []; private readonly run = { value: 0 }; private readonly across = new Vector3(); private readonly turn = new Quaternion();
  /** Where the world ahead is in the picture, from -1 to 1, and how large. */
  readonly goal = { x: 0, y: 0, size: 0 }; private glow: Mesh | null = null;
  private constructor(private readonly gr: GameRenderer, private readonly home: boolean, private readonly calm: boolean) { this.scene.add(this.lane); this.lane.add(this.ship); }
  /** `home`: away from Berlin. */
  static async open(gr: GameRenderer, home: boolean, calm: boolean): Promise<FlightView> {
    const v = new FlightView(gr, home, calm);
    try {
      const [real, plan, city] = await Promise.all([piece(v.d, 'rocket'), fetch(assetUrl('assets/rocket/pixel.json')).then((r) => { if (!r.ok) throw new Error(`pixel.json ${r.status}`); return r.json() as Promise<{ high: number; colours: number[][]; cubes: string }>; }), new TextureLoader().loadAsync(assetUrl('assets/ui/berlin/all.webp'))]);
      v.d.add(city); city.colorSpace = SRGBColorSpace; city.minFilter = LinearMipmapLinearFilter; city.anisotropy = 4; v.build(real.shape, real.maps!, plan, city); v.update(takeOff(), 0, 0); await gr.prepare(v.scene, v.cam); return v;
    } catch (e) { v.dispose(); throw e; }
  }
  private build(shape: Mesh['geometry'], [colour, slope, more]: NonNullable<Awaited<ReturnType<typeof piece>>['maps']>, plan: { high: number; colours: number[][]; cubes: string }, city: Texture) {
    const { d, ship } = this, base = { uTime: this.time, uReal: this.real }, text = words(d), k = HIGH / plan.high, bytes = Uint8Array.from(atob(plan.cubes), (c) => c.charCodeAt(0)), n = bytes.length / 4, at = new Float32Array(n * 4), tint = new Float32Array(n * 4);
    const back = new Mesh(d.add(new PlaneGeometry(2, 2)), d.add(new ShaderMaterial({ uniforms: { ...base, ...this.eye, tCity: { value: city }, tWords: { value: text } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = vec4( position.xy, 1.0, 1.0 ); }', fragmentShader: BACK }))); back.frustumCulled = false; back.renderOrder = -10; this.scene.add(back);
    for (let i = 0; i < n; i++) { at.set([(bytes[i * 4] - 63.5) * k, (bytes[i * 4 + 1] + 0.5) * k, (bytes[i * 4 + 2] - 63.5) * k, (i * 0.61803) % 1], i * 4); tint.set(plan.colours[bytes[i * 4 + 3]], i * 4); }
    const box = new BoxGeometry(k, k, k), g = d.add(new InstancedBufferGeometry()); g.index = box.index; for (const a of ['position', 'normal']) g.setAttribute(a, box.attributes[a]); g.setAttribute('aAt', new InstancedBufferAttribute(at, 4)); g.setAttribute('aTint', new InstancedBufferAttribute(tint, 4)); g.instanceCount = n;
    const cubes = new Mesh(g, d.add(new ShaderMaterial({ uniforms: base,
      vertexShader: /* glsl */`attribute vec4 aAt, aTint; uniform float uTime, uReal; varying vec3 vN, vTo, vTint; varying float vGlow, vY; ${TURN}
        mat3 spin( vec3 a, float r ) { float c = cos( r ), s = sin( r ), o = 1.0 - c; return mat3( o * a.x * a.x + c, o * a.x * a.y + a.z * s, o * a.z * a.x - a.y * s, o * a.x * a.y - a.z * s, o * a.y * a.y + c, o * a.y * a.z + a.x * s, o * a.z * a.x + a.y * s, o * a.y * a.z - a.x * s, o * a.z * a.z + c ); }
        void main() {
          float t = turned( aAt.y / ${HIGH.toFixed(1)}, aAt.w ), e = t * t, o = fract( aAt.w * 57.3 ); mat3 m = spin( normalize( vec3( o - 0.5, aAt.w - 0.4, 0.37 ) ), e * ( 4.0 + 8.0 * o ) ); vec3 away = normalize( vec3( aAt.x, 0.001 + 2.0 * ( o - 0.3 ), aAt.z ) );
          vec3 p = aAt.xyz + away * e * ( 3.0 + 11.0 * o ) - vec3( 0.0, e * 9.0, 0.0 ) + m * position * ( 1.0 - t * t * t ) * ( 1.0 + 0.5 * sin( t * 3.1416 ) ); if ( t >= 1.0 ) p = vec3( 0.0, -999.0, 0.0 );
          vec4 w = modelMatrix * vec4( p, 1.0 ); vN = mat3( modelMatrix ) * ( m * normal ); vTo = cameraPosition - w.xyz; vTint = aTint.rgb * ( 0.97 + 0.06 * o ); vGlow = aTint.a + 1.3 * smoothstep( 0.0, 0.25, t ) * ( 1.0 - t ); vY = aAt.y; gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */`uniform float uTime, uReal; varying vec3 vN, vTo, vTint; varying float vGlow, vY; ${LIT} void main() { vec3 skin = pow( max( vec3( 0.0 ), vTint ), vec3( 2.0 ) ); gl_FragColor = vec4( lit( skin, 0.0, 0.55, normalize( vN ), normalize( vTo ), vY ) + mix( skin, vec3( 0.2, 0.8, 1.0 ), smoothstep( 0.6, 1.2, vGlow ) * uReal ) * vGlow, 1.0 ); }`,
    }))); cubes.frustumCulled = false; box.dispose();
    const true_ = new Mesh(shape, d.add(new ShaderMaterial({ uniforms: { ...base, tColour: { value: colour }, tSlope: { value: slope }, tMore: { value: more }, tWords: { value: text } }, side: DoubleSide,
      vertexShader: 'attribute vec4 aOwn; varying vec2 vOwn; varying vec3 vN, vP, vTo, vSpot; varying vec2 vUv; void main() { vUv = uv; vOwn = aOwn.xy; vP = position; vec4 w = modelMatrix * vec4( position, 1.0 ); vSpot = w.xyz; vN = mat3( modelMatrix ) * normal; vTo = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */`uniform float uTime, uReal; uniform sampler2D tColour, tSlope, tMore; varying vec3 vN, vP, vTo, vSpot; varying vec2 vUv; ${RELIEF} ${TURN} ${LIT} ${HASH} ${SKIN_GLSL}
        void main() {
          // it appears in cubes as large as those that fly away
          vec3 b = floor( vP * 3.8 ); float t = turned( clamp( vP.y / 32.0, 0.0, 1.0 ), hash( b.xz + b.y * 7.3 ) ); if ( t < 0.42 ) discard;
          vec3 skin = texture2D( tColour, vUv ).rgb, orm = texture2D( tMore, vUv ).rgb, s = texture2D( tSlope, vUv ).rgb, n = normalize( vN ), to = normalize( vTo ); if ( dot( n, to ) < -0.2 ) n = - n; n = normalize( mix( n, relief( n, s.rg * 2.0 - 1.0 ), 0.8 ) );
          // its lamps come on from below as soon as a part of it is there
          float on = smoothstep( 0.0, 0.12, uReal * 1.25 - 0.14 - 0.95 * clamp( vP.y / 32.0, 0.0, 1.0 ) ), open = vOwn.x * orm.r; dress( skin, orm.b, s.b * step( 0.12, s.b ), uTime, on );
          vec3 c = lit( min( skin * 2.3, vec3( 0.8 ) ), orm.b, clamp( orm.g, 0.15, 1.0 ), n, to, vP.y ) * mix( 0.3, 1.0, open ) + glow; c += vec3( 0.2, 0.85, 1.0 ) * 2.5 * ( 1.0 - smoothstep( 0.42, 0.75, t ) ); gl_FragColor = vec4( c, 1.0 );
        }`,
    }))); true_.rotation.y = Math.PI / 4; true_.add(new Mesh(capShape(d), capLook(d, base, `uniform float uReal; float hash1( float x ) { return fract( sin( x * 91.7 ) * 4375.5 ); } ${TURN} void gate() { if ( turned( 0.97, hash1( floor( vP.y * 3.8 ) + floor( atan( vP.z, vP.x ) * 4.0 ) * 7.0 ) ) < 0.5 ) discard; }`))); ship.add(cubes, true_);
    // a ring of light that goes over the rocket where the cubes come off
    this.ring = new Mesh(d.add(new RingGeometry(4.5, 13, 96, 1).rotateX(-Math.PI / 2)), d.add(new ShaderMaterial({ uniforms: base, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: /* glsl */`uniform float uTime, uReal; varying vec2 vP; float bell( float x ) { return exp( - x * x ); } void main() { float r = length( vP ), a = atan( vP.y, vP.x ), ticks = step( 0.55, fract( a * 15.2789 + uTime * 1.3 ) ) * bell( ( r - 9.2 ) / 0.35 ), line = bell( ( r - 7.6 ) / 0.13 ) + 0.6 * bell( ( r - 11.4 ) / 0.1 ) * step( 0.3, fract( a * 0.4775 - uTime * 0.4 ) ), rays = pow( max( 0.0, 0.5 + 0.5 * sin( a * 40.0 - uTime * 9.0 ) ), 8.0 ) * ( 1.0 - smoothstep( 4.5, 8.5, r ) ); gl_FragColor = vec4( mix( vec3( 0.1, 0.8, 1.0 ), vec3( 1.0, 0.2, 0.7 ), 0.5 + 0.5 * sin( a + uTime ) ) * ( 2.4 * line + 1.5 * ticks + 0.5 * rays ) * smoothstep( 0.0, 0.06, uReal ) * ( 1.0 - smoothstep( 0.93, 1.0, uReal ) ), 1.0 ); }` }))); ship.add(this.ring);
    // the air of the world ahead, glowing in front of the tip
    const u = { ...base, uHeat: this.heat }; this.glow = new Mesh(d.add(new LatheGeometry(Array.from({ length: 24 }, (_, i) => { const f = i / 23; return new Vector2(0.01 + 8.6 * Math.sqrt(f), 35.5 - 46 * f * f - 4 * f); }), 48)), d.add(new ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, vertexShader: 'varying vec3 vP, vN, vTo; void main() { vP = position; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vTo = - p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: /* glsl */`uniform float uTime, uHeat, uReal; varying vec3 vP, vN, vTo; ${HASH} void main() { float a = atan( vP.z, vP.x ), f = clamp( ( 35.5 - vP.y ) / 50.0, 0.0, 1.0 ), rim = 1.0 - abs( dot( normalize( vN ), normalize( vTo ) ) ), lick = fbm( vec2( a * 5.0, vP.y * 0.16 + uTime * 9.0 ) ); vec3 hue = mix( vec3( 1.0, 0.95, 0.85 ), mix( vec3( 1.0, 0.45, 0.1 ), vec3( 1.0, 0.12, 0.5 ), f ), smoothstep( 0.0, 0.22, f ) ); gl_FragColor = vec4( hue * uHeat * ( 0.15 + 1.5 * pow( max( 0.0, rim ), 2.0 ) ) * pow( max( 0.0, 1.0 - f ), 1.3 ) * smoothstep( 0.25, 0.75, lick + 0.2 * ( 1.0 - f ) ) * 1.5, 1.0 ); }` }))); ship.add(this.glow);
    this.jets = jets(d, true_, this.time, this.fire.uFire);
    const many = 130, seed = new Float32Array(many * 4); for (let i = 0; i < many; i++) seed.set([(i * 0.618) % 1, (i * 0.377) % 1, (i * 0.743) % 1, i % 3], i * 4); const unit = new BoxGeometry(1, 1, 1), f = d.add(new InstancedBufferGeometry()); f.index = unit.index; f.setAttribute('position', unit.attributes.position); f.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4)); f.instanceCount = many; unit.dispose();
    const blaze = new Mesh(f, d.add(new ShaderMaterial({ uniforms: base, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */`attribute vec4 aSeed; uniform float uTime, uReal; varying float vAge; void main() { float age = fract( aSeed.x + uTime * 1.6 ), s = ( 1.5 - 1.2 * age ) * ( 1.0 - smoothstep( 0.0, 0.3, uReal ) ); vAge = age; vec3 at = vec3( aSeed.w < 0.5 ? 0.0 : aSeed.w < 1.5 ? 3.2 : -3.2, 0.4 - age * 15.0, aSeed.w < 0.5 ? 1.3 : -1.0 ); at.xz += ( aSeed.yz - 0.5 ) * ( 1.0 + 3.2 * age ); gl_Position = projectionMatrix * modelViewMatrix * vec4( at + position * s, 1.0 ); }`,
      fragmentShader: 'varying float vAge; void main() { gl_FragColor = vec4( mix( mix( vec3( 1.0, 0.86, 0.5 ), vec3( 1.0, 0.42, 0.08 ), min( 1.0, vAge * 2.0 ) ), vec3( 0.25, 0.08, 0.1 ), max( 0.0, vAge * 2.0 - 1.0 ) ) * 0.34, 1.0 ); }' }))); blaze.frustumCulled = false; ship.add(blaze);
    // what one passes: cubes of cloud, then threads of light
    const dust = 240, far = new Float32Array(dust * 4), rod = new BoxGeometry(1, 1, 1), h = d.add(new InstancedBufferGeometry()); for (let i = 0; i < dust; i++) { const a = i * 2.399, r = 13 + 52 * ((i * 0.618) % 1); far.set([Math.cos(a) * r, (i * 0.381) % 1, Math.sin(a) * r, (i * 0.747) % 1], i * 4); } h.index = rod.index; h.setAttribute('position', rod.attributes.position); h.setAttribute('aSeed', new InstancedBufferAttribute(far, 4)); h.instanceCount = dust; rod.dispose();
    const pass = new Mesh(h, d.add(new ShaderMaterial({ uniforms: { ...base, uRun: this.run }, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */`attribute vec4 aSeed; uniform float uRun, uReal; varying vec3 vC; void main() { float y = 70.0 - 150.0 * fract( aSeed.y + uRun * ( 0.5 + 0.4 * aSeed.w ) ); vec3 s = mix( vec3( 0.34 ), vec3( 0.035, 5.5, 0.035 ), uReal ); vC = mix( vec3( 0.5, 0.6, 0.75 ), aSeed.w < 0.5 ? vec3( 0.15, 0.75, 1.0 ) : vec3( 1.0, 0.3, 0.75 ), uReal ) * ( 1.0 - smoothstep( 40.0, 80.0, abs( y ) ) ); gl_Position = projectionMatrix * modelViewMatrix * vec4( vec3( aSeed.x, y, aSeed.z ) + position * s, 1.0 ); }`,
      fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4( vC * 0.55, 1.0 ); }' }))); pass.frustumCulled = false; this.lane.add(pass);
    // the gates: a square of cubes in the one world, a ring of light in the other
    const bit = new BoxGeometry(1, 1, 1), bits = 32, loop = d.add(new InstancedBufferGeometry()); loop.index = bit.index; loop.setAttribute('position', bit.attributes.position); loop.setAttribute('aTurn', new InstancedBufferAttribute(Float32Array.from({ length: bits }, (_, i) => i / bits), 1)); loop.instanceCount = bits; bit.dispose();
    this.gates = GATES.map(() => { const own = { uPast: { value: 0 }, uWell: { value: 0 } }, mesh = new Mesh(loop, d.add(new ShaderMaterial({ uniforms: { ...base, ...own }, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */`attribute float aTurn; uniform float uTime, uReal, uPast, uWell; varying float vTurn; varying vec3 vB; void main() { float a = aTurn * 6.28318 + uTime * 0.35 * uReal, c = cos( a ), s = sin( a ); vec2 on = mix( floor( vec2( c, s ) / max( abs( c ), abs( s ) ) * 5.6 / 1.12 + 0.5 ) * 1.12, vec2( c, s ) * 6.9, uReal ) * ( 1.0 + uPast * uWell * 0.9 ); vec3 q = position * mix( vec3( 0.92 ), vec3( 1.02, 0.5, 0.34 ), uReal ); q.xz = mix( q.xz, vec2( - s * q.x + c * q.z, c * q.x + s * q.z ), uReal ); vTurn = aTurn; vB = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( q + vec3( on.x, 0.0, on.y ), 1.0 ); }`,
      fragmentShader: /* glsl */`uniform float uTime, uReal, uPast, uWell; varying float vTurn; varying vec3 vB; void main() { float run = 0.55 + 0.45 * sin( vTurn * 25.13 - uTime * 7.0 ); vec3 hue = mix( vec3( 1.0, 0.72, 0.12 ), mix( vec3( 0.06, 0.75, 1.0 ), vec3( 1.0, 0.18, 0.66 ), 0.5 + 0.5 * sin( vTurn * 6.28318 ) ), uReal ); hue = mix( hue, uWell > 0.5 ? vec3( 0.25, 1.0, 0.5 ) * 2.2 : vec3( 0.9, 0.06, 0.05 ), step( 0.001, uPast ) ); float face = 0.55 + 0.45 * step( 0.35, max( abs( vB.x ), abs( vB.y ) ) ); gl_FragColor = vec4( hue * face * ( 0.7 + 0.9 * run ) * ( 1.0 - uPast ), 1.0 ); }` }))); mesh.frustumCulled = false; this.lane.add(mesh); return { mesh, ...own }; });
  }
  /** Shows a moment of it, `clock` seconds after the beginning. `look`: how far somebody has turned the camera, to the side and up. */
  update(f: Flight, dt: number, clock: number, look: { x: number; y: number } = { x: 0, y: 0 }): void {
    const { cam, lane, ship, home, calm, eye } = this, t = f.at, k = Math.min(1, Math.max(0, t / FLIGHT.length)), r = realness(t, home), soft = (a: number, b: number) => { const f = Math.min(1, Math.max(0, (t - a) / (b - a))); return f * f * (3 - 2 * f); }, turning = r * (1 - r) * 4, dive = soft(15.5, 20);
    this.time.value = clock; this.real.value = r; this.run.value += dt * 0.62 * f.pace ** 1.5; const shake = calm ? 0 : 0.04 + 0.22 * turning + 0.5 * dive;
    lane.rotation.set(0.16 - 0.5 * dive, 0.5 + t * 0.085, -0.5 + 0.1 * Math.sin(t * 0.4) + 0.3 * soft(11, 16)); lane.position.set(Math.sin(clock * 31) * shake * 0.3, -14 + 5 * r + Math.sin(t * 0.7) * 0.7, Math.cos(clock * 37) * shake * 0.3); for (const j of this.jets) { j.visible = r > 0.3; j.scale.y = ((27 * f.pace ** 1.4 + 2 * Math.sin(clock * 21)) * r + 0.01) * (j.userData.share as number); }
    const front = (r * 1.24 - 0.22) / 0.78; if (this.ring) { this.ring.visible = r > 0 && r < 1; this.ring.position.y = front * HIGH; } this.heat.value = calm ? 0.4 * dive : soft(16, 19); if (this.glow) this.glow.visible = this.heat.value > 0.01;
    const tall = this.gr.aspect < 1, turn = -0.55 + 1.5 * k + look.x, away = (66 - 24 * Math.sin(Math.min(1, Math.max(0, (t - 4) / 9)) * Math.PI) + 9 * r + 16 * dive) * (tall ? 1.5 : 1); cam.fov = 46; cam.aspect = this.gr.aspect; cam.fov += calm ? 0 : 9 * (f.pace - 1); cam.position.set(Math.sin(turn) * away, 7 + 13 * Math.cos(k * 2.8) + look.y * away, Math.cos(turn) * away); cam.lookAt(2, 1, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    cam.matrixWorld.extractBasis(eye.uX.value, eye.uY.value, eye.uZ.value); const half = Math.tan((cam.fov * Math.PI) / 360); eye.uLens.value.x = half * cam.aspect; eye.uLens.value.y = half;
    // left and right are those of the picture, across the way of the ship
    lane.updateMatrixWorld(); const { across } = this, q = this.turn.copy(lane.quaternion).invert(); across.copy(eye.uX.value).applyQuaternion(q).setY(0).normalize(); ship.position.copy(across).multiplyScalar(f.side);
    const deep = eye.uZ.value.clone().applyQuaternion(q).setY(0).normalize(); ship.quaternion.setFromAxisAngle(deep, -0.022 * f.drift);
    this.gates.forEach(({ mesh, uPast, uWell }, i) => { const [at, side] = GATES[i], far = at - t, was = f.gates[i]; if (was !== null) { uPast.value = Math.min(1, uPast.value + dt * 1.7); uWell.value = was ? 1 : 0; } else uPast.value = 0; mesh.visible = far < 6.5 && uPast.value < 1; mesh.position.copy(across).multiplyScalar(side).setY(BELT + far * APART); });
    // the world behind sinks away to the lower left, the one ahead comes up from the right and fills everything at the end
    const wide = Math.min(1, cam.aspect / 1.6), back = home ? eye.uBall.value : eye.uCube.value, ahead = home ? eye.uCube.value : eye.uBall.value, gone = 1.75 + 0.05 * t + 7.5 * soft(1, 11), left = 11 * (1 - soft(6.5, 15.5)) + 1.62 + (2.9 - 1.62) * (1 - soft(13, 18)) - 0.42 * dive;
    eye.uTilt.value = home ? 0.85 - 0.3 * soft(2, 12) : -0.06; back.set(gone * -0.3 * wide, gone * -0.2 - 0.62 * (1 - soft(0, 7)), -gone, (home ? 0 : 0.6) + t * 0.03); const aside = 1 - soft(12.5, 18.5); ahead.set(left * 0.3 * wide * aside, left * 0.1 * aside, -left, (home ? 1.4 : 0.34 * (1 - soft(11, 19))) + (home ? t * 0.03 : 0));
    Object.assign(this.goal, { x: ahead.x / (left * eye.uLens.value.x), y: ahead.y / (left * eye.uLens.value.y), size: 1 / (left * half) });
    // white at both ends: there the other picture takes over
    const white = calm ? 0 : Math.max(0, 1 - t / 0.9, 1 - (FLIGHT.length - t) / 0.7) ** 2; this.post.flash.setRGB(white * 0.8, white * 0.95, white); this.post.fade = calm ? Math.max(0, 1 - t / 0.6, 1 - (FLIGHT.length - t) / 0.6) : 0; this.post.aberration = calm ? 0 : 0.004 * turning + 0.005 * dive; this.post.radial = calm ? 0 : 0.012 * turning + 0.05 * dive;
  }
  draw(): void { const { gr } = this; gr.beginFrame(this.scene); gr.render(this.scene, this.cam, this.post, this.time.value); }
  dispose(): void { this.d.dispose(); this.scene.clear(); }
}
