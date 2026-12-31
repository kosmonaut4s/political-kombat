import { type BufferGeometry, Float32BufferAttribute, type Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetUrl } from '@/services/assetUrl';

const files = new Map<string, Promise<(name: string) => BufferGeometry>>();
/** The pieces of a model by their names, read only once. The places are whole numbers in the file; here they are metres from the middle of the whole. */
export const pieces = (url: string): Promise<(name: string) => BufferGeometry> => {
  const now = files.get(url) ?? new GLTFLoader().loadAsync(assetUrl(url)).then(({ scene }) => {
    const all = new Map<string, BufferGeometry>(); scene.updateMatrixWorld();
    scene.traverse((o) => { if (!(o as Mesh).isMesh) return; const { geometry: g } = o as Mesh, p = g.attributes.position, at = new Float32Array(p.count * 3), v = new Vector3(); for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(at, i * 3); g.setAttribute('position', new Float32BufferAttribute(at, 3)); all.set(o.name, g); });
    return (name: string) => { const g = all.get(name); if (!g) throw new Error(`Modell fehlt: ${name}`); return g; };
  }).catch((e: unknown) => { files.delete(url); throw e; });
  files.set(url, now); return now;
};
