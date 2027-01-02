import { AdditiveBlending, BoxGeometry, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector3 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { defaultPost } from '@/game/rendering/PostPipeline';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { assetUrl } from '@/services/assetUrl';
import { jetLook, piece } from './RocketLook';
import { RELIEF } from './VoteLook';

/** Seconds of the flight, and when the world of cubes turns into the real one on the way to Berlin. The way back is the same film from its end. */
export const FLIGHT = { length: 13, from: 2.4, to: 7.4 } as const;
/** 0: all of it is made of cubes, 1: nothing is. */
export function realness(t: number, home: boolean): number { const u = home ? FLIGHT.length - t : t, k = Math.min(1, Math.max(0, (u - FLIGHT.from) / (FLIGHT.to - FLIGHT.from))); return k * k * (3 - 2 * k); }
/** Metres of both rockets here, so that one can turn into the other. */
const HIGH = 32;

const HASH = /* glsl */`
float hash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fbm( vec2 p ) { float a = 0.5, s = 0.0; for ( int i = 0; i < 5; i++ ) { s += a * noise( p ); p = p * 2.03 + 17.1; a *= 0.5; } return s; }`;
/** The sky and the ground far below, once of cubes and once as it is over Berlin. */
const BACK = /* glsl */`
uniform float uTime, uReal; uniform vec3 uEye, uX, uY, uZ; uniform vec2 uLens; varying vec2 vQ;
${HASH}
const float DOWN = 820.0;
vec3 cubes( vec3 d ) {
  vec3 c = mix( vec3( 0.16, 0.38, 0.72 ), vec3( 0.03, 0.055, 0.2 ), floor( clamp( d.y * 1.5 + 0.3, 0.0, 1.0 ) * 9.0 ) / 9.0 );
  vec2 cell = floor( vec2( atan( d.x, d.z ), d.y ) * 74.0 ); c += step( 0.988, hash( cell ) ) * vec3( 0.95, 0.97, 1.0 ) * ( 0.5 + 0.5 * hash( cell + 3.0 ) ) * smoothstep( -0.05, 0.25, d.y );
  if ( d.y < -0.012 ) {
    float t = - DOWN / d.y; vec2 p = d.xz * t + vec2( 0.0, uTime * 34.0 ), b = floor( p / 15.0 ), q = fract( p / 15.0 ); float h = fbm( b * 0.05 + 3.7 ), e = fbm( ( b + vec2( 1.0, 1.0 ) ) * 0.05 + 3.7 );
    vec3 g = h < 0.44 ? vec3( 0.07, 0.3, 0.62 ) : h < 0.475 ? vec3( 0.84, 0.76, 0.45 ) : h < 0.6 ? vec3( 0.24, 0.55, 0.16 ) : h < 0.68 ? vec3( 0.42, 0.42, 0.45 ) : vec3( 0.92, 0.95, 1.0 );
    g *= 0.82 + 0.26 * hash( b ) + clamp( ( h - e ) * 5.0, -0.25, 0.25 ); g *= 0.86 + 0.14 * step( 0.07, min( q.x, q.y ) );
    vec2 w = floor( ( d.xz * t * 0.62 + vec2( 0.0, uTime * 52.0 ) ) / 46.0 ); g = mix( g, vec3( 0.97, 0.985, 1.0 ), 0.9 * step( 0.6, fbm( w * 0.21 ) ) );
    c = mix( g, c, smoothstep( 1400.0, 9000.0, t ) );
  }
  return c;
}
vec3 berlin( vec3 d ) {
  float up = d.y; vec3 c = mix( vec3( 0.075, 0.03, 0.13 ), vec3( 0.006, 0.008, 0.03 ), smoothstep( -0.02, 0.4, up ) ); c += vec3( 1.0, 0.3, 0.5 ) * 0.11 * exp( - abs( up + 0.01 ) * 22.0 ) + vec3( 0.1, 0.55, 1.0 ) * 0.12 * exp( - abs( up - 0.03 ) * 45.0 );
  vec2 s = d.xz / ( 0.22 + max( 0.0, up ) ); float curtain = fbm( s * vec2( 1.5, 0.5 ) + vec2( uTime * 0.03, 4.0 ) ), ribs = 0.6 + 0.4 * noise( s * 9.0 + uTime * 0.2 ); c += mix( vec3( 0.03, 0.75, 0.6 ), vec3( 0.6, 0.12, 0.9 ), smoothstep( 0.45, 0.7, curtain ) ) * pow( max( 0.0, curtain - 0.42 ), 1.5 ) * 2.2 * ribs * smoothstep( 0.04, 0.2, up ) * ( 1.0 - smoothstep( 0.3, 0.9, up ) );
  vec2 k = d.xz / ( 1.0 + abs( up ) ) * 210.0, i = floor( k ); c += step( 0.984, hash( i ) ) * ( 1.0 - smoothstep( 0.0, 0.4, length( fract( k ) - 0.5 ) ) ) * ( 0.6 + 0.4 * sin( uTime * 2.0 + hash( i + 9.0 ) * 40.0 ) ) * smoothstep( 0.02, 0.3, up ) * 0.9;
  if ( up < -0.006 ) {
    float t = - DOWN / up; vec2 p = d.xz * t + vec2( 0.0, uTime * 34.0 ); float wide = max( fwidth( p.x ), fwidth( p.y ) ), blur = smoothstep( 6.0, 42.0, wide );
    // every district has streets of its own direction, bent a little; between them lie parks, lakes and the river
    vec2 cell = floor( p / 620.0 + 0.35 * vec2( noise( p * 0.004 ), noise( p.yx * 0.004 + 7.0 ) ) ); float a = hash( cell ) * 1.5, ca = cos( a ), sa = sin( a ); vec2 q = mat2( ca, sa, - sa, ca ) * ( p + 46.0 * vec2( noise( p * 0.007 + 3.0 ), noise( p * 0.007 + 11.0 ) ) );
    float thick = smoothstep( 0.36, 0.62, fbm( p * 0.0016 + 2.0 ) + 0.1 ), lit = 0.35 + 0.65 * hash( floor( q / 74.0 ) ), bend = p.x * 0.5 + 220.0 * sin( p.y * 0.0021 ) + 70.0 * sin( p.y * 0.0071 ) - 60.0, river = ( 1.0 - smoothstep( 20.0, 34.0, abs( bend ) ) );
    vec2 big = abs( fract( q / 310.0 ) - 0.5 ) * 310.0, small = abs( fract( q / vec2( 74.0, 52.0 ) ) - 0.5 ) * vec2( 74.0, 52.0 ); float main = exp( - ( 155.0 - max( big.x, big.y ) ) / ( 3.5 + wide * 0.45 ) ), lane = exp( - min( 37.0 - small.x, 26.0 - small.y ) / ( 1.6 + wide * 0.4 ) );
    float beads = 0.45 + 0.55 * step( 0.5, hash( floor( q / 6.0 ) ) ), window = step( 0.8, hash( floor( q / 5.0 ) ) ) * ( 1.0 - smoothstep( 2.5, 9.0, wide ) ), hue = hash( floor( q / 74.0 ) + 31.0 );
    vec3 neon = hue < 0.12 ? vec3( 0.1, 0.75, 1.0 ) : hue < 0.24 ? vec3( 1.0, 0.2, 0.65 ) : vec3( 1.0, 0.66, 0.34 ), g = vec3( 0.006, 0.009, 0.022 ) + thick * ( vec3( 1.0, 0.6, 0.28 ) * main * ( 0.9 - 0.45 * blur ) + neon * lane * beads * lit * ( 0.34 - 0.2 * blur ) + mix( vec3( 1.0, 0.8, 0.5 ), neon, 0.5 ) * window * 0.5 * lit + neon * 0.05 * lit );
    // a few squares and towers that shine brighter than the rest
    vec2 spot = floor( p / 240.0 ), off = ( fract( p / 240.0 ) - 0.25 - 0.5 * vec2( hash( spot ), hash( spot + 5.0 ) ) ) * 240.0; g += step( 0.72, hash( spot + 2.0 ) ) * thick * mix( vec3( 0.2, 0.8, 1.0 ), vec3( 1.0, 0.3, 0.7 ), step( 0.5, hash( spot + 8.0 ) ) ) * 0.8 * exp( - dot( off, off ) / 420.0 );
    g = mix( g, vec3( 0.012, 0.04, 0.085 ) + vec3( 0.15, 0.5, 0.8 ) * 0.1 * noise( p * 0.06 + uTime ), river ); g += vec3( 1.0, 0.7, 0.4 ) * 0.5 * ( 1.0 - smoothstep( 1.0, 7.0, abs( abs( bend ) - 38.0 ) ) ) * beads * ( 1.0 - blur );
    float cloud = smoothstep( 0.5, 0.8, fbm( ( d.xz * t * 0.7 + vec2( 0.0, uTime * 48.0 ) ) * 0.0035 ) ); g = mix( g, vec3( 0.05, 0.045, 0.1 ) + g * 0.4, cloud * 0.8 );
    c = mix( g, c, smoothstep( 1800.0, 12000.0, t ) );
  }
  return c;
}
void main() {
  vec3 d = normalize( uX * vQ.x * uLens.x + uY * vQ.y * uLens.y - uZ ); vec2 b = floor( vQ * vec2( uLens.x / uLens.y, 1.0 ) * 15.0 ); float far = length( b / 15.0 ) * 0.5 + 0.22 * hash( b ), front = uReal * 1.75 - 0.12, k = step( far, front ), rim = ( 1.0 - smoothstep( 0.0, 0.13, abs( far - front ) ) ) * step( 0.001, uReal ) * step( uReal, 0.999 );
  vec3 c; if ( k > 0.5 ) c = berlin( d ); else { c = cubes( d ); } c += mix( vec3( 0.1, 0.8, 1.0 ), vec3( 1.0, 0.25, 0.8 ), hash( b + 5.0 ) ) * rim * 0.55;
  gl_FragColor = vec4( c, 1.0 );
}`;
/** From below to the top one place after the other turns. It is 0 before and 1 after it. */
const TURN = /* glsl */`float turned( float high, float odd ) { return clamp( ( uReal * 1.24 - 0.78 * high - 0.2 * odd ) / 0.24, 0.0, 1.0 ); }`;
/** What falls on a rocket here: the moon, the city below or the day over the islands, and the fire. */
const LIT = /* glsl */`
vec3 lit( vec3 skin, float metal, float rough, vec3 n, vec3 to, float y ) {
  vec3 moon = normalize( vec3( -0.5, 0.55, 0.65 ) ), side = normalize( vec3( 0.9, 0.1, -0.35 ) ), r = reflect( - to, n ), f0 = mix( vec3( 0.04 ), skin, metal ), paint = skin * ( 1.0 - 0.8 * metal ), key = mix( vec3( 1.5, 1.42, 1.25 ), vec3( 0.95, 1.0, 1.25 ), uReal ), rim = mix( vec3( 0.25, 0.4, 0.7 ), vec3( 1.5, 0.22, 0.85 ), uReal ), low = mix( vec3( 0.3, 0.42, 0.5 ), vec3( 0.42, 0.2, 0.26 ), uReal ), high = mix( vec3( 0.34, 0.44, 0.66 ), vec3( 0.07, 0.09, 0.2 ), uReal );
  vec3 c = paint * ( key * max( 0.0, dot( n, moon ) ) + rim * max( 0.0, dot( n, side ) ) + mix( low, high, 0.5 + 0.5 * n.y ) ); float sharp = mix( 220.0, 10.0, rough ), edge = pow( max( 0.0, 1.0 - max( 0.0, dot( n, to ) ) ), 4.0 );
  c += ( f0 + ( 1.0 - f0 ) * edge * ( 1.0 - rough ) ) * ( mix( low, high, 0.5 + 0.5 * r.y ) * 1.2 + key * pow( max( 0.001, dot( r, moon ) ), sharp ) * ( 1.0 + sharp * 0.03 ) + rim * pow( max( 0.001, dot( r, side ) ), sharp ) * ( 1.0 + sharp * 0.02 ) );
  return c + paint * vec3( 1.0, 0.5, 0.18 ) * 1.5 * exp( - max( 0.0, y ) * 0.2 ) * ( 0.9 + 0.1 * sin( uTime * 40.0 ) );
}`;

/** The rocket on its way between PixelMine and Berlin: in the middle the cubes become a real one, and the sky and the ground with them. */
export class FlightView {
  private readonly d = new Disposer(); private readonly scene = new Scene(); private readonly cam = new PerspectiveCamera(46, 1, 0.5, 400); private readonly ship = new Group(); private readonly post = { ...defaultPost(), vignette: 0.5, bloom: 0.75, grain: 0.02 };
  private readonly time = { value: 0 }; private readonly real = { value: 0 }; private readonly fire = { uFire: { value: 0.5 } }; private readonly eye = { uEye: { value: new Vector3() }, uX: { value: new Vector3() }, uY: { value: new Vector3() }, uZ: { value: new Vector3() }, uLens: { value: { x: 1, y: 1 } } }; private jets: Mesh[] = [];
  private constructor(private readonly gr: GameRenderer, private readonly home: boolean, private readonly calm: boolean) {
    const back = new Mesh(this.d.add(new PlaneGeometry(2, 2)), this.d.add(new ShaderMaterial({ uniforms: { uTime: this.time, uReal: this.real, ...this.eye }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = vec4( position.xy, 1.0, 1.0 ); }', fragmentShader: BACK })));
    back.frustumCulled = false; back.renderOrder = -10; this.scene.add(back, this.ship);
  }
  /** `home`: away from Berlin. */
  static async open(gr: GameRenderer, home: boolean, calm: boolean): Promise<FlightView> {
    const v = new FlightView(gr, home, calm);
    try {
      const [real, plan] = await Promise.all([piece(v.d, 'rocket'), fetch(assetUrl('assets/rocket/pixel.json')).then((r) => { if (!r.ok) throw new Error(`pixel.json ${r.status}`); return r.json() as Promise<{ high: number; colours: number[][]; cubes: string }>; })]);
      v.build(real.shape, real.maps!, plan); v.update(0); await gr.prepare(v.scene, v.cam); return v;
    } catch (e) { v.dispose(); throw e; }
  }
  private build(shape: Mesh['geometry'], [colour, slope, more]: NonNullable<Awaited<ReturnType<typeof piece>>['maps']>, plan: { high: number; colours: number[][]; cubes: string }) {
    const { d, ship } = this, base = { uTime: this.time, uReal: this.real }, k = HIGH / plan.high, bytes = Uint8Array.from(atob(plan.cubes), (c) => c.charCodeAt(0)), n = bytes.length / 4, at = new Float32Array(n * 4), tint = new Float32Array(n * 4);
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
    const true_ = new Mesh(shape, d.add(new ShaderMaterial({ uniforms: { ...base, tColour: { value: colour }, tSlope: { value: slope }, tMore: { value: more } }, side: DoubleSide,
      vertexShader: 'varying vec3 vN, vP, vTo, vSpot; varying vec2 vUv; void main() { vUv = uv; vP = position; vec4 w = modelMatrix * vec4( position, 1.0 ); vSpot = w.xyz; vN = mat3( modelMatrix ) * normal; vTo = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */`uniform float uTime, uReal; uniform sampler2D tColour, tSlope, tMore; varying vec3 vN, vP, vTo, vSpot; varying vec2 vUv; ${RELIEF} ${TURN} ${LIT} ${HASH}
        void main() {
          // it appears in cubes as large as those that fly away
          vec3 b = floor( vP * 3.8 ); float t = turned( clamp( vP.y / 32.0, 0.0, 1.0 ), hash( b.xz + b.y * 7.3 ) ); if ( t < 0.42 ) discard;
          vec3 skin = texture2D( tColour, vUv ).rgb * 0.8, orm = texture2D( tMore, vUv ).rgb, n = normalize( vN ), to = normalize( vTo ); if ( dot( n, to ) < -0.2 ) n = - n; n = normalize( mix( n, relief( n, texture2D( tSlope, vUv ).rg * 2.0 - 1.0 ), 0.8 ) );
          float a = atan( vP.z, vP.x ) * 2.5465, near = 1.0 - smoothstep( 0.01, 0.06, fwidth( vP.y ) ); vec2 q = vec2( fract( a ), fract( vP.y / 1.6 ) ), e = min( q, 1.0 - q ) * vec2( 0.7, 1.6 ); skin *= ( 1.0 - 0.45 * ( 1.0 - smoothstep( 0.006, 0.02, min( e.x, e.y ) ) ) * near ) * mix( 0.5, 1.0, smoothstep( 0.5, 6.0, vP.y ) );
          vec3 c = lit( skin, orm.b, clamp( orm.g, 0.15, 1.0 ), n, to, vP.y ); c += vec3( 0.1, 0.8, 1.0 ) * ( ( 1.0 - smoothstep( 0.0, 0.06, abs( vP.y - 24.4 ) ) ) + ( 1.0 - smoothstep( 0.0, 0.06, abs( vP.y - 19.2 ) ) ) ) * 1.6 + vec3( 0.2, 0.85, 1.0 ) * 2.5 * ( 1.0 - smoothstep( 0.42, 0.75, t ) ); gl_FragColor = vec4( c, 1.0 );
        }`,
    }))); true_.rotation.y = Math.PI / 4; ship.add(cubes, true_);
    // the fire: cubes on one side, a jet with knots of light on the other
    const jet = jetLook(d, this.time, this.fire), cone = d.add(new CylinderGeometry(1.15, 0.3, 1, 24, 12, true).translate(0, -0.5, 0));
    for (const [x, z] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) { const m = new Mesh(cone, jet), s = x || z ? 0.8 : 1; m.position.set(x, 0.5, z); m.scale.set(s, 1, s); true_.add(m); this.jets.push(m); }
    const many = 130, seed = new Float32Array(many * 4); for (let i = 0; i < many; i++) seed.set([(i * 0.618) % 1, (i * 0.377) % 1, (i * 0.743) % 1, i % 3], i * 4); const unit = new BoxGeometry(1, 1, 1), f = d.add(new InstancedBufferGeometry()); f.index = unit.index; f.setAttribute('position', unit.attributes.position); f.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4)); f.instanceCount = many; unit.dispose();
    const blaze = new Mesh(f, d.add(new ShaderMaterial({ uniforms: base, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */`attribute vec4 aSeed; uniform float uTime, uReal; varying float vAge; void main() { float age = fract( aSeed.x + uTime * 1.6 ), s = ( 1.5 - 1.2 * age ) * ( 1.0 - smoothstep( 0.0, 0.3, uReal ) ); vAge = age; vec3 at = vec3( aSeed.w < 0.5 ? 0.0 : aSeed.w < 1.5 ? 3.2 : -3.2, 0.4 - age * 15.0, aSeed.w < 0.5 ? 1.3 : -1.0 ); at.xz += ( aSeed.yz - 0.5 ) * ( 1.0 + 3.2 * age ); gl_Position = projectionMatrix * modelViewMatrix * vec4( at + position * s, 1.0 ); }`,
      fragmentShader: 'varying float vAge; void main() { gl_FragColor = vec4( mix( mix( vec3( 1.0, 0.86, 0.5 ), vec3( 1.0, 0.42, 0.08 ), min( 1.0, vAge * 2.0 ) ), vec3( 0.25, 0.08, 0.1 ), max( 0.0, vAge * 2.0 - 1.0 ) ) * 0.34, 1.0 ); }' }))); blaze.frustumCulled = false; ship.add(blaze);
    // what one passes: cubes of cloud, then threads of light
    const dust = 240, far = new Float32Array(dust * 4), rod = new BoxGeometry(1, 1, 1), h = d.add(new InstancedBufferGeometry()); for (let i = 0; i < dust; i++) { const a = i * 2.399, r = 13 + 52 * ((i * 0.618) % 1); far.set([Math.cos(a) * r, (i * 0.381) % 1, Math.sin(a) * r, (i * 0.747) % 1], i * 4); } h.index = rod.index; h.setAttribute('position', rod.attributes.position); h.setAttribute('aSeed', new InstancedBufferAttribute(far, 4)); h.instanceCount = dust; rod.dispose();
    const pass = new Mesh(h, d.add(new ShaderMaterial({ uniforms: base, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */`attribute vec4 aSeed; uniform float uTime, uReal; varying vec3 vC; void main() { float y = 70.0 - 150.0 * fract( aSeed.y + uTime * ( 0.5 + 0.4 * aSeed.w ) ); vec3 s = mix( vec3( 0.34 ), vec3( 0.035, 5.5, 0.035 ), uReal ); vC = mix( vec3( 0.5, 0.6, 0.75 ), aSeed.w < 0.5 ? vec3( 0.15, 0.75, 1.0 ) : vec3( 1.0, 0.3, 0.75 ), uReal ) * ( 1.0 - smoothstep( 40.0, 80.0, abs( y ) ) ); gl_Position = projectionMatrix * modelViewMatrix * vec4( vec3( aSeed.x, y, aSeed.z ) + position * s, 1.0 ); }`,
      fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4( vC * 0.55, 1.0 ); }' }))); pass.frustumCulled = false; ship.add(pass);
  }
  /** Shows it `t` seconds after its beginning. */
  update(t: number): void {
    const { cam, ship, home, calm, eye } = this, u = home ? FLIGHT.length - t : t, k = Math.min(1, Math.max(0, t / FLIGHT.length)), r = realness(t, home), mid = Math.sin(Math.min(1, Math.max(0, (u - 1) / 8.5)) * Math.PI);
    this.time.value = t; this.real.value = r; const shake = calm ? 0 : 0.05 + 0.3 * r * (1 - r);
    ship.rotation.set(0.16, 0.5 + t * 0.07, -0.5 + 0.1 * Math.sin(t * 0.4)); ship.position.set(Math.sin(t * 31) * shake * 0.3, -13 + Math.sin(t * 0.9) * 0.7, Math.cos(t * 37) * shake * 0.3); for (const j of this.jets) j.scale.y = (21 + 2 * Math.sin(t * 21)) * r + 0.01;
    const tall = this.gr.aspect < 1, turn = (home ? 0.55 : -0.5) + (home ? -1 : 1) * 1.25 * k, away = (62 - 16 * mid) * (tall ? 1.5 : 1); cam.fov = 46; cam.aspect = this.gr.aspect; cam.position.set(Math.sin(turn) * away, 9 + 12 * Math.cos(k * 2.6), Math.cos(turn) * away); cam.lookAt(2.5, 1, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    cam.matrixWorld.extractBasis(eye.uX.value, eye.uY.value, eye.uZ.value); const half = Math.tan((cam.fov * Math.PI) / 360); eye.uLens.value.x = half * cam.aspect; eye.uLens.value.y = half;
    // white at both ends: there the other picture takes over
    const white = calm ? 0 : Math.max(0, 1 - t / 0.9, 1 - (FLIGHT.length - t) / 0.7) ** 2; this.post.flash.setRGB(white * 0.8, white * 0.95, white); this.post.fade = calm ? Math.max(0, 1 - t / 0.6, 1 - (FLIGHT.length - t) / 0.6) : 0; this.post.aberration = calm ? 0 : 0.05 * r * (1 - r); this.post.radial = calm ? 0 : 0.12 * r * (1 - r);
  }
  draw(): void { const { gr } = this; gr.beginFrame(this.scene); gr.render(this.scene, this.cam, this.post, this.time.value); }
  dispose(): void { this.d.dispose(); this.scene.clear(); }
}
