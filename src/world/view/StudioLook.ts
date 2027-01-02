import { AdditiveBlending, Box3, BufferGeometry, type CanvasTexture, CircleGeometry, Color, DoubleSide, Float32BufferAttribute, FrontSide, Group, type IUniform, LessEqualDepth, MathUtils, Mesh, ShaderMaterial, TorusGeometry, Vector3 } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { type Bulletin, type Prop, SIGNS } from '../guide/bulletin';
import { DECK, DESK, HOLO, WALL } from '../guide/studio';
import { uStill } from './city/shared';
import { ramp, write } from './EggKit';
import { read as readFigure } from './FestLook';
import { read as readTale } from './TaleLook';
import { neon } from './VoteLook';

/** What the light of the studio is made of: its wall of lamps and how the floor mirrors it, the band around its edge, the name on the desk, the air in its open front, and the pictures of light. */
type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;
const LONG = 2 * WALL.r * WALL.half, HIGH = WALL.high - WALL.low, f = (v: number) => v.toFixed(4);
const DOTS = /* glsl */`
/** The lamps of a wall: near by every one of them is a round point, from further away they are a picture. \`p\` in metres. */
float lamps( vec2 p, float pitch ) { vec2 q = p / pitch; float w = max( fwidth( q.x ), fwidth( q.y ) ); vec2 c = fract( q ) - 0.5; return mix( 1.9 * ( 1.0 - smoothstep( 0.24, 0.46, length( c ) ) ), 1.0, smoothstep( 0.12, 0.45, w ) ); }`;
/** What the wall shows at a place, from 0 to 1 in both directions; the floor asks for the same with a softer picture. */
const WALL_GLSL = /* glsl */`
uniform float uTime, uStill, uTurn, uPower; uniform vec3 uMood; uniform sampler2D tNew, tOld;
vec3 wallAt( vec2 p, float lod ) {
  float t = uTime * ( 1.0 - 0.85 * uStill ), y = p.y; vec2 q = ( p - vec2( 0.5, 0.66 ) ) * vec2( ${f(LONG / HIGH)}, 1.0 ); float r = length( q ), a = atan( q.x, q.y ), soft = 0.004 + 0.012 * lod;
  vec3 c = mix( vec3( 0.006, 0.012, 0.035 ), uMood * 0.16 + vec3( 0.0, 0.012, 0.05 ), smoothstep( 0.0, 1.0, y ) );
  // a dial without numbers: it is always a quarter past something
  float tick = smoothstep( 0.90 - soft * 2.0, 0.94, abs( cos( a * 30.0 ) ) ), big = smoothstep( 0.985, 0.995, abs( cos( a * 6.0 ) ) ), band = smoothstep( 0.515 - soft, 0.515, r ) * ( 1.0 - smoothstep( 0.55, 0.55 + soft, r ) );
  c += uMood * 0.34 * band * max( tick * 0.55, big ) + uMood * 0.22 * exp( - abs( r - 0.585 ) / ( 0.004 + soft ) ) + uMood * 0.10 * exp( - abs( r - 0.72 - 0.02 * sin( a * 3.0 + t * 0.6 ) ) / ( 0.006 + soft ) );
  float sweep = fract( ( a - t * 0.5 ) / 6.2832 ); c += uMood * 0.16 * pow( max( sweep, 0.0 ), 9.0 ) * ( 1.0 - smoothstep( 0.50, 0.515, r ) );
  // what runs from one side to the other, in rows
  float row = floor( y * 26.0 ), seed = fract( sin( row * 91.7 ) * 4375.5 ), run = fract( p.x * 0.6 - t * ( 0.05 + 0.09 * seed ) + seed * 7.0 ), line = 1.0 - smoothstep( 0.02, 0.10 + soft, abs( fract( y * 26.0 ) - 0.5 ) ); c += uMood * 0.20 * line * step( 0.55, seed ) * smoothstep( 0.72, 1.0, run ) * ( 1.0 - 0.6 * exp( - r * r * 4.0 ) );
  // a new picture comes in behind a bright edge
  float at = uTurn * 1.2 - 0.1 - 0.06 * ( y - 0.5 ), k = smoothstep( at - 0.02, at, p.x ); vec3 art = mix( textureLod( tNew, p, lod ).rgb, textureLod( tOld, p, lod ).rgb, k ); float edge = exp( - abs( p.x - at ) * 42.0 ) * step( 0.001, uTurn ) * step( uTurn, 0.999 );
  c *= 1.0 - 0.72 * clamp( max( art.r, max( art.g, art.b ) ) * 1.4, 0.0, 1.0 ); return ( c + art * 1.75 + ( uMood + 0.35 ) * edge * 1.3 ) * uPower;
}`;
const light = (d: Disposer, uniforms: Record<string, IUniform>, vertexShader: string, fragmentShader: string, more: Partial<ConstructorParameters<typeof ShaderMaterial>[0]> = {}) => d.add(new ShaderMaterial({ uniforms: { uStill, ...uniforms }, vertexShader, fragmentShader, ...more }));
const ADD = { transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide } as const;
const PLAIN = 'varying vec2 vUv, vP; void main() { vUv = uv; vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
/** A strip on a curve: `at` gives the place for 0 to 1 along it. Looks to the side where `at` runs to the right. */
function bent(n: number, at: (u: number) => readonly [x: number, z: number], low: number, high: number): BufferGeometry {
  const g = new BufferGeometry(), p: number[] = [], uv: number[] = [], index: number[] = []; for (let i = 0; i <= n; i++) { const [x, z] = at(i / n); p.push(x, low, z, x, high, z); uv.push(i / n, 0, i / n, 1); if (i < n) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
  g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setIndex(index); return g;
}

// ------------------------------------------------------------------ what stands on the wall
/** Two lines where one would be too long. */
function lines(c: CanvasRenderingContext2D, text: string, x: number, y: number, high: number, most: number, ink: string): void {
  const all = tr(text), words = all.split(' '); if (all.length < 17 || words.length < 2) { write(c, all, x, y, high, most, ink, 700); return; }
  let cut = 1, best = Infinity; for (let i = 1; i < words.length; i++) { const k = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length); if (k < best) { best = k; cut = i; } }
  write(c, words.slice(0, cut).join(' '), x, y - high * 0.52, high, most, ink, 700); write(c, words.slice(cut).join(' '), x, y + high * 0.52, high, most, ink, 700);
}
const INK = { white: '#eaf6ff', blue: '#5fd0ff', red: '#ff4a5e', gold: '#ffc95a', pink: '#ff7ad0', grey: '#9db4cc' } as const, THREE = [INK.gold, INK.blue, INK.pink] as const;
const title = (c: CanvasRenderingContext2D, w: number, h: number, text: string, ink: string) => { const high = h * 0.085; c.font = `800 ${high}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; const wide = Math.min(w * 0.5, c.measureText(tr(text)).width) + high * 1.1; c.fillStyle = ink; c.beginPath(); c.roundRect(w / 2 - wide / 2, h * 0.045, wide, high * 1.3, high * 0.16); c.fill(); write(c, text, w / 2, h * 0.045 + high * 0.69, high, w * 0.5, '#06121f', 800); };
/** The band at its foot, behind the desk. */
const foot = (c: CanvasRenderingContext2D, w: number, h: number, left: string) => { c.fillStyle = 'rgba(95,208,255,0.16)'; c.fillRect(0, h * 0.86, w, h * 0.14); c.fillStyle = INK.blue; c.fillRect(0, h * 0.86, w, h * 0.008); write(c, left, w * 0.2, h * 0.935, h * 0.075, w * 0.34, INK.white, 700); write(c, SIGNS.day, w * 0.8, h * 0.935, h * 0.075, w * 0.34, INK.white, 700); };
/** A sun, a cloud, a fog and a moon, `r` large. */
function sky(c: CanvasRenderingContext2D, kind: number, x: number, y: number, r: number): void {
  c.lineCap = 'round'; c.lineWidth = r * 0.13; const ball = (a: number, b: number, k: number) => { c.beginPath(); c.arc(x + a * r, y + b * r, k * r, 0, Math.PI * 2); c.fill(); };
  if (kind === 0) { c.fillStyle = c.strokeStyle = INK.gold; c.shadowColor = INK.gold; c.shadowBlur = r * 0.5; ball(0, 0, 0.46); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66); c.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92); c.stroke(); } }
  else if (kind === 1) { c.fillStyle = '#b9d6ee'; c.shadowColor = INK.blue; c.shadowBlur = r * 0.3; ball(-0.42, 0.14, 0.36); ball(0.02, -0.14, 0.5); ball(0.48, 0.16, 0.34); c.fillRect(x - r * 0.42, y + r * 0.12, r * 0.92, r * 0.38); c.strokeStyle = INK.blue; for (const k of [-0.4, 0, 0.4]) { c.beginPath(); c.moveTo(x + k * r, y + r * 0.68); c.lineTo(x + (k - 0.1) * r, y + r * 0.92); c.stroke(); } }
  else { c.fillStyle = INK.pink; c.shadowColor = INK.pink; c.shadowBlur = r * 0.4; c.beginPath(); c.arc(x, y - r * 0.1, r * 0.6, 0.35, Math.PI * 1.35); c.arc(x + r * 0.3, y - r * 0.32, r * 0.5, Math.PI * 1.22, 0.42, true); c.fill(); c.strokeStyle = '#9c8ab8'; for (const [k, l] of [[0.5, 0.8], [0.74, 0.62], [0.98, 0.72]]) { c.beginPath(); c.moveTo(x - l * r, y + k * r * 0.95); c.lineTo(x + l * r, y + k * r * 0.95); c.stroke(); } }
  c.shadowBlur = 0;
}
/** Which picture: the name of the programme, the top story, the numbers, and the outlook. */
export type Face = 'show' | 'top' | 'numbers' | 'end';
export const FACES: readonly Face[] = ['show', 'top', 'numbers', 'end'];
const MOODS: Readonly<Record<Face, readonly [number, number, number]>> = { show: [0.16, 0.72, 1.5], top: [1.5, 0.2, 0.42], numbers: [0.1, 0.95, 1.2], end: [0.85, 0.34, 1.45] };
const WEATHER = [['Morgens', 'Ausreden'], ['Mittags', 'Zuständigkeit'], ['Abends', 'Nebel']] as const;
/** `k`: how far the numbers have been counted, 0 to 1. What matters stands high: below that there are the desk and the anchor. */
export function drawFace(c: CanvasRenderingContext2D, w: number, h: number, face: Face, b: Bulletin, k = 1): void {
  c.setTransform(1, 0, 0, 1, 0, 0); c.shadowBlur = 0; c.globalAlpha = 1; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); foot(c, w, h, face === 'show' ? `${tr(SIGNS.anchor)}, ${tr(SIGNS.job)}` : `${tr(SIGNS.show)} ${tr(SIGNS.late)}`);
  if (face === 'show') { neon(c, SIGNS.show, w / 2, h * 0.27, h * 0.32, w * 0.8, INK.blue, 900); write(c, SIGNS.late, w / 2, h * 0.49, h * 0.125, w * 0.6, INK.white, 700); return; }
  if (face === 'top') { title(c, w, h, SIGNS.top, INK.red); const [one, two] = tr(b.top.head).split('|'); neon(c, one, w / 2, h * 0.31, h * 0.235, w * 0.84, INK.white, 900); neon(c, two ?? '', w / 2, h * 0.52, h * 0.2, w * 0.8, INK.gold, 900); return; }
  if (face === 'numbers') {
    title(c, w, h, SIGNS.numbers, INK.blue);
    b.numbers.forEach(({ label, n }, i) => { const x = w * (0.18 + 0.32 * i), on = ramp(k, i * 0.25, i * 0.25 + 0.5); neon(c, String(Math.round(n * on)), x, h * 0.325, h * 0.27, w * 0.28, THREE[i], 900); c.fillStyle = THREE[i]; c.fillRect(x - w * 0.11, h * 0.47, w * 0.22 * on, h * 0.014); lines(c, label, x, h * 0.565, h * 0.078, w * 0.28, INK.white); }); return;
  }
  title(c, w, h, SIGNS.outlook, INK.pink); WEATHER.forEach(([when, what], i) => { const x = w * (0.2 + 0.3 * i); sky(c, [1, 0, 2][i], x, h * 0.315, h * 0.115); write(c, when, x, h * 0.495, h * 0.068, w * 0.26, INK.grey, 700); write(c, what, x, h * 0.575, h * 0.095, w * 0.27, INK.white, 800); });
}

export interface Wall { meshes: Mesh[]; power: { value: number }; mood: Color; show(face: Face, b: Bulletin, k?: number): void; update(dt: number): void }
/** The wall of lamps and its picture in the floor. */
export function wallOf(d: Disposer, time: { value: number }, low: boolean): Wall {
  const w = low ? 1024 : 2048, h = Math.round((w * HIGH) / LONG), blank: Draw = (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); }, two = [canvasTexture(d, w, h, blank), canvasTexture(d, w, h, blank)] as const, mood = new Color(...MOODS.show), to = new Color(...MOODS.show);
  const u = { uTime: time, uTurn: { value: 1 }, uPower: { value: 1 }, uMood: { value: mood }, tNew: { value: two[0] as CanvasTexture }, tOld: { value: two[1] as CanvasTexture } }; let now: Face | null = null, was = '';
  const on = (u_: number): readonly [number, number] => { const a = -WALL.half + 2 * WALL.half * u_, r = WALL.r + 0.02; return [r * Math.sin(a), WALL.z - r * Math.cos(a)]; };
  const wall = new Mesh(d.add(bent(36, on, WALL.low, WALL.high)), light(d, u, PLAIN, /* glsl */`
    ${WALL_GLSL} ${DOTS} varying vec2 vUv;
    void main() { vec2 w = fwidth( vUv ) * vec2( ${w}.0, ${h}.0 ); gl_FragColor = vec4( wallAt( vUv, max( 0.0, log2( max( w.x, w.y ) ) ) ) * lamps( vUv * vec2( ${f(LONG)}, ${f(HIGH)} ), 0.0125 ), 1.0 ); }`, { side: DoubleSide }));
  // the polished floor: the ray that comes back from it goes on to the wall and to the ring of lamps in the ceiling
  const disc = new CircleGeometry(1, 64).rotateX(-Math.PI / 2).scale(DECK.a * 0.962, 1, DECK.b * 0.962).translate(0, 0.006, 0);
  const floor = new Mesh(d.add(disc), light(d, u, 'varying vec3 vL; varying vec3 vEye; void main() { vL = position; vEye = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', /* glsl */`
    ${WALL_GLSL} varying vec3 vL, vEye;
    void main() {
      vec3 v = normalize( vL - vEye ), r = vec3( v.x, abs( v.y ) + 1e-4, v.z ); vec2 o = vL.xz - vec2( 0.0, ${f(WALL.z)} ); float a = dot( r.xz, r.xz ) + 1e-5, b = dot( o, r.xz ), t = ( sqrt( max( b * b - a * ( dot( o, o ) - ${f(WALL.r ** 2)} ), 0.0 ) ) - b ) / a; vec3 p = vL + r * t;
      vec2 uv = vec2( 0.5 + atan( p.x, ${f(WALL.z)} - p.z ) / ${f(2 * WALL.half)}, ( p.y - ${f(WALL.low)} ) / ${f(HIGH)} ), e = smoothstep( vec2( -0.02 ), vec2( 0.03 ), uv ) * smoothstep( vec2( -0.02 ), vec2( 0.03 ), 1.0 - uv ); float edge = pow( max( 1.0 - r.y, 0.0 ), 3.0 ), back = step( p.z, 0.0 );
      vec3 c = wallAt( clamp( uv, 0.0, 1.0 ), 2.2 + t * 0.12 ) * e.x * e.y * back;
      float up = ${f(DECK.top)} / r.y; vec2 q = ( vL.xz + r.xz * up ) / vec2( ${DECK.a}, ${DECK.b} ); float k = ( length( q ) - 0.77 ) * 34.0; c += vec3( 1.5, 1.32, 1.05 ) * exp( - k * k ) * uPower * 0.8;
      // where nobody has polished it for a while it is duller
      float worn = 0.86 + 0.14 * sin( vL.x * 1.7 + sin( vL.z * 2.3 ) * 1.4 ) * sin( vL.z * 1.9 ); gl_FragColor = vec4( c * ( 0.07 + 0.62 * edge ) * worn, 1.0 );
    }`, { ...ADD, side: FrontSide })); floor.renderOrder = 2;
  return { meshes: [wall, floor], power: u.uPower, mood,
    show: (face, b, k = 1) => {
      const key = `${face}|${b.top.head}|${b.numbers.map((n) => n.n).join(',')}|${b.end}|${Math.round(k * 14)}`; if (key === was) return; was = key;
      if (face !== now) { const old = u.tNew.value; u.tNew.value = u.tOld.value; u.tOld.value = old; u.uTurn.value = now ? 0 : 1; now = face; to.setRGB(...MOODS[face]); }
      const c = (u.tNew.value.image as HTMLCanvasElement).getContext('2d')!; drawFace(c, w, h, face, b, Math.round(k * 14) / 14); u.tNew.value.needsUpdate = true;
    },
    update: (dt) => { u.uTurn.value = Math.min(1, u.uTurn.value + dt / 0.75); mood.lerp(to, Math.min(1, dt * 3)); } };
}

/** What runs around the edge of the deck, in lamps; twice around it. */
export function bandOf(d: Disposer, time: { value: number }): { mesh: Mesh; power: { value: number }; put(words: string): void } {
  const w = 3072, h = 64, power = { value: 1 }, blank: Draw = (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); }, art = canvasTexture(d, w, h, blank, true); art.anisotropy = 8; let now = '';
  const mesh = new Mesh(d.add(bent(96, (u) => { const a = u * Math.PI * 2; return [DECK.a * 0.999 * Math.sin(a), DECK.b * 0.999 * Math.cos(a)]; }, -0.465, -0.075)), light(d, { uTime: time, uPower: power, tArt: { value: art } }, PLAIN, /* glsl */`
    uniform float uTime, uStill, uPower; uniform sampler2D tArt; varying vec2 vUv; ${DOTS}
    void main() { vec2 p = vec2( vUv.x * 2.0 + uTime * 0.045 * ( 1.0 - uStill ), vUv.y ); gl_FragColor = vec4( ( texture2D( tArt, p ).rgb * 2.1 + vec3( 0.006, 0.02, 0.04 ) ) * lamps( vUv * vec2( 36.2, 0.39 ), 0.0122 ) * uPower, 1.0 ); }`, { side: DoubleSide }));
  return { mesh, power, put: (words) => { if (words === now) return; now = words; const c = (art.image as HTMLCanvasElement).getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); blank(c, w, h); neon(c, words, w / 2, h * 0.54, h * 0.74, w * 0.985, '#7fd8ff', 800); art.needsUpdate = true; } };
}
/** The name of the programme on the front of the desk, and what the air in the open front is like. */
export function signsOf(d: Disposer, time: { value: number }): Mesh[] {
  const art = canvasTexture(d, 1024, 512, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); neon(c, SIGNS.show, w / 2, h * 0.4, h * 0.44, w * 0.86, INK.blue, 900); write(c, SIGNS.late, w / 2, h * 0.75, h * 0.17, w * 0.8, INK.white, 700); }), half = 0.385;
  const name = new Mesh(d.add(bent(12, (u) => { const a = -half + 2 * half * u, r = DESK.r + 0.204; return [r * Math.sin(a), DESK.z + r * Math.cos(a)]; }, 0.2, 0.9)), light(d, { uTime: time, tArt: { value: art } }, PLAIN, `uniform sampler2D tArt; varying vec2 vUv; ${DOTS} void main() { gl_FragColor = vec4( ( texture2D( tArt, vUv ).rgb * 1.5 + vec3( 0.002, 0.008, 0.02 ) ) * lamps( vUv * vec2( 1.16, 0.7 ), 0.008 ), 1.0 ); }`));
  const air = new Mesh(d.add(bent(24, (u) => { const a = -DECK.open + 2 * DECK.open * u; return [DECK.a * 0.955 * Math.sin(a), DECK.b * 0.955 * Math.cos(a)]; }, 0.04, DECK.top - 0.04)), light(d, { uTime: time }, 'varying vec2 vUv, vP; varying float vFar; void main() { vUv = uv; vP = position.xy; vec4 v = modelViewMatrix * vec4( position, 1.0 ); vFar = - v.z; gl_Position = projectionMatrix * v; }', /* glsl */`
    uniform float uTime, uStill; varying vec2 vUv, vP; varying float vFar;
    void main() { float t = uTime * ( 1.0 - 0.9 * uStill ), e = min( min( vUv.x, 1.0 - vUv.x ) * 7.0, min( vUv.y, 1.0 - vUv.y ) * 4.0 ), fine = 0.5 + 0.5 * sin( vP.x * 46.0 + 2.0 * sin( vP.y * 2.0 - t * 1.4 ) ), rise = pow( max( fract( vP.y * 0.22 - t * 0.13 ), 0.0 ), 10.0 ); gl_FragColor = vec4( vec3( 0.16, 0.62, 1.1 ) * ( 0.55 * exp( - e * 7.0 ) + 0.018 + 0.016 * fine + 0.05 * rise ) * smoothstep( 0.4, 3.0, vFar ), 1.0 ); }`, ADD)); air.renderOrder = 6;
  return [name, air];
}

// ------------------------------------------------------------------ the pictures of light
const GOLD = [2.5, 1.35, 0.32] as const, CYAN = [0.28, 1.35, 2.1] as const;
/** Each of them is a model that the city has anyway; `turn`: how it stands before it begins to turn. */
const SHAPES: Readonly<Record<Prop, { hue: readonly [number, number, number]; of(): Promise<BufferGeometry[]> }>> = {
  pig: { hue: GOLD, of: () => figure('assets/fest/pig.glb', 'near_') }, bear: { hue: CYAN, of: () => figure('assets/fest/bear.glb', 'near_') }, ram: { hue: GOLD, of: () => figure('assets/vote/ram.glb', 'near') },
  gold: { hue: GOLD, of: () => figure('assets/fest/pig.glb', 'coin') }, files: { hue: CYAN, of: () => tale('briefcase') }, rostrum: { hue: CYAN, of: () => tale('rostrum') }, bureau: { hue: CYAN, of: () => tale('bureau') }, fuse: { hue: GOLD, of: () => tale('fuse') },
  // nothing has happened, and this is how much
  nothing: { hue: CYAN, of: () => Promise.resolve([new TorusGeometry(0.5, 0.13, 20, 64).scale(0.74, 1, 1)]) },
};
const placed = (m: Mesh): BufferGeometry => { m.updateWorldMatrix(true, false); const g = new BufferGeometry(); /* in the file they are whole numbers */ for (const k of ['position', 'normal'] as const) { const a = m.geometry.attributes[k]; g.setAttribute(k, new Float32BufferAttribute(Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getY(i), a.getZ(i)]).flat(), 3)); } g.setIndex(m.geometry.index); return g.applyMatrix4(m.matrixWorld); };
const figure = async (path: string, name: string) => [...(await readFigure(path)).entries()].filter(([n]) => (name.endsWith('_') ? n.startsWith(name) : n === name)).map(([, m]) => placed(m));
const tale = async (name: string) => { const { near } = await readTale(name), g = new BufferGeometry(); for (const k of ['position', 'normal'] as const) g.setAttribute(k, near.attributes[k]); g.setIndex(near.index); return [g]; };

/** What floats beside the anchor: a thing made of light, over the plate that makes it. */
export class Hologram {
  readonly group = new Group(); private readonly thing = new Group(); private readonly rise = { value: 0 }; private readonly hue = { value: new Color() }; private readonly tall = { value: 1 }; private readonly looks: readonly [ShaderMaterial, ShaderMaterial]; private now: Prop | null = null; private there = false; private readonly beam: Mesh;
  constructor(private readonly d: Disposer, private readonly time: { value: number }, private readonly gone: () => boolean) {
    const { rise, hue, tall, group } = this, u = { uTime: time, uRise: rise, uHue: hue, uTall: tall }; group.position.set(HOLO.x, HOLO.y, HOLO.z); group.add(this.thing);
    const vertex = 'uniform float uTall; varying vec3 vN, vV; varying float vH; void main() { vec4 v = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vV = - v.xyz; vH = position.y / uTall; gl_Position = projectionMatrix * v; }', cut = 'if ( vH > uRise ) discard;';
    // first only its depth, or one would see its back through its front
    this.looks = [light(d, u, vertex, `uniform float uRise; varying float vH; void main() { ${cut} gl_FragColor = vec4( 0.0 ); }`, { colorWrite: false, transparent: true, side: FrontSide }), light(d, u, vertex, /* glsl */`
      uniform float uTime, uStill, uRise, uTall; uniform vec3 uHue; varying vec3 vN, vV; varying float vH;
      void main() {
        ${cut} vec3 n = normalize( vN ); float edge = pow( max( 1.0 - abs( dot( n, normalize( vV ) ) ), 0.0 ), 1.7 ), t = uTime * ( 1.0 - uStill ), y = vH * uTall, w = fwidth( y ) * 190.0, scan = mix( 0.62 + 0.38 * sin( y * 190.0 - t * 5.0 ), 0.62, smoothstep( 1.2, 3.0, w ) ), pass = exp( - 90.0 * pow( abs( fract( vH * 0.5 - t * 0.14 ) - 0.5 ), 2.0 ) ), top = exp( - ( uRise - vH ) * 26.0 ) * step( uRise, 1.0 );
        gl_FragColor = vec4( uHue * ( ( 0.13 + 0.16 * max( n.y, 0.0 ) + 1.05 * edge ) * scan + 0.22 * pass + 1.4 * top ), 1.0 );
      }`, { ...ADD, side: FrontSide, depthFunc: LessEqualDepth })];
    const cone = new BufferGeometry(), p: number[] = [], v: number[] = [], index: number[] = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; for (const [r, y, k] of [[0.5, 0, 1], [0.86, HOLO.high + 0.3, 0]]) { p.push(Math.sin(a) * r, y, Math.cos(a) * r); v.push(i / 40, k); } if (i < 40) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    cone.setAttribute('position', new Float32BufferAttribute(p, 3)); cone.setAttribute('uv', new Float32BufferAttribute(v, 2)); cone.setIndex(index); this.beam = new Mesh(d.add(cone), light(d, u, PLAIN, 'uniform float uTime, uStill, uRise; uniform vec3 uHue; varying vec2 vUv; void main() { float t = uTime * ( 1.0 - uStill ); gl_FragColor = vec4( uHue * pow( max( vUv.y, 0.0 ), 2.4 ) * ( 0.10 + 0.05 * sin( vUv.x * 75.4 + t ) + 0.05 * sin( vUv.x * 188.5 - t * 2.0 ) ) * clamp( uRise, 0.0, 1.0 ), 1.0 ); }', ADD)); this.beam.renderOrder = 5; group.add(this.beam);
  }
  /** Null: it goes out. */
  show(prop: Prop | null): void {
    if (prop === this.now) return; this.now = prop; this.there = false; if (!prop) return; const { hue, of } = SHAPES[prop];
    void of().then((all) => {
      if (this.gone() || this.now !== prop) return; const box = new Box3(), size = new Vector3(), mid = new Vector3(); for (const g of all) { g.computeBoundingBox(); box.union(g.boundingBox!); } box.getSize(size); box.getCenter(mid); const k = Math.min(HOLO.high / size.y, 1.5 / Math.hypot(size.x, size.z));
      // the files belong to others as well: what is moved here is a copy
      this.thing.clear(); for (const g of all) { const own = this.d.add(g.clone().translate(-mid.x, -box.min.y, -mid.z).scale(k, k, k)); this.looks.forEach((m, i) => { const o = new Mesh(own, m); o.renderOrder = 3 + i; this.thing.add(o); }); }
      this.tall.value = size.y * k; this.thing.position.y = 0.16 + Math.max(0, (HOLO.high - size.y * k) * 0.45); this.hue.value.setRGB(...hue); this.rise.value = 0; this.there = true;
    }).catch((e: unknown) => console.warn('hologram', e));
  }
  update(dt: number): void { const still = uStill.value; this.rise.value = MathUtils.damp(this.rise.value, this.there ? 1.06 : 0, still ? 1e3 : this.there ? 2.1 : 5, dt); this.thing.visible = this.beam.visible = this.rise.value > 0.01; this.thing.rotation.y = still ? 0.5 : -0.35 + Math.sin(this.time.value * 0.45) * 0.9; }
}
