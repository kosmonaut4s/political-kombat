import { ImageBitmapLoader, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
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
const models = new Map<string, Promise<GLTF>>();
const textures = new Map<string, { tex: Promise<Texture>; users: number }>();

let maxTexture = 2048;
let anisotropy = 4;
export function setTextureLimits(size: number, aniso: number) { maxTexture = size; anisotropy = aniso; }

export function loadModel(path: string): Promise<GLTF> {
  let p = models.get(path);
  if (!p) {
    p = retry(path, async () => { const g = await gltf.loadAsync(assetUrl(path)); await refine(g.scene); return g; });
    p.catch(() => models.delete(path));
    models.set(path, p);
  }
  return p;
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

/** Drops parsed models that are not needed for the next fight. */
export function pruneModels(keep: string[]) {
  for (const k of models.keys()) if (!keep.includes(k)) models.delete(k);
}
