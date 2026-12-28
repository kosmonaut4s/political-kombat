import { AdditiveBlending, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { QualityProfile } from '@/game/rendering/quality';
import { Rng } from '@/utils/random';
import { MEMORIAL } from '../../city/format';
import { type Frame, GLOW_GLSL, type Shared } from './shared';

/** Metres of the box around the eyes in which something floats, and how much of it. */
const BOX = [24, 9, 24] as const, MOST = 620;

/**
 * What floats in the air near the player: dust that shines where there is light, embers that rise over the streets and pollen that glows by itself in
 * the park. Every grain belongs to a place in the world; what is left behind comes back in front, where it is too faint to be noticed.
 */
export class AirDust {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly uAt = { value: new Vector3() };
  /** 1 in the park, 0 in the streets */
  private readonly uPark = { value: 0 };

  constructor(d: Disposer, { uniforms: { uTime, uGlow } }: Shared) {
    const rng = new Rng(41), g = d.add(new InstancedBufferGeometry()), quad = new PlaneGeometry(2, 2);
    g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('aSeed', new InstancedBufferAttribute(Float32Array.from({ length: MOST * 4 }, () => rng.next()), 4));
    this.mesh = new Mesh(g, d.add(new ShaderMaterial({
      uniforms: { uTime, uGlow, uAt: this.uAt, uPark: this.uPark }, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */`${GLOW_GLSL}
        attribute vec4 aSeed; varying vec2 vUv; varying vec3 vC; uniform float uTime, uPark; uniform vec3 uAt;
        const vec3 BOX = vec3( ${BOX.map((v) => v.toFixed(1)).join(', ')} );
        void main() {
          vUv = position.xy; float own = aSeed.w, kind = fract( own * 17.0 );
          bool pollen = kind < uPark * 0.75, ember = ! pollen && kind > 0.965;
          vec3 v = ember ? vec3( 0.35, 0.55 + own * 0.5, 0.2 ) : vec3( 0.16, pollen ? 0.05 : -0.06, 0.1 ) * ( 0.5 + own ), eye = cameraPosition + vec3( 0.0, uAt.y, 0.0 );
          vec3 sway = vec3( sin( uTime * ( 0.3 + own * 0.5 ) + own * 60.0 ), 0.6 * sin( uTime * 0.41 + own * 90.0 ), cos( uTime * ( 0.27 + own * 0.4 ) + own * 33.0 ) ) * ( ember ? 0.3 : 0.55 );
          vec3 p = mod( aSeed.xyz * BOX + v * uTime + sway - eye, BOX ) - BOX * 0.5, e = abs( p / BOX ) * 2.0; vec2 at = p.xz + eye.xz;
          vec3 light = min( glowAt( at ), vec3( 1.6 ) );
          vec4 mv = viewMatrix * vec4( p + cameraPosition, 1.0 ); float far = - mv.z, twinkle = 0.55 + 0.45 * sin( uTime * ( 0.8 + own * 1.7 ) + own * 200.0 );
          float size = ember ? 0.006 + 0.005 * own : pollen ? 0.009 + 0.011 * own : 0.004 + 0.006 * own, least = max( size, far * 0.0013 );
          vC = ember ? vec3( 4.2, 1.1, 0.16 ) * ( 0.4 + twinkle ) : pollen ? mix( vec3( 0.35, 1.7, 0.75 ), vec3( 1.9, 1.35, 0.3 ), step( 0.5, fract( own * 41.0 ) ) ) * twinkle * twinkle : ( vec3( 0.1, 0.1, 0.26 ) + light * 0.75 ) * ( 0.4 + 0.6 * twinkle );
          // nothing hangs before the eyes, and nothing of this comes close to the memorial
          vC *= ( size * size ) / ( least * least ) * smoothstep( 1.6, 4.5, far ) * ( 1.0 - smoothstep( 0.65, 1.0, max( e.x, max( e.y, e.z ) ) ) )
            * smoothstep( 62.0, 80.0, length( max( max( vec2( ${MEMORIAL.x0}.0, ${MEMORIAL.z0}.0 ) - at, at - vec2( ${MEMORIAL.x1}.0, ${MEMORIAL.z1}.0 ) ), 0.0 ) ) );
          mv.xy += position.xy * least * 2.2; gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: 'varying vec2 vUv; varying vec3 vC; void main() { float r = dot( vUv, vUv ); gl_FragColor = vec4( vC * max( 0.0, exp( - r * 7.0 ) + 0.16 * exp( - r * 2.2 ) - 0.02 ), 1.0 ); }',
    })));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 19;
  }
  quality(q: QualityProfile) { this.mesh.geometry.instanceCount = Math.round(MOST * Math.min(1, q.particles)); }
  update({ x, z, floor, dt }: Frame, park: number) { this.uAt.value.set(x, floor, z); this.uPark.value += (park - this.uPark.value) * (1 - Math.exp(-dt * 0.8)); }
}
