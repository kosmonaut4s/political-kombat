import { HalfFloatType, type Object3D, PerspectiveCamera, type Scene, type Texture, Vector3, type WebGLRenderer, WebGLRenderTarget } from 'three';
import type { QualityProfile } from '@/game/rendering/quality';

/** Width of the picture in points, and every how many pictures it is made anew. It costs a second look at the city, so below HIGH there is none. */
const FINE: Partial<Record<QualityProfile['id'], readonly [wide: number, every: number]>> = { HIGH: [384, 6], ULTRA: [512, 4] };
const UP = new Vector3(0, 1, 0);

/** What the camera of the press sees, for the screen of light that hangs beside it. Only made while that is on the air and near. */
export class LiveView {
  private readonly target: WebGLRenderTarget; private readonly lens = new PerspectiveCamera(42, 16 / 9, 0.5, 260); private aimed = false; private n = 0;
  private constructor(wide: number, private readonly every: number) { this.target = new WebGLRenderTarget(wide, Math.round((wide * 9) / 16), { type: HalfFloatType }); this.lens.layers.enableAll(); }
  static of(q: QualityProfile): LiveView | null { const f = FINE[q.id]; return f ? new LiveView(...f) : null; }
  get picture(): Texture { return this.target.texture; }
  /** Somebody sees the screen in this picture: from where the camera looks, at what, and how wide. */
  aim(from: Vector3, to: Vector3, fov: number) { if (this.lens.fov !== fov) { this.lens.fov = fov; this.lens.updateProjectionMatrix(); } this.lens.position.copy(from); this.lens.up.copy(UP); this.lens.lookAt(to); this.aimed = true; }
  /** Makes the picture, once everything has its place; the city is lowered by `floor`. Nothing in `hide` may be in it, above all not the screen that shows it. True as long as what is behind the player has to be there as well. */
  render(gl: WebGLRenderer, scene: Scene, floor: number, hide: () => readonly Object3D[]): boolean {
    const { lens, target } = this; if (!this.aimed) { this.n = 0; return false; } this.aimed = false; if (this.n++ % this.every) return true; lens.position.y -= floor; lens.updateMatrixWorld();
    const unseen = hide(), seen = unseen.map((o) => o.visible), old = gl.getRenderTarget(), shadows = gl.shadowMap.autoUpdate; for (const o of unseen) o.visible = false; gl.shadowMap.autoUpdate = false;
    gl.setRenderTarget(target); gl.clear(); gl.render(scene, lens); gl.setRenderTarget(old); gl.shadowMap.autoUpdate = shadows; for (const [i, o] of unseen.entries()) o.visible = seen[i]; return true;
  }
  dispose() { this.target.dispose(); }
}
