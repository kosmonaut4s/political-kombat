import { AdditiveBlending, BufferAttribute, BufferGeometry, type CanvasTexture, DoubleSide, type IUniform, LatheGeometry, type Mesh, type MeshStandardMaterial, RepeatWrapping, ShaderMaterial, type Texture, Vector2, Vector3 } from 'three';
import { loadModel, releaseModel } from '@/game/engine/assets';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { PAD, TOWER } from '../rocket/plan';
import { APRON, CENTRE, CIRCLE, HALL, LAMP, MASTS } from '../rocket/port';
import { fog } from './city/LifeShape';
import { DUSK_GLSL } from './city/PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uStill } from './city/shared';
import { RELIEF } from './VoteLook';

/** The files of assets/rocket: one shape each, and all but the tower with three pictures (colour, slopes, and how rough and how much metal). */
export type Model = 'rocket' | 'tower' | 'engine' | 'panel' | 'helmet' | 'oxygen' | 'suit' | 'gear' | 'box' | 'dish' | 'capsule' | 'power' | 'terminal' | 'rack' | 'pump' | 'barrel' | 'crate' | 'arm' | 'truck' | 'barrier' | 'hangar' | 'port';
export interface Piece { shape: BufferGeometry; maps: readonly [Texture, Texture, Texture] | null; /** what shines by itself */ glow?: Texture | null; /** what belongs to it but has pictures of its own, like the pack of the suit */ also?: Piece[] }
/** Whoever takes one gives it back with the disposer. */
export async function piece(d: Disposer, name: Model): Promise<Piece> {
  const path = `assets/rocket/${name}.glb`, { scene } = await loadModel(path); d.add({ dispose: () => releaseModel(path) });
  const found: Mesh[] = []; scene.updateMatrixWorld(true); scene.traverse((o) => { if ((o as Mesh).isMesh) found.push(o as Mesh); }); if (!found.length) throw new Error(`Modell fehlt: ${name}`);
  const one = ({ geometry: shape, material }: Mesh): Piece => { const { map, normalMap, roughnessMap, emissiveMap } = material as MeshStandardMaterial; return { shape, maps: map && normalMap && roughnessMap ? [map, normalMap, roughnessMap] : null, glow: emissiveMap }; }, first = one(found[0]);
  return name === 'rocket' ? { ...first, shape: d.add(whole(found)) } : { ...first, also: found.slice(1).map(one) };
}
/** The rocket out of its two shapes: the booster is in the file once and stands around the middle four times. `aOwn`: how open each corner lies, and 1 for a booster. */
function whole(parts: readonly Mesh[]): BufferGeometry {
  const sets = parts.flatMap((m) => (m.name === 'booster' ? [0, 1, 2, 3] : [-1]).map((k) => ({ g: m.geometry, size: m.matrixWorld.elements[0], turn: Math.max(0, k), side: k >= 0 ? 255 : 0 }))), n = sets.reduce((s, { g }) => s + g.attributes.position.count, 0), many = sets.reduce((s, { g }) => s + g.index!.count, 0);
  const at = new Float32Array(n * 3), face = new Int8Array(n * 4), uv = new Uint16Array(n * 2), own = new Uint8Array(n * 4), index = new Uint32Array(many); let v = 0, i = 0;
  for (const { g, size, turn, side } of sets) {
    const { position: p, normal: q, uv: u, color: c } = g.attributes, [co, si] = [[1, 0], [0, -1], [-1, 0], [0, 1]][turn]; for (let k = 0; k < g.index!.count; k++) index[i++] = g.index!.getX(k) + v; uv.set(u.array as Uint16Array, v * 2);
    for (let k = 0; k < p.count; k++, v++) { const x = p.getX(k) * size, z = p.getZ(k) * size, a = q.getX(k) * 127, b = q.getZ(k) * 127; at.set([x * co - z * si, p.getY(k) * size, x * si + z * co], v * 3); face.set([a * co - b * si, q.getY(k) * 127, a * si + b * co], v * 4); own.set([c.getX(k) * 255, side], v * 4); }
  }
  const g = new BufferGeometry(); g.setIndex(new BufferAttribute(index, 1)); g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('normal', new BufferAttribute(face, 4, true)); g.setAttribute('uv', new BufferAttribute(uv, 2, true)); g.setAttribute('aOwn', new BufferAttribute(own, 4, true)); return g;
}

/** What runs over the boosters and around the middle, in the language of the player: one line each, sixteen times as long as it is high. */
const WORDS = ['KOMPROMISS', 'VERTAGT', 'AUSSCHUSS', 'MEHRHEIT', 'ZIEL: ZUKUNFT · ANKUNFT: UNVERBINDLICH ·', 'BITTE NUMMER ZIEHEN UND ABHEBEN ·'] as const;
export function words(d: Disposer): CanvasTexture {
  const t = canvasTexture(d, 2048, 96 * WORDS.length, (c, w) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, 96 * WORDS.length); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 88px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
    WORDS.forEach((text, i) => { const n = i < 4 ? 3 : 1; for (let k = 0; k < n; k++) { c.fillText(tr(text), ((k + 0.5) / n) * w, 96 * i + 50, (w / n) * (i < 4 ? 0.8 : 0.97)); if (n > 1) { c.beginPath(); c.arc(((k + 1) / n) * w - (k === n - 1 ? 14 : 0), 96 * i + 48, 12, 0, 7); c.fill(); } } });
  }); t.wrapS = RepeatWrapping; t.anisotropy = 4; return t;
}
/** The skin of the rocket: what hull.py painted, and everything on it that shines by itself. Wants vP, vOwn and the three pictures; `power` is how much of its light is on. */
export const SKIN_GLSL = /* glsl */`uniform sampler2D tWords; varying vec2 vOwn; vec3 glow;
/** A line of writing out of small lamps. */
float lamps( float u, float v, float row ) { vec2 g = vec2( u * 320.0, v * 20.0 ), w = fwidth( g ); float far = smoothstep( 0.25, 0.9, max( w.x, w.y ) ); vec2 c = mix( ( floor( g ) + 0.5 ), g, far ) / vec2( 320.0, 20.0 ); if ( v < 0.02 || v > 0.98 ) return 0.0; return texture2D( tWords, vec2( c.x, 1.0 - ( row + 1.0 - clamp( c.y, 0.03, 0.97 ) ) / 6.0 ) ).r * mix( 1.5 * ( 1.0 - smoothstep( 0.28, 0.5, length( fract( g ) - 0.5 ) ) ), 0.75, far ); }
/** Every booster has the colour of its partner. */
vec3 partner( vec2 p, out vec2 e, out float row ) { if ( abs( p.x ) > abs( p.y ) ) { e = vec2( sign( p.x ), 0.0 ); row = p.x > 0.0 ? 0.0 : 1.0; } else { e = vec2( 0.0, sign( p.y ) ); row = p.y > 0.0 ? 2.0 : 3.0; } return row < 0.5 ? vec3( 1.0, 0.05, 0.09 ) : row < 1.5 ? vec3( 1.0, 0.52, 0.03 ) : row < 2.5 ? vec3( 0.06, 1.0, 0.32 ) : vec3( 0.05, 0.62, 1.0 ); }
void dress( inout vec3 skin, float metal, float shines, float time, float power ) {
  vec2 e; float row; vec3 hue = partner( vP.xz, e, row ); bool side = vOwn.y > 0.5; float white = step( 0.72, min( skin.r, min( skin.g, skin.b ) ) ) * step( 0.9, shines ), y = vP.y;
  if ( side && y > 15.1 && metal < 0.5 ) skin *= mix( hue, vec3( 1.0 ), 0.12 ) * 0.9;
  // engines that have run before: straw, violet and blue
  if ( y < 1.47 && metal > 0.7 ) skin *= mix( mix( vec3( 1.0, 0.78, 0.5 ), vec3( 0.75, 0.5, 0.95 ), smoothstep( 0.2, 0.6, y ) ), vec3( 0.55, 0.7, 1.15 ), smoothstep( 0.6, 1.2, y ) );
  float run = pow( max( 0.0, fract( y * 0.11 - time * 0.55 ) ), 5.0 ), beat = 0.85 + 0.15 * sin( time * 2.3 + y );
  glow = skin * shines * ( white > 0.5 ? 0.0 : 1.15 * beat ) + white * shines * ( side ? hue : y > 28.0 ? vec3( 0.55, 0.85, 1.0 ) : mix( vec3( 0.06, 0.7, 1.0 ), vec3( 1.0, 0.12, 0.62 ), smoothstep( 3.0, 17.0, y ) ) ) * ( y > 20.0 ? 1.5 : 0.55 + 2.6 * run );
  if ( side && length( skin ) < 0.06 && y > 5.4 && y < 13.5 ) { vec2 q = vec2( dot( vP.xz, vec2( e.y, - e.x ) ), dot( vP.xz, e ) - 3.27 ); if ( q.y > 1.1 && abs( q.x ) < 0.42 ) glow += hue * lamps( ( y - 5.4 ) / 12.6 - time * 0.045, 0.5 + q.x / 0.78 * -1.0, row ) * 2.2; }
  float round = atan( vP.z, - vP.x ) / 6.28318 + 0.5; if ( ! side && abs( y - 18.58 ) < 0.56 ) glow += vec3( 1.0, 0.5, 0.06 ) * lamps( round + time * 0.02, ( y - 18.58 ) / 0.9 + 0.5, 4.0 ) * 1.9; if ( ! side && abs( y - 24.61 ) < 0.56 ) glow += vec3( 0.1, 0.85, 1.0 ) * lamps( round - time * 0.026, ( y - 24.61 ) / 0.9 + 0.5, 5.0 ) * 1.9;
  glow *= power; skin *= 1.0 - 0.85 * shines;
}`;
/** The glass over the tip, in metres of the rocket: radius and height of it as in tools/rocket/cyber.py. `gate`: GLSL that leaves out what is not there yet. */
const CAP = { y: 29.1, r: 1.9, high: 2.35 } as const;
export const capShape = (d: Disposer) => d.add(new LatheGeometry(Array.from({ length: 15 }, (_, i) => { const y = (i / 14) * 2.2; return new Vector2(CAP.r * Math.sqrt(1 - ((y / CAP.high) * 0.97) ** 2.3), CAP.y + y); }), 48));
export const capLook = (d: Disposer, uniforms: Record<string, IUniform>, gate: string) => d.add(new ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
  vertexShader: 'varying vec3 vP, vN, vTo; void main() { vP = position; vec4 w = modelMatrix * vec4( position, 1.0 ); vN = mat3( modelMatrix ) * normal; vTo = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: /* glsl */`uniform float uTime; varying vec3 vP, vN, vTo; ${gate}
    void main() {
      gate(); vec3 n = normalize( vN ), to = normalize( vTo ); n = dot( n, to ) < 0.0 ? - n : n; float rim = pow( clamp( 1.0 - dot( n, to ), 0.0, 1.0 ), 2.5 ), a = atan( vP.z, vP.x ); vec3 r = reflect( - to, n );
      float pane = hash1( floor( a * 2.5465 ) + floor( vP.y * 2.4 ) * 17.0 ), glint = pow( max( 0.0, dot( r, normalize( vec3( -0.5, 0.6, 0.6 ) ) ) ), 24.0 );
      gl_FragColor = vec4( mix( vec3( 0.05, 0.4, 0.7 ), vec3( 0.75, 0.14, 0.6 ), 0.5 + 0.5 * sin( a + uTime * 0.5 ) ) * ( 0.05 + 0.75 * rim ) * ( 0.7 + 0.6 * pane ) + vec3( 1.0, 0.75, 0.4 ) * 0.07 + vec3( 0.8, 0.9, 1.0 ) * glint * 0.7, 1.0 );
    }` }));

/** Four floodlights at the edge of the stand, seen from the axis of the rocket, and their colours. */
export const FLOODS: readonly (readonly [number, number, number])[] = [[-5.6, 0.7, 8], [13.6, 0.7, 8], [-5.6, 0.7, -8], [13.6, 0.7, -8]];
const HUES: readonly (readonly [number, number, number])[] = [[1, 0.86, 0.68], [0.3, 0.8, 1], [1, 0.3, 0.72], [0.55, 0.6, 1]];
/** What all of it shares. `uUp`, `uSide`: how far the rocket is built; `uWeld`: 1 while something is put in; `uFire`: the engines; `uFlood`: the floodlights; `uRise`: metres it has taken off. */
export const site = () => ({ uUp: { value: 0 }, uSide: { value: 0 }, uWeld: { value: 0 }, uFire: { value: 0 }, uFlood: { value: 1 }, uRise: { value: 0 } });
export type Site = ReturnType<typeof site>;
const uMasts = { value: MASTS.map(([x, z]) => new Vector3(x, APRON.top - PAD.top + LAMP, z)) };
const uFloods = { value: FLOODS.map((p) => new Vector3(...p)) }, uHues = { value: HUES.map((c) => new Vector3(...c)) };
const common = ({ uniforms: { uTime, uGlow, uHaze }, around }: Shared, s: Site): Record<string, IUniform> => ({ uTime, uGlow, uHaze, uStill, uFloods, uHues, ...s, ...around, ...fog() });

/** `vAt`: metres from the foot of the axis, where the floodlights are known; `vSpot`: the same in the world. */
const LIGHT = /* glsl */`
#ifdef PORT
uniform vec3 uMasts[ 6 ]; const vec3 ROOM = vec3( ${CENTRE.x.toFixed(1)}, ${(APRON.top - PAD.top + 2.4).toFixed(2)}, ${CENTRE.z.toFixed(1)} ), SHED = vec3( ${HALL.x.toFixed(1)}, ${(APRON.top - PAD.top + 3.9).toFixed(2)}, ${HALL.z.toFixed(1)} );
#endif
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
  #ifdef PORT
  // the masts of the apron, and the lamps below the ceiling of the control centre
  for ( int i = 0; i < 6; i++ ) { vec3 d = uMasts[ i ] - vAt; float far = dot( d, d ); vec3 way = d * inversesqrt( far ); float face = max( 0.0, dot( n, way ) ) * 46.0 / ( 70.0 + far ), sharp = mix( 260.0, 9.0, rough ); c += mix( vec3( 1.0, 0.9, 0.76 ), vec3( 0.5, 0.82, 1.0 ), fract( float( i ) * 0.5 ) * 2.0 ) * face * ao * ( paint + f * pow( max( 0.001, dot( n, normalize( way + to ) ) ), sharp ) * ( 0.4 + sharp * 0.05 ) ); }
  vec3 room = abs( vAt - ROOM ); float inside = ( 1.0 - smoothstep( 4.4, 5.6, room.x ) ) * ( 1.0 - smoothstep( 6.7, 7.0, room.z ) ) * step( room.y, 2.5 ); c += ( paint + 0.3 * f ) * inside * ao * vec3( 0.62, 0.78, 1.0 ) * ( 0.42 + 0.3 * max( 0.0, n.y ) );
  vec3 shed = abs( vAt - SHED ); inside = ( 1.0 - smoothstep( 8.8, 11.0, shed.x ) ) * step( shed.z, 8.0 ) * step( shed.y, 3.9 ); c += ( paint + 0.3 * f ) * inside * ao * vec3( 1.0, 0.72, 0.42 ) * ( 0.3 + 0.3 * max( 0.0, n.y ) );
  { vec3 d = SHED + vec3( -7.0, 1.4, 1.5 ) - vAt, way = normalize( d ); float sharp = mix( 200.0, 8.0, rough ); c += vec3( 1.0, 0.82, 0.58 ) * inside * ( 0.4 + 0.6 * ao ) * max( 0.0, dot( n, way ) ) * 30.0 / ( 14.0 + dot( d, d ) ) * ( paint + 0.04 + f * pow( max( 0.001, dot( n, normalize( way + to ) ) ), sharp ) * ( 0.4 + sharp * 0.05 ) ); }
  #endif
  vec3 fire = vec3( 0.0, uRise - 2.0, 0.0 ) - vAt; float hot = dot( fire, fire );
  return c + vec3( 1.0, 0.45, 0.14 ) * 1.6 * uFire * ( 0.35 + 0.65 * max( 0.0, dot( n, normalize( fire ) ) ) ) * ( paint + f ) * 60.0 / ( 20.0 + hot ) * ( 0.9 + 0.1 * sin( uTime * 41.0 ) );
}`;
const VERTEX = /* glsl */`
uniform vec3 uFoot; varying vec3 vN, vP, vSpot, vAt; varying vec2 vUv;
#include <fog_pars_vertex>
#ifdef OWN
attribute vec4 aOwn; varying vec2 vOwn;
#endif
void main() {
  #ifdef OWN
  vOwn = aOwn.xy;
  #endif
  #ifdef TEXTURED
  vUv = uv;
  #endif
  mat4 own = modelMatrix;
  #ifdef USE_INSTANCING
  own = modelMatrix * instanceMatrix;
  #endif
  vP = position; vN = mat3( own ) * normal; vec4 w = own * vec4( position, 1.0 ); vSpot = w.xyz; vAt = w.xyz - uFoot; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const MAPS = /* glsl */`uniform sampler2D tColour, tSlope, tMore; varying vec3 vP; varying vec2 vUv; ${RELIEF}
vec3 skin, orm, n, to;
void read() { skin = texture2D( tColour, vUv ).rgb; orm = texture2D( tMore, vUv ).rgb; vec2 m = texture2D( tSlope, vUv ).rg * 2.0 - 1.0; vec3 q = normalize( cross( dFdx( vSpot ), dFdy( vSpot ) ) ); n = normalize( vN ); n = dot( n, q ) < - 0.2 ? - n : n; n = normalize( n + ( relief( n, m ) - n ) * 0.8 ); to = normalize( cameraPosition - vSpot ); }`;
/** Whether a place of the rocket is there already: the middle and the boosters grow from below. */
const BUILT = /* glsl */`bool built() { return vOwn.y > 0.5 ? vP.y < uSide : vP.y < uUp; }`;

/** The rocket as far as it is built. `foot`: the foot of the axis in the world. */
export const rocketLook = (d: Disposer, s: Shared, state: Site, [colour, slope, more]: NonNullable<Piece['maps']>, text: Texture, foot: { value: Vector3 }) => d.add(new ShaderMaterial({
  uniforms: { ...common(s, state), uFoot: foot, tColour: { value: colour }, tSlope: { value: slope }, tMore: { value: more }, tWords: { value: text } }, fog: true, side: DoubleSide, defines: { TEXTURED: 1, OWN: 1 }, vertexShader: VERTEX,
  fragmentShader: /* glsl */`${LIGHT} ${MAPS} ${SKIN_GLSL} ${BUILT}
    void main() {
      if ( ! built() ) discard; read(); float shines = texture2D( tSlope, vUv ).b; shines *= step( 0.12, shines );
      dress( skin, orm.b, shines, uTime * ( 1.0 - uStill ), smoothstep( 31.0, 33.0, uUp ) * 0.75 + 0.25 );
      skin = min( skin * 2.1, vec3( 0.8 ) ); float open = vOwn.x * orm.r; vec3 c = shine( skin, orm.b, clamp( orm.g, 0.1, 1.0 ), 0.2 + 0.8 * open, n, to ) * mix( 0.45, 1.0, open ) + glow;
      float edge = uUp < 32.5 && vOwn.y < 0.5 ? uUp - vP.y : 9.0; c += vec3( 1.0, 0.45, 0.1 ) * ( 0.15 + 2.2 * uWeld ) * ( 1.0 - smoothstep( 0.0, 0.35, edge ) );
      gl_FragColor = vec4( c, 1.0 );
      #include <fog_fragment>
    }`,
}));
/** What is still missing, drawn into the air with light. */
export const ghostLook = (d: Disposer, s: Shared, state: Site, foot: { value: Vector3 }) => d.add(new ShaderMaterial({
  uniforms: { ...common(s, state), uFoot: foot }, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, defines: { GHOST: 1, OWN: 1 }, vertexShader: VERTEX.replace('#include <fog_pars_vertex>', '').replace('#include <fog_vertex>', ''),
  fragmentShader: /* glsl */`uniform float uTime, uStill, uUp, uSide; varying vec3 vN, vP, vSpot; varying vec2 vOwn; ${BUILT}
    void main() {
      if ( built() ) discard; vec3 n = normalize( vN ), to = normalize( cameraPosition - vSpot ); float rim = pow( max( 0.0, 1.0 - abs( dot( n, to ) ) ), 2.0 ), t = uTime * ( 1.0 - uStill );
      float lines = smoothstep( 0.75, 1.0, sin( vP.y * 20.0 - t * 3.0 ) ) * ( 1.0 - smoothstep( 0.05, 0.25, fwidth( vP.y ) ) ), ribs = smoothstep( 0.94, 1.0, cos( atan( vP.z, vP.x ) * 12.0 ) ), sweep = ( 1.0 - smoothstep( 0.0, 1.4, abs( vP.y - mod( t * 7.0, 44.0 ) ) ) );
      gl_FragColor = vec4( vec3( 0.06, 0.6, 1.0 ) * ( 0.02 + 0.4 * rim + 0.1 * lines + 0.1 * ribs + 0.3 * sweep ), 1.0 );
    }`,
}));
/** What lies in the street and the desk: the same light, without the building. */
export const thingLook = (d: Disposer, s: Shared, state: Site, [colour, slope, more]: NonNullable<Piece['maps']>, foot: { value: Vector3 }, glow: Texture | null = null, /** how much its blue lines shine, for what stands on the apron */ port = -1, /** what makes it more than the model it was: a coat of paint with lines of light, or a picture on its screen */ extra?: 'HALL' | 'TRUCK' | 'DESK' | 'COAT', live = { value: 1 }) => d.add(new ShaderMaterial({
  uniforms: { ...common(s, state), uFoot: foot, tColour: { value: colour }, tSlope: { value: slope }, tMore: { value: more }, tGlow: { value: glow }, ...(port >= 0 && { uMasts, uLines: { value: port }, uLive: live }) }, fog: true, side: DoubleSide, defines: { TEXTURED: 1, ...(glow && { GLOWS: 1 }), ...(port >= 0 && { PORT: 1 }), ...(extra && { [extra]: 1 }) }, vertexShader: VERTEX,
  fragmentShader: /* glsl */`${LIGHT} ${MAPS} uniform sampler2D tGlow; uniform float uLines, uLive;
    float line( float d, float w ) { float e = fwidth( d ) + 0.002; return ( 1.0 - smoothstep( w - e, w + e, abs( d ) ) ) * min( 1.0, w * 2.0 / e ); }
    void main() { read(); vec3 lit = vec3( 0.0 ); float pale = smoothstep( 0.22, 0.5, min( skin.r, min( skin.g, skin.b ) ) );
      #ifdef HALL
      // the gate is open: in the model what lies behind it is only painted
      if ( vP.z > 8.1 && vP.z < 8.55 && abs( vP.x + 0.2 ) < 3.85 && vP.y < 4.5 ) discard;
      // dark sheet steel; an arch of light every few metres, and one along the foot
      float rib = abs( fract( vP.z / 3.8 ) - 0.5 ) * 3.8, out0 = step( 6.9, length( vP.xy * vec2( 0.9, 1.0 ) ) ); skin *= mix( vec3( 1.0 ), vec3( 0.2, 0.23, 0.33 ) * ( 0.82 + 0.3 * step( 0.5, fract( vP.z / 1.9 ) ) ), out0 * ( 0.35 + 0.65 * pale ) ); orm.g = mix( orm.g, 0.34, out0 ); orm.b = mix( orm.b, 0.75, out0 ); skin *= 1.0 - 0.82 * step( vP.y, 0.3 ) * step( 0.8, n.y );
      vec3 hue = mix( vec3( 0.06, 0.75, 1.0 ), vec3( 1.0, 0.16, 0.62 ), smoothstep( -8.0, 8.0, vP.z ) ); lit = hue * out0 * line( rib, 0.05 ) * ( 0.7 + 0.9 * pow( max( 0.0, fract( vP.y * 0.12 - uTime * 0.22 * ( 1.0 - uStill ) ) ), 4.0 ) ) * 1.5;
      #endif
      #ifdef TRUCK
      // graphite, seams around the tank, a stripe in warning colours and lines of light
      float seam = line( abs( fract( vP.z / 1.06 ) - 0.5 ) * 1.06, 0.012 ) * step( 1.35, vP.y ), low = step( 0.9, abs( vP.x ) ); skin *= mix( vec3( 1.0 ), vec3( 0.13, 0.15, 0.2 ), pale ) * ( 1.0 - 0.7 * seam ); float stripe = pale * step( abs( vP.y - 1.62 ), 0.11 ) * low; skin = mix( skin, fract( ( vP.z + vP.y ) * 2.2 ) < 0.5 ? vec3( 0.85, 0.5, 0.03 ) : vec3( 0.03 ), stripe ); orm.g = mix( orm.g, 0.28, pale ); orm.b = mix( orm.b, 0.6, pale );
      lit = ( vec3( 0.06, 0.8, 1.0 ) * line( vP.y - 1.44, 0.028 ) + vec3( 1.0, 0.16, 0.6 ) * line( vP.y - 1.8, 0.022 ) ) * low * 2.0;
      #endif
      #ifdef COAT
      skin *= mix( vec3( 1.0 ), vec3( 0.17, 0.2, 0.28 ), pale ); orm.g = mix( orm.g, 0.3, pale ); orm.b = mix( orm.b, 0.5, pale );
      #endif
      #ifdef DESK
      float face = smoothstep( 0.72, 0.85, dot( n, vec3( -0.91, 0.41, 0.0 ) ) ) * ( 1.0 - smoothstep( 0.05, 0.14, max( skin.r, max( skin.g, skin.b ) ) ) ) * step( 1.06, vP.y ) * step( abs( vP.x ), 0.235 );
      vec2 q = vec2( vP.x / 0.47 + 0.5, ( vP.y - 1.06 ) / 0.58 ), row = vec2( floor( q.y * 11.0 ), floor( vSpot.z * 0.7 + vSpot.x ) ); float seed = fract( sin( dot( row + floor( uTime * 0.6 * ( 1.0 - uStill ) ) * vec2( 0.0, 0.37 ), vec2( 12.99, 78.2 ) ) ) * 4375.5 ), words = step( 0.06, q.x ) * step( q.x, 0.2 + 0.7 * seed ) * step( 0.3, fract( q.y * 11.0 ) ) * step( 0.16, fract( q.x * 17.0 + seed * 3.0 ) );
      lit = face * mix( vec3( 0.3, 0.02, 0.05 ), vec3( 0.0, 0.05, 0.09 ) + words * ( seed > 0.72 ? vec3( 1.0, 0.25, 0.65 ) : vec3( 0.15, 0.85, 1.0 ) ), uLive ) * 1.3;
      #endif
      gl_FragColor = vec4( shine( skin, orm.b, clamp( orm.g, 0.08, 1.0 ), orm.r * 0.5 + 0.5, n, to ) + lit, 1.0 );
      #ifdef GLOWS
      gl_FragColor.rgb += texture2D( tGlow, vUv ).rgb * 1.8;
      #endif
      #ifdef PORT
      gl_FragColor.rgb += skin * uLines * 2.4 * smoothstep( 0.18, 0.4, skin.b - 0.75 * skin.r ) * ( 0.8 + 0.2 * sin( uTime * 2.0 + vAt.x ) );
      #endif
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
      float old = cloud( vP * vec3( 1.7, 0.5, 1.7 ) ) * 0.6 + cloud( vP * 6.0 ) * 0.4, rust = smoothstep( 0.68, 0.84, old ), fine = cloud( vP * 31.0 );
      bool deck = vP.y < ${TOWER.deck.toFixed(1)} + 0.15; float red = step( 0.5, fract( vP.y / 12.24 - 0.35 ) ); vec3 paint = deck ? vec3( 0.085, 0.095, 0.12 ) : mix( vec3( 0.1, 0.11, 0.145 ), vec3( 0.62, 0.1, 0.05 ), red );
      // sheets with seams and rows of bolts
      vec2 sheet = vec2( abs( n.x ) > abs( n.z ) ? vP.z : vP.x, vP.y ) / vec2( 0.9, 1.02 ), edge = min( fract( sheet ), 1.0 - fract( sheet ) ), nut = fract( sheet * vec2( 9.0, 9.0 ) ) - 0.5; float seam = 1.0 - smoothstep( 0.0, 0.025, min( edge.x, edge.y ) ), bolt = ( 1.0 - smoothstep( 0.16, 0.26, length( nut ) ) ) * step( min( edge.x, edge.y ), 0.11 ); paint *= ( 1.0 - 0.6 * seam ) * ( 1.0 + 0.9 * bolt ) * ( 0.82 + 0.36 * hash( vec3( floor( sheet ), 3.0 ) ) );
      // plates of the deck, and a band in black and yellow around its edge
      if ( deck && abs( n.y ) < 0.5 ) { float side = abs( n.x ) > abs( n.z ) ? vP.z : vP.x; vec2 g = vec2( side / 1.45, vP.y / 0.8 ); g = min( fract( g ), 1.0 - fract( g ) ); paint *= 0.55 + 0.45 * smoothstep( 0.0, 0.03, min( g.x, g.y ) ); if ( vP.y > 3.75 && vP.y < 4.2 ) paint = fract( ( side + vP.y ) * 1.1 ) < 0.5 ? vec3( 0.95, 0.62, 0.03 ) : vec3( 0.03 ); }
      paint = mix( paint * ( 0.75 + 0.35 * fine ), vec3( 0.2, 0.085, 0.035 ) * ( 0.6 + fine ), rust * 0.75 );
      vec3 c = shine( paint, mix( 0.35, 0.0, rust ), mix( 0.38, 0.85, rust ) - 0.1 * fine, 1.0, n, to );
      float corner = step( 9.0, vP.y ) * step( ${(TOWER.half * 0.29).toFixed(2)}, abs( vP.z ) ) * step( abs( vP.z ), 2.6 ), climb = fract( vP.y / 9.0 - uTime * 0.45 * ( 1.0 - uStill ) ), lamp = ( 1.0 - smoothstep( 0.0, 0.1, abs( fract( vP.y / 3.06 ) - 0.5 ) ) );
      c += mix( vec3( 0.05, 0.75, 1.0 ), vec3( 1.0, 0.2, 0.7 ), smoothstep( 10.0, 42.0, vP.y ) ) * corner * lamp * ( 0.6 + 2.6 * pow( max( 0.0, climb ), 6.0 ) );
      // a line of light at the edge of every floor and around the deck
      if ( abs( n.y ) < 0.5 ) { float floor1 = deck ? 1.0 - smoothstep( 0.02, 0.05, abs( vP.y - 4.3 ) ) : ( 1.0 - smoothstep( 0.02, 0.05, abs( fract( vP.y / 3.06 ) - 0.5 ) * 3.06 ) ) * step( 2.2, max( abs( vP.x ), abs( vP.z ) ) ); c += mix( vec3( 0.05, 0.7, 1.0 ), vec3( 1.0, 0.15, 0.6 ), 0.5 + 0.5 * sin( vP.y * 0.16 + sheet.x * 0.25 - uTime * ( 1.0 - uStill ) ) ) * floor1 * 1.3; }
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
/** The large things of the apron: they wear the pictures of the rocket, and their lamps are cyan in the west and pink in the east. */
export const portLook = (d: Disposer, s: Shared, state: Site, [colour, slope, more]: NonNullable<Piece['maps']>, foot: { value: Vector3 }, live: { value: number }) => d.add(new ShaderMaterial({
  uniforms: { ...common(s, state), uFoot: foot, tColour: { value: colour }, tSlope: { value: slope }, tMore: { value: more }, uMasts, uLive: live }, fog: true, side: DoubleSide, defines: { TEXTURED: 1, PORT: 1, OWN: 1 }, vertexShader: VERTEX.replace('attribute vec4 aOwn;', 'attribute vec4 color;').replace('aOwn.xy', 'color.xy'),
  fragmentShader: /* glsl */`${LIGHT} ${MAPS} varying vec2 vOwn; uniform float uLive;
    void main() {
      read(); float shines = texture2D( tSlope, vUv ).b; shines *= step( 0.12, shines ); float white = step( 0.72, min( skin.r, min( skin.g, skin.b ) ) ) * step( 0.9, shines ), open = vOwn.x * orm.r, hut = step( abs( vAt.x - ROOM.x ), 6.0 ) * step( abs( vAt.z - ROOM.z ), 8.5 ), high = step( 9.0, vAt.y );
      vec3 hue = mix( vec3( 0.06, 0.72, 1.0 ), vec3( 1.0, 0.16, 0.62 ), smoothstep( 20.0, 62.0, vAt.x + 6.0 * sin( vAt.z * 0.2 ) ) ), glow = skin * shines * ( 1.0 - white ) * 0.9 + white * mix( hue * ( 0.75 + 0.5 * sin( vAt.y * 1.6 + vAt.x * 0.4 + vAt.z * 0.4 - uTime * 2.0 * ( 1.0 - uStill ) ) ), vec3( 1.0, 0.94, 0.82 ) * 2.6, high ) * mix( 1.0, 0.25 + 0.75 * uLive, hut );
      skin = min( skin * 1.9, vec3( 0.75 ) ) * ( 1.0 - 0.85 * shines ); gl_FragColor = vec4( shine( skin, orm.b, clamp( orm.g, 0.12, 1.0 ), 0.25 + 0.75 * open, n, to ) * mix( 0.5, 1.0, open ) + glow, 1.0 );
      #include <fog_fragment>
    }`,
}));
/** The glass of the control centre: the night in it, and the light behind it. */
export const paneLook = (d: Disposer, s: Shared, state: Site, foot: { value: Vector3 }) => d.add(new ShaderMaterial({
  uniforms: { ...common(s, state), uFoot: foot }, fog: true, side: DoubleSide, transparent: true, depthWrite: false, vertexShader: VERTEX,
  fragmentShader: /* glsl */`${LIGHT} void main() { vec3 n = normalize( vN ), to = normalize( cameraPosition - vSpot ); if ( dot( n, to ) < 0.0 ) n = - n; float rim = pow( clamp( 1.0 - dot( n, to ), 0.0, 1.0 ), 4.0 ); vec3 c = shine( vec3( 0.01, 0.02, 0.03 ), 0.0, 0.06, 1.0, n, to ); gl_FragColor = vec4( c * 1.5 + vec3( 0.02, 0.07, 0.1 ), 0.16 + 0.6 * rim + 0.5 * min( 1.0, dot( c, vec3( 0.33 ) ) ) );
    #include <fog_fragment>
  }`,
}));
/** The apron: slabs of concrete, wet, with lines that lead from the stand to the centre, the workshop and the pump, and a ring to land on. */
export const apronLook = (d: Disposer, s: Shared, state: Site, foot: { value: Vector3 }) => d.add(new ShaderMaterial({
  uniforms: { ...common(s, state), uFoot: foot, uMasts }, fog: true, defines: { PORT: 1 }, vertexShader: VERTEX,
  fragmentShader: /* glsl */`${LIGHT} varying vec3 vP;
    float hash( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 4758.5 ); }
    float cloud( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
    float band( float d, float w ) { float e = fwidth( d ) + 0.004; return 1.0 - smoothstep( w - e, w + e, abs( d ) ); }
    /** Metres to a stretch of a line; y runs along it. */
    vec2 way( vec2 p, vec2 a, vec2 b ) { vec2 k = b - a; float l = length( k ), t = clamp( dot( p - a, k ) / l, 0.0, l ); return vec2( length( p - a - k / l * t ), t ); }
    void main() {
      vec3 n = normalize( vN ), to = normalize( cameraPosition - vSpot ); vec2 p = vAt.xz; float top = step( 0.5, n.y ), level = ( ${(APRON.top - PAD.top).toFixed(2)} - vAt.y ) / ${APRON.rise.toFixed(2)}, main0 = top * step( level, 0.5 );
      vec2 slab = p / vec2( 4.45, 4.3 ), cell = fract( slab ), e = min( cell, 1.0 - cell ) * 4.4; float gap = ( 1.0 - smoothstep( 0.015, 0.04, min( e.x, e.y ) ) ) * main0, fine = cloud( p * 9.0 + vAt.y * 7.0 ) * 0.5 + cloud( p * 37.0 ) * 0.5, wet = smoothstep( 0.42, 0.72, cloud( p * 0.32 + 3.0 ) * 0.7 + cloud( p * 1.1 ) * 0.3 );
      vec3 paint = vec3( 0.21, 0.215, 0.235 ) * ( 0.7 + 0.42 * fine ) * ( 0.86 + 0.28 * hash( floor( slab ) ) ) * ( 1.0 - 0.65 * gap ); float oil = smoothstep( 0.62, 0.8, cloud( p * 0.55 + 31.0 ) ) * 0.4; paint *= 1.0 - oil * main0;
      float worn = ( 0.5 + 0.5 * smoothstep( 0.28, 0.55, fine ) ) * main0;
      // the edge in warning colours
      vec2 rim = min( p - vec2( ${APRON.x0.toFixed(1)}, ${APRON.z0.toFixed(1)} ), vec2( ${APRON.x1.toFixed(1)}, ${APRON.z1.toFixed(1)} ) - p ); float inner = min( rim.x, rim.y ); paint = mix( paint, fract( ( p.x + p.y ) * 0.9 ) < 0.5 ? vec3( 0.85, 0.53, 0.03 ) : vec3( 0.03 ), step( 0.25, inner ) * step( inner, 0.62 ) * worn );
      // ring to land on
      vec2 q = p - vec2( ${CIRCLE.x.toFixed(1)}, ${CIRCLE.z.toFixed(1)} ); float r = length( q ), a = atan( q.y, q.x ) / 6.28318, mark = max( band( r - ${CIRCLE.r.toFixed(1)}, 0.16 ), band( r - 5.9, 0.07 ) * step( 0.4, fract( a * 24.0 ) ) ); vec2 h = abs( q ); float sign0 = max( step( abs( h.x - 1.55 ), 0.32 ) * step( h.y, 2.3 ), step( h.x, 1.55 ) * step( h.y, 0.32 ) ); paint = mix( paint, vec3( 0.82 ), max( mark, sign0 ) * worn );
      float turn = fract( a - uTime * 0.11 * ( 1.0 - uStill ) ), lamp = band( r - 7.45, 0.1 ) * ( 1.0 - smoothstep( 0.2, 0.5, abs( fract( a * 32.0 ) - 0.5 ) * 2.0 ) ) * ( 0.35 + 1.9 * pow( max( 0.0, 1.0 - turn ), 5.0 ) );
      // lines of light: to the centre, the pump, the workshop, the ring and the way in from the south
      vec2 w = way( p, vec2( 15.5, 1.5 ), vec2( 31.0, -0.6 ) ), b = way( p, vec2( 17.5, 1.5 ), vec2( 21.8, -6.0 ) ); w = b.x < w.x ? b : w; b = way( p, vec2( 23.0, 0.48 ), vec2( 25.0, 15.5 ) ); w = b.x < w.x ? b : w; b = way( p, vec2( 31.0, -0.6 ), vec2( 41.0, 13.0 ) ); w = b.x < w.x ? b : w; b = way( p, vec2( 41.0, 13.0 ), vec2( 44.5, 24.0 ) ); w = b.x < w.x ? b : w; b = way( p, vec2( 33.0, 38.0 ), vec2( 31.5, 31.0 ) ); w = b.x < w.x ? b : w;
      float run = pow( max( 0.0, fract( w.y * 0.16 - uTime * 0.5 * ( 1.0 - uStill ) ) ), 4.0 ), lead = ( band( w.x, 0.05 ) * ( 0.5 + 2.2 * run ) + 0.1 * ( 1.0 - smoothstep( 0.0, 0.55, w.x ) ) ) * step( 0.7, inner );
      vec3 c = shine( paint, 0.0, mix( 0.78, 0.1, wet * top ), 1.0 - 0.5 * gap, n, to );
      float edge = ( 1.0 - top ) * step( level, ${APRON.steps}.0 ) * ( 1.0 - smoothstep( 0.12, 0.3, abs( fract( level ) - 0.2 ) ) ); c += mix( vec3( 0.05, 0.75, 1.0 ), vec3( 1.0, 0.18, 0.62 ), clamp( floor( level ) / 4.0, 0.0, 1.0 ) ) * edge * ( 0.5 + 0.9 * ( 0.5 + 0.5 * sin( ( p.x + p.y ) * 1.3 - uTime * 2.4 * ( 1.0 - uStill ) + floor( level ) ) ) );
      c += ( vec3( 0.06, 0.75, 1.0 ) * lead * 1.5 + mix( vec3( 1.0, 0.18, 0.6 ), vec3( 0.1, 0.9, 1.0 ), turn ) * lamp * 1.8 ) * main0; gl_FragColor = vec4( c, 1.0 );
      #include <fog_fragment>
    }`,
}));
