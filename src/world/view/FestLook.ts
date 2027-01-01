import { AdditiveBlending, type BufferGeometry, CylinderGeometry, DoubleSide, Group, type IUniform, Mesh, ShaderMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { markActor } from '@/game/rendering/PlanarReflection';
import { assetUrl } from '@/services/assetUrl';
import { fog } from './city/LifeShape';
import { DUSK_GLSL } from './city/PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uStill } from './city/shared';
import { EMOTES } from '../actor/wear';
import { write } from './EggKit';

/** What a corner is made of or how it glows, and the pieces that move, as tools/fest/pig.py, bear.py and tools/tale/figures.py write them down. The bear counts anew from 10 on: a look is made for it or for the others. */
const KIND = { gold: 0, rose: 1, metal: 2, rubber: 3, seam: 4, ring: 5, eyeL: 6, eyeR: 7, slot: 8, coin: 9, iron: 10, china: 11, pane: 12, cloth: 13, straw: 14 } as const, OWN = { glass: 10, fur: 11, cream: 12, silver: 13, screen: 14, sign: 15, tiles: 16, bars: 17 } as const;
export const PIECES = ['body', 'head', 'earL', 'earR', 'tail', 'key', 'legFL', 'legFR', 'legBL', 'legBR', 'footFL', 'footFR', 'footBL', 'footBR'] as const;
export type Piece = (typeof PIECES)[number];
/** What hangs on what: a leg on the body, a foot on its leg. */
const ON = (p: string): string | null => (p === 'body' ? null : p.startsWith('ear') ? 'head' : p.startsWith('foot') ? `leg${p.slice(4)}` : p === 'case' ? 'armR' : p === 'brow' ? 'head' : 'body');

/** The bear and its cassette player: a hand belongs to the lower arm. */
export const BEAR = ['box', 'coneL', 'coneR', 'reelL', 'reelR', 'hips', 'chest', 'head', 'jaw', 'tail', 'armL', 'armR', 'foreL', 'foreR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'earL', 'earR'] as const;
export type BearPiece = (typeof BEAR)[number];
const HANGS: Readonly<Record<string, string>> = { cone: 'box', reel: 'box', chest: 'hips', tail: 'hips', thigh: 'hips', head: 'chest', arm: 'chest', jaw: 'head', ear: 'head' };
const bearOn = (p: string): string | null => HANGS[p] ?? HANGS[p.slice(0, -1)] ?? (p.startsWith('fore') ? `arm${p[4]}` : p.startsWith('shin') ? `thigh${p[4]}` : p.startsWith('foot') ? `shin${p[4]}` : null);

const files = new Map<string, Promise<Map<string, Mesh>>>();
/** Every file is only read once. Its meshes by their names. */
export const read = (path: string) => { let f = files.get(path); if (!f) files.set(path, f = new GLTFLoader().loadAsync(assetUrl(path)).then(({ scene }) => { const all = new Map<string, Mesh>(); scene.traverse((o) => { if ((o as Mesh).isMesh) all.set(o.name, o as Mesh); }); return all; }).catch((e: unknown) => { files.delete(path); throw e; })); return f; };

/** `full`: how far it is filled, 0 to 1. `glad`: its eyes laugh. `gaze`: where they look, from its middle. `kick`: 1 when it was just touched. `foot`: the height it stands on, as the camera sees it. */
export type PigState = Record<'uFull' | 'uGlad' | 'uKick' | 'uFoot' | /** metres from its middle to its skin: this close to the camera it dissolves */ 'uThick', { value: number }> & { uGaze: { value: [number, number] }; /** its middle, in the picture */ uMid: { value: Vector3 }; /** what its rings shine in; below 0 they fill up like the seams of the pig */ uRing: { value: Vector3 } };
export interface Figure<P extends string> { root: Group; joints: Record<P, Group>; /** where every joint sits on the one it hangs on */ rest: Record<P, Vector3>; state: PigState; /** the plain one is enough from so far away */ far(is: boolean): void }
export interface Pig extends Figure<Piece> { /** `size`: of one of its units in metres */ coin: { shape: BufferGeometry; size: number; look: ShaderMaterial } }
/** The two of the story of the light, as tools/tale/figures.py writes them down. */
export const LANTERN = ['body', 'head', 'brow', 'scarf', 'armL', 'armR', 'legL', 'legR', 'footL', 'footR'] as const, FUSE = ['body', 'brow', 'hat', 'armL', 'armR', 'case', 'legL', 'legR', 'footL', 'footR'] as const;

/** A figure out of a file, piece by piece. Null when nobody waits for it any more. */
export async function dress<P extends string>(d: Disposer, s: Shared, gone: () => boolean, path: string, pieces: readonly P[], onto: (p: string) => string | null = ON, /** what only the bear has */ bear?: Record<string, IUniform>): Promise<Figure<P> | null> {
  const all = await read(path); if (gone()) return null;
  const state: PigState = { uFull: { value: 0 }, uGlad: { value: 0 }, uKick: { value: 0 }, uFoot: { value: 0 }, uThick: { value: 1.2 }, uGaze: { value: [0, 0] }, uMid: { value: new Vector3() }, uRing: { value: new Vector3(-1, 0, 0) } }, look = d.add(pigLook(s, state, bear));
  const root = new Group(), joints = {} as Record<P, Group>, rest = {} as Record<P, Vector3>, near: Mesh[] = [], plain: Mesh[] = [], from = (name: string) => { const m = all.get(name); if (!m) throw new Error(`Modell fehlt: ${name}`); return m; };
  for (const p of pieces) {
    const g = (joints[p] = new Group()), by = onto(p), on = (by && !pieces.includes(by as P) ? 'body' : by) as P | null; g.position.copy(from(`near_${p}`).position); if (on) { g.position.sub(from(`near_${on}`).position); joints[on].add(g); } else root.add(g); rest[p] = g.position.clone();
    for (const [name, list] of [[`near_${p}`, near], [`far_${p}`, plain]] as const) { const like = from(name), m = new Mesh(like.geometry, look); m.scale.copy(like.scale); m.castShadow = true; m.onBeforeRender = () => { state.uFoot.value = root.matrixWorld.elements[13]; }; g.add(m); list.push(m); }
  }
  markActor(root);
  return { root, joints, rest, state, far: (is) => { for (const m of near) m.visible = !is; for (const m of plain) m.visible = is; } };
}
export async function dressPig(d: Disposer, s: Shared, gone: () => boolean): Promise<Pig | null> {
  const path = 'assets/fest/pig.glb', pig = await dress(d, s, gone, path, PIECES); if (!pig) return null;
  const coin = (await read(path)).get('coin')!; return { ...pig, coin: { shape: coin.geometry, size: coin.scale.x, look: d.add(pigLook(s, { ...pig.state, uMid: { value: new Vector3(0, 1e5, 0) } })) } };
}

/** `call`: which of the EMOTES it wants to see, -1 for none; `left`: how much of the time for it is still left; `beat`: beats of the music so far; `sleep`: its eyes are shut. */
export type BearState = PigState & Record<'uCall' | 'uLeft' | 'uBeat' | 'uSleep', { value: number }>;
export interface Bear extends Figure<BearPiece> { state: BearState }
/** Dots of one picture on its belly; below them all is the line on the player. */
const CELL = 256;
export async function dressBear(d: Disposer, s: Shared, gone: () => boolean): Promise<Bear | null> {
  const path = 'assets/fest/bear.glb'; await read(path); if (gone()) return null;
  const n = EMOTES.length, art = canvasTexture(d, CELL * n, CELL * 1.5, (c, w) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, CELL * 1.5); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${CELL * 0.72}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`; c.fillStyle = '#fff'; EMOTES.forEach((e, i) => { c.fillText(e.icon, CELL * (i + 0.5), CELL * 0.54); });
    write(c, 'Da steppt der Bär', w / 2, CELL * 1.26, CELL * 0.46, w * 0.94, '#fff', 900);
  });
  const own = { uCall: { value: -1 }, uLeft: { value: 1 }, uBeat: { value: 0 }, uSleep: { value: 0 } }, bear = (await dress(d, s, gone, path, BEAR, bearOn, { ...own, uArt: { value: art } }))!; bear.state.uThick.value = 2.6;
  return { ...bear, state: { ...bear.state, ...own } };
}

/** Gold with fine engraving like on a banknote, seams that fill with light from the feet up, and eyes made of light. */
function pigLook(s: Shared, state: PigState, /** what only the bear has, with what stands on its screens */ bear?: Record<string, IUniform>): ShaderMaterial {
  const { uTime, uGlow, uHaze } = s.uniforms;
  return new ShaderMaterial({
    // metres it is high, and how many whole numbers are 1 in the picture coordinates of its file
    defines: bear ? { BEAR: 1, TALL: 5.3, GRAIN: '4096.0' } : { TALL: 2.1, GRAIN: '8192.0' },
    uniforms: { uTime, uGlow, uHaze, uStill, ...s.around, ...state, ...bear, ...fog() }, fog: true, side: DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 _part; uniform float uFoot;
      varying vec3 vN, vSpot; varying vec2 vUv; varying float vHigh, vOpen; flat varying float vKind;
      #include <fog_pars_vertex>
      void main() {
        #ifdef USE_INSTANCING
        mat4 at = modelMatrix * instanceMatrix;
        #else
        mat4 at = modelMatrix;
        #endif
        vKind = _part.x; vOpen = _part.y / 255.0; vUv = uv / GRAIN; vN = mat3( at ) * normal; vSpot = ( at * vec4( position, 1.0 ) ).xyz; vHigh = vSpot.y - uFoot;
        vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uStill, uFull, uGlad, uKick, uThick; uniform vec2 uGaze; uniform vec3 uHaze, uMid, uRing;
      varying vec3 vN, vSpot; varying vec2 vUv; varying float vHigh, vOpen; flat varying float vKind;
      #include <fog_pars_fragment>
      ${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL}
      #ifdef BEAR
      const bool OTHER = false;
      uniform float uCall, uLeft, uBeat, uSleep; uniform sampler2D uArt;
      const vec3 PINK = vec3( 2.3, 0.22, 1.25 );
      float dice( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
      /** Two beats a second, soft enough for everybody's eyes, and none for whoever wants it calm. */
      float beat() { return ( 1.0 - uStill ) * exp( - fract( uBeat ) * 4.0 ) * smoothstep( 0.0, 0.08, fract( uBeat ) ); }
      #else
      const bool OTHER = true;
      #endif
      const vec3 CYAN = vec3( 0.1, 1.35, 2.3 ), WARM = vec3( 3.4, 1.7, 0.35 ), WHITE = vec3( 1.7, 2.6, 3.0 );
      /** Fine lines that cross in waves, as on a banknote; they are gone before they get finer than the picture. */
      float engraved( vec2 p ) {
        float a = p.y * 260.0 + 5.0 * sin( p.x * 21.0 ), b = p.y * 260.0 - 5.0 * sin( p.x * 21.0 + 1.3 ), w = max( fwidth( a ), fwidth( b ) );
        return max( smoothstep( 0.6, 1.0, sin( a ) ), smoothstep( 0.6, 1.0, sin( b ) ) ) * ( 1.0 - smoothstep( 0.5, 1.6, w ) );
      }
      /** An eye: a bright ring with a pupil that follows somebody, blinks, and is an arc when it is glad. */
      vec3 eye( vec2 p ) {
        float r = length( p ), w = fwidth( r ) + 0.01, shut = smoothstep( 0.965, 0.99, sin( uTime * 0.9 ) ) * ( 1.0 - uGlad ), lid = smoothstep( 0.0, 0.08, abs( p.y ) - ( 1.0 - shut ) * 1.1 );
        vec2 q = p - uGaze * 0.34; float iris = 1.0 - smoothstep( 0.6 - w, 0.6 + w, length( q ) ), pupil = 1.0 - smoothstep( 0.3 - w, 0.3 + w, length( q ) ), glint = 1.0 - smoothstep( 0.1 - w, 0.1 + w, length( q - vec2( -0.2, 0.24 ) ) );
        #ifdef BEAR
        lid = max( lid, uSleep * smoothstep( 0.05, 0.1, abs( p.y ) ) );
        #endif
        vec3 open = mix( vec3( 0.9, 1.25, 1.4 ), CYAN * 0.55, iris ); open = mix( open, vec3( 0.01, 0.015, 0.04 ), pupil ) + WHITE * glint;
        vec2 a = p + vec2( 0.0, 0.3 ); float arc = ( 1.0 - smoothstep( 0.11 - w, 0.11 + w, abs( length( a ) - 0.62 ) ) ) * smoothstep( -0.02, 0.08, a.y );
        return mix( mix( open, vec3( 0.02, 0.06, 0.1 ), lid ), vec3( 0.01, 0.03, 0.06 ) + WHITE * 1.1 * arc, uGlad ) + CYAN * 0.35 * smoothstep( 0.86, 0.95, r );
      }
      void main() {
        // it dissolves in front of a camera that it runs into, all of it alike, or one would look into its hollow inside
        float close = distance( cameraPosition, uMid ) - uThick; if ( close < 2.4 && fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) > smoothstep( 1.1, 2.4, close ) ) discard;
        float kind = floor( vKind + 0.5 ), front = gl_FrontFacing ? 1.0 : -1.0; vec3 n = normalize( vN ) * front, to = normalize( cameraPosition - vSpot );
        bool golden = kind == ${KIND.gold}.0 || kind == ${KIND.coin}.0 || kind == ${KIND.rose}.0;
        float line = kind == ${KIND.gold}.0 ? engraved( vUv ) : 0.0;
        float ao = vOpen, rim = pow( clamp( 1.0 - dot( n, to ), 0.0, 1.0 ), 4.0 ); vec3 g = glowAt( vSpot.xz + n.xz * 0.8 ), r = reflect( - to, n );
        // how much light it takes on, what it mirrors in its own colour, and how soft
        vec3 paint = golden ? vec3( 0.3, 0.135, 0.018 ) : kind == ${KIND.metal}.0 ? vec3( 0.05, 0.046, 0.048 ) : vec3( 0.035 ), tint = kind == ${KIND.rose}.0 ? vec3( 1.0, 0.44, 0.3 ) : golden ? vec3( 1.0, 0.66, 0.2 ) : kind == ${KIND.metal}.0 ? vec3( 0.42, 0.44, 0.5 ) : vec3( 0.04 );
        if ( kind == ${KIND.rose}.0 ) paint = vec3( 0.2, 0.05, 0.022 );
        #ifndef BEAR
        if ( kind == ${KIND.iron}.0 ) { paint = vec3( 0.014, 0.075, 0.052 ); tint = vec3( 0.16, 0.3, 0.26 ); }
        else if ( kind == ${KIND.china}.0 ) { paint = vec3( 0.62, 0.6, 0.54 ); tint = vec3( 0.16 ); }
        else if ( kind == ${KIND.cloth}.0 ) { paint = vec3( 0.42, 0.022, 0.03 ); tint = vec3( 0.015 ); }
        else if ( kind == ${KIND.straw}.0 ) { paint = vec3( 0.46, 0.3, 0.1 ); tint = vec3( 0.03 ); }
        #endif
        float soft = kind == ${KIND.rubber}.0 || ( OTHER && kind >= ${KIND.cloth}.0 ) ? 4.5 : kind == ${KIND.metal}.0 ? 3.0 : 2.2 + line;
        #ifdef BEAR
        // brown lacquer with a shine of copper, cream, chrome, and glass that is nearly black
        if ( kind == ${OWN.fur}.0 ) { paint = vec3( 0.21, 0.078, 0.03 ); tint = vec3( 0.62, 0.3, 0.14 ); soft = 2.9; } else if ( kind == ${OWN.cream}.0 ) { paint = vec3( 0.5, 0.35, 0.22 ); tint = vec3( 0.1 ); soft = 3.6; }
        else if ( kind == ${OWN.silver}.0 ) { paint = vec3( 0.075, 0.076, 0.085 ); tint = vec3( 0.62, 0.64, 0.7 ); soft = 2.4; } else if ( kind == ${OWN.glass}.0 ) { paint = vec3( 0.008 ); tint = vec3( 0.16 ); soft = 1.4; }
        #endif
        vec4 city = cityIn( vSpot, r, soft ); vec3 seen = mix( mix( g * 0.6 + uHaze * 0.5, vec3( 0.07, 0.06, 0.15 ) + uHaze * 0.7, smoothstep( -0.1, 0.5, r.y ) ), city.rgb, city.a );
        // what shines on metal is above all the bright line where the city meets the sky
        float line0 = ( r.y - 0.14 ) * 4.5, lights = 0.6 * exp( - line0 * line0 ) + 0.17 * smoothstep( -0.2, 0.9, r.y ) + 0.03;
        // it is of gold: also in the darkest street one sees that
        vec3 c = ( paint * dusk( n, g, vHigh, ao ) * 1.9 + tint * ( seen * mix( 0.85, 1.1, rim ) + ( golden ? 1.0 : 0.3 ) * lights ) * mix( 0.35, 1.0, ao ) ) * ( 1.0 - 0.24 * line )
          + tint * vec3( 0.8, 0.85, 1.0 ) * ( golden ? 2.4 : 0.8 ) * pow( max( dot( r, vec3( -0.465, 0.788, 0.404 ) ), 0.0 ), 60.0 );
        // the light of its own flame falls on the iron below it
        if ( OTHER && ( kind == ${KIND.iron}.0 || kind == ${KIND.cloth}.0 ) ) c += paint * WARM * 0.9 * uFull * max( 0.0, n.y * 0.5 + 0.5 ) * smoothstep( 0.4, 1.3, vHigh );
        if ( OTHER && kind == ${KIND.pane}.0 ) {
          // a flame of gas behind old glass: white in its middle, and it never burns quite still
          float up = ( vHigh - 1.42 ) / 0.26, lick = 0.9 + 0.1 * sin( uTime * 11.0 + sin( uTime * 4.3 ) * 2.0 ) * ( 1.0 - uStill ), heart = exp( - up * up * 1.6 );
          c = ( WARM * mix( 0.28, 0.62, heart ) + vec3( 1.3, 1.05, 0.6 ) * heart * 0.5 ) * lick * ( uFull + uKick ) * mix( 0.75, 1.0, abs( dot( n, to ) ) ) + city.rgb * city.a * 0.12;
        } else if ( kind == ${KIND.ring}.0 && uRing.x >= 0.0 ) c = uRing * ( 0.85 + 0.15 * sin( uTime * 9.0 + vHigh * 14.0 ) ) + WHITE * uKick;
        else if ( kind == ${KIND.seam}.0 || kind == ${KIND.ring}.0 ) {
          // it fills from the feet up, and a light runs along
          float up = clamp( vHigh / TALL, 0.0, 1.0 ), lit = 1.0 - smoothstep( uFull - 0.03, uFull + 0.03, up - 0.02 ), run = pow( max( 0.0, 0.5 + 0.5 * sin( ( vSpot.x + vSpot.z + vHigh ) * 4.0 - uTime * mix( 5.0, 0.6, uStill ) ) ), 6.0 );
          c = mix( CYAN * ( 0.5 + 0.9 * run ), WARM * ( 0.75 + 0.6 * run ), lit ) * ( kind == ${KIND.ring}.0 ? 1.0 : 0.8 ) + WARM * uKick;
          #ifdef BEAR
          if ( kind == ${KIND.ring}.0 ) c = mix( PINK, WARM, lit ) * ( 0.45 + 0.75 * beat() ) + WARM * 0.6 * uKick;
          c *= 1.0 - 0.75 * uSleep;
          #endif
        } else if ( kind == ${KIND.eyeL}.0 || kind == ${KIND.eyeR}.0 ) c = eye( vUv );
        else if ( kind == ${KIND.slot}.0 ) c = WARM * ( 0.12 + 1.6 * uKick + 0.5 * uFull );
        #ifdef BEAR
        else if ( kind == ${OWN.screen}.0 ) {
          // what it wants to see, and around that how long it is still on; nothing but rings of light before and afterwards
          vec2 p = vUv - 0.5; float r = length( p ) * 2.0, w = fwidth( r ) + 0.005, turn = atan( p.x, p.y ) / 6.2832; turn += step( turn, 0.0 );
          vec3 rings = mix( CYAN, PINK, 0.5 + 0.5 * sin( r * 9.0 - uBeat * 3.1416 ) ) * ( 0.1 + 0.4 * pow( max( 0.0, 0.5 + 0.5 * sin( r * 18.0 - uBeat * 6.2832 ) ), 4.0 ) );
          if ( uCall < 0.0 ) c = rings * ( 1.0 - 0.9 * uSleep );
          else {
            vec2 q = p / ( 0.94 + 0.05 * beat() ) + 0.5; vec3 s = texture2D( uArt, vec2( ( uCall + clamp( q.x, 0.0, 1.0 ) ) / ${EMOTES.length}.0, ( 0.5 + clamp( q.y, 0.0, 1.0 ) ) / 1.5 ) ).rgb;
            c = rings * 0.12 + s * 1.3 + mix( PINK * 0.5, WHITE, uLeft ) * ( 1.0 - smoothstep( 0.035 - w, 0.035 + w, abs( r - 0.9 ) ) ) * step( turn, uLeft ) + WARM * 0.5 * uKick;
          }
          c *= 0.86 + 0.14 * sin( vUv.y * 420.0 ) * ( 1.0 - smoothstep( 0.3, 1.2, fwidth( vUv.y ) * 420.0 ) );
        }
        else if ( kind == ${OWN.sign}.0 ) { float s = texture2D( uArt, vec2( clamp( vUv.x, 0.0, 1.0 ), clamp( vUv.y, 0.02, 0.98 ) * 0.5 / 1.5 ) ).r; c = mix( PINK, WARM, 0.5 + 0.5 * sin( vUv.x * 5.0 - uTime * 1.3 ) ) * s * ( 0.85 + 0.5 * beat() ) * ( 1.0 - 0.7 * uSleep ) + PINK * 0.03; }
        else if ( kind == ${OWN.tiles}.0 ) {
          // panes of light that change with every beat
          vec2 g = vUv * 2.6, id = floor( g ), f = abs( fract( g ) - 0.5 ); float d = dice( id + mod( floor( uBeat * ( 1.0 - uStill ) ), 32.0 ) * 3.7 ), pane = 1.0 - smoothstep( 0.41, 0.46, max( f.x, f.y ) );
          c = c * 0.4 + mix( mix( CYAN, PINK, step( 0.45, d ) ), WARM, step( 0.86, d ) ) * ( 0.06 + 0.5 * step( 0.5, dice( id * 1.7 + d ) ) * ( 0.45 + 0.55 * beat() ) ) * pane * ( 1.0 - uSleep );
        }
        else if ( kind == ${OWN.bars}.0 ) {
          vec2 g = vUv * vec2( 26.0, 7.0 ), id = floor( g ), f = abs( fract( g ) - 0.5 ); float high = ( 0.25 + 0.5 * dice( vec2( id.x, floor( uBeat * 2.0 * ( 1.0 - uStill ) ) ) ) + 0.35 * beat() ) * ( 1.0 - uSleep );
          c = mix( CYAN, PINK, vUv.y ) * ( 0.04 + 0.9 * step( ( id.y + 0.5 ) / 7.0, high ) ) * ( 1.0 - smoothstep( 0.32, 0.46, max( f.x, f.y ) ) );
        }
        #endif
        else c += golden ? tint * ( WARM * 0.05 * uFull + 0.35 * uKick ) * ( 0.4 + 0.6 * ( 1.0 - ao ) + rim ) : vec3( 0.0 );
        #ifdef BEAR
        // the panes it stands on shine up at it
        if ( kind == ${OWN.fur}.0 || kind == ${OWN.cream}.0 || kind == ${OWN.silver}.0 ) c += paint * ( PINK * 0.34 * max( 0.0, - n.y ) + CYAN * 0.4 * max( 0.0, - n.x ) + PINK * 0.2 * max( 0.0, n.x ) + WARM * 0.12 * max( 0.0, n.z * 0.5 + 0.5 ) ) * ( 0.5 + 0.8 * beat() ) * ( 1.0 - uSleep ) * ao;
        #endif
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }`,
  });
}

/** A beam of light that is seen over the roofs: brightest in its middle and at its foot. */
export function beam(d: Disposer, time: { value: number }, shape: BufferGeometry = new CylinderGeometry(2.4, 1.5, 130, 36, 1, true).translate(0, 65, 0), hue: readonly [number, number, number] = [1, 0.62, 0.16]): { mesh: Mesh; power: { value: number }; /** 1: it begins over the pig and not on the ground */ lifted: { value: number } } {
  const power = { value: 0 }, lifted = { value: 0 }, look = d.add(new ShaderMaterial({ uniforms: { uTime: time, uPower: power, uLifted: lifted, uHue: { value: hue } }, side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'varying vec3 vN, vV; varying float vUp; void main() { vUp = uv.y; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vV = - p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float uTime, uPower, uLifted; uniform vec3 uHue; varying vec3 vN, vV; varying float vUp;
      void main() { float flat_ = abs( dot( normalize( vN.xz ), normalize( vV.xz ) ) ), up = max( 0.0, 1.0 - vUp ) * mix( 1.0, smoothstep( 0.03, 0.12, vUp ), uLifted ), rise = 0.5 + 0.5 * sin( vUp * 60.0 - uTime * 2.4 );
        gl_FragColor = vec4( uHue * flat_ * flat_ * flat_ * up * ( 0.62 + 0.38 * rise * rise ) * uPower, 1.0 ); }` }));
  const mesh = new Mesh(d.add(shape), look); mesh.renderOrder = 2; mesh.frustumCulled = false; return { mesh, power, lifted };
}
