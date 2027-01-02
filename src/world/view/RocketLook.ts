import { AdditiveBlending, type BufferGeometry, Color, DoubleSide, type IUniform, type Mesh, type MeshStandardMaterial, ShaderMaterial, type Texture, Vector3 } from 'three';
import { loadModel, releaseModel } from '@/game/engine/assets';
import type { Disposer } from '@/game/arenas/kit';
import { PAD, TOWER } from '../rocket/plan';
import { fog } from './city/LifeShape';
import { DUSK_GLSL } from './city/PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uStill } from './city/shared';
import { RELIEF } from './VoteLook';

/** The files of assets/rocket: one shape each, and all but the tower with three pictures (colour, slopes, and how rough and how much metal). */
export type Model = 'rocket' | 'tower' | 'engine' | 'panel' | 'helmet' | 'oxygen' | 'suit';
export interface Piece { shape: BufferGeometry; maps: readonly [Texture, Texture, Texture] | null }
/** Whoever takes one gives it back with the disposer. */
export async function piece(d: Disposer, name: Model): Promise<Piece> {
  const path = `assets/rocket/${name}.glb`, { scene } = await loadModel(path); d.add({ dispose: () => releaseModel(path) });
  let found: Mesh | null = null; scene.traverse((o) => { if ((o as Mesh).isMesh) found = o as Mesh; }); const m = found as Mesh | null; if (!m) throw new Error(`Modell fehlt: ${name}`);
  const { map, normalMap, roughnessMap } = m.material as MeshStandardMaterial; return { shape: m.geometry, maps: map && normalMap && roughnessMap ? [map, normalMap, roughnessMap] : null };
}

/** Four floodlights at the edge of the stand, seen from the axis of the rocket, and their colours. */
export const FLOODS: readonly (readonly [number, number, number])[] = [[-5.6, 0.7, 8], [13.6, 0.7, 8], [-5.6, 0.7, -8], [13.6, 0.7, -8]];
const HUES: readonly (readonly [number, number, number])[] = [[1, 0.86, 0.68], [0.3, 0.8, 1], [1, 0.3, 0.72], [0.55, 0.6, 1]];
/** What all of it shares. `uUp`, `uSide`: how far the rocket is built; `uWeld`: 1 while something is put in; `uFire`: the engines; `uFlood`: the floodlights; `uRise`: metres it has taken off. */
export const site = () => ({ uUp: { value: 0 }, uSide: { value: 0 }, uWeld: { value: 0 }, uFire: { value: 0 }, uFlood: { value: 1 }, uRise: { value: 0 } });
export type Site = ReturnType<typeof site>;
const uFloods = { value: FLOODS.map((p) => new Vector3(...p)) }, uHues = { value: HUES.map((c) => new Vector3(...c)) };
const common = ({ uniforms: { uTime, uGlow, uHaze }, around }: Shared, s: Site): Record<string, IUniform> => ({ uTime, uGlow, uHaze, uStill, uFloods, uHues, ...s, ...around, ...fog() });

/** `vAt`: metres from the foot of the axis, where the floodlights are known; `vSpot`: the same in the world. */
const LIGHT = /* glsl */`
uniform vec3 uHaze, uFloods[ 4 ], uHues[ 4 ]; uniform float uTime, uStill, uUp, uSide, uWeld, uFire, uFlood, uRise; varying vec3 vSpot, vAt, vN;
#include <fog_pars_fragment>
${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL}
/** Paint and metal at night, between the floodlights, the city and the fire below. */
vec3 shine( vec3 skin, float metal, float rough, float ao, vec3 n, vec3 to ) {
  vec3 r = reflect( - to, n ), g = glowAt( vSpot.xz + n.xz * 0.8 ), f0 = mix( vec3( 0.04 ), skin, metal ), paint = skin * ( 1.0 - 0.85 * metal );
  float rim = pow( clamp( 1.0 - dot( n, to ), 0.0, 1.0 ), 5.0 ); vec3 f = f0 + ( max( vec3( 1.0 - rough ), f0 ) - f0 ) * rim;
  vec4 city = cityIn( vSpot, r, 1.0 + 4.5 * rough ); vec3 sky = mix( uHaze * 0.6, vec3( 0.07, 0.07, 0.17 ) + uHaze * 0.6, smoothstep( -0.1, 0.5, r.y ) ), seen = mix( sky, city.rgb, city.a );
  vec3 c = paint * dusk( n, g, max( 0.0, vAt.y ), ao ) * 1.05 + f * seen * ao * 1.3;
  for ( int i = 0; i < 4; i++ ) {
    vec3 d = uFloods[ i ] - vAt; float far = dot( d, d ); vec3 way = d * inversesqrt( far ); float face = max( 0.0, dot( n, way ) ) * 15.0 / ( 30.0 + far ), sharp = mix( 260.0, 9.0, rough );
    c += uHues[ i ] * uFlood * face * ao * ( paint + f * pow( max( 0.001, dot( n, normalize( way + to ) ) ), sharp ) * ( 0.4 + sharp * 0.05 ) );
  }
  vec3 fire = vec3( 0.0, uRise - 2.0, 0.0 ) - vAt; float hot = dot( fire, fire );
  return c + vec3( 1.0, 0.5, 0.16 ) * uFire * ( 0.35 + 0.65 * max( 0.0, dot( n, normalize( fire ) ) ) ) * ( paint + f ) * 60.0 / ( 20.0 + hot ) * ( 0.9 + 0.1 * sin( uTime * 41.0 ) );
}`;
const VERTEX = /* glsl */`
uniform vec3 uFoot; varying vec3 vN, vP, vSpot, vAt; varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
  #ifdef TEXTURED
  vUv = uv;
  #endif
  vP = position; vN = mat3( modelMatrix ) * normal; vec4 w = modelMatrix * vec4( position, 1.0 ); vSpot = w.xyz; vAt = w.xyz - uFoot; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const MAPS = /* glsl */`uniform sampler2D tColour, tSlope, tMore; varying vec3 vP; varying vec2 vUv; ${RELIEF}
vec3 skin, orm, n, to;
void read() { skin = texture2D( tColour, vUv ).rgb; orm = texture2D( tMore, vUv ).rgb; vec2 m = texture2D( tSlope, vUv ).rg * 2.0 - 1.0; vec3 q = normalize( cross( dFdx( vSpot ), dFdy( vSpot ) ) ); n = normalize( vN ); n = dot( n, q ) < - 0.2 ? - n : n; n = normalize( n + ( relief( n, m ) - n ) * 0.8 ); to = normalize( cameraPosition - vSpot ); }`;
/** Whether a place of the rocket is there already: the middle grows from below, the four at its sides come at once. */
const BUILT = /* glsl */`bool built() { return length( vP.xz ) > 1.96 && vP.y < 20.5 && vP.y > 3.4 ? vP.y < uSide : vP.y < uUp; }`;

/** The rocket as far as it is built. `foot`: the foot of the axis in the world. */
export const rocketLook = (d: Disposer, s: Shared, state: Site, [colour, slope, more]: NonNullable<Piece['maps']>, foot: { value: Vector3 }) => d.add(new ShaderMaterial({
  uniforms: { ...common(s, state), uFoot: foot, tColour: { value: colour }, tSlope: { value: slope }, tMore: { value: more } }, fog: true, side: DoubleSide, defines: { TEXTURED: 1 }, vertexShader: VERTEX,
  fragmentShader: /* glsl */`${LIGHT} ${MAPS} ${BUILT}
    void main() {
      if ( ! built() ) discard; read();
      // joints of the plates, rivets and the soot of the last test: what a picture of a whole rocket is too coarse for
      float a = atan( vP.z, vP.x ) * 2.5465, near = 1.0 - smoothstep( 0.004, 0.03, fwidth( vP.y ) ); vec2 q = vec2( fract( a ), fract( vP.y / 1.6 ) ), e = min( q, 1.0 - q ) * vec2( 0.7, 1.6 );
      float joint = ( 1.0 - smoothstep( 0.004, 0.014, min( e.x, e.y ) ) ) * near, rivet = ( 1.0 - smoothstep( 0.008, 0.014, length( vec2( min( e.x, e.y ) - 0.05, ( fract( ( e.x < e.y ? vP.y : a * 0.7 ) * 8.0 ) - 0.5 ) / 8.0 ) ) ) ) * near;
      skin *= 1.0 - 0.45 * joint + 0.1 * rivet; skin *= 0.6 * mix( 0.55, 1.0, smoothstep( 0.5, 6.0, vP.y ) ) * ( 0.86 + 0.14 * sin( a * 19.0 + sin( vP.y * 0.9 ) ) * sin( vP.y * 0.37 + a * 3.0 ) );
      vec3 c = shine( skin, orm.b, clamp( orm.g * 0.85, 0.12, 1.0 ), 1.0 - 0.5 * joint, n, to );
      float edge = uUp < 32.5 && length( vP.xz ) < 1.96 ? uUp - vP.y : 9.0; c += vec3( 1.0, 0.45, 0.1 ) * ( 0.15 + 2.2 * uWeld ) * ( 1.0 - smoothstep( 0.0, 0.35, edge ) );
      // lines of light around the tip and the tanks, and the windows
      float line = ( 1.0 - smoothstep( 0.0, 0.05, abs( vP.y - 24.4 ) ) ) + ( 1.0 - smoothstep( 0.0, 0.05, abs( vP.y - 19.2 ) ) ); c += vec3( 0.1, 0.8, 1.0 ) * line * ( 1.1 + 0.5 * sin( uTime * 2.2 ) * ( 1.0 - uStill ) );
      gl_FragColor = vec4( c, 1.0 );
      #include <fog_fragment>
    }`,
}));
/** What is still missing, drawn into the air with light. */
export const ghostLook = (d: Disposer, s: Shared, state: Site, foot: { value: Vector3 }) => d.add(new ShaderMaterial({
  uniforms: { ...common(s, state), uFoot: foot }, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, defines: { GHOST: 1 }, vertexShader: VERTEX.replace('#include <fog_pars_vertex>', '').replace('#include <fog_vertex>', ''),
  fragmentShader: /* glsl */`uniform float uTime, uStill, uUp, uSide; varying vec3 vN, vP, vSpot; ${BUILT}
    void main() {
      if ( built() ) discard; vec3 n = normalize( vN ), to = normalize( cameraPosition - vSpot ); float rim = pow( max( 0.0, 1.0 - abs( dot( n, to ) ) ), 2.0 ), t = uTime * ( 1.0 - uStill );
      float lines = smoothstep( 0.75, 1.0, sin( vP.y * 20.0 - t * 3.0 ) ) * ( 1.0 - smoothstep( 0.05, 0.25, fwidth( vP.y ) ) ), ribs = smoothstep( 0.94, 1.0, cos( atan( vP.z, vP.x ) * 12.0 ) ), sweep = ( 1.0 - smoothstep( 0.0, 1.4, abs( vP.y - mod( t * 7.0, 44.0 ) ) ) );
      gl_FragColor = vec4( vec3( 0.06, 0.6, 1.0 ) * ( 0.05 + 0.8 * rim + 0.14 * lines + 0.2 * ribs + 0.45 * sweep ), 1.0 );
    }`,
}));
/** What lies in the street and the desk: the same light, without the building. */
export const thingLook = (d: Disposer, s: Shared, state: Site, [colour, slope, more]: NonNullable<Piece['maps']>, foot: { value: Vector3 }) => d.add(new ShaderMaterial({
  uniforms: { ...common(s, state), uFoot: foot, tColour: { value: colour }, tSlope: { value: slope }, tMore: { value: more } }, fog: true, side: DoubleSide, defines: { TEXTURED: 1 }, vertexShader: VERTEX,
  fragmentShader: /* glsl */`${LIGHT} ${MAPS}
    void main() { read(); gl_FragColor = vec4( shine( skin, orm.b, clamp( orm.g, 0.08, 1.0 ), orm.r * 0.5 + 0.5, n, to ), 1.0 );
      #include <fog_fragment>
    }`,
}));
/** The tower: steel with old paint, wet, with edges in warning colours and lines of light that climb up its corners. */
export const towerLook = (d: Disposer, s: Shared, state: Site, foot: { value: Vector3 }) => d.add(new ShaderMaterial({
  uniforms: { ...common(s, state), uFoot: foot }, fog: true, side: DoubleSide, vertexShader: VERTEX,
  fragmentShader: /* glsl */`${LIGHT} varying vec3 vP;
    float hash( vec3 p ) { p = fract( p * 0.3183 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
    float cloud( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( hash( i ), hash( i + vec3( 1, 0, 0 ) ), f.x ), mix( hash( i + vec3( 0, 1, 0 ) ), hash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( hash( i + vec3( 0, 0, 1 ) ), hash( i + vec3( 1, 0, 1 ) ), f.x ), mix( hash( i + vec3( 0, 1, 1 ) ), hash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
    void main() {
      vec3 n = normalize( vN ), q = normalize( cross( dFdx( vSpot ), dFdy( vSpot ) ) ), to = normalize( cameraPosition - vSpot ); if ( dot( n, to ) < 0.0 ) n = - n;
      float old = cloud( vP * vec3( 1.7, 0.5, 1.7 ) ) * 0.6 + cloud( vP * 6.0 ) * 0.4, rust = smoothstep( 0.62, 0.8, old ), fine = cloud( vP * 31.0 );
      bool deck = vP.y < ${TOWER.deck.toFixed(1)} + 0.15; vec3 paint = deck ? vec3( 0.2, 0.22, 0.25 ) : mix( vec3( 0.4, 0.42, 0.45 ), vec3( 0.85, 0.24, 0.07 ), step( 0.5, fract( vP.y / 12.24 - 0.35 ) ) );
      // plates of the deck, and a band in black and yellow around its edge
      if ( deck && abs( n.y ) < 0.5 ) { float side = abs( n.x ) > abs( n.z ) ? vP.z : vP.x; vec2 g = vec2( side / 1.45, vP.y / 0.8 ); g = min( fract( g ), 1.0 - fract( g ) ); paint *= 0.55 + 0.45 * smoothstep( 0.0, 0.03, min( g.x, g.y ) ); if ( vP.y > 3.75 && vP.y < 4.2 ) paint = fract( ( side + vP.y ) * 1.1 ) < 0.5 ? vec3( 0.95, 0.62, 0.03 ) : vec3( 0.03 ); }
      paint = mix( paint * ( 0.75 + 0.35 * fine ), vec3( 0.2, 0.085, 0.035 ) * ( 0.6 + fine ), rust * 0.75 );
      vec3 c = shine( paint, mix( 0.35, 0.0, rust ), mix( 0.38, 0.85, rust ) - 0.1 * fine, 1.0, n, to );
      float corner = step( 9.0, vP.y ) * step( ${(TOWER.half * 0.29).toFixed(2)}, abs( vP.z ) ) * step( abs( vP.z ), 2.6 ), climb = fract( vP.y / 9.0 - uTime * 0.45 * ( 1.0 - uStill ) ), lamp = ( 1.0 - smoothstep( 0.0, 0.1, abs( fract( vP.y / 3.06 ) - 0.5 ) ) );
      c += mix( vec3( 0.05, 0.75, 1.0 ), vec3( 1.0, 0.2, 0.7 ), smoothstep( 10.0, 42.0, vP.y ) ) * corner * lamp * ( 0.35 + 2.0 * pow( max( 0.0, climb ), 6.0 ) );
      gl_FragColor = vec4( c, 1.0 );
      #include <fog_fragment>
    }`,
}));
/** The stand: slabs of concrete in rings, scorched in the middle, a target in paint, and a line of light at the edge of every step. */
export const padLook = (d: Disposer, s: Shared, state: Site, foot: { value: Vector3 }) => d.add(new ShaderMaterial({
  uniforms: { ...common(s, state), uFoot: foot }, fog: true, vertexShader: VERTEX,
  fragmentShader: /* glsl */`${LIGHT} varying vec3 vP;
    float hash( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 4758.5 ); }
    float cloud( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
    void main() {
      vec3 n = normalize( vN ), to = normalize( cameraPosition - vSpot ); float r = length( vP.xz ), a = atan( vP.z, vP.x ) / 6.28318, top = step( 0.5, n.y );
      float ring = floor( r / 2.2 ), many = max( 6.0, floor( ring * 7.0 ) ); vec2 cell = vec2( fract( a * many + ring * 0.5 ), fract( r / 2.2 ) ), e = min( cell, 1.0 - cell ) * vec2( 6.28 * r / many, 2.2 ); float gap = ( 1.0 - smoothstep( 0.012, 0.03, min( e.x, e.y ) ) ) * top;
      float fine = cloud( vP.xz * 9.0 + vP.y * 7.0 ) * 0.5 + cloud( vP.xz * 37.0 ) * 0.5, wet = smoothstep( 0.35, 0.7, cloud( vP.xz * 0.55 + 7.0 ) );
      vec3 paint = vec3( 0.25, 0.255, 0.27 ) * ( 0.72 + 0.4 * fine ) * ( 0.9 + 0.2 * hash( vec2( ring, floor( a * many + ring * 0.5 ) ) ) ) * ( 1.0 - 0.7 * gap );
      float scorch = ( 1.0 - smoothstep( 3.0, 11.0, length( vAt.xz ) + 3.0 * cloud( vP.xz * 1.3 ) ) ); paint *= 1.0 - 0.6 * scorch * top;
      // a ring in warning colours and a white one, worn off by feet
      float worn = 0.55 + 0.45 * smoothstep( 0.3, 0.55, fine ), band = step( 11.7, r ) * step( r, 12.25 ) * top * step( ${(PAD.top - 0.05).toFixed(2)}, vP.y ), thin = ( 1.0 - smoothstep( 0.03, 0.05, abs( r - 11.35 ) ) ) * top; paint = mix( paint, fract( a * 72.0 + r * 0.4 ) < 0.5 ? vec3( 0.9, 0.56, 0.03 ) : vec3( 0.035 ), band * worn ); paint = mix( paint, vec3( 0.8 ), thin * worn );
      vec3 c = shine( paint, 0.0, mix( 0.8, 0.12, wet * top ), 1.0 - 0.5 * gap, n, to );
      // the edge of each step: its height says which one it is
      float y = ( ${PAD.top.toFixed(2)} - vP.y ) / ${PAD.rise.toFixed(2)}, edge = ( 1.0 - top ) * step( y, ${PAD.steps}.0 ) * ( 1.0 - smoothstep( 0.12, 0.3, abs( fract( y ) - 0.2 ) ) ), run = 0.55 + 0.45 * sin( a * 50.0 - uTime * 2.4 * ( 1.0 - uStill ) + floor( y ) * 0.9 );
      c += mix( vec3( 0.05, 0.75, 1.0 ), vec3( 1.0, 0.18, 0.62 ), floor( y ) / ${PAD.steps - 1}.0 ) * edge * ( 0.4 + 1.1 * run );
      gl_FragColor = vec4( c, 1.0 );
      #include <fog_fragment>
    }`,
}));

/** The jet below an engine: a cone that is open below, with the knots of light in it. Its own y is 0 at the nozzle and -1 at the end. */
export const jetLook = (d: Disposer, time: { value: number }, state: Pick<Site, 'uFire'>) => d.add(new ShaderMaterial({
  uniforms: { uTime: time, uFire: state.uFire, uHue: { value: new Color(1, 0.55, 0.2) } }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
  vertexShader: 'varying vec3 vP, vN, vTo; void main() { vP = position; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vTo = - p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: /* glsl */`uniform float uTime, uFire; uniform vec3 uHue; varying vec3 vP, vN, vTo;
    void main() {
      float k = - vP.y, a = atan( vP.z, vP.x ), face = abs( dot( normalize( vN ), normalize( vTo ) ) ), lick = 0.72 + 0.28 * sin( a * 5.0 + k * 22.0 - uTime * 46.0 ) * sin( a * 3.0 - k * 9.0 + uTime * 31.0 );
      float knot = 0.75 + 0.5 * pow( max( 0.0, 0.5 + 0.5 * cos( k * 40.0 - uTime * 3.0 ) ), 3.0 ) * ( 1.0 - k ), fade = pow( max( 0.0, 1.0 - k ), 1.4 ) * smoothstep( 0.0, 0.5, face );
      gl_FragColor = vec4( mix( uHue, vec3( 1.0, 0.9, 0.75 ), pow( max( 0.0, 1.0 - k ), 3.0 ) ) * fade * lick * knot * uFire * 1.6, 1.0 );
    }`,
}));
