import { readFileSync } from 'node:fs';
import { Bone, BufferAttribute, BufferGeometry, Matrix4, Object3D, Skeleton, SkinnedMesh } from 'three';
import { type Measures, PoseRig } from '@/game/animation/PoseRig';
import { type HandSource, wearHands } from '@/game/characters/hands';
import type { CharacterConfig } from '@/game/characters/types';
import { wearWatch } from '@/game/characters/watch';

interface Gltf {
  nodes: { name: string; translation?: [number, number, number]; children?: number[]; mesh?: number; extras?: { height?: number; face?: { frame: number[]; eyes?: Record<string, Eye> } } }[];
  meshes: { primitives: { attributes: Record<'POSITION' | 'NORMAL' | 'JOINTS_0' | 'WEIGHTS_0', number> & { _SWAY?: number }; indices: number }[] }[];
  skins: { joints: number[]; inverseBindMatrices: number }[];
  accessors: { bufferView: number; byteOffset?: number; count: number; componentType: number; sparse?: { count: number; indices: { bufferView: number }; values: { bufferView: number } } }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  scenes: { extras?: { height?: number; measures?: Measures } }[];
}

export interface Eye { /** its middle and half its width, in millimetres of the face */ center: [number, number, number]; half: number }
export interface Figure { rig: PoseRig; root: Object3D; /** the body, its hands last */ meshes: SkinnedMesh[]; watch: SkinnedMesh | null; height: number; /** three rows of four that turn the bind pose into millimetres of the face: x to its left, y up, z out of it, from a point between the eyes */ face: number[] | null; eyes: Eye[] }

let source: HandSource | null = null;
/** The hands as they are stored, without the loader of the browser. */
export function openHands(): HandSource {
  if (source) return source;
  const file = readFileSync(new URL('../../public/assets/characters/hands.glb', import.meta.url)), size = file.readUInt32LE(12), start = 28 + size;
  const doc = JSON.parse(file.toString('utf8', 20, 20 + size)) as { nodes: { extras: HandSource['info'] }[]; meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[]; accessors: { bufferView: number; count: number; componentType: number; type: string; normalized?: boolean }[]; bufferViews: { byteOffset: number; byteStride?: number }[] };
  const read = (i: number) => {
    const a = doc.accessors[i], b = doc.bufferViews[a.bufferView], wide = { 5120: 1, 5121: 1, 5122: 2, 5123: 2 }[a.componentType]!, n = (b.byteStride ?? 0) / wide || { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type]!, at = file.byteOffset + start + b.byteOffset, raw = file.buffer.slice(at, at + a.count * n * wide);
    return new BufferAttribute(a.componentType === 5120 ? new Int8Array(raw) : a.componentType === 5121 ? new Uint8Array(raw) : a.componentType === 5122 ? new Int16Array(raw) : new Uint16Array(raw), n, a.normalized);
  };
  const { primitives } = doc.meshes[0], g = new BufferGeometry(), name: Record<string, string> = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', JOINTS_0: 'skinIndex', WEIGHTS_0: 'skinWeight' };
  for (const [k, i] of Object.entries(primitives[0].attributes)) g.setAttribute(name[k] ?? k.toLowerCase(), read(i));
  return source = { geometry: g, levels: primitives.map((p) => read(p.indices).array), info: doc.nodes[0].extras };
}

/** The figures of the roster and the heroes lie in public/, those of the story as text in brand/. */
const readModel = (model: string): Buffer => (model.startsWith('assets/story/') ? Buffer.from(readFileSync(new URL(`../../brand/${model}.b64`, import.meta.url), 'utf8'), 'base64') : readFileSync(new URL(`../../public/${model}`, import.meta.url)));
/** Skeleton, skin and body volume of a figure, read straight from its model file: everything that moves, without a browser. `anew`: measured from the skin instead of taken from the file. */
export function openFigure(c: Pick<CharacterConfig, 'model' | 'look'>, anew = false): Figure {
  const file = readModel(c.model);
  const size = file.readUInt32LE(12), doc = JSON.parse(file.toString('utf8', 20, 20 + size)) as Gltf, start = 28 + size;
  const bytes = (i: number, length: number) => { const a = doc.accessors[i], at = start + (doc.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0); return file.buffer.slice(file.byteOffset + at, file.byteOffset + at + a.count * length); };
  const joints = new Set(doc.skins[0].joints), nodes = doc.nodes.map((n, i) => { const o = joints.has(i) ? new Bone() : new Object3D(); o.name = n.name; o.position.set(...(n.translation ?? [0, 0, 0])); return o; });
  doc.nodes.forEach((n, i) => n.children?.forEach((k) => nodes[i].add(nodes[k])));
  const root = new Object3D(); for (const o of nodes) if (!o.parent) root.add(o);
  const m = new Float32Array(bytes(doc.skins[0].inverseBindMatrices, 64)), bones = doc.skins[0].joints.map((i) => nodes[i] as Bone), inverse = bones.map((_, i) => new Matrix4().fromArray(m, i * 16));
  const skeleton = new Skeleton(bones, inverse), bind = new Map(bones.map((b, i) => [b.name, inverse[i].clone().invert()] as const));
  const meshes = doc.nodes.filter((n) => n.mesh !== undefined).map((n) => {
    const { attributes: a, indices } = doc.meshes[n.mesh!].primitives[0], g = new BufferGeometry(), wide = doc.accessors[indices].componentType === 5125;
    g.setIndex(new BufferAttribute(wide ? new Uint32Array(bytes(indices, 4)) : new Uint16Array(bytes(indices, 2)), 1));
    g.setAttribute('position', new BufferAttribute(new Float32Array(bytes(a.POSITION, 12)), 3));
    g.setAttribute('normal', doc.accessors[a.NORMAL].componentType === 5126 ? new BufferAttribute(new Float32Array(bytes(a.NORMAL, 12)), 3) : new BufferAttribute(new Int8Array(bytes(a.NORMAL, 4)), 4, true));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(bytes(a.JOINTS_0, 4)), 4));
    g.setAttribute('skinWeight', new BufferAttribute(new Uint8Array(bytes(a.WEIGHTS_0, 4)), 4, true));
    // how freely every corner hangs; most of them do not and are left out of the file
    const sway = a._SWAY === undefined ? null : doc.accessors[a._SWAY];
    if (sway?.sparse) {
      const { count, indices: i, values } = sway.sparse, from = (v: number) => file.byteOffset + start + (doc.bufferViews[v].byteOffset ?? 0), at = new Uint16Array(file.buffer.slice(from(i.bufferView), from(i.bufferView) + count * 2)), some = new Uint8Array(file.buffer, from(values.bufferView), count), all = new Uint8Array(sway.count);
      at.forEach((k, j) => { all[k] = some[j]; }); g.setAttribute('_sway', new BufferAttribute(all, 1, true));
    } else if (sway) { const step = doc.bufferViews[sway.bufferView].byteStride ?? 1; g.setAttribute('_sway', new BufferAttribute(new Uint8Array(bytes(a._SWAY!, step)).filter((_, i) => i % step === 0), 1, true)); }
    const mesh = new SkinnedMesh(g); mesh.name = n.name; mesh.bind(skeleton, new Matrix4()); return mesh;
  });
  root.add(...meshes);
  const hands = 'iris' in c.look ? wearHands(root, openHands(), c.look.hands) : null, watch = 'iris' in c.look && c.look.watch ? wearWatch(root, c.look.watch) : null;
  const height = [...doc.nodes, ...doc.scenes].map((x) => x.extras?.height).find((h) => typeof h === 'number') ?? 1.75, rig = new PoseRig(root, height, bind);
  const known = doc.scenes[0].extras?.measures;
  // wings, horns and capes are no part of the body, see CharacterModel.ts
  if (known && !anew) rig.know(known); else rig.measure(meshes.filter((m) => !m.name.startsWith('m_x_')));
  if (hands) meshes.push(hands);
  const face = doc.nodes.find((n) => n.extras?.face)?.extras!.face;
  return { rig, root, meshes, watch, height, face: face?.frame ?? null, eyes: Object.values(face?.eyes ?? {}) };
}
export const loadFigure = (c: CharacterConfig): PoseRig => openFigure(c).rig;
