import { type Camera, type CanvasTexture, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SRGBColorSpace, type Texture } from 'three';
import { readSheet } from '@/game/engine/assets';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { assetUrl } from '@/services/assetUrl';
import { EMPTY, type Office, OFFICES, SMALL } from '../guide/posters';
import { type Shared, uStill } from './city/shared';
import { write } from './EggKit';
import { halves } from './SpeechLook';
import { DICE, HUES, neon } from './VoteLook';

/**
 * A poster made of light. It is a window: a wall with a ring in the colour of the office lies behind it, a head stands in it with a real depth of its own, and the words float in front.
 * The heads are pictures with a second one that says how deep every point lies (tools/posters); the shader walks along the look of the player until it meets the skin.
 */
export const SHEET = { w: 3.1, h: 4.9, /** above the ground, out of the slot of the projector */ base: 0.7, /** how far light goes beyond its edge */ pad: 0.4 } as const;
/** Metres: where the head begins above the lower edge, how tall its picture is, where the name of the office begins, and how high the field of the promise is. */
const HEAD = { low: 0.52, tall: (SHEET.w * 800) / 640 }, NAME = { low: SHEET.h - 0.56, high: 0.39 }, SAYS = { low: 0.2, high: 1.755 };
/** The sheet that is written on: the name above, the promise below. */
const ART = { w: 1024, h: 704, name: 128 } as const;
const f = (v: number) => v.toFixed(4);
const VERTEX = 'varying vec3 vP, vEye; void main() { vP = position; vEye = ( inverse( modelViewMatrix ) * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
const fragment = (steps: number) => /* glsl */`
uniform float uTime, uStill, uPower, uWake, uShow, uSeed; uniform vec3 uHue; uniform vec2 uTile; uniform sampler2D tFace, tDeep, tText; varying vec3 vP, vEye;
${DICE}
const float W = ${f(SHEET.w)}, H = ${f(SHEET.h)}, FRONT = 0.24, BACK = -0.56, WALL = -0.80, WORDS = 0.34;
vec2 tile( vec2 p ) { return vec2( p.x / W + 0.5, ( p.y - ${f(HEAD.low)} ) / ${f(HEAD.tall)} ); }
vec2 onSheet( vec2 q ) { return uTile + clamp( q, 0.003, 0.997 ) * vec2( 0.25, 0.5 ); }
float skin( vec2 p ) { return mix( BACK, FRONT, textureLod( tDeep, onSheet( tile( p ) ), 0.0 ).r ); }
void main() {
  float moves = 1.0 - uStill, t = uTime * moves + uSeed * 17.0, side = vEye.z < 0.0 ? -1.0 : 1.0; vec3 p = vec3( vP.x * side, vP.y + H * 0.5, 0.0 ), d = normalize( p - vec3( vEye.x * side, vEye.y + H * 0.5, abs( vEye.z ) ) );
  // from its edge one would look along it without an end
  vec2 go = d.xy / min( d.z, -0.3 );
  // now and then a strip of it is out of step
  float beat = floor( t * 9.0 ), band = floor( p.y * 5.0 + dice( vec2( beat, 3.0 ) ) * 5.0 ); p.x += moves * step( 0.978, dice( vec2( floor( t * 2.2 ), uSeed + 1.0 ) ) ) * step( 0.72, dice( vec2( band, beat ) ) ) * ( dice( vec2( band, beat + 7.0 ) ) - 0.5 ) * 0.30;
  vec2 in2 = vec2( W * 0.5 - abs( p.x ), min( p.y, H - p.y ) ); float window = smoothstep( 0.0, 0.03, in2.x ) * smoothstep( 0.0, 0.03, in2.y );
  // the wall behind: dots that thin out to the top, and the ring of a stamp
  vec2 b = p.xy + go * WALL; float up = clamp( b.y / H, 0.0, 1.0 ); vec2 cell = fract( b / 0.105 ) - 0.5; float soft = fwidth( b.x ) / 0.105, dots = ( 1.0 - smoothstep( 0.40 * ( 1.0 - up * 1.15 ) - 0.08 - soft, 0.40 * ( 1.0 - up * 1.15 ) + soft, length( cell ) ) ) * step( up, 0.87 );
  vec2 c = b - vec2( 0.0, ${f(HEAD.low + HEAD.tall * 0.66)} ); float r = length( c ), a = atan( c.x, c.y ), e = fwidth( r ) + 0.006, ring = ( 1.0 - smoothstep( 0.022, 0.022 + e, abs( r - 1.30 ) ) ) + 0.55 * ( 1.0 - smoothstep( 0.010, 0.010 + e, abs( r - 1.46 ) ) ) + 0.5 * ( 1.0 - smoothstep( 0.030, 0.030 + e, abs( r - 1.38 ) ) ) * step( 0.55, fract( ( a + t * 0.05 ) * 12.0 / 6.28319 * 2.0 ) );
  vec3 wall = mix( vec3( 0.010, 0.014, 0.034 ), uHue * 0.10, up * up ) + uHue * ( 0.085 * dots + 0.30 * ring ) + uHue * 0.10 * exp( - r * r * 0.9 );
  vec3 col = wall * window; float al = 0.80 * window;
  // the head
  float z = BACK;
  ${steps ? `{ float last = FRONT, over = FRONT - skin( p.xy + go * FRONT ); z = FRONT; for ( int i = 1; i <= ${steps}; i ++ ) { float y = FRONT + ( BACK - FRONT ) * float( i ) / ${steps.toFixed(1)}, gap = y - skin( p.xy + go * y ); if ( gap <= 0.0 ) { z = mix( last, y, clamp( over / max( over - gap, 1e-4 ), 0.0, 1.0 ) ); break; } last = y; over = gap; z = y; } }` : 'z = skin( p.xy + go * skin( p.xy ) );'}
  vec2 q = tile( p.xy + go * z ), flat_ = tile( p.xy ); vec4 face = textureGrad( tFace, onSheet( q ), dFdx( flat_ ) * vec2( 0.25, 0.5 ), dFdy( flat_ ) * vec2( 0.25, 0.5 ) );
  float k = face.a * smoothstep( 0.0, 0.06, min( q.x, 1.0 - q.x ) ) * smoothstep( 0.0, 0.16, q.y ) * smoothstep( 0.0, 0.02, 1.0 - q.y ) * smoothstep( 0.0, 0.1, p.y );
  // until somebody comes it is only a shape in one colour; then the picture climbs up in it
  float edge = uWake * ( H + 0.8 ) - 0.4, real = 1.0 - smoothstep( edge - 0.06, edge + 0.06, p.y ), grey = dot( face.rgb, vec3( 0.3, 0.55, 0.15 ) );
  vec3 head = mix( uHue * ( grey * 0.75 + 0.02 ), face.rgb * 1.30 + uHue * grey * 0.05, real ); col = mix( col, head, k ); al = mix( al, 0.97, k );
  // the words, on a shade of their own
  float above = step( 2.9, p.y ); vec2 w = p.xy + go * ( above > 0.5 ? 0.05 : WORDS ); float shade = 0.88 * ( 1.0 - smoothstep( 1.50, 2.45, w.y ) ) * window; col = col * ( 1.0 - shade ) + uHue * 0.012 * shade; al = mix( al, 0.95, shade );
  float v = above > 0.5 ? 1.0 - ( ${f(NAME.low + NAME.high)} - w.y ) / ${f(NAME.high)} * ${f(ART.name / ART.h)} : ( w.y - ${f(SAYS.low)} ) / ${f(SAYS.high)} * ${f(1 - ART.name / ART.h)};
  vec2 per = vec2( 1.0 / W, ${f((1 - ART.name / ART.h) / SAYS.high)} ), u = vec2( w.x / W + 0.5, v ); float own = above > 0.5 ? step( ${f(NAME.low)}, w.y ) * step( w.y, ${f(NAME.low + NAME.high)} ) : step( ${f(SAYS.low)}, w.y ) * step( w.y, ${f(SAYS.low + SAYS.high)} );
  float grain = dice( floor( vec2( u.x * 56.0, w.y * 17.0 ) ) ), gone = above > 0.5 ? 0.0 : 1.0 - uShow; u.x += gone * ( grain - 0.5 ) * 0.25;
  vec3 ink = textureGrad( tText, u, dFdx( w ) * per, dFdy( w ) * per ).rgb * own * step( abs( u.x - 0.5 ), 0.5 ) * step( gone, grain * 0.98 + 0.01 ); float full = clamp( max( ink.r, max( ink.g, ink.b ) ), 0.0, 1.0 );
  col = col * ( 1.0 - full ) + ink * 1.75; al = mix( al, 1.0, full );
  // what makes it light: lines across it, a pass of brightness, and its edge
  float fine = fwidth( p.y ) * 210.0, lines = mix( 0.90 + 0.10 * sin( p.y * 210.0 ), 0.90, smoothstep( 0.8, 2.6, fine ) ), pass = exp( - 30.0 * pow( abs( fract( p.y / H * 0.6 - t * 0.07 ) - 0.5 ), 2.0 ) ); col *= lines * ( 0.95 + 0.14 * pass );
  float rim = exp( - abs( in2.x ) * 70.0 ) * step( 0.0, in2.y ) + exp( - abs( in2.y ) * 70.0 ) * step( 0.0, in2.x ) * step( 1.0, p.y ), corner = step( max( abs( in2.x - 0.15 ), abs( in2.y - 0.15 ) ), 0.17 ) * step( 1.0, p.y );
  vec2 off = max( - in2, 0.0 ); float halo = exp( - length( off ) * 9.0 ) * ( 1.0 - window ) * smoothstep( - 0.05, 0.5, p.y ), born = exp( - max( p.y, 0.0 ) * 6.5 ) * smoothstep( - 0.16, 0.0, p.y ) * smoothstep( - 0.02, 0.25, in2.x );
  col += uHue * ( rim * ( 0.28 + 1.1 * corner ) + 0.055 * halo + born * ( 0.34 + 0.16 * sin( p.x * 23.0 + t * 1.7 ) * sin( p.x * 9.0 - t ) ) + 0.9 * exp( - abs( p.y - edge ) * 26.0 ) * window * step( 0.001, uWake ) * step( uWake, 0.999 ) );
  float fade = smoothstep( 0.0, 0.12, ${f(SHEET.pad)} - max( off.x, off.y ) ); gl_FragColor = vec4( col, al ) * uPower * fade * mix( 0.62, 1.0, max( real, 0.35 * uWake ) );
}`;

export interface Faces { hue: Texture; deep: Texture }
/** All heads on one sheet, and how deep they lie. Null when nobody waits for them any more. */
export async function faces(d: Disposer, s: Shared, gone: () => boolean): Promise<Faces | null> {
  const low = s.q.texture > 512 ? '' : '-low', sheets = await Promise.all(['faces', 'depth'].map((n) => readSheet(assetUrl(`assets/posters/${n}${low}.webp`)))), [hue, deep] = sheets; if (gone()) { for (const t of sheets) t.dispose(); return null; }
  hue.colorSpace = SRGBColorSpace; hue.anisotropy = Math.min(8, s.q.anisotropy); for (const t of sheets) d.add(t); await s.gr.upload(sheets); return { hue, deep };
}

/** What stands on it: a promise, that there is none left, or only the small print. */
export interface Words { name: string; says: string; /** the small print, as large as it should be */ small: boolean }
const INK = ['#7fe6ff', '#ff8fd6', '#ffe0a0', '#ffc27a'] as const;
function draw(c: CanvasRenderingContext2D, w: number, h: number, hue: number, { name, says, small }: Words): void {
  const k = w / ART.w, mid = w / 2, most = w * 0.9; c.setTransform(1, 0, 0, 1, 0, 0); c.shadowBlur = 0; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); neon(c, tr(name).toUpperCase(), mid, ART.name * 0.54 * k, 76 * k, most, INK[hue]);
  const print = `* ${tr(SMALL)}`; if (small) { for (const [i, line] of halves(print).entries()) write(c, line, mid, (300 + 168 * i) * k, 176 * k, most, '#ffffff', 900); return; }
  const [first, then] = tr(says).split('|'), big = halves(`${first}*`), size = big.length > 1 ? 122 : 142, rest = then.length > 30 ? halves(then) : [then]; let y = ART.name + 26 + size * 0.5;
  for (const line of big) { write(c, line, mid, y * k, size * k, most, '#ffffff', 900); y += size * 0.96; } y += big.length > 1 ? -22 : 6;
  for (const line of rest) { write(c, line, mid, y * k, 66 * k, most, INK[hue], 700); y += 68; }
  c.fillStyle = INK[hue]; c.globalAlpha = 0.5; c.fillRect(w * 0.06, 632 * k, w * 0.88, 3 * k); c.globalAlpha = 1; write(c, print, mid, 672 * k, 56 * k, most, '#ffffff', 700);
}

export interface Sheet { mesh: Mesh; /** how bright it is, from a shape to a picture, and how much of its promise is there */ power: { value: number }; wake: { value: number }; show: { value: number }; put(words: Words): void }
export function sheetOf(d: Disposer, s: Shared, time: { value: number }, art: Faces, office: Office, shape: PlaneGeometry): Sheet {
  const { id } = s.q, n = OFFICES.indexOf(office), w = id === 'LOW' ? 512 : id === 'MEDIUM' ? 768 : ART.w, h = Math.round((ART.h * w) / ART.w), power = { value: 1 }, wake = { value: 0 }, show = { value: 1 }; let now = '';
  const words: CanvasTexture = canvasTexture(d, w, h, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); }); words.anisotropy = Math.min(8, s.q.anisotropy);
  const look = d.add(new ShaderMaterial({ uniforms: { uStill, uTime: time, uPower: power, uWake: wake, uShow: show, uSeed: { value: n }, uHue: { value: HUES[office.hue] }, uTile: { value: [(n % 4) / 4, n < 4 ? 0.5 : 0] }, tFace: { value: art.hue }, tDeep: { value: art.deep }, tText: { value: words } }, vertexShader: VERTEX, fragmentShader: fragment(id === 'LOW' ? 0 : id === 'MEDIUM' ? 9 : 18), transparent: true, premultipliedAlpha: true, depthWrite: false, side: DoubleSide }));
  const mesh = new Mesh(shape, look); mesh.position.y = SHEET.base + SHEET.h / 2; mesh.renderOrder = 4;
  // lights and mist that are behind it come later: this keeps them there
  const back = new Mesh(d.add(new PlaneGeometry(SHEET.w, SHEET.h)), d.add(new MeshBasicMaterial({ colorWrite: false, side: DoubleSide, transparent: true }))); back.renderOrder = 5; mesh.add(back);
  return { mesh, power, wake, show, put: (what) => { const key = [tr(what.name), tr(what.says), tr(SMALL), what.small].join(); if (key === now) return; now = key; draw((words.image as HTMLCanvasElement).getContext('2d')!, w, h, office.hue, what); words.needsUpdate = true; } };
}
export const sheetShape = (d: Disposer): PlaneGeometry => d.add(new PlaneGeometry(SHEET.w + 2 * SHEET.pad, SHEET.h + 2 * SHEET.pad));
const flat = new Matrix4(), SPOTS = [-0.4, 0, 0.4].flatMap((a) => [-0.4, 0, 0.4].map((b) => [a * SHEET.w, b * SHEET.h] as const));
/** Some of the sheet is really in this picture, `most` metres away at the farthest. That it is drawn does not say so: whoever stands with their back to it has it just behind the lens. */
export function inSight(mesh: Mesh, lens: Camera, most: number): boolean {
  // the mirror on the houses looks at it as well, but nobody reads it there
  if (lens.parent?.type === 'CubeCamera') return false; const a = lens.matrixWorld.elements, m = mesh.matrixWorld.elements; if (Math.hypot(a[12] - m[12], a[13] - m[13], a[14] - m[14]) > most) return false;
  const e = flat.multiplyMatrices(lens.matrixWorldInverse, mesh.matrixWorld).premultiply(lens.projectionMatrix).elements;
  return SPOTS.some(([x, y]) => { const w = e[3] * x + e[7] * y + e[15]; return w > 0 && Math.abs(e[0] * x + e[4] * y + e[12]) < w && Math.abs(e[1] * x + e[5] * y + e[13]) < w; });
}
export const sayOf = (office: Office, at: number): string => (at < 0 ? EMPTY : office.says[at]);
