import { HalfFloatType, Matrix4, MeshBasicMaterial, type Object3D, PerspectiveCamera, type Scene, Vector3, type WebGLRenderer, WebGLRenderTarget } from 'three';
import type { QualityProfile } from '@/game/rendering/quality';

/** Width of the picture in points, and every how many pictures it is made anew; none on the lowest level, where no mirror hangs in the cars. */
const FINE: Readonly<Record<QualityProfile['id'], readonly [wide: number, every: number]>> = { LOW: [0, 1], MEDIUM: [256, 3], HIGH: [384, 2], ULTRA: [512, 2] };
/** The glass in metres. */
export const GLASS = { wide: 0.23, high: 0.07 } as const;
const FROM = new Matrix4();

/**
 * What the mirror under the roof of a car shows: the city behind it, seen from just behind its tail, so that neither the car nor whoever sits in it is in the way.
 * It costs a second look at the city, so there is only one, for the car the player looks out of, and only while they do.
 */
export class RearView {
  readonly look: MeshBasicMaterial;
  private readonly target: WebGLRenderTarget; private readonly lens = new PerspectiveCamera(24, GLASS.wide / GLASS.high, 0.3, 420); private readonly at = new Vector3();
  private aimed = false; private n = 0; private readonly every: number;
  private constructor([wide, every]: readonly [number, number]) {
    this.every = every; this.target = new WebGLRenderTarget(wide, Math.round((wide * GLASS.high) / GLASS.wide), { type: HalfFloatType }); this.lens.layers.enableAll();
    // left and right are swapped, as in every mirror
    const { texture } = this.target; texture.repeat.x = -1; texture.offset.x = 1; this.look = new MeshBasicMaterial({ map: texture, color: 0xd8dce4, fog: false });
  }
  static of(q: QualityProfile): RearView | null { const f = FINE[q.id]; return f[0] ? new RearView(f) : null; }
  /** A camera looks along its own -z, which is the way back. Somebody looks into it in this picture: `frame` is where their car is, `tail` metres from its middle to its end and `high` those to its rear window. */
  aim(frame: Matrix4, tail: number, high: number) { this.lens.matrixWorld.copy(frame).multiply(FROM.makeTranslation(0, high, -tail - 0.1)); this.aimed = true; }
  /** Whether what is behind the player has to be there as well; known from the picture before, as the layers come in any order. */
  on = false; /** somebody else looks back as well, see Press */ also = false;
  /** Makes the picture, once everything has its place; the city is lowered by `floor`. */
  render(gl: WebGLRenderer, scene: Scene, floor: number, hide: readonly Object3D[]) {
    const { lens, target } = this; this.on = this.aimed || this.also; if (!this.aimed) { this.n = 0; return; } this.aimed = false; if (this.n++ % this.every) return;
    lens.matrixWorld.decompose(lens.position, lens.quaternion, this.at); lens.position.y -= floor; lens.updateMatrixWorld();
    glance(gl, scene, lens, target, hide);
  }
  dispose() { this.target.dispose(); this.look.dispose(); }
}
/** One more look at the city, with the shadows that are there already and without what is in `hide`. */
export function glance(gl: WebGLRenderer, scene: Scene, lens: PerspectiveCamera, target: WebGLRenderTarget, hide: readonly Object3D[]): void {
  const seen = hide.map((o) => o.visible), old = gl.getRenderTarget(), shadows = gl.shadowMap.autoUpdate; for (const o of hide) o.visible = false; gl.shadowMap.autoUpdate = false;
  gl.setRenderTarget(target); gl.clear(); gl.render(scene, lens); gl.setRenderTarget(old); gl.shadowMap.autoUpdate = shadows; for (const [i, o] of hide.entries()) o.visible = seen[i];
}
/** Where the mirror hangs in a car whose driver has their hips at `side` and `high`, how far it is turned, halfway between their eyes and the way back, and how far it is from there up to the roof. Under a high roof it hangs lower: it has to be before the eyes, and there nothing of the model is in its way. */
export function hangs(roof: number, [side, high, z]: readonly [number, number, number]): { at: [number, number, number]; turn: number; stem: number } {
  const low = roof - 0.13 < high + 0.7, x = low ? 0 : side * 0.3, y = Math.min(roof - 0.13, high + 0.64); return { at: [x, y, z + 0.52], turn: Math.PI - Math.atan2(side - x, 0.45) / 2, stem: roof - y };
}
