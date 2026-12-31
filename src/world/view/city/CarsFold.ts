import { BufferAttribute, BufferGeometry } from 'three';

/** Where the taxi is cut into plates: to the sides, up and along it, in metres. */
export const CUTS = [[-0.62, 0.62], [0.52, 1.2, 1.95], [-1.25, -0.62, 0.02, 0.68, 1.3]] as const;
/** Of the way from the robot to the car: how much later the last plate sets out than the first one, and how long one takes. */
export const LATE = 0.58, TAKES = 0.28;

/** A corner of a triangle: position, normal and what the paint asks for. */
type Corner = readonly number[];
const between = (a: Corner, b: Corner, k: number): Corner => a.map((v, i) => v + (b[i] - v) * k);
/** What of a face lies on one side of a plane. */
function half(face: readonly Corner[], axis: number, at: number, side: 1 | -1): Corner[] {
  const out: Corner[] = []; face.forEach((b, i) => {
    const a = face[(i + face.length - 1) % face.length], da = (a[axis] - at) * side, db = (b[axis] - at) * side;
    if (da * db < 0) out.push(between(a, b, da / (da - db))); if (db >= 0) out.push(b);
  }); return out;
}

/** How the plate in this cell leaves the robot: where it comes from, around what and how far it is turned, which way it swings, and when it sets out (0 to 1). */
function wayOf([x, y, z]: readonly number[], c: readonly number[]): { from: number[]; turn: number[]; swing: number[]; late: number } {
  const side = x - 1, end = z === 0 ? -1 : z === 5 ? 1 : 0, far = Math.abs(z - 2.5) / 2.5;
  // the floor slides out to the front and the back, then both sides swing up, both ends close, and the roof rolls over them from the back to the front
  if (y === 0) return { from: [c[0] * 0.3, 0.42, c[2] * 0.2], turn: [0, 0, 0], swing: [0, -0.08, Math.sign(c[2]) * 0.22], late: 0.22 * far };
  if (y === 3 || (y === 2 && !side && !end)) return { from: [c[0] * 0.3, 0.75, -0.5], turn: [-Math.PI, 0, 0], swing: [side * 0.12, 0.55, 0], late: 0.66 + 0.34 * (z / 5) };
  if (side) return { from: [side * 0.3, 0.5, c[2] * 0.25], turn: [0, 0, side * -2.2], swing: [side * 0.5, 0.05, 0], late: 0.24 + 0.16 * (y - 1) + 0.16 * far };
  return { from: [c[0] * 0.3, 0.5, end * 0.3], turn: [(end || 1) * 2.2, 0, 0], swing: [0, 0.05, (end || 1) * 0.5], late: 0.46 + 0.14 * (y - 1) };
}

/** The taxi in plates that can be moved one by one: every corner knows the middle of its plate and how that comes out of the robot. */
export function folded(g: BufferGeometry): BufferGeometry {
  const { position, normal, aInfo } = g.attributes, index = g.index!, cells = new Map<number, Corner[]>();
  const corner = (i: number): Corner => [position.getX(i), position.getY(i), position.getZ(i), normal.getX(i), normal.getY(i), normal.getZ(i), aInfo.getX(i), aInfo.getY(i), aInfo.getZ(i), aInfo.getW(i)];
  const cell = (m: number, axis: number) => CUTS[axis].filter((v) => m > v).length;
  for (let t = 0; t < index.count; t += 3) {
    let faces: Corner[][] = [[corner(index.getX(t)), corner(index.getX(t + 1)), corner(index.getX(t + 2))]];
    CUTS.forEach((cuts, axis) => { for (const at of cuts) faces = faces.flatMap((f) => (f.some((c) => c[axis] < at) && f.some((c) => c[axis] > at) ? [half(f, axis, at, -1), half(f, axis, at, 1)] : [f])); });
    for (const f of faces) {
      if (f.length < 3) continue; const m = [0, 1, 2].map((a) => f.reduce((s, c) => s + c[a], 0) / f.length), key = cell(m[0], 0) * 100 + cell(m[1], 1) * 10 + cell(m[2], 2), list = cells.get(key) ?? []; cells.set(key, list);
      for (let i = 2; i < f.length; i++) list.push(f[0], f[i - 1], f[i]);
    }
  }
  const n = [...cells.values()].reduce((s, l) => s + l.length, 0), out = { position: new Float32Array(n * 3), normal: new Float32Array(n * 3), aInfo: new Float32Array(n * 4), aMid: new Float32Array(n * 4), aFrom: new Float32Array(n * 3), aTurn: new Float32Array(n * 3), aSwing: new Float32Array(n * 3) }; let o = 0;
  for (const [key, list] of cells) {
    const mid = [0, 1, 2].map((a) => { const all = list.map((c) => c[a]); return (Math.min(...all) + Math.max(...all)) / 2; }), way = wayOf([Math.floor(key / 100), Math.floor(key / 10) % 10, key % 10], mid);
    for (const c of list) { out.position.set(c.slice(0, 3), o * 3); out.normal.set(c.slice(3, 6), o * 3); out.aInfo.set(c.slice(6), o * 4); out.aMid.set([...mid, way.late], o * 4); out.aFrom.set(way.from, o * 3); out.aTurn.set(way.turn, o * 3); out.aSwing.set(way.swing, o * 3); o++; }
  }
  const made = new BufferGeometry(); for (const [name, list] of Object.entries(out)) made.setAttribute(name, new BufferAttribute(list, list.length / n)); made.setIndex(Array.from({ length: n }, (_, i) => i)); return made;
}

const f = (v: number) => v.toFixed(4);
/** In the shader of the paint: a plate leaves the robot small and turned, swings out further than it has to, and snaps into its place. `iTilt.z` is how far all of it has come. */
export const FOLD_VERTEX = /* glsl */`
  attribute vec4 aMid; attribute vec3 aFrom, aTurn, aSwing; varying float vLocked; flat varying float vCome;
  vec3 rolled( vec3 v, vec3 by ) { float a = length( by ); if ( a < 1e-3 ) return v; vec3 k = by / a; return v * cos( a ) + cross( k, v ) * sin( a ) + k * dot( k, v ) * ( 1.0 - cos( a ) ); }
  void unfold( inout vec3 p, inout vec3 up ) {
    float k = clamp( ( iTilt.z - aMid.w * ${f(LATE)} ) / ${f(TAKES)}, 0.0, 1.0 ), out1 = smoothstep( 0.0, 0.66, k ), in1 = smoothstep( 0.74, 1.0, k ); vec3 by = aTurn * ( 1.0 - smoothstep( 0.12, 0.78, k ) );
    p = rolled( p - aMid.xyz, by ) * ( k <= 0.0 ? 0.0 : mix( 0.22, 1.0, smoothstep( 0.0, 0.5, k ) ) ) + mix( aFrom, aMid.xyz + aSwing, out1 ) - aSwing * in1 * in1; up = rolled( up, by );
    vCome = k; vLocked = iTilt.z - aMid.w * ${f(LATE)} - ${f(TAKES)};
  }`;
/** And its colours: white like the robot at first, with light in every joint, a flash where it snaps in, and then the paint runs over it. */
export const FOLD_FRAGMENT = /* glsl */`
  float jointAt( vec3 p ) { float d = 9.0; ${CUTS.map((cuts, axis) => cuts.map((v) => `d = min( d, abs( p.${'xyz'[axis]} - ( ${f(v)} ) ) );`).join(' ')).join(' ')} return d; }`;
export const FOLD_COLOUR = /* glsl */`
  float joint = jointAt( vPos ), after = max( 0.0, vLocked ), rest = 1.0 - smoothstep( 0.9, 1.0, vLife.x ), white = 1.0 - smoothstep( 0.0, 0.16, vLocked + ( vPos.z + 1.85 ) * -0.02 );
  // the armour of the robot: white plates with a dark edge, screws in their corners, its orange band, and bare metal where one looks at them from behind
  vec2 q = abs( n.x ) > 0.6 ? vPos.zy : abs( n.y ) > 0.6 ? vPos.xz : vPos.xy; float inner = step( 0.0, dot( n, vTo ) ), screw = 1.0 - smoothstep( 0.018, 0.026, abs( length( fract( q * 1.6 + 0.5 ) - 0.5 ) / 1.6 ) ), rib = 0.6 + 0.4 * smoothstep( 0.1, 0.2, abs( fract( q.y * 6.0 ) - 0.5 ) );
  vec3 plate = dull * mix( vec3( 0.95, 0.95, 0.98 ), vec3( 1.3, 0.3, 0.02 ), step( abs( vPos.y - 0.86 ), 0.09 ) * step( 0.6, abs( vPos.x ) ) ); plate = mix( plate, dull * 0.07, max( 1.0 - smoothstep( 0.05, 0.062, joint ), screw * 0.8 ) ); plate = mix( plate, dull * vec3( 0.1, 0.11, 0.14 ) * rib, inner );
  c = mix( c, plate + city( r, 2.6, high ) * ( 0.05 + 0.3 * rim ), white ); light *= 1.0 - white;
  light += vec3( 0.06, 0.85, 1.25 ) * rest * ( ( 1.0 - smoothstep( 0.01, 0.022, joint ) ) * ( vCome < 1.0 ? 0.55 : 0.35 + 1.6 * exp( - 14.0 * after ) ) * exp( - 3.0 * after ) + exp( - 22.0 * joint ) * ( vCome < 1.0 ? 0.0 : 0.5 * exp( - 22.0 * after ) ) );`;
