import { uLife, uVeil, uWake } from './LifeField';
import { BufferAttribute, BufferGeometry, CircleGeometry, DataTexture, Group, type IUniform, LinearFilter, LinearMipmapLinearFilter, type Material, Matrix4, Mesh, RGBAFormat, type ShaderMaterial, Vector3 } from 'three';
import { AREA, PROP, SURF } from '../../city/format';
import { doorNear } from '../../under/doors';
import { CELLS, CHUNK, type Chunk } from '../../core/chunk';
import { groundMesh } from '../chunkMesh';
import { type Frame, type Layer, type Shared, uFine, uStill } from './shared';
import { borderMaterial, groundMaterial, type Level, plainMaterial, type Uniforms, wallMaterial, waterMaterial } from './StreetsShader';
import { uFoe, uRide, uWay } from './StreetsLine';
import { Wake } from './StreetsSteps';
import { later } from './bake';
import { fineTexture } from './StreetsTexture';

/** Height of a railing and metres between its posts. */
const RAIL = 1.05, POST = 1.6;
/** Metres from which on the border of the surveyed area can be seen. */
const NEAR = 25;

interface Piece { surf: DataTexture; ground: Mesh; water: Mesh | null; wall: Mesh | null }

/** Roads, pavements, grass, water and the walls along it. */
export class Streets implements Layer {
  private readonly pieces = new Map<string, Piece>();
  /** what the mirror does not show, and what it does */
  private readonly flat = new Group();
  private readonly upright = new Group();
  private readonly u: Uniforms;
  private fine!: ReturnType<typeof fineTexture>;
  /** the ground where nothing is loaded */
  readonly plain = new Mesh(new CircleGeometry(2500, 40).rotateX(-Math.PI / 2), plainMaterial());
  private readonly border: Mesh;
  private level: Level | null = null;
  private water!: ShaderMaterial;
  private wall!: Material;
  private readonly wake = new Wake();

  constructor({ world, uniforms }: Shared) {
    this.u = { ...uniforms, uFine, uLife, uVeil, uWake, uFloor: { value: 0 }, uMe: { value: new Vector3() }, uSteps: { value: this.wake.steps }, uWay, uFoe, uRide, uStill, tRefl: { value: null }, uReflMatrix: { value: new Matrix4() }, uReflLod: { value: 0 } };
    this.border = new Mesh(borderGeometry(), borderMaterial(this.u));
    this.border.visible = false; this.border.renderOrder = 12;
    this.plain.renderOrder = 2; this.plain.frustumCulled = false;
    this.flat.add(this.plain); this.upright.add(this.border);
    for (const g of [this.flat, this.upright]) { g.userData.layer = true; world.add(g); }
  }

  quality({ q, reflection }: Shared) {
    const { u } = this, level: Level = q.id === 'LOW' ? 0 : q.reflectWorld ? 2 : 1, size = 256 << level;
    if (reflection) { u.tRefl.value = reflection.uniforms.tRefl.value; u.uReflMatrix.value = reflection.uniforms.uReflMatrix.value; u.uReflLod.value = reflection.uniforms.uReflLod.value; }
    if (this.fine?.image.width !== size) { this.fine?.dispose(); u.uFine.value = this.fine = later(fineTexture(size, null), 'fine', size); }
    if (this.fine.anisotropy !== q.anisotropy) { this.fine.anisotropy = q.anisotropy; if (this.fine.image.data) this.fine.needsUpdate = true; }
    if (level === this.level) return;
    this.water?.dispose(); this.wall?.dispose();
    this.level = level; this.water = waterMaterial(level, u); this.wall = wallMaterial(level, u);
    for (const p of this.pieces.values()) {
      (p.ground.material as Material).dispose(); p.ground.material = groundMaterial(level, u, { value: p.surf });
      if (p.water) p.water.material = this.water;
      if (p.wall) p.wall.material = this.wall;
    }
  }

  add(c: Chunk, key: string) {
    const city = c.city!, { a } = city, n = SURF * SURF, all = new Uint32Array(n), s = a.surf;
    for (let i = 0, g = n, w = 2 * n, l = 3 * n; i < n; i++, g++, w++, l++) all[i] = s[i] | (s[g] << 8) | (s[w] << 16) | (s[l] << 24);
    const px = new Uint8Array(all.buffer); crossings(px, a.props);
    const surf = new DataTexture(px, SURF, SURF, RGBAFormat); surf.magFilter = LinearFilter; surf.minFilter = LinearMipmapLinearFilter; surf.generateMipmaps = true; surf.anisotropy = 4; surf.needsUpdate = true;
    const ground = new Mesh(groundMesh(c), groundMaterial(this.level!, this.u, { value: surf })), level = city.water, p: Piece = { surf, ground, water: null, wall: null };
    // drawn after the houses, so that nothing is worked out that they hide
    ground.receiveShadow = true; ground.renderOrder = 1;
    if (level !== null) {
      const sheet = waterGeometry(px, c.heights, level), wall = wallGeometry(a.skirts, level);
      if (sheet) { p.water = new Mesh(sheet, this.water); p.water.renderOrder = 1; p.water.onBeforeRender = () => { const m = this.water; (m.uniforms.uSurf as IUniform).value = surf; m.uniformsNeedUpdate = true; }; }
      if (wall) p.wall = new Mesh(wall, this.wall);
    }
    for (const m of [ground, p.water, p.wall]) if (m) { m.position.set(c.cx * CHUNK, 0, c.cz * CHUNK); (m === p.wall ? this.upright : this.flat).add(m); }
    this.pieces.set(key, p);
  }

  remove(key: string) {
    const p = this.pieces.get(key); if (!p) return;
    p.surf.dispose(); (p.ground.material as Material).dispose();
    for (const m of [p.ground, p.water, p.wall]) if (m) { m.geometry.dispose(); m.removeFromParent(); }
    this.pieces.delete(key);
  }

  update(f: Frame) {
    const { x, y, z, floor } = f; this.wake.update(f);
    this.u.uFloor.value = floor; (this.u.uMe.value as Vector3).set(x, y + 1.2, z); this.plain.position.set(x, floor - (doorNear(x, z, 60) ? 7 : 1.5), z);
    this.border.visible = Math.min(x - AREA.x0, AREA.x1 - x, z - AREA.z0, AREA.z1 - z) < NEAR;
  }
  hidden() { return [this.flat]; }

  dispose() {
    for (const k of [...this.pieces.keys()]) this.remove(k);
    for (const m of [this.plain, this.border]) { m.geometry.dispose(); (m.material as Material).dispose(); }
    this.fine?.dispose(); this.water?.dispose(); this.wall?.dispose(); this.flat.removeFromParent(); this.upright.removeFromParent();
  }
}

/**
 * Crossings of light. Traffic lights stand where people cross, and the shortest way over the road is the one straight across. Marked as grass
 * within the road, which exists nowhere else; there the distance to the middle of the road becomes the one from the kerb, for the bars.
 */
export function crossings(px: Uint8Array, props: ArrayLike<number>) {
  // in samples, of which two are a metre
  const at = (x: number, z: number, plane: number) => { const i = Math.round(x), j = Math.round(z); return i < 0 || j < 0 || i >= SURF || j >= SURF ? 0 : px[(j * SURF + i) * 4 + plane]; };
  const taken = new Set<number>();
  for (let k = 0; k < props.length; k += 5) {
    if (props[k + 4] !== PROP.signal) continue;
    const x = props[k] / 50, z = props[k + 2] / 50; let least = 52, from = 0, dx = 0, dz = 0;
    for (let turn = 0; turn < 32; turn++) {
      const c = Math.cos((turn * Math.PI) / 16), s = Math.sin((turn * Math.PI) / 16); let a = 0, b: number, mid = 255;
      while (a < 9 && at(x + c * a, z + s * a, 0) <= 128) a++;
      for (b = a; b < a + least && at(x + c * b, z + s * b, 0) > 128; b++) mid = Math.min(mid, at(x + c * b, z + s * b, 3));
      if (b - a > 9 && b - a < least && mid < 8) { least = b - a; from = a; dx = c; dz = s; }
    }
    // two masts at one crossing are enough for one
    if (least === 52 || at(x + dx * (from + least / 2), z + dz * (from + least / 2), 1) === 255) continue;
    // the distance across, and 256 more where people walk. What belongs to another crossing stays as it is, with a gap between them: mixed, the bars of both would melt into waves.
    const mine = new Map<number, number>(), around: number[] = []; let walked = 0, lost = 0;
    for (let s = from - 1; s <= from + least + 1; s += 0.5) for (let t = -7; t <= 7; t += 0.5) {
      const i = Math.round(x + dx * s - dz * t), j = Math.round(z + dz * s + dx * t), o = (j * SURF + i) * 4, walk = Math.abs(t) <= 3.5;
      if (i < 0 || j < 0 || i >= SURF || j >= SURF) continue;
      if (walk) walked++; if (taken.has(o)) { if (walk) lost++; continue; }
      around.push(o); if (Math.abs(t) <= 5) mine.set(o, Math.max(0, Math.floor(((i - x) * dx + (j - z) * dz - from + 2) * 4)) | ((mine.get(o) ?? 0) & 256) | (walk && px[o] > 132 ? 256 : 0));
    }
    if (lost > walked * 0.3) continue; // too little would be left of it
    for (const o of around) taken.add(o);
    for (const [o, v] of mine) { px[o + 3] = v & 255; if (v & 256) px[o + 1] = 255; }
  }
}

/** Water where there is some, and below the bridges: squares of the ground, joined to strips. aOpen: 1 where no land lies lower, so that nothing has to be cut off at the bank. */
function waterGeometry(px: Uint8Array, heights: Float32Array, level: number): BufferGeometry | null {
  const at: number[] = [], open: number[] = [], index: number[] = [], side = CHUNK / CELLS, per = (SURF - 1) / CELLS, w = CELLS + 1;
  for (let j = 0; j < CELLS; j++) for (let i = 0, from = 0, was = 0; i <= CELLS; i++) {
    let kind = 0;
    if (i < CELLS) {
      const k = j * w + i, low = Math.min(heights[k], heights[k + 1], heights[k + w], heights[k + w + 1]); let most = 0;
      for (let b = 0; b <= per; b += per / 2) for (let a = 0, o = ((j * per + b) * SURF + i * per) * 4 + 2; a < 3; a++, o += per * 2) if (px[o] > most) most = px[o];
      // no place is further than 1.8 metres from one that was looked at, which is 14 steps
      kind = most > 112 ? (low > level + 0.1 ? 2 : 1) : most > 0 && low > level + 0.1 ? 2 : 0;
    }
    if (kind === was) continue;
    if (was) { const v = at.length / 3; for (const [x, z] of [[from, j], [from, j + 1], [i, j], [i, j + 1]]) { at.push(x * side, level, z * side); open.push(was - 1); } index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); }
    from = i; was = kind;
  }
  if (!index.length) return null;
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('aOpen', new BufferAttribute(new Float32Array(open), 1)); g.setIndex(index);
  return g;
}

/** Walls down to the water and the railings on top of them, in one piece. */
function wallGeometry(skirts: ArrayLike<number>, level: number): BufferGeometry | null {
  const count = skirts.length / 8; if (!count) return null;
  let length = 0; for (let k = 0; k < skirts.length; k += 8) length += Math.hypot(skirts[k + 2] - skirts[k], skirts[k + 3] - skirts[k + 1]) / 100;
  const most = count * 7 + (Math.ceil(length / POST) + 1) * 4, at = new Float32Array(most * 12), normal = new Float32Array(most * 12), wall = new Float32Array(most * 8), part = new Float32Array(most * 4), index = new Uint32Array(most * 6);
  let n = 0;
  /** An upright strip from a to b, between two heights at each end. `u` is how far along the wall it begins. */
  const strip = (ax: number, az: number, bx: number, bz: number, la: number, ha: number, lb: number, hb: number, kind: number, u: number, foot: number) => {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, v = n * 4;
    for (let i = 0, p = v * 3, q = v * 2; i < 4; i++, p += 3, q += 2) {
      const end = i > 1, y = end ? (i & 1 ? hb : lb) : i & 1 ? ha : la;
      at[p] = end ? bx : ax; at[p + 1] = y; at[p + 2] = end ? bz : az; normal[p] = dz / l; normal[p + 2] = -dx / l; wall[q] = end ? u + l : u; wall[q + 1] = y - foot; part[v + i] = kind;
    }
    const o = n++ * 6; index[o] = v; index[o + 1] = index[o + 4] = v + 1; index[o + 2] = index[o + 3] = v + 2; index[o + 5] = v + 3;
  };
  for (let k = 0, along = 0, next = 0; k < skirts.length; k += 8) {
    const ax = skirts[k] / 100, az = skirts[k + 1] / 100, bx = skirts[k + 2] / 100, bz = skirts[k + 3] / 100, ya = skirts[k + 4] / 100, yb = skirts[k + 5] / 100, low = skirts[k + 6] / 100, l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / (l || 1), dz = (bz - az) / (l || 1);
    // the side of a bridge ends above the water, every other wall in it
    const foot = low > level + 0.4 ? low : Math.min(low, level - 0.6);
    strip(ax, az, bx, bz, foot, ya, foot, yb, 0, along, foot);
    if (skirts[k + 7]) {
      const bar = (o: number, h: number, kind: number, off: number) => strip(ax - dz * off, az + dx * off, bx - dz * off, bz + dx * off, ya + o, ya + o + h, yb + o, yb + o + h, kind, along, 0);
      bar(RAIL - 0.06, 0.06, 1, 0.035); bar(RAIL - 0.06, 0.06, 1, -0.035); bar(RAIL - 0.1, 0.025, 2, 0); for (const o of [0.18, 0.48, 0.78]) bar(o, 0.018, 1, 0);
      for (next = Math.max(next, along); next < along + l; next += POST) {
        const t = next - along, x = ax + dx * t, z = az + dz * t, y = ya + (yb - ya) * (t / l), r = 0.028;
        strip(x - r, z - r, x + r, z - r, y - 0.1, y + RAIL - 0.05, y - 0.1, y + RAIL - 0.05, 1, 0, 0); strip(x + r, z - r, x + r, z + r, y - 0.1, y + RAIL - 0.05, y - 0.1, y + RAIL - 0.05, 1, 0, 0);
        strip(x + r, z + r, x - r, z + r, y - 0.1, y + RAIL - 0.05, y - 0.1, y + RAIL - 0.05, 1, 0, 0); strip(x - r, z + r, x - r, z - r, y - 0.1, y + RAIL - 0.05, y - 0.1, y + RAIL - 0.05, 1, 0, 0);
      }
    }
    along += l;
  }
  const g = new BufferGeometry();
  for (const [name, list, size] of [['position', at, 3], ['normal', normal, 3], ['aWall', wall, 2], ['aPart', part, 1]] as const) g.setAttribute(name, new BufferAttribute(list.slice(0, n * 4 * size), size));
  g.setIndex(new BufferAttribute(index.slice(0, n * 6), 1));
  return g;
}

/** Four walls around the surveyed area. */
function borderGeometry(): BufferGeometry {
  const { x0, z0, x1, z1 } = AREA, at: number[] = [], index: number[] = [];
  for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) { const v = at.length / 3; at.push(ax, -12, az, ax, 24, az, bx, -12, bz, bx, 24, bz); index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setIndex(index);
  return g;
}
