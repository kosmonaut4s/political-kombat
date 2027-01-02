import { AdditiveBlending, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Mesh, PlaneGeometry, Points, ShaderMaterial, SphereGeometry, Vector3, Vector4 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { Rng } from '@/utils/random';
import { type Cat, CATS } from '../../city/life';
import { FACE_GLSL } from './LifeField';
import { whole } from './LifeShape';
import { type Shared, uStill } from './shared';

/** Points of one burst, how many bursts can be there at once, and seconds that one lasts. */
const DOTS: Readonly<Record<QualityId, number>> = { LOW: 900, MEDIUM: 1500, HIGH: 2600, ULTRA: 3400 }, MOST = 3400, BURSTS = 4, LASTS = 7;
/** Metres each second in which the light runs ahead to the next place, points in its tail, and beams that search the sky. */
export const RUNS = 17; const TAIL = 260, BEAMS = 10;
/** What a part of the district glows like when it comes back. */
const HUES: Readonly<Record<Cat, readonly [number, number, number]>> = { strom: [0.25, 0.9, 1.6], haus: [1.6, 0.85, 0.25], natur: [0.3, 1.5, 0.45], platz: [0.2, 1, 1.3], leute: [1.6, 0.3, 0.9], bahn: [1.5, 0.45, 0.2], klang: [0.85, 0.35, 1.7] };

const FACING = /* glsl */`varying vec3 vN, vV; varying vec2 vUv; void show( vec3 p, vec3 n ) { vec4 mv = modelViewMatrix * vec4( p, 1.0 ); vUv = uv; vN = normalMatrix * n; vV = - mv.xyz; gl_Position = projectionMatrix * mv; }`;
const EDGE = /* glsl */`varying vec3 vN, vV; varying vec2 vUv; float facing() { return clamp( abs( dot( normalize( vN ), normalize( vV ) ) ), 0.0, 1.0 ); }`;

/** Each part of the district comes back in its own way. `uFrom` is where and the seconds since, `uKind` the part, `uPower` 1 for a single repair and more in a chain. */
const DOTS_VERTEX = /* glsl */`
attribute vec4 aOwn; uniform vec4 uFrom; uniform float uKind, uPower, uStill; varying vec3 vC; varying vec2 vLook;
float dice( float n ) { return fract( sin( n * 91.3458 ) * 47453.5453 ); }
void main() {
  float t = uFrom.w, a = aOwn.x * 6.2832, k = 0.0, size = 110.0; vec3 p = vec3( 0.0 ), c = vec3( 1.0 ); vLook = vec2( 0.0 ); int kind = int( uKind + 0.5 );
  if ( kind == 0 ) {
    // power: lightning jumps from the place to the ground around it
    float n = floor( aOwn.x * 9.0 ), s = aOwn.y, beat = floor( t * mix( 10.0, 1.5, uStill ) ) + n * 17.0, way = dice( beat ) * 6.2832, far = ( 2.5 + 5.0 * dice( beat + 3.0 ) ) * ( 0.7 + 0.3 * uPower ), i = floor( s * 13.0 ), f = fract( s * 13.0 );
    vec2 j = mix( vec2( dice( beat + i * 3.1 ), dice( beat + i * 5.7 ) ), vec2( dice( beat + i * 3.1 + 3.1 ), dice( beat + i * 5.7 + 5.7 ) ), f ) - 0.5; j *= min( 1.0, 5.0 * s * ( 1.0 - s ) + 0.05 ) * 1.7;
    p = vec3( cos( way ) * far * s - sin( way ) * j.x, 1.5 * ( 1.0 - s ) + sin( s * 3.1416 ) * far * 0.5 + j.y, sin( way ) * far * s + cos( way ) * j.x );
    k = ( 1.0 - smoothstep( 2.4, 3.4, t ) ) * step( 0.3, dice( beat + 9.0 ) ); c = mix( vec3( 0.25, 0.9, 2.2 ), vec3( 1.5, 1.8, 2.2 ), aOwn.z * aOwn.z ); size = 70.0 + 60.0 * aOwn.w * aOwn.w;
  } else if ( kind == 1 ) {
    // houses: window by window lights up, floor above floor
    float col = floor( aOwn.x * 22.0 ), row = floor( aOwn.y * 13.0 ), pane = floor( aOwn.z * 4.0 ), u = t - row * 0.13 - dice( col ) * 0.35, turn = col / 22.0 * 6.2832 + ( mod( pane, 2.0 ) - 0.5 ) * 0.052, r = 5.0 + 1.2 * uPower;
    p = vec3( cos( turn ) * r, 0.9 + row * 1.25 + ( floor( pane * 0.5 ) - 0.5 ) * 0.36, sin( turn ) * r ); k = step( 0.42, dice( col * 13.0 + row ) ) * smoothstep( 0.0, 0.12, u ) * ( 1.0 - smoothstep( 2.6, 4.2, u ) ) * step( aOwn.w, 0.4 );
    c = dice( col + row * 7.0 ) < 0.75 ? vec3( 1.7, 0.95, 0.32 ) : vec3( 0.25, 1.1, 1.6 ); c *= 1.0 + 2.0 * exp( - max( 0.0, u ) * 7.0 ); size = 300.0; vLook.x = 1.0;
  } else if ( kind == 2 ) {
    // nature: leaves and blossoms whirl up and sail down again
    float u = t - aOwn.y * 0.9, open = 1.0 - exp( - max( 0.0, u ) * 1.5 ), turn = a + u * ( 2.2 - 1.4 * aOwn.z ), r = ( 0.5 + 6.0 * aOwn.z ) * open * ( 0.75 + 0.25 * uPower );
    p = vec3( cos( turn ) * r, max( 0.1, 0.3 + ( 1.5 + 7.0 * aOwn.w ) * open - 0.75 * max( 0.0, u - 1.4 ) + 0.25 * sin( u * 3.0 + a ) ), sin( turn ) * r );
    k = smoothstep( 0.0, 0.2, u ) * ( 1.0 - smoothstep( 4.2, 6.0, u ) ) * ( 0.12 + 0.88 * open * open ); float hue = fract( aOwn.y * 7.0 ); c = hue < 0.55 ? vec3( 0.25, 1.25, 0.3 ) : hue < 0.85 ? vec3( 1.6, 0.45, 0.95 ) : vec3( 1.5, 1.1, 0.3 ); size = 190.0; vLook = vec2( 2.0, u * 3.0 + a * 3.0 );
  } else if ( kind == 3 ) {
    // squares: a ring of water shoots up out of the ground
    float n = floor( aOwn.x * 14.0 ), s = fract( t * 0.6 + aOwn.y ) * 1.75, turn = n / 14.0 * 6.2832 + ( aOwn.z - 0.5 ) * 0.09, v = ( 7.2 + 1.4 * uPower ) * smoothstep( 0.0, 0.6, t );
    p = vec3( cos( turn ) * ( 2.0 + 1.5 * s ), 0.15 + v * s - 4.9 * s * s, sin( turn ) * ( 2.0 + 1.5 * s ) ); k = step( 0.1, p.y ) * ( 1.0 - smoothstep( 3.6, 5.0, t ) ); c = mix( vec3( 0.1, 0.6, 1.3 ), vec3( 1.2, 1.6, 1.8 ), aOwn.w * aOwn.w ); size = 95.0;
  } else if ( kind == 4 ) {
    // people: confetti
    float open = ( 1.0 - exp( - t * 1.7 ) ) / 1.7, v = 3.0 + 9.0 * aOwn.y; p = vec3( cos( a ) * v * open * ( 0.7 + 0.2 * uPower ), 1.2 + ( 9.0 + 12.0 * aOwn.z ) * open - 1.5 * max( 0.0, t - 0.5 ), sin( a ) * v * open * ( 0.7 + 0.2 * uPower ) ); p.x += 0.4 * sin( t * 3.0 + aOwn.w * 40.0 ); p.y = max( 0.06, p.y );
    k = ( 1.0 - smoothstep( 4.6, 6.6, t ) ) * smoothstep( 0.0, 0.5, t + 0.1 ) * ( 0.35 + 0.65 * abs( cos( t * mix( 6.0, 1.0, uStill ) * ( 0.6 + aOwn.w ) + a * 5.0 ) ) ); float hue = floor( aOwn.w * 5.0 ); c = hue < 1.0 ? vec3( 1.7, 0.2, 0.6 ) : hue < 2.0 ? vec3( 0.15, 1.1, 1.7 ) : hue < 3.0 ? vec3( 1.7, 1.0, 0.2 ) : hue < 4.0 ? vec3( 0.4, 1.5, 0.35 ) : vec3( 0.8, 0.4, 1.8 ); size = 170.0; vLook = vec2( 1.0, t * 4.0 * ( aOwn.w - 0.5 ) + a );
  } else if ( kind == 5 ) {
    // traffic: white lamps one way, red ones the other
    float n = floor( aOwn.x * 10.0 ), tail = aOwn.y, side = mod( n, 2.0 ) * 2.0 - 1.0, turn = n * 1.9 + side * ( t * 2.6 - tail * 1.5 ), r = 1.6 + n * 0.75 + t * ( 0.8 + 0.4 * uPower );
    p = vec3( cos( turn ) * r, 0.4 + n * 0.32 + 0.3 * sin( turn * 2.0 + n ), sin( turn ) * r ); p += ( aOwn.yzw - 0.5 ) * 0.16; k = ( 1.0 - tail ) * ( 1.0 - tail ) * smoothstep( 0.0, 0.3, t ) * ( 1.0 - smoothstep( 3.2, 4.6, t ) ); c = side > 0.0 ? vec3( 2.2, 0.28, 0.12 ) : vec3( 1.7, 1.7, 2.0 ); size = mix( 170.0, 60.0, tail );
  } else {
    // sound: rings of bars that dance while they run outwards
    float n = floor( aOwn.y * 5.0 ), col = floor( aOwn.x * 56.0 ), r = t * 7.5 - n * 2.6, end = 13.0 + 3.0 * uPower, high = ( 0.35 + 2.9 * abs( sin( col * 1.7 + t * 6.0 ) * sin( col * 0.61 - t * 3.0 ) ) ) * ( 1.0 - clamp( r / end, 0.0, 1.0 ) ), turn = col / 56.0 * 6.2832;
    p = vec3( cos( turn ) * r, 0.15 + aOwn.z * high, sin( turn ) * r ); k = step( 0.3, r ) * ( 1.0 - smoothstep( 0.6, 1.0, r / end ) ); c = mix( vec3( 0.35, 0.5, 1.9 ), vec3( 1.8, 0.25, 1.1 ), clamp( aOwn.z * high * 0.45, 0.0, 1.0 ) ); size = 90.0;
  }
  vec4 mv = modelViewMatrix * vec4( uFrom.xyz + p, 1.0 ); vC = c * k; gl_Position = k > 0.004 && t < ${LASTS}.0 ? projectionMatrix * mv : vec4( 0.0, 0.0, 2.0, 1.0 ); gl_PointSize = clamp( size / max( 0.5, - mv.z ), 1.5, 40.0 );
}`;
const DOTS_FRAGMENT = /* glsl */`
varying vec3 vC; varying vec2 vLook;
void main() {
  vec2 q = ( gl_PointCoord - 0.5 ) * 2.0; float c = cos( vLook.y ), s = sin( vLook.y ); q = vec2( q.x * c - q.y * s, q.x * s + q.y * c ); float r = length( q );
  gl_FragColor = vec4( vC * ( vLook.x < 0.5 ? max( 0.0, exp( - r * r * 4.0 ) - 0.02 ) : vLook.x < 1.5 ? 1.0 - smoothstep( 0.5, 0.66, max( abs( q.x ), abs( q.y ) ) ) : 1.0 - smoothstep( 0.6, 0.85, length( vec2( q.x, q.y * 2.3 ) ) ) ), 1.0 );
}`;

/** What happens where the light comes back: a burst at the place itself, a light that runs ahead to the next one, and beams over the whole square. */
export class Wakening {
  private readonly d = new Disposer();
  private readonly bursts; private readonly spark; private readonly beam; private turn = 0;
  private readonly time = { value: 0 }; private readonly from = { value: new Vector3() }; private readonly to = { value: new Vector3() }; private readonly run = { value: -1 };
  /** where the beams stand, how strong they are, and 1 when one more goes straight up in the middle */
  private readonly heart = { value: new Vector3() }; private readonly strong = { value: 0 }; private readonly all = { value: 0 }; private left = 0; /** what stays of them after a finale, and how many */ private stays = 0; private readonly many = { value: 0 };
  private readonly meshes: (Mesh | Points)[] = [];
  /** nothing of it is in the picture of a film */
  hidden = false;

  constructor(s: Shared) {
    const { d } = this, rng = new Rng(17), own = new Float32Array(MOST * 4); for (let i = 0; i < own.length; i++) own[i] = rng.next();
    const dots = d.add(new BufferGeometry()); dots.setAttribute('position', new BufferAttribute(new Float32Array(MOST * 3), 3)); dots.setAttribute('aOwn', new BufferAttribute(own, 4)); dots.setDrawRange(0, DOTS[s.q.id]); this.dots = dots;
    const light = { transparent: true, depthWrite: false, blending: AdditiveBlending } as const, put = <T extends Mesh | Points>(m: T): T => { m.frustumCulled = false; m.visible = false; m.matrixAutoUpdate = false; m.renderOrder = 12; this.meshes.push(m); s.world.add(m); return m; };
    const tube = d.add(new CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0)), dome = d.add(new SphereGeometry(1, 56, 16, 0, Math.PI * 2, 0, Math.PI / 2)), floor = d.add(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2));
    this.bursts = Array.from({ length: BURSTS }, () => {
      const u = { uFrom: { value: new Vector4(0, 0, 0, 1e3) }, uKind: { value: 0 }, uPower: { value: 1 }, uHue: { value: new Vector3() }, uStill };
      const look = (vertex: string, fragment: string, side: typeof DoubleSide | 0 = DoubleSide) => d.add(new ShaderMaterial({ ...light, side, uniforms: u, vertexShader: `uniform vec4 uFrom; uniform float uPower; ${FACING} void main() { float t = uFrom.w; ${vertex} }`, fragmentShader: `uniform vec4 uFrom; uniform float uPower; uniform vec3 uHue; ${EDGE} void main() { float t = uFrom.w; ${fragment} }` }));
      return { u, parts: [
        put(new Points(dots, d.add(new ShaderMaterial({ ...light, uniforms: u, vertexShader: DOTS_VERTEX, fragmentShader: DOTS_FRAGMENT })))),
        // a column of light shoots up and gets thinner
        put(new Mesh(tube, look('float r = ( 0.45 + 0.13 * uPower ) * ( 0.25 + 0.75 * exp( - t * 0.9 ) ), high = min( t * 120.0, 34.0 + 16.0 * uPower ); show( uFrom.xyz + position * vec3( r, high, r ), normal );',
          'float f = facing(); gl_FragColor = vec4( mix( vec3( 1.4 ), uHue, 0.35 + 0.65 * vUv.y ) * pow( max( 0.0, f ), 2.5 ) * ( 1.0 - vUv.y ) * ( 0.25 + 0.75 * smoothstep( 0.5, 1.0, fract( vUv.y * 5.0 - t * 1.6 ) ) + 1.2 * exp( - t * 5.0 ) ) * 1.05 * ( 1.0 - smoothstep( 1.8, 3.6, t ) ), 1.0 );'))),
        // the air is pushed away
        put(new Mesh(dome, look('float r = ( 8.0 + 3.5 * uPower ) * ( 1.0 - exp( - t * 2.6 ) ); show( uFrom.xyz + position * vec3( r, r * 0.8, r ), normal ); vUv.x = smoothstep( 0.9, 1.4, length( ( modelViewMatrix * vec4( uFrom.xyz, 1.0 ) ).xyz ) / r );',
          'float rim = 1.0 - facing(); gl_FragColor = vec4( uHue * ( rim * rim * rim * 0.9 * vUv.x + 0.02 ) * smoothstep( 3.0, 14.0, length( vV ) ) * smoothstep( 0.0, 0.12, vUv.y ) * exp( - t * 2.3 ) * ( 1.0 - smoothstep( 1.4, 2.0, t ) ), 1.0 );'))),
        // and a ring runs over the ground, with a second one behind it
        put(new Mesh(floor, look('float r = 14.0 + 7.0 * uPower; show( uFrom.xyz + position * r + vec3( 0.0, 0.14, 0.0 ), normal );',
          'float r = length( vUv - 0.5 ) * 2.0, a = 1.15 * ( 1.0 - exp( - t * 1.7 ) ), b = 1.15 * ( 1.0 - exp( - max( 0.0, t - 0.35 ) * 1.5 ) ), one = exp( - abs( r - a ) * 34.0 ) + 0.35 * step( r, a ) * exp( - ( a - r ) * 6.0 ), two = 0.7 * exp( - abs( r - b ) * 46.0 ) * step( 0.35, t ); gl_FragColor = vec4( uHue * ( one + two ) * ( 1.0 - smoothstep( 0.7, 1.0, r ) ) * ( 1.0 - smoothstep( 1.0, 2.4, t ) ) * 1.3, 1.0 );'))),
      ] };
    });
    this.spark = put(new Points(dots, d.add(new ShaderMaterial({ ...light, uniforms: { uA: this.from, uB: this.to, uRun: this.run, uTime: this.time }, fragmentShader: DOTS_FRAGMENT, vertexShader: /* glsl */`
      attribute vec4 aOwn; uniform vec3 uA, uB; uniform float uRun, uTime; varying vec3 vC; varying vec2 vLook;
      void main() {
        // in an arc over the heads to the next place, and there in circles around it until somebody comes: two small cores and a fine tail
        bool core = gl_VertexID < 2; float l = max( 0.1, distance( uA.xz, uB.xz ) ), tail = core ? 0.0 : aOwn.x, head = uRun - tail * 9.0, k = clamp( head / l, 0.0, 1.0 ), over = max( 0.0, head - l ), turn = over * 0.42 + floor( aOwn.y * 2.0 ) * 3.1416, r = 1.25 * smoothstep( 0.0, 6.0, over );
        vec3 p = mix( uA, uB, k ); p.y += 1.3 + sin( k * 3.1416 ) * min( 7.0, l * 0.12 ) + r * 0.9 * sin( over * 0.13 ); vec2 way = ( uB.xz - uA.xz ) / l; p.xz += vec2( - way.y, way.x ) * sin( head * 0.35 ) * 0.7 * sin( k * 3.1416 ) + vec2( cos( turn ), sin( turn ) ) * r; p += ( fract( aOwn.yzw * 37.0 ) - 0.5 ) * ( 0.08 + 0.5 * tail );
        vec4 mv = modelViewMatrix * vec4( p, 1.0 ); gl_Position = head > 0.0 && gl_VertexID < ${TAIL} ? projectionMatrix * mv : vec4( 0.0, 0.0, 2.0, 1.0 ); gl_PointSize = clamp( ( core ? 330.0 : mix( 130.0, 50.0, tail ) ) / max( 0.5, - mv.z ), 2.0, core ? 46.0 : 20.0 );
        vLook = vec2( 0.0 ); vC = mix( vec3( 1.9, 1.5, 0.8 ), vec3( 0.2, 0.9, 1.7 ), smoothstep( 0.0, 0.5, tail ) ) * ( 1.0 - tail ) * ( core ? 0.8 : 0.3 + 0.3 * sin( uTime * 5.0 + aOwn.z * 6.0 ) );
      }` }))));
    const cone = (n: number) => { const g = n < BEAMS ? new CylinderGeometry(7, 0.3, 150, 14, 1, true).translate(0, 75, 0) : new CylinderGeometry(3.4, 2.2, 420, 20, 1, true).translate(0, 210, 0); g.setAttribute('aN', new BufferAttribute(new Float32Array(g.attributes.position.count).fill(n), 1)); return g; };
    this.beam = put(new Mesh(d.add(whole(Array.from({ length: BEAMS + 1 }, (_, n) => cone(n)))), d.add(new ShaderMaterial({ ...light, side: DoubleSide, uniforms: { uAt: this.heart, uTime: this.time, uStrong: this.strong, uAll: this.all, uMany: this.many, uStill }, vertexShader: /* glsl */`
      attribute float aN; uniform vec3 uAt; uniform float uTime, uStill; varying float vOf; ${FACING}${FACE_GLSL}
      mat3 lean( float turn, float tilt ) { float c = cos( turn ), s = sin( turn ), a = cos( tilt ), b = sin( tilt ); return mat3( c, 0.0, - s, 0.0, 1.0, 0.0, s, 0.0, c ) * mat3( 1.0, 0.0, 0.0, 0.0, a, b, 0.0, - b, a ); }
      void main() {
        // they stand around the square and swing against each other; the one in the middle comes out of the top of what stands there
        vOf = aN; if ( aN > ${BEAMS}.0 - 0.5 ) { show( uAt + position + vec3( 0.0, min( 14.0, faceAt( uAt.xz ) * 9.5 ), 0.0 ), normal ); return; }
        float a = aN / ${BEAMS}.0 * 6.2832, t = uTime * ( 1.0 - 0.9 * uStill ); mat3 m = lean( a + 1.1 * sin( t * 0.7 + aN * 1.3 ), 0.42 * sin( t * 0.9 + aN * 2.1 ) - 0.12 ); show( uAt + vec3( cos( a ), 0.0, sin( a ) ) * 38.0 + m * position, m * normal );
      }`, fragmentShader: /* glsl */`
      uniform vec3 uAt; uniform float uStrong, uAll, uMany, uTime; varying float vOf; ${EDGE}${FACE_GLSL}
      void main() {
        // whoever stands in it still sees the square
        float f = facing(), up = 1.0 - vUv.y, n = mod( vOf, 3.0 ); bool mid = vOf > ${BEAMS}.0 - 0.5; vec3 c = mid ? mix( vec3( 1.5, 1.1, 0.5 ), vec3( 0.4, 1.0, 1.6 ), vUv.y ) : n < 1.0 ? vec3( 0.2, 0.9, 1.5 ) : n < 2.0 ? vec3( 1.5, 0.8, 0.25 ) : vec3( 1.4, 0.25, 0.8 ); float face = faceAt( uAt.xz ); if ( face > 0.5 ) c = faceHue( face, mid ? 2.0 : n );
        gl_FragColor = vec4( c * pow( max( 0.0, f ), 2.0 ) * ( mid ? uAll * up * ( 0.55 + 0.45 * smoothstep( 0.6, 1.0, fract( vUv.y * 9.0 - uTime * 0.5 ) ) ) : 0.4 * up * up * clamp( uMany - vOf, 0.0, 1.0 ) ) * uStrong * smoothstep( 4.0, 16.0, length( vV ) ), 1.0 );
      }` }))));
  }
  private readonly dots: BufferGeometry;
  quality(s: Shared): void { this.dots.setDrawRange(0, DOTS[s.q.id]); }

  /** Something is repaired here. */
  burst(at: Vector3, cat: Cat, power = 1): void { const { u } = this.bursts[this.turn++ % BURSTS]; u.uFrom.value.set(at.x, at.y, at.z, 0); u.uKind.value = CATS.indexOf(cat); u.uPower.value = power; u.uHue.value.fromArray(HUES[cat]); }
  /** A light runs from there to the next place; without one it is gone. */
  lead(from: Vector3 | null, to?: Vector3): void { if (!from || !to) { this.run.value = -1; return; } this.from.value.copy(from); this.to.value.copy(to); this.run.value = 0; }
  /** Beams over the square for so many seconds; `all`: the whole district is back. */
  shine(at: Vector3, seconds: number, all: boolean): void { this.heart.value.copy(at); this.left = seconds; if (all) this.all.value = 1; }
  /** A square that has been brought back as a whole keeps some of its beams, and more of them with every round. */
  keep(at: Vector3, rounds: number): void {
    // whoever has come to another one does not find the beams of the last
    if (this.heart.value.distanceTo(at) > 300) { this.left = this.strong.value = this.all.value = this.many.value = 0; this.heart.value.copy(at); }
    this.stays = rounds; if (rounds) this.heart.value.copy(at);
  }
  /** `first`: the first pictures have all of it, so that nothing has to be compiled in the moment in which it happens. */
  update(dt: number, first: boolean): void {
    const { run, strong, left, stays } = this, rest = stays ? Math.min(0.6, 0.2 + 0.08 * stays) : 0; this.time.value += dt; if (run.value >= 0) run.value += dt * RUNS;
    this.left = Math.max(0, left - dt); strong.value += Math.max(-dt * 0.4, Math.min(dt * 1.2, (left > 0 ? 1 : rest) - strong.value)); if (!strong.value) this.all.value = 0; else if (stays) this.all.value = 1;
    const many = left > 0 ? BEAMS : Math.min(BEAMS, stays * 2); this.many.value += Math.max(-dt * 2, Math.min(dt * 12, many - this.many.value));
    for (const { u: { uFrom: { value: at } }, parts } of this.bursts) { at.w += dt; const on = first || (!this.hidden && at.w < LASTS); parts.forEach((p, i) => { p.visible = on && (first || !i || at.w < 3.7); }); }
    this.spark.visible = first || (!this.hidden && run.value >= 0); this.beam.visible = first || (!this.hidden && strong.value > 0);
  }
  off(): void { for (const m of this.meshes) m.visible = false; }
  dispose(): void { for (const m of this.meshes) m.removeFromParent(); this.d.dispose(); }
}
