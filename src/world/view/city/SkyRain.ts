import { AdditiveBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Vector3, Vector4 } from 'three';
import { RUN, STAIR } from '../../under/area';
import { doorNear, HOUSE } from '../../under/doors';
import type { Disposer } from '@/game/arenas/kit';
import type { QualityProfile } from '@/game/rendering/quality';
import { Rng } from '@/utils/random';
import { type Frame, GLOW_GLSL, type Shared } from './shared';

/** Metres of the box around the eyes in which drops are drawn, and of the square around the player with splashes. */
const BOX = [26, 15, 26] as const, SQUARE = 20;
const MOST = { drops: 1700, rings: 330 };

/** The nearest stairs to the stations: `door` is their mouth and direction, `way` how far along them a place lies and how far across. Under their house it is dry. */
const DOOR = /* glsl */`uniform vec4 uDoor; uniform float uStreet; vec2 way( vec2 at ) { at -= uDoor.xy; return vec2( dot( at, uDoor.zw ), abs( at.x * uDoor.w - at.y * uDoor.z ) ); }`, half = (STAIR.half + STAIR.wall).toFixed(2), end = (RUN + STAIR.flat + STAIR.wall).toFixed(2);
/** Into the space of the studio of the news (view/LageShow.ts): it does not rain in there either. Far away as long as there is none. */
export const DRY = { value: new Matrix4().makeTranslation(0, 1e6, 0) };
/** A light rain. The drops and splashes belong to places in the world: whoever walks passes them, and what is left behind comes back in front. */
export class SkyRain {
  readonly meshes: Mesh[];
  private readonly uAt = { value: new Vector3() }; /** into the space of the airship: it does not rain in its lounge */ private readonly uDry = { value: new Matrix4() };
  private readonly uDoor = { value: new Vector4(1e6, 1e6, 0, 1) }; private readonly uStreet = { value: 0 };

  constructor(d: Disposer, { uniforms: { uTime, uGlow } }: Shared) {
    const rng = new Rng(8), quad = d.add(new PlaneGeometry(2, 2)), uniforms = { uTime, uGlow, uAt: this.uAt, uDry: this.uDry, uHall: DRY, uDoor: this.uDoor, uStreet: this.uStreet };
    const make = (n: number, vertexShader: string, fragmentShader: string) => {
      const g = d.add(new InstancedBufferGeometry());
      g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('aSeed', new InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => rng.next()), 4));
      const m = new Mesh(g, d.add(new ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, vertexShader, fragmentShader })));
      m.frustumCulled = false; m.renderOrder = 20;
      return m;
    };
    this.meshes = [
      make(MOST.drops, /* glsl */`${GLOW_GLSL} ${DOOR}
        attribute vec4 aSeed; varying vec2 vUv; varying vec3 vC; uniform float uTime; uniform vec3 uAt; uniform mat4 uDry, uHall;
        const vec3 BOX = vec3( ${BOX.map((v) => v.toFixed(1)).join(', ')} );
        void main() {
          vUv = position.xy;
          vec3 v = vec3( 0.9, -9.5, 0.5 ) * ( 0.85 + 0.4 * aSeed.w ), eye = cameraPosition + vec3( 0.0, uAt.y, 0.0 ), p = mod( aSeed.xyz * BOX + v * uTime - eye, BOX ) - BOX * 0.5;
          vec3 e = abs( p / BOX ) * 2.0, light = min( glowAt( p.xz + eye.xz ), vec3( 1.5 ) );
          // p is the middle of a drop: the box is larger than the lounge by half a drop, or the tips would come through its floor
          vec3 room = abs( ( uDry * vec4( cameraPosition + p, 1.0 ) ).xyz - vec3( 0.0, 2.6, 7.6 ) ) - vec3( 2.95, 1.95, 12.6 ), hall = ( uHall * vec4( eye + p, 1.0 ) ).xyz; float inside = step( length( hall.xz / vec2( 6.3, 4.75 ) ), 1.0 ) * step( abs( hall.y - 2.0 ), 2.0 );
          vec2 in_ = way( cameraPosition.xz + p.xz ); float under = step( ${RUN.toFixed(2)}, in_.x ) * step( in_.x, ${end} ) * step( in_.y, ${half} ) * step( eye.y + p.y, uStreet + ${HOUSE[1].toFixed(1)} );
          vec3 mv = mat3( viewMatrix ) * p, vv = normalize( mat3( viewMatrix ) * v ), side = normalize( cross( vv, mv ) );
          // never thinner than a pixel, or it would flicker; what is wider than it should be is weaker for it
          float far = length( mv ), thin = 0.0035, wide = max( thin, far * 0.0011 );
          vC = ( vec3( 0.15, 0.18, 0.32 ) + light * 1.25 ) * ( thin / wide ) * smoothstep( 0.8, 3.0, far ) * ( 1.0 - smoothstep( 0.7, 1.0, max( e.x, max( e.y, e.z ) ) ) ) * step( 0.0, max( room.x, max( room.y, room.z ) ) ) * ( 1.0 - under ) * ( 1.0 - inside );
          gl_Position = projectionMatrix * vec4( mv + vv * position.y * ( 0.09 + 0.12 * aSeed.w ) + side * position.x * wide, 1.0 );
        }`, 'varying vec2 vUv; varying vec3 vC; void main() { gl_FragColor = vec4( vC * ( 1.0 - abs( vUv.x ) ) * ( 1.0 - vUv.y * vUv.y ), 1.0 ); }'),
      make(MOST.rings, /* glsl */`${GLOW_GLSL} ${DOOR}
        attribute vec4 aSeed; varying vec2 vUv; varying vec3 vC; varying float vAge; uniform float uTime; uniform vec3 uAt;
        const float S = ${SQUARE.toFixed(1)};
        void main() {
          vUv = position.xy;
          float turn = uTime / ( 0.3 + 0.25 * aSeed.w ) + aSeed.z * 7.0, n = floor( turn ); vAge = turn - n;
          vec2 at = mod( fract( aSeed.xy + n * vec2( 0.7549, 0.5698 ) ) * S - uAt.xz, S ) - S * 0.5;
          vec2 in_ = way( at + uAt.xz ); vC = ( 1.0 - step( 0.0, in_.x ) * step( in_.x, ${end} ) * step( in_.y, ${half} ) ) * pavedAt( at + uAt.xz ) * ( vec3( 0.1, 0.12, 0.21 ) + min( glowAt( at + uAt.xz ), vec3( 1.5 ) ) * 0.55 ) * ( 1.0 - vAge ) * ( 1.0 - vAge * 0.4 ) * ( 1.0 - smoothstep( 0.6, 1.0, length( at ) / S * 2.0 ) );
          gl_Position = projectionMatrix * viewMatrix * vec4( vec3( at.x + uAt.x, 0.015, at.y + uAt.z ) + vec3( position.x, 0.0, position.y ) * ( 0.02 + ( 0.04 + 0.08 * aSeed.w * aSeed.w ) * sqrt( vAge ) ), 1.0 );
        }`, 'varying vec2 vUv; varying vec3 vC; varying float vAge; void main() { float r = length( vUv ), w = max( 0.05, fwidth( r ) * 0.9 ), o = ( r - 0.84 ) / w, i = ( r - 0.5 ) / w; gl_FragColor = vec4( vC * ( ( exp( - o * o ) + 0.3 * exp( - i * i ) * vAge ) * min( 1.0, 0.075 / w ) + 1.3 * exp( - r * r * 40.0 ) * ( 1.0 - vAge ) * ( 1.0 - vAge ) ), 1.0 ); }'),
    ];
  }
  quality(q: QualityProfile) { for (const [i, n] of [MOST.drops, MOST.rings].entries()) (this.meshes[i].geometry as InstancedBufferGeometry).instanceCount = Math.round(n * Math.min(1, q.particles * q.particles * 1.4)); }
  update({ x, z, floor }: Frame, ship: Matrix4) { this.uAt.value.set(x, floor, z); this.uDry.value.copy(ship).invert(); const d = doorNear(x, z, 60); if (d) { this.uDoor.value.set(d.mouth.x, d.mouth.z, Math.sin(d.yaw), Math.cos(d.yaw)); this.uStreet.value = d.mouth.y; } }
}
