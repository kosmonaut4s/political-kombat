import { HalfFloatType, type Object3D, PerspectiveCamera, type Scene, type WebGLRenderer, WebGLRenderTarget } from 'three';
import type { QualityId } from '@/game/rendering/quality';
import type { Aim } from '../press';
import { glance } from './RearView';

/** Width over height of the picture. */
export const WIDE = 1.6;
/** Points across, and every how many pictures of the game there is a new one. On the lowest level it is a photo: one look at the city more in every second would be seen as a jerk there. */
const FINE: Readonly<Record<QualityId, readonly [wide: number, every: number]>> = { LOW: [192, Infinity], MEDIUM: [288, 6], HIGH: [416, 3], ULTRA: [560, 2] };

/** The camera of the press: what the walls of lamps show of the player while they report about them. It is a second look at the city, so there is only one, and only for as long as somebody can see it. */
export class Press {
  readonly target = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  private readonly lens = new PerspectiveCamera(34, WIDE, 0.2, 320); private n = 0; private every = 1; /** how it looks at the player, null while there are no news */ private aim: Aim | null = null;
  constructor() { this.lens.layers.enableAll(); }
  quality(id: QualityId) { const [wide, every] = FINE[id]; this.every = every; this.target.setSize(wide, Math.round(wide / WIDE)); this.n = 0; }
  /** Before the first picture there is nothing to show. */
  get there(): boolean { return this.n > 0; }
  /** Whether what is behind the player has to be there as well, as in the mirror of a car. */
  get on(): boolean { return !!this.aim && (this.every < Infinity || !this.n); }
  /** Nobody looks: no new pictures, but the last one stays. */
  rest() { this.aim = null; }
  point(aim: Aim | null) { if (!aim) this.n = 0; this.aim = aim; }
  render(gl: WebGLRenderer, scene: Scene, floor: number, hide: readonly Object3D[]) {
    const { aim, lens } = this; if (!aim || (this.every === Infinity ? this.n++ > 0 : this.n++ % this.every)) return;
    lens.fov = aim.fov; lens.updateProjectionMatrix(); lens.position.set(aim.eye[0], aim.eye[1] - floor, aim.eye[2]); lens.lookAt(aim.at[0], aim.at[1] - floor, aim.at[2]); lens.updateMatrixWorld();
    glance(gl, scene, lens, this.target, hide);
  }
  dispose() { this.target.dispose(); }
}
