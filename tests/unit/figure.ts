import { readFileSync } from 'node:fs';
import { Bone, BufferAttribute, BufferGeometry, Matrix4, Object3D, Skeleton, SkinnedMesh } from 'three';
import { type Measures, PoseRig } from '@/game/animation/PoseRig';
import type { CharacterConfig } from '@/game/characters/types';

interface Gltf {
  nodes: { name: string; translation?: [number, number, number]; children?: number[]; mesh?: number; extras?: { height?: number } }[];
  meshes: { primitives: { attributes: Record<'POSITION' | 'NORMAL' | 'JOINTS_0' | 'WEIGHTS_0', number>; indices: number }[] }[];
  skins: { joints: number[]; inverseBindMatrices: number }[];
  accessors: { bufferView: number; byteOffset?: number; count: number; componentType: number }[];
  bufferViews: { byteOffset?: number }[];
  scenes: { extras?: { height?: number; measures?: Measures } }[];
}

export interface Figure { rig: PoseRig; root: Object3D; meshes: SkinnedMesh[]; height: number }

/** Skeleton, skin and body volume of a figure, read straight from its model file: everything that moves, without a browser. `anew`: measured from the skin instead of taken from the file. */
export function openFigure(c: Pick<CharacterConfig, 'model'>, anew = false): Figure {
  const file = readFileSync(new URL(`../../public/assets/characters/${c.model.split('/').pop()}`, import.meta.url));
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
    g.setAttribute('normal', new BufferAttribute(new Int8Array(bytes(a.NORMAL, 4)), 4, true));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(bytes(a.JOINTS_0, 4)), 4));
    g.setAttribute('skinWeight', new BufferAttribute(new Uint8Array(bytes(a.WEIGHTS_0, 4)), 4, true));
    const mesh = new SkinnedMesh(g); mesh.name = n.name; mesh.bind(skeleton, new Matrix4()); return mesh;
  });
  const height = [...doc.nodes, ...doc.scenes].map((x) => x.extras?.height).find((h) => typeof h === 'number') ?? 1.75, rig = new PoseRig(root, height, bind);
  const known = doc.scenes[0].extras?.measures;
  if (known && !anew) rig.know(known); else rig.measure(meshes);
  return { rig, root, meshes, height };
}
export const loadFigure = (c: CharacterConfig): PoseRig => openFigure(c).rig;
