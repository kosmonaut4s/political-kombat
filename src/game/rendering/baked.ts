import { type BufferGeometry, type Material, type Mesh, PMREMGenerator, type Scene, type Texture, type WebGLRenderer, type WebGLRenderTarget } from 'three';

/**
 * Light that the graphics chip has worked out from a small stand-in scene. It is the only thing in the game that exists nowhere but on the chip: models and
 * pictures are sent there again by themselves when it has lost its memory, this has to be worked out anew. Without that everything would stand in the dark.
 */
interface Baked { stand: Scene; target: WebGLRenderTarget; blur: number; far: number }
const all = new Set<Baked>(), later = new WeakMap<Texture, Texture>();

function paint(r: WebGLRenderer, stand: Scene, blur: number, far: number): WebGLRenderTarget {
  const gen = new PMREMGenerator(r), target = gen.fromScene(stand, blur, 0.1, far);
  gen.dispose();
  // what stands there is only drawn this once; should it be needed again, it goes to the chip again
  stand.traverse((o) => { const m = o as Mesh<BufferGeometry, Material>; if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } });
  return target;
}

export interface BakedLight { texture: Texture; dispose(): void }
/** `stand`: what gives the light; it belongs to the light from now on. */
export function bake(r: WebGLRenderer, stand: Scene, blur: number, far = 100): BakedLight {
  const b: Baked = { stand, target: paint(r, stand, blur, far), blur, far };
  all.add(b);
  return { texture: b.target.texture, dispose: () => { all.delete(b); b.target.dispose(); } };
}
/** The chip has lost everything. */
export function forgetBaked() { for (const b of all) b.target.dispose(); }
export function bakeAgain(r: WebGLRenderer) { for (const b of all) { const old = b.target.texture; b.target = paint(r, b.stand, b.blur, b.far); later.set(old, b.target.texture); } }
/** What has taken the place of a light since it was handed out. */
export function current(t: Texture | null): Texture | null { let now = t; while (now && later.has(now)) now = later.get(now)!; return now; }
