import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, ShaderMaterial } from 'three';
import { type Relief, RELIEF_GLSL } from './CarsLook';
import { fog } from './PropsTrees';
import type { Line } from './RidesPlan';
import { GLOW_GLSL, type Shared } from './shared';

const NOISE = /* glsl */`
  float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
  float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }`;
/** Something flat of X by Z squares: x from -1 to 1, z from 0 to 1. */
function strip(X: number, Z: number): BufferGeometry {
  const g = new BufferGeometry(), pos: number[] = [], index: number[] = [];
  for (let j = 0; j <= Z; j++) for (let i = 0; i <= X; i++) pos.push((i / X) * 2 - 1, 0, j / Z);
  for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) { const k = j * (X + 1) + i; index.push(k, k + 1, k + X + 1, k + 1, k + X + 2, k + X + 1); }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setIndex(index); return g;
}

/** Metres of water that a boat leaves its mark on. */
const WAKE = 34;
export const wake = () => strip(2, 24);
/** Two arms of foam from the bow, and churned water behind the stern. iAt.y is the height of the water; iTilt: bend of the way, speed, how much of it is there. */
export const wakeLook = ({ uniforms: { uTime, uGlow, uCalm } }: Shared) => new ShaderMaterial({
  uniforms: { ...fog(), uTime, uGlow, uCalm }, fog: true, transparent: true, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  vertexShader: /* glsl */`
    attribute vec4 iAt, iTilt, iNeon; uniform float fogDensity; varying vec2 vP, vW; flat varying float vSpeed; flat varying vec3 vNeon; varying float vPower;
    void main() {
      float d = position.z * ${WAKE}.0, back = d - 3.0, bend = back > 0.0 ? - iTilt.x * back * back * 0.5 : 0.0, x = position.x * ( 1.8 + d * 0.2 ), s = sin( iAt.w ), c = cos( iAt.w );
      vP = vec2( x, d ); vec2 l = vec2( x + bend, - back ); vW = iAt.xz + vec2( l.x * c + l.y * s, l.y * c - l.x * s ); vSpeed = iTilt.y; vNeon = iNeon.rgb;
      vec4 p = viewMatrix * modelMatrix * vec4( vW.x, iAt.y + 0.03, vW.y, 1.0 ); float far = length( p.xyz ); vPower = iTilt.z * exp( - far * far * fogDensity * fogDensity ); gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: /* glsl */`
    ${GLOW_GLSL} ${NOISE} uniform float uTime; varying vec2 vP, vW; flat varying float vSpeed; flat varying vec3 vNeon; varying float vPower;
    void main() {
      float d = vP.y, x = abs( vP.x ), go = smoothstep( 0.4, 4.0, vSpeed ), age = 1.0 - smoothstep( 4.0, ${WAKE}.0, d );
      // foam stays where it was made, so its pattern belongs to the water and not to the boat
      float n = noise( vW * 1.7 + vec2( uTime * 0.13, 0.0 ) ) * 0.6 + noise( vW * 5.3 - vec2( 0.0, uTime * 0.3 ) ) * 0.4;
      float at = 0.35 + 1.25 * smoothstep( 0.0, 4.0, d ) + d * 0.13, wide = 0.12 + d * 0.022, a = ( x - at ) / wide, arm = exp( - a * a ) * age * smoothstep( 0.0, 0.6, d );
      float b = ( x - at + 0.9 + d * 0.03 ) / ( wide * 0.8 ), second = exp( - b * b ) * age * smoothstep( 6.0, 11.0, d ) * 0.5;
      float churn = exp( - x * x / ( 0.5 + d * 0.05 ) ) * smoothstep( 5.0, 7.0, d ) * age * age;
      float foam = ( arm + second ) * smoothstep( 0.32, 0.68, n ) + churn * smoothstep( 0.38, 0.75, n ) * 0.8;
      vec3 light = vec3( 0.1, 0.13, 0.19 ) + min( glowAt( vW ), vec3( 1.5 ) ) * 0.5;
      // the neon along the hull lies on the water beside it
      vec2 q = max( vec2( x - 1.0, abs( d - 3.0 ) - 2.6 ), 0.0 );
      gl_FragColor = vec4( ( light * foam * go * 1.1 + vNeon * 0.2 * exp( - dot( q, q ) * 1.4 ) * smoothstep( 0.0, 2.5, d ) * ( 0.6 + 0.8 * n ) ) * vPower * ( 1.0 - smoothstep( 0.6, 1.0, x / ( 1.8 + d * 0.2 ) ) ), 1.0 );
    }`,
});

/** Two rails along a line, and marks where the tram stops. Its places are those of the world; the height comes from the ground. */
export function rails(line: Line): BufferGeometry {
  const n = Math.round(line.length / 2), g = strip(2, n), p = g.attributes.position, info: number[] = [];
  for (let j = 0; j <= n; j++) {
    const s = (j / n) * line.length, x = line.x(s), z = line.z(s), dx = line.x(s + 1) - line.x(s - 1), dz = line.z(s + 1) - line.z(s - 1), l = Math.hypot(dx, dz) || 1, stop = Math.min(...line.halts.map((h) => { const d = Math.abs(h - s); return Math.min(d, line.length - d); }));
    for (let i = 0; i < 3; i++) { const u = (i - 1) * 1.9; p.setXYZ(j * 3 + i, x - (dz / l) * u, 0, z + (dx / l) * u); info.push(u, s, stop); }
  }
  g.setAttribute('aRail', new Float32BufferAttribute(info, 3)); return g;
}
export const railLook = ({ uniforms: { uTime, uCalm } }: Shared, relief: Relief) => new ShaderMaterial({
  uniforms: { ...fog(), uTime, uCalm, uRelief: { value: relief.texture }, uReach: { value: 200 } }, fog: true, transparent: true, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
  vertexShader: /* glsl */`
    ${RELIEF_GLSL} attribute vec3 aRail; uniform float uReach, uCalm, fogDensity; varying vec3 vRail; varying float vPower;
    void main() {
      vRail = aRail; vec4 w = modelMatrix * vec4( position.x, reliefAt( position.xz ) + 0.03, position.z, 1.0 ), p = viewMatrix * w; float d = length( p.xyz );
      vPower = ( 1.0 - 0.8 * uCalm ) * exp( - d * d * fogDensity * fogDensity ) * ( 1.0 - smoothstep( uReach * 0.6, uReach * 0.85, distance( w.xz, cameraPosition.xz ) ) ); gl_Position = vPower < 0.003 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * p;
    }`,
  fragmentShader: /* glsl */`
    uniform float uTime; varying vec3 vRail; varying float vPower;
    float line( float v, float wide ) { float w = fwidth( v ) + 1e-5, s = max( wide, w ); return ( 1.0 - smoothstep( s * 0.6, s * 1.4, abs( v ) ) ) * min( 1.0, wide / w ); }
    void main() {
      float x = abs( vRail.x ), run = exp( - 9.0 * fract( ( vRail.y - uTime * 11.0 ) / 60.0 ) ), off = ( x - 0.72 ) * 6.0, glow = exp( - off * off );
      vec3 c = vec3( 0.05, 0.42, 0.6 ) * ( line( x - 0.72, 0.035 ) * ( 0.75 + 1.1 * run ) + glow * ( 0.05 + 0.12 * run ) );
      // dashes on both sides where one gets on
      c += vec3( 1.0, 0.5, 0.06 ) * 0.7 * line( x - 1.65, 0.05 ) * step( 0.35, fract( vRail.y * 0.8 ) ) * ( 1.0 - smoothstep( 10.0, 11.5, vRail.z ) );
      gl_FragColor = vec4( c * vPower, 1.0 );
    }`,
});
