import { PlaneGeometry, ShaderMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { type Copies, copies, EACH, fog } from './LifeShape';
import type { Shared } from './shared';

/** A glow in the air, a dark patch on the ground, a cloud of steam, light on the ground, warm or cold, or a glow so large that the ground would cut it; all of them in one go. */
export const SPRITE = { glow: 0, shade: 1, steam: 2, pool: 3, beam: 4, burst: 5 } as const;
/** Collects what is soft and has no edges, for one picture. */
export class Sprites {
  readonly all: Copies;
  private n = 0;
  constructor(d: Disposer, s: Shared, private readonly most: number) {
    const mat = d.add(new ShaderMaterial({
      // what comes out of the shader is already multiplied: with no alpha it adds light, with no colour it takes it away
      uniforms: { uTime: s.uniforms.uTime, ...fog() }, fog: true, transparent: true, depthWrite: false, premultipliedAlpha: true,
      vertexShader: /* glsl */`
        attribute vec4 aAt, aBy; varying vec2 vUv; varying vec4 vC; varying float vKind, vLife;
        #include <fog_pars_vertex>
        void main() {
          vKind = floor( aAt.w ); vLife = fract( aAt.w ); vC = aBy; vUv = position.xy * 2.0; float size = aBy.w; vec4 mvPosition;
          // what lies on the ground follows its slope, and is drawn a little nearer than it is: stones are never quite level
          if ( vKind == ${SPRITE.shade}.0 || vKind == ${SPRITE.pool}.0 || vKind == ${SPRITE.beam}.0 ) { vec2 o = vec2( position.x, - position.y ) * size; mvPosition = modelViewMatrix * vec4( aAt.xyz + vec3( o.x, dot( o, aBy.yz ), o.y ), 1.0 ); mvPosition.xyz *= 0.97; }
          else {
            float a = vLife * 1.4 + aAt.x * 7.0; mvPosition = modelViewMatrix * vec4( aAt.xyz, 1.0 ); float d = - mvPosition.z;
            // a glow is drawn a little nearer, or half of it would be inside of what glows
            if ( vKind == ${SPRITE.glow}.0 ) mvPosition.xyz *= 1.0 - min( 0.4 / max( d, 0.5 ), 0.5 );
            if ( vKind == ${SPRITE.burst}.0 ) { float k = 1.0 - min( size * 0.45 / max( d, 0.5 ), 0.6 ); mvPosition.xyz *= k; size *= k; }
            mvPosition.xy += mat2( cos( a ), sin( a ), - sin( a ), cos( a ) ) * position.xy * size;
            vC.a = smoothstep( 0.8, 4.0, d );
          }
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vUv; varying vec4 vC; varying float vKind, vLife;
        #include <fog_pars_fragment>
        void main() {
          // rounded: between corners that are the same it still differs by a hair
          float kind = floor( vKind + 0.5 ), r = length( vUv ), clear = exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ), soft = clamp( 1.0 - r, 0.0, 1.0 );
          if ( kind == ${SPRITE.glow}.0 || kind == ${SPRITE.burst}.0 ) gl_FragColor = vec4( vC.rgb * ( soft * soft * soft * 0.5 + exp( - r * r * 40.0 ) ) * vC.a * clear, 0.0 );
          else if ( kind == ${SPRITE.shade}.0 ) gl_FragColor = vec4( vec3( 0.0 ), vC.r * smoothstep( 0.0, 0.75, soft ) * clear );
          else if ( kind == ${SPRITE.pool}.0 || kind == ${SPRITE.beam}.0 ) gl_FragColor = vec4( ( kind == ${SPRITE.pool}.0 ? vec3( 1.0, 0.43, 0.12 ) : vec3( 0.3, 0.85, 1.15 ) ) * vC.r * soft * soft * ( 1.0 + soft ) * clear, 0.0 );
          else {
            vec2 p = vUv * 2.7 + vLife * 2.2 + vC.r * 9.0; float n = sin( p.x * 1.7 + sin( p.y * 2.3 ) ) * sin( p.y * 1.9 + sin( p.x * 1.6 + 2.0 ) ) * 0.5 + 0.5;
            float a = smoothstep( 0.0, 0.14, vLife ) * pow( clamp( 1.0 - vLife, 0.0, 1.0 ), 1.4 ) * ( 1.0 - smoothstep( 0.1, 1.0, r + n * 0.4 ) ) * vC.a * 0.5;
            gl_FragColor = vec4( mix( fogColor, vC.rgb, clear ) * a, a * 0.75 );
          }
        }`,
    }));
    this.all = copies(d.add(new PlaneGeometry(1, 1)), mat, most); this.all.mesh.renderOrder = 13;
  }
  /** `life` from 0 to 1 is for steam only. What lies on the ground has no colour of its own: there `r` is how strong it is, `g` and `b` how much the ground rises to the east and to the south. */
  put(kind: number, x: number, y: number, z: number, r: number, g: number, b: number, size: number, life = 0) {
    if (this.n === this.most) return;
    const { data } = this.all, o = this.n++ * EACH;
    data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = kind + Math.min(0.999, life); data[o + 4] = r; data[o + 5] = g; data[o + 6] = b; data[o + 7] = size;
  }
  show() { this.all.show(this.n); this.n = 0; }
}
