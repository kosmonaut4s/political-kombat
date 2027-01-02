import { AdditiveBlending, type BufferGeometry, CanvasTexture, FrontSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { uStill } from './city/shared';
import { write } from './EggKit';
import { type Hue, HUES } from './VoteLook';

/** Half the width and height of a piece of a speech, in metres. */
export const PIECE = { w: 0.94, h: 0.52 } as const;
const DICE = /* glsl */`float dice( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float cloud( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f *= f * ( 3.0 - 2.0 * f ); return mix( mix( mix( dice( i ), dice( i + vec3( 1, 0, 0 ) ), f.x ), mix( dice( i + vec3( 0, 1, 0 ) ), dice( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( dice( i + vec3( 0, 0, 1 ) ), dice( i + vec3( 1, 0, 1 ) ), f.x ), mix( dice( i + vec3( 0, 1, 1 ) ), dice( i + 1.0 ), f.x ), f.y ), f.z ); }`;
const VERTEX = 'varying vec3 vN, vL, vTo, vP; varying vec2 vUv; void main() { vP = position; vL = normal; vUv = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vN = mat3( modelMatrix ) * normal; vTo = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';

export interface PieceState { /** how bright */ uPower: { value: number }; /** from 0 to 1: it is gone */ uGone: { value: number }; /** the colour of its lane */ uHue: { value: Hue } }
/** A piece on its way: a phrase is a soap bubble, beautiful and with nothing in it; a fact is a block of concrete. */
export interface Flyer { root: Group; state: PieceState; /** how much of its writing is there */ fade(k: number): void; put(text: string, fact: boolean): void }

/** The skins of both, which all pieces share but for their state. */
export function flyer(d: Disposer, time: { value: number }, shapes: { bubble: BufferGeometry; block: BufferGeometry; page: BufferGeometry }, dots: number): Flyer {
  const root = new Group(), state: PieceState = { uPower: { value: 1 }, uGone: { value: 0 }, uHue: { value: HUES[0] } }, high = Math.round((dots * PIECE.h) / PIECE.w), art: CanvasTexture = canvasTexture(d, dots, high, (c) => c.clearRect(0, 0, dots, high)), uniforms = { uTime: time, uStill, tArt: { value: art }, ...state };
  const bubble = new Mesh(shapes.bubble, d.add(new ShaderMaterial({ uniforms, vertexShader: VERTEX, transparent: true, premultipliedAlpha: true, depthWrite: false, side: FrontSide, fragmentShader: /* glsl */`
    uniform float uTime, uStill, uPower, uGone; uniform vec3 uHue; varying vec3 vN, vL, vTo, vP; ${DICE}
    void main() {
      vec3 n = normalize( vN ), l = normalize( vL ), to = normalize( vTo ); float edge = 1.0 - abs( dot( n, to ) ), t = uTime * mix( 1.0, 0.2, uStill );
      // it tears from one spot on
      if ( uGone > 0.0 && cloud( l * 5.0 + 7.0 ) * 0.7 + 0.3 * dice( floor( l * 26.0 ) ) < uGone * 1.15 ) discard;
      // the skin is thin above and thick below, and what runs down in it has every colour
      float skin = 1.1 * l.y + 0.5 * cloud( l * 2.3 + vec3( t * 0.25, - t * 0.4, 0.0 ) ) + 0.22 * sin( l.x * 5.0 + t ); vec3 film = 0.5 + 0.5 * cos( 6.2832 * ( skin + vec3( 0.0, 0.33, 0.67 ) ) ); float rim = edge * edge;
      vec3 c = mix( film, uHue * 0.55, 0.45 ) * ( 0.05 + 0.35 * rim + 1.5 * rim * rim * edge );
      // the lamps of the square, once on the outside and once, upside down, on the inside
      c += vec3( 1.5, 1.6, 1.8 ) * ( 1.0 - smoothstep( 0.05, 0.10, length( ( l.xy - vec2( -0.52, 0.56 ) ) * vec2( 0.55, 1.5 ) ) ) ) + vec3( 0.5, 0.55, 0.7 ) * ( 1.0 - smoothstep( 0.02, 0.10, length( ( l.xy - vec2( 0.56, -0.58 ) ) * vec2( 0.6, 1.5 ) ) ) );
      c += uHue * uGone * 1.4; gl_FragColor = vec4( c * uPower, ( 0.46 * ( 1.0 - rim ) + 0.1 ) * min( 1.0, uPower ) * ( 1.0 - uGone ) );
    }` })));
  const block = new Mesh(shapes.block, d.add(new ShaderMaterial({ uniforms, vertexShader: VERTEX, transparent: true, fragmentShader: /* glsl */`
    uniform float uTime, uStill, uPower, uGone; uniform sampler2D tArt; varying vec3 vN, vL, vTo, vP; ${DICE}
    void main() {
      if ( uGone > 0.0 && cloud( vP * 9.0 + 3.0 ) < uGone * 1.1 ) discard;
      vec3 n = normalize( vN ), l = normalize( vL ), to = normalize( vTo ); vec2 a = vec2( ${PIECE.w.toFixed(2)}, ${PIECE.h.toFixed(2)} ), p = vP.xy; bool front = l.z > 0.7;
      // concrete as it comes out of its boards: clouds, pores, the seam between two boards and the four holes of the anchors
      float fog_ = cloud( vP * 3.1 ) * 0.5 + cloud( vP * 8.0 ) * 0.3 + cloud( vP * 27.0 ) * 0.2, pore = smoothstep( 0.80, 0.90, cloud( vP * 44.0 + 9.0 ) ) * 0.55, seam = exp( - ( vP.y - 0.02 ) * ( vP.y - 0.02 ) * 12100.0 ) * 0.5, hole = length( abs( p ) - a * vec2( 0.86, 0.74 ) ), dark = front ? ( 1.0 - smoothstep( 0.026, 0.036, hole ) ) * 0.85 + ( 1.0 - smoothstep( 0.036, 0.060, hole ) ) * 0.2 : 0.0;
      vec3 stone = mix( vec3( 0.20, 0.21, 0.23 ), vec3( 0.46, 0.46, 0.45 ), fog_ ) * ( 1.0 - pore ) * ( 1.0 - seam ) * ( 1.0 - dark ); float bump = ( cloud( vP * 30.0 + vec3( 0.06, 0.0, 0.0 ) ) - cloud( vP * 30.0 ) ) * 0.9;
      vec3 c = stone * ( vec3( 0.34, 0.38, 0.55 ) * ( 0.65 + 0.35 * n.y ) + vec3( 1.5, 0.95, 0.6 ) * max( 0.0, dot( n, normalize( vec3( -0.5, 0.75, 0.2 ) ) ) + bump ) + vec3( 0.9, 0.16, 0.08 ) * max( 0.0, - n.y ) * 0.8 );
      // somebody has sprayed on it what it says; around it the warning light burns
      vec4 t = front ? texture2D( tArt, p / a * 0.5 + 0.5 ) : vec4( 0.0 ); c = mix( c, vec3( 0.016, 0.006, 0.008 ), t.a * ( 0.97 - 0.25 * pore ) );
      vec3 q = abs( vP ) - vec3( a, 0.17 ); float near = front ? max( q.x, q.y ) : max( q.z, max( q.x < - 0.02 ? q.x : - 1.0, q.y < - 0.02 ? q.y : - 1.0 ) ); c += vec3( 2.4, 0.22, 0.08 ) * smoothstep( -0.045, -0.012, near ) * ( 0.55 + 0.45 * sin( uTime * 9.0 ) * ( 1.0 - uStill ) );
      gl_FragColor = vec4( c, min( 1.0, uPower ) );
    }` })));
  const look = d.add(new MeshBasicMaterial({ map: art, transparent: true, depthWrite: false, toneMapped: false })), page = new Mesh(shapes.page, look); bubble.renderOrder = 9; block.renderOrder = 9; page.renderOrder = 10; root.add(bubble, block, page); root.visible = false;
  return { root, state, fade: (k) => { look.opacity = k; }, put: (text, fact) => {
    bubble.visible = page.visible = !fact; block.visible = fact; const c = (art.image as HTMLCanvasElement).getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, dots, high); c.shadowBlur = 0;
    const lines = halves(tr(text)), longest = Math.max(...lines.map((s) => s.length)), size = high * (lines.length > 1 ? 0.28 : longest < 9 ? 0.46 : 0.36), ink = fact ? '#fff' : '#ffffff'; c.shadowColor = fact ? 'transparent' : 'rgba(0,0,0,0.9)'; c.shadowBlur = fact ? 0 : size * 0.35;
    lines.forEach((s, i) => { const y = high * (0.51 + (i - (lines.length - 1) / 2) * 0.285); for (let k = 0; k < (fact ? 1 : 2); k++) write(c, s, dots / 2, y, size, dots * (fact ? 0.8 : 0.78), ink, 900); }); art.needsUpdate = true;
  } };
}
/** Long writing in two lines that are about as long as each other. */
export function halves(text: string): string[] {
  const words = text.split(' '); if (words.length < 2 || text.length < 12) return [text]; let best = 1, least = Infinity; for (let i = 1; i < words.length; i++) { const long = Math.max(words.slice(0, i).join(' ').length, words.slice(i).join(' ').length); if (long < least) { least = long; best = i; } } return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}
export const shapes = (d: Disposer, fine: boolean) => ({ bubble: d.add(new SphereGeometry(1, fine ? 56 : 28, fine ? 36 : 18).scale(PIECE.w, PIECE.h, 0.42)), block: d.add(new RoundedBoxGeometry(PIECE.w * 2, PIECE.h * 2, 0.34, fine ? 3 : 1, 0.022)), page: d.add(new PlaneGeometry(PIECE.w * 2, PIECE.h * 2).translate(0, 0, 0.1)) });

/** The ring that a piece has to be in when it is caught. */
export function hoop(d: Disposer, hue: Hue, fine: boolean): { mesh: Mesh; power(k: number): void } {
  const look = d.add(new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false })), mesh = new Mesh(d.add(new TorusGeometry(1, 0.024, fine ? 10 : 6, fine ? 96 : 48).scale(PIECE.w + 0.09, PIECE.h + 0.09, 0.8)), look); mesh.renderOrder = 8;
  return { mesh, power: (k) => { look.color.setRGB(hue[0] * k, hue[1] * k, hue[2] * k); } };
}
