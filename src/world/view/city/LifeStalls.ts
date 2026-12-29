import { BoxGeometry, type BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, ExtrudeGeometry, LatheGeometry, OctahedronGeometry, PlaneGeometry, ShaderMaterial, Shape, SphereGeometry, type Texture, TubeGeometry, Vector2, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { strut } from '@/game/arenas/kitCity';
import { STALLS } from '../../city/stalls';
import { CELLS, drawTrades, ORDER } from './LifeArt';
import { box, type Copies, copies, EACH, egg, fog, part, type Rgb, SOLID_FRAGMENT, SOLID_PLACE, SOLID_VERTEX, whole } from './LifeShape';
import { type Shared, uStill } from './shared';

/** What a face does in the dark. The fragment shader below has the same numbers. `own` of a part: 0 for all stalls, 1 to 3 for one kind only. */
const GLOWS = { none: 0, name: 1, bulb: 2, strip: 3, menu: 4, board: 5, awning: 6, ember: 7, lamp: 8, heat: 9, line: 10, shell: 11, inside: 12, spit: 13, wet: 14 } as const;
const G = GLOWS, STEEL: Rgb = [0.3, 0.31, 0.33], DARK: Rgb = [0.014, 0.014, 0.018], CARBON: Rgb = [0.045, 0.04, 0.048], WHITE: Rgb = [0.6, 0.6, 0.58], RUBBER: Rgb = [0.02, 0.02, 0.022];
/** Half the length of the van and half its depth, the counter, its upper edge, and the roof. Metres; the counter looks to +z. */
const W = 1.6, D = 0.95, DESK = 1.08, OPEN = 2.12, ROOF = 2.6;
/** The two tables with a mast for the bulbs. They stand in the way, see SOLIDS in places.ts. */
export const TABLES = [[-2.45, 2.5], [2.45, 2.7]] as const;

const quad = (w: number, h: number, x: number, y: number, z: number) => new PlaneGeometry(w, h).translate(x, y, z);
/** A piece of the outline of the van as seen from its end: z and y, with round corners. */
const bend = (z: number, y: number, r: number, from: number, n: number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const a = from + (i / n) * (Math.PI / 2); return [z + Math.cos(a) * r, y + Math.sin(a) * r]; });
const outline = (d: number, foot: number, roof: number, n: number): [number, number][] => [...bend(d - 0.4, roof - 0.4, 0.4, 0, n), ...bend(0.4 - d, roof - 0.4, 0.4, Math.PI / 2, n), ...bend(0.12 - d, foot + 0.12, 0.12, Math.PI, 2), ...bend(d - 0.12, foot + 0.12, 0.12, Math.PI * 1.5, 2)];
/** A flat shape of z and y, drawn out along x. */
const along = (points: [number, number][], x0: number, x1: number) => new ExtrudeGeometry(new Shape(points.map(([z, y]) => new Vector2(-z, y))), { depth: x1 - x0, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x0, 0, 0);

/** Lamps on a cable that hangs between two points. */
function bulbs(a: readonly [number, number, number], b: readonly [number, number, number], n: number, sag: number, fine: boolean): BufferGeometry[] {
  const at = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  return [
    part(new TubeGeometry(new CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((t) => new Vector3(...at(t)))), fine ? 10 : 4, 0.008, 3), RUBBER),
    ...Array.from({ length: n }, (_, i) => { const [x, y, z] = at((i + 0.5) / n); return part((fine ? new SphereGeometry(0.043, 6, 4) : new OctahedronGeometry(0.05)).translate(x, y - 0.055, z), WHITE, G.bulb, 0); }),
  ];
}

function stall(fine: boolean): BufferGeometry {
  const n = fine ? 5 : 2, all = outline(D, 0.42, ROOF, n), inner = outline(D - 0.06, 0.5, ROOF - 0.06, n);
  // the shell: an open C, from the upper edge of the window over the roof and the floor to the counter
  const front = (list: [number, number][]): [number, number][] => [[list[0][0], OPEN], ...list, [list[0][0], DESK]];
  return whole([
    part(along([...front(all), ...front(inner).reverse()], -W, W), WHITE, G.shell),
    ...[-W - 0.03, W - 0.02].map((x) => part(along(all, x, x + 0.05), WHITE, G.shell)),
    ...[-1.49, 1.49].map((x) => part(box(0.22, OPEN - DESK, 0.06, x, (OPEN + DESK) / 2, D - 0.03), WHITE, G.shell)),
    part(box(3, 0.045, 0.5, 0, DESK, D + 0.17), STEEL, G.wet), part(box(3.02, 0.03, 0.02, 0, DESK - 0.005, D + 0.43), DARK, G.strip),
    // under it, wheels and a tow bar
    ...[-0.75, 0.75].flatMap((z) => [part(new CylinderGeometry(0.3, 0.3, 0.17, fine ? 16 : 8).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(0.35, 0.3, z), RUBBER), part(new CylinderGeometry(0.17, 0.17, 0.18, fine ? 12 : 6).rotateX(Math.PI / 2).translate(0.35, 0.3, z), STEEL, G.wet)]),
    part(strut([-W, 0.46, 0], [-2.35, 0.4, 0], 0.04, 0.035, 5), DARK), part(strut([-2.2, 0.42, 0], [-2.2, 0.0, 0], 0.03, 0.03, 5), DARK), part(box(3, 0.028, 0.02, 0, 0.43, D - 0.02), DARK, G.strip), part(box(0.02, 0.028, 1.6, W + 0.025, 0.43, 0), DARK, G.strip), part(box(0.02, 0.028, 1.6, -W - 0.04, 0.43, 0), DARK, G.strip),
    // inside: a lamp below the roof, the menu, a working top
    part(box(2.5, 0.03, 0.12, 0, ROOF - 0.12, 0.35), WHITE, G.lamp), part(quad(2.7, 0.45, 0, 1.98, 0.08 - D), WHITE, G.menu), part(box(2.9, 0.06, 0.4, 0, 0.98, D - 0.3), STEEL, G.inside), part(quad(2.96, 1.35, 0, 1.4, 0.07 - D), [0.16, 0.1, 0.08], G.inside),
    ...[-1.05, -0.5, 0.5, 1.05].map((x, i) => part(new CylinderGeometry(0.05, 0.055, 0.2 + (i % 2) * 0.06, 7).translate(x, 1.62, 0.2 - D), i % 2 ? [0.4, 0.03, 0.02] : [0.5, 0.32, 0.03], G.inside)), part(box(2.8, 0.025, 0.2, 0, 1.5, 0.18 - D), CARBON, G.inside),
    // sauces and napkins on the counter
    part(new CylinderGeometry(0.03, 0.035, 0.17, 7).translate(1.12, DESK + 0.11, D + 0.2), [0.5, 0.01, 0.01], G.wet), part(new CylinderGeometry(0.03, 0.035, 0.17, 7).translate(1.24, DESK + 0.11, D + 0.24), [0.55, 0.36, 0.01], G.wet), part(box(0.16, 0.1, 0.1, -1.2, DESK + 0.07, D + 0.2), STEEL, G.wet),
    // the awning with its hanging edge, and what holds it
    part(new PlaneGeometry(3.5, 1.16, fine ? 14 : 1, fine ? 3 : 1).rotateX(-Math.PI / 2 + 0.27).translate(0, OPEN + 0.17, D + 0.53), WHITE, G.awning), part(quad(3.5, 0.2, 0, OPEN - 0.08, D + 1.09), WHITE, G.awning),
    ...[-1.7, 1.7].map((x) => part(strut([x, OPEN - 0.3, D], [x, OPEN + 0.02, D + 1.07], 0.014, 0.014, 4), STEEL)),
    ...bulbs([-1.75, OPEN - 0.14, D + 1.12], [1.75, OPEN - 0.14, D + 1.12], fine ? 13 : 7, 0.07, fine),
    // the neon on the roof, to be read from both sides, and the line in lamps below it
    ...[-1.1, 0, 1.1].map((x) => part(strut([x, ROOF - 0.05, 0.42], [x, ROOF + 0.3, 0.42], 0.025, 0.025, 4), DARK)), part(box(3.5, 0.72, 0.07, 0, ROOF + 0.62, 0.42), DARK),
    part(quad(3.42, 0.66, 0, ROOF + 0.62, 0.462), WHITE, G.name), part(quad(3.42, 0.66, 0, 0, 0).rotateY(Math.PI).translate(0, ROOF + 0.62, 0.378), WHITE, G.name),
    part(box(3.3, 0.25, 0.06, 0, ROOF + 0.12, 0.72), DARK), part(quad(3.24, 0.23, 0, ROOF + 0.12, 0.754), WHITE, G.line),
    // the board on the pavement
    ...[-1, 1].map((s) => part(new BoxGeometry(0.6, 0.92, 0.03).translate(0, 0.46, 0).rotateX(-s * 0.22).translate(-1.35, 0, 2.5 + s * 0.2), CARBON)), part(quad(0.6, 0.9, 0, 0.46, 0.017).rotateX(-0.22).translate(-1.35, 0, 2.7), WHITE, G.board),
    // two tables to stand at, each with a mast for the bulbs
    ...TABLES.flatMap(([x, z], i) => [
      part(new CylinderGeometry(0.36, 0.36, 0.035, fine ? 20 : 8).translate(x, 1.1, z), CARBON, G.wet), part(new CylinderGeometry(0.365, 0.365, 0.012, fine ? 20 : 8, 1, true).translate(x, 1.075, z), DARK, G.strip), part(new CylinderGeometry(0.24, 0.27, 0.04, fine ? 14 : 8).translate(x, 0.02, z), DARK), part(new CylinderGeometry(0.026, 0.03, 2.75, 6).translate(x, 1.375, z), DARK),
      part(new CylinderGeometry(0.034, 0.028, 0.09, 7).translate(x + 0.15, 1.16, z + 0.08), WHITE), part(box(0.2, 0.03, 0.12, x - 0.12, 1.13, z + 0.1), WHITE), part(egg(0.055, 0.06, 0.055, x + 0.02, 1.16, z - 0.17, 7, 5), WHITE, G.bulb),
      ...bulbs([Math.sign(x) * 1.75, OPEN + 0.02, D + 1.07], [x, 2.72, z], fine ? 5 : 3, 0.12, fine), ...(i ? bulbs([-2.45, 2.72, 2.5], [2.45, 2.72, 2.7], fine ? 14 : 7, 0.34, fine) : []),
    ]),
    // the sausages on their grill and the chips beside them
    part(box(1.15, 0.07, 0.42, -0.55, 1.05, D - 0.32), DARK, G.wet, 1), part(quad(1.1, 0.36, 0, 0, 0).rotateX(-Math.PI / 2).translate(-0.55, 1.09, D - 0.32), DARK, G.ember, 1),
    ...Array.from({ length: fine ? 7 : 4 }, (_, i) => part(new CapsuleGeometry(0.034, 0.24, 2, fine ? 6 : 5).rotateX(Math.PI / 2).rotateY(0.12 * (i % 3) - 0.1).translate(-1 + i * (fine ? 0.15 : 0.28), 1.125, D - 0.32), [0.34, 0.07, 0.018], G.inside, 1)),
    part(box(0.42, 0.16, 0.36, 0.5, 1.08, D - 0.32), STEEL, G.inside, 1), ...Array.from({ length: fine ? 14 : 5 }, (_, i) => part(box(0.022, 0.13, 0.022, 0, 0, 0).rotateZ(Math.sin(i * 5) * 0.8).rotateX(Math.cos(i * 3) * 0.7).translate(0.36 + (i % 5) * 0.07, 1.18, D - 0.42 + (i % 3) * 0.09), [0.75, 0.45, 0.06], G.inside, 1)),
    // the spit turns before its heater
    part(new LatheGeometry(([[0.05, 1.05], [0.13, 1.08], [0.2, 1.3], [0.24, 1.55], [0.22, 1.78], [0.12, 1.86], [0, 1.88]] as const).map(([r, y]) => new Vector2(r, y)), fine ? 16 : 8).translate(-0.62, 0, 0.42), [0.36, 0.13, 0.04], G.spit, 2), part(new CylinderGeometry(0.016, 0.016, 1.06, 5).translate(-0.62, 1.52, 0.42), STEEL, G.wet, 2),
    part(box(0.62, 0.95, 0.05, -0.62, 1.5, 0.08), DARK, G.wet, 2), ...[0, 1, 2, 3].map((i) => part(box(0.52, 0.12, 0.02, -0.62, 1.16 + i * 0.22, 0.115), DARK, G.heat, 2)), ...[0, 1, 2, 3].map((i) => part(box(0.24, 0.07, 0.3, 0.12 + i * 0.27, 1.05, D - 0.3), ([[0.4, 0.02, 0.02], [0.08, 0.3, 0.03], [0.55, 0.5, 0.4], [0.35, 0.05, 0.2]] as const)[i], G.inside, 2)),
    // the coffee machine, with cups on it and a big one on the counter
    part(box(0.95, 0.42, 0.42, -0.5, 1.25, D - 0.34), STEEL, G.wet, 3), part(box(0.95, 0.05, 0.44, -0.5, 1.49, D - 0.34), [0.4, 0.05, 0.03], G.wet, 3), part(box(0.8, 0.025, 0.02, -0.5, 1.38, D - 0.12), DARK, G.strip, 3), ...[-0.78, -0.5, -0.22].flatMap((x) => [part(new CylinderGeometry(0.035, 0.03, 0.07, 7).translate(x, 1.2, D - 0.1), DARK, G.wet, 3), part(new CylinderGeometry(0.042, 0.03, 0.07, 9).translate(x, 1.55, D - 0.3), WHITE, G.inside, 3)]),
    ...[0.35, 0.5, 0.65, 0.42, 0.58].map((x, i) => part(new CylinderGeometry(0.045, 0.034, 0.12, 9).translate(x, 1.07 + (i > 2 ? 0.12 : 0), D - 0.24), WHITE, G.inside, 3)),
    // where the steam leaves
    part(new CylinderGeometry(0.09, 0.09, 0.5, 8, 1, true).translate(1.15, ROOF + 0.15, -0.4), STEEL, G.wet), part(new CylinderGeometry(0.15, 0.12, 0.06, 8).translate(1.15, ROOF + 0.44, -0.4), DARK),
  ]);
}

/** The cook is made of light: head, hat, body, an arm (`own` 1) that never rests, and the cone of the projector it stands in. */
const cook = (fine: boolean): BufferGeometry => { const n = fine ? 14 : 8; return whole([
  part(new LatheGeometry(([[0.12, 0.85], [0.19, 0.95], [0.21, 1.2], [0.23, 1.36], [0.17, 1.46], [0.07, 1.5], [0.065, 1.56]] as const).map(([r, y]) => new Vector2(r, y)), n).scale(1.12, 1, 0.72), WHITE), part(egg(0.105, 0.13, 0.115, 0, 1.67, 0, n, 9), WHITE), part(new CylinderGeometry(0.115, 0.1, 0.13, n, 1, true).translate(0, 1.82, 0), WHITE), part(egg(0.155, 0.08, 0.155, 0, 1.92, 0, n, 6), WHITE),
  ...[-0.04, 0.04].map((x) => part(egg(0.013, 0.018, 0.01, x, 1.69, 0.112, 6, 4), WHITE, 1)), part(box(0.1, 0.02, 0.02, 0, 1.635, 0.115), WHITE, 1), part(strut([-0.25, 1.38, 0], [-0.33, 1.13, 0.12], 0.055, 0.045, 7), WHITE), part(strut([-0.33, 1.13, 0.12], [-0.22, 1.1, 0.4], 0.045, 0.038, 7), WHITE),
  part(new CylinderGeometry(0.2, 0.05, 0.4, n, 1, true).translate(0, 0.66, 0), WHITE, 2), part(strut([0.25, 1.38, 0], [0.36, 1.16, 0.12], 0.055, 0.045, 7), WHITE, 0, 1), part(strut([0.36, 1.16, 0.12], [0.22, 1.2, 0.42], 0.045, 0.038, 7), WHITE, 0, 1), part(strut([0.22, 1.2, 0.4], [0.1, 1.24, 0.66], 0.012, 0.01, 5), WHITE, 1, 1), part(box(0.1, 0.012, 0.09, 0.08, 1.24, 0.68), WHITE, 1, 1),
]); };

const cell = (name: keyof typeof CELLS) => { const [u, v, w, h] = CELLS[name]; return `vec4( ${[u, v, w, h].map((x) => x.toFixed(5)).join(', ')} )`; };
/** What the neon of each kind throws on whatever is near: its first and its second colour. */
export const HUES: Record<(typeof ORDER)[number], readonly [Rgb, Rgb]> = { wurst: [[1, 0.05, 0.08], [1, 0.42, 0.03]], doener: [[1, 0.22, 0.01], [0.05, 1, 0.3]], kaffee: [[1, 0.5, 0.12], [0.03, 0.65, 1]] };
const PAINT: readonly Rgb[] = [[0.42, 0.016, 0.02], [0.012, 0.16, 0.085], [0.012, 0.14, 0.18]];
const list = (name: string, of: readonly Rgb[]) => { const [a, b, c] = of.map((v) => `vec3( ${v.map((x) => x.toFixed(3)).join(', ')} )`); return `vec3 ${name}( float k ) { return k < 0.5 ? ${a} : k < 1.5 ? ${b} : ${c}; }`; };
const KIND_GLSL = `${list('paint', PAINT)} ${list('hue', ORDER.map((k) => HUES[k][0]))} ${list('second', ORDER.map((k) => HUES[k][1]))}`;

export interface Stalls { solid: Copies; light: Copies; /** the drawings on them, which also has what is written on the robots */ art: Texture }
export function makeStalls(d: Disposer, s: Shared, fine: boolean): Stalls {
  const { uTime, uGlow, uHaze } = s.uniforms, map = drawTrades(d, fine ? s.q.texture : 1024); map.anisotropy = s.q.anisotropy;
  const solid = d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, uStill, tArt: { value: map }, ...fog() }, fog: true, side: DoubleSide,
    vertexShader: /* glsl */`${SOLID_VERTEX}
      void main() {
        vec3 p = position, n = normal; float k = aWhat.x;
        // the spit goes round
        if ( k == ${G.spit}.0 ) { float a = uTime * 0.7, c = cos( a ), s = sin( a ); p.xz -= vec2( -0.62, 0.42 ); p.xz = mat2( c, s, - s, c ) * p.xz + vec2( -0.62, 0.42 ); n.xz = mat2( c, s, - s, c ) * n.xz; }
        // the edge of the awning moves in the wind
        if ( k == ${G.awning}.0 ) p.y += sin( uTime * 1.6 + p.x * 2.4 + p.z ) * 0.014 * smoothstep( 1.0, 2.0, p.z );
        if ( aWhat.y > 0.5 && abs( aWhat.y - 1.0 - aBy.x ) > 0.5 ) p = vec3( 0.0, -9.0, 0.0 );
        ${SOLID_PLACE}
      }`,
    fragmentShader: /* glsl */`uniform sampler2D tArt; ${SOLID_FRAGMENT} ${KIND_GLSL}
      vec3 art( vec4 at, float down ) { return texture2D( tArt, at.xy + vUv * at.zw - vec2( 0.0, down ) ).rgb; }
      /** The lamp in the van and the bulbs before it, both as long as the van. */
      vec3 cosy( vec3 n ) {
        vec3 a = vec3( clamp( vP.x, -1.25, 1.25 ), 2.42, 0.35 ) - vP, b = vec3( clamp( vP.x, -1.7, 1.7 ), 1.92, 2.05 ) - vP; float p = dot( a, a ), q = dot( b, b );
        float within = step( abs( vP.z ), 0.93 ) * step( 0.55, vP.y );
        return vec3( 1.0, 0.5, 0.17 ) * ( within * ( 0.3 + max( dot( n, a ), 0.0 ) / sqrt( p ) ) * 0.62 / ( 0.3 + p ) + ( 0.2 + max( dot( n, b ), 0.0 ) / sqrt( q ) ) * 0.72 / ( 0.4 + q * 1.2 ) * ( 1.0 - within * 0.7 ) );
      }
      void main() {
        float k = floor( vWhat.x + 0.5 ), kind = vOwn.x, own = vOwn.y; vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1.0 : -1.0 ), c = vec3( 0.0 );
        // the light inside is worked out in the space of the stall
        float cs = vOwn.z, sn = vOwn.w; vec3 m = vec3( n.x * cs - n.z * sn, n.y, n.z * cs + n.x * sn ), warm = cosy( m );
        if ( k == 1.0 ) {
          vec3 t = art( ${cell('name')}, kind * ${(200 / 1024).toFixed(5)} ); float dim = 1.0;
          // one letter has a loose contact
          dim -= ( 1.0 - uStill ) * 0.75 * step( abs( vUv.x - 0.44 - 0.09 * kind ), 0.035 ) * step( 0.86, fract( sin( floor( uTime * 11.0 ) * 78.2 + own ) * 437.5 ) ) * step( 0.55, fract( uTime * 0.083 + own * 0.37 ) );
          c = t * t * 3.4 * dim + 0.03;
        }
        // a small lamp with a hot middle: as a white ball it would bloom into a disc
        else if ( k == 2.0 ) c = vec3( 1.9, 0.86, 0.22 ) * ( 0.45 + pow( max( dot( n, normalize( cameraPosition - vSpot ) ), 0.0 ), 3.0 ) ) * ( 0.9 + 0.1 * ( 1.0 - uStill ) * sin( uTime * 2.1 + vP.x * 7.0 + own ) );
        else if ( k == 3.0 ) c = second( kind ) * 1.7;
        else if ( k == 4.0 ) { vec3 t = art( ${cell('menu')}, kind * ${(170 / 1024).toFixed(5)} ); c = t * t * 2.6 + 0.01; }
        else if ( k == 5.0 ) { vec3 t = texture2D( tArt, ${cell('board')}.xy + vUv * ${cell('board')}.zw + vec2( kind / 6.0, 0.0 ) ).rgb; c = t * ( warm * 0.5 + 0.12 ) + t * t * 1.9 + lit( t, n, 0.25 ); }
        else if ( k == 6.0 ) {
          // dark cloth with threads of light in it, in the two colours of the neon by turns
          float u = vUv.x * 7.0, thread = 1.0 - smoothstep( 0.04, 0.1, abs( fract( u ) - 0.5 ) ), up = step( 0.0, n.y ); vec3 cloth = vec3( 0.03, 0.032, 0.044 ) + paint( kind ) * 0.1;
          if ( vP.y < 2.135 && vUv.y < 0.45 * abs( cos( vUv.x * 43.98 ) ) ) discard;
          c = cloth * ( warm * mix( 0.9, 0.35, up ) + 0.2 ) + lit( cloth, n, 0.5 * up ) + mix( hue( kind ), second( kind ), step( 1.0, mod( u, 2.0 ) ) ) * thread * 1.5;
        }
        else if ( k == 7.0 ) { float f = sin( vP.x * 34.0 + uTime * 3.0 ) * sin( vP.z * 41.0 - uTime * 2.3 ) * 0.5 + 0.5; c = mix( vec3( 0.9, 0.09, 0.01 ), vec3( 3.0, 1.0, 0.12 ), f * f ) * ( 0.75 + 0.25 * sin( uTime * 5.0 + own * 6.0 ) ); }
        else if ( k == 8.0 ) c = vec3( 2.3, 1.35, 0.6 );
        else if ( k == 9.0 ) c = vec3( 3.2, 0.62, 0.06 ) * ( 0.8 + 0.2 * sin( vP.y * 160.0 ) ) * ( 0.9 + 0.1 * sin( uTime * 4.0 + vP.y * 9.0 ) );
        else if ( k == 10.0 ) { vec3 t = art( ${cell('line')}, kind * ${(80 / 1024).toFixed(5)} ); c = t * t * 2.6 + 0.02; }
        else if ( k == 11.0 ) {
          // worn metal: a painted shutter of corrugated iron up to the counter, dark plates with seams and rivets above it, a tube of neon between the two. What is finer than a pixel fades out, or it would crawl
          float low = 1.0 - smoothstep( 1.0, 1.02, vP.y ), band = smoothstep( 0.93, 0.95, vP.y ) * low, run = vP.x + vP.z, plate = abs( fract( run * 1.25 + 0.5 ) - 0.5 ) * 0.8, fine = clamp( 1.5 - fwidth( vP.y ) * 57.0, 0.0, 1.0 );
          float rib = 0.5 + 0.5 * sin( vP.y * 95.0 ) * fine, seam = ( 1.0 - smoothstep( 0.004, 0.012, plate ) ) * fine, rivet = ( 1.0 - smoothstep( 0.008, 0.014, length( vec2( plate - 0.035, ( fract( vP.y * 5.0 ) - 0.5 ) * 0.2 ) ) ) ) * fine, worn = 0.78 + 0.22 * sin( run * 3.1 + sin( vP.y * 4.7 ) * 2.0 ) * sin( vP.y * 2.3 + run * 1.3 );
          vec3 coat = mix( vec3( 0.05, 0.054, 0.064 ) * ( 1.0 - 0.6 * seam + 0.8 * rivet ), paint( kind ) * 0.32 * ( 0.5 + 0.5 * rib ) + 0.01, low ) * worn;
          // only a little of the night is mirrored: with all of it the walls of the van were one plain light sheet and no dark plates
          c = coat * warm * 0.8 + lit( coat, n, 0.3 ) + hue( kind ) * ( 2.0 * band + 0.12 * smoothstep( 2.3, 2.7, vP.y ) ) + second( kind ) * 0.22 * exp( - max( vP.y - 0.42, 0.0 ) * 6.0 );
        }
        else if ( k == 13.0 ) { float slice = 0.65 + 0.35 * sin( vP.y * 74.0 + sin( vUv.x * 31.0 ) * 1.4 ); c = vC * slice * ( warm * 0.8 + vec3( 3.4, 0.9, 0.16 ) * max( - m.z, 0.0 ) + 0.12 ); }
        else c = vC * warm * ( k == 12.0 ? 1.25 : 1.0 ) + lit( vC, n, k == 14.0 ? 1.0 : 0.12 ) * ( k == 12.0 ? 0.4 : 1.0 );
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }`,
  }));
  const light = d.add(new ShaderMaterial({
    uniforms: { uTime, uStill, ...fog() }, fog: true, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`${SOLID_VERTEX}
      void main() {
        vec3 p = position, n = normal; float t = uTime * 2.6 + aBy.y * 9.0;
        // the arm turns, cuts or shakes from the shoulder on
        if ( aWhat.y > 0.5 ) { float a = sin( t ) * 0.2 + 0.1 * sin( t * 0.37 ), c = cos( a ), s = sin( a ); p.yz = mat2( c, s, - s, c ) * ( p.yz - vec2( 1.38, 0.0 ) ) + vec2( 1.38, 0.0 ); p.x += 0.05 * cos( t * 0.5 ); }
        // it bends over its work and looks up again
        float bow = 0.11 + 0.08 * sin( t * 0.23 ), sway = 0.05 * sin( t * 0.31 ); p.z += bow * smoothstep( 1.0, 1.8, p.y ); p.x += sway * smoothstep( 0.9, 1.8, p.y ) + ( aBy.x < 0.5 ? 0.1 + 0.4 * sin( t * 0.09 ) : aBy.x < 1.5 ? -0.86 : 0.3 + 0.2 * sin( t * 0.09 ) ); p.z -= 0.12;
        ${SOLID_PLACE}
      }`,
    fragmentShader: /* glsl */`uniform float uTime, uStill; varying vec3 vN, vC, vAt, vSpot, vP; varying vec2 vUv, vWhat; varying vec4 vOwn;
      #include <fog_pars_fragment>
      ${KIND_GLSL}
      void main() {
        // a clerk of light in the second colour of the neon: a body that hides most of what is behind it, a bright edge, lines that run down, and a face that can be read
        vec3 v = normalize( cameraPosition - vSpot ), tint = second( vOwn.x ); float rim = pow( clamp( 1.0 - abs( dot( normalize( vN ), v ) ), 0.0, 1.0 ), 1.7 ), what = floor( vWhat.x + 0.5 ), clear = exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
        float rows = 0.7 + 0.3 * step( 0.32, fract( vP.y * 46.0 - uTime * 0.6 * ( 1.0 - uStill ) ) ), slip = 1.0 - ( 1.0 - uStill ) * 0.5 * step( 0.975, fract( sin( floor( uTime * 9.0 ) * 12.98 + vOwn.y ) * 4375.85 ) );
        // the cone of the projector at its feet thins out on the way up
        vec4 c = what == 2.0 ? vec4( tint * 1.6, 0.34 * ( 1.0 - vUv.y ) ) : what == 1.0 ? vec4( 2.6, 3.0, 3.2, 1.0 ) : vec4( tint * ( 0.2 + 1.9 * rim ) * rows + 0.05 * rim, 0.8 );
        gl_FragColor = vec4( mix( fogColor, c.rgb * slip, clear ), c.a );
      }`,
  }));
  const out = { solid: copies(d.add(stall(fine)), solid, STALLS.length), light: copies(d.add(cook(fine)), light, STALLS.length), art: map };
  out.light.mesh.renderOrder = 12;
  return out;
}

/** Puts those that are near enough into the picture. */
export function showStalls({ solid, light }: Stalls, ground: { height(x: number, z: number): number | null }, x: number, z: number, far: number): void {
  let n = 0;
  STALLS.forEach((s, i) => {
    const y = ground.height(s.x, s.z);
    // not loaded yet
    if (y === null || Math.hypot(s.x - x, s.z - z) > far) return;
    for (const { data } of [solid, light]) data.set([s.x, y, s.z, s.turn, ORDER.indexOf(s.kind), i * 0.37, Math.cos(s.turn), Math.sin(s.turn)], n * EACH);
    n++;
  });
  solid.show(n); light.show(n);
}
