import { Euler, MathUtils, PerspectiveCamera, type Vector3 } from 'three';
import type { Ground } from '../core/Ground';
import { SPEED } from '../core/mover';

export type Perspective = 'third' | 'first';
/** Room the camera needs on every side: less than a body, so that there is always some around a head. The near plane is so close that its corners stay within it, even over a steep slope and in the widest picture. */
const ROOM = 0.25, NEAR = 0.05, /** whoever sits has nothing of the world so close, but their own face */ SEATED = 0.2, /** degrees */ WIDE = 60;
/** Metres behind somebody who stands, and more for whoever runs; height of the point it turns round; and closer than this the own body is in the way. */
const BACK = 3.3, FAST = 0.9, PIVOT = 1.55, CLOSE = 0.9, /** metres over a roof: a car nearer than one metre fades */ OVER = 1.8;
const UP = { third: [-1.25, 0.75], first: [-1.45, 1.45] } as const;
/** The city from above: seconds of the flight; how wide the picture is up there in degrees, less than below, so that high houses lean less; the side that is up on the screen, as on every map; and metres that are added to the way, so that a flight out of the own eyes, which begins at 0, is no faster than one from behind. */
const FLIGHT = 1.9, HIGH_WIDE = 48, NORTH = Math.PI, SLACK = 2;
const { smootherstep, lerp } = MathUtils, nearest = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), TURN = new Euler();

/** The eyes of the player: over the shoulder or their own. It turns freely and never gets into a wall, the ground or the figure. */
export class WorldCamera {
  readonly lens = new PerspectiveCamera(WIDE, 1, NEAR, 600);
  private own: Perspective = 'third';
  /** where it looks: 0 to +z, a quarter turn to +x; and up in radians */
  yaw = 0;
  pitch = 0.04;
  /** metres further back, for something large */
  away = 0;
  /** half the length and width of what the player sits in, its height, and which way it stands: where something is close behind it the picture goes over its roof instead of into it */
  hull: { long: number; wide: number; high: number; yaw: number } | null = null;
  /** how fast it goes, 0 to 1 and more with the turbo: the picture gets wider and the camera falls back. And how much it is shaken, which fades by itself. */
  rush = 0; shake = 0;
  /** metres the picture still has to go after somebody has got in or out: it glides there */
  private readonly late = { x: 0, y: 0, z: 0 };
  private dist = BACK; private t = 0; private wide = WIDE;
  /** What is seen from above: metres from the player to the middle of the picture, how high the ground is there, and metres from the middle to the upper edge. */
  readonly sky = { dx: 0, dz: 0, y: 0, half: 200 };
  /** From above or on the way there; how far the flight has come, 0 below and 1 above, and how fast it goes; metres to the player; how far it has come on the way to what is seen up there; and how far it has to turn until north is up. The one below goes on meanwhile, so the way back always ends where it would be. */
  private above = false; private flown = 0; private pace = 0; private far = BACK; private share = 0; private swing = 0;

  /** The city is seen from above, or is about to be. */
  get up(): boolean { return this.above; }
  /** 0 behind the player, 1 high above them. */
  get high(): number { return this.flown; }
  /** Metres from the player to what is looked at. */
  get aside(): { x: number; z: number } { return { x: this.sky.dx * this.share, z: this.sky.dz * this.share }; }
  /** Up to the sky, or back down. Whoever changes their mind on the way turns round there. `now`: without the flight, where nobody sees it. */
  overlook(on: boolean, now = false) { this.above = on; if (now) { this.flown = Number(on); this.pace = 0; } }
  /** Where it is seen from: from above everybody has a body. */
  get perspective(): Perspective { return this.flown ? 'third' : this.own; }
  /** The side that is up on the screen, which is where somebody goes who goes ahead. */
  get facing(): number { return this.flown ? this.yaw + this.swing * smootherstep(this.flown, 0, 0.7) : this.yaw; }

  /** The figure can be seen; from its own eyes and from right behind the head it is left out. */
  get body(): boolean { return this.flown ? this.far > CLOSE : this.own === 'third' && this.dist > CLOSE; }

  turn(yaw: number, pitch: number) {
    const [low, high] = UP[this.own];
    this.yaw = (this.yaw + yaw) % (Math.PI * 2); this.pitch = Math.max(low, Math.min(high, this.pitch + pitch));
  }
  /** The player is somewhere else in one step; the picture follows. */
  glide(dx: number, dy: number, dz: number) { this.late.x += dx; this.late.y += dy; this.late.z += dz; }
  /** Out of a vehicle it starts right behind it: on its way through a bus there would be only a driver who floats. */
  swap() { this.own = this.own === 'third' ? 'first' : 'third'; this.dist = this.away; this.turn(0, 0); }

  /** `y` is where the feet are, `shown` where the picture has them, which is a little behind on stairs. */
  update(dt: number, x: number, y: number, z: number, shown: number, eye: number, speed: number, g: Ground, /** the eyes of somebody who sits in something: they are where that has them, and nothing is in their way */ seat: Vector3 | null = null) {
    const { late, lens } = this, k = Math.exp(-dt * 7); late.x *= k; late.y *= k; late.z *= k; x += late.x; y += late.y; z += late.z; shown += late.y;
    const own = this.own === 'first', wide = WIDE + (seat && own ? 10 : 0) + 15 * Math.min(1.35, this.rush); if (Math.abs(wide - this.wide) > 0.02) this.wide += (wide - this.wide) * (1 - Math.exp(-dt * 4));
    this.shake *= Math.exp(-dt * 6); this.t += dt;
    const c = Math.cos(this.pitch), dx = Math.sin(this.yaw) * c, dy = Math.sin(this.pitch), dz = Math.cos(this.yaw) * c, { position } = lens;
    const from = y + (own ? eye : PIVOT), above = shown - y, py = from + (above > 0 ? g.sweep(x, from, z, 0, 1, 0, above, ROOM) : above);
    if (own && seat) position.set(seat.x + late.x, seat.y + late.y, seat.z + late.z); else if (own) position.set(x, py, z); else {
      const room = g.sweep(x, py, z, -dx, -dy, -dz, BACK + this.away * (1 + 0.22 * this.rush) + FAST * Math.min(1, speed / SPEED.run), ROOM);
      // a wall is met at once, but nobody is pulled back from it with a jerk
      this.dist = Math.min(room, this.dist + (room - this.dist) * (1 - Math.exp(-dt * 6)));
      position.set(x - dx * this.dist, py - dy * this.dist, z - dz * this.dist);
      const h = this.hull; if (h && this.away) {
        const turn = this.yaw - h.yaw, end = Math.min(h.long / Math.max(0.01, Math.abs(Math.cos(turn))), h.wide / Math.max(0.01, Math.abs(Math.sin(turn)))), out = Math.min(1, Math.max(0, this.dist * c - end - 0.3)), up = (1 - out) * (y + h.high + OVER - position.y);
        if (up > 0) position.y += g.sweep(position.x, position.y, position.z, 0, 1, 0, up, ROOM);
      }
    }
    // back or forth at an even pace that is never changed at once, not even by whoever turns round on the way
    this.pace += ((this.above ? 1 : -1) / FLIGHT - this.pace) * (1 - Math.exp(-dt * 9)); this.flown = Math.max(0, Math.min(1, this.flown + this.pace * dt)); if (this.flown === 0 || this.flown === 1) this.pace = 0;
    // on the way it always turns to the same side, wherever somebody who drives looks meanwhile
    const to = NORTH - this.yaw; this.swing = this.flown ? this.swing + nearest(to - this.swing) : nearest(to);
    if (this.flown) this.soar(x, shown + 1, z, own ? 0 : this.dist, g); else { this.share = 0; lens.lookAt(position.x + dx, position.y + dy, position.z + dz); this.frame(this.wide, seat && own ? SEATED : NEAR); }
    if (this.shake > 0.01) { const a = this.shake * 0.02 * (1 - this.flown), { t } = this; this.lens.rotateX(Math.sin(t * 47) * a); this.lens.rotateY(Math.sin(t * 39 + 1) * a); this.lens.rotateZ(Math.sin(t * 53 + 2) * a); }
  }

  private frame(fov: number, near: number) { const { lens } = this; if (fov !== lens.fov || near !== lens.near) { lens.fov = fov; lens.near = near; lens.updateProjectionMatrix(); } }

  /**
   * Between the picture below, which is `dist` metres behind what it looks at, and the one from above: first it looks down over the head of the player, then it
   * rises, always with them in the middle. So it is over the roofs before it could get into a house. When something else is looked at up there, it flies in a straight line.
   */
  private soar(x: number, y: number, z: number, dist: number, g: Ground) {
    const { lens, flown, pitch, sky } = this, { position: p } = lens, tilt = smootherstep(flown, 0, 0.5), rise = smootherstep(flown, 0.14, 1), fov = lerp(this.wide, HIGH_WIDE, rise);
    const tall = sky.half / Math.tan((HIGH_WIDE * Math.PI) / 360);
    // what the one below looks at, and from there on to the player
    const c = Math.cos(pitch); let ax = lerp(p.x + Math.sin(this.yaw) * c * dist, x, rise), ay = lerp(p.y + Math.sin(pitch) * dist, y, rise), az = lerp(p.z + Math.cos(this.yaw) * c * dist, z, rise);
    const yaw = this.facing, look = lerp(pitch, -Math.PI / 2, tilt), f = Math.cos(look), dx = Math.sin(yaw) * f, dy = Math.sin(look), dz = Math.cos(yaw) * f;
    // each second it is so many times as far away; under a roof it waits until it looks down, and then goes through it
    let far = (dist + SLACK) * ((tall + SLACK) / (dist + SLACK)) ** rise - SLACK; const free = smootherstep(tilt, 0.6, 0.97); if (free < 1) far = lerp(Math.min(far, g.sweep(ax, ay, az, -dx, -dy, -dz, Math.min(far, 30), ROOM)), far, free);
    const share = this.share = Math.max(0, (far - dist) / (tall - dist)); ax += sky.dx * share; ay += (sky.y - y) * share; az += sky.dz * share;
    // straight down there is no upper side that `lookAt` could find
    this.far = far; p.set(ax - dx * far, ay - dy * far, az - dz * far); lens.quaternion.setFromEuler(TURN.set(look, yaw + Math.PI, 0, 'YXZ'));
    this.frame(fov, Math.max(NEAR, far * 0.01));
  }
}
