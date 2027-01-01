import { calm } from '../fight/passerby';
import type { Flight } from './drones';
import { FIGHT_LINES, OVER_LINES, STATEMENTS } from './droneTexts';

/** Where two fight: the camera looks along `yaw`. */
export interface Ring { x: number; z: number; yaw: number }
/** Seconds: how long the drone comes and goes, and how long it still tells about a fight that is over; one that was shorter than `least` is none. */
const TAKES = 3.4, TELLS = 9, LEAST = 4, LINE = 8.2;
/** Metres: how far behind the two it flies and its picture hangs, how high, and how much room there has to be. */
const BEHIND = { drone: 6.4, screen: 8.4, least: 3.2 } as const, HIGH = { drone: 2.95, screen: 3.1, sky: 30 } as const;
const soft = (v: number) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };
/** How far a ball gets, see Ground.sweep. */
type Sweep = (x: number, y: number, z: number, dx: number, dy: number, dz: number, most: number, r: number) => number;

/** The press comes to every fight in the street by itself, and shows on a screen of light what its camera sees. Nobody has a better view because of it: it stays behind the two, and is the same for both. */
export class Press {
  ring: Ring | null = null;
  age = 0;
  /** seconds since the fight was over, below 0 until then */
  end = -1;
  /** metres behind the two that are free; not known before the first picture */
  private room = -1;
  /** on which side of its picture it flies: where there is more room */
  private side = 1;
  call(ring: Ring | null) {
    if (!ring || calm(ring.x, ring.z)) { if (this.ring && this.end < 0) this.end = this.age < LEAST ? TELLS : 0; return; }
    if (this.ring && Math.hypot(this.ring.x - ring.x, this.ring.z - ring.z) < 4) { this.end = -1; return; } this.ring = { ...ring }; this.age = 0; this.end = this.room = -1;
  }
  update(dt: number, ground: number | null, sweep: Sweep) {
    const { ring: r } = this; if (!r) return; this.age += dt; if (this.end >= 0) this.end += dt; if (this.end > TELLS + TAKES) { this.ring = null; return; } if (this.room >= 0 || ground === null) return;
    // it only comes where it can get down from the sky, and where there is room behind the two
    const along = (a: number) => sweep(r.x, ground + HIGH.screen, r.z, Math.sin(r.yaw + a), 0, Math.cos(r.yaw + a), BEHIND.screen + 1, 0.8); const [mid, left, right] = [0, 0.45, -0.45].map(along); this.side = right > left ? -1 : 1; this.room = Math.min(mid, Math.max(left, right)); if (this.room < BEHIND.least || sweep(r.x + Math.sin(r.yaw) * 3, ground + HIGH.drone, r.z + Math.cos(r.yaw) * 3, 0, 1, 0, HIGH.sky, 0.9) < HIGH.sky - 1) this.ring = null;
  }
  /** How much of it is there: 1 while it is on the air. */
  get on(): number { return this.room < 0 ? 0 : soft((this.age - TAKES * 0.7) / 0.9) * (this.end < 0 ? 1 : soft((TELLS - this.end) / 0.8)); }
  /** Which of the headlines runs under the picture. */
  get line(): number { const r = this.ring, n = r ? Math.abs(Math.round(r.x * 3 + r.z)) : 0; return STATEMENTS.length + (this.end < 0 ? (n + Math.floor(this.age / LINE)) % FIGHT_LINES.length : FIGHT_LINES.length + (n % OVER_LINES.length)); }
  /** Seconds since this headline is there. */
  get since(): number { return this.end < 0 ? this.age % LINE : this.end; }
  screen(ground: number): { x: number; y: number; z: number } | null { const r = this.ring; if (!r || this.room < 0) return null; const far = Math.min(BEHIND.screen, this.room - 0.3); return { x: r.x + Math.sin(r.yaw) * far, y: ground + HIGH.screen, z: r.z + Math.cos(r.yaw) * far }; }
  /** It sways beside its picture, and looks at the two. */
  flight(ground: number): Flight | null {
    const r = this.ring; if (!r || this.room < 0) return null;
    const place = (t: number): [number, number, number] => { const u = Math.max(0, 1 - t / TAKES, (this.end < 0 ? 0 : this.end + t - this.age - TELLS) / TAKES), side = this.side * (0.82 + 0.18 * Math.sin(t * 0.5)), a = r.yaw + side * 0.66, far = Math.min(BEHIND.drone, this.room - 0.2); return [r.x + Math.sin(a) * far + Math.cos(r.yaw) * side * 14 * u ** 2, ground + HIGH.drone + Math.sin(t * 1.3) * 0.08 + HIGH.sky * u ** 1.5, r.z + Math.cos(a) * far - Math.sin(r.yaw) * side * 14 * u ** 2]; };
    const D = 0.12, [a, b, c] = [-D, 0, D].map((d) => place(this.age + d)), yaw = Math.atan2(r.x - b[0], r.z - b[2]), s = Math.sin(yaw), k = Math.cos(yaw), ax = (a[0] + c[0] - 2 * b[0]) / D ** 2, az = (a[2] + c[2] - 2 * b[2]) / D ** 2, lean = (v: number) => Math.max(-0.4, Math.min(0.4, Math.atan(v / 9.8)));
    return { x: b[0], y: b[1], z: b[2], yaw, pitch: lean(ax * s + az * k), bank: lean(ax * k - az * s) };
  }
}
