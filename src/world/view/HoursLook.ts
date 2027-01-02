import { ShaderMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { uStill } from './city/shared';

/** What is behind the door to room 12: a corridor of an office with doors on both sides, and no end. It only exists in the opening: every point of it looks along the ray that meets it. */
export function corridorLook(d: Disposer, time: { value: number }, power: { value: number }): ShaderMaterial {
  return d.add(new ShaderMaterial({
    uniforms: { uTime: time, uPower: power, uStill }, vertexShader: 'varying vec3 vP, vEye; void main() { vP = position; vEye = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */`
      uniform float uTime, uPower, uStill; varying vec3 vP, vEye;
      const float WIDE = 1.15, HIGH = 2.55, EACH = 2.8;
      float dice( float n ) { return fract( sin( n * 127.1 ) * 43758.5 ); }
      /** How bright the lamp above this stretch is: one of them never was repaired. */
      float lamp( float deep ) { float n = floor( deep / EACH ), broken = step( 0.72, dice( n + 3.0 ) ) * ( 1.0 - uStill ); return mix( 1.0, 0.25 + 0.75 * step( 0.35, dice( floor( uTime * 11.0 ) + n * 7.0 ) ), broken ); }
      void main() {
        vec3 to = normalize( vP - vEye ), far = vec3( to.x > 0.0 ? 1.0 : -1.0, to.y > 0.0 ? 1.0 : 0.0, 0.0 ), safe = vec3( abs( to.x ) < 1e-4 ? 1e-4 : to.x, abs( to.y ) < 1e-4 ? 1e-4 : to.y, 1.0 );
        float side = ( far.x * WIDE - vP.x ) / safe.x, flat_ = ( far.y * HIGH - vP.y ) / safe.y, way = min( side, flat_ ), deep = - ( vP + to * way ).z, part = fract( deep / EACH ), soft = 0.004 + way * 0.0035; vec3 at = vP + to * way, c; float lit = lamp( deep ), from = ( part - 0.5 ) * EACH;
        float near = exp( - from * from * 0.9 );
        if ( side < flat_ ) {
          // green up to the shoulder, as it is easy to wipe, a rail of wood, and a door in every stretch
          c = mix( vec3( 0.15, 0.24, 0.20 ), vec3( 0.55, 0.56, 0.50 ), smoothstep( 1.28 - soft, 1.28 + soft, at.y ) ); c = mix( c, vec3( 0.20, 0.10, 0.045 ), 1.0 - smoothstep( 0.045, 0.045 + soft, abs( at.y - 1.28 ) ) );
          float frame = max( abs( from ) - 0.56, at.y - 2.14 ), door = max( abs( from ) - 0.49, at.y - 2.06 ), pane = max( abs( from ) - 0.20, abs( at.y - 1.58 ) - 0.20 ), sign = max( abs( from - 0.80 * far.x ) - 0.09, abs( at.y - 1.62 ) - 0.06 );
          c = mix( vec3( 0.26, 0.27, 0.28 ), c, smoothstep( 0.0, soft, frame ) ); c = mix( vec3( 0.34, 0.25, 0.15 ), c, smoothstep( 0.0, soft, door ) ); c *= 0.35 + 0.9 * near * lit + 0.35 * ( at.y / HIGH );
          c = mix( vec3( 0.62, 0.74, 0.60 ) * step( 0.4, dice( floor( deep / EACH ) + far.x * 9.0 ) ) + 0.05, c, smoothstep( 0.0, soft, pane ) ); c = mix( vec3( 0.75, 0.74, 0.66 ) * ( 0.3 + 0.7 * lit ), c, smoothstep( 0.0, soft, sign ) );
        } else if ( far.y > 0.5 ) {
          float tube = max( abs( at.x ) - 0.16, abs( from ) - 0.62 ); c = vec3( 0.42, 0.42, 0.39 ) * ( 0.35 + 0.5 * near * lit ); c = mix( vec3( 1.9, 2.1, 1.85 ) * ( 0.12 + lit ), c, smoothstep( 0.0, soft, tube ) ); c += vec3( 0.5, 0.56, 0.5 ) * lit * exp( - max( tube, 0.0 ) * 7.0 );
        } else {
          // linoleum: it has been waxed every night since it was laid
          float worn = 1.0 - smoothstep( 0.1, 0.75, abs( at.x ) ); c = vec3( 0.13, 0.10, 0.075 ) * ( 0.4 + 0.8 * near * lit ) * ( 0.85 + 0.3 * worn ); c += vec3( 0.55, 0.62, 0.55 ) * lit * ( 0.25 + 0.5 * worn ) * exp( - at.x * at.x * 16.0 ) * ( 1.0 - smoothstep( 0.5, 0.9, abs( from ) ) );
        }
        c = mix( vec3( 0.50, 0.60, 0.52 ), c, exp( - way * 0.055 ) ); gl_FragColor = vec4( c * uPower, 1.0 );
      }`,
  })) as ShaderMaterial;
}
