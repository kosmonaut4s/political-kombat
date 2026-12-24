import { P, type Pose } from './pose';
import { Spring } from './springs';

export type Zone = 'head' | 'chest' | 'belly' | 'legs';
/** A blow as the body feels it. */
export interface Blow {
  zone: Zone;
  /** 0.4 for a jab, 1 for a heavy blow, more for a finisher */
  power: number;
  /** where it pushes, seen from the body: x to its left, y up, z to the front; length 1 */
  x: number; y: number; z: number;
}

/** channel, frequency in Hz, damping: the head is light and quick, the hips are heavy */
const CHANNELS = {
  hdP: [4.4, 0.42], hdYaw: [4.0, 0.45], hdR: [4.0, 0.45], spP: [2.9, 0.55], spYaw: [2.8, 0.55], spR: [2.6, 0.6],
  hipX: [2.3, 0.75], hipY: [2.6, 0.72], hipZ: [2.3, 0.75], hipP: [2.4, 0.7], hipYaw: [2.4, 0.7], hipR: [2.4, 0.7], lKn: [3, 0.7], rKn: [3, 0.7],
} as const;
type Channel = keyof typeof CHANNELS;
const LIMIT: Record<Channel, number> = { hdP: 42, hdYaw: 46, hdR: 30, spP: 34, spYaw: 34, spR: 20, hipX: 0.12, hipY: 0.3, hipZ: 0.24, hipP: 24, hipYaw: 30, hipR: 16, lKn: 0.8, rKn: 0.8 };
const NAMES = Object.keys(CHANNELS) as Channel[], TAU = Math.PI * 2;

/**
 * What a body does by itself: it gives way to blows in the direction they came from, sinks into its knees when it lands and leans
 * against its own weight when it starts or stops. All of it swings back, so nothing stays bent.
 */
export class Reflex {
  private springs = Object.fromEntries(NAMES.map((n) => [n, new Spring()])) as Record<Channel, Spring>;
  private lean = new Spring();
  private slow = 0;

  /** Speed in metres or degrees per second that is given to one part of the body. */
  kick(c: Channel, v: number): void { this.springs[c].v += v; }

  hit(b: Blow): void {
    const p = b.power, back = Math.max(0, -b.z), side = b.x, up = Math.max(0, b.y), down = Math.max(0, -b.y);
    // turning moment: what comes from the side twists, what comes straight bends
    switch (b.zone) {
      case 'head':
        this.kick('hdP', p * (-760 * back - 520 * up)); this.kick('hdYaw', p * 900 * side); this.kick('hdR', p * -520 * side);
        this.kick('spP', p * (-300 * back - 160 * up)); this.kick('spYaw', p * 330 * side); this.kick('hipZ', p * -0.7 * back); this.kick('hipY', p * (0.5 * up - 0.35 * (1 - down) - 0.5 * down));
        // weight from above bends neck, back and knees
        if (down > 0.3) { this.kick('hdP', p * 700 * down); this.kick('spP', p * 380 * down); }
        break;
      case 'chest':
        this.kick('spP', p * -330 * back); this.kick('spYaw', p * 420 * side); this.kick('spR', p * -160 * side); this.kick('hipZ', p * -1.2 * back); this.kick('hipYaw', p * 170 * side);
        this.kick('hdP', p * 420 * back); this.kick('hipY', p * -0.6);
        break;
      case 'belly':
        this.kick('spP', p * 470 * back); this.kick('hdP', p * 360); this.kick('hipZ', p * -1.7 * back); this.kick('hipP', p * 120 * back); this.kick('hipY', p * (-0.8 + 1.3 * up)); this.kick('spYaw', p * 260 * side); this.kick('hipYaw', p * 200 * side);
        break;
      case 'legs':
        this.kick('hipY', p * -2.4); this.kick('hipR', p * -190 * (side || 0.5)); this.kick('hipX', p * 0.8 * side); this.kick('spP', p * 260); this.kick('spR', p * 170 * (side || 0.5)); this.kick('hdP', p * 160); this.kick('lKn', p * -7);
        break;
    }
  }
  /** The guard takes a blow: arms and shoulders give way, the body sinks behind them. */
  guard(power: number): void { this.kick('hipZ', -0.8 * power); this.kick('hipY', -0.7 * power); this.kick('spP', 150 * power); this.kick('hdP', 120 * power); }
  /** `v` is the speed at touchdown in metres per second. */
  land(v: number): void { this.kick('hipY', -0.62 * v); this.kick('spP', 32 * v); this.kick('hdP', -14 * v); this.kick('hipP', 8 * v); }

  /**
   * `speed` is the speed of the body towards its front in metres per second. Somebody who starts on their own leans into the movement,
   * somebody who is pushed lags behind (`pushed` 1).
   */
  apply(p: Pose, speed: number, pushed: number, dt: number): void {
    this.slow += (speed - this.slow) * (1 - Math.exp(-7 * dt));
    const lean = this.lean.step(Math.max(-1, Math.min(1, (speed - this.slow) / 3.2)) * (1 - 2 * pushed), 13, 0.8, dt);
    for (const n of NAMES) {
      const s = this.springs[n];
      if (s.x === 0 && s.v === 0) continue;
      const [hz, z] = CHANNELS[n], most = LIMIT[n];
      s.step(0, hz * TAU, z, dt);
      if (Math.abs(s.x) > most) { s.x = Math.sign(s.x) * most; if (s.x * s.v > 0) s.v = 0; }
      else if (Math.abs(s.x) < most * 1e-4 && Math.abs(s.v) < most * 1e-3) s.reset();
      p[P[n]] += s.x;
    }
    p[P.hipP] += lean * 7; p[P.spP] += lean * 9; p[P.hdP] -= lean * 8; p[P.hipZ] += lean * 0.05; p[P.hipY] -= Math.abs(lean) * 0.03;
  }
  reset(): void { for (const n of NAMES) this.springs[n].reset(); this.lean.reset(); this.slow = 0; }
}
