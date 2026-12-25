import { ImageBitmapLoader, LinearFilter, LinearMipmapLinearFilter, type Mesh, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { refine } from '@/game/characters/detail';
import { assetUrl } from '@/services/assetUrl';

export { assetUrl };

export class AssetError extends Error {
  readonly path: string;
  constructor(path: string, cause: unknown) {
    super(`Datei konnte nicht geladen werden: ${path}`, { cause });
    this.path = path;
  }
}

async function retry<T>(path: string, load: () => Promise<T>): Promise<T> {
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try { return await load(); } catch (e) { last = e; await new Promise((r) => setTimeout(r, 250 * 3 ** i)); }
  }
  throw new AssetError(path, last);
}

const gltf = new GLTFLoader();
/** Models that have been read, how many figures are made of them, and whether they are to stay when there are none. */
const models = new Map<string, { gltf: Promise<GLTF>; users: number; kept: boolean }>();
const textures = new Map<string, { tex: Promise<Texture>; users: number }>();

let maxTexture = 2048;
let anisotropy = 4;
export function setTextureLimits(size: number, aniso: number) { maxTexture = size; anisotropy = aniso; }

/** Whoever asks for a model gives it back with `releaseModel`. */
export function loadModel(path: string): Promise<GLTF> {
  let e = models.get(path);
  if (!e) {
    const made = e = { gltf: retry(path, async () => { const g = await gltf.loadAsync(assetUrl(path)); await refine(g.scene); return g; }), users: 0, kept: true };
    e.gltf.catch(() => { if (models.get(path) === made) models.delete(path); }); // the next one who asks tries again
    models.set(path, e);
  }
  e.users++; e.kept = true;
  return e.gltf;
}
/** The graphics chip only gets its memory back when it is told so. */
function dropModel(path: string) {
  const e = models.get(path)!;
  models.delete(path);
  e.gltf.then((g) => g.scene.traverse((o) => (o as Mesh).geometry?.dispose()), () => { /* never arrived */ });
}
export function releaseModel(path: string) {
  const e = models.get(path);
  if (e && --e.users <= 0 && !e.kept) dropModel(path);
}

export interface TextureOptions { srgb?: boolean; repeat?: number; /** smallest size this picture may be reduced to on low quality levels */ min?: number; /** largest size that is of any use where it is seen */ max?: number }

/** Shared, reference-counted texture. Large images are downscaled while decoding on low quality levels. */
export function loadTexture(name: string, o: TextureOptions = {}): Promise<Texture> {
  const path = `assets/textures/${name}.webp`;
  const limit = Math.min(Math.max(maxTexture, o.min ?? 0), o.max ?? Infinity);
  const key = `${path}|${limit}|${o.srgb ?? true}|${o.repeat ?? 0}`;
  let e = textures.get(key);
  if (!e) {
    const tex = retry(path, async () => {
      const loader = new ImageBitmapLoader();
      loader.setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      let img = await loader.loadAsync(assetUrl(path));
      if (img.width > limit) {
        const small = await createImageBitmap(img, { resizeWidth: limit, resizeHeight: limit, resizeQuality: 'high', premultiplyAlpha: 'none' });
        img.close();
        img = small;
      }
      const t = new Texture(img);
      t.name = key;
      t.flipY = false;
      t.colorSpace = o.srgb === false ? NoColorSpace : SRGBColorSpace;
      t.minFilter = LinearMipmapLinearFilter;
      t.magFilter = LinearFilter;
      t.anisotropy = anisotropy;
      if (o.repeat) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(o.repeat, o.repeat); }
      t.needsUpdate = true;
      return t;
    });
    e = { tex, users: 0 };
    tex.catch(() => textures.delete(key));
    textures.set(key, e);
  }
  e.users++;
  return e.tex;
}

export function releaseTexture(t: Texture | null | undefined) {
  if (!t) return;
  const e = textures.get(t.name);
  if (!e || --e.users > 0) return;
  textures.delete(t.name);
  t.dispose();
  (t.image as ImageBitmap | null)?.close?.();
}

/** Drops the models that are not needed for the next fight; those of figures that are still there go together with the last of them. */
export function pruneModels(keep: string[]) {
  for (const [path, e] of [...models]) { e.kept = keep.includes(path); if (!e.kept && e.users <= 0) dropModel(path); }
}
