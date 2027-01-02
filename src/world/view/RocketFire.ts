import { AdditiveBlending, CircleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, type IUniform, Mesh, type Object3D, PlaneGeometry, ShaderMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';

const NOISE = /* glsl */`
float hash3( vec3 p ) { p = fract( p * 0.3183 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float puff( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( hash3( i ), hash3( i + vec3( 1, 0, 0 ) ), f.x ), mix( hash3( i + vec3( 0, 1, 0 ) ), hash3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( hash3( i + vec3( 0, 0, 1 ) ), hash3( i + vec3( 1, 0, 1 ) ), f.x ), mix( hash3( i + vec3( 0, 1, 1 ) ), hash3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
float turmoil( vec3 p ) { return puff( p ) * 0.55 + puff( p * 2.1 + 3.0 ) * 0.28 + puff( p * 4.3 + 9.0 ) * 0.17; }
/** From white over yellow and orange to a red that turns to the pink of the city. */
vec3 blaze( float h ) { return h > 0.66 ? mix( vec3( 1.0, 0.72, 0.3 ), vec3( 1.0, 0.96, 0.9 ), ( h - 0.66 ) / 0.34 ) : h > 0.33 ? mix( vec3( 1.0, 0.3, 0.05 ), vec3( 1.0, 0.72, 0.3 ), ( h - 0.33 ) / 0.33 ) : vec3( 1.0, 0.12, 0.16 ) * h * 3.0; }`;

/** The middles of the five engines under the rocket, and how wide each of them is. */
export const ENGINES: readonly (readonly [x: number, z: number, wide: number])[] = [[0, 0, 1.3], [3.27, 0, 1], [-3.27, 0, 1], [0, 3.27, 1], [0, -3.27, 1]];
/** The jets: a hard core with its shock diamonds and a mantle of flames around it. `uFire`: how strong, `long` is set by whoever moves them. */
export function jets(d: Disposer, to: Object3D, time: IUniform<number>, fire: IUniform<number>): Mesh[] {
  const look = (core: boolean) => d.add(new ShaderMaterial({ uniforms: { uTime: time, uFire: fire }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: 'varying vec3 vP, vN, vTo; void main() { vP = position; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vTo = - p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: /* glsl */`uniform float uTime, uFire; varying vec3 vP, vN, vTo; ${NOISE}
      void main() {
        float k = - vP.y, a = atan( vP.z, vP.x ), face = abs( dot( normalize( vN ), normalize( vTo ) ) ); vec3 c;
        ${core ? `float beat = abs( fract( k * 7.0 - 0.15 ) - 0.5 ) * 2.0, knot = pow( max( 0.0, 1.0 - beat ), 2.5 ) * ( 1.0 - k ); c = mix( vec3( 0.35, 0.6, 1.0 ), vec3( 1.0, 0.95, 0.85 ), knot ) * ( 0.5 + 2.4 * knot ) * pow( max( 0.0, 1.0 - k ), 0.9 ) * smoothstep( 0.1, 0.7, face ) * ( 0.92 + 0.08 * sin( uTime * 60.0 ) );`
      : `float t = turmoil( vec3( cos( a ) * 2.2, k * 7.0 - uTime * 9.0, sin( a ) * 2.2 ) ), heat = clamp( ( 1.15 - k ) * ( 0.45 + 0.9 * t ) * smoothstep( 0.0, 0.55, face ), 0.0, 1.0 ); heat *= smoothstep( 1.0, 0.72, k ); c = blaze( heat ) * heat * 0.95;`}
        gl_FragColor = vec4( c * uFire, 1.0 );
      }`.replace('smoothstep( 1.0, 0.72, k )', '( 1.0 - smoothstep( 0.72, 1.0, k ) )') }));
  const inner = look(true), outer = look(false), thin = d.add(new CylinderGeometry(0.62, 0.16, 1, 20, 14, true).translate(0, -0.5, 0)), wide = d.add(new CylinderGeometry(0.78, 1.5, 1, 28, 14, true).translate(0, -0.5, 0));
  return ENGINES.flatMap(([x, z, s]) => [thin, wide].map((g, i) => { const m = new Mesh(g, i ? outer : inner); m.position.set(x, 0.25, z); m.scale.set(s, 1, s); m.userData.share = i ? 1 : 0.62; m.visible = false; m.renderOrder = 4; to.add(m); return m; }));
}

/** What the fire does to the place: it rolls over the stand and lights the meadow, smoke piles up around it, sparks fly, and a ring of dust runs away. */
export class Blast {
  readonly group = new Group(); private readonly t = { value: -1 }; private readonly low = { value: 1 }; private readonly show = { value: 0 }; private readonly meshes: Mesh[] = []; private readonly rays = new Group();
  constructor(private readonly d: Disposer, fine: boolean, time: IUniform<number>, fire: IUniform<number>, top: number) {
    const u = { uT: this.t, uTime: time, uFire: fire, uLow: this.low, uShow: this.show }, flat = (r: number, y: number, body: string) => this.add(new Mesh(d.add(new CircleGeometry(r, 64).rotateX(-Math.PI / 2)), d.add(new ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: /* glsl */`uniform float uT, uTime, uFire, uLow, uShow; varying vec2 vP; ${NOISE} void main() { float r = length( vP ), a = atan( vP.y, vP.x ); vec3 c; ${body} gl_FragColor = vec4( c, 1.0 ); }` }))), y);
    // light on the meadow, and the ring that runs out into it
    flat(95, 0.16, `float flick = 0.86 + 0.14 * sin( uTime * 37.0 ) * sin( uTime * 23.0 ), k = 1.0 - smoothstep( 8.0, 95.0, r ), ring = exp( - pow( ( r - 13.0 - 34.0 * uT ) / 3.5, 2.0 ) ) * ( 1.0 - smoothstep( 0.6, 2.3, uT ) ) * step( 0.0, uT ); c = vec3( 1.0, 0.36, 0.1 ) * k * k * uFire * uLow * 0.55 * flick * ( 0.7 + 0.5 * puff( vec3( vP * 0.5, 2.0 ) ) ) + vec3( 0.5, 0.75, 1.0 ) * ring * 0.5; c += mix( vec3( 0.05, 0.6, 1.0 ), vec3( 1.0, 0.1, 0.6 ), 0.5 + 0.5 * sin( r * 0.3 - uTime * 3.0 ) ) * uShow * 0.12 * k * pow( max( 0.0, 0.5 + 0.5 * sin( r * 0.9 - uTime * 7.0 ) ), 6.0 );`);
    // flames that roll over deck and stand
    for (const [y, r] of [[top + 4.42, 11], [top + 0.06, 17]] as const) flat(r, y, `float n = turmoil( vec3( cos( a ) * 3.0, r * 0.45 - uTime * 7.0, sin( a ) * 3.0 ) ), heat = clamp( ( 1.0 - r / ${r.toFixed(1)} ) * 1.5 * ( 0.25 + 1.3 * n ), 0.0, 1.0 ) * uFire * uLow; c = blaze( heat * 0.85 ) * heat * 0.8;`);
    this.smoke(fine ? 260 : 90, u, top); this.sparks(fine ? 260 : 90, u, top);
    // beams of the light show
    this.rays.position.set(4, top, 0); this.group.add(this.rays); const beam = d.add(new ConeGeometry(1.9, 95, 16, 1, true).rotateX(Math.PI).translate(0, 47.5, 0)), hues = ['1.0, 0.1, 0.15', '1.0, 0.62, 0.05', '0.05, 0.7, 1.0', '1.0, 0.15, 0.65'];
    for (let i = 0; i < 12; i++) { const m = new Mesh(beam, d.add(new ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, vertexShader: 'varying float vY; varying vec3 vN, vTo; void main() { vY = position.y / 95.0; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vTo = - p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: `uniform float uShow; varying float vY; varying vec3 vN, vTo; void main() { float f = pow( abs( dot( normalize( vN ), normalize( vTo ) ) ), 2.0 ); gl_FragColor = vec4( vec3( ${hues[i % 4]} ) * f * pow( max( 0.0, 1.0 - vY ), 1.5 ) * uShow * 0.26, 1.0 ); }` }))), a = (i / 12) * Math.PI * 2; m.position.set(Math.cos(a) * 15.5, -1, Math.sin(a) * 15.5); m.userData.a = a; m.renderOrder = 3; m.frustumCulled = false; this.rays.add(m); }
    this.group.visible = false;
  }
  private add(m: Mesh, y = 0): Mesh { m.position.y = y; m.renderOrder = 3; m.frustumCulled = false; this.meshes.push(m); this.group.add(m); return m; }
  private many(n: number): InstancedBufferGeometry {
    const g = this.d.add(new InstancedBufferGeometry()), q = new PlaneGeometry(1, 1), seed = new Float32Array(n * 4); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    for (let i = 0; i < n; i++) seed.set([(i * 0.618) % 1, (i * 0.381) % 1, (i * 0.747) % 1, i / n], i * 4); g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4)); g.instanceCount = n; q.dispose(); return g;
  }
  private smoke(n: number, uniforms: Record<string, IUniform>, top: number) {
    const m = this.add(new Mesh(this.many(n), this.d.add(new ShaderMaterial({ uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`attribute vec4 aSeed; uniform float uT; varying vec2 vQ; varying vec3 vAt; varying float vAge, vOdd, vTurn, vNear;
        void main() {
          float age = uT - aSeed.w * 6.5, a = aSeed.x * 6.2832, k = 1.0 - exp( - max( 0.0, age ) * 0.85 ); vAge = age; vQ = uv * 2.0 - 1.0; vOdd = aSeed.y; float out1 = 5.0 + ( 20.0 + 26.0 * aSeed.y ) * k;
          vec3 p = vec3( cos( a ) * out1 + 4.0 * k, 0.0, sin( a ) * out1 ); p.y = mix( 3.0, -${top.toFixed(1)} + 2.0, smoothstep( 14.0, 20.0, out1 ) ) + 2.0 * k + max( 0.0, age ) * ( 0.25 + 1.7 * aSeed.z * aSeed.z ); vAt = p; float s = age < 0.0 || age > 10.0 ? 0.0 : 4.0 + 11.0 * k; vTurn = a + age * 0.25 * ( aSeed.z - 0.5 );
          vec4 e = modelViewMatrix * vec4( p, 1.0 ); vNear = smoothstep( 9.0, 26.0, - e.z ); e.xy += position.xy * s; gl_Position = projectionMatrix * e; }`,
      fragmentShader: /* glsl */`uniform float uFire, uLow, uTime, uShow; varying vec2 vQ; varying vec3 vAt; varying float vAge, vOdd, vTurn, vNear; ${NOISE}
        void main() {
          float r = length( vQ ); if ( r > 1.0 ) discard; float c = cos( vTurn ), s = sin( vTurn ); vec2 q = mat2( c, s, - s, c ) * vQ; float n = turmoil( vec3( q * 2.1 + vOdd * 31.0, vAge * 0.35 ) ), a = smoothstep( 0.1, 0.62, ( 1.0 - r ) * 1.05 + n - 0.5 ) * 0.62 * smoothstep( 0.0, 0.3, vAge ) * ( 1.0 - smoothstep( 4.5, 10.0, vAge ) ) * vNear; // what floats into the camera would hide the whole picture
          if ( a < 0.005 ) discard;
          // it is a ball: bright where it looks to the fire, and lit by the city from both sides
          vec2 g = vQ + ( n - 0.5 ) * 1.4; float up = 0.5 + 0.5 * g.y, near = exp( - length( vAt.xz ) * 0.055 - max( 0.0, vAt.y ) * 0.05 );
          vec3 body = mix( vec3( 0.045, 0.045, 0.075 ), vec3( 0.2, 0.2, 0.28 ), up ) * ( 0.65 + 0.7 * n ) + vec3( 0.3, 0.04, 0.2 ) * max( 0.0, g.x ) * 0.35 + vec3( 0.02, 0.2, 0.34 ) * max( 0.0, - g.x ) * 0.35;
          body += blaze( clamp( near * 1.5 * ( 1.25 - up ) * ( 0.5 + n ), 0.0, 0.95 ) ) * uFire * uLow * near * 2.3; gl_FragColor = vec4( body, a ); }` }))), top); m.renderOrder = 2;
  }
  private sparks(n: number, uniforms: Record<string, IUniform>, top: number) {
    this.add(new Mesh(this.many(n), this.d.add(new ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */`attribute vec4 aSeed; uniform float uT, uFire, uLow; varying vec2 vQ; varying float vK;
        vec3 way( float t ) { float a = aSeed.x * 6.2832, v = 7.0 + 15.0 * aSeed.y; return vec3( cos( a ) * ( 3.0 + v * t ), 4.6 + ( 5.0 + 15.0 * aSeed.z ) * t - 8.0 * t * t, sin( a ) * ( 3.0 + v * t ) ); }
        void main() { float life = 0.9 + 1.2 * aSeed.z, t = fract( uT / life + aSeed.w * 7.0 ) * life; vK = ( 1.0 - t / life ) * uFire * uLow * step( 0.0, uT ); vQ = uv * 2.0 - 1.0; vec3 p = way( t ); vec4 e = modelViewMatrix * vec4( p, 1.0 ), f = modelViewMatrix * vec4( way( t + 0.035 ), 1.0 ); vec2 l = f.xy - e.xy, w = normalize( vec2( - l.y, l.x ) + 1e-5 ); e.xy += l * ( position.y + 0.5 ) + w * position.x * 0.14; if ( p.y < -${top.toFixed(1)} ) e.z = 1.0; gl_Position = projectionMatrix * e; }`,
      fragmentShader: 'varying vec2 vQ; varying float vK; void main() { float k = ( 1.0 - abs( vQ.x ) ) * ( 1.0 - vQ.y * vQ.y ); gl_FragColor = vec4( mix( vec3( 1.0, 0.25, 0.1 ), vec3( 1.0, 0.85, 0.5 ), vK ) * k * vK * 2.6, 1.0 ); }' }))), top);
  }
  /** `t`: seconds since the engines began to blow at the ground, `rise`: metres they are above it, `show`: how bright the beams are. */
  set(t: number, rise: number, show: number, time: number): void {
    this.group.visible = t > 0 || show > 0; this.t.value = t; this.low.value = Math.exp(-rise / 26); this.show.value = show; this.rays.visible = show > 0.01;
    for (const m of this.rays.children) { const a = m.userData.a as number; m.rotation.set(Math.sin(time * 0.8 + a * 2) * 0.55 * Math.sin(a) + 0.2 * Math.sin(a), 0, -(Math.sin(time * 0.8 + a * 2) * 0.55 + 0.2) * Math.cos(a)); }
  }
}
