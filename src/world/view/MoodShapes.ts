import { BufferAttribute, BufferGeometry, CapsuleGeometry, ConeGeometry, ExtrudeGeometry, Shape, SphereGeometry, TorusGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Rgb = readonly [number, number, number];
const YELLOW: Rgb = [1, 0.55, 0.03], DARK: Rgb = [0.09, 0.025, 0.01], RED: Rgb = [0.95, 0.02, 0.07], WHITE: Rgb = [0.95, 0.95, 0.95], WET: Rgb = [0.06, 0.5, 1], CUFF: Rgb = [0.05, 0.22, 0.85];

function paint(g: BufferGeometry, rgb: Rgb): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g; out.deleteAttribute('uv');
  out.setAttribute('color', new BufferAttribute(Float32Array.from({ length: out.attributes.position.count * 3 }, (_, i) => rgb[i % 3]), 3)); return out;
}
/** Something that lies on the ball of a face, a little above it: `edge` gives for -1 to 1 across how far it goes up and down there. */
function skin(yaw: number, pitch: number, wide: number, r: number, edge: (u: number) => readonly [number, number]): BufferGeometry {
  const N = 14, M = 6, at: number[] = [], out: number[] = [];
  const put = (i: number, j: number) => { const u = (i / N) * 2 - 1, [top, low] = edge(u), a = yaw + u * wide, b = pitch + low + ((top - low) * j) / M, n = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)]; at.push(...n.map((v) => v * r)); out.push(...n); };
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) put(i + a, j + b);
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(out), 3)); return g;
}
const oval = (high: number) => (u: number): readonly [number, number] => { const h = high * Math.sqrt(1 - u * u); return [h, -h]; };
const on = (g: BufferGeometry, yaw: number, pitch: number, r: number) => g.translate(0, 0, r).rotateX(-pitch).rotateY(yaw);
const ball = () => paint(new SphereGeometry(0.5, 36, 24), YELLOW);
/** A shape as thick and soft as a cushion. */
function cushion(draw: (s: Shape) => void, depth: number, soft: number): BufferGeometry {
  const s = new Shape(); draw(s);
  const g = new ExtrudeGeometry(s, { depth, bevelThickness: soft, bevelSize: soft * 0.6, bevelOffset: -soft * 0.6, bevelSegments: 5, curveSegments: 14 }); g.translate(0, 0, -depth / 2).deleteAttribute('uv'); g.deleteAttribute('normal');
  const whole = mergeVertices(g, 1e-4); whole.computeVertexNormals(); return whole;
}
const drop = (x: number, low: number, high: number, wide: number) => (s: Shape) => { s.moveTo(x, low); s.bezierCurveTo(x - wide * 1.5, low, x - wide * 1.2, low + high * 0.5, x, low + high); s.bezierCurveTo(x + wide * 1.1, low + high * 0.55, x + wide * 1.5, low, x, low); };

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.42).translate(x, y, z);
const thumb = () => [
  paint(box(0.44, 0.5, 0.32, 0.04, -0.16, 0), YELLOW), paint(new CapsuleGeometry(0.095, 0.34, 6, 14).rotateZ(-0.2).translate(-0.03, 0.24, 0.02), YELLOW), paint(box(0.15, 0.56, 0.38, -0.29, -0.17, 0), CUFF),
  ...[0, 1, 2, 3].map((i) => paint(box(0.38 - i * 0.02, 0.125, 0.22, 0.12 - i * 0.012, 0.03 - i * 0.123, 0.13), YELLOW)),
];
const SHAPES: Readonly<Record<string, () => BufferGeometry[]>> = {
  '👍': thumb,
  '👎': () => thumb().map((g) => g.rotateZ(Math.PI)),
  '❤️': () => [paint(cushion((s) => { s.moveTo(0, -0.47); s.bezierCurveTo(-0.12, -0.33, -0.56, -0.1, -0.52, 0.18); s.bezierCurveTo(-0.48, 0.47, -0.12, 0.5, 0, 0.22); s.bezierCurveTo(0.12, 0.5, 0.48, 0.47, 0.52, 0.18); s.bezierCurveTo(0.56, -0.1, 0.12, -0.33, 0, -0.47); }, 0.08, 0.15), RED)],
  '😂': () => [ball(), ...[-0.42, 0.42].map((a) => paint(on(new TorusGeometry(0.1, 0.026, 8, 18, Math.PI), a, 0.2, 0.47), DARK)),
    paint(skin(0, -0.1, 0.68, 0.506, (u) => [0, -0.72 * Math.sqrt(1 - u * u)]), DARK), paint(skin(0, -0.1, 0.6, 0.511, (u) => [-0.02, -0.16 * Math.sqrt(1 - u ** 4)]), WHITE), paint(skin(0, -0.62, 0.34, 0.511, oval(0.15)), RED),
    ...[-0.95, 0.95].flatMap((a) => [paint(on(new SphereGeometry(0.105, 16, 12), a, -0.12, 0.48), WET), paint(on(new ConeGeometry(0.088, 0.2, 16).translate(0, 0.13, 0), a, -0.12, 0.48), WET)])],
  '🔥': () => [paint(cushion((s) => {
    s.moveTo(0, -0.5); s.bezierCurveTo(-0.32, -0.5, -0.46, -0.28, -0.39, -0.02); s.bezierCurveTo(-0.35, 0.12, -0.26, 0.18, -0.25, 0.32); s.bezierCurveTo(-0.16, 0.25, -0.12, 0.16, -0.12, 0.07);
    s.bezierCurveTo(-0.05, 0.24, -0.02, 0.4, -0.07, 0.58); s.bezierCurveTo(0.17, 0.44, 0.23, 0.2, 0.25, 0.02); s.bezierCurveTo(0.29, 0.08, 0.3, 0.14, 0.29, 0.22); s.bezierCurveTo(0.48, 0, 0.44, -0.5, 0, -0.5);
  }, 0.06, 0.1), [1, 0.1, 0.01]), paint(cushion(drop(0.01, -0.47, 0.66, 0.2), 0.2, 0.08), [1, 0.36, 0.01]), paint(cushion(drop(0.01, -0.45, 0.42, 0.13), 0.32, 0.06), [1, 0.8, 0.12])],
  '😮': () => [ball(), ...[-0.36, 0.36].flatMap((a) => [paint(skin(a, 0.2, 0.13, 0.507, oval(0.19)), DARK), paint(on(new TorusGeometry(0.09, 0.018, 8, 16, Math.PI), a, 0.6, 0.48), DARK)]), paint(skin(0, -0.42, 0.24, 0.507, oval(0.27)), DARK)],
};
/** Every reaction as something one could take into the hand: about one metre high, looking along z, with its colours. Null for one that this version does not know. */
export function moodShape(face: string): BufferGeometry | null { const all = SHAPES[face]?.(); return all ? mergeGeometries(all) : null; }
/** The two colours of the lights around it. */
export const MOOD_LIGHTS: Readonly<Record<string, readonly [Rgb, Rgb]>> = {
  '👍': [[0.05, 0.75, 1], [1, 0.62, 0.08]], '👎': [[0.35, 0.18, 1], [0.1, 0.35, 1]], '❤️': [[1, 0.05, 0.3], [1, 0.25, 0.75]], '😂': [[1, 0.65, 0.05], [0.1, 0.7, 1]], '🔥': [[1, 0.2, 0.02], [1, 0.6, 0.05]], '😮': [[0.6, 0.15, 1], [0.05, 0.85, 0.95]],
};
