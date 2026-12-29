import { tr } from '@/i18n';
import { BoxGeometry, BufferGeometry, type CatmullRomCurve3, CircleGeometry, CustomBlending, CylinderGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, LatheGeometry, LinearMipmapLinearFilter, type Material, MathUtils, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector2, Vector3 } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { merged, plate, strut } from '@/game/arenas/kitCity';
import type { QualityProfile } from '@/game/rendering/quality';
import { DUSK_GLSL } from './PropsTrees';
import { GLOW_GLSL, type Shared, uStill } from './shared';
import { lettersReady } from './SignsArt';
import { NEON_GLSL } from './SkyDome';

type P3 = [number, number, number];
/** What flies over the city: a hover car, a drone with a parcel, a small one with a camera, one with a banner of light; and the lamps on the towers. */
export const FLYER = { car: 0, parcel: 1, film: 2, sign: 3, beacon: 4 } as const;
/** What a face is made of. Everything from `disc` on is seen through. */
const PART = { shell: 0, dark: 1, carbon: 2, motor: 3, guard: 4, box: 5, hump: 6, glass: 7, ball: 8, lens: 9, red: 10, green: 11, white: 12, search: 13, disc: 14, news: 15 } as const;
const PARTS = Object.entries(PART).map(([k, v]) => `const int ${k.toUpperCase()} = ${v};`).join(' ');
const PARCEL = 1 << FLYER.parcel, FILM = 1 << FLYER.film, SIGN = 1 << FLYER.sign, LARGE = PARCEL | SIGN;

/** Motors of the large ones and of the small one; x is to the left and z ahead. Then the camera ball, which turns by itself. */
const SIX = [30, 90, 150, 210, 270, 330].map((a): P3 => [Math.sin(a * MathUtils.DEG2RAD) * 0.7, 0.1, Math.cos(a * MathUtils.DEG2RAD) * 0.7]), FOUR: P3[] = [[0.2, 0.026, 0.165], [-0.2, 0.026, 0.165], [-0.2, 0.046, -0.165], [0.2, 0.046, -0.165]], BALL: P3 = [0, -0.072, 0.09];
const vec = (p: P3) => `vec3( ${p.map((v) => v.toFixed(3)).join(', ')} )`;
/** Left lamp of both sizes (the right one is its mirror image), and the one at the back. */
export const LAMP_GLSL = `const vec3 SIDE[ 2 ] = vec3[]( ${vec([0.7, 0.035, 0])}, ${vec([0.2, 0, 0.165])} ), TAIL[ 2 ] = vec3[]( ${vec([0, 0.06, -0.44])}, ${vec([0, 0.02, -0.16])} );`;
/** How something lies in the air: go.xyz is where its nose points, go.w how far it leans to its left. */
export const LYING_GLSL = /* glsl */`
mat3 lying( vec4 go ) { vec3 f = normalize( go.xyz ), r = normalize( cross( vec3( 0.0, 1.0, 0.0 ), f ) ), u = cross( f, r ); float c = cos( go.w ), s = sin( go.w ); return mat3( r * c - u * s, u * c + r * s, f ); }`;

/** A closed shell through rings along z: half its width, bottom and top. The smaller `e`, the squarer. */
function loft(rings: readonly (readonly [z: number, w: number, y0: number, y1: number])[], seg: number, e = 0.6): BufferGeometry {
  const g = new BufferGeometry(), pos: number[] = [], index: number[] = [], last = rings.length - 1, bend = (v: number) => Math.sign(v) * Math.abs(v) ** e;
  for (const [z, w, y0, y1] of rings) for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(bend(Math.cos(a)) * w, (y0 + y1) / 2 + (bend(Math.sin(a)) * (y1 - y0)) / 2, z); }
  for (let r = 0; r < last; r++) for (let i = 0; i < seg; i++) { const a = r * seg + i, b = r * seg + ((i + 1) % seg); index.push(a, b, a + seg, b, b + seg, a + seg); }
  for (const r of [0, last]) { const [z, , y0, y1] = rings[r], m = pos.length / 3; pos.push(0, (y0 + y1) / 2, z); for (let i = 0; i < seg; i++) index.push(m, r * seg + ((i + (r ? 0 : 1)) % seg), r * seg + ((i + (r ? 1 : 0)) % seg)); }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
const lathe = (points: readonly (readonly [number, number])[], seg: number) => new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), seg);
const box = (w: number, h: number, l: number, x: number, y: number, z: number) => new BoxGeometry(w, h, l).translate(x, y, z);
/** The room in which a rotor turns, as a flat square. Its normals say where in it, and which rotor it is: neighbours turn against each other. */
function disc([x, y, z]: P3, r: number, i: number): BufferGeometry {
  const g = new BufferGeometry(), c = [[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]];
  g.setAttribute('position', new Float32BufferAttribute(c.flatMap(([u, v]) => [x + u * r, y, z + v * r]), 3)); g.setAttribute('normal', new Float32BufferAttribute(c.flatMap(([u, v]) => [u, v, i]), 3));
  return g;
}

/** All drones in one shape, in metres; the shader leaves out what the one it draws does not have. Glass-like things come last, so that everything behind them is there already. */
function shape(fine: boolean): BufferGeometry {
  const out: BufferGeometry[] = [], n = fine ? 14 : 8, thin = fine ? 6 : 3;
  const put = (part: number, who: number, ...all: BufferGeometry[]) => { for (const g of all) out.push(g.setAttribute('uv', new Float32BufferAttribute(Float32Array.from({ length: g.attributes.position.count * 2 }, (_, i) => (i % 2 ? who : part)), 2))); };
  const motor = (k: number, [x, y, z]: P3) => lathe(fine ? [[0.016, -0.05], [0.04, -0.02], [0.043, 0.026], [0.03, 0.044], [0.011, 0.05], [0.001, 0.088]] : [[0.03, -0.05], [0.043, 0.03], [0.001, 0.075]], fine ? 10 : 6).scale(k, k, k).translate(x, y, z);
  const hoop = (r: number, k: number, [x, y, z]: P3) => lathe(fine ? [[r, -0.026 * k], [r + 0.007 * k, 0.014 * k], [r + 0.026 * k, 0.022 * k]] : [[r, -0.024 * k], [r + 0.02 * k, 0.022 * k]], fine ? 24 : 12).translate(x, y, z);

  // the large one: a tub, a shell on top of it, a battery on its back
  put(PART.dark, LARGE, loft([[-0.4, 0.05, -0.02, 0.03], [-0.35, 0.13, -0.05, 0.035], [-0.1, 0.185, -0.075, 0.04], [0.16, 0.175, -0.07, 0.04], [0.33, 0.11, -0.045, 0.035], [0.4, 0.04, -0.01, 0.03]], n));
  put(PART.shell, LARGE, loft([[-0.42, 0.05, 0.025, 0.06], [-0.36, 0.14, 0.018, 0.105], [-0.14, 0.2, 0.012, 0.15], [0.1, 0.2, 0.012, 0.155], [0.28, 0.14, 0.014, 0.125], [0.38, 0.08, 0.018, 0.085], [0.42, 0.03, 0.03, 0.055]], n));
  put(PART.hump, LARGE, loft([[-0.31, 0.045, 0.1, 0.14], [-0.28, 0.092, 0.09, 0.195], [0, 0.098, 0.1, 0.212], [0.05, 0.07, 0.11, 0.18]], fine ? 12 : 8, 0.4));
  for (const [i, m] of SIX.entries()) {
    const [x, y, z] = m, up: P3 = [x, y + 0.066, z];
    put(PART.carbon, LARGE, strut([x * 0.2, 0.045, z * 0.2], [x, y - 0.012, z], 0.035, 0.018, fine ? 8 : 4)); put(PART.motor, LARGE, motor(1, m)); put(PART.guard, LARGE, hoop(0.338, 1, up));
    if (fine) {
      // the joint at which the arm folds, and what holds the ring
      put(PART.dark, LARGE, strut([x * 0.33, 0.058, z * 0.33], [x * 0.43, 0.066, z * 0.43], 0.041, 0.037, 8));
      for (const a of [60, 180, 300]) { const t = (i * 60 + 30 + a) * MathUtils.DEG2RAD; put(PART.dark, LARGE, strut([x, y - 0.03, z], [x + Math.sin(t) * 0.342, y + 0.05, z + Math.cos(t) * 0.342], 0.008, 0.005, 3)); }
    }
  }
  put(PART.glass, LARGE, new SphereGeometry(0.034, fine ? 10 : 6, fine ? 7 : 4).translate(0, 0.012, 0.395)); put(PART.search, LARGE, new CircleGeometry(0.036, fine ? 10 : 6).rotateX(Math.PI / 2).translate(0, -0.088, 0.24)); put(PART.dark, LARGE, new CylinderGeometry(0.03, 0.042, 0.04, fine ? 10 : 6, 1, true).translate(0, -0.072, 0.24));
  if (fine) put(PART.dark, LARGE, ...[-1, 1].map((s) => strut([s * 0.07, 0.1, -0.32], [s * 0.12, 0.34, -0.4], 0.006, 0.003, 4)), new CylinderGeometry(0.03, 0.036, 0.022, 10).translate(0, 0.163, 0.14));
  // skids, the parcel and the clamp that holds it
  for (const s of [-1, 1]) {
    put(PART.carbon, PARCEL, strut([s * 0.33, -0.42, -0.31], [s * 0.33, -0.42, 0.31], 0.013, 0.013, thin), ...[-1, 1].flatMap((e) => [strut([s * 0.14, -0.04, e * 0.17], [s * 0.33, -0.42, e * 0.22], 0.015, 0.011, thin), ...(fine ? [strut([s * 0.33, -0.42, e * 0.31], [s * 0.33, -0.375, e * 0.4], 0.013, 0.009, 6)] : [])]));
    if (fine) put(PART.dark, PARCEL, box(0.018, 0.17, 0.09, s * 0.196, -0.15, 0), box(0.05, 0.02, 0.09, s * 0.18, -0.24, 0));
  }
  put(PART.box, PARCEL, (fine ? plate([[-0.168, -0.118], [0.168, -0.118], [0.168, 0.118], [-0.168, 0.118]], 0.44, { bevel: 0.01 }) : new BoxGeometry(0.356, 0.256, 0.44)).translate(0, -0.21, 0));
  // the rails of the banner
  put(PART.dark, SIGN, ...[-0.3, -0.75].map((y) => strut([0, y, -0.82], [0, y, 0.82], 0.013, 0.013, thin)), ...[-1, 1].flatMap((e) => [strut([0, -0.05, e * 0.14], [0, -0.3, e * 0.6], 0.005, 0.005, 3), strut([0, -0.3, e * 0.81], [0, -0.75, e * 0.81], 0.007, 0.007, 3)]));

  // the small one with the camera
  put(PART.shell, FILM, loft([[-0.155, 0.018, 0.002, 0.026], [-0.125, 0.043, -0.012, 0.046], [-0.02, 0.052, -0.02, 0.058], [0.09, 0.046, -0.018, 0.046], [0.135, 0.032, -0.01, 0.03], [0.155, 0.014, 0, 0.018]], fine ? 14 : 6));
  put(PART.dark, FILM, loft([[-0.11, 0.02, -0.03, 0], [-0.08, 0.034, -0.036, 0], [0.04, 0.034, -0.036, 0], [0.07, 0.02, -0.03, 0]], fine ? 10 : 6, 0.4), box(0.1, 0.01, 0.03, 0, -0.026, 0.09), ...[-1, 1].map((s) => box(0.01, 0.055, 0.02, s * 0.047, -0.052, 0.09)));
  for (const m of FOUR) {
    const [x, y, z] = m;
    put(PART.carbon, FILM, strut([x * 0.2, 0.014, z * 0.45], [x, y - 0.01, z], 0.013, 0.008, thin), strut([x, y - 0.012, z], [x * 1.04, -0.115, z * 1.08], 0.007, 0.004, fine ? 4 : 3)); put(PART.motor, FILM, motor(0.46, m)); put(PART.guard, FILM, hoop(0.128, 0.24, [x, y + 0.031, z]));
  }
  put(PART.ball, FILM, new SphereGeometry(0.037, fine ? 14 : 7, fine ? 10 : 5).translate(...BALL)); put(PART.lens, FILM, new CylinderGeometry(0.018, 0.021, 0.018, fine ? 14 : 7).rotateX(Math.PI / 2).translate(BALL[0], BALL[1], BALL[2] + 0.038));

  // position lights as on an aeroplane: red on the left, green on the right, white behind
  if (fine) for (const [who, r, [x, y, z], [, ty, tz]] of [[LARGE, 0.021, [0.7, 0.035, 0], [0, 0.06, -0.43]], [FILM, 0.009, [0.2, 0.002, 0.165], [0, 0.02, -0.156]]] as [number, number, P3, P3][]) {
    put(PART.red, who, new SphereGeometry(r, 6, 4).translate(x, y, z)); put(PART.green, who, new SphereGeometry(r, 6, 4).translate(-x, y, z)); put(PART.white, who, new SphereGeometry(r, 6, 4).translate(0, ty, tz));
  }
  const solid = out.reduce((n, g) => n + (g.index ?? g.attributes.position).count, 0);
  put(PART.news, SIGN, new PlaneGeometry(1.6, 0.43).rotateY(Math.PI / 2).translate(0, -0.525, 0));
  for (const [i, [x, y, z]] of SIX.entries()) put(PART.disc, LARGE, disc([x, y + 0.066, z], 0.328, i));
  for (const [i, [x, y, z]] of FOUR.entries()) put(PART.disc, FILM, disc([x, y + 0.031, z], 0.124, i));
  const all = merged(out); all.addGroup(0, solid, 0); all.addGroup(solid, all.attributes.position.count - solid, 1);
  return all;
}

/** Three firms that carry parcels, one that films, and what is written in light. One row each. */
const ROWS = ['PAKET VIELLEICHT', 'EILT EHER NICHT', 'LUFTPOST 08/15', 'KANAL EGAL', 'IHR PAKET IST BEIM NACHBARN VON GEGENÜBER', 'DIESE DROHNE SUCHT EINEN PARKPLATZ', 'WERBEFREI FÜR NUR 4,99 IM MONAT', 'HIER KÖNNTE IHRE FAXNUMMER STEHEN'], WIDE = 1024, HIGH = 64, NEWS = 4;
function sheet(d: Disposer) {
  const draw = (c: CanvasRenderingContext2D) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, WIDE, HIGH * ROWS.length); c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.font = `700 ${HIGH * 0.86}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
    // a name gets the left half of its row, a line of the banner all of it
    for (const [i, t] of ROWS.map((r) => tr(r)).entries()) { const room = i < NEWS ? WIDE / 2 : WIDE, long = c.measureText(t).width, k = Math.min(1.5, (room - 40) / long); c.save(); c.translate((room - long * k) / 2, (i + 0.55) * HIGH); c.scale(k, 1); c.fillText(t, 0, 0); c.restore(); }
  };
  const t = canvasTexture(d, WIDE, HIGH * ROWS.length, draw), again = () => { const c = (t.image as HTMLCanvasElement).getContext('2d'); if (c) { draw(c); t.needsUpdate = true; } };
  t.minFilter = LinearMipmapLinearFilter; lettersReady().then(again, again);
  return t;
}

const VERTEX = /* glsl */`
${PARTS} ${GLOW_GLSL} ${LYING_GLSL}
attribute vec4 aAt, aGo, aLook; uniform float uTime; uniform vec3 uYou;
varying vec3 vP, vN, vL, vTo; flat varying vec3 vBelow; flat varying vec3 vOwn; flat varying int vPart;
void main() {
  int kind = int( aLook.x + 0.5 ); vPart = int( uv.x + 0.5 ); vP = position; vL = normal; vOwn = aLook.xzw;
  mat3 m = lying( aGo ); float size = aLook.y * aAt.w; vec3 p = m * position, n = m * normal;
  if ( vPart == DISC ) n = m * vec3( normal.x, 0.0, normal.y );
  if ( vPart == BALL || vPart == LENS ) {
    // the camera looks at the streets ahead of it, and now and then at whoever plays
    const vec3 C = ${vec(BALL)}; float own = aLook.w * 6.2832;
    vec3 street = normalize( m[ 2 ] * ( 0.6 + 0.4 * sin( uTime * 0.31 + own ) ) + m[ 0 ] * 0.7 * sin( uTime * 0.23 + own * 3.0 ) - vec3( 0.0, 0.8, 0.0 ) ), you = normalize( uYou - aAt.xyz );
    vec3 f = normalize( mix( street, you, smoothstep( 0.0, 0.35, sin( uTime * 0.19 + own * 5.0 ) ) ) ), r = normalize( cross( vec3( 0.001, 1.0, 0.002 ), f ) ); mat3 turn = mat3( r, cross( f, r ), f );
    p = m * C + turn * ( position - C ); n = turn * normal;
  }
  // light of the streets, from a circle as wide as it is high up
  vec2 a = aAt.xz; vBelow = ( glowAt( a ) + glowAt( a + vec2( 15.0, 6.0 ) ) + glowAt( a + vec2( -6.0, 15.0 ) ) + glowAt( a + vec2( -15.0, -6.0 ) ) + glowAt( a + vec2( 6.0, -15.0 ) ) ) * 0.2;
  vN = n; vec4 w = modelMatrix * vec4( aAt.xyz + p * size, 1.0 ); vTo = w.xyz - cameraPosition;
  gl_Position = ( ( int( uv.y + 0.5 ) >> kind ) & 1 ) == 0 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * w;
}`;

const FRAGMENT = /* glsl */`
${PARTS} ${NEON_GLSL} ${DUSK_GLSL}
uniform sampler2D uSheet; uniform vec3 uHaze; uniform float uTime, uCalm, uStill;
varying vec3 vP, vN, vL, vTo; flat varying vec3 vBelow; flat varying vec3 vOwn; flat varying int vPart;
const vec3 COAT[ 5 ] = vec3[]( vec3( 0.4, 0.6, 0.03 ), vec3( 0.8, 0.17, 0.02 ), vec3( 0.5, 0.6, 0.68 ), vec3( 0.52, 0.52, 0.58 ), vec3( 0.045, 0.05, 0.065 ) );
float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
/** 1 between a and b, with an edge of one pixel; and a thin line at 0 that gets paler, but not thinner than a pixel */
float within( float v, float a, float b ) { float w = fwidth( v ) + 1e-5; return smoothstep( a - w, a + w, v ) * ( 1.0 - smoothstep( b - w, b + w, v ) ); }
float line( float v, float wide ) { float w = fwidth( v ) + 1e-5, s = max( wide, w ); return ( 1.0 - smoothstep( s * 0.6, s * 1.4, abs( v ) ) ) * min( 1.0, wide / w ); }
/** What shows in a surface up here: the neon of the streets below, the haze, the clouds and the moon. */
vec3 around( vec3 r, float rough ) {
  vec3 above = mix( uHaze * 1.9, vec3( 0.035, 0.045, 0.14 ), smoothstep( 0.0, 0.6, r.y ) ), below = vBelow * 0.9 + uHaze * 0.6;
  #ifdef DETAIL
  // rows of signs; they slide along the shell when it turns
  float a = atan( r.x, r.z ) * 3.2, id = floor( a ), k = hash( vec2( id, 5.0 ) ), soft = 0.08 + rough * 0.4 + fwidth( a ), h = r.y + 0.42 + 0.2 * k;
  below += NEON[ int( k * 3.99 ) ] * smoothstep( 0.0, soft, a - id ) * ( 1.0 - smoothstep( 1.0 - soft, 1.0, a - id ) ) * exp( - h * h * mix( 90.0, 14.0, rough ) ) * mix( 1.5, 0.45, rough );
  #endif
  return mix( below, above, smoothstep( -0.16, 0.04, r.y ) ) + vec3( 0.5, 0.62, 1.0 ) * pow( max( 0.0, dot( r, vec3( -0.465, 0.788, 0.404 ) ) ), mix( 160.0, 14.0, rough ) ) * mix( 1.4, 0.16, rough );
}
void main() {
  float far = length( vTo ), clear = exp( - far * far * 4.41e-6 ), quiet = max( uCalm, uStill ), seed = vOwn.z; vec3 v = vTo / far; int firm = int( vOwn.y + 0.5 ); bool film = vOwn.x > 1.5 && vOwn.x < 2.5;
  vec3 hue = NEON[ film ? 0 : firm == 0 ? 4 : firm == 1 ? 3 : 1 ];
  if ( vPart == DISC ) {
    float r = length( vL.xy ); if ( r > 1.0 ) discard;
    // two blades that nobody can see: bright along the front edge, with a trace behind it. The slower pattern against it is what a camera makes of them.
    float way = mod( vL.z + 0.5, 2.0 ) < 1.0 ? 1.0 : -1.0, a = atan( vL.y, vL.x ) / 3.14159 * way, t = 1.0 - fract( a - uTime * 8.7 - seed * 7.0 - vL.z * 0.37 );
    float blade = exp( - t * 6.0 ) * smoothstep( 0.0, 0.07, t ) * ( 1.0 - quiet ), ghost = mix( 0.5 + 0.5 * cos( ( a + uTime * 0.9 + vL.z * 0.21 ) * 6.2832 ), 0.4, quiet );
    float chord = smoothstep( 0.1, 0.3, r ) * ( 1.0 - smoothstep( 0.93, 1.0, r ) ) * mix( 1.0, 0.45, r ), up = abs( v.y ), thick = min( 2.0, 1.0 / max( 0.2, up ) );
    // lamps below and the moon show in the blades where these stand across the look: two fixed beams of light, as on a record
    vec3 lit = ( vec3( 0.07, 0.09, 0.17 ) + uHaze * 0.9 + vBelow * 0.35 ) * mix( 1.0, 0.7, smoothstep( 10.0, 60.0, far ) ); float beam = pow( abs( dot( normalize( vN ), normalize( vec3( v.x, 0.0, v.z ) + 1e-4 ) ) ), 14.0 ), tip = exp( - ( r - 0.955 ) * ( r - 0.955 ) * 2600.0 );
    vec3 light = lit * chord * ( 0.02 + 1.1 * blade + 0.05 * ghost + 0.22 * beam ) * thick + lit * tip * ( 0.06 + 0.2 * ghost ); float veil = min( 0.7, chord * ( 0.05 + 0.3 * blade + 0.05 * ghost ) * thick );
    gl_FragColor = vec4( light * clear, veil * clear ); return;
  }
  if ( vPart == NEWS ) {
    // lamps on a net; the writing runs to the left on both sides
    float side = dot( normalize( vN ), v ) < 0.0 ? 1.0 : -1.0, s = - vP.z * side, h = ( vP.y + 0.74 ) / 0.43, along = fract( s / 6.6 + ( uStill > 0.5 ? 0.3 : uTime * 0.075 ) + seed ), row = ${NEWS}.0 + floor( seed * 3.99 );
    vec2 uv = vec2( along, ( ${ROWS.length - 1}.0 - row + clamp( h, 0.03, 0.97 ) ) / ${ROWS.length}.0 ), g = vec2( 1.0 / 6.6, 1.0 / ( 0.43 * ${ROWS.length}.0 ) ), q = vec2( s, vP.y );
    float t = textureGrad( uSheet, uv, dFdx( q ) * g, dFdy( q ) * g ).r; vec2 p = q * 62.0, w = fwidth( p ); float dots = mix( 1.0 - smoothstep( 0.2, 0.46, length( fract( p ) - 0.5 ) ), 0.55, smoothstep( 0.3, 0.8, max( w.x, w.y ) ) );
    vec3 c = mix( hue, vec3( 1.0, 0.5, 0.1 ), step( 0.5, fract( seed * 9.0 ) ) ); gl_FragColor = vec4( ( c * ( t * 2.6 + 0.05 ) * dots * ( 1.0 - uCalm ) + uHaze * 0.12 ) * clear, 0.42 * clear ); return;
  }
  vec3 n = normalize( vN ); if ( dot( n, v ) > 0.0 ) n = - n;
  vec3 r = reflect( v, n ), dull = dusk( n, vBelow * 2.4, 0.0, 1.0 ) + uHaze * 0.5, coat = COAT[ film ? ( seed < 0.6 ? 3 : 4 ) : firm ], c, light = vec3( 0.0 ); float rim = pow( max( 0.0, 1.0 + dot( n, v ) ), 4.0 ), wet = 1.0;
  if ( vPart == SHELL ) {
    float k = film ? 0.3 : 1.0, dark = 0.0; vec3 q = vP / k;
    #ifdef DETAIL
    dark = max( line( q.z - 0.235, 0.005 ), max( line( abs( q.x ) - 0.115, 0.005 ) * step( 0.5, vL.y ) * step( q.z, 0.235 ), line( q.z + 0.33, 0.005 ) ) );
    // slits for the air on both flanks, screws beside the seam
    dark = max( dark, within( q.z, -0.31, -0.19 ) * within( q.y, 0.045, 0.092 ) * step( 0.5, abs( vL.x ) ) * within( fract( q.z * 50.0 ), 0.2, 0.75 ) );
    #endif
    c = dull * coat * ( 1.0 - 0.85 * dark ) + around( r, 0.14 ) * ( 0.05 + 0.85 * rim ) * ( 1.0 - 0.7 * dark );
    // the name on the flank, from left to right on both sides, and a strip of light under the edge
    vec2 l = film ? vec2( vP.x > 0.0 ? 0.07 - vP.z : vP.z + 0.05, vP.y - 0.008 ) / vec2( 0.12, 0.018 ) : vec2( vP.x > 0.0 ? 0.2 - vP.z : vP.z + 0.17, vP.y - 0.05 ) / vec2( 0.37, 0.048 );
    if ( abs( vL.x ) > 0.35 && l.x > 0.0 && l.x < 1.0 && l.y > 0.0 && l.y < 1.0 ) { float t = texture2D( uSheet, vec2( l.x * 0.5, ( ${ROWS.length - 1}.0 - ( film ? 3.0 : float( firm ) ) + l.y ) / ${ROWS.length}.0 ) ).r; c = mix( c, dull * ( dot( coat, vec3( 0.33 ) ) > 0.2 ? vec3( 0.012 ) : vec3( 0.8 ) ), t ); }
    if ( ! film ) light = hue * 2.2 * line( vP.y - 0.027, 0.0035 ) * step( 0.2, length( vL.xz ) );
  } else if ( vPart == BOX ) {
    // cardboard with adhesive tape, two straps and an address nobody can read
    float strap = max( within( abs( vP.z ), 0.098, 0.128 ), within( abs( vP.x ), -1.0, 0.014 ) * step( 0.5, abs( vL.y ) + abs( vL.z ) ) ), tape = within( abs( vP.x ), -1.0, 0.032 ) * step( 0.5, abs( vL.y ) );
    c = dull * mix( vec3( 0.44, 0.27, 0.12 ) * ( 0.9 + 0.1 * hash( floor( vec2( vP.z + vP.x, vP.y ) * 170.0 ) ) ), vec3( 0.5, 0.36, 0.19 ), tape ); c = mix( c, dull * 0.018 + around( r, 0.5 ) * 0.06, strap );
    vec2 l = ( vec2( vP.z * sign( vP.x ), vP.y ) - vec2( 0.0, -0.293 ) ) / vec2( 0.17, 0.066 ) + 0.5; if ( abs( vL.x ) > 0.5 && abs( vP.z ) < 0.095 ) { vec2 b = vec2( l.x, l.y ); float paper = within( b.x, 0.0, 1.0 ) * within( b.y, 0.0, 1.0 ), bars = within( b.y, 0.1, 0.5 ) * within( b.x, 0.08, 0.92 ) * step( 0.5, hash( vec2( floor( b.x * 30.0 ), 1.0 ) ) ) + within( b.y, 0.64, 0.7 ) * within( b.x, 0.1, 0.7 ) + within( b.y, 0.78, 0.84 ) * within( b.x, 0.1, 0.55 ); c = mix( c, dull * mix( 0.75, 0.03, min( 1.0, bars ) ), paper ); }
    c += around( r, 0.8 ) * 0.25 * rim;
  } else if ( vPart == CARBON ) {
    float weave = 0.5;
    #ifdef DETAIL
    vec2 q = vec2( vP.x + vP.z, vP.x - vP.z + vP.y * 2.0 ) * ( film ? 220.0 : 90.0 ); weave = mix( step( 0.5, fract( ( floor( q.x ) + floor( q.y ) ) * 0.25 ) ), 0.5, smoothstep( 0.3, 0.9, fwidth( q.x ) + fwidth( q.y ) ) );
    #endif
    c = dull * mix( 0.018, 0.05, weave ) + around( r, 0.3 ) * ( mix( 0.05, 0.11, weave ) + 0.6 * rim );
  } else if ( vPart == MOTOR ) {
    // a bell of metal with the copper showing through its slits
    float turn = atan( vL.x, vL.z ); c = dull * 0.045 + around( r, 0.28 ) * vec3( 0.95, 0.9, 0.85 ) * ( 0.13 + 0.6 * rim );
    if ( ! film ) c = mix( c, dull * vec3( 0.5, 0.17, 0.04 ), within( vP.y, 0.088, 0.112 ) * within( fract( turn * 2.55 ), 0.3, 0.8 ) );
  } else if ( vPart == GUARD ) c = dull * ( coat * ( film ? 0.03 : 0.1 ) + 0.02 ) + around( r, 0.4 ) * ( 0.06 + 0.5 * rim ) * ( film ? 0.25 : 1.0 );
  else if ( vPart == HUMP ) {
    c = dull * vec3( 0.04, 0.042, 0.05 ) * ( 1.0 - 0.7 * line( vP.z + 0.13, 0.004 ) ) + around( r, 0.42 ) * ( 0.06 + 0.5 * rim );
    // how much is left in it
    vec2 q = vec2( vP.x + 0.05, vP.z + 0.235 ) / vec2( 0.025, 0.02 ); if ( vL.y > 0.5 && q.x > 0.0 && q.x < 4.0 && q.y > 0.0 && q.y < 1.0 ) light = ( floor( q.x ) < 1.5 + floor( seed * 2.99 ) ? vec3( 0.1, 1.5, 0.6 ) : vec3( 0.03 ) ) * within( fract( q.x ), 0.18, 0.82 );
  } else if ( vPart == GLASS || vPart == LENS || vPart == BALL ) {
    c = dull * 0.03 + around( r, vPart == BALL ? 0.2 : 0.03 ) * ( 0.1 + 0.9 * rim ); wet = 0.0;
    if ( vPart == LENS && vL.z > 0.5 ) { float d = length( vP.xy - ${vec(BALL)}.xy ) / 0.018; c = c * 0.7 + mix( vec3( 0.12, 0.02, 0.3 ), vec3( 0.0, 0.14, 0.2 ), d ) * ( 1.0 - smoothstep( 0.6, 0.72, d ) ) * 0.5 + around( r, 0.3 ) * within( d, 0.76, 0.95 ) * 0.4; }
    if ( vPart == BALL ) light = vec3( 1.6, 0.04, 0.05 ) * ( 1.0 - smoothstep( 0.003, 0.0045, length( vP - ${vec([0.02, BALL[1] + 0.02, BALL[2] + 0.0235])} ) ) );
  } else if ( vPart >= RED ) {
    // the one behind flashes twice
    float t = fract( uTime * 0.72 + seed * 7.0 ), flash = quiet > 0.5 ? 0.3 : step( t, 0.05 ) + step( 0.12, t ) * step( t, 0.17 ); c = vec3( 0.03 ); wet = 0.0;
    light = vPart == RED ? vec3( 2.6, 0.06, 0.05 ) : vPart == GREEN ? vec3( 0.05, 2.2, 0.6 ) : vPart == WHITE ? vec3( 2.8, 3.0, 3.4 ) * flash + 0.12 : vec3( 1.8, 2.0, 2.3 );
  } else c = dull * vec3( 0.04, 0.042, 0.05 ) + around( r, 0.55 ) * ( 0.05 + 0.5 * rim );
  #ifdef DETAIL
  if ( wet > 0.5 && vL.y > 0.1 ) {
    // rain stands on it in beads, each with a point of light in it
    vec2 q = vP.xz * ( film ? 190.0 : 85.0 ), id = floor( q ), o = q - id - 0.5 + ( vec2( hash( id + 3.7 ), hash( id + 9.1 ) ) - 0.5 ) * 0.5; float fine = 1.0 - smoothstep( 0.4, 1.1, fwidth( q.x ) + fwidth( q.y ) ), size = hash( id + 21.0 ), l = length( o );
    if ( size > 0.6 ) c = mix( c, c * 0.72 + ( vec3( 0.42, 0.5, 0.85 ) + vBelow * 0.5 ) * ( 1.0 - smoothstep( 0.03, 0.12, length( o + vec2( 0.1, -0.08 ) ) ) ), fine * ( 1.0 - smoothstep( 0.2, 0.3, l ) ) );
  }
  #endif
  gl_FragColor = vec4( mix( uHaze, c + light * ( 1.0 - uCalm ), clear ), 1.0 );
}`;

/** Copies of one shape: four numbers for each of `names`, all of them in `data`. With a list of looks each group of the shape has its own. */
export class Copies {
  readonly mesh: Mesh<InstancedBufferGeometry, Material | Material[]>; readonly data: Float32Array;
  private readonly buffer: InstancedInterleavedBuffer; private readonly each: number;
  constructor(d: Disposer, from: BufferGeometry, look: Material | Material[], names: readonly string[], room: number) {
    const g = d.add(new InstancedBufferGeometry()); d.add(from); this.each = names.length * 4;
    this.data = new Float32Array(room * this.each); this.buffer = new InstancedInterleavedBuffer(this.data, this.each); this.buffer.setUsage(DynamicDrawUsage);
    g.index = from.index; g.groups = from.groups; for (const [k, a] of Object.entries(from.attributes)) g.setAttribute(k, a);
    for (const [i, k] of names.entries()) g.setAttribute(k, new InterleavedBufferAttribute(this.buffer, 4, i * 4));
    this.mesh = new Mesh(g, look); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  show(n: number) { this.mesh.visible = n > 0; this.mesh.geometry.instanceCount = n; if (n) { this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, n * this.each); this.buffer.needsUpdate = true; } }
}

/** Drones that have a body at once, and metres up to which they have one; the nearest few within CLOSE get every detail. They grow on the last metres. */
const MOST = 24, NEAR = 130, GROW = 24, CLOSE = 42, FINE = 6;
/** The bodies of the drones near the camera. Those far away are only lamps, which SkyTraffic draws. */
export class SkyDrones {
  readonly meshes: Mesh[];
  private readonly plain: Copies; private readonly fine: Copies; private readonly looks: ShaderMaterial[]; private readonly you = { value: new Vector3() };
  private readonly who = new Int32Array(MOST); private readonly far = new Float32Array(MOST); private n = 0; private few = FINE;

  constructor(d: Disposer, { uTime, uCalm, uHaze, uGlow }: Shared['uniforms']) {
    // one shader for what is solid and for what is seen through, so the colours are multiplied by how solid they are already. Rotors and the net of lamps leave no depth: every light behind them that is drawn later would end at their edge.
    const uniforms = { uTime, uCalm, uHaze, uGlow, uStill, uYou: this.you, uSheet: { value: sheet(d) } };
    this.looks = [true, false].map((depthWrite) => d.add(new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, defines: { DETAIL: 1 }, side: DoubleSide, transparent: true, depthWrite, forceSinglePass: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor })));
    const names = ['aAt', 'aGo', 'aLook']; this.plain = new Copies(d, shape(false), this.looks, names, MOST); this.fine = new Copies(d, shape(true), this.looks, names, FINE);
    this.meshes = [this.plain.mesh, this.fine.mesh]; for (const [i, m] of this.meshes.entries()) m.renderOrder = 14 + i * 0.5;
  }
  quality(q: QualityProfile) {
    this.few = q.id === 'LOW' ? 0 : q.detail ? FINE : 3;
    if (q.detail === 'DETAIL' in this.looks[0].defines) return;
    for (const m of this.looks) { m.defines = q.detail ? { DETAIL: 1 } : {}; m.needsUpdate = true; }
  }
  /** Keeps the nearest of all that are offered in one picture, the nearest first. */
  offer(i: number, far: number) {
    if (far > NEAR || (this.n === MOST && far >= this.far[MOST - 1])) return;
    let k = Math.min(this.n, MOST - 1); this.n = k + 1;
    for (; k && this.far[k - 1] > far; k--) { this.far[k] = this.far[k - 1]; this.who[k] = this.who[k - 1]; }
    this.far[k] = far; this.who[k] = i;
  }
  /** Those far away are drawn first: what is seen through a rotor has to be there before it. */
  send(at: Float32Array, go: Float32Array, look: Float32Array, x: number, y: number, z: number) {
    const { n, who, far, plain, fine } = this; let few = 0; while (few < Math.min(n, this.few) && far[few] < CLOSE) few++;
    for (let k = n - 1; k >= 0; k--) {
      const to = k < few ? fine : plain, o = (k < few ? few - 1 - k : n - 1 - k) * 12, i = who[k] * 4;
      for (let q = 0; q < 4; q++) { to.data[o + q] = at[i + q]; to.data[o + 4 + q] = go[i + q]; to.data[o + 8 + q] = look[i + q]; }
      to.data[o + 3] *= Math.min(1, (NEAR - far[k]) / GROW);
    }
    this.you.value.set(x, y + 1.6, z); plain.show(n - few); fine.show(few); this.n = 0;
  }
}

/** Metres between the places where the speed is worked out, seconds between those that are kept; metres per second, squared, along the way and in a bend; and metres before and behind a stop on which it sinks and rises. */
const STEP = 0.5, TICK = 0.1, PUSH = 2.2, BEND = 1.7, SLOPE = 27;
/**
 * A way as a drone flies it: places that are evenly spaced in time and not in metres. It slows down before a bend and waits at its stops, each a share
 * of the way and the metres that it sinks there. Whoever reads the places at an even pace gets all of that for nothing.
 */
export function flight(curve: CatmullRomCurve3, speed: number, ring: boolean, stops: readonly (readonly [at: number, sink: number])[]): { path: Float32Array; seconds: number } {
  const length = curve.getLength(), n = Math.round(length / STEP), ds = length / n, p = curve.getSpacedPoints(n), v = new Float32Array(n + 1), when = new Float64Array(n + 1), W = 8;
  const off = (i: number, at: number) => { const d = Math.abs(i / n - at); return (ring ? Math.min(d, 1 - d) : d) * length; }, on = (i: number) => p[ring ? (i + n) % n : MathUtils.clamp(i, 0, n)];
  for (let i = 0; i <= n; i++) {
    const a = on(i - W), m = p[i], b = on(i + W), ux = m.x - a.x, uz = m.z - a.z, wx = b.x - m.x, wz = b.z - m.z;
    v[i] = Math.min(speed, Math.sqrt(BEND / Math.max(1e-4, Math.abs(Math.atan2(ux * wz - uz * wx, ux * wx + uz * wz)) / (W * ds))));
    for (const [at, sink] of stops) { const far = off(i, at); if (far < 0.6) v[i] = 0.25; else if (sink && far < SLOPE) v[i] = Math.min(v[i], 3.4); }
  }
  // nobody brakes or speeds up at once; a ring has to fit where it closes
  for (let k = 0; k < 2; k++) {
    for (let i = 1; i <= n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * PUSH * ds)); if (ring) v[0] = Math.min(v[0], v[n]);
    for (let i = n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * PUSH * ds)); if (ring) v[n] = Math.min(v[n], v[0]);
  }
  for (let i = 0; i < n; i++) when[i + 1] = when[i] + (2 * ds) / (v[i] + v[i + 1]);
  const seconds = when[n], ticks = Math.round(seconds / TICK), path = new Float32Array((ticks + 1) * 3);
  for (let j = 0, i = 0; j <= ticks; j++) {
    const t = (j / ticks) * seconds; while (i < n - 1 && when[i + 1] < t) i++;
    const k = MathUtils.clamp((t - when[i]) / (when[i + 1] - when[i]), 0, 1), a = p[i], b = p[i + 1]; let y = a.y + (b.y - a.y) * k;
    for (const [at, sink] of stops) y -= sink * (1 - MathUtils.smoothstep(off(i + k, at), 1, SLOPE));
    path[j * 3] = a.x + (b.x - a.x) * k; path[j * 3 + 1] = y; path[j * 3 + 2] = a.z + (b.z - a.z) * k;
  }
  return { path, seconds };
}
