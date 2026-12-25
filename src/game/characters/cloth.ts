import { type Bone, BufferAttribute, type BufferGeometry, Matrix4, Quaternion, type SkinnedMesh, Vector2, Vector3 } from 'three';
import { Follower } from '@/game/animation/springs';

/**
 * Cloth and long hair that hang on the body. The skeleton carries them, a few masses on springs say how far they are behind: one on every
 * side of the hem or of a bob, one at the tips of hair that lies on the back. The vertex shader spreads that over the cloth and keeps it
 * from going into the body.
 */
export interface ClothUniforms {
  /** offsets in the bind pose, one per column: front, back, left and right */
  uHem: { value: Matrix4 };
  /** middle of the hem seen from above: x and z in the bind pose */
  uHemAt: { value: Vector2 };
  /** height of the floor in the space of the figure */
  uGround: { value: number };
}
/** no floor: below everything a shader can still compare */
const NOWHERE = -1e3;
const still = () => new Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
export const clothUniforms = (): ClothUniforms => ({ uHem: { value: still() }, uHemAt: { value: new Vector2() }, uGround: { value: NOWHERE } });

/** from here on cloth hangs freely enough to give way to the floor */
export const LOOSE = 0.02;

/** Adds the movement to the vertex shader of a three.js material. Meshes without the attribute `_sway` stay as they are. */
export const hanging = (vertexShader: string): string => vertexShader
  .replace('#include <common>', '#include <common>\nattribute float _sway; uniform mat4 uHem; uniform vec2 uHemAt; uniform float uGround;')
  // squares of sine and cosine add up to one: every vertex belongs to the two sides it lies between
  .replace('#include <begin_vertex>', `#include <begin_vertex>
    vec2 pkOut = position.xz - uHemAt; pkOut /= max( length( pkOut ), 0.0001 );
    vec2 pkA = max( pkOut, vec2( 0.0 ) ), pkB = max( - pkOut, vec2( 0.0 ) );
    vec3 pkSway = ( uHem * vec4( pkA.y * pkA.y, pkB.y * pkB.y, pkA.x * pkA.x, pkB.x * pkB.x ) ).xyz * _sway;
    float pkIn = min( 0.0, dot( pkSway.xz, pkOut ) ) * 0.85; // freely outwards, hardly into the body
    transformed += pkSway - vec3( pkOut.x * pkIn, 0.0, pkOut.y * pkIn );`)
  // coat tails and long hair of somebody who lies spread on the floor instead of going into it; what was lower stays a little lower, so that no two layers get into one plane
  .replace('#include <skinning_vertex>', `#include <skinning_vertex>
    if ( _sway > ${LOOSE} ) transformed.y = max( transformed.y, uGround + 0.004 + 0.04 * max( 0.0, 0.1 + transformed.y - uGround ) );`);

// ---------------------------------------------------------------- how much every vertex hangs
/** The part of a mesh that contains its highest vertex: seams of the texture do not cut it. */
function upperPart(g: BufferGeometry): Uint8Array {
  const p = g.attributes.position, n = p.count, root = Int32Array.from({ length: n }, (_, i) => i), at = new Map<string, number>(), index = g.index!;
  const find = (i: number) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; };
  let top = 0;
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(p.getX(i) * 4000)},${Math.round(p.getY(i) * 4000)},${Math.round(p.getZ(i) * 4000)}`, was = at.get(k);
    if (was === undefined) at.set(k, i); else root[i] = was;
    if (p.getY(i) > p.getY(top)) top = i;
  }
  for (let i = 0; i < index.count; i += 3) { const a = find(index.getX(i)); root[find(index.getX(i + 1))] = a; root[find(index.getX(i + 2))] = a; }
  const own = find(top);
  return Uint8Array.from({ length: n }, (_, i) => (find(i) === own ? 1 : 0));
}
/** A jacket hangs from the waist on; its sleeves do not. `waist` is a height in the bind pose. */
export function hangJacket(m: SkinnedMesh, waist: number): void {
  const g = m.geometry, p = g.attributes.position;
  if (g.attributes._sway) return;
  const jacket = upperPart(g), arm = m.skeleton.bones.map((b) => /arm|hand|clavicle/.test(b.name)), { skinIndex: si, skinWeight: sw } = g.attributes, s = new Float32Array(p.count);
  let hem = waist;
  for (let i = 0; i < p.count; i++) {
    let sleeve = 0;
    for (let k = 0; k < 4; k++) if (arm[si.getComponent(i, k)]) sleeve += sw.getComponent(i, k);
    if (sleeve > 0.25) jacket[i] = 0;
    if (jacket[i]) hem = Math.min(hem, p.getY(i));
  }
  for (let i = 0; i < p.count; i++) if (jacket[i]) s[i] = Math.min(1, Math.max(0, (waist - p.getY(i)) / Math.max(0.05, waist - hem))) ** 1.4;
  g.setAttribute('_sway', new BufferAttribute(s, 1));
}
/** Hair hangs from the nape on. Short hair stays where it is. */
export function hangHair(g: BufferGeometry, nape: number): void {
  if (g.attributes._sway) return;
  const p = g.attributes.position;
  let low = Infinity;
  for (let i = 0; i < p.count; i++) low = Math.min(low, p.getY(i));
  if (nape - low < 0.15) return;
  g.setAttribute('_sway', new BufferAttribute(Float32Array.from({ length: p.count }, (_, i) => Math.min(1, Math.max(0, (nape - p.getY(i)) / (nape - low))) ** 1.2), 1));
}

// ---------------------------------------------------------------- movement
const G = 9.81, qa = new Quaternion(), qb = new Quaternion(), va = new Vector3(), vb = new Vector3(), up = new Vector3(), off = new Vector3(), rest = new Vector3(), top = new Vector3(), away = new Vector3();

/** A strip of cloth: it hangs from `root`, ends at `at` and is as long as it is. All places belong to the bone that carries it. */
class Strip {
  readonly at: Vector3;
  readonly root: Vector3;
  /** away from the body */
  readonly out: Vector3;
  private mass = new Follower();
  private long: number;
  private w: number;
  private z: number;
  /** how far it may stay behind, in metres */
  private most: number;
  /** nothing of it can go towards the body */
  private tight: boolean;
  constructor(at: Vector3, root: Vector3, out: Vector3, w: number, z: number, most: number, tight = false) { this.at = at; this.root = root; this.out = out; this.long = at.distanceTo(root); this.w = w; this.z = z; this.most = most; this.tight = tight; }
  /** `up` points to the top of the bone. The offset of the end goes to `off`, in the world. */
  step(world: Matrix4, dt: number): void {
    // the cloth was modelled hanging down: the difference counts when the body leans or lies
    rest.copy(this.at).applyMatrix4(world);
    this.mass.step(va.copy(rest).addScaledVector(up, G / (this.w * this.w)), this.w, this.z, dt, G, this.most);
    top.copy(this.root).applyMatrix4(world);
    away.copy(this.out).transformDirection(world);
    // the air holds it back; it lies on the body and goes around it; what comes up from below spreads instead of getting shorter
    off.copy(this.mass.x).addScaledVector(this.mass.v, -0.011).sub(rest).clampLength(0, this.most * 1.3);
    const into = off.dot(away), aside = Math.sqrt(Math.max(0, off.lengthSq() - into * into));
    if (this.tight) off.addScaledVector(away, Math.max(0, -into) + aside * 0.22);
    off.add(rest).sub(top);
    const short = this.long - off.length();
    if (short > 0) off.addScaledVector(away, short * (this.tight ? 0.7 : 0.35));
    off.multiplyScalar(this.long / Math.max(1e-3, off.length())).add(top).sub(rest);
  }
  jump(): void { this.mass.reset(); }
}

/** Everything of one kind that hangs on one bone: a hem with four sides, or hair with its tips. */
class Hanging {
  private bone: Bone;
  private strips: Strip[];
  private u: ClothUniforms;
  /** from the space of the bone to that of the bind pose */
  private bind = new Quaternion();
  private was = new Vector3();

  constructor(bone: Bone, bind: Matrix4, strips: Strip[], u: ClothUniforms) {
    this.bone = bone; this.strips = strips; this.u = u;
    this.bind.setFromRotationMatrix(bind);
    const back = new Matrix4().copy(bind).invert();
    for (const m of strips) { m.at.applyMatrix4(back); m.root.applyMatrix4(back); m.out.transformDirection(back); }
  }
  step(dt: number): void {
    const world = this.bone.matrixWorld;
    world.decompose(va, qa, vb);
    if (va.distanceToSquared(this.was) > 0.6) for (const m of this.strips) m.jump();
    this.was.copy(va);
    up.set(0, 1, 0).applyQuaternion(qb.copy(this.bind).invert()).applyQuaternion(qa); // the top of the bind pose, carried by the bone
    const home = qb.copy(qa).invert().premultiply(this.bind), e = this.u.uHem.value.elements;
    for (let k = 0; k < 4; k++) {
      if (k < this.strips.length) { this.strips[k].step(world, dt); off.applyQuaternion(home); }
      e[k * 4] = off.x; e[k * 4 + 1] = off.y; e[k * 4 + 2] = off.z;
    }
  }
  set(x: number, y: number, z: number, flare: number): void {
    const e = this.u.uHem.value.elements;
    for (let k = 0; k < 4; k++) { e[k * 4] = x + (k === 2 ? flare : k === 3 ? -flare : 0); e[k * 4 + 1] = y; e[k * 4 + 2] = z + (k === 0 ? flare : k === 1 ? -flare : 0); }
  }
}

/** Extent of what hangs, seen from above, and its mean height. */
class Ends {
  x0 = 9; x1 = -9; z0 = 9; z1 = -9; low = Infinity;
  private sum = 0;
  n = 0;
  add(p: BufferGeometry['attributes'][string], s: BufferGeometry['attributes'][string], from: number): this {
    for (let i = 0; i < p.count; i++) if (s.getX(i) > from) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      this.x0 = Math.min(this.x0, x); this.x1 = Math.max(this.x1, x); this.z0 = Math.min(this.z0, z); this.z1 = Math.max(this.z1, z); this.low = Math.min(this.low, y); this.sum += y; this.n++;
    }
    return this;
  }
  get x() { return (this.x0 + this.x1) / 2; }
  get z() { return (this.z0 + this.z1) / 2; }
  get y() { return this.sum / this.n; }
}

/** The moving clothes and hair of one figure. */
export class Cloth {
  private parts: Hanging[] = [];
  private grounds: ClothUniforms[];

  /** Looks for everything that hangs in the bind pose. */
  constructor(meshes: readonly SkinnedMesh[], bone: (name: string) => Bone, bind: ReadonlyMap<string, Matrix4>, hem: ClothUniforms, hair: ClothUniforms | null) {
    this.grounds = hair ? [hem, hair] : [hem];
    const pelvis = new Vector3().setFromMatrixPosition(bind.get('pelvis')!), nape = new Vector3().setFromMatrixPosition(bind.get('neck_01')!), hems = new Ends();
    const side = (x: number, y: number, z: number, top: number, ox: number, oz: number, w: number, d: number, most: number, tight = false) => new Strip(new Vector3(x, y, z), new Vector3(x, top, z), new Vector3(ox, 0, oz), w, d, most, tight);
    for (const m of meshes) {
      const s = m.geometry.attributes._sway, p = m.geometry.attributes.position;
      if (!s) continue;
      if (!/hair/.test(m.name)) { hems.add(p, s, 0.8); continue; }
      const tips = new Ends().add(p, s, 0.5);
      if (!hair || !tips.n) continue;
      if (tips.z1 > nape.z) {
        // a bob hangs around the neck: every side of it swings on the head and stays outside
        const { x0, x1, z0, z1, x, y, z } = tips, top = y + 0.12;
        hair.uHemAt.value.set(x, z);
        this.parts.push(new Hanging(bone('head'), bind.get('head')!, [side(x, y, z1, top, 0, 1, 10.5, 0.34, 0.035, true), side(x, y, z0, top, 0, -1, 9.5, 0.34, 0.05, true), side(x1, y, z, top, 1, 0, 10, 0.34, 0.045, true), side(x0, y, z, top, -1, 0, 10, 0.34, 0.045, true)], hair));
        continue;
      }
      const ends = new Ends().add(p, s, 0.85);
      hair.uHemAt.value.set(0, 1); // all of it hangs behind the body
      this.parts.push(new Hanging(bone('spine_03'), bind.get('spine_03')!, [side(0, ends.low, ends.z, nape.y, 0, -1, 6.4, 0.3, 0.27, true)], hair));
    }
    if (!hems.n) return;
    const { x0, x1, z0, z1, x, z } = hems, y = Math.min(hems.y, pelvis.y), waist = Math.max(y + 0.16, pelvis.y + 0.07);
    hem.uHemAt.value.set(x, z);
    // the open front is light and quick, the back heavy
    this.parts.push(new Hanging(bone('pelvis'), bind.get('pelvis')!, [side(x, y, z1, waist, 0, 1, 13.5, 0.3, 0.12), side(x, y, z0, waist, 0, -1, 11.5, 0.36, 0.12), side(x1, y, z, waist, 1, 0, 12.5, 0.33, 0.085), side(x0, y, z, waist, -1, 0, 12.5, 0.33, 0.085)], hem));
  }
  /** Needs the world matrices of the current pose. `dt` = 0 freezes the cloth together with the body. `floor` is given in the space of the figure. */
  step(dt: number, floor = NOWHERE): void { for (const p of this.parts) p.step(dt); for (const u of this.grounds) u.uGround.value = Math.max(NOWHERE, floor); }
  /** For pictures of one moment: a blown hem. */
  set(x: number, y: number, z: number, flare: number): void { for (const p of this.parts) p.set(x, y, z, flare); }
}
