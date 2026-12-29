import { type BufferGeometry, ConeGeometry, DoubleSide, ShaderMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { strut } from '@/game/arenas/kitCity';
import { Rng } from '@/utils/random';
import { closest } from './LifePigeons';
import { type Copies, copies, egg, fog, part, type Rgb, SOLID_FRAGMENT, SOLID_PLACE, SOLID_VERTEX, whole } from './LifeShape';
import { type Shared, uStill } from './shared';

const LIMB = { body: 0, head: 1, leg: 2, tail: 6 } as const;
/** The hips and shoulders: x, z and how far into the step each leg is. Those across from each other go together, that is what makes it a trot. */
const LEGS = [[-0.055, 0.17, 0], [0.055, 0.17, 0.5], [-0.05, -0.19, 0.5], [0.05, -0.19, 0]] as const, HIP = 0.3;
function fox(fine: boolean): BufferGeometry {
  const RED: Rgb = [0.5, 0.13, 0.022], DEEP: Rgb = [0.34, 0.075, 0.016], SNOW: Rgb = [0.6, 0.56, 0.5], INK: Rgb = [0.022, 0.016, 0.014], n = fine ? 12 : 7, m = fine ? 9 : 5;
  return whole([
    part(egg(0.082, 0.092, 0.26, 0, 0.35, -0.02, n, m), RED), part(egg(0.088, 0.108, 0.13, 0, 0.355, 0.16, n, m), RED), part(egg(0.066, 0.085, 0.09, 0, 0.32, 0.2, n, m), SNOW), part(egg(0.084, 0.1, 0.12, 0, 0.35, -0.2, n, m), DEEP), part(egg(0.06, 0.03, 0.2, 0, 0.275, 0, n, 5), SNOW),
    part(strut([0, 0.39, 0.22], [0, 0.49, 0.32], 0.066, 0.05, n), RED, 0, LIMB.head), part(egg(0.066, 0.06, 0.078, 0, 0.52, 0.35, n, m), RED, 0, LIMB.head), ...[-1, 1].map((s) => part(egg(0.032, 0.034, 0.05, s * 0.036, 0.495, 0.375, 8, 5), SNOW, 0, LIMB.head)),
    part(new ConeGeometry(0.034, 0.13, fine ? 9 : 6).rotateX(Math.PI / 2).translate(0, 0.504, 0.46), RED, 0, LIMB.head), part(egg(0.013, 0.012, 0.013, 0, 0.51, 0.527, 6, 4), INK, 0, LIMB.head),
    ...[-1, 1].flatMap((s) => [part(new ConeGeometry(0.03, 0.105, 5).scale(1, 1, 0.45).rotateZ(-s * 0.2).translate(s * 0.045, 0.61, 0.335), RED, 0, LIMB.head), part(new ConeGeometry(0.02, 0.07, 4).scale(1, 1, 0.3).rotateZ(-s * 0.2).translate(s * 0.044, 0.602, 0.35), INK, 0, LIMB.head), part(egg(0.0105, 0.0105, 0.008, s * 0.032, 0.53, 0.413, 7, 5), INK, 1, LIMB.head)]),
    ...LEGS.flatMap(([x, z], i) => [part(egg(0.036, 0.075, 0.05, x, 0.29, z, 8, 6), z > 0 ? RED : DEEP, 0, LIMB.leg + i), part(strut([x, 0.26, z], [x, 0.13, z + (z > 0 ? 0.004 : -0.035)], 0.026, 0.017, 6), RED, 0, LIMB.leg + i), part(strut([x, 0.135, z + (z > 0 ? 0.004 : -0.035)], [x, 0.012, z + 0.006], 0.0165, 0.014, 6), INK, 0, LIMB.leg + i), part(egg(0.017, 0.012, 0.027, x, 0.012, z + 0.016, 6, 4), INK, 0, LIMB.leg + i)]),
    part(egg(0.03, 0.03, 0.08, 0, 0.36, -0.32, 8, 5), RED, 0, LIMB.tail), part(egg(0.058, 0.056, 0.17, 0, 0.33, -0.47, n, m), RED, 0, LIMB.tail), part(egg(0.04, 0.038, 0.075, 0, 0.318, -0.625, 8, 6), SNOW, 0, LIMB.tail),
  ]);
}

/** What a fox has to know: where there is grass with room for it, in a park and not where it should be quiet. */
export interface Woods { height(x: number, z: number): number | null; green(x: number, z: number): boolean }
/** Metres a second when it trots and when it is off, metres at which it sees the player, seconds it looks, runs and stays away. */
const TROT = 1.7, RUN = 7.5, SEES = 17, LOOKS = 2.6, RUNS = 2.6, AWAY = [9, 26];
/** It trots through the grass, stops, looks at the player, and is gone. Knows nothing of pictures. */
export class Fox {
  x = 0; y = 0; z = 0; yaw = 0; phase = 0; pace = 0; head = 0;
  /** 0 not there, 1 there */
  seen = 0;
  does: 'gone' | 'trots' | 'looks' | 'runs' = 'gone';
  private left = 1.5;
  private to = 0;
  private readonly rng: Rng;
  constructor(seed = 3) { this.rng = new Rng(seed); }

  private room(w: Woods, a: number, far: number): boolean { for (let d = 1; d <= far; d++) if (!w.green(this.x + Math.sin(a) * d, this.z + Math.cos(a) * d)) return false; return true; }
  /** the other players, and whether one of them has a fox near by */
  others: readonly { x: number; z: number }[] = []; theirs = false;
  update(dt: number, w: Woods, px: number, pz: number) {
    if (this.does === 'gone' && this.theirs) { this.seen = 0; return; }
    if (this.does !== 'gone') ({ x: px, z: pz } = closest(this.x, this.z, px, pz, this.others));
    const r = this.rng, d = Math.hypot(px - this.x, pz - this.z); this.left -= dt;
    if (this.does === 'gone') {
      this.seen = 0; if (this.left > 0) return; this.left = 0.7;
      for (let i = 0; i < 5; i++) {
        const a = r.next() * 6.283, far = 22 + r.next() * 20, x = px + Math.sin(a) * far, z = pz + Math.cos(a) * far, y = w.height(x, z);
        if (y === null || !w.green(x, z)) continue;
        // it crosses the way of the player
        this.x = x; this.y = y; this.z = z; this.yaw = this.to = a + (r.chance(0.5) ? 1 : -1) * (1.7 + r.next() * 0.7); this.does = 'trots'; this.left = 14 + r.next() * 10; break;
      }
      return;
    }
    const runs = this.does === 'runs', looks = this.does === 'looks', at = Math.atan2(px - this.x, pz - this.z);
    if (this.does === 'trots') { if (d < SEES) { this.does = 'looks'; this.left = LOOKS; } else if (this.left < 0 || d > 65) { this.does = 'runs'; this.left = RUNS; } } else if (looks) { if (this.left < 0 || d < 6) { this.does = 'runs'; this.left = RUNS; this.to = at + Math.PI + (r.next() - 0.5) * 0.9; } } else if (this.left < 0) { this.does = 'gone'; this.left = AWAY[0] + (AWAY[1] - AWAY[0]) * r.next(); return; }
    if (!looks && !this.room(w, this.to, 3)) { let k = 1; for (; k < 9; k++) { const a = this.to + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5; if (this.room(w, a, 3)) { this.to = a; break; } } if (k === 9 && !runs) { this.does = 'runs'; this.left = RUNS; } }
    this.seen = runs ? Math.min(1, Math.max(0, this.left / 0.9)) : Math.min(1, this.seen + dt * 1.5);
    this.pace += ((looks ? 0 : runs ? RUN : TROT) - this.pace) * Math.min(1, dt * 5);
    const turn = Math.atan2(Math.sin(this.to - this.yaw), Math.cos(this.to - this.yaw)); this.yaw += Math.sign(turn) * Math.min(Math.abs(turn), dt * (runs ? 7 : 2));
    this.x += Math.sin(this.yaw) * this.pace * dt; this.z += Math.cos(this.yaw) * this.pace * dt; this.y = w.height(this.x, this.z) ?? this.y; this.phase += dt * (runs ? 3.1 : 2.1) * Math.min(1, this.pace / TROT);
    const see = Math.max(-1.5, Math.min(1.5, Math.atan2(Math.sin(at - this.yaw), Math.cos(at - this.yaw)))); this.head += ((looks ? see : 0) - this.head) * Math.min(1, dt * 6);
  }
}

export function makeFox(d: Disposer, s: Shared, fine: boolean): Copies {
  const { uTime, uGlow, uHaze } = s.uniforms;
  return copies(d.add(fox(fine)), d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, uStill, ...fog() }, fog: true, side: DoubleSide,
    vertexShader: /* glsl */`${SOLID_VERTEX}
      mat2 spin( float a ) { float c = cos( a ), s = sin( a ); return mat2( c, s, - s, c ); }
      // aBy: how far into the step, how long it is, where the head looks, and how much of it is there
      void main() {
        vec3 p = position, n = normal; float k = aWhat.y, t = aBy.x * 6.2832, far = aBy.y;
        if ( k > ${LIMB.leg - 0.5} && k < ${LIMB.leg + 3.5} ) {
          float i = k - ${LIMB.leg}.0, z = i < 1.5 ? 0.17 : -0.19, w = t + ( i < 0.5 || i > 2.5 ? 0.0 : 3.1416 ), a = sin( w ) * 0.62 * far, knee = max( cos( w ), 0.0 ) * 0.85 * far;
          // the lower half bends while the leg is brought forward
          if ( p.y < 0.13 ) { p.yz = spin( knee ) * ( p.yz - vec2( 0.13, z ) ) + vec2( 0.13, z ); n.yz = spin( knee ) * n.yz; }
          p.yz = spin( - a ) * ( p.yz - vec2( ${HIP}, z ) ) + vec2( ${HIP}, z ); n.yz = spin( - a ) * n.yz;
        }
        if ( k == ${LIMB.head}.0 ) { float a = aBy.z; p.y += 0.02 * abs( a ) - 0.05 * far; vec2 q = spin( - a ) * ( p.xz - vec2( 0.0, 0.25 ) ); p.xz = q + vec2( 0.0, 0.25 ); n.xz = spin( - a ) * n.xz; }
        if ( k == ${LIMB.tail}.0 ) { float b = smoothstep( 0.28, 0.7, - p.z ); p.x += sin( t * 0.5 + uTime * 0.8 ) * 0.06 * b; p.y += ( far * 0.1 - 0.12 * ( 1.0 - far ) + 0.02 * sin( t ) ) * b; }
        p.y += abs( sin( t ) ) * 0.02 * far * step( abs( k - ${LIMB.leg + 1.5} ), 5.0 );
        ${SOLID_PLACE}
      }`,
    fragmentShader: /* glsl */`${SOLID_FRAGMENT}
      void main() {
        // it is gone bit by bit, as if the dark had swallowed it
        if ( vOwn.w < fract( sin( dot( floor( gl_FragCoord.xy ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) ) discard;
        vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1.0 : -1.0 ), v = normalize( cameraPosition - vSpot ), c = lit( vC * 1.7, n, 0.06 ) + ( vC * 0.9 + 0.02 ) * vec3( 0.5, 0.6, 1.0 ) * pow( clamp( 1.0 - dot( n, v ), 0.0, 1.0 ), 2.5 );
        // the eyes of a fox throw the light back
        if ( vWhat.x > 0.5 ) c = vec3( 1.5, 3.2, 0.7 );
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }`,
  })), 8);
}
