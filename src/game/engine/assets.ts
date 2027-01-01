import { BufferAttribute, type BufferGeometry, DefaultLoadingManager, LinearFilter, LinearMipmapLinearFilter, type Mesh, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { readLevels } from '@/game/characters/detail';
import { tr } from '@/i18n';
import { assetUrl } from '@/services/assetUrl';

export { assetUrl };

export class AssetError extends Error {
  readonly path: string;
  constructor(path: string, cause: unknown) {
    super(tr('Datei konnte nicht geladen werden: {path}', { path }), { cause });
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

/** Files that will be asked for in a moment and are on their way already, each for whoever comes first. */
const ahead = new Map<string, Promise<Blob>>();
async function download(url: string): Promise<Blob> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.blob();
}
/** Begins to fetch files whose turn only comes when something else is finished. On a slow line that something else is what they would wait for. */
export function fetchAhead(paths: readonly string[]) {
  for (const path of paths) {
    const url = assetUrl(path);
    if (ahead.has(url) || models.has(path) || [...textures.keys()].some((k) => k.startsWith(`${path}|`))) continue;
    const file = download(url);
    file.catch(() => { if (ahead.get(url) === file) ahead.delete(url); });
    ahead.set(url, file);
  }
}
export function readFile(url: string): Promise<Blob> {
  const file = ahead.get(url);
  if (!file) return download(url);
  ahead.delete(url);
  return file.catch(() => download(url));
}

const gltf = new GLTFLoader();
/** Models that have been read, how many figures are made of them, and whether they are to stay when there are none. */
const models = new Map<string, { gltf: Promise<GLTF>; users: number; kept: boolean }>();
const textures = new Map<string, { tex: Promise<Texture>; users: number }>();

let maxTexture = 2048;
let anisotropy = 4;
export function setTextureLimits(size: number, aniso: number) { maxTexture = size; anisotropy = aniso; }

/** Keeps the numbers of the bones as fractions. With whole ones Direct3D makes every program over again when something is first drawn with it, 70 ms each, and a figure has thirteen of them. */
export function floatBones(g?: BufferGeometry) {
  const b = g?.attributes.skinIndex; if (!g || !b || b.array instanceof Float32Array) return;
  g.setAttribute('skinIndex', new BufferAttribute(Float32Array.from({ length: b.count * 4 }, (_, i) => b.getComponent(i >> 2, i & 3)), 4));
}

/** Whoever asks for a model gives it back with `releaseModel`. */
export function loadModel(path: string): Promise<GLTF> {
  let e = models.get(path);
  if (!e) {
    const made = e = { gltf: retry(path, async () => { const g = await gltf.parseAsync(await (await readFile(assetUrl(path))).arrayBuffer(), ''); g.scene.traverse((o) => floatBones((o as Mesh).geometry)); await readLevels(g); return g; }), users: 0, kept: true };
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
  e.gltf.then((g) => g.scene.traverse((o) => {
    const { geometry, material } = o as Mesh;
    geometry?.dispose();
    // figures with their own look bring their pictures along
    if (material) for (const v of [material].flat().flatMap((m) => Object.values(m))) if (v instanceof Texture) v.dispose();
  }), () => { /* never arrived */ });
}
export function releaseModel(path: string) {
  const e = models.get(path);
  if (e && --e.users <= 0 && !e.kept) dropModel(path);
}

export interface TextureOptions { srgb?: boolean; repeat?: number; /** smallest size this picture may be reduced to on low quality levels */ min?: number; /** largest size that is of any use where it is seen */ max?: number }

/** Width of a WebP picture, from its first bytes; 0 when they say nothing about it. */
export function widthOf(b: Uint8Array): number {
  const kind = String.fromCharCode(...b.subarray(12, 16)), at = (i: number, n: number) => { let v = 0; for (let k = n - 1; k >= 0; k--) v = v * 256 + (b[i + k] ?? 0); return v; };
  return kind === 'VP8 ' ? at(26, 2) % 16384 : kind === 'VP8L' ? (at(21, 4) % 16384) + 1 : kind === 'VP8X' ? at(24, 3) + 1 : 0;
}
/** Reads a picture and makes it smaller in the same go. Browsers do that beside the page; a picture that is already there they shrink on the spot, and everything waits. */
async function readPicture(url: string, limit: number): Promise<ImageBitmap> {
  const file = await readFile(url), wide = widthOf(new Uint8Array(await file.slice(0, 32).arrayBuffer())), as: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  return createImageBitmap(file, wide > limit ? { ...as, resizeWidth: limit, resizeHeight: limit, resizeQuality: 'high' } : as);
}

/** A sheet of paint for the city. It is unpacked and turned over beside the page: a plain picture is unpacked only when the chip wants it, and everything waits up to 0.1 s for that. `size`: how much of its width stays. */
export async function readSheet(url: string, flipY = true, size = 1): Promise<Texture> {
  // whoever waits until all is there counts this one as well
  DefaultLoadingManager.itemStart(url);
  try {
    const file = await readFile(url), as: ImageBitmapOptions = { imageOrientation: flipY ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
    const map = await createImageBitmap(file, size < 1 ? { ...as, resizeWidth: Math.round(widthOf(new Uint8Array(await file.slice(0, 32).arrayBuffer())) * size), resizeQuality: 'high' } : as), t = new Texture<ImageBitmap | HTMLImageElement>(map); t.flipY = false; t.needsUpdate = true;
    // unpacked they are 350 MB: once the chip has it, only the file stays, for the case that the chip loses it
    t.onUpdate = () => {
      t.onUpdate = null; const packed = new Image(), at = URL.createObjectURL(file); packed.onerror = () => URL.revokeObjectURL(at);
      packed.onload = () => { URL.revokeObjectURL(at); map.close(); t.image = packed; t.flipY = flipY; }; packed.src = at;
    };
    return t;
  } finally { DefaultLoadingManager.itemEnd(url); }
}

/** Shared, reference-counted texture. Large images are downscaled while decoding on low quality levels. */
export function loadTexture(name: string, o: TextureOptions = {}): Promise<Texture> {
  const path = `assets/textures/${name}.webp`;
  const limit = Math.min(Math.max(maxTexture, o.min ?? 0), o.max ?? Infinity);
  const key = `${path}|${limit}|${o.srgb ?? true}|${o.repeat ?? 0}`;
  let e = textures.get(key);
  if (!e) {
    const tex = retry(path, async () => {
      const t = new Texture(await readPicture(assetUrl(path), limit));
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
  // how sharp a picture stays at a slant goes by the quality level, and one that is still here may come from another level: it only has to go to the chip again
  e.tex.then((t) => { if (t.anisotropy !== anisotropy) { t.anisotropy = anisotropy; t.needsUpdate = true; } }, () => { /* never arrived */ });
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
