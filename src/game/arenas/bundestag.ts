import {
  AdditiveBlending, BoxGeometry, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, ExtrudeGeometry, FogExp2, Group, HemisphereLight, LatheGeometry, type Material, Mesh, PlaneGeometry, PointLight, RingGeometry, ShaderMaterial, Shape, SphereGeometry, TorusGeometry, Vector2,
} from 'three';
import { makeReflective } from '@/game/rendering/PlanarReflection';
import { Rng } from '@/utils/random';
import { ambient, bakeEnvironment, Builder, canvasTexture, card, crowd, Disposer, glow, glowing, haze, instances, plain, surface, uplight } from './kit';
import { arcBox, armchair, Assembly, calmSpecular, drapedFlag, horn, ledScreen, lightShafts, microphone, polar, slab, upholstery } from './kitInterior';
import type { ArenaFactory, ArenaInstance } from './types';
import { tr } from '@/i18n';

/** All rows, benches and walls of the hall are concentric around this point in front of the fighters. */
const CZ = 1;
const WALL = 20.4;

/**
 * The house bird: an original caricature. Overfed, tired, tie askew, briefcase in one wing and a coffee in
 * the other, standing on a pile of files. It is deliberately not the official emblem of the parliament.
 */
function bird(alu: Material, dark: Material, tint: Material, paper: Material): Assembly {
  const a = new Assembly();
  const petal = (x: number, y: number, z: number, len: number, w: number, deg: number, m = alu) => a.add(m, new SphereGeometry(1, 10, 9).scale(w / 2, len / 2, 0.15).translate(0, -len / 2, 0), { x, y, z, rz: (deg * Math.PI) / 180 });
  // body, head and chest feathers
  a.ball(alu, 1, { y: -0.35 }, [1.85, 2.15, 0.75], 28).ball(alu, 1, { y: -0.85, z: 0.12 }, [1.58, 1.5, 0.86], 26).ball(alu, 1, { x: 0.16, y: 2.12, z: 0.3 }, [0.98, 0.84, 0.62], 22);
  for (let r = 0; r < 5; r++) for (let i = -3; i <= 3; i++) {
    const x = (i + (r % 2 ? 0.5 : 0)) * 0.47, y = 0.45 - r * 0.52, k = 1 - (x / 1.62) ** 2 - ((y + 0.75) / 1.72) ** 2;
    if (k > 0.05) a.add(alu, new SphereGeometry(1, 9, 7).scale(0.25, 0.34, 0.09), { x, y, z: 0.14 + 0.83 * Math.sqrt(k), rx: 0.35 - (y + 0.75) * -0.28, ry: x * 0.42 });
  }
  for (let i = -3; i <= 3; i++) petal(0.1 + i * 0.34, 1.72 - Math.abs(i) * 0.1, 0.42 - Math.abs(i) * 0.07, 0.95, 0.46, i * 17);
  for (const [i, deg] of [150, 172, 198].entries()) petal(-0.16 + i * 0.2, 2.78, 0.22, 0.62 - i * 0.08, 0.24, deg);
  // limp wings
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) petal(s * (1.42 + i * 0.36), 1.12 - i * 0.12, -0.08 + i * 0.03, 3.1 - i * 0.24, 0.66, s * (3 + i * 5.5));
    for (let i = 0; i < 5; i++) petal(s * (1.3 + i * 0.36), 1.32 - i * 0.1, 0.12 + i * 0.02, 1.55 - i * 0.08, 0.6, s * (6 + i * 6));
    a.ball(alu, 1, { x: s * 1.95, y: 1.02, z: 0.02 }, [0.92, 0.5, 0.36], 16);
  }
  // face: heavy lids, bags under the eyes, worried brows
  a.add(alu, horn([[0.8, 2.12, 0.5], [1.36, 2.06, 0.62], [1.72, 1.78, 0.6], [1.66, 1.42, 0.54]], [0.36, 0.27, 0.15, 0.02], 12, 10)).add(alu, horn([[0.78, 1.84, 0.5], [1.18, 1.68, 0.56], [1.36, 1.56, 0.54]], [0.22, 0.13, 0.03], 7, 8));
  for (const [x, z] of [[-0.2, 0.86], [0.5, 0.86]]) {
    a.ball(dark, 0.19, { x, y: 2.28, z }, [1, 1, 0.7], 14);
    a.add(alu, new SphereGeometry(0.235, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(1, 1, 0.8), { x, y: 2.27, z, rx: 0.42 });
    for (const k of [0, 1]) a.add(alu, new TorusGeometry(0.2 + k * 0.085, 0.032, 6, 12, Math.PI * 0.8).rotateZ(Math.PI * 1.1), { x, y: 2.22, z: z - 0.03 - k * 0.04 });
  }
  a.add(alu, horn([[-0.55, 2.5, 0.72], [-0.24, 2.66, 0.86], [0.04, 2.74, 0.84]], [0.05, 0.075, 0.04], 6, 6)).add(alu, horn([[0.3, 2.74, 0.84], [0.58, 2.66, 0.84], [0.86, 2.48, 0.7]], [0.04, 0.075, 0.05], 6, 6));
  // tie
  const tie = new Shape([[-0.11, 0], [0.11, 0], [0.27, -1.75], [0, -2.1], [-0.27, -1.75]].map(([x, y]) => new Vector2(x, y)));
  a.add(tint, new ExtrudeGeometry(tie, { depth: 0.07, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }), { x: 0.06, y: 1.02, z: 0.8, rx: -0.13, rz: 0.1 }).add(tint, slab(0.34, 0.26, 0.12, 0.07, 0.03), { x: 0.05, y: 1.12, z: 0.74, rz: 0.12 });
  // briefcase, coffee, pile of files, feet
  a.add(tint, slab(1.75, 1.18, 0.36, 0.13, 0.05), { x: -2.85, y: -2.55, z: 0.0, rz: 0.07 }).add(alu, new TorusGeometry(0.27, 0.055, 8, 14, Math.PI), { x: -2.9, y: -1.92, z: 0.2, rz: 0.07 });
  for (const x of [-3.3, -2.48]) a.box(alu, 0.17, 0.24, 0.1, { x, y: -2.5, z: 0.4 });
  a.add(paper, slab(0.5, 0.5, 0.02, 0.01, 0), { x: -2.4, y: -1.95, z: 0.1, rz: -0.2 });
  a.add(alu, new CylinderGeometry(0.42, 0.33, 0.82, 18, 1), { x: 2.92, y: -2.1, z: 0.3 }).add(alu, new TorusGeometry(0.22, 0.055, 7, 14), { x: 3.38, y: -2.08, z: 0.3 }).add(dark, new CylinderGeometry(0.37, 0.37, 0.02, 16), { x: 2.92, y: -1.695, z: 0.3 });
  for (const [k, w, y, r] of [[0, 3.5, -3.72, 0.02], [1, 3.15, -3.42, -0.03], [2, 3.35, -3.12, 0.015]] as const) a.add(k === 1 ? tint : alu, slab(w, 0.24, 0.9, 0.05, 0.02), { x: k * 0.08 - 0.05, y, z: -0.35, rz: r }).add(paper, slab(w - 0.2, 0.15, 0.94, 0.02, 0), { x: k * 0.08 - 0.02, y, z: -0.33, rz: r });
  for (const s of [-1, 1]) for (const k of [-1, 0, 1]) a.add(alu, horn([[s * 0.66, -2.45, 0.35], [s * 0.66 + k * 0.2, -2.72, 0.62], [s * 0.66 + k * 0.32, -2.96, 0.74]], [0.16, 0.13, 0.03], 5, 7));
  return a;
}

export const create: ArenaFactory = async ({ renderer, q, reflection }) => {
  const d = new Disposer(), root = new Group(), rng = new Rng(31);
  const [noise, sky, floorMat, concrete, wood] = await Promise.all([
    d.env('noise', { srgb: false }), d.env('sky_day'),
    surface(d, 'marble', { tile: 3.2, rough: true, color: '#3b404c' }),
    surface(d, 'concrete', { tile: 5, normal: q.detail, color: '#9b9fa8', roughness: 0.86 }),
    surface(d, 'wood', { tile: 2.4, normal: q.detail, color: '#b9aea6', roughness: 0.5 }),
  ]);
  uplight(concrete, '#b9c6ea', 0.3, 1.5, 7, 0.35);
  const TC = 5, TW = 2.4; // metres per texture tile; curved parts bring their own UVs
  delete concrete.userData.tile; delete wood.userData.tile;
  const fabric = plain(d, { color: '#5a5fcf', roughness: 0.7, map: upholstery(d) }), steel = plain(d, { color: '#8d96a6', roughness: 0.34, metalness: 0.85 }), dark = plain(d, { color: '#171b26', roughness: 0.5, metalness: 0.35 });
  const step = plain(d, { color: '#3a3f4d', roughness: 0.75 }), desk = plain(d, { color: '#c3cad8', roughness: 0.38 }), alu = plain(d, { color: '#b4bbc8', roughness: 0.36, metalness: 0.82 });
  const line = glowing(d, '#a9c2ff', 1.7), warm = glowing(d, '#ffc98a', 2.2), slot = glowing(d, '#bcd0ff', 1.15);

  // ---------------------------------------------------------------- floor
  makeReflective(floorMat, reflection, 0.95, 0.012);
  calmSpecular(floorMat, 0.3, !reflection ? 0.3 : q.reflectWorld ? 1 : 0.45);
  const ground = new Mesh(d.add(new PlaneGeometry(46, 46).rotateX(-Math.PI / 2)), floorMat);
  { const uv = ground.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 14.4, uv.getY(i) * 14.4); }
  ground.receiveShadow = true;
  root.add(ground);
  const b = new Builder(d);
  // inlaid ring that marks the well of the house
  b.add(steel, new RingGeometry(6.92, 7.0, 96).rotateX(-Math.PI / 2), { y: 0.004, z: CZ });

  // ---------------------------------------------------------------- rows of seats in a semicircle
  const rows = q.density > 0.5 ? 6 : 5, far = q.density > 0.5 ? 108 : 78, R0 = 9.2, GAP = 1.32;
  type Seat = { x: number; y: number; z: number; ry: number; s: number };
  const seats: [Seat[], Seat[]] = [[], []]; // front rows, rear rows
  for (let i = 0; i < rows; i++) {
    const r = R0 + i * GAP, y = 0.12 + i * 0.34;
    for (const s of [-1, 1]) {
      for (const [a0, a1] of [[23.5, 52], [57, far]]) {
        b.add(step, arcBox(r - 0.66, i === rows - 1 ? 17 : r + GAP - 0.62, 0, y, s * a0, s * a1, { cz: CZ }));
        b.add(line, arcBox(r - 0.672, r - 0.655, y - 0.05, y - 0.025, s * a0, s * a1, { cz: CZ }));
        // slim desks; the benches at the front get closed fronts
        b.add(desk, arcBox(r - 0.6, r - 0.28, y + 0.67, y + 0.71, s * (a0 + 0.8), s * (a1 - 0.8), { cz: CZ, bottom: true }));
        if (i < 2) b.add(wood, arcBox(r - 0.55, r - 0.52, y + 0.12, y + 0.67, s * (a0 + 0.8), s * (a1 - 0.8), { cz: CZ, tile: TW }));
        const pitch = (0.74 / r) * (180 / Math.PI), n = Math.floor((a1 - a0 - 2) / pitch), off = (a1 - a0 - (n - 1) * pitch) / 2;
        for (let k = 0; k < n; k++) seats[i < 3 ? 0 : 1].push({ ...polar(r + 0.18, s * (a0 + off + k * pitch), CZ), y, s: 1 });
      }
    }
  }
  const chair = armchair(fabric, steel), rear = armchair(fabric, steel, 0.66, false), shade = (_: number, c: Color) => { c.setScalar(0.82 + rng.next() * 0.24); };
  chair.instanced(d, root, seats[0], shade);
  const rearSeats = rear.instanced(d, root, seats[1], shade);

  // ---------------------------------------------------------------- presidium, stenographers, lectern
  b.add(step, arcBox(9.3, 14.2, 0, 0.18, -21, 21, { cz: CZ })).add(step, arcBox(9.65, 14.2, 0.18, 0.36, -20.4, 20.4, { cz: CZ })).add(step, arcBox(10, 14.2, 0.36, 0.56, -19.8, 19.8, { cz: CZ }));
  for (const [r, y] of [[9.3, 0.18], [9.65, 0.36], [10, 0.56]]) b.add(line, arcBox(r - 0.012, r + 0.006, y - 0.045, y - 0.02, -19.6, 19.6, { cz: CZ }));
  b.add(wood, arcBox(10.5, 10.62, 0.56, 1.62, -15, 15, { cz: CZ, tile: TW, seg: 16 })).add(desk, arcBox(10.4, 11.25, 1.62, 1.69, -15.4, 15.4, { cz: CZ, seg: 16, bottom: true })).add(steel, arcBox(10.47, 10.51, 0.86, 0.9, -15, 15, { cz: CZ, seg: 16 })).add(warm, arcBox(10.482, 10.5, 1.55, 1.575, -14.6, 14.6, { cz: CZ, seg: 16 }));
  for (const s of [-1, 1]) b.add(wood, arcBox(10.5, 11.2, 0.56, 1.62, s * 14.7, s * 15.2, { cz: CZ, tile: TW, seg: 1 }));
  b.add(dark, arcBox(8.35, 8.4, 0, 0.72, -10, 10, { cz: CZ, seg: 8 })).add(desk, arcBox(8.3, 8.95, 0.72, 0.76, -10.4, 10.4, { cz: CZ, seg: 8, bottom: true }));
  const high = armchair(fabric, steel, 1.12);
  high.stamp(b, { ...polar(11.75, -8, CZ), y: 0.56 }, { ...polar(11.75, 0, CZ), y: 0.62, s: 1.14 }, { ...polar(11.75, 8, CZ), y: 0.56 });
  const low = armchair(fabric, steel, 0.5);
  low.stamp(b, { ...polar(9.02, -5, CZ) }, { ...polar(9.02, 5, CZ) });
  const mics = new Assembly();
  for (const a of [-8, 0, 8]) { const p = polar(10.62, a, CZ); microphone(mics, steel, dark, { x: p.x, y: 1.69, z: p.z, len: 0.34, lean: 0.24 }); b.box(warm, 0.05, 0.012, 0.05, { x: p.x + 0.2, y: 1.69, z: p.z }); }
  const lectern = new Assembly();
  lectern.add(wood, arcBox(1.05, 1.1, 0, 1.02, -38, 38, { cz: 0.72, tile: TW, seg: 12 })).add(desk, arcBox(0.62, 1.16, 1.02, 1.07, -42, 42, { cz: 0.72, seg: 12, bottom: true })).add(steel, arcBox(1.1, 1.115, 0.9, 0.93, -38, 38, { cz: 0.72, seg: 12 })).add(line, arcBox(1.1, 1.112, 0.05, 0.075, -37, 37, { cz: 0.72, seg: 12 }));
  lectern.box(dark, 0.5, 0.025, 0.36, { y: 1.09, z: -0.12, rx: -0.12 });
  // the arc above opens towards -z; turn it so that its closed front faces the fighters
  mics.stamp(b, {});
  // a part of its own with a name: the story begins with its having gone
  const place = new Builder(d), pult = new Group(), itsMics = new Assembly();
  lectern.stamp(place, { ry: Math.PI });
  for (const x of [-0.13, 0.13]) microphone(itsMics, steel, dark, { x, y: 1.07, z: 0.23, len: 0.33, lean: 0.27, side: -x * 0.4, r: 0.024 });
  itsMics.stamp(place, {}); place.box(glowing(d, '#ff4a3c', 2.4), 0.09, 0.03, 0.03, { x: 0.36, y: 1.075, z: 0.33 }).build(pult);
  pult.name = 'lectern'; pult.position.z = -6.35; root.add(pult);

  // ---------------------------------------------------------------- walls: concrete, glass, galleries
  const pane = canvasTexture(d, 64, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f4f7ff'); g.addColorStop(0.5, '#d3def4'); g.addColorStop(0.78, '#94a5c8'); g.addColorStop(1, '#56678c');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  const glassWall = glowing(d, '#dbe4ff', 0.62, pane), glassSide = glowing(d, '#cfdcff', 0.5, pane);
  b.add(glassWall, arcBox(WALL, WALL + 0.1, 3.1, 14.6, -24, 24, { cz: CZ, seg: 24 }));
  b.add(concrete, arcBox(WALL - 0.35, WALL + 0.4, 0, 3.1, -26, 26, { cz: CZ, tile: TC, seg: 20 }));
  for (let i = -8; i <= 8; i++) { const p = polar(WALL - 0.08, i * 3, CZ); b.box(dark, 0.1, 11.5, 0.22, { x: p.x, y: 3.1, z: p.z, ry: p.ry }); }
  for (const y of [3.1, 6.1, 9.1, 12.1, 14.6]) b.add(dark, arcBox(WALL - 0.16, WALL, y - 0.05, y + 0.07, -24, 24, { cz: CZ, seg: 24, bottom: true }));
  for (const s of [-1, 1]) {
    b.add(concrete, arcBox(WALL - 1.1, WALL + 0.4, 0, 15.6, s * 24, s * 29, { cz: CZ, tile: TC, seg: 2 }));
    b.add(concrete, arcBox(WALL - 0.2, WALL + 0.3, 0, 5.2, s * 29, s * 122, { cz: CZ, tile: TC, seg: 24 }));
    for (let a = 31; a < 120; a += 6) {
      b.add(concrete, arcBox(WALL - 0.55, WALL + 0.3, 5.2, 15.6, s * a, s * (a + 2.4), { cz: CZ, seg: 1, tile: TC })).add(glassSide, arcBox(WALL - 0.02, WALL + 0.1, 5.2, 14.4, s * (a + 2.4), s * (a + 6), { cz: CZ, seg: 1 }));
      b.add(slot, arcBox(WALL - 0.225, WALL - 0.205, 0.4, 3.3, s * (a + 0.9), s * (a + 1.06), { cz: CZ, seg: 1 }));
    }
    b.add(concrete, arcBox(WALL - 0.5, WALL + 0.3, 14.4, 15.6, s * 29, s * 122, { cz: CZ, tile: TC, seg: 24, bottom: true }));
    // visitors' gallery
    b.add(concrete, arcBox(16.3, WALL, 3.75, 4.05, s * 30, s * 118, { cz: CZ, tile: TC, seg: 24, bottom: true })).add(concrete, arcBox(16.2, 16.42, 3.6, 4.6, s * 30, s * 118, { cz: CZ, tile: TC, seg: 24, bottom: true }));
    b.add(line, arcBox(16.18, 16.2, 3.66, 3.7, s * 30.4, s * 117.6, { cz: CZ, seg: 24 })).add(steel, arcBox(16.28, 16.33, 5.02, 5.07, s * 30, s * 118, { cz: CZ, seg: 24, bottom: true })).add(step, arcBox(18, WALL - 0.2, 4.05, 4.42, s * 30, s * 118, { cz: CZ, seg: 24 }));
    for (let a = 32; a < 118; a += 5) { const p = polar(16.3, s * a, CZ); b.cyl(steel, 0.018, 0.018, 0.45, 6, { x: p.x, y: 4.6, z: p.z }); }
  }
  b.add(dark, arcBox(WALL, WALL + 0.4, 0, 15.6, 122, 238, { cz: CZ, seg: 24 }));

  // ---------------------------------------------------------------- ceiling with the light well
  const roof = plain(d, { color: '#2a3040', roughness: 0.9 });
  b.add(roof, new RingGeometry(6.4, 25, 48).rotateX(Math.PI / 2), { y: 15.5, z: -4 });
  for (const r of [7.4, 9.4, 11.8, 14.6]) b.add(slot, new RingGeometry(r, r + 0.09, 64).rotateX(Math.PI / 2), { y: 15.46, z: -4 });
  b.add(steel, new CylinderGeometry(6.4, 6.4, 1.2, 48, 1, true).scale(-1, 1, 1), { y: 16, z: -4 });
  b.add(plain(d, { color: '#dfe8ff', roughness: 0.12, metalness: 1, flatShading: true }), new LatheGeometry([[0.5, 0], [0.9, 1.4], [1.9, 3.6], [3.4, 6]].map(([x, y]) => new Vector2(x, y)), 24), { y: 11.4, z: -4 });
  b.build(root);
  const well = new Mesh(d.add(new SphereGeometry(6.4, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2)), d.add(new ShaderMaterial({
    side: DoubleSide, uniforms: { tSky: { value: sky } }, vertexShader: 'varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `varying vec2 vUv; varying vec3 vP; uniform sampler2D tSky; float line( float x, float w ){ float f = abs( fract( x - 0.5 ) - 0.5 ); float a = fwidth( x ) + 1e-4; return 1.0 - smoothstep( w, w + a, f ); }
      void main(){ vec3 c = texture2D( tSky, vec2( vUv.x, 0.12 + 0.3 * vUv.y ) ).rgb * vec3( 1.5, 1.7, 2.1 ); c = mix( c, vec3( 0.05, 0.06, 0.08 ), max( line( vUv.x * 24.0, 0.04 ), line( vUv.y * 9.0, 0.05 ) ) ); gl_FragColor = vec4( c, 1.0 ); }`,
  })));
  well.position.set(0, 16.4, -4);
  root.add(well);

  // ---------------------------------------------------------------- the bird, displays, flags
  const pupils = plain(d, { color: '#11141c', roughness: 0.25 }), blue = plain(d, { color: '#5e66b8', roughness: 0.4, metalness: 0.45 }), paper = plain(d, { color: '#e9e6dc', roughness: 0.8 });
  const eagle = bird(alu, pupils, blue, paper), e = new Builder(d);
  eagle.stamp(e, { x: 0, y: 5.95, z: CZ - WALL + 1.2, s: 0.63 });
  for (const x of [-1.15, 1.15]) e.cyl(steel, 0.016, 0.016, 9, 5, { x, y: 6.6, z: CZ - WALL + 1.2 });
  e.build(root);
  root.add(glow(d, '#c4d6ff', 13, 0.22, [0, 6.3, CZ - WALL + 0.5]));

  const board = (title: string, lines: string[], accent: string) => canvasTexture(d, 768, 432, (c, w, h) => {
    c.fillStyle = '#0a1020'; c.fillRect(0, 0, w, h); c.fillStyle = accent; c.fillRect(0, 0, w, 92);
    c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.font = '700 54px "Arial Narrow", Arial, sans-serif'; c.fillText(tr(title), 34, 50);
    for (const [i, l] of lines.entries()) { const [big, text] = l.startsWith('#') ? [true, l.slice(1)] : [false, l]; c.font = big ? '700 150px "Arial Narrow", Arial, sans-serif' : '500 45px "Arial Narrow", Arial, sans-serif'; c.fillStyle = big ? '#ffb84a' : '#cfdcff'; c.fillText(tr(text), 34, big ? 212 : (lines[0].startsWith('#') ? 270 : 156) + i * 68); }
  });
  const screens = [
    { x: -6.55, map: board('REDEZEIT', ['#00:00', 'abgelaufen – bitte fortfahren'], '#39418f') },
    { x: 6.55, map: board('TAGESORDNUNG', ['TOP 1   Grundsatzstreit', 'TOP 2   Kampfabstimmung', 'TOP 3   vertagt', 'TOP 4   Kantine'], '#39418f') },
  ].map(({ x, map }) => { const s = ledScreen(d, map, 2.9, 1.63, { power: 1.15 }); s.mesh.position.set(x, 5.3, CZ - Math.sqrt(15.4 ** 2 - x * x)); s.mesh.lookAt(x * 0.2, 3.2, 6); root.add(s.mesh); return s; });
  const frames = new Builder(d);
  for (const s of screens) { const p = s.mesh.position, k = new Mesh(d.add(new BoxGeometry(3.04, 1.77, 0.12)), dark); k.position.copy(p); k.quaternion.copy(s.mesh.quaternion); k.translateZ(-0.075); root.add(k); frames.cyl(steel, 0.02, 0.02, 9, 5, { x: p.x - 1.2, y: 6.2, z: p.z }).cyl(steel, 0.02, 0.02, 9, 5, { x: p.x + 1.2, y: 6.2, z: p.z }); }
  root.add(drapedFlag(d, frames, steel, alu, 'de', { ...polar(12.6, -17.2, CZ), y: 0.56, ry: 0.2 }, 2.9), drapedFlag(d, frames, steel, alu, 'eu', { ...polar(12.6, 15.6, CZ), y: 0.56, ry: 0.1 }, 2.9));
  frames.build(root);

  // ---------------------------------------------------------------- people, paper, air
  const spots: { x: number; y: number; z: number }[] = [];
  for (const s of [-1, 1]) for (let a = 31; a < 112; a += 1.7) for (const [r, y] of [[17.1, 4.05], [18.7, 4.42]]) if (rng.chance(0.4 * q.density + 0.1)) spots.push({ ...polar(r, s * (a + rng.range(-0.4, 0.4)), CZ), y });
  const people = crowd(d, spots, { rim: '#6f86d8', base: '#10131d', seated: true, phones: 0.06 });
  root.add(people.mesh);
  const sheet = plain(d, { color: '#d9dce6', roughness: 0.7, side: DoubleSide });
  instances(d, root, new PlaneGeometry(0.21, 0.297).rotateX(-Math.PI / 2), sheet, Math.round(30 * q.density), (_, o) => { o.position.set(rng.range(-9, 9), 0.006 + rng.next() * 0.006, rng.range(-5.4, 3)); o.rotation.y = rng.next() * 6; }).receiveShadow = true;
  const papers = ambient(d, { kind: 'paper', count: 18 * q.particles + 3, box: [18, 7, 6.5], at: [0, 3.6, -5.2], velocity: [0.3, -0.42, 0.05], size: 0.25, color: '#b9c0d4', opacity: 0.95, turbulence: 0.8 });
  const dust = ambient(d, { kind: 'dust', count: 220 * q.particles, box: [16, 5, 9], at: [0, 2.6, -2.5], velocity: [0.05, -0.05, 0.02], size: 0.022, color: '#cfdcff', opacity: 0.5, turbulence: 0.35 });
  papers.mesh.name = 'papers'; root.add(papers.mesh, dust.mesh);
  const air = [haze(d, noise, '#5f6d92', 40, 9, [0, 0, -13], 0.34, 0.005), ...(q.density > 0.5 ? [haze(d, noise, '#4c5874', 30, 4.2, [0, 0, -7.4], 0.28, 0.008)] : [])];
  for (const h of air) root.add(h.mesh);
  const shafts = lightShafts(d, noise, '#d3dfff', 0.24, [
    { x: -4.6, y: 14, z: -11, w: 2.6, h: 14, tilt: -0.2, k: 0.9 }, { x: -1.2, y: 14.5, z: -9.4, w: 3.2, h: 14.4, tilt: -0.1, k: 1.2 }, { x: 3.2, y: 14.5, z: -10.4, w: 2.4, h: 14.4, tilt: 0.12, k: 1 }, { x: 6.8, y: 14, z: -12, w: 2.2, h: 14, tilt: 0.24, k: 0.8 },
    { x: 0.6, y: 11, z: -2.4, w: 3.4, h: 11, tilt: 0.05, k: 0.5 },
  ]);
  root.add(shafts.mesh);

  // daylight falling through the ribs of the dome onto the floor
  const pool = new Mesh(d.add(new PlaneGeometry(19, 12).rotateX(-Math.PI / 2)), d.add(new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uC: { value: new Color('#c3d4ff').multiplyScalar(0.06) }, uK: { value: 1 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `varying vec2 vP; uniform vec3 uC; uniform float uK; float line( float x, float w ){ float f = abs( fract( x - 0.5 ) - 0.5 ), a = fwidth( x ) + 0.09; return 1.0 - smoothstep( w, w + a, f ); }
      void main(){ vec2 q = vP * vec2( 0.62, 1.0 ) + vec2( vP.y * 0.12, 0.0 ); float r = length( q ) / 5.4, a = atan( q.y, q.x ) / 6.2831853;
        float ribs = max( line( a * 24.0, 0.05 ), line( r * 6.0 - 0.1, 0.045 ) ); float k = ( 1.0 - smoothstep( 0.86, 1.0, r ) ) * ( 1.0 - 0.6 * ribs ) * smoothstep( 0.12, 0.3, r );
        gl_FragColor = vec4( uC * k * uK, 1.0 ); }`,
  })));
  pool.position.set(0.6, 0.006, -0.9); pool.renderOrder = 1;
  root.add(pool);

  // ---------------------------------------------------------------- light
  const key = new DirectionalLight('#fff3e6', 4.7);
  const rimA = new DirectionalLight('#b4ccff', 6.6); rimA.position.set(6, 5.2, -5.5);
  const rimB = new DirectionalLight('#7f6dff', 6.2); rimB.position.set(-7, 3.8, -4.6);
  const hemi = new HemisphereLight('#c3cfec', '#343847', 0.8);
  root.add(key, key.target, rimA, rimB, hemi);
  if (q.detail) { const l = new PointLight('#ffc78e', 5, 7, 1.8); l.position.set(0, 2.5, -8.9); root.add(l); const m = new PointLight('#a9c4ff', 60, 13, 1.6); m.position.set(0, 9.4, -14.6); root.add(m); }

  const environment = bakeEnvironment(d, renderer, (s) => {
    const shell = new Mesh(d.add(new SphereGeometry(30, 20, 12)), plain(d, { color: '#000', emissive: '#1a2340', emissiveIntensity: 1, side: DoubleSide })); s.add(shell);
    const g = new Mesh(d.add(new CircleGeometry(28, 24).rotateX(-Math.PI / 2)), plain(d, { color: '#000', emissive: '#10141f' })); g.position.y = -1; s.add(g);
    s.add(card('#d3e1ff', 7, 9, 9, 0, 13, -3), card('#8ea8ff', 2.2, 20, 7, 0, 6, -19), card('#6d6cff', 2.4, 8, 5, -15, 4, -6), card('#fff0dc', 2.6, 7, 4, -7, 7, 10));
  });

  let pulse = 0;
  const arena: ArenaInstance = {
    // rear rows, spectators and drifting paper are left out of the mirror image to save time
    root, floor: [ground, pool, ...rearSeats, people.mesh, papers.mesh, dust.mesh], environment, envIntensity: 0.7, background: new Color('#0b0f1a'), fog: new FogExp2('#2a3042', 0.013), key, keyOffset: [-3.2, 6.6, 5.2],
    post: { exposure: 1.02, bloom: 0.6, threshold: 0.95, contrast: 1.05, saturation: 1.05, vignette: 0.5, shadowTint: new Color(0.002, 0.005, 0.02), highTint: new Color(0.98, 1, 1.03) },
    camera: { height: 1.05, look: 0, minDist: 4.5, fov: 33 },
    onSound: null,
    update({ t, dt, excitement }) {
      papers.update(t); dust.update(t); shafts.update(t); people.update(t, excitement * 0.6);
      for (const h of air) h.update(t);
      for (const s of screens) s.update(t);
      // clouds drift over the light well; heavy hits make the hall lights dip for a moment
      pulse = Math.max(excitement, pulse - dt * 0.8);
      const cloud = 0.88 + 0.12 * Math.sin(t * 0.31) * Math.sin(t * 0.17 + 1);
      shafts.uniforms.uK.value = cloud * (1 + pulse * 0.5);
      rimA.intensity = 6.6 * cloud;
    },
    dispose() { for (const a of [chair, rear, high, low, mics, lectern, eagle]) a.dispose(); key.dispose(); d.dispose(); root.clear(); },
  };
  return arena;
};
