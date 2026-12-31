import { AdditiveBlending, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, Mesh, Points, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3, Vector4 } from 'three';
import { canvasTexture, Disposer } from '@/game/arenas/kit';
import { Rng } from '@/utils/random';
import { type Cat, CLOCK, DISTRICTS, FOUNTAIN, SCAFFOLD, type SiteKind, SITES } from '../../city/life';
import { CELLS, CHUNK, type Chunk, chunkOf, type Solid } from '../../core/chunk';
import { write } from '../EggKit';
import { box, egg, fog, part, type Rgb, SOLID_FRAGMENT, whole } from './LifeShape';
import { life, LIFE_GLSL, PACE, uLife, uWake } from './LifeField';
import { HEAD } from './PropsNear';
import { RevivalWorks, type Yard } from './RevivalWorks';
import { type Frame, type Layer, type Shared, uStill } from './shared';
import { Wakening } from './Wakening';

/** What a corner is made of: painted or plain, with writing from the large picture, water, or metal that rusts until somebody looks after it. */
const M = { plain: 0, writing: 1, water: 2, metal: 3 } as const;
/** Something that is there while a part of its district is at least at `from` and below `to`. */
interface Thing { x: number; z: number; turn: number; cat: Cat; from: number; to: number; parts: BufferGeometry[]; /** blocks the way while it is there: half its width and depth and its height */ solid?: readonly [number, number, number]; /** stands there as a real model instead */ yard?: Yard['kind'] }

const STEEL: Rgb = [0.16, 0.17, 0.19], DARK: Rgb = [0.05, 0.05, 0.06], STONE: Rgb = [0.24, 0.23, 0.22], WOOD: Rgb = [0.2, 0.12, 0.06], WHITE: Rgb = [0.6, 0.6, 0.58], RED: Rgb = [0.5, 0.05, 0.04], ALU: Rgb = [0.4, 0.42, 0.45];
const CYAN: Rgb = [0.05, 0.75, 1], PINK: Rgb = [1, 0.08, 0.5], GOLD: Rgb = [1, 0.55, 0.12], GREEN: Rgb = [0.05, 0.16, 0.04];

/** Colour, light of its own, what it is made of and how fast it turns around its place. */
function make(g: BufferGeometry, color: Rgb, glow = 0, of: number = M.plain, spin = 0): BufferGeometry {
  part(g, color, glow); const n = g.attributes.position.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = of; a[i * 2 + 1] = spin; }
  g.setAttribute('aMore', new Float32BufferAttribute(a, 2)); return g;
}
const rod = (r: number, h: number, x: number, y: number, z: number, n = 8) => new CylinderGeometry(r, r, h, n).translate(x, y + h / 2, z);
/** The picture is written on in 24 columns above, in a band of hours below them, and in six fields at the bottom; `u`, `v` from 0 to 1 within one of them. */
const FIELD = { names: [0, 1, 0.5, 1], hours: [0, 1, 0.375, 0.5], sign: (i: number) => [i / 6, (i + 1) / 6, 0, 0.375] } as const;
function onto(g: BufferGeometry, [u0, u1, v0, v1]: readonly number[]): BufferGeometry { const { uv } = g.attributes; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i)); return g; }
/** A board that can be read from the front: the back shows only metal. */
const plate = (i: number, w: number, h: number, x: number, y: number, z: number, glow: number) => {
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, w / 2, h, 0, -w / 2, h, 0].map((v, k) => v + [x, y, z][k % 3]), 3)); g.setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  return make(onto(g, FIELD.sign(i)), [1, 1, 1], glow, M.writing);
};

const CITIES = ['LONDON|DUBLIN|LISSABON', 'BERLIN|PARIS|ROM', 'KAIRO|ATHEN|HELSINKI', 'MOSKAU|NAIROBI|BAGDAD', 'DUBAI|BAKU|TIFLIS', 'KARATSCHI|TASCHKENT', 'DHAKA|ALMATY', 'BANGKOK|HANOI|JAKARTA', 'PEKING|MANILA|PERTH', 'TOKIO|SEOUL', 'SYDNEY|MELBOURNE', 'NOUMEA|HONIARA', 'AUCKLAND|SUVA', 'SAMOA|PAGO PAGO', 'HONOLULU|PAPEETE', 'ANCHORAGE|JUNEAU', 'LOS ANGELES|VANCOUVER', 'DENVER|CALGARY', 'CHICAGO|MEXIKO', 'NEW YORK|HAVANNA|LIMA', 'CARACAS|LA PAZ|HALIFAX', 'RIO|BUENOS AIRES', 'NUUK|SÜDGEORGIEN', 'AZOREN|PRAIA'];
const SIGNS: readonly (readonly [string, string, string, string])[] = [['ZUSTÄNDIGKEIT', 'UNGEKLÄRT', '#f2c21a', '#15120a'], ['BITTE NICHT', 'REPARIEREN', '#d8d4c8', '#7a1420'], ['CAFÉ', 'FORMLOS', '#123038', '#7ff0ff'], ['MARKT DER', 'MÖGLICHKEITEN', '#3a0d2c', '#ffb0e0'], ['HEUTE LIVE', 'BERLIN', '#160a2c', '#ffd76a'], ['NÄCHSTE BAHN', 'IN 3 MINUTEN', '#0a1e4a', '#e8f0ff']];
function picture(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#3c4248'; c.fillRect(0, 0, w, h); const wide = w / 24;
  CITIES.forEach((names, i) => {
    const berlin = i === 1; c.fillStyle = berlin ? '#0f5a70' : i % 2 ? '#343b42' : '#2b3138'; c.fillRect(i * wide + 1, 2, wide - 2, h * 0.5 - 4);
    names.split('|').forEach((n, k) => write(c, n, (i + 0.5) * wide, h * (0.11 + k * 0.125), h * 0.062, wide - 8, berlin && !k ? '#ffe08a' : '#e4ebee'));
    c.fillStyle = ['#b3222c', '#c4681a', '#c9a11d', '#3c8a4a', '#2a7da6', '#6a4aa0'][i >> 2]; c.fillRect(i * wide, h * 0.5, wide + 1, h * 0.125); write(c, String(i + 1), (i + 0.5) * wide, h * 0.565, h * 0.09, wide, '#ffffff', 900);
  });
  SIGNS.forEach(([a, b, ground, ink], i) => { const x = (i * w) / 6, m = x + w / 12; c.fillStyle = ground; c.fillRect(x, h * 0.625, w / 6, h * 0.375); c.strokeStyle = ink; c.lineWidth = 5; c.strokeRect(x + 9, h * 0.625 + 9, w / 6 - 18, h * 0.375 - 18); write(c, a, m, h * 0.745, h * 0.1, w / 6 - 40, ink); write(c, b, m, h * 0.885, h * 0.13, w / 6 - 40, ink, 900); });
}

/** The World Clock: a column on a compass of stone, the drum with the cities of the world in 24 fields, the hours that wander past them, and the sun with its planets on top. */
function clock(): BufferGeometry[] {
  const out = [make(new CylinderGeometry(4.6, 4.7, 0.06, 48).translate(0, 0.03, 0), [0.17, 0.165, 0.16]), make(new CylinderGeometry(1.15, 1.25, 0.3, 24).translate(0, 0.15, 0), STONE), make(rod(0.62, 2.9, 0, 0, 0, 24), STEEL, 0, M.metal)];
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, long = i % 4 ? (i % 2 ? 1.6 : 2.4) : 3.4; out.push(make(new ConeGeometry(0.26, long, 3).rotateX(-Math.PI / 2).scale(1, 0.12, 1).translate(0, 0.07, -1.2 - long / 2).rotateY(a), i % 4 ? [0.09, 0.09, 0.1] : [0.32, 0.22, 0.08])); }
  for (let i = 0; i < 24; i++) out.push(make(rod(0.055, 2.6, Math.cos((i / 24) * Math.PI * 2) * 0.66, 0.3, Math.sin((i / 24) * Math.PI * 2) * 0.66, 5), ALU, 0, M.metal));
  // a ring of light below the drum shines on whoever waits there
  out.push(make(new CylinderGeometry(2.98, 0.8, 0.45, 24).translate(0, 2.95, 0), STEEL, 0, M.metal), make(new TorusGeometry(2.3, 0.05, 6, 48).rotateX(Math.PI / 2).translate(0, 2.88, 0), CYAN, 2.2));
  out.push(make(onto(new CylinderGeometry(3, 3, 1.35, 24, 1, true).translate(0, 4.4, 0), FIELD.names), [1, 1, 1], 0.55, M.writing), make(onto(new CylinderGeometry(3.08, 3.08, 0.42, 24, 1, true).translate(0, 3.44, 0), FIELD.hours), [1, 1, 1], 0.8, M.writing, 0.06));
  for (const y of [3.2, 3.68, 5.1]) out.push(make(new TorusGeometry(3.07, 0.05, 5, 24).rotateX(Math.PI / 2).translate(0, y, 0), ALU, 0, M.metal));
  for (let i = 0; i < 24; i++) out.push(make(rod(0.035, 1.4, Math.cos((i / 24) * Math.PI * 2) * 3.02, 3.7, Math.sin((i / 24) * Math.PI * 2) * 3.02, 4), ALU, 0, M.metal));
  out.push(make(new CylinderGeometry(2.2, 3.05, 0.3, 24).translate(0, 5.25, 0), STEEL, 0, M.metal), make(rod(0.09, 3.2, 0, 5.3, 0), ALU, 0, M.metal), make(new SphereGeometry(0.46, 20, 14).translate(0, 7.75, 0), GOLD, 1.7));
  // the orbits: each leans another way, with a planet on it
  ([[0.95, 0.35, 0.2, [0.7, 0.5, 0.4]], [1.4, -0.3, 0.9, [0.8, 0.62, 0.3]], [1.85, 0.22, 2.1, [0.1, 0.35, 0.8]], [2.3, -0.18, 3.4, [0.7, 0.2, 0.08]], [2.75, 0.12, 4.6, [0.7, 0.5, 0.3]]] as const).forEach(([r, lean, a, hue], i) => {
    const spin = 0.55 / (1 + i * 0.7); out.push(make(new TorusGeometry(r, 0.028, 5, 56).rotateX(Math.PI / 2).rotateX(lean).translate(0, 7.75, 0), ALU, 0.12, M.metal, spin), make(new SphereGeometry(0.11 + (i === 4 ? 0.14 : i * 0.02), 12, 8).translate(Math.cos(a) * r, 0, Math.sin(a) * r).rotateX(lean).translate(0, 7.75, 0), hue, 0.5, M.plain, spin));
  });
  return out;
}
/** Light that only a district has which is whole again: rings above the clock. */
const crown = () => ([[4.6, 9.6, 0.25, CYAN], [6.4, 11.6, -0.17, PINK], [8.6, 14, 0.11, GOLD]] as const).flatMap(([r, y, spin, hue]) => [make(new TorusGeometry(r, 0.07, 6, 72, 5.4).rotateX(Math.PI / 2).rotateX(0.06).translate(0, y, 0), hue, 2.6, M.plain, spin), make(new TorusGeometry(r * 0.94, 0.025, 4, 72, 2.4).rotateX(Math.PI / 2).translate(0, y + 0.2, 0), hue, 1.6, M.plain, -spin * 2)]);
/** The fountain: bowls with broad rims, one above the other. */
function fountain(): BufferGeometry[] {
  const out = [make(new CylinderGeometry(6.1, 6.2, 0.6, 40, 1, true).translate(0, 0.3, 0), STONE), make(new TorusGeometry(5.95, 0.18, 6, 48).rotateX(Math.PI / 2).translate(0, 0.62, 0), [0.3, 0.2, 0.14]), make(new CylinderGeometry(5.9, 5.9, 0.12, 40).translate(0, 0.1, 0), [0.08, 0.1, 0.1])];
  // plates of enamel in many colours
  for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; out.push(make(box(0.8, 0.34, 0.06, 0, 0.32, 6.17).rotateY(a), ([[0.45, 0.12, 0.08], [0.06, 0.25, 0.42], [0.5, 0.32, 0.06], [0.1, 0.32, 0.18]] as const)[i % 4])); }
  ([[3.1, 0.7], [2.2, 1.7], [1.5, 2.7], [0.9, 3.6]] as const).forEach(([r, y]) => out.push(make(new CylinderGeometry(r, r * 0.55, 0.3, 28).translate(0, y + 0.15, 0), [0.26, 0.17, 0.1], 0, M.metal), make(rod(0.3, 1, 0, y - 0.9, 0, 10), STEEL, 0, M.metal)));
  return out;
}
const water = () => [make(new CylinderGeometry(5.85, 5.85, 0.02, 40).translate(0, 0.5, 0), [0.02, 0.2, 0.28], 0.5, M.water), ...([[3, 1.01], [2.1, 2.01], [1.4, 3.01], [0.82, 3.91]] as const).map(([r, y]) => make(new CylinderGeometry(r, r, 0.02, 24).translate(0, y, 0), [0.03, 0.3, 0.4], 0.6, M.water)), make(new TorusGeometry(5.75, 0.04, 5, 48).rotateX(Math.PI / 2).translate(0, 0.44, 0), CYAN, 2)];
/** Leaves and grit that have gathered in it. */
const silt = (rng: Rng) => Array.from({ length: 26 }, () => { const a = rng.next() * 6.3, r = Math.sqrt(rng.next()) * 5.3; return make(egg(0.3 + rng.next() * 0.5, 0.05, 0.25 + rng.next() * 0.3, Math.cos(a) * r, 0.18, Math.sin(a) * r, 6, 3), [0.12 + rng.next() * 0.07, 0.07, 0.03]); });

const tub = () => [make(box(4.4, 0.55, 2.2, 0, 0.275, 0), [0.2, 0.19, 0.185]), make(box(4.1, 0.06, 1.9, 0, 0.55, 0), [0.06, 0.045, 0.03])];
/** Dry sticks and a bottle. */
const dead = (rng: Rng) => Array.from({ length: 16 }, () => make(rod(0.018, 0.3 + rng.next() * 0.5, 0, 0, 0, 4).rotateZ((rng.next() - 0.5) * 0.9).rotateX((rng.next() - 0.5) * 0.9).translate((rng.next() - 0.5) * 3.8, 0.55, (rng.next() - 0.5) * 1.6), [0.13, 0.09, 0.05]));
function flowers(rng: Rng): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  for (let i = 0; i < 46; i++) {
    const x = (rng.next() - 0.5) * 3.8, z = (rng.next() - 0.5) * 1.6, h = 0.2 + rng.next() * 0.45, hue = ([[0.75, 0.08, 0.25], [0.85, 0.5, 0.06], [0.55, 0.12, 0.75], [0.8, 0.75, 0.7]] as const)[rng.int(4)];
    out.push(make(new IcosahedronGeometry(0.17, 0).scale(1, 1.1, 1).translate(x, 0.6 + h * 0.4, z), GREEN), make(rod(0.012, h, x, 0.58, z, 3), GREEN), make(new IcosahedronGeometry(0.07, 0).translate(x, 0.6 + h, z), hue, 0.35));
  }
  return out;
}
const chair = (x: number, z: number, turn: number, y = 0) => [box(0.42, 0.04, 0.42, 0, 0.45, 0), box(0.42, 0.4, 0.04, 0, 0.72, -0.2), ...[-0.18, 0.18].flatMap((a) => [-0.18, 0.18].map((b) => box(0.03, 0.45, 0.03, a, 0.22, b)))].map((g) => make(g.rotateY(turn).translate(x, y, z), [0.32, 0.05, 0.04]));
const stacked = () => [...Array.from({ length: 5 }, (_, i) => chair(0.12, 0.1, 0.06 * i, i * 0.13)).flat(), ...chair(-0.42, -0.28, 2.2), make(rod(0.045, 2.1, -0.3, 0, 0.4), STEEL), make(new ConeGeometry(0.16, 1.4, 8).translate(-0.3, 1.6, 0.4), [0.16, 0.15, 0.13])];
const table = () => [make(rod(0.45, 0.04, 0, 0.72, 0, 20), WOOD), make(rod(0.04, 2.5, 0, 0, 0), STEEL), make(rod(0.26, 0.04, 0, 0, 0, 14), DARK), make(new ConeGeometry(1.55, 0.5, 8).translate(0, 2.55, 0), [0.42, 0.06, 0.16], 0.12), make(new TorusGeometry(1.5, 0.025, 4, 32).rotateX(Math.PI / 2).translate(0, 2.32, 0), GOLD, 2.2), ...chair(0, 0.72, Math.PI), ...chair(0.62, -0.36, 5.2), ...chair(-0.62, -0.36, 1.05), make(rod(0.045, 0.1, 0.2, 0.76, 0.1), WHITE), make(rod(0.05, 0.12, -0.15, 0.76, -0.1), GOLD, 1.4)];
/** What people put in the street when nobody is in charge. */
function heap(rng: Rng): BufferGeometry[] {
  const out = [make(box(1.9, 0.42, 0.8, -0.4, 0.25, 0.1), [0.17, 0.12, 0.07]), make(box(1.9, 0.5, 0.22, -0.4, 0.6, -0.3).rotateX(-0.06), [0.19, 0.13, 0.08]), make(box(0.66, 1.7, 0.6, 1.1, 0.75, -0.15).rotateZ(-0.16), WHITE), make(new TorusGeometry(0.3, 0.12, 8, 18).rotateX(Math.PI / 2).translate(0.6, 0.12, 0.8), DARK), make(new TorusGeometry(0.3, 0.12, 8, 18).rotateX(1.3).translate(0.66, 0.36, 0.8), DARK)];
  for (let i = 0; i < 9; i++) { const s = 0.25 + rng.next() * 0.35; out.push(make(box(s * 1.2, s, s, 0, s / 2, 0).rotateY(rng.next() * 3).translate((rng.next() - 0.5) * 2.6, i > 6 ? 0.45 : 0, (rng.next() - 0.5) * 1.7), [0.2 + rng.next() * 0.08, 0.14, 0.08])); }
  return [...out, plate(1, 1.1, 0.6, -0.5, 0.9, 0.62, 0.05), make(rod(0.03, 0.95, -0.5, 0, 0.6), STEEL)];
}
const hut = () => [make(box(3.4, 1, 0.1, 0, 0.5, 1.1), WOOD), make(box(3.4, 0.07, 0.6, 0, 1.03, 1), [0.3, 0.2, 0.1]), make(box(3.4, 2.4, 0.08, 0, 1.2, -1.1), WOOD), ...[-1.66, 1.66].map((x) => make(box(0.08, 2.4, 2.2, x, 1.2, 0), WOOD)), ...Array.from({ length: 8 }, (_, i) => make(box(0.46, 0.05, 2.9, 0, 0, 0).rotateX(0.13).translate(-1.61 + i * 0.46, 2.55, 0.15), i % 2 ? [0.5, 0.48, 0.44] : [0.45, 0.05, 0.2])), plate(3, 2, 0.5, 0, 2, 1.17, 0.9),
  ...Array.from({ length: 12 }, (_, i) => make(egg(0.06, 0.06, 0.06, -1.6 + i * 0.29, 2.32 - 0.05 * Math.sin(i * 1.4), 1.58, 6, 4), i % 3 ? GOLD : i % 2 ? PINK : CYAN, 2.6)), ...Array.from({ length: 14 }, (_, i) => make(egg(0.09, 0.09, 0.09, -1.4 + (i % 7) * 0.45, 1.12, i < 7 ? 0.85 : 1.06, 7, 5), ([[0.6, 0.08, 0.05], [0.65, 0.35, 0.04], [0.15, 0.4, 0.08]] as const)[(i * 5) % 3], 0.2)), make(box(3, 0.05, 0.05, 0, 2.2, -0.9), GOLD, 1.8)];
/** What they leave behind: a round bench with a bar of light in its middle. */
const seat = () => [make(box(3, 0.12, 0.6, 0, 0.45, 0.55), WOOD), make(box(3, 0.12, 0.6, 0, 0.45, -0.55), WOOD), make(box(2.8, 0.42, 1.1, 0, 0.21, 0), STONE), make(box(2.6, 1.1, 0.12, 0, 1.05, 0), DARK), make(box(2.4, 0.05, 0.16, 0, 1.62, 0), CYAN, 2.4), make(box(2.4, 0.05, 0.16, 0, 0.6, 0), PINK, 2.2)];
const deck = () => [make(box(9.2, 0.9, 5.2, 0, 0.45, 0), [0.1, 0.1, 0.115]), make(box(9.2, 0.08, 5.2, 0, 0.94, 0), [0.16, 0.11, 0.07])];
const sheet = () => [make(new SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(3.2, 1.3, 1.7).translate(-0.4, 0.98, -0.4), [0.1, 0.13, 0.15]), plate(1, 2.6, 1.2, 2.6, 0.98, 2.2, 0.05)];
function show(): BufferGeometry[] {
  const out: BufferGeometry[] = [], beam = (w: number, h: number, d: number, x: number, y: number, z: number) => out.push(make(box(w, h, d, x, y, z), ALU));
  for (const x of [-4.4, 4.4]) for (const z of [-2.3, 2.3]) beam(0.22, 4.8, 0.22, x, 3.3, z); for (const z of [-2.3, 2.3]) beam(9, 0.24, 0.24, 0, 5.7, z); for (const x of [-4.4, 4.4]) beam(0.24, 0.24, 4.8, x, 5.7, 0);
  for (let i = 0; i < 6; i++) out.push(make(new CylinderGeometry(0.1, 0.18, 0.34, 10).rotateX(0.5).translate(-3.4 + i * 1.36, 5.4, 2.2), DARK), make(new CylinderGeometry(0.16, 0.16, 0.03, 12).rotateX(0.5).translate(-3.4 + i * 1.36, 5.24, 2.12), i % 2 ? PINK : CYAN, 3));
  for (const x of [-3.7, 3.7]) { out.push(make(box(1, 2, 0.8, x, 1.98, 1.4), DARK)); for (const y of [1.5, 2.4]) out.push(make(new CylinderGeometry(0.34, 0.34, 0.04, 18).rotateX(Math.PI / 2).translate(x, y, 1.82), [0.12, 0.12, 0.14]), make(new TorusGeometry(0.36, 0.02, 4, 24).translate(x, y, 1.84), CYAN, 1.8)); }
  out.push(make(box(7.6, 3.6, 0.1, 0, 3.2, -2.2), [0.03, 0.02, 0.05]), plate(4, 3.2, 1.3, -2, 3.3, -2.12, 1.5));
  // a bear out of tubes, on its hind legs
  const line = [[0.5, 0], [0.55, 1.2], [0.35, 1.9], [0.95, 2.1], [1.25, 1.75], [1.45, 1.95], [1.1, 2.55], [0.6, 2.7], [0.75, 3.1], [0.6, 3.45], [0.35, 3.4], [0.05, 3.5], [-0.15, 3.35], [-0.3, 2.9], [-0.55, 2.2], [-0.7, 1.2], [-0.95, 0], [-0.35, 0], [-0.2, 0.8], [0.05, 0.8], [0.1, 0], [0.5, 0]] as const;
  for (let i = 1; i < line.length; i++) { const [ax, ay] = line[i - 1], [bx, by] = line[i], l = Math.hypot(bx - ax, by - ay); out.push(make(new CylinderGeometry(0.045, 0.045, l + 0.05, 6).rotateZ(-Math.atan2(bx - ax, by - ay)).translate(1.3 + (ax + bx) / 2, 1.35 + (ay + by) / 2, -2), i % 7 === 3 ? CYAN : PINK, 2.8)); }
  // microphone, drums
  out.push(make(rod(0.02, 1.5, 0, 0.98, 1.2), ALU), make(egg(0.06, 0.08, 0.06, 0, 2.5, 1.2), DARK), make(new CylinderGeometry(0.45, 0.45, 0.5, 18).rotateX(Math.PI / 2).translate(0.2, 1.45, -0.6), RED), ...[[-0.5, 0.2], [0.9, 0.15]].map(([x, z]) => make(new CylinderGeometry(0.25, 0.25, 0.25, 14).translate(x, 1.75, z - 0.6), WHITE)));
  return out;
}
const FORMS: Readonly<Record<SiteKind, (rng: Rng) => readonly (readonly [Cat, number, number, BufferGeometry[]])[]>> = {
  clock: () => [['platz', -1, 2, clock()], ['strom', 0.97, 2, crown()]],
  fountain: (r) => [['platz', -1, 2, fountain()], ['platz', -1, 0.4, silt(r)], ['platz', 0.4, 2, water()]],
  bed: (r) => [['platz', -1, 2, tub()], ['natur', -1, 0.3, dead(r)], ['natur', 0.3, 2, flowers(r)]],
  cafe: () => [['leute', -1, 0.35, stacked()], ['leute', 0.35, 2, table()]],
  market: (r) => [['platz', -1, 0.45, heap(r)], ['platz', 0.45, 2, hut()]],
  works: (r) => [['strom', -1, 0.12, heap(r)], ['strom', 0.12, 0.75, []], ['strom', 0.75, 2, seat()]],
  stage: () => [['platz', -1, 2, deck()], ['leute', -1, 0.4, sheet()], ['leute', 0.4, 2, show()]],
  cabinet: () => [['strom', -1, 2, [make(box(1.2, 1.5, 0.66, 0, 0.78, 0), [0.17, 0.2, 0.18], 0, M.metal), make(box(1.26, 0.08, 0.74, 0, 1.56, 0), DARK), make(box(0.02, 1.3, 0.02, 0, 0.8, 0.34), DARK), make(box(0.14, 0.05, 0.02, 0.3, 1.3, 0.34), [0.1, 1, 0.3], 2.4)]]],
  board: () => [['bahn', -1, 2, [make(rod(0.06, 2.6, 0, 0, 0), STEEL, 0, M.metal), make(box(1.5, 0.95, 0.1, 0, 2.15, 0), DARK)]], ['bahn', -1, 0.3, [plate(1, 1.4, 0.85, 0, 1.72, 0.06, 0.03)]], ['bahn', 0.3, 2, [plate(5, 1.4, 0.85, 0, 1.72, 0.06, 1.3)]]],
  speaker: () => [['klang', -1, 2, [make(rod(0.07, 4.2, 0, 0, 0), STEEL, 0, M.metal), ...[0, 2.1, 4.2].map((a) => make(new ConeGeometry(0.3, 0.6, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 4, 0.4).rotateY(a), ALU, 0, M.metal))]]],
  valve: () => [['platz', -1, 2, [make(rod(0.12, 0.7, 0, 0, 0), STEEL, 0, M.metal), make(new TorusGeometry(0.26, 0.035, 6, 20).rotateX(Math.PI / 2).translate(0, 0.78, 0), RED, 0.1)]]],
};
function things(): Thing[] {
  const rng = new Rng(1989), out: Thing[] = [], yards = (['light', 'mortar', 'store'] as const).values();
  for (const { kind, x, z, turn } of SITES) for (const [cat, from, to, parts] of FORMS[kind](rng)) out.push({ x, z, turn, cat, from, to, parts, ...(!parts.length && { yard: yards.next().value }) });
  // the way to the works of the clock stays open
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; out.push({ x: CLOCK.x + Math.sin(a) * 7, z: CLOCK.z + Math.cos(a) * 7, turn: a, cat: 'platz', from: -1, to: 0.3 + i * 0.03, parts: [], solid: [1.1, 0.12, 1.15], yard: i % 2 ? 'fence' : 'fenceDark' }); }
  out.push({ x: SCAFFOLD.x, z: SCAFFOLD.z, turn: 0, cat: 'haus', from: -1, to: 0.7, parts: [], yard: 'front' });
  return out;
}

const DROPS = 260, SPARKS = 900, ENDS = 24, COMETS = 2400;
/** What a district is given back: the World Clock, a fountain, flowers, cafés, a stage; and what lies there as long as nobody is in charge. */
export class Revival implements Layer {
  private readonly d = new Disposer();
  private readonly all = things();
  private readonly at = this.all.map(() => new Vector4());
  private readonly k = new Float32Array(this.all.length).fill(-1); private readonly stood = new Uint8Array(this.all.length); private front = 0;
  /** What only stands there for a while and is in somebody's way; all the rest is in places.ts. A new list whenever something has come or gone. */
  stands: readonly Solid[] = [];
  private readonly ground = new Map<string, Chunk>();
  private readonly turn = { value: 0 }; private readonly pour = { value: 0 }; private readonly far = { value: 120 }; private readonly ends = { value: Array.from({ length: ENDS }, () => new Vector4()) }; private readonly burst = { value: new Vector4(0, 0, 0, 1e3) };
  private readonly parts: (Mesh | Points)[];
  private near = false; private drawn = 0; private readonly works: RevivalWorks; private readonly fx: Wakening; private readonly yards = this.all.flatMap((t, i) => (t.yard ? [i] : []));

  constructor(s: Shared) {
    this.fx = new Wakening(s); this.works = new RevivalWorks(s, this.yards.map((i) => ({ x: this.all[i].x, z: this.all[i].z, turn: this.all[i].turn, kind: this.all[i].yard! })));
    const { d } = this, { uTime, uGlow, uHaze } = s.uniforms;
    const geometry = d.add(whole(this.all.flatMap(({ parts, turn }, i) => parts.map((g) => { const w = g.attributes.aWhat; for (let k = 0; k < w.count; k++) w.setY(k, i); return g.rotateY(turn); }))));
    const solid = new Mesh(geometry, d.add(new ShaderMaterial({
      uniforms: { ...fog(), uTime, uGlow, uHaze, uStill, uLife, uAt: { value: this.at }, uTurn: this.turn, uText: { value: canvasTexture(d, 2048, 512, picture) } }, fog: true, side: 2,
      vertexShader: /* glsl */`
        attribute vec2 aWhat, aMore; attribute vec3 color; uniform vec4 uAt[ ${this.all.length} ]; uniform float uTurn, uTime;
        varying vec3 vN, vC, vAt, vSpot, vP; varying vec2 vUv, vWhat; varying vec4 vOwn; ${LIFE_GLSL}
        #include <fog_pars_vertex>
        void main() {
          int i = int( aWhat.y + 0.5 ); vec4 at = uAt[ i ]; float a = aMore.y * uTurn, c = cos( a ), s = sin( a ), k = max( 0.0, at.w );
          vec3 p = vec3( position.x * c + position.z * s, position.y, position.z * c - position.x * s ), n = vec3( normal.x * c + normal.z * s, normal.y, normal.z * c - normal.x * s ); vP = p;
          p *= vec3( min( 1.0, k * 1.3 ), k, min( 1.0, k * 1.3 ) );
          vN = n; vC = color; vUv = uv; vOwn = vec4( aMore, lifeAt( at.xz ).a, 0.0 ); vAt = at.xyz + p; vSpot = ( modelMatrix * vec4( vAt, 1.0 ) ).xyz;
          // its lamps wake up with those around it, after a short flicker
          float on = woken( lifeAt( at.xz ).r, fract( aWhat.y * 0.618 ) ); vWhat = vec2( aWhat.x * on * ( on < 0.95 ? step( 0.4, fract( uTime * 7.0 + aWhat.y ) ) : 1.0 ), aWhat.x );
          vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = k > 0.0 ? projectionMatrix * mvPosition : vec4( 0.0, 0.0, 2.0, 1.0 );
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`${SOLID_FRAGMENT}
        uniform sampler2D uText;
        float dice( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
        float cloud( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); vec2 e = vec2( 0.0, 1.0 );
          return mix( mix( mix( dice( i ), dice( i + e.yxx ), f.x ), mix( dice( i + e.xyx ), dice( i + e.yyx ), f.x ), f.y ), mix( mix( dice( i + e.xxy ), dice( i + e.yxy ), f.x ), mix( dice( i + e.xyy ), dice( i + e.yyy ), f.x ), f.y ), f.z ); }
        void main() {
          vec3 n = normalize( vN ), c = vC; if ( ! gl_FrontFacing ) n = - n; int of = int( vOwn.x + 0.5 ); float glow = vWhat.x, wet = 0.25;
          if ( of == ${M.writing} ) c = texture2D( uText, vUv ).rgb;
          if ( of == ${M.metal} || of == ${M.writing} ) {
            // rust eats from the edges and lets go in patches
            float r = cloud( vP * 2.3 ) * 0.6 + cloud( vP * 7.0 ) * 0.3 + cloud( vP * 19.0 ) * 0.1, rust = 1.0 - smoothstep( 0.0, 0.16, vOwn.z * 1.2 - r * ( of == ${M.metal} ? 1.05 : 0.8 ) );
            c = mix( c, mix( vec3( 0.17, 0.065, 0.022 ), vec3( 0.06, 0.03, 0.02 ), cloud( vP * 11.0 ) ), rust * ( of == ${M.metal} ? 0.95 : 0.8 ) ); wet = mix( of == ${M.metal} ? 0.85 : 0.35, 0.05, rust );
          } else if ( of == ${M.water} ) { float l = length( vP.xz ), w = sin( l * 9.0 - uTime * 4.0 ) + sin( vP.x * 7.0 + uTime * 2.3 ) * sin( vP.z * 6.0 - uTime * 1.9 ); n = normalize( n + vec3( vP.x, 0.0, vP.z ) / max( l, 0.1 ) * w * 0.12 ); c *= 1.0 + 0.5 * w * 0.5; wet = 1.0; }
          gl_FragColor = vec4( lit( vWhat.y > 1.0 ? c * 0.12 : c, n, wet ) + c * glow, 1.0 );
          #include <fog_fragment>
        }`,
    })));
    solid.castShadow = false;
    const dots = (n: number, rng: Rng) => { const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = rng.next(); const g = d.add(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aOwn', new BufferAttribute(a, 4)); return g; };
    const light = { transparent: true, depthWrite: false, blending: AdditiveBlending } as const, fragmentShader = 'varying vec3 vC; void main() { float r = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( vC * max( 0.0, exp( - r * r * 4.0 ) - 0.02 ), 1.0 ); }', { x, z } = FOUNTAIN;
    const jets = new Points(dots(DROPS, new Rng(7)), d.add(new ShaderMaterial({ ...light, uniforms: { uTime, uPour: this.pour, uFoot: { value: this.at[this.all.findIndex((t) => t.x === x && t.z === z)] } }, fragmentShader, vertexShader: /* glsl */`
      attribute vec4 aOwn; uniform float uTime, uPour; uniform vec4 uFoot; varying vec3 vC;
      void main() {
        // one jet in the middle and a ring of them that falls inwards
        bool mid = aOwn.x < 0.35; float t = fract( uTime * 0.62 + aOwn.y ), a = floor( aOwn.z * 12.0 ) / 12.0 * 6.2832 + ( aOwn.w - 0.5 ) * 0.1, s = t * 1.5; vec3 p;
        if ( mid ) { float v = 5.2 * uPour; p = vec3( cos( aOwn.z * 6.28 ) * s * 0.55, 3.9 + v * s - 4.9 * s * s, sin( aOwn.z * 6.28 ) * s * 0.55 ); }
        else { float v = 5.6 * uPour, r = 5.4 - 2.1 * s; p = vec3( cos( a ) * r, 0.5 + v * s - 4.9 * s * s, sin( a ) * r ); }
        vec4 mv = modelViewMatrix * vec4( uFoot.xyz + p, 1.0 ); gl_Position = projectionMatrix * mv; gl_PointSize = clamp( 70.0 / - mv.z, 1.5, 14.0 );
        vC = mix( vec3( 0.12, 0.42, 0.62 ), vec3( 0.5, 0.2, 0.6 ), aOwn.w * 0.5 ) * uPour * step( 0.45, p.y ) * ( 0.6 + 0.5 * aOwn.y ) * ( 1.0 - smoothstep( 20.0, 90.0, - mv.z ) );
      }` })));
    const sparks = new Points(dots(SPARKS, new Rng(11)), d.add(new ShaderMaterial({ ...light, uniforms: { uFrom: this.burst, uFar: this.far }, fragmentShader, vertexShader: /* glsl */`
      attribute vec4 aOwn; uniform vec4 uFrom; uniform float uFar; varying vec3 vC;
      void main() {
        // they rise where the change has just come by
        float r = min( 3.0, uFar * 0.2 ) + sqrt( aOwn.x ) * uFar, a = aOwn.y * 6.2832, high = uFar < 10.0 ? 0.35 : 1.0, t = ( uFrom.w - r / 34.0 - aOwn.w * 0.5 ) / ( 1.6 + 1.8 * aOwn.z );
        vec3 p = uFrom.xyz + vec3( cos( a + t * 0.4 ) * r, 0.2 + t * ( 3.0 + 9.0 * aOwn.z ) * high, sin( a + t * 0.4 ) * r ); bool there = t > 0.0 && t < 1.0;
        vec4 mv = modelViewMatrix * vec4( p, 1.0 ); gl_Position = there ? projectionMatrix * mv : vec4( 0.0, 0.0, 2.0, 1.0 ); gl_PointSize = clamp( 170.0 / - mv.z, 2.0, 22.0 ) * ( 0.4 + 0.6 * high ) * step( aOwn.x, high * high + 0.1 );
        vC = ( aOwn.w < 0.6 ? vec3( 1.6, 0.85, 0.22 ) : aOwn.w < 0.85 ? vec3( 0.15, 1.1, 1.5 ) : vec3( 1.5, 0.2, 0.8 ) ) * sin( clamp( t, 0.0, 1.0 ) * 3.1416 );
      }` })));
    const comets = new Points(dots(COMETS, new Rng(13)), d.add(new ShaderMaterial({ ...light, uniforms: { uWake, uFrom: this.burst, uEnds: this.ends }, fragmentShader, vertexShader: /* glsl */`
      attribute vec4 aOwn; uniform vec4 uWake, uFrom, uEnds[ ${ENDS} ]; varying vec3 vC;
      void main() {
        // light runs from the repaired place to every lamp around it, up its pole, and is there when the lamp wakes up
        float n = floor( aOwn.x * ${ENDS}.0 ), turn = floor( aOwn.y * 3.0 ), tail = aOwn.z * aOwn.z; vec4 to = uEnds[ int( n ) ]; vec2 way = to.xz - uFrom.xz; float l = max( 0.1, length( way ) ), s = ( uWake.z - turn * 2.2 ) * ${PACE.toFixed(1)} - tail * 5.0, k = clamp( s / l, 0.0, 1.0 );
        vec3 p = vec3( mix( uFrom.xz, to.xz, k ), 0.0 ).xzy; p.xz += vec2( - way.y, way.x ) / l * sin( k * 3.1416 ) * l * 0.16 * sin( n * 2.4 + turn ); p.y = mix( uFrom.y, to.y, k ) + 0.25 + clamp( s - l, 0.0, to.w ); p += ( fract( aOwn.yzw * 37.0 ) - 0.5 ) * 0.22 * tail;
        bool there = uWake.w > 0.0 && to.w > 0.0 && s > 0.0 && s < l + to.w; vec4 mv = modelViewMatrix * vec4( p, 1.0 ); gl_Position = there ? projectionMatrix * mv : vec4( 0.0, 0.0, 2.0, 1.0 );
        gl_PointSize = clamp( mix( 190.0, 60.0, tail ) / - mv.z, 1.5, 26.0 ); vC = ( mod( n + turn, 3.0 ) < 1.0 ? vec3( 0.15, 1.0, 1.5 ) : vec3( 1.7, 0.85, 0.22 ) ) * ( 1.0 - tail ) * ( 1.0 - tail );
      }` })));
    this.parts = [solid, jets, sparks, comets]; for (const p of this.parts) { p.frustumCulled = false; p.visible = false; p.matrixAutoUpdate = false; s.world.add(p); } jets.renderOrder = sparks.renderOrder = comets.renderOrder = 12;
  }
  /** Light rises around the heart of a district and runs outwards with the change, or stays around one place that somebody has repaired. */
  celebrate(id: string, at?: { x: number; z: number }): void { const p = at ?? DISTRICTS.find((e) => e.id === id)?.heart; if (p) { this.burst.value.set(p.x, this.high(p.x, p.z), p.z, 0); this.far.value = at ? 3.5 : 120; if (at) this.lamps(at, uWake.value.w); } }
  private foot({ x, z }: { x: number; z: number }): Vector3 { return new Vector3(x, this.high(x, z), z); }
  /** Something is repaired there, and it looks like the part it belongs to; `power` is more than 1 in a chain. */
  wake(at: { x: number; z: number }, cat: Cat, power: number): void { this.fx.burst(this.foot(at), cat, power); }
  /** A light runs ahead from there to what is to be done next. */
  lead(from: { x: number; z: number } | null, to?: { x: number; z: number }): void { if (from && to) this.fx.lead(this.foot(from), this.foot(to)); else this.fx.lead(null); }
  /** Beams over the heart of a district. */
  shine(id: string, seconds: number, all: boolean): void { const p = DISTRICTS.find((e) => e.id === id)?.heart; if (p) this.fx.shine(this.foot(p), seconds, all); }
  /** What stays over the heart of a district that has been brought back so many times. */
  keep(id: string, rounds: number): void { const p = DISTRICTS.find((e) => e.id === id)?.heart; if (p) this.fx.keep(this.foot(p), rounds); }
  /** Nothing of all that is in the picture of a film. */
  hide(on: boolean): void { this.fx.hidden = on; }
  quality(s: Shared): void { this.fx.quality(s); }
  /** Up to where the light runs from there: the lamps within so many metres, the nearest first. */
  private lamps(at: { x: number; z: number }, far: number): void {
    const all = [...this.ground.values()].flatMap(({ cx, cz, city }) => { const l = city?.a.lamps ?? [], out: Vector4[] = []; for (let i = 0; i < l.length; i += 6) out.push(new Vector4(cx * CHUNK + l[i] / 100, l[i + 1] / 100, cz * CHUNK + l[i + 2] / 100, l[i + 4] ? HEAD.whip : HEAD.lantern)); return out; });
    const away = (v: Vector4) => Math.hypot(v.x - at.x, v.z - at.z), near = all.filter((v) => away(v) < far).sort((a, b) => away(a) - away(b)); this.ends.value.forEach((v, i) => { if (near[i]) v.copy(near[i]); else v.set(0, 0, 0, 0); });
  }
  private high(x: number, z: number): number { const c = this.ground.get(`${chunkOf(x)},${chunkOf(z)}`); if (!c) return 0; const i = Math.round(((z - c.cz * CHUNK) / CHUNK) * CELLS), j = Math.round(((x - c.cx * CHUNK) / CHUNK) * CELLS); return c.heights[i * (CELLS + 1) + j]; }

  add(c: Chunk) {
    if (!DISTRICTS.some((e) => Math.hypot(e.x - Math.max(c.cx * CHUNK, Math.min(e.x, (c.cx + 1) * CHUNK)), e.z - Math.max(c.cz * CHUNK, Math.min(e.z, (c.cz + 1) * CHUNK))) < e.r)) return;
    this.ground.set(`${c.cx},${c.cz}`, c); this.all.forEach((t, i) => { if (chunkOf(t.x) === c.cx && chunkOf(t.z) === c.cz) this.at[i].set(t.x, this.high(t.x, t.z), t.z, 0); });
    this.k.fill(-1);
  }
  remove(key: string) { this.ground.delete(key); this.near = this.ground.size > 0; }
  update({ dt, x, z }: Frame) {
    this.near = this.ground.size > 0 && Math.hypot(x - CLOCK.x, z - CLOCK.z) < 420; for (const p of this.parts) p.visible = this.near || this.drawn < 3;
    // the first pictures have all of it, so that nothing has to be compiled in the moment in which the light goes on
    const first = this.drawn < 3; if (first) this.drawn++; if (!this.near && !first) this.fx.off(); else this.fx.update(dt, first); if (!this.near) { this.works.update(dt, false, []); return; }
    const calm = uStill.value ? 0.3 : 1; this.turn.value += dt * calm * life.at(CLOCK.x, CLOCK.z, 'klang') ** 0.5;
    const wet = life.at(FOUNTAIN.x, FOUNTAIN.z, 'platz') > 0.4 ? 1 : 0; this.pour.value += Math.max(-dt, Math.min(dt * 0.4, wet - this.pour.value)); this.burst.value.w += dt; this.parts[1].visible = first || this.pour.value > 0.01; this.parts[2].visible = first || this.burst.value.w < 9; this.parts[3].visible = first || uWake.value.w > 0;
    this.all.forEach((t, i) => {
      const n = life.at(t.x, t.z, t.cat), want = n >= t.from && n < t.to ? 1 : 0, unset = this.k[i] < 0;
      this.k[i] = unset ? want : Math.max(0, Math.min(1, this.k[i] + Math.sign(want - this.k[i]) * dt * (want ? 0.8 : 1.6) * (t.yard === 'front' ? 0.25 : 1)));
      // it springs up a little further than it stays
      const k = this.k[i]; this.at[i].w = want ? 1 - (1 - k) ** 3 * Math.cos(k * 5) : k * k;
    });
    this.works.update(dt, true, this.yards.map((i) => this.at[i])); const { works: { there, poles } } = this; let other = poles.length !== this.front; this.front = poles.length;
    this.all.forEach((t, i) => { const now = Number(there && !!t.solid && this.k[i] >= 0.5); if (now !== this.stood[i]) { this.stood[i] = now; other = true; } });
    if (other) this.stands = [...poles, ...this.all.flatMap(({ x: a, z: b, turn, solid }, i): Solid[] => {
      if (!solid || !this.stood[i]) return []; const [w, d, h] = solid, s = Math.sin(turn), c = Math.cos(turn), { y } = this.at[i];
      return [{ ring: [[-w, -d], [w, -d], [w, d], [-w, d]].flatMap(([u, v]) => [a + c * u + s * v, b - s * u + c * v]), base: y - 1, top: y + h }];
    })];
  }
  solids(x: number, z: number): Solid[] { return this.near ? this.stands.filter(({ ring }) => Math.hypot(ring[0] - x, ring[1] - z) < 13) : []; }
  dispose() { this.works.dispose(); this.fx.dispose(); for (const p of this.parts) p.removeFromParent(); this.d.dispose(); }
}
