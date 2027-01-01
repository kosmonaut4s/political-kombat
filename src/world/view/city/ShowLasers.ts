import { AdditiveBlending, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { QualityProfile } from '@/game/rendering/quality';
import { LIFE_GLSL, uLife } from './LifeField';
import type { Shared } from './shared';
import { CLEAR_GLSL } from './ShowBear';

/**
 * A lamp on a roof with several beams side by side. `to` is the direction in degrees (0 south, 90 east), `up` how steep, `swing` how far it turns
 * to both sides, `wide` half the angle of the fan. None of them ever points at the memorial north of Potsdamer Platz.
 */
interface Fan { at: readonly [number, number, number]; to: number; up: number; swing: number; wide: number; beams: number; long: number; hue: readonly [number, number, number] }
const GREEN = [0.06, 1, 0.36] as const, PINK = [1, 0.05, 0.45] as const, CYAN = [0.03, 0.66, 1] as const, VIOLET = [0.4, 0.1, 1] as const;
const FANS: readonly Fan[] = [
  // the towers at Potsdamer Platz: over Leipziger Platz, over the park in the west, to the south
  { at: [-262, 105.5, 1030], to: 84, up: 17, swing: 13, wide: 20, beams: 9, long: 620, hue: GREEN }, { at: [-254, 101, 1094], to: 62, up: 24, swing: 16, wide: 16, beams: 7, long: 560, hue: PINK },
  { at: [-300, 96.5, 1032], to: -88, up: 20, swing: 18, wide: 17, beams: 7, long: 560, hue: CYAN }, { at: [-249, 76, 1149], to: 12, up: 26, swing: 22, wide: 15, beams: 5, long: 480, hue: VIOLET },
  // on the roofs on both sides of the Spree, crossing over the water
  { at: [-191, 26.5, -92], to: 72, up: 21, swing: 14, wide: 5, beams: 3, long: 420, hue: CYAN }, { at: [-124, 26.5, -172], to: -84, up: 24, swing: 15, wide: 5, beams: 3, long: 420, hue: PINK },
  { at: [-122, 26.5, -90], to: 118, up: 19, swing: 16, wide: 4, beams: 2, long: 420, hue: GREEN }, { at: [76, 25.5, -168], to: -76, up: 17, swing: 12, wide: 5, beams: 3, long: 460, hue: VIOLET },
  { at: [-196, 26.5, -178], to: 150, up: 30, swing: 14, wide: 4, beams: 2, long: 380, hue: CYAN }, { at: [146, 25.5, -204], to: -112, up: 21, swing: 14, wide: 4, beams: 2, long: 420, hue: PINK },
];
const PIECES = 14;

/** Laser light in the haze: thin beams, and between those of a fan a thin sheet of light in which the haze drifts. Everything moves in the shader. */
export class ShowLasers {
  readonly mesh: Mesh;
  private readonly shape = new InstancedBufferGeometry();
  private readonly beams: number;

  constructor(d: Disposer, { uniforms: { uTime, uCalm } }: Shared) {
    const { shape } = this, from: number[] = [], aim: number[] = [], fan: number[] = [], hue: number[] = [], rad = Math.PI / 180;
    // x, y, z, length | direction, height, swing, half the angle | place in the fan (above 1: the sheet between all beams), number of the fan
    const put = (f: Fan, i: number, k: number) => { from.push(...f.at, f.long); aim.push(f.to * rad, f.up * rad, f.swing * rad, Math.tan(f.wide * rad)); fan.push(k, i); hue.push(...f.hue); };
    for (const [i, f] of FANS.entries()) for (let k = 0; k < f.beams; k++) put(f, i, (k / (f.beams - 1)) * 2 - 1);
    this.beams = fan.length / 2;
    for (const [i, f] of FANS.entries()) if (f.beams > 3) put(f, i, 2);
    shape.setAttribute('position', new Float32BufferAttribute(Array.from({ length: (PIECES + 1) * 2 }, (_, i) => [(Math.floor(i / 2) / PIECES) ** 1.6, (i % 2) * 2 - 1, 0]).flat(), 3)); shape.setIndex(Array.from({ length: PIECES }, (_, i) => [0, 2, 1, 1, 2, 3].map((v) => v + i * 2)).flat());
    for (const [name, list, size] of [['aFrom', from, 4], ['aAim', aim, 4], ['aFan', fan, 2], ['aHue', hue, 3]] as const) shape.setAttribute(name, new InstancedBufferAttribute(new Float32Array(list), size));
    const mat = d.add(new ShaderMaterial({
      uniforms: { uTime, uCalm, uLife }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
      vertexShader: /* glsl */`attribute vec4 aFrom, aAim; attribute vec2 aFan; attribute vec3 aHue; uniform float uTime, uCalm; varying vec2 vAt; varying vec3 vC; varying float vSheet, vLong, vSeed; ${CLEAR_GLSL}${LIFE_GLSL}
        void main() {
          float n = aFan.y, t = uTime * ( 0.16 + 0.013 * n ) + n * 2.4, open = 0.35 + 0.65 * smoothstep( -0.7, 0.6, sin( t * 0.83 + n ) );
          float to = aAim.x + aAim.z * sin( t ), up = aAim.y * ( 1.0 + 0.4 * sin( t * 0.71 + 1.0 ) ), roll = 0.55 * sin( t * 0.57 + n * 1.7 );
          vec3 axis = vec3( sin( to ) * cos( up ), sin( up ), cos( to ) * cos( up ) ), flat1 = normalize( vec3( axis.z, 0.0, - axis.x ) ), flat2 = cross( flat1, axis ), side = flat1 * cos( roll ) + flat2 * sin( roll );
          vSheet = step( 1.5, aFan.x ); vSeed = n; vLong = position.x * aFrom.w; vAt = position.xy;
          vec3 dir = normalize( axis + side * aAim.w * open * ( vSheet > 0.5 ? position.y : aFan.x ) ), at = ( modelMatrix * vec4( aFrom.xyz + dir * vLong, 1.0 ) ).xyz, eye = cameraPosition - at; float d = length( eye ); eye /= d;
          // haze throws light forward: a beam that comes towards the eye is much brighter
          vC = aHue * ( 0.62 + 2.6 * pow( max( dot( dir, eye ), 0.0 ), 5.0 ) ) * ( 0.7 + 0.3 * sin( t * 1.9 + aFan.x * 2.0 ) );
          if ( vSheet < 0.5 ) { float thin = 0.16 + vLong * 0.0011, wide = max( thin, d * 0.0019 ); at += normalize( cross( dir, eye ) + vec3( 0.0, 1e-5, 0.0 ) ) * position.y * wide * 3.0; vC *= mix( 1.0, thin / wide, 0.45 ); }
          vC *= clearAt( d ) * smoothstep( 2.0, 16.0, d ) * ( 1.0 - uCalm ) * lifeAt( aFrom.xz ).r;
          gl_Position = projectionMatrix * viewMatrix * vec4( at, 1.0 );
        }`,
      fragmentShader: /* glsl */`uniform float uTime; varying vec2 vAt; varying vec3 vC; varying float vSheet, vLong, vSeed;
        void main() {
          // drifting haze, thicker in some places
          float x = vLong * 0.03 - uTime * 0.35 + vSeed * 9.0, y = vSheet > 0.5 ? vAt.y * vLong * 0.012 : 0.0, haze = 0.5 + 0.25 * ( sin( x + 1.7 * sin( y * 2.3 + x * 0.41 ) ) + sin( x * 2.3 + y * 5.1 + 1.3 * sin( x * 0.9 - uTime * 0.2 ) ) );
          float fall = max( 0.0, 1.0 - vAt.x ), l; fall *= fall * ( 0.35 + 0.65 * exp( - vLong * 0.006 ) );
          if ( vSheet > 0.5 ) l = 0.1 * haze * haze * fall * ( 1.0 - smoothstep( 0.9, 1.0, abs( vAt.y ) ) );
          else { float r = abs( vAt.y ) * 3.0; l = ( 1.7 * exp( - r * r * 1.6 ) + 0.2 * max( 0.0, 1.0 - r / 3.0 ) ) * fall * ( 0.55 + 0.75 * haze ); }
          gl_FragColor = vec4( vC * l, 1.0 );
        }`,
    }));
    mat.forceSinglePass = true;
    this.mesh = new Mesh(d.add(shape), mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 18;
  }
  /** The sheets come last: a phone does without them. */
  quality(q: QualityProfile) { this.shape.instanceCount = q.id === 'LOW' ? this.beams : Infinity; }
}
