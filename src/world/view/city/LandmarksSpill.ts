import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { GATE } from '../../city/places';
import { CELLS, CHUNK, type Chunk } from '../../core/chunk';
import { type Festival, FESTIVAL_GROUND } from './LandmarksFestival';
import { uStill } from './shared';

/** Squares of the ground (every five metres) around the gate that its floodlights reach. */
const FROM = [24, 1], TO = [43, 20];

/** The ground around the gate once more, a finger's breadth higher, for the light that falls on it. */
export function spill({ cx, cz, heights }: Chunk): BufferGeometry {
  const w = TO[0] - FROM[0] + 1, h = TO[1] - FROM[1] + 1, at = new Float32Array(w * h * 3), own = new Float32Array(w * h * 2), index = new Uint16Array((w - 1) * (h - 1) * 6), side = CHUNK / CELLS, s = Math.sin(GATE.turn), c = Math.cos(GATE.turn);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
    const x = cx * CHUNK + (FROM[0] + i) * side, z = cz * CHUNK + (FROM[1] + j) * side, dx = x - GATE.x, dz = z - GATE.z;
    at.set([x, heights[(FROM[1] + j) * (CELLS + 1) + FROM[0] + i] + 0.03, z], k * 3); own.set([dx * c - dz * s, dx * s + dz * c], k * 2);
  }
  for (let j = 0, k = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++, k += 6) { const nw = j * w + i, sw = nw + w; index.set([nw, sw, nw + 1, nw + 1, sw, sw + 1], k); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('uv', new BufferAttribute(own, 2)); g.setIndex(new BufferAttribute(index, 1));
  return g;
}

/** Warm pools before every column, more of it inside the passages, and what comes out of the two houses. During the festival they have its colours. */
export const spillLook = (d: Disposer, { gate, on }: Festival): ShaderMaterial => d.add(new ShaderMaterial({
  uniforms: { uNow: gate, uFest: on, uStill },
  transparent: true, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  vertexShader: 'varying vec2 vP; varying float vFar; void main(){ vP = uv; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vFar = -p.z; gl_Position = projectionMatrix * p; }',
  fragmentShader: `varying vec2 vP; varying float vFar;
    ${FESTIVAL_GROUND}
    float outside( vec2 p, vec2 size ){ return length( max( abs( p ) - size, 0.0 ) ); }
    void main(){
      float gate = outside( vP, vec2( 15.0, 5.0 ) ), pools = 0.7 + 0.3 * cos( ( abs( vP.x ) - 3.715 ) * 1.095 );
      float l = exp( - gate * 0.42 ) * mix( 1.0, pools, smoothstep( 0.0, 1.5, gate ) ) + 0.35 * exp( - gate * 0.13 );
      l += 0.55 * exp( - outside( vec2( abs( vP.x ) - 25.6, vP.y - 14.0 ), vec2( 5.0, 8.6 ) ) * 0.55 );
      vec3 c = vec3( 1.0, 0.45, 0.15 ) * ( 1.0 - uFest ); for ( int i = 0; i < 2; i ++ ) if ( uNow[ i ].z * uFest > 0.001 ) c += thrown( int( uNow[ i ].x + 0.5 ), uNow[ i ].y, vP ) * uNow[ i ].z * uFest;
      gl_FragColor = vec4( 0.3 * c * l * exp( - vFar * vFar * 0.0000044 ), 1.0 ); }`,
}));
