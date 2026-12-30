import { PerspectiveCamera, type Vector3 } from 'three';
import type { Ground } from '../core/Ground';
import { SPEED } from '../core/mover';

export type Perspective = 'third' | 'first';
/** Room the camera needs on every side: less than a body, so that there is always some around a head. The near plane is so close that its corners stay within it, even over a steep slope and in the widest picture. */
const ROOM = 0.25, NEAR = 0.05, /** whoever sits has nothing of the world so close, but their own face */ SEATED = 0.2, /** degrees */ WIDE = 60;
/** Metres behind somebody who stands, and more for whoever runs; height of the point it turns round; and closer than this the own body is in the way. */
const BACK = 3.3, FAST = 0.9, PIVOT = 1.55, CLOSE = 0.9;
const UP = { third: [-1.25, 0.75], first: [-1.45, 1.45] } as const;

/** The eyes of the player: over the shoulder or their own. It turns freely and never gets into a wall, the ground or the figure. */
export class WorldCamera {
  readonly lens = new PerspectiveCamera(WIDE, 1, NEAR, 600);
  perspective: Perspective = 'third';
  /** where it looks: 0 to +z, a quarter turn to +x; and up in radians */
  yaw = 0;
  pitch = 0.04;
  /** metres further back, for something large */
  away = 0;
  /** how fast it goes, 0 to 1 and more with the turbo: the picture gets wider and the camera falls back. And how much it is shaken, which fades by itself. */
  rush = 0; shake = 0;
  /** metres the picture still has to go after somebody has got in or out: it glides there */
  private readonly late = { x: 0, y: 0, z: 0 };
  private dist = BACK; private t = 0;

  /** The figure can be seen; from its own eyes and from right behind the head it is left out. */
  get body(): boolean { return this.perspective === 'third' && this.dist > CLOSE; }

  turn(yaw: number, pitch: number) {
    const [low, high] = UP[this.perspective];
    this.yaw = (this.yaw + yaw) % (Math.PI * 2); this.pitch = Math.max(low, Math.min(high, this.pitch + pitch));
  }
  /** The player is somewhere else in one step; the picture follows. */
  glide(dx: number, dy: number, dz: number) { this.late.x += dx; this.late.y += dy; this.late.z += dz; }
  swap() { this.perspective = this.perspective === 'third' ? 'first' : 'third'; this.dist = 0; this.turn(0, 0); }

  /** `y` is where the feet are, `shown` where the picture has them, which is a little behind on stairs. */
  update(dt: number, x: number, y: number, z: number, shown: number, eye: number, speed: number, g: Ground, /** the eyes of somebody who sits in something: they are where that has them, and nothing is in their way */ seat: Vector3 | null = null) {
    const { late, lens } = this, k = Math.exp(-dt * 7); late.x *= k; late.y *= k; late.z *= k; x += late.x; y += late.y; z += late.z; shown += late.y;
    const fov = WIDE + (seat && this.perspective === 'first' ? 10 : 0) + 15 * Math.min(1.35, this.rush); if (Math.abs(fov - lens.fov) > 0.02) { lens.fov += (fov - lens.fov) * (1 - Math.exp(-dt * 4)); lens.updateProjectionMatrix(); }
    const near = seat && this.perspective === 'first' ? SEATED : NEAR; if (near !== lens.near) { lens.near = near; lens.updateProjectionMatrix(); }
    this.shake *= Math.exp(-dt * 6); this.t += dt;
    const c = Math.cos(this.pitch), dx = Math.sin(this.yaw) * c, dy = Math.sin(this.pitch), dz = Math.cos(this.yaw) * c, { position } = this.lens;
    const own = this.perspective === 'first', from = y + (own ? eye : PIVOT), above = shown - y, py = from + (above > 0 ? g.sweep(x, from, z, 0, 1, 0, above, ROOM) : above);
    if (own && seat) position.set(seat.x + late.x, seat.y + late.y, seat.z + late.z); else if (own) position.set(x, py, z); else {
      const room = g.sweep(x, py, z, -dx, -dy, -dz, BACK + this.away * (1 + 0.22 * this.rush) + FAST * Math.min(1, speed / SPEED.run), ROOM);
      // a wall is met at once, but nobody is pulled back from it with a jerk
      this.dist = Math.min(room, this.dist + (room - this.dist) * (1 - Math.exp(-dt * 6)));
      position.set(x - dx * this.dist, py - dy * this.dist, z - dz * this.dist);
    }
    this.lens.lookAt(position.x + dx, position.y + dy, position.z + dz);
    if (this.shake > 0.01) { const a = this.shake * 0.02, { t } = this; this.lens.rotateX(Math.sin(t * 47) * a); this.lens.rotateY(Math.sin(t * 39 + 1) * a); this.lens.rotateZ(Math.sin(t * 53 + 2) * a); }
  }
}
