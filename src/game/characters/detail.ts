import { type BufferGeometry, type Mesh, type Object3D, type PerspectiveCamera, type SkinnedMesh, Sphere, Uint16BufferAttribute, Uint32BufferAttribute, Vector3, Vector4, type WebGLRenderer } from 'three';

/**
 * Levels of detail for the figures. A sculpted figure has about 40,000 triangles; from across the square most of them are smaller than a pixel.
 * Every level is a list of triangles over the same vertices, made once when a model is loaded and kept one after the other in one index buffer, so a
 * figure changes its level from picture to picture without a second mesh, a second skeleton or a download.
 */
interface Range { start: number; count: number; /** how far the surface is off, in metres */ off: number }

/** largest deviation of each further level in metres */
const STEPS = [0.0013, 0.0035, 0.009];
/** a deviation of less than this many pixels is not seen; in a face the eye notices far less */
const UNSEEN = 0.7, FACE = 0.25;
/** a figure reaches no further from its pelvis than this, in any pose */
const REACH = 1.4;

const detail = (g: BufferGeometry) => g.userData.detail as Range[] | undefined;

/**
 * Where mouth and sleeves were cut open a few corners of the models have no normal at all. The graphics chip divides by its length, and the whole
 * triangle has no colour any more: a black spot that comes and goes. Such a corner takes the direction of the faces around it, or of its neighbours.
 */
export function mendNormals(g: BufferGeometry): number {
  const p = g.attributes.position, n = g.attributes.normal, index = g.index, lost = new Map<number, readonly [faces: Vector3, beside: Vector3]>();
  if (!n || !index) return 0;
  for (let i = 0; i < n.count; i++) if (n.getX(i) ** 2 + n.getY(i) ** 2 + n.getZ(i) ** 2 < 1e-3) lost.set(i, [new Vector3(), new Vector3()]);
  if (!lost.size) return 0;
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), sum = new Vector3();
  for (let t = 0; t < index.count; t += 3) {
    const tri = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    if (!tri.some((i) => lost.has(i))) continue;
    a.fromBufferAttribute(p, tri[0]); b.fromBufferAttribute(p, tri[1]).sub(a); c.fromBufferAttribute(p, tri[2]).sub(a); b.cross(c);
    sum.set(0, 0, 0); for (const i of tri) sum.add(c.fromBufferAttribute(n, i));
    for (const i of tri) { const l = lost.get(i); if (l) { l[0].add(b); l[1].add(sum); } }
  }
  for (const [i, [faces, beside]] of lost) {
    const v = (faces.lengthSq() > 1e-16 ? faces : beside.lengthSq() > 1e-6 ? beside : faces.set(0, 0, 1)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  n.needsUpdate = true;
  return lost.size;
}

/** Mends the normals and adds the levels to every skin below `scene`. Where WebAssembly is missing or forbidden the figures simply keep all their triangles. */
export async function refine(scene: Object3D): Promise<void> {
  scene.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) mendNormals((o as SkinnedMesh).geometry); });
  const { MeshoptSimplifier: tool } = await import('three/examples/jsm/libs/meshopt_simplifier.module.js');
  if (!tool.supported || !await tool.ready.then(() => true, () => false)) return;
  scene.traverse((o) => {
    const g = (o as SkinnedMesh).geometry as BufferGeometry | undefined, index = g?.index;
    if (!(o as SkinnedMesh).isSkinnedMesh || !g || !index || detail(g)) return;
    const p = g.attributes.position, n = g.attributes.normal, place = new Float32Array(p.count * 3), normal = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { place.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3); normal.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3); }
    let last: Uint32Array<ArrayBuffer> = Uint32Array.from(index.array);
    const lists = [last], ranges: Range[] = [{ start: 0, count: last.length, off: 0 }];
    for (const off of STEPS) {
      // open edges stay where they are: that is where face and body meet
      const [less] = tool.simplifyWithAttributes(last, place, 3, normal, 3, [0.01, 0.01, 0.01], null, 0, off, ['LockBorder', 'ErrorAbsolute']);
      if (less.length > last.length * 0.8) continue;
      const end = ranges[ranges.length - 1];
      ranges.push({ start: end.start + end.count, count: less.length, off }); lists.push(less); last = less;
    }
    const all = new (p.count > 65535 ? Uint32Array : Uint16Array)(ranges.reduce((s, r) => s + r.count, 0));
    for (const [i, r] of ranges.entries()) all.set(lists[i], r.start);
    g.setIndex(p.count > 65535 ? new Uint32BufferAttribute(all, 1) : new Uint16BufferAttribute(all, 1));
    g.userData.detail = ranges; g.setDrawRange(0, ranges[0].count);
  });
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
  const levels = detail(m.geometry);
  if (levels) m.onBeforeRender = () => m.geometry.setDrawRange(levels[levels.length - 1].start, levels[levels.length - 1].count);
}
