import { type BufferAttribute, type BufferGeometry, type Mesh, type Object3D, type PerspectiveCamera, type SkinnedMesh, Sphere, Uint16BufferAttribute, Uint32BufferAttribute, Vector3, Vector4, type WebGLRenderer } from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Levels of detail for the figures. A sculpted figure has about 40,000 triangles; from across the square most of them are smaller than a pixel.
 * Every level is a list of triangles over the same vertices. `tools/characters/finish.mjs` has worked them out and written them into the model; here
 * they come one after the other into one index buffer, so a figure changes its level from picture to picture without a second mesh or a second skeleton.
 */
interface Range { start: number; count: number; /** how far the surface is off, in metres */ off: number }

/** a deviation of less than this many pixels is not seen; in a face the eye notices far less */
const UNSEEN = 0.7, FACE = 0.25;
/** a figure reaches no further from its pelvis than this, in any pose */
const REACH = 1.4;

const detail = (g: BufferGeometry) => g.userData.detail as Range[] | undefined;

/** Lists of triangles from fine to coarse, with how far each of them is off: they share one index buffer, and the first one is shown. */
export function setLevels(g: BufferGeometry, lists: readonly { list: ArrayLike<number>; off: number }[]): void {
  const wide = g.attributes.position.count > 65535, all = new (wide ? Uint32Array : Uint16Array)(lists.reduce((s, l) => s + l.list.length, 0)), ranges: Range[] = [];
  let start = 0;
  for (const { list, off } of lists) { all.set(list, start); ranges.push({ start, count: list.length, off }); start += list.length; }
  g.setIndex(wide ? new Uint32BufferAttribute(all, 1) : new Uint16BufferAttribute(all, 1));
  g.userData.detail = ranges; g.setDrawRange(0, ranges[0].count);
}

/** Takes the levels of a model that has just been read. A model without any is drawn with all its triangles from everywhere. */
export async function readLevels({ scene, parser }: Pick<GLTF, 'scene' | 'parser'>): Promise<void> {
  const skins: BufferGeometry[] = [];
  scene.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) skins.push((o as SkinnedMesh).geometry); });
  await Promise.all(skins.map(async (g) => {
    const more = g.userData.levels as { indices: number; off: number }[] | undefined;
    if (!more || !g.index || detail(g)) return;
    const lists = await Promise.all(more.map(async (l) => ({ list: (await parser.getDependency('accessor', l.indices) as BufferAttribute).array, off: l.off })));
    setLevels(g, [{ list: g.index.array, off: 0 }, ...lists]);
  }));
}

const view = new Vector4(), at = new Vector3(), from = new Vector3();

/** What a figure needs so that only as much of it is drawn as can be seen: a sphere around it, and the level for each camera. */
export class Detail {
  private sphere = new Sphere(new Vector3(), REACH);
  private meshes: readonly SkinnedMesh[];

  constructor(meshes: readonly SkinnedMesh[]) {
    this.meshes = meshes;
    for (const m of meshes) {
      // the bounds of the bind pose are useless during acrobatics, so all parts share a sphere that follows the pelvis
      m.boundingSphere = this.sphere; m.frustumCulled = true;
      const levels = detail(m.geometry);
      if (!levels) continue;
      const most = /^m_face/.test(m.name) ? FACE : UNSEEN, show = (r: Range) => m.geometry.setDrawRange(r.start, r.count);
      m.onBeforeRender = (r: WebGLRenderer, _scene, camera) => {
        const p = camera as PerspectiveCamera;
        if (!p.isPerspectiveCamera) { show(levels[0]); return; }
        at.copy(this.sphere.center).applyMatrix4(m.matrixWorld); from.setFromMatrixPosition(p.matrixWorld);
        const pixels = (r.getCurrentViewport(view).w * p.projectionMatrix.elements[5]) / (2 * Math.max(0.6, at.distanceTo(from) - 0.4));
        let best = levels[0];
        for (const l of levels) if (l.off * pixels < most) best = l;
        show(best);
      };
      // a shadow is softer than any of the levels is coarse
      m.onBeforeShadow = () => show(levels[Math.min(2, levels.length - 1)]);
    }
  }

  /** Call when the pose of the picture is set. */
  follow(pelvis: Object3D) {
    if (this.meshes.length) this.sphere.center.setFromMatrixPosition(pelvis.matrixWorld).applyMatrix4(this.meshes[0].bindMatrixInverse);
  }
}

/** For copies of a figure that are only seen as a glimmer. */
export function coarse(m: Mesh) {
  // what is not drawn at all from far away has an empty last level
  const last = detail(m.geometry)?.findLast((l) => l.count > 0);
  if (last) m.onBeforeRender = () => m.geometry.setDrawRange(last.start, last.count);
}
