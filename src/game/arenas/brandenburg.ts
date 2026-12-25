import {
  BoxGeometry, type BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, FogExp2, Group, HemisphereLight, Mesh, MeshStandardMaterial, PlaneGeometry, PointLight, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three';
import { makeReflective } from '@/game/rendering/PlanarReflection';
import { Rng } from '@/utils/random';
import { ambient, bakeEnvironment, Builder, card, crowd, Disposer, flags, glowing, haze, instances, plain, skyDome, surface, trees, uplight } from './kit';
import { beams, calmFloor, facadeMaps, glowField, limb, merged, people, plate, streetLamp, strut, truss, uplit } from './kitCity';
import type { ArenaFactory, ArenaInstance } from './types';

const Z = -97; // middle of the gate
const COLUMNS = [-14.8, -9.25, -3.7, 3.7, 9.25, 14.8];

/** Fluted Doric column with capital, standing on y = 0. */
function doric(h: number, r: number, flutes: number): BufferGeometry {
  const g = new CylinderGeometry(r * 0.8, r, h, flutes * 2, 6, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.round((Math.atan2(p.getZ(i), p.getX(i)) / Math.PI) * flutes), k = a % 2 ? 0.93 : 1;
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return merged([g.translate(0, h / 2, 0), new CylinderGeometry(r * 1.32, r * 0.84, r * 0.6, 20).translate(0, h + r * 0.3, 0), new BoxGeometry(r * 2.8, r * 0.5, r * 2.8).translate(0, h + r * 0.85, 0), new CylinderGeometry(r * 1.12, r * 1.18, r * 0.35, 20).translate(0, r * 0.17, 0)]);
}

/** Four horses, a chariot and a winged driver, looking towards the square. Own stylised silhouette. */
function quadriga(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const ball = (x: number, y: number, z: number, rx: number, ry = rx, rz = rx, t = 0) => parts.push(new SphereGeometry(1, 12, 9).scale(rx, ry, rz).rotateX(t).translate(x, y, z));
  for (const [i, x] of [-3.3, -1.25, 1.25, 3.3].entries()) {
    const turn = x * 0.09, up = i % 2 ? 1 : 0, g: BufferGeometry[] = [];
    const add = (...l: BufferGeometry[]) => g.push(...l);
    add(new SphereGeometry(1, 12, 9).scale(0.44, 0.5, 1.05).translate(0, 1.95, 0), new SphereGeometry(1, 10, 8).scale(0.45, 0.56, 0.5).translate(0, 2.05, 0.75), new SphereGeometry(1, 10, 8).scale(0.47, 0.56, 0.52).translate(0, 2.0, -0.75));
    add(...limb([0, 2.25, 0.95], [0, 3.15, 1.5], 0.36, 0.2), ...limb([0, 3.2, 1.5], [0, 2.85, 2.02], 0.2, 0.12), new ConeGeometry(0.05, 0.22, 5).translate(-0.1, 3.42, 1.44), new ConeGeometry(0.05, 0.22, 5).translate(0.1, 3.42, 1.44));
    add(new BoxGeometry(0.07, 1.0, 0.24).rotateX(0.55).translate(0, 2.95, 1.12));
    for (const [e, lift] of [[-0.24, up], [0.24, 1 - up]] as const) {
      add(...limb([e, 1.75, 0.95], lift ? [e, 1.45, 1.6] : [e, 0.95, 1.05], 0.17, 0.11), ...limb(lift ? [e, 1.45, 1.6] : [e, 0.95, 1.05], lift ? [e, 0.8, 1.45] : [e, 0.06, 1.1], 0.1, 0.08));
      add(...limb([e, 1.75, -0.85], [e, 1.0, lift ? -0.75 : -1.2], 0.22, 0.11), ...limb([e, 1.0, lift ? -0.75 : -1.2], [e, 0.06, lift ? -0.95 : -1.15], 0.1, 0.08));
    }
    add(...limb([0, 2.3, -1.2], [0, 1.9, -1.65], 0.12, 0.13), ...limb([0, 1.9, -1.65], [0, 0.9, -1.75], 0.13, 0.03));
    for (const q of g) parts.push(q.rotateY(turn).translate(x, 0, 1.1));
  }
  // chariot
  parts.push(new CylinderGeometry(1.15, 0.95, 1.25, 18, 1, true, -Math.PI / 2, Math.PI).translate(0, 1.55, -1.7), new BoxGeometry(2.1, 0.14, 1.3).translate(0, 0.95, -2.1));
  for (const x of [-1.25, 1.25]) { parts.push(new TorusGeometry(0.72, 0.09, 6, 22).rotateY(Math.PI / 2).translate(x, 0.78, -2.1)); for (let k = 0; k < 4; k++) parts.push(new BoxGeometry(0.06, 1.36, 0.08).rotateX((k * Math.PI) / 4).translate(x, 0.78, -2.1)); }
  parts.push(strut([0, 1.2, -1.4], [0, 1.8, 1.4], 0.06));
  // driver with wings and wreath staff
  const from = parts.length;
  parts.push(new CylinderGeometry(0.34, 0.78, 1.9, 14).translate(0, 1.95, -2.1));
  ball(0, 3.15, -2.1, 0.4, 0.52, 0.3); ball(0, 4.0, -2.05, 0.23, 0.28, 0.25);
  parts.push(...limb([0.38, 3.4, -2.05], [0.85, 3.05, -1.75], 0.12, 0.09), ...limb([0.85, 3.05, -1.75], [1.0, 3.65, -1.55], 0.09, 0.08), ...limb([-0.38, 3.4, -2.05], [-0.62, 2.75, -1.6], 0.12, 0.09));
  parts.push(strut([1.0, 1.2, -1.55], [1.0, 5.3, -1.55], 0.05), new TorusGeometry(0.42, 0.1, 7, 20).translate(1.0, 5.72, -1.55), new SphereGeometry(0.13, 8, 6).translate(1.0, 6.2, -1.55));
  for (const s of [-1, 1]) parts.push(plate([[0, 0], [s * 0.4, 1.15], [s * 0.8, 1.95], [s * 1.02, 1.95], [s * 1.08, 1.1], [s * 0.9, 0.2], [s * 0.62, -0.7], [s * 0.3, -1.1]], 0.12).rotateY(s * -0.35).translate(s * 0.2, 3.25, -2.45));
  for (const g of parts.slice(from)) g.scale(1.12, 1.12, 1.12).translate(0, 0.55, 0);
  return merged(parts);
}

export const create: ArenaFactory = async ({ renderer, q, reflection }) => {
  const d = new Disposer(), root = new Group(), rng = new Rng(31);
  const [sky, noise, paving, stone, houses] = await Promise.all([
    d.env('sky_night'), d.env('noise', { srgb: false }),
    surface(d, 'paving', { tile: 4, normal: true, rough: true, normalScale: new Vector2(0.85, 0.85), color: '#6f737d' }),
    surface(d, 'stone', { tile: 6, normal: q.detail, color: '#cdbb9c', roughness: 0.92 }),
    surface(d, 'stone', { tile: 6.5, color: '#8c8375', roughness: 0.95 }),
  ]);
  uplight(stone, '#ffa646', 3.6, 0.2, 13, 0.4);
  uplight(houses, '#ff9d4e', 0.85, 0, 7, 0.6);
  const inner = uplit(plain(d, { color: '#c9b08a', roughness: 0.95 }), '#ff9a3c', 3.4, 0, 9);
  const bronze = uplit(plain(d, { color: '#355e50', roughness: 0.42, metalness: 0.4 }), '#ffb45e', 2.4, 21, 7);
  const dark = plain(d, { color: '#15171b', roughness: 0.5, metalness: 0.6 }), steel = plain(d, { color: '#8a929c', roughness: 0.38, metalness: 0.75 });
  const lamp = glowing(d, '#ffd9a0', 2.6), warm = glowing(d, '#ffb867', 1.5), blinder = glowing(d, '#ffe9c8', 5);
  const granite = plain(d, { color: '#3d4048', roughness: 0.7 });

  const dome = skyDome(d, sky, 1.7, 0.32);
  root.add(dome.mesh);

  // ---------------------------------------------------------------- square
  if (!q.reflectWorld) paving.color.set('#8f939e');
  makeReflective(paving, reflection, 1.45, 0.03, '#4a3322');
  calmFloor(paving, 0.4, q.reflectWorld ? '#ffffff' : '#3f4e74'); // without a mirror image the puddles would show the bare light cards
  const ground = new Mesh(d.add(new PlaneGeometry(100, 44).rotateX(-Math.PI / 2)), paving);
  { const uv = ground.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 25, uv.getY(i) * 11); }
  ground.position.z = -2; ground.receiveShadow = true;
  root.add(ground);
  const b = new Builder(d);
  b.box(granite, 240, 0.1, 120, { z: -84, y: -0.12 }).box(granite, 240, 0.1, 40, { z: 40, y: -0.12 });

  // ---------------------------------------------------------------- the gate
  const front = Z + 5.4, back = Z - 5.4;
  b.box(stone, 38, 0.5, 14.5, { z: Z }).box(stone, 36.6, 0.45, 13.2, { y: 0.5, z: Z });
  for (const x of COLUMNS) b.box(inner, 1.25, 13.6, 9.2, { x, y: 0.95, z: Z });
  b.box(stone, 33.6, 1.5, 12.8, { y: 14.35, z: Z }).box(stone, 34.4, 0.35, 13.4, { y: 15.85, z: Z }).box(stone, 33.4, 1.75, 12.6, { y: 16.2, z: Z }).box(stone, 35.4, 0.6, 14.2, { y: 17.95, z: Z }).box(stone, 34.8, 0.35, 13.8, { y: 18.55, z: Z });
  b.box(stone, 31.6, 2.9, 10.6, { y: 18.9, z: Z }).box(stone, 32.6, 0.55, 11.4, { y: 21.8, z: Z }).box(stone, 13.4, 0.55, 9, { y: 22.3, z: Z }).box(stone, 11.6, 0.6, 8.2, { y: 22.85, z: Z });
  // triglyphs, metopes and the relief band
  const relief = uplit(plain(d, { color: '#9c8763', roughness: 1 }), '#ffa646', 1.7, 0.2, 13);
  for (let i = 0; i < 25; i++) { const x = -16.1 + i * 1.342; for (const k of [-0.24, 0, 0.24]) b.box(stone, 0.15, 1.5, 0.16, { x: x + k, y: 16.3, z: Z + 6.36 }); if (i < 24) b.box(relief, 0.62, 1.2, 0.05, { x: x + 0.67, y: 16.42, z: Z + 6.32 }); }
  b.box(relief, 21, 1.95, 0.1, { y: 19.35, z: Z + 5.32 });
  for (let i = 0; i < 30; i++) {
    const x = -9.9 + i * 0.68 + rng.range(-0.1, 0.1), h = 0.95 + rng.next() * 0.35;
    b.add(relief, new SphereGeometry(1, 8, 6).scale(0.24, h * 0.55, 0.14), { x, y: 19.4 + h * 0.52, z: Z + 5.38 }).add(relief, new SphereGeometry(0.15, 7, 6), { x: x + rng.range(-0.06, 0.06), y: 19.52 + h, z: Z + 5.42 });
  }
  for (const x of [-3.7, 3.7]) b.box(warm, 0.5, 0.35, 0.5, { x: x * 0.4, y: 13.7, z: Z + 2 });
  // gatehouses
  for (const s of [-1, 1]) {
    const x = s * 25.4;
    b.box(stone, 14.6, 0.9, 20, { x, z: Z + 6.5 }).box(inner, 11.6, 7.4, 16, { x, y: 0.9, z: Z + 5.6 }).box(stone, 14.4, 1.4, 19.6, { x, y: 8.3, z: Z + 6.5 }).box(stone, 15.2, 0.45, 20.4, { x, y: 9.7, z: Z + 6.5 }).gable(stone, 15.2, 2.9, 20, { x, y: 10.15, z: Z + 6.5 }).gable(relief, 11.4, 2.0, 0.3, { x, y: 10.4, z: Z + 16.55 });
    b.box(warm, 1.6, 4.4, 0.2, { x, y: 1.2, z: Z + 13.7 }).box(warm, 0.9, 2.2, 0.2, { x: x - 3.6, y: 2.6, z: Z + 13.7 }).box(warm, 0.9, 2.2, 0.2, { x: x + 3.6, y: 2.6, z: Z + 13.7 });
  }
  const shafts = q.density > 0.5 ? 20 : 10;
  instances(d, root, doric(12.6, 0.92, shafts), stone, 12, (i, o) => { o.position.set(COLUMNS[i % 6], 0.95, i < 6 ? front : back); });
  instances(d, root, doric(6.5, 0.46, 10), stone, 24, (i, o) => { const s = i % 2 ? 1 : -1, k = Math.floor(i / 2); o.position.set(s * 25.4 + (k < 6 ? -6.4 + k * 2.56 : -s * 6.4), 0.9, k < 6 ? Z + 15.4 : Z + 12.6 - (k - 6) * 2.9); });
  const statue = new Mesh(d.add(quadriga()), bronze);
  statue.position.set(0, 23.45, Z + 0.6); statue.scale.setScalar(1.06);
  root.add(statue);

  // ---------------------------------------------------------------- buildings around the square
  const flat = facadeMaps(d, { cols: 6, rows: 4, wall: '#72675a', trim: '#8f8370', ratio: 0.5, w: 0.44, h: 0.6, seed: 8 });
  const flatMat = uplight(d.add(new MeshStandardMaterial({ map: flat.map, emissiveMap: flat.emissive, emissive: '#ffffff', emissiveIntensity: 1.9, roughness: 0.85 })), '#ff9d4e', 1.1, 0, 7);
  flatMat.userData.tile = 14;
  const shops: [number, number, number][] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const w = 19, z = 8 - i * 20.5, h = 17 + ((i * 7 + (s > 0 ? 3 : 0)) % 5), x = s * 45;
    b.box(flatMat, 20, h - 5, w, { x, y: 5, z }).box(houses, 20.6, 5, w + 0.4, { x, z }).box(houses, 21, 0.5, w + 0.8, { x, y: 5, z }).box(houses, 21.4, 0.8, w + 1, { x, y: h, z }).box(granite, 18, 2.6, w - 2, { x, y: h + 0.8, z });
    for (let k = 0; k < 4; k++) shops.push([x - s * 10.42, z - 7 + k * 4.7, -s * Math.PI / 2]);
  }
  const shopMap = facadeMaps(d, { cols: 2, rows: 1, wall: '#2a2420', trim: '#3a3028', ratio: 1, w: 0.92, h: 0.96, seed: 21, size: 256, bars: false });
  const shop = glowing(d, '#ffffff', 1.5, shopMap.emissive);
  const far = plain(d, { color: '#0d1017', roughness: 1 });
  for (let i = 0; i < 24; i++) { const x = -190 + i * 16.5; if (Math.abs(x) > 34) b.box(far, 12 + rng.next() * 14, 12 + rng.next() * 16, 10, { x, z: -205 - rng.next() * 20 }); }

  for (const [x, z, ry] of shops) b.add(shop, new PlaneGeometry(3.4, 3.1).translate(0, 1.95, 0), { x, z, ry });

  // ---------------------------------------------------------------- stage towers, barriers, lamps
  const halos: Parameters<typeof glowField>[1] = [];
  for (const s of [-1, 1]) {
    const x = s * 11.6, z = -12.6;
    for (const e of [-0.9, 0.9]) truss(b, steel, [x + e, 0, z], [x + e, 6.6, z], 0.3, 0.6, 0.022);
    truss(b, steel, [x - 1.4, 6.6, z], [x + 1.4, 6.6, z], 0.3, 0.6, 0.022);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
      const lx = x - 0.62 + c * 0.62, ly = 5.35 + r * 0.55;
      b.box(dark, 0.54, 0.46, 0.22, { x: lx, y: ly, z: z + 0.16 }).box(blinder, 0.4, 0.32, 0.04, { x: lx, y: ly + 0.07, z: z + 0.28 });
    }
    for (let k = 0; k < 4; k++) b.box(dark, 1.25, 0.72, 0.8, { x, y: 1.1 + k * 0.76, z: z + 0.1, rx: 0.05 * k });
    halos.push({ at: [x, 5.75, z + 0.5], color: '#ffd9a2', size: 9, power: 0.85 });
  }
  b.build(root);

  const rail: BufferGeometry[] = [strut([-1.12, 0.12, 0], [-1.12, 1.08, 0], 0.022), strut([1.12, 0.12, 0], [1.12, 1.08, 0], 0.022), strut([-1.12, 1.08, 0], [1.12, 1.08, 0], 0.022), strut([-1.12, 0.2, 0], [1.12, 0.2, 0], 0.018)];
  for (let i = 1; i < 14; i++) rail.push(strut([-1.12 + i * 0.16, 0.2, 0], [-1.12 + i * 0.16, 1.08, 0], 0.009, 0.009, 4));
  for (const x of [-0.95, 0.95]) rail.push(new BoxGeometry(0.05, 0.03, 0.62).translate(x, 0.02, 0));
  instances(d, root, merged(rail), steel, 22, (i, o) => { o.position.set((i - 10.5) * 2.3, 0, -9.2 + Math.abs(i - 10.5) * 0.1); o.rotation.y = rng.range(-0.03, 0.03); });

  const lamps = new Builder(d), globes: [number, number, number][] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) globes.push(...streetLamp(lamps, dark, lamp, s * (9.6 + i * 1.3), -19 - i * 13, 5.4));
  lamps.build(root);
  for (const at of globes) halos.push({ at, color: '#ffc680', size: 2.8, power: 0.7 });
  for (const x of [-25.4, 0, 25.4]) halos.push({ at: [x, x ? 5 : 11, Z + 12], color: '#ff9a3c', size: x ? 22 : 34, power: x ? 0.26 : 0.2 });
  root.add(glowField(d, halos));

  const spots: { x: number; z: number; s: number }[] = [];
  for (const s of [-1, 1]) for (let r = 0; r < 5; r++) spots.push({ x: s * (20 + (r % 2) * 5 + rng.range(-1, 1)), z: -30 - r * 8, s: rng.range(1.35, 1.8) });
  trees(d, root, spots, { leaf: '#4a4a2c', trunk: '#241d17', cards: Math.round(70 * q.density) + 24 });

  const banners = flags(d, [
    { kind: 'de', x: -16.4, z: -22, pole: 8.2, w: 3.4 }, { kind: 'eu', x: 16.4, z: -22, pole: 8.2, w: 3.4 }, { kind: 'berlin', x: -17.6, z: -33, pole: 9.4, w: 3.4 }, { kind: 'de', x: 17.6, z: -33, pole: 9.4, w: 3.4 },
  ], dark, 0.9);
  root.add(banners.group);

  // ---------------------------------------------------------------- people
  const near: { x: number; y: number; z: number; ry?: number }[] = [], rest: { x: number; y: number; z: number; s?: number }[] = [], solid = q.density > 0.9 ? 3 : q.density > 0.5 ? 2 : 1, rows = Math.round(4 + 5 * q.density);
  for (let r = 0; r < rows; r++) for (let x = -20 - r; x < 20 + r; x += 0.62 + rng.next() * 0.2) if (rng.next() < 0.94) {
    const at = { x: x + (r % 2) * 0.33, y: 0, z: -9.9 - r * 0.8 - rng.next() * 0.3 + Math.abs(x) * 0.05 };
    if (r < solid && (r < 2 || Math.abs(x) < 13)) near.push({ ...at, ry: -x * 0.045 }); else rest.push(at);
  }
  rest.reverse();
  const fans = crowd(d, rest, { rim: '#8a5226', base: '#0b0c10', phones: 0.08 }), front3 = people(d, near, { phones: 0.16, dim: 0.42 });
  root.add(fans.mesh, front3.group);

  // ---------------------------------------------------------------- atmosphere
  const layers = [haze(d, noise, '#9c5c28', 150, 24, [0, 0, Z + 24], 0.3, 0.006), haze(d, noise, '#7a5236', 90, 9, [0, -0.3, -30], 0.5, 0.01), ...(q.density > 0.5 ? [haze(d, noise, '#5c4a40', 60, 4.2, [0, -0.2, -8.2], 0.32, 0.016)] : [])];
  for (const l of layers) root.add(l.mesh);
  const gold = ambient(d, { kind: 'paper', count: 70 * q.particles, box: [24, 7, 12], at: [0, 3.2, -5], velocity: [0.25, -0.55, 0.1], size: 0.055, color: '#c98a2c', opacity: 0.95, turbulence: 0.5 });
  const white = ambient(d, { kind: 'paper', count: 46 * q.particles, box: [24, 7, 12], at: [0, 3.2, -6], velocity: [0.2, -0.48, 0.12], size: 0.05, color: '#a8a49c', opacity: 0.9, turbulence: 0.55, seed: 8 });
  const sparks = ambient(d, { kind: 'ember', count: 90 * q.particles, box: [22, 7, 10], at: [0, 3.2, -5], velocity: [0.2, 0.6, 0.05], size: 0.028, color: '#ffb35a', opacity: 2, turbulence: 0.6 });
  root.add(gold.mesh, white.mesh, sparks.mesh);

  // search lights behind the gate
  const COUNT = 6, search = beams(d, COUNT, 150, 11, 0.7), dir = new Vector3(), cool = new Color('#a9c4ff'), amber = new Color('#ffd49a');
  root.add(search.mesh);

  // ---------------------------------------------------------------- light
  const key = new DirectionalLight('#fff0dc', 4.4);
  const rimWarm = new DirectionalLight('#ffa040', 8.5); rimWarm.position.set(6, 3.6, -5);
  const rimCool = new DirectionalLight('#7fa6ff', 6); rimCool.position.set(-7, 4.4, -4.5);
  const hemi = new HemisphereLight('#7d8cb4', '#6a4a30', 0.85);
  root.add(key, key.target, rimWarm, rimCool, hemi);
  if (q.detail) for (const x of [-9.5, 9.5]) { const l = new PointLight('#ffb765', 26, 13, 1.7); l.position.set(x, 4.6, -8); root.add(l); }

  const environment = bakeEnvironment(d, renderer, (s) => {
    s.add(skyDome(d, sky, 1.6, 0.32).mesh);
    const g = new Mesh(d.add(new CircleGeometry(60, 24).rotateX(-Math.PI / 2)), plain(d, { color: '#1c1a1a' })); g.position.y = -1; s.add(g);
    s.add(card('#ffa544', 7, 20, 9, 0, 6, -22), card('#fff0d8', 14, 3, 1.6, 11, 6, -12), card('#fff0d8', 14, 3, 1.6, -11, 6, -12), card('#9db8ff', 2.6, 9, 5, -9, 8, 9));
  });

  let buzz = 0;
  const arena: ArenaInstance = {
    root, floor: [ground], environment, envIntensity: 0.6, background: null, fog: new FogExp2('#33241c', 0.0062), key, keyOffset: [-3.2, 6.4, 5.4],
    post: { exposure: 1.02, bloom: 0.66, threshold: 0.95, contrast: 1.04, saturation: 1.06, vignette: 0.5, shadowTint: new Color(0.003, 0.004, 0.02), highTint: new Color(1.03, 1, 0.95) },
    camera: { height: 1.05, look: 0, minDist: 4.5, fov: 33 },
    onSound: null,
    update({ t, dt, excitement }) {
      buzz += (excitement - buzz) * Math.min(1, dt * 5);
      banners.update(t); gold.update(t); white.update(t); sparks.update(t);
      for (const l of layers) l.update(t);
      fans.update(t, 0.12 + buzz * 0.88); front3.update(t, 0.1 + buzz * 0.9);
      for (let i = 0; i < COUNT; i++) {
        const s = i % 2 ? 1 : -1, k = Math.floor(i / 2);
        dir.set(s * (0.1 + 0.18 * k) + Math.sin(t * (0.16 + 0.03 * i) + i * 2.1) * 0.3, 1, 0.12 + Math.cos(t * 0.13 + i) * 0.16).normalize();
        search.aim(i, [s * (20 + k * 21), 0, Z - 34], dir, i % 3 === 0 ? amber : cool, 0.15 + buzz * 0.1);
      }
      search.commit();
      const p = 1 + buzz * 0.25 * Math.sin(t * 9);
      rimWarm.intensity = 8.5 * p;
    },
    dispose() { key.dispose(); d.dispose(); root.clear(); },
  };
  return arena;
};
