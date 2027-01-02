import { AdditiveBlending, BufferAttribute, type BufferGeometry, CylinderGeometry, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Vector3, Vector4 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { DISTRICTS, type Show } from '../../city/life';
import { life } from './LifeField';
import { whole } from './LifeShape';
import { type Shared, uStill } from './shared';

const BEAMS = 6, /** seconds of the big show for whoever arrives */ GALA = 14;
const HUES: Readonly<Record<Show['hue'], readonly [number, number, number]>> = { cyan: [0.2, 1, 1.6], gold: [1.6, 0.95, 0.3], pink: [1.6, 0.25, 0.95], green: [0.35, 1.5, 0.5], ampel: [1.7, 0.16, 0.08], akte: [0.16, 0.5, 1.7] };
/** The form has ink and stamp in turn and leans far over: white columns of light side by side stood over other rallies. */
const STAMP = 'vec3( 1.7, 0.14, 0.16 )';
/** Red, amber and green, and how many seconds each of them is on. */
const SIGNAL: readonly (readonly [readonly [number, number, number], number])[] = [[HUES.ampel, 5], [[1.6, 0.85, 0.08], 2], [HUES.green, 6]], ROUND = SIGNAL.reduce((n, [, s]) => n + s, 0);
/** Which of them is on, `t` seconds after the first one. */
export const signal = (t: number): number => { let n = t % ROUND; return Math.max(0, SIGNAL.findIndex(([, s]) => (n -= s) < 0)); };

/** Famous places have a light show of their own again as soon as somebody has been there: beams that swing and a ring that runs on the ground, and more of it while they arrive. All of them are one mesh. */
export class Shows {
  private readonly d = new Disposer(); private readonly all = DISTRICTS.flatMap((d) => d.shows); private readonly mesh: Mesh; private readonly gala = this.all.map(() => 0);
  /** where each of them is, and how strong it is */
  private readonly at = this.all.map(() => new Vector4()); /** also for what changes its colour with them */ readonly time = { value: 0 }; private readonly v = new Vector3(); private readonly big = { value: this.all.map(() => 0) }; private readonly hue = { value: this.all.map((e) => new Vector3(...HUES[e.hue])) };

  constructor(s: Shared, private readonly foot: (p: { x: number; z: number }) => Vector3) {
    const { d, all } = this, mark = (g: BufferGeometry, n: number, i: number) => { const a = new Float32Array(g.attributes.position.count * 2); for (let k = 0; k < a.length; k += 2) { a[k] = n; a[k + 1] = i; } g.setAttribute('aN', new BufferAttribute(a, 2)); return g; };
    const g = d.add(whole(all.flatMap((_, n) => [...Array.from({ length: BEAMS }, (_, i) => mark(new CylinderGeometry(2.4, 0.12, 60, 12, 1, true).translate(0, 30, 0), n, i)), mark(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), n, BEAMS)]))), N = all.length;
    this.mesh = new Mesh(g, d.add(new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { uAt: { value: this.at }, uBig: this.big, uR: { value: all.map((e) => e.r) }, uForm: { value: all.findIndex((e) => e.hue === 'akte') }, uHue: this.hue, uTime: this.time, uStill },
      vertexShader: /* glsl */`
      attribute vec2 aN; uniform vec4 uAt[ ${N} ]; uniform float uBig[ ${N} ], uR[ ${N} ], uTime, uStill; uniform int uForm; uniform vec3 uHue[ ${N} ]; varying vec3 vN, vV, vC; varying vec2 vUv; varying float vRing, vBig;
      void main() {
        int n = int( aN.x + 0.5 ); vec4 at = uAt[ n ]; float big = uBig[ n ], t = uTime * ( 1.0 - 0.9 * uStill ) * ( 0.5 + 0.5 * big ) + aN.x * 7.0; vec3 p = position, q = normal; vRing = step( ${BEAMS}.0 - 0.5, aN.y );
        if ( vRing > 0.5 ) p = p * uR[ n ] * 1.35 + vec3( 0.0, 0.12, 0.0 );
        else {
          // they lean outwards, close like a flower and open again
          float a = aN.y / ${BEAMS}.0 * 6.2832 + t * 0.12, l = ( n == uForm ? 0.68 : 0.3 ) + 0.26 * sin( t * 0.8 + aN.y * 1.05 ), c = cos( l ), s = sin( l ); p = vec3( p.x * c + p.y * s, p.y * c - p.x * s, p.z ); q = vec3( q.x * c + q.y * s, q.y * c - q.x * s, q.z );
          float k = cos( a ), m = sin( a ); p.x += uR[ n ]; p = vec3( p.x * k - p.z * m, p.y, p.x * m + p.z * k ); q = vec3( q.x * k - q.z * m, q.y, q.x * m + q.z * k );
        }
        vec4 mv = modelViewMatrix * vec4( at.xyz + p, 1.0 ); vUv = uv; vN = normalMatrix * q; vV = - mv.xyz; vBig = big; vC = uHue[ n ] * at.w; if ( vRing < 0.5 && mod( aN.y, 2.0 ) > 0.5 ) vC = n == uForm ? ${STAMP} * at.w : mix( vC, vec3( 1.2 ) * at.w, 0.35 ); gl_Position = at.w > 0.01 ? projectionMatrix * mv : vec4( 0.0, 0.0, 2.0, 1.0 );
      }`, fragmentShader: /* glsl */`
      varying vec3 vN, vV, vC; varying vec2 vUv; varying float vRing, vBig; uniform float uTime, uStill;
      void main() {
        float k; if ( vRing > 0.5 ) { vec2 q = vUv * 2.0 - 1.0; float r = length( q ), a = atan( q.y, q.x ) / 6.2832; k = exp( - abs( r - 0.74 ) * 60.0 ) * ( 0.35 + smoothstep( 0.6, 1.0, fract( a * 3.0 - uTime * 0.25 * ( 1.0 - uStill ) ) ) ) + 0.5 * exp( - abs( r - 0.86 ) * 90.0 ) * step( 0.5, fract( a * 36.0 + uTime * 0.4 * ( 1.0 - uStill ) ) ); }
        else k = pow( clamp( abs( dot( normalize( vN ), normalize( vV ) ) ), 0.0, 1.0 ), 2.0 ) * pow( max( 0.0, 1.0 - vUv.y ), 1.6 ) * ( 0.22 + 0.45 * vBig ) * smoothstep( 3.0, 12.0, length( vV ) );
        gl_FragColor = vec4( vC * k, 1.0 );
      }` })));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 12; s.world.add(this.mesh);
  }
  /** Somebody arrives there. */
  begin(id: string): void { const i = this.all.findIndex((s) => s.id === id); if (i >= 0) this.gala[i] = GALA; }
  update(dt: number, on: boolean): void {
    this.time.value += dt; let some = false; const now = SIGNAL[signal(this.time.value)][0];
    for (const [i, p] of this.all.entries()) {
      const at = this.at[i], { y } = on ? this.foot(p) : at; this.gala[i] = Math.max(0, this.gala[i] - dt); at.set(p.x, y, p.z, Math.max(0, Math.min(1, at.w + (life.walked(p.x, p.z) ? dt * 0.5 : -dt)))); some ||= at.w > 0;
      if (p.hue === 'ampel') this.hue.value[i].lerp(this.v.set(...now), Math.min(1, dt * 5));
      const { value: b } = this.big; b[i] += Math.max(-dt * 0.4, Math.min(dt * 1.5, (this.gala[i] > 0 ? 1 : 0) - b[i]));
    }
    this.mesh.visible = on && some;
  }
  dispose(): void { this.mesh.removeFromParent(); this.d.dispose(); }
}
