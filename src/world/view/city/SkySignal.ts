import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector3 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { Rng } from '@/utils/random';
import { FACE_GLSL } from './LifeField';
import { type Shared, uStill } from './shared';

const DOTS: Readonly<Record<QualityId, number>> = { LOW: 2200, MEDIUM: 4200, HIGH: 7500, ULTRA: 9000 }, MOST = 9000;
/** Seconds after which amber and green come on, after which it bursts, and that it is there at all. */
const AMBER = 4.6, BURST = 4.5, LASTS = 9;

/** The end of a quarrel, for everybody to see: a traffic light as high as a house over the tower. It goes from red over amber to green, and then it rains down on the whole square. */
export class SkySignal {
  private readonly d = new Disposer(); private readonly points: Points; private readonly at = { value: new Vector3() }; /** seconds since it has begun, and when it turns green */ private readonly time = { value: 1e3 }; private readonly green = { value: 9 };
  /** nothing of it is in the picture of a film */
  hidden = false;

  constructor(s: Shared) {
    const { d } = this, rng = new Rng(29), own = new Float32Array(MOST * 4); for (let i = 0; i < own.length; i++) own[i] = rng.next();
    const g = d.add(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array(MOST * 3), 3)); g.setAttribute('aOwn', new BufferAttribute(own, 4)); g.setDrawRange(0, DOTS[s.q.id]);
    this.points = new Points(g, d.add(new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uAt: this.at, uT: this.time, uGreen: this.green, uStill },
      vertexShader: /* glsl */`
      attribute vec4 aOwn; uniform vec3 uAt; uniform float uT, uGreen, uStill; varying vec3 vC; ${FACE_GLSL}
      void main() {
        // three round lights above each other in a frame, all of it in small squares like on a board
        float a = aOwn.w * 6.2832, n = floor( aOwn.y * 3.0 ), part = aOwn.x, on = 0.0, hue = n; vec2 q;
        float now = uT < ${AMBER} ? 0.0 : uT < uGreen ? 1.0 : 2.0, since = uT - ( now < 0.5 ? 0.9 : now < 1.5 ? ${AMBER} : uGreen );
        if ( part < 0.72 ) { q = vec2( cos( a ), sin( a ) ) * sqrt( aOwn.z ) * 7.4 + vec2( 0.0, ( 1.0 - n ) * 18.5 ); on = n == now ? 1.0 + 1.6 * exp( - max( 0.0, since ) * 3.0 ) : 0.045; }
        else if ( part < 0.86 ) { q = vec2( cos( a ), sin( a ) ) * ( 8.4 + 0.5 * aOwn.z ) + vec2( 0.0, ( 1.0 - n ) * 18.5 ); on = n == now ? 0.9 : 0.16; }
        else { float e = aOwn.w * 4.0, l = fract( e ) * 2.0 - 1.0; q = e < 1.0 ? vec2( l * 11.0, 29.0 ) : e < 2.0 ? vec2( l * 11.0, - 29.0 ) : vec2( e < 3.0 ? - 11.0 : 11.0, l * 29.0 ); on = 0.5; hue = now; }
        q = floor( q / 0.62 + 0.5 ) * 0.62; vec2 to = cameraPosition.xz - uAt.xz; to /= max( 0.1, length( to ) );
        vec3 top = uAt + vec3( 0.0, 9.0, 0.0 ), p = uAt + vec3( to.y * q.x, 49.0 + q.y, - to.x * q.x );
        // it shoots up out of the tower
        float come = clamp( ( uT - aOwn.z * 0.7 ) / 1.1, 0.0, 1.0 ); come = 1.0 - ( 1.0 - come ) * ( 1.0 - come ) * ( 1.0 - come ); p = mix( top, p, come );
        // and when they agree it flies apart over the square and rains down
        float u = max( 0.0, uT - uGreen - ${BURST} + 1.6 * fract( aOwn.w * 7.0 ) * uStill ) * ( 1.0 - 0.85 * uStill ), way = fract( aOwn.w * 31.0 + aOwn.z ) * 6.2832, v = 12.0 + 60.0 * aOwn.z * aOwn.z; p.xz += vec2( cos( way ), sin( way ) ) * v * ( 1.0 - exp( - u * 1.1 ) ); p.y += 9.0 * u * fract( aOwn.y * 13.0 ) - 5.5 * u * u * ( 0.5 + 0.5 * fract( aOwn.y * 7.0 ) );
        bool there = uT < uGreen + ${LASTS}.0 && p.y > uAt.y - 1.0; vec4 mv = modelViewMatrix * vec4( p, 1.0 ); gl_Position = there ? projectionMatrix * mv : vec4( 0.0, 0.0, 2.0, 1.0 );
        if ( u > 0.0 ) { hue = 2.0; on = 0.25 + 0.9 * step( 0.6, fract( aOwn.x * 53.0 + uT * ( 0.6 + 1.4 * ( 1.0 - uStill ) ) ) ); }
        gl_PointSize = clamp( ( u > 0.0 ? 330.0 : 430.0 ) / max( 1.0, - mv.z ), 1.6, 12.0 ); vC = signalHue( hue ) * on * 0.62 * ( 1.0 - smoothstep( ${LASTS - 2.5}, ${LASTS}.0, uT - uGreen ) );
      }`, fragmentShader: 'varying vec3 vC; void main() { vec2 q = abs( gl_PointCoord - 0.5 ); gl_FragColor = vec4( vC * ( 1.0 - smoothstep( 0.3, 0.5, max( q.x, q.y ) ) ), 1.0 ); }' })));
    this.points.frustumCulled = false; this.points.visible = false; this.points.matrixAutoUpdate = false; this.points.renderOrder = 12; s.world.add(this.points);
  }
  quality(s: Shared): void { this.points.geometry.setDrawRange(0, DOTS[s.q.id]); }
  /** It rises there, and turns green after so many seconds. */
  begin(at: Vector3, green: number): void { this.at.value.copy(at); this.green.value = green; this.time.value = 0; }
  update(dt: number, first: boolean): void { this.time.value += dt; this.points.visible = first || (!this.hidden && this.time.value < this.green.value + LASTS); }
  off(): void { this.points.visible = false; }
  dispose(): void { this.points.removeFromParent(); this.d.dispose(); }
}
