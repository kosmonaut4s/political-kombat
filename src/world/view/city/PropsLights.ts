import { LIFE_GLSL, luckAt, uLife } from './LifeField';
import { AdditiveBlending, BoxGeometry, type BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, PlaneGeometry, ShaderMaterial } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Disposer } from '@/game/arenas/kit';
import { SIGNAL_GLSL } from './PropsFurniture';
import { EACH, HEAD, type Things } from './PropsNear';
import { DUSK_GLSL, fog, type Own } from './PropsTrees';
import { GLOW_GLSL, type Shared } from './shared';

/** Metres from which a post is only a stick with a head. */
export const PLAIN = 58;
const CLEAR_GLSL = 'float clear() { return exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ); }';

export interface Lights { post: BufferGeometry; stick: ShaderMaterial; quad: BufferGeometry; halo: ShaderMaterial; hood: BufferGeometry; cone: ShaderMaterial; puffs: BufferGeometry; steam: ShaderMaterial; flies: BufferGeometry; fly: ShaderMaterial }

export function makeLights(d: Disposer, s: Shared, own: Own): Lights {
  const { uTime, uGlow, uCalm } = s.uniforms, numbered = (g: BufferGeometry, i: number) => { g.setAttribute('aPart', new Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(i), 1)); return g; }, join = (l: BufferGeometry[]) => { const g = mergeGeometries(l); for (const p of l) p.dispose(); return g; };
  const add = { transparent: true, depthWrite: false, blending: AdditiveBlending, fog: true } as const;

  // stick, arm and head of every post in one shape; the shader puts them together as its kind needs them
  const post = join([numbered(new CylinderGeometry(0.7, 1, 1, 4, 1, true).translate(0, 0.5, 0), 0), numbered(new CylinderGeometry(1, 1, 1, 3, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), 1), numbered(new BoxGeometry(1, 1, 1), 2)]);
  const stick = d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uLife, uAt: own.uAt, ...fog() }, fog: true, side: DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 aAt, aBy; attribute float aPart; uniform vec2 uAt; varying vec3 vC;
      ${GLOW_GLSL} ${DUSK_GLSL} ${LIFE_GLSL}
      #include <fog_pars_vertex>
      void main() {
        float d = distance( aAt.xz, uAt ), h = aBy.x, k = aBy.y, c = cos( aAt.w ), s = sin( aAt.w ), r = max( 0.05, d * 0.0006 );
        vec3 p = position;
        if ( aPart < 0.5 ) p *= vec3( r, k == 0.0 ? h - 0.3 : h, r );
        else if ( aPart < 1.5 ) p = k == 1.0 ? vec3( p.xy * r, p.z * ${HEAD.reach} ) + vec3( 0.0, h - 0.7 * ( 1.0 - p.z ), 0.0 ) : vec3( 0.0 );
        else p = k == 0.0 ? p * vec3( 0.4, 0.52, 0.4 ) + vec3( 0.0, h, 0.0 ) : k == 1.0 ? p * vec3( 0.3, 0.1, 0.8 ) + vec3( 0.0, h, ${HEAD.reach} ) : k == 3.0 ? p * vec3( 0.36, 1.0, 0.2 ) + vec3( 0.0, h - 0.5, 0.1 ) : vec3( 0.0 );
        vec3 n = vec3( normal.x * c + normal.z * s, normal.y, normal.z * c - normal.x * s );
        vC = vec3( 0.05, 0.055, 0.065 ) * dusk( n, glowAt( aAt.xz ), p.y, 1.0 );
        if ( aPart > 1.5 && k < 1.5 ) vC += woken( lifeAt( aAt.xz ).r, luckAt( aAt.xz ) ) * mix( vec3( 1.1, 1.75, 2.2 ), vec3( 0.7, 0.58, 0.4 ), aBy.z );
        vec4 mvPosition = modelViewMatrix * vec4( aAt.xyz + vec3( p.x * c + p.z * s, p.y, p.z * c - p.x * s ), 1.0 );
        gl_Position = d < ${PLAIN}.0 ? vec4( 0.0, 0.0, 2.0, 1.0 ) : projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: 'varying vec3 vC;\n#include <fog_pars_fragment>\nvoid main() { gl_FragColor = vec4( vC, 1.0 );\n#include <fog_fragment>\n}',
  }));

  // a glow around every lamp. Its own numbers are a colour, or for a traffic light the way it looks and its time; the last one is its size, below 0 for a traffic light
  const halo = d.add(new ShaderMaterial({
    ...add, uniforms: { uTime, uLife, ...fog() },
    vertexShader: /* glsl */`
      attribute vec4 aAt, aBy; uniform float uTime; varying vec2 vUv; varying vec3 vC;
      ${SIGNAL_GLSL} ${LIFE_GLSL}
      #include <fog_pars_vertex>
      void main() {
        vec3 at = aAt.xyz; vC = aBy.rgb; float size = abs( aBy.w );
        if ( aBy.w < 0.0 ) {
          vec3 on = signal( aBy.z ); at.y += dot( on, vec3( 0.29, 0.0, - 0.29 ) );
          vC = ( vec3( 1.0, 0.04, 0.02 ) * on.r + vec3( 1.0, 0.36, 0.01 ) * on.g + vec3( 0.03, 1.0, 0.42 ) * on.b ) * 0.8 * smoothstep( - 0.1, 0.5, dot( normalize( cameraPosition.xz - at.xz ), aBy.xy ) );
        }
        vec4 mvPosition = modelViewMatrix * vec4( at, 1.0 ); float d = - mvPosition.z;
        mvPosition.xyz *= 1.0 - min( 0.35 / max( d, 0.5 ), 0.5 ); mvPosition.xy += position.xy * size * ( 1.0 + min( d, 400.0 ) * 0.0035 );
        // aAt.w: when its lamp wakes up
        vC *= smoothstep( 0.6, 5.0, d ) * woken( lifeAt( aAt.xz ).r, aAt.w ); vUv = position.xy * 2.0; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying vec3 vC;
      #include <fog_pars_fragment>
      ${CLEAR_GLSL}
      void main() { float r = length( vUv ), a = pow( max( 0.0, 1.0 - r ), 2.6 ) * 0.42 + 0.9 * exp( - r * r * 46.0 ); gl_FragColor = vec4( vC * a * ( 0.35 + 0.65 * clear() ), 1.0 ); }`,
  }));

  const cone = d.add(new ShaderMaterial({
    ...add, side: DoubleSide, uniforms: { uLife, ...fog() },
    vertexShader: /* glsl */`${LIFE_GLSL}
      attribute vec4 aAt, aBy; varying vec3 vN, vV; varying float vDown, vK;
      #include <fog_pars_vertex>
      void main() {
        float c = cos( aAt.w ), s = sin( aAt.w ), reach = aBy.y * ${HEAD.reach}, wide = mix( 1.9, 4.3, aBy.y ), high = aBy.x + 0.2;
        vec3 p = vec3( position.x * wide, position.y * high, position.z * wide ), n = normalize( vec3( position.x * high, wide * 0.9 * length( position.xz ), position.z * high ) );
        vec4 mvPosition = modelViewMatrix * vec4( aAt.xyz + vec3( s * reach, aBy.x - 0.05, c * reach ) + p, 1.0 );
        vDown = - position.y; vN = normalMatrix * n; vV = - mvPosition.xyz; vK = woken( lifeAt( aAt.xz ).r, luckAt( aAt.xz ) ) * ( 1.0 - aBy.z ) * smoothstep( 1.5, 9.0, - mvPosition.z ) * ( 1.0 - smoothstep( 44.0, 58.0, - mvPosition.z ) );
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vN, vV; varying float vDown, vK;
      #include <fog_pars_fragment>
      void main() { float f = abs( dot( normalize( vN ), normalize( vV ) ) ); gl_FragColor = vec4( vec3( 0.085, 0.16, 0.25 ) * f * f * f * exp( - vDown * 2.2 ) * ( 1.0 - vDown ) * vK, 1.0 ); }`,
  }));

  // steam from below the road: each hole has six puffs, one after the other
  const steam = d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, ...fog() }, transparent: true, depthWrite: false, fog: true,
    vertexShader: /* glsl */`
      attribute vec4 aAt, aBy; attribute float aPart; uniform float uTime; varying vec2 vUv; varying vec3 vC; varying float vA, vLife;
      ${GLOW_GLSL}
      #include <fog_pars_vertex>
      void main() {
        float own = aBy.w, t = uTime * 0.17 + own * 7.0 + aPart / 6.0, a = floor( t ) * 2.4 + aPart * 1.9; vLife = fract( t );
        vec3 at = aAt.xyz + vec3( sin( a ) * 0.12 + vLife * vLife * 1.1, 0.1 + vLife * ( 3.2 + own * 1.4 ), cos( a ) * 0.12 + vLife * vLife * 0.5 );
        vec4 mvPosition = modelViewMatrix * vec4( at, 1.0 ); float r = a + vLife * 0.9, size = 0.3 + vLife * 1.6;
        mvPosition.xy += mat2( cos( r ), sin( r ), - sin( r ), cos( r ) ) * position.xy * 2.0 * size;
        vUv = position.xy * 2.0; vC = vec3( 0.17, 0.14, 0.32 ) + glowAt( aAt.xz ) * 0.55 + vec3( 1.1, 0.38, 0.06 ) * pow( max( 1.0 - vLife, 0.0 ), 5.0 ); vA = smoothstep( 0.0, 0.12, vLife ) * pow( max( 1.0 - vLife, 0.0 ), 1.3 ) * 0.5 * smoothstep( 1.0, 5.0, - mvPosition.z );
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying vec3 vC; varying float vA, vLife;
      #include <fog_pars_fragment>
      void main() {
        vec2 p = vUv * 3.1 + vLife * 2.0; float r = length( vUv ), n = sin( p.x * 1.7 + sin( p.y * 2.3 ) ) * sin( p.y * 1.9 + sin( p.x * 1.6 + 2.0 ) ) * 0.5 + 0.5;
        gl_FragColor = vec4( vC, vA * ( 1.0 - smoothstep( 0.1, 1.0, r + n * 0.35 ) ) );
        #include <fog_fragment>
      }`,
  }));
  // fireflies above the mushrooms: each wanders on a loop of its own and lights up now and then
  const fly = d.add(new ShaderMaterial({
    ...add, uniforms: { uTime, uCalm, ...fog() },
    vertexShader: /* glsl */`
      attribute vec4 aAt, aBy; attribute float aPart; uniform float uTime, uCalm; varying vec2 vUv; varying vec3 vC;
      #include <fog_pars_vertex>
      void main() {
        float own = fract( aPart * 0.618 + aAt.w * 3.1 ), t = uTime * ( 0.24 + 0.2 * own ) + own * 50.0;
        vec3 at = aAt.xyz + vec3( sin( t ) * ( 1.2 + 2.6 * own ), 0.45 + 2.3 * own * own + 0.35 * sin( t * 1.7 ), sin( t * 0.77 + own * 9.0 ) * 3.4 );
        vec4 mvPosition = modelViewMatrix * vec4( at, 1.0 ); float need = - mvPosition.z * 0.0045, size = max( 0.055, need );
        mvPosition.xy += position.xy * 2.0 * size; vUv = position.xy * 2.0;
        vC = mix( vec3( 1.5, 2.1, 0.3 ), vec3( 0.2, 2.0, 1.6 ), step( 0.6, own ) ) * pow( max( 0.5 + 0.5 * sin( uTime * ( 0.7 + own ) + own * 60.0 ), 0.0 ), 3.0 ) * min( 1.0, 0.055 / size + 0.3 ) * ( 1.0 - uCalm );
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying vec3 vC;
      #include <fog_pars_fragment>
      ${CLEAR_GLSL}
      void main() { float r = dot( vUv, vUv ); gl_FragColor = vec4( vC * max( 0.0, exp( - r * 4.5 ) - 0.011 ) * clear(), 1.0 ); }`,
  }));
  return { flies: join(Array.from({ length: 12 }, (_, i) => numbered(new PlaneGeometry(1, 1), i))), fly, post, stick, quad: new PlaneGeometry(1, 1), halo, hood: new CylinderGeometry(0.05, 1, 1, 32, 1, true).translate(0, -0.5, 0), cone, puffs: join(Array.from({ length: 6 }, (_, i) => numbered(new PlaneGeometry(1, 1), i))), steam };
}

/** The glows of all lamps of a chunk. */
export function halosOf(t: Things): Float32Array {
  const out: number[] = [], each = (list: Float32Array, f: (i: number, x: number, y: number, z: number, s: number, c: number) => void) => { for (let i = 0; i < list.length; i += EACH) f(i, list[i], list[i + 1], list[i + 2], Math.sin(list[i + 3]), Math.cos(list[i + 3])); };
  const lamp = (x: number, y: number, z: number, calm: number, size: number, luck: number) => out.push(x, y, z, luck, ...(calm ? [0.34, 0.27, 0.17, size * 0.5] : [0.26, 0.5, 0.78, size]));
  each(t.lantern, (i, x, y, z) => lamp(x, y + HEAD.lantern, z, t.lantern[i + 6], 3.4, luckAt(x, z)));
  each(t.whip, (i, x, y, z, s, c) => lamp(x + s * HEAD.reach, y + HEAD.whip - 0.05, z + c * HEAD.reach, t.whip[i + 6], 4.4, luckAt(x, z)));
  // the lamps in the grass that shine up into some of the trees
  each(t.tree, (i, x, y, z, s, c) => { const a = t.tree[i + 7]; if (a > 2) out.push(x + s * 0.7, y + 0.15, z + c * 0.7, luckAt(x, z), ...(a === 3 ? [0.1, 0.5, 1] : a === 4 ? [0.45, 0.12, 1.1] : [1, 0.07, 0.5]), 1.2); });
  each(t.flagpole, (i, x, y, z) => out.push(x, y + 9.04, z, luckAt(x, z), 0.3, 0.34, 0.42, t.flagpole[i + 6] ? 0.5 : 1.1));
  each(t.signal, (i, x, y, z, s, c) => out.push(x + s * 0.3, y + 2.98, z + c * 0.3, luckAt(x, z), s, c, t.signal[i + 7], t.signal[i + 6] ? -0.7 : -1.5));
  return new Float32Array(out);
}
