import { PerspectiveCamera } from 'three';
import type { Ground } from '../core/Ground';
import { SPEED } from '../core/mover';

export type Perspective = 'third' | 'first';
/** Room the camera needs on every side: less than a body, so that there is always some around a head. The near plane is so close that its corners stay within it, even over a steep slope and in the widest picture. */
const ROOM = 0.25, NEAR = 0.05;
/** Metres behind somebody who stands, and more for whoever runs; height of the point it turns round; and closer than this the own body is in the way. */
const BACK = 3.3, FAST = 0.9, PIVOT = 1.55, CLOSE = 0.9;
const UP = { third: [-1.25, 0.75], first: [-1.45, 1.45] } as const;

/** The eyes of the player: over the shoulder or their own. It turns freely and never gets into a wall, the ground or the figure. */
export class WorldCamera {
  readonly lens = new PerspectiveCamera(60, 1, NEAR, 600);
  perspective: Perspective = 'third';
  /** where it looks: 0 to +z, a quarter turn to +x; and up in radians */
  yaw = 0;
  pitch = 0.04;
  /** metres further back, for something large */
  away = 0;
  private dist = BACK;

  /** The figure can be seen; from its own eyes and from right behind the head it is left out. */
  get body(): boolean { return this.perspective === 'third' && this.dist > CLOSE; }

  turn(yaw: number, pitch: number) {
    const [low, high] = UP[this.perspective];
    this.yaw = (this.yaw + yaw) % (Math.PI * 2); this.pitch = Math.max(low, Math.min(high, this.pitch + pitch));
  }
  swap() { this.perspective = this.perspective === 'third' ? 'first' : 'third'; this.dist = 0; this.turn(0, 0); }

  /** `y` is where the feet are, `shown` where the picture has them, which is a little behind on stairs. */
  update(dt: number, x: number, y: number, z: number, shown: number, eye: number, speed: number, g: Ground) {
    const c = Math.cos(this.pitch), dx = Math.sin(this.yaw) * c, dy = Math.sin(this.pitch), dz = Math.cos(this.yaw) * c, { position } = this.lens;
    const own = this.perspective === 'first', from = y + (own ? eye : PIVOT), above = shown - y, py = from + (above > 0 ? g.sweep(x, from, z, 0, 1, 0, above, ROOM) : above);
    if (own) position.set(x, py, z); else {
      const room = g.sweep(x, py, z, -dx, -dy, -dz, BACK + this.away + FAST * Math.min(1, speed / SPEED.run), ROOM);
      // a wall is met at once, but nobody is pulled back from it with a jerk
      this.dist = Math.min(room, this.dist + (room - this.dist) * (1 - Math.exp(-dt * 6)));
      position.set(x - dx * this.dist, py - dy * this.dist, z - dz * this.dist);
    }
    this.lens.lookAt(position.x + dx, position.y + dy, position.z + dz);
  }
}
