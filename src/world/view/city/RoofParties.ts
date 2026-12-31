import { AdditiveBlending, BufferGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, type IUniform, PlaneGeometry, RingGeometry, ShaderMaterial } from 'three';
import { canvasTexture, Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { tr } from '@/i18n';
import type { Chunk } from '../../core/chunk';
import { DECK, ON_DECK, OUTLINE, type Roof, ROOFS } from '../../city/roofs';
import { Ground } from '../../core/Ground';
import { box, type Copies, copies, egg, fog, part, type Rgb, SOLID_FRAGMENT, SOLID_PLACE, SOLID_VERTEX, whole } from './LifeShape';
import { uVeil, VEIL_GLSL } from './LifeField';
import { type Frame, type Layer, type Shared, uStill } from './shared';

/** Metres up to which the deck and its lights are drawn, and the beams above it, which show from far away where people dance; beams and fans of thin light; how fine the writing is. */
export const LEVELS: Readonly<Record<QualityId, { near: number; far: number; beams: number; fans: number; text: number }>> = { LOW: { near: 200, far: 500, beams: 4, fans: 0, text: 0.5 }, MEDIUM: { near: 280, far: 800, beams: 6, fans: 5, text: 0.75 }, HIGH: { near: 420, far: 1300, beams: 8, fans: 7, text: 1 }, ULTRA: { near: 560, far: 1600, beams: 8, fans: 9, text: 1 } };
/** What something is made of; the shaders know the same numbers. Behind `LIGHT` it is only light. */
const M = { plain: 0, deck: 1, tiles: 2, name: 3, wall: 4, glow: 5, ball: 6, bulb: 7, shelf: 8, door: 9, line: 10, speaker: 11 } as const, LIGHT = { beam: 1, pool: 2, glass: 3, fan: 4 } as const;
const BLACK: Rgb = [0.02, 0.02, 0.028], STEEL: Rgb = [0.16, 0.17, 0.2], WHITE: Rgb = [1, 1, 1], WOOD: Rgb = [0.12, 0.055, 0.03];
/** Two colours of each party, as places on the circle of colours. */
const HUES: readonly (readonly [number, number])[] = [[0.02, 0.55], [0.86, 0.5], [0, 0.14], [0.55, 0.88], [0.12, 0.92], [0.33, 0.6], [0.72, 0.1], [0.09, 0.5], [0.62, 0.95], [0.45, 0.8]];
/** Metres: the masts in the corners and their height, and the long sign over the rail to the street. */
const MAST = 6.05, HIGH = 3.9, SIGN = [8, 1.56, 7.25, 3.5] as const;
const CELL = [768, 150] as const;

const quad = (w: number, h: number, x: number, y: number, z: number, turn = 0) => new PlaneGeometry(w, h).rotateY(turn).translate(x, y, z);
/** A thin bar between two places. */
function bar(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number) {
  const l = Math.hypot(bx - ax, by - ay, bz - az), g = box(r * 2, r * 2, l, 0, 0, 0); g.rotateX(-Math.asin((by - ay) / l)).rotateY(Math.atan2(bx - ax, bz - az)); return g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
}
/** The flat face of the deck. */
function lid(): BufferGeometry {
  const g = new BufferGeometry(), at = OUTLINE.flatMap(([u, v]) => [u, 0, v]), n = OUTLINE.flatMap(() => [0, 1, 0]);
  g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setAttribute('normal', new Float32BufferAttribute(n, 3)); g.setAttribute('uv', new Float32BufferAttribute(OUTLINE.flat(), 2));
  g.setIndex(OUTLINE.slice(2).flatMap((_, i) => [0, i + 2, i + 1])); return g;
}
/** Everything solid on the roof, in metres from the middle of the deck; +z looks to the street. */
export function deckShape(fine: boolean, /** no rail on the side of the sign */ open = false): BufferGeometry {
  const parts: BufferGeometry[] = [part(lid(), WHITE, M.deck), part(new PlaneGeometry(7, 7).rotateX(-Math.PI / 2).translate(0, 0.02, 0), WHITE, M.tiles)], put = (g: BufferGeometry, c: Rgb, k: number, own = 0) => { parts.push(part(g, c, k, own)); };
  const at = (k: keyof typeof ON_DECK, c: Rgb, kind: number = M.plain) => { const [u, v, w, d, h] = ON_DECK[k]; put(box(w * 2, h, d * 2, u, h / 2, v), c, kind); return { u, v, w, d, h }; };
  OUTLINE.forEach(([u, v], i) => {
    const [a, b] = OUTLINE[(i + 1) % OUTLINE.length], x = (u + a) / 2, z = (v + b) / 2, l = Math.hypot(a - u, b - v), turn = Math.atan2(x, z);
    put(new PlaneGeometry(l, 0.65).rotateY(turn).translate(x, -0.325, z), STEEL, M.plain); put(new PlaneGeometry(l, 0.07).rotateY(turn).translate(x * 1.002, -0.05, z * 1.002), WHITE, M.glow, 1);
    if (!open || v !== b || v < 0) put(bar(u, DECK.rail, v, a, DECK.rail, b, 0.03), WHITE, M.glow, i % 2 ? 2 : 1); put(box(0.06, DECK.rail, 0.06, u, DECK.rail / 2, v), STEEL, M.plain);
  });
  // the desk with its decks and lamps, the wall of light, and towers of loudspeakers
  { const { u, v, w, d, h } = at('desk', BLACK); put(quad(w * 2 - 0.1, h - 0.16, u, h / 2, v + d + 0.01), WHITE, M.wall, 1); for (const s of [-0.75, 0.75]) put(new CylinderGeometry(0.17, 0.17, 0.03, 14).translate(s, h + 0.03, v), WHITE, M.glow, s < 0 ? 1 : 2); put(box(0.5, 0.05, 0.36, 0, h + 0.03, v), STEEL, M.plain); put(box(0.42, 0.26, 0.02, 0.35, h + 0.2, v + 0.2), BLACK, M.plain); }
  { const { u, v, w, d, h } = at('wall', BLACK); put(quad(w * 2 - 0.2, h - 0.7, u, h / 2 + 0.25, v + d + 0.02), WHITE, M.wall); put(quad(w * 2 - 0.2, 1.38, u, h / 2 + 0.25, v - d - 0.02, Math.PI), WHITE, M.name); }
  for (const k of ['left', 'right'] as const) { const { u, v, w, d, h } = at(k, BLACK); put(quad(w * 2 - 0.06, h - 0.06, u, h / 2, v + d + 0.01), WHITE, M.speaker); }
  // the bar: a counter with light below its edge, bottles behind
  { const { u, v, w, d, h } = at('bar', WOOD); put(box(w * 2 + 0.2, 0.06, d * 2 + 0.2, u, h, v), STEEL, M.plain); put(quad(d * 2, 0.06, u - w - 0.02, h - 0.1, v, -Math.PI / 2), WHITE, M.glow, 2); put(quad(d * 2 - 0.2, h - 0.36, u - w - 0.015, h / 2 - 0.1, v, -Math.PI / 2), WHITE, M.shelf, 1);
    for (let i = 0; i < 7; i++) put(new CylinderGeometry(0.035, 0.025, 0.14, 6).translate(u - 0.15 + (i % 3) * 0.1, h + 0.1, v - 1.6 + i * 0.52), WHITE, M.glow, i % 2 ? 2 : 1); }
  { const { u, v, w, d } = at('shelf', BLACK); put(quad(d * 2 - 0.1, 1.9, u - w - 0.01, 1.12, v, -Math.PI / 2), WHITE, M.shelf); }
  // the lift: its door looks to the dance floor
  { const { u, v, w, d, h } = at('lift', STEEL); put(quad(1.3, 2.2, u + w + 0.02, 1.12, v, Math.PI / 2), WHITE, M.door); put(quad(d * 2, 0.08, u + w + 0.03, h - 0.12, v, Math.PI / 2), WHITE, M.glow, 1); for (const s of [-1, 1]) put(box(0.08, h, 0.08, u + w, h / 2, v + s * d), WHITE, M.glow, 1); }
  // the masts, what hangs between them, and the ball of mirrors in the middle
  const corners = [[-MAST, -MAST], [MAST, -MAST], [MAST, MAST], [-MAST, MAST]] as const; for (const [x, z] of corners) { put(box(0.12, HIGH + 0.3, 0.12, x, (HIGH + 0.3) / 2, z), STEEL, M.plain); put(box(0.3, 0.3, 0.3, x, HIGH + 0.4, z), BLACK, M.plain); }
  const chain = (a: readonly [number, number], b: readonly [number, number], sag: number, n: number, hue: number) => {
    let was: number[] | null = null; for (let i = 0; i <= n; i++) { const t = i / n, p = [a[0] + (b[0] - a[0]) * t, HIGH - sag * 4 * t * (1 - t), a[1] + (b[1] - a[1]) * t]; if (was) put(bar(was[0], was[1], was[2], p[0], p[1], p[2], 0.012), BLACK, M.plain); if (i && i < n) put(egg(0.07, 0.09, 0.07, p[0], p[1] - 0.09, p[2], fine ? 6 : 4, fine ? 4 : 2), WHITE, M.bulb, i + hue * 100); was = p; }
  };
  corners.forEach((a, i) => { chain(a, corners[(i + 1) % 4], 0.75, fine ? 14 : 9, i % 2); }); chain(corners[0], corners[2], 0.45, fine ? 20 : 12, 0); chain(corners[1], corners[3], 0.45, fine ? 20 : 12, 1);
  put(egg(0.42, 0.42, 0.42, 0, HIGH - 0.98, 0, fine ? 24 : 12, fine ? 16 : 8), WHITE, M.ball); put(box(0.03, 0.2, 0.03, 0, HIGH - 0.5, 0), BLACK, M.plain);
  // the name, to be read from the street and from the deck
  { const [w, h, z, y] = SIGN; put(quad(w, h, 0, y, z + 0.07), WHITE, M.name); put(quad(w, h, 0, y, z - 0.07, Math.PI), WHITE, M.name); put(box(w + 0.12, h + 0.12, 0.1, 0, y, z), BLACK, M.plain); for (const s of [-1, 1]) put(box(0.12, y + h / 2, 0.12, s * (w / 2 - 0.3), (y + h / 2) / 2, z - 0.1), STEEL, M.plain); }
  return whole(parts);
}
/** The lift in the street: origin where one stands, the wall behind it. What is marked with 3 grows as high as the house. */
export function footShape(): BufferGeometry {
  const parts: BufferGeometry[] = [], put = (g: BufferGeometry, c: Rgb, k: number, own = 0) => { parts.push(part(g, c, k, own)); }, wall = -1.12;
  put(box(1.7, 2.5, 0.12, 0, 1.25, wall), STEEL, M.plain); put(quad(1.36, 2.25, 0, 1.17, wall + 0.08), WHITE, M.door);
  for (const s of [-1, 1]) put(box(0.12, 2.6, 0.24, s * 0.86, 1.3, wall + 0.08), WHITE, M.glow, 1); put(box(1.84, 0.12, 0.24, 0, 2.6, wall + 0.08), WHITE, M.glow, 2);
  put(box(3.5, 0.78, 0.14, 0, 3.12, wall + 0.05), BLACK, M.plain); put(quad(3.4, 0.664, 0, 3.12, wall + 0.14), WHITE, M.name);
  for (const s of [-1, 1]) put(box(0.1, 1, 0.1, s * 1.25, 0.5, wall), WHITE, M.line, 3);
  return whole(parts);
}
/** What is only light. The colour of a beam holds the place it comes from. */
export function lightShape(beams: number, fans: number, /** under a ceiling: the beams come down from it */ below = false): BufferGeometry {
  const parts: BufferGeometry[] = [], put = (g: BufferGeometry, c: Rgb, k: number, own = 0) => { parts.push(part(g, c, k, own)); };
  for (let i = 0; i < beams; i++) { const a = (i * 0.5 + 0.25) * Math.PI; if (below) { const r = i < 4 ? 4.6 : 2.6, w = a + (i < 4 ? 0 : Math.PI / 4); put(new CylinderGeometry(0.8, 0.06, 6, 14, 4, true).translate(0, 3, 0).rotateX(Math.PI), [Math.sin(w) * r, 5.7, Math.cos(w) * r], LIGHT.beam, i); continue; } const r = i < 4 ? MAST * Math.SQRT2 : 5; put(new CylinderGeometry(2.6, 0.1, 80, 14, 6, true).translate(0, 40, 0), i < 4 ? [Math.sin(a) * r, HIGH + 0.5, Math.cos(a) * r] : [i % 2 ? 3.2 : -3.2, HIGH, i < 6 ? -6.7 : 7.2], LIGHT.beam, i); }
  for (let i = 0; i < fans; i++) put(new CylinderGeometry(0.035, 0.012, 13, 5, 1, true).translate(0, 6.5, 0).rotateX(Math.PI / 2), [0, 3.75, -6.5], LIGHT.fan, i - (fans - 1) / 2);
  put(new CircleGeometry(7, 28).rotateX(-Math.PI / 2).translate(0, 0.05, 0), WHITE, LIGHT.pool);
  // what falls beside the deck onto the roof, as far as every roof reaches
  put(new RingGeometry(DECK.half - 0.4, 10, 32).rotateX(-Math.PI / 2).translate(0, 0.03 - DECK.high, 0), WHITE, LIGHT.pool, 1);
  OUTLINE.forEach(([u, v], i) => { const [a, b] = OUTLINE[(i + 1) % OUTLINE.length]; if (!below || v !== b || v < 0) put(new PlaneGeometry(Math.hypot(a - u, b - v), DECK.rail - 0.05).rotateY(Math.atan2(u + a, v + b)).translate((u + a) / 2, DECK.rail / 2, (v + b) / 2), WHITE, LIGHT.glass); });
  return whole(parts);
}

/** aBy: which party, how high its roof is above the street, and its two colours. */
const NEON_GLSL = /* glsl */`
vec3 neon( float h ) { vec3 c = 0.5 + 0.5 * cos( 6.2832 * ( h + vec3( 0.0, 0.67, 0.33 ) ) ); return c * c * 1.5 + 0.03; }
/** two beats a second, soft enough for everybody's eyes, and none for whoever wants it calm */
float beat() { float b = fract( uTime * 2.0 ); return ( 1.0 - uStill ) * exp( - b * 4.0 ) * smoothstep( 0.0, 0.08, b ); }`;
const SOLID = /* glsl */`${SOLID_FRAGMENT}
uniform sampler2D tText; ${NEON_GLSL}
float dice( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
/** the writing of this party: 0 its name, 1 what it says */
vec3 text( vec2 uv, float side ) { return texture2D( tText, vec2( ( side + clamp( uv.x, 0.0, 1.0 ) ) * 0.5, 1.0 - ( vOwn.x + 1.0 - clamp( uv.y, 0.005, 0.995 ) ) / ROWS ) ).rgb; }
void main() {
  float k = floor( vWhat.x + 0.5 ), own = vWhat.y, t = uTime * ( 1.0 - uStill * 0.85 ), b = beat(); vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1.0 : - 1.0 ), A = neon( vOwn.z ), B = neon( vOwn.w ), c;
  vec3 near = ( A * 0.5 + B * 0.3 ) * ( 0.7 + 0.5 * b ) * exp( - length( vP.xz ) * 0.16 ) * ( 0.5 + 0.5 * clamp( 0.4 - 0.12 * dot( n.xz, normalize( vP.xz + 0.001 ) ), 0.0, 1.0 ) );
  if ( k == 1.0 ) {
    // boards that are wet, with the lights in them
    float row = floor( vP.x / 0.22 ), seam = smoothstep( 0.0, 0.03, abs( fract( vP.x / 0.22 ) - 0.5 ) * 0.22 ); vec3 wood = vec3( 0.13, 0.075, 0.05 ) * ( 0.7 + 0.5 * dice( vec2( row, floor( vP.z / 2.6 + row * 0.37 ) ) ) );
    float spot = pow( max( 0.0, sin( vP.x * 1.7 + t * 0.9 ) * sin( vP.z * 1.5 - t * 0.7 ) ), 6.0 ); c = lit( wood * mix( 0.5, 1.0, seam ), n, 0.6 ) + near * ( 0.22 + 0.5 * wood ) + mix( A, B, step( 0.5, fract( vP.x * 0.3 ) ) ) * spot * 0.35;
  }
  else if ( k == 2.0 ) {
    // panes of light that change with the music
    vec2 g = vP.xz + 3.5, id = floor( g ), f = abs( fract( g ) - 0.5 ); float step2 = floor( uTime * ( 1.0 - uStill ) ), d = dice( id + mod( step2, 16.0 ) * 3.7 ), wave = 0.5 + 0.5 * sin( length( id - 3.0 ) * 1.3 - t * 3.1416 ), pane = 1.0 - smoothstep( 0.42, 0.47, max( f.x, f.y ) );
    c = mix( A, B, smoothstep( 0.35, 0.65, d ) ) * ( 0.1 + 0.6 * wave * ( 0.6 + 0.4 * b ) + 0.4 * step( 0.72, d ) ) * pane * ( 0.65 + 0.5 * max( f.x, f.y ) ) + vec3( 0.02 );
  }
  else if ( k == 3.0 ) { vec3 s = text( vUv, 0.0 ); c = s.r * mix( A, B, vUv.x ) * ( 1.5 + 0.5 * b ) + s.g * vec3( 1.7 ) + vec3( 0.012, 0.01, 0.025 ); float e = max( abs( vUv.x - 0.5 ) * 2.0, abs( vUv.y - 0.5 ) * 2.0 ); c += B * 0.9 * smoothstep( 0.93, 0.95, e ); }
  else if ( k == 4.0 ) {
    // what the music does, and in between what there is to say
    vec2 grid = own > 0.5 ? vec2( 24.0, 6.0 ) : vec2( 48.0, 22.0 ), q = floor( vUv * grid ) / grid, dot2 = abs( fract( vUv * grid ) - 0.5 ); float bar = floor( q.x * 24.0 ), tall = ( 0.25 + 0.4 * dice( vec2( bar, floor( uTime * 4.0 * ( 1.0 - uStill ) ) ) ) + 0.3 * b * dice( vec2( bar, 3.0 ) ) ) * ( 0.6 + 0.4 * sin( bar * 0.7 + t ) );
    float on = step( q.y, tall ), ring = 0.5 + 0.5 * sin( length( ( q - 0.5 ) * vec2( 2.2, 1.0 ) ) * 22.0 - t * 5.0 ); c = mix( A, B, q.y * 1.4 ) * ( on * 0.95 + 0.14 * ring ) * ( 1.0 - 0.6 * smoothstep( 0.3, 0.5, max( dot2.x, dot2.y ) ) );
    if ( own < 0.5 ) { float says = smoothstep( 0.0, 0.04, sin( uTime * 0.5236 ) ); vec2 u = vec2( vUv.x, ( vUv.y - 0.36 ) / 0.28 ); if ( says > 0.0 && u.y > 0.0 && u.y < 1.0 ) { vec3 s = text( u, 1.0 ); c = mix( c, s.g * vec3( 1.8 ) + B * 0.1, says ); } else c *= 1.0 - 0.45 * says; }
  }
  else if ( k == 5.0 ) c = ( own > 1.5 ? B : A ) * ( 1.35 + 0.5 * b );
  else if ( k == 6.0 ) { vec2 g = vUv * vec2( 40.0, 20.0 ); g.x += t * 1.5; vec2 id = floor( g ), f = abs( fract( g ) - 0.5 ); float d = dice( id ), flash = pow( max( 0.0, sin( d * 40.0 + t * 2.0 ) ), 10.0 ); c = ( vec3( 0.16 ) + mix( A, B, step( 0.5, d ) ) * ( 0.25 + 0.5 * d ) + vec3( 2.2 ) * flash ) * ( 1.0 - 0.7 * smoothstep( 0.4, 0.5, max( f.x, f.y ) ) ); }
  else if ( k == 7.0 ) { float i = mod( own, 100.0 ), warm = step( 99.0, own ); vec3 h = mod( i, 3.0 ) < 0.5 ? vec3( 1.6, 1.0, 0.45 ) : mod( i, 3.0 ) < 1.5 ? A * 1.4 : B * 1.4; c = h * ( 0.95 + 0.55 * sin( t * 3.1416 - i * 0.9 + warm ) ); }
  else if ( k == 8.0 ) {
    vec2 g = own > 0.5 ? vUv * vec2( 14.0, 3.0 ) : vUv * vec2( 22.0, 4.0 ), id = floor( g ), f = fract( g ); float d = dice( id + own * 5.0 ), glass = ( 1.0 - smoothstep( 0.24, 0.3, abs( f.x - 0.5 ) + max( 0.0, f.y - 0.45 ) * 0.6 ) ) * step( 0.08, f.y ) * ( 1.0 - step( 0.55 + 0.35 * d, f.y ) );
    c = own > 0.5 ? mix( A, B, vUv.x ) * ( 0.25 + 0.5 * step( 0.5, fract( g.x - g.y * 0.5 - t * 0.5 ) ) ) : mix( B * 0.16, mix( vec3( 1.2, 0.6, 0.15 ), d > 0.6 ? A : B, step( 0.35, d ) ) * ( 0.5 + 0.7 * f.y ), glass ) + vec3( 0.9 ) * step( f.y, 0.06 ) * B * 0.5;
  }
  else if ( k == 9.0 ) { float x = abs( vUv.x - 0.5 ), up = fract( vUv.y * 2.0 - t * 0.8 ), arrow = ( 1.0 - smoothstep( 0.05, 0.08, abs( up - 0.75 + x * 1.3 ) ) ) * step( x, 0.3 ); c = B * ( 0.16 + 0.3 * vUv.y ) + ( vec3( 1.1 ) + A ) * arrow * 0.8 + A * 1.5 * ( 1.0 - smoothstep( 0.006, 0.014, x ) ); }
  else if ( k == 10.0 ) c = A * ( 0.25 + 1.5 * exp( - 6.0 * fract( uTime * 0.35 - vP.y / 14.0 ) ) );
  else if ( k == 11.0 ) { vec2 q = vec2( vUv.x - 0.5, fract( vUv.y * 2.0 ) - 0.5 ) * vec2( 1.0, 1.1 ); float r = length( q ) * ( 1.0 - 0.05 * b ); c = vec3( 0.02 ) + vec3( 0.05 ) * smoothstep( 0.1, 0.36, r ) * step( r, 0.38 ) + ( A * ( 0.5 + 1.1 * b ) ) * ( 1.0 - smoothstep( 0.012, 0.025, abs( r - 0.4 ) ) ) + vec3( 0.1 ) * step( r, 0.1 ); }
  else c = lit( vC, n, 0.35 ) + near * ( vC + 0.05 );
  gl_FragColor = vec4( c * ( 0.06 + 0.94 * unveiled( vSpot.xz ) ), 1.0 );
  #include <fog_fragment>
}`;
/** The beams swing slowly, each in its own time. */
const LIGHT_VERTEX = /* glsl */`${SOLID_VERTEX}
uniform float uStill;
void main() {
  vec3 p = position, n = normal; float k = floor( aWhat.x + 0.5 ), i = aWhat.y, t = uTime * ( 1.0 - uStill * 0.7 ), thin = 1.0;
  // a beam of the fan never gets thinner than a pixel: it gets fainter instead, or it would break into dots that jump
  if ( k == 4.0 ) { thin = min( 1.0, length( p.xy ) / ( distance( cameraPosition, aAt.xyz ) * 0.0011 ) ); p.xy /= max( thin, 0.01 ); }
  if ( k == 1.0 || k == 4.0 ) {
    float a = k == 1.0 ? sin( t * 0.43 + i * 1.7 ) * 0.62 : 0.06 + 0.13 * sin( t * 0.9 ), b = k == 1.0 ? cos( t * 0.31 + i * 2.6 ) * 0.62 : i * ( 0.11 + 0.05 * sin( t * 0.7 ) ), c = cos( a ), s = sin( a );
    if ( k == 1.0 ) { p.yz = vec2( c * p.y - s * p.z, s * p.y + c * p.z ); n.yz = vec2( c * n.y - s * n.z, s * n.y + c * n.z ); c = cos( b ); s = sin( b ); p.xy = vec2( c * p.x + s * p.y, c * p.y - s * p.x ); n.xy = vec2( c * n.x + s * n.y, c * n.y - s * n.x ); }
    else { p.yz = vec2( c * p.y - s * p.z, s * p.y + c * p.z ); c = cos( b ); s = sin( b ); p.xz = vec2( c * p.x + s * p.z, c * p.z - s * p.x ); }
    p += color;
  }
  ${SOLID_PLACE}
  vC.x = thin;
}`;
const LIGHT_FRAGMENT = /* glsl */`
uniform float uTime, uStill, uCalm, fogDensity; varying vec3 vN, vC, vAt, vSpot, vP; varying vec2 vUv, vWhat; varying vec4 vOwn; ${VEIL_GLSL} ${NEON_GLSL}
void main() {
  float k = floor( vWhat.x + 0.5 ), a, far = length( vSpot - cameraPosition ), clear = exp( - far * far * fogDensity * fogDensity * ( k == 1.0 ? 0.3 : 1.0 ) ); vec3 A = neon( vOwn.z ), B = neon( vOwn.w ), c = mod( floor( vWhat.y + 0.5 ), 2.0 ) < 0.5 ? A : B;
  if ( k == 1.0 ) { float edge = abs( dot( normalize( vN ), normalize( cameraPosition - vSpot ) ) ), out1 = 1.0 - vUv.y; a = edge * edge * ( 0.05 + 0.5 * out1 * out1 * out1 ) * smoothstep( 0.0, 0.25, out1 ) * ( 0.75 + 0.45 * beat() ) * smoothstep( 0.5, 5.0, far ); }
  else if ( k == 4.0 ) { c = mix( A, B, 0.5 + 0.5 * sin( uTime * 0.5 ) ); a = 0.75 * vC.x * ( 1.0 - vUv.y ) * smoothstep( 1.5, 6.0, far ); }
  else if ( k == 2.0 ) { float r = length( vUv - 0.5 ) * 2.0; c = mix( B, A, r ); a = ( vWhat.y > 0.5 ? 0.9 : 0.16 ) * ( 1.0 - r ) * ( 0.7 + 0.6 * beat() ); }
  else { c = A; a = 0.05 + 0.12 * ( 1.0 - vUv.y ) * ( 1.0 - vUv.y ); }
  gl_FragColor = vec4( c * a * clear * ( 1.0 - uCalm ) * unveiled( vSpot.xz ), 1.0 );
}`;

/** What a party is painted with. Each of `list` has a row of the writing, and says with the first number of `aBy` which one. */
export function partyLooks(d: Disposer, given: Readonly<Record<string, IUniform>>, list: readonly Roof[], text: number): { solid: ShaderMaterial; light: ShaderMaterial } {
  const sheet = canvasTexture(d, CELL[0] * 2 * text, CELL[1] * list.length * text, (c) => { c.scale(text, text); c.fillStyle = '#000'; c.fillRect(0, 0, CELL[0] * 2, CELL[1] * list.length); list.forEach((r, i) => { write(c, r, i); }); });
  // the name glows in red, the letters themselves are green: no colour, but two pictures in one
  sheet.colorSpace = ''; const uniforms = { ...given, uVeil, uStill, tText: { value: sheet }, ...fog() };
  return {
    solid: d.add(new ShaderMaterial({ uniforms, defines: { ROWS: `${list.length}.0` }, fog: true, side: DoubleSide, vertexShader: `${SOLID_VERTEX}\nvoid main() { vec3 p = position, n = normal; if ( aWhat.y > 2.5 && aWhat.y < 3.5 && aWhat.x > 9.5 && aWhat.x < 10.5 ) p.y *= aBy.y; ${SOLID_PLACE}\n}`, fragmentShader: SOLID })),
    light: d.add(new ShaderMaterial({ uniforms, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, fog: true, vertexShader: LIGHT_VERTEX, fragmentShader: LIGHT_FRAGMENT })),
  };
}

/** The parties on the roofs: the deck with everything on it, its lift in the street, and beams that are seen from far away. Who dances there is up to People. */
export class RoofParties implements Layer {
  private readonly root = new Group();
  private readonly ground = new Ground();
  private d: Disposer | null = null;
  private deck: Copies | null = null; private foot: Copies | null = null; private light: Copies | null = null;
  /** which of them were there in the last picture */
  private seen = '';

  constructor(private readonly s: Shared) { this.root.userData.layer = true; s.world.add(this.root); }
  add(c: Chunk) { this.ground.add(c); this.seen = ''; }
  remove(key: string) { this.ground.remove(key); this.seen = ''; }
  quality() { this.drop(); }
  hidden() { return this.light ? [this.light.mesh] : []; }

  update({ x, z }: Frame) {
    const { near, far } = LEVELS[this.s.q.id], away = ROOFS.map((r) => Math.hypot(r.x - x, r.z - z)), seen = away.map((d) => (d < near ? 2 : d < far ? 1 : 0)).join(''); if (seen === this.seen) return;
    if (!this.d) { if (!/[12]/.test(seen)) return; this.build(); }
    this.seen = seen; const { deck, foot, light } = this, counts = [0, 0, 0];
    ROOFS.forEach((r, i) => {
      if (seen[i] === '0') return; const street = this.ground.height(r.foot.x, r.foot.z), put = (c: Copies, k: number, px: number, y: number, pz: number) => { c.data.set([px, y, pz, r.turn, i, r.y - (street ?? 0), ...HUES[i]], counts[k]++ * 8); };
      put(light!, 0, r.x, r.y + DECK.high, r.z); if (seen[i] !== '2') return;
      put(deck!, 1, r.x, r.y + DECK.high, r.z); if (street !== null) put(foot!, 2, r.foot.x, street, r.foot.z);
    });
    light!.show(counts[0]); deck!.show(counts[1]); foot!.show(counts[2]);
  }

  private drop() { this.d?.dispose(); this.d = null; this.deck = this.foot = this.light = null; this.seen = ''; this.root.clear(); }
  private build() {
    const d = (this.d = new Disposer()), { q, uniforms: { uTime, uGlow, uHaze, uCalm } } = this.s, { beams, fans, text } = LEVELS[q.id], { solid, light } = partyLooks(d, { uTime, uGlow, uHaze, uCalm }, ROOFS, text);
    const put = (shape: BufferGeometry, m: ShaderMaterial) => { const c = copies(d.add(shape), m, ROOFS.length); d.add(c.mesh.geometry); this.root.add(c.mesh); return c; };
    this.deck = put(deckShape(q.id !== 'LOW'), solid); this.foot = put(footShape(), solid);
    this.light = put(lightShape(beams, fans), light); this.light.mesh.renderOrder = 13;
  }
  dispose() { this.drop(); this.root.removeFromParent(); }
}
/** Its name and what it says, in one row of the sheet. */
function write(c: CanvasRenderingContext2D, r: Roof, i: number) {
  c.textAlign = 'center'; c.textBaseline = 'middle'; const [w, h] = CELL, y = (i + 0.5) * h + 4;
  [tr(r.title), tr(r.line)].forEach((s, side) => {
    const t = s.toUpperCase(), x = (side + 0.5) * w; let size = side ? 92 : 124; do c.font = `800 ${size}px 'Barlow Condensed', 'Arial Narrow', sans-serif`; while (c.measureText(t).width > w - 70 && (size -= 2) > 20);
    c.save(); c.beginPath(); c.rect(side * w, i * h, w, h); c.clip(); if (!side) { c.shadowColor = '#f00'; c.shadowBlur = 26; c.fillStyle = '#f00'; c.fillText(t, x, y); c.fillText(t, x, y); } c.shadowBlur = 0; c.fillStyle = side ? '#0f0' : '#ff0'; c.fillText(t, x, y); c.restore();
  });
}
