import type { Camera, Mesh, MeshStandardMaterial, Scene, WebGLRenderTarget } from 'three';
import type { GameRenderer } from '@/game/rendering/GameRenderer';

export interface InvalidPixels { total: number; size: string; guilty: Record<string, number> }
/**
 * Counts pixels that are infinite or not a number in the last HDR picture. They come from undefined shader maths such as pow()
 * of a negative number, look different on every driver and turn into glaring lines. Software rendering in Chromium hides
 * them, Mesa and real graphics chips do not. With `scene` every mesh is drawn on its own to find the responsible material.
 */
export function invalidPixels(gr: GameRenderer, scene?: Scene, camera?: Camera): InvalidPixels {
  const target = (gr as unknown as { post: { scene: WebGLRenderTarget } }).post.scene, data = new Uint16Array(target.width * target.height * 4);
  let undefinedOnes = 0;
  const count = () => {
    gr.gl.readRenderTargetPixels(target, 0, 0, target.width, target.height, data);
    let n = 0; undefinedOnes = 0;
    for (let i = 0; i < data.length; i += 4) if ((data[i] & 0x7c00) === 0x7c00 || (data[i + 1] & 0x7c00) === 0x7c00 || (data[i + 2] & 0x7c00) === 0x7c00) {
      n++; if ((data[i] & 0x7fff) > 0x7c00 || (data[i + 1] & 0x7fff) > 0x7c00 || (data[i + 2] & 0x7fff) > 0x7c00) undefinedOnes++;
    }
    return n;
  };
  const total = count(), guilty: Record<string, number> = {};
  if (total && scene && camera) {
    const all: Mesh[] = [];
    scene.traverse((o) => { if ((o as Mesh).isMesh && o.layers.isEnabled(0)) all.push(o as Mesh); });
    for (const m of all) m.layers.disable(0);
    for (const [i, m] of all.entries()) {
      m.layers.enable(0);
      gr.gl.setRenderTarget(target); gr.gl.clear(); gr.gl.render(scene, camera);
      const n = count(), mat = m.material as MeshStandardMaterial;
      if (n) guilty[`${i} ${m.name || m.parent?.name || '-'} ${mat.name || mat.type} ${mat.customProgramCacheKey().slice(0, 60)}${undefinedOnes ? ' (not a number)' : ' (too bright)'}`] = n;
      m.layers.disable(0);
    }
    for (const m of all) m.layers.enable(0);
  }
  return { total, size: `${target.width}x${target.height}`, guilty };
}
