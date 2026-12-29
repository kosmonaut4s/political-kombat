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

const TAU = Math.PI * 2, PELVIS = 0, LOINS = 1, CHEST = 2, HEAD = 3;
/** Moments of inertia of pelvis, loins, chest and head, as multiples of the first one. */
const INERTIA = [1, 0.5, 0.85, 0.11];
/** frequency in Hz at which everything above a joint would swing on it, and its damping: the head is light and quick, the hips are heavy */
const JOINTS: readonly (readonly [hz: number, damping: number])[] = [[2.1, 0.62], [2.3, 0.55], [2.9, 0.5], [4.1, 0.42]];
/** degrees a joint gives way at most, bent, turned and leaned aside */
const GIVES = [[22, 30, 14], [30, 26, 14], [22, 20, 14], [40, 48, 30]];
const STIFF = JOINTS.map(([hz], i) => (hz * TAU) ** 2 * INERTIA.slice(i).reduce((a, b) => a + b)), DAMP = JOINTS.map(([hz, z], i) => 2 * z * hz * TAU * INERTIA.slice(i).reduce((a, b) => a + b));

/**
 * One axis of the trunk: four masses on top of each other, every one held to the one below by its muscles. A push against one of them
 * runs through the others by itself, each a little later and in its own direction: a blow on the chest lets the head nod, one on the
 * chin drags the chest after it.
 */
class Chain {
  /** degrees and degrees per second against the pose, seen from outside, not from the link below */
  private a = new Float64Array(4);
  private v = new Float64Array(4);
  private axis: 0 | 1 | 2;
  private still = true;
  constructor(axis: 0 | 1 | 2) { this.axis = axis; }
  kick(link: number, v: number): void { this.v[link] += v; this.still = false; }
  step(dt: number): void {
    if (this.still || dt <= 0) return;
    const { a, v } = this, n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let s = 0; s < n; s++) {
      let below = 0;
      for (let i = 0; i < 4; i++) {
        // what the joint below pulls at this link, the link above feels as the opposite
        const pull = i ? STIFF[i] * (a[i] - a[i - 1]) + DAMP[i] * (v[i] - v[i - 1]) : STIFF[0] * a[0] + DAMP[0] * v[0];
        if (i) v[i - 1] += ((pull - below) / INERTIA[i - 1]) * h;
        below = pull;
      }
      v[3] -= (below / INERTIA[3]) * h;
      for (let i = 0; i < 4; i++) a[i] += v[i] * h;
      for (let i = 0; i < 4; i++) {
        const most = GIVES[i][this.axis], from = i ? a[i - 1] : 0, off = a[i] - from;
        if (Math.abs(off) > most) { a[i] = from + Math.sign(off) * most; const w = i ? v[i - 1] : 0; if ((v[i] - w) * off > 0) v[i] = w; }
      }
    }
    let rest = 0;
    for (let i = 0; i < 4; i++) rest = Math.max(rest, Math.abs(a[i]), Math.abs(v[i]) * 0.05);
    if (rest < 2e-3) this.reset();
  }
  /** By how much a link is turned against the one below; the head against the world, because a pose says where it looks and not how the neck is bent. */
  at(link: number): number { return link && link !== HEAD ? this.a[link] - this.a[link - 1] : this.a[link]; }
  reset(): void { this.a.fill(0); this.v.fill(0); this.still = true; }
}

/** everything else that gives way: channel, frequency in Hz, damping, and how far it goes */
const CHANNELS = {
  hipX: [2.3, 0.7, 0.14], hipY: [2.6, 0.72, 0.3], hipZ: [2.2, 0.72, 0.26], lKn: [3, 0.7, 0.8], rKn: [3, 0.7, 0.8],
  lsUp: [3, 0.6, 16], rsUp: [3, 0.6, 16], lsFw: [2.8, 0.55, 16], rsFw: [2.8, 0.55, 16],
  lhX: [2, 0.5, 0.26], lhY: [2, 0.5, 0.3], lhZ: [2, 0.5, 0.24], rhX: [2.1, 0.5, 0.26], rhY: [2.1, 0.5, 0.3], rhZ: [2.1, 0.5, 0.24],
} as const;
type Channel = keyof typeof CHANNELS;
const NAMES = Object.keys(CHANNELS) as Channel[];

/**
 * What a body does by itself: it gives way to blows in the direction they came from, sinks into its knees when it lands and leans
 * against its own weight when it starts or stops. All of it swings back, so nothing stays bent.
 */
export class Reflex {
  private springs = Object.fromEntries(NAMES.map((n) => [n, new Spring()])) as Record<Channel, Spring>;
  private bend = new Chain(0);
  private twist = new Chain(1);
  private tip = new Chain(2);
  private lean = new Spring();
  private slow = 0;

  private kick(c: Channel, v: number): void { this.springs[c].v += v; }
  private push(link: number, pitch: number, yaw = 0, roll = 0): void { this.bend.kick(link, pitch); if (yaw) this.twist.kick(link, yaw); if (roll) this.tip.kick(link, roll); }
  /** The head is thrown forwards (or back, below 0), in degrees per second. */
  nod(v: number): void { this.push(HEAD, v); this.push(CHEST, v * 0.15); }
  /** Something winds round the whole body and turns it, in degrees per second. */
  spin(v: number): void { this.twist.kick(PELVIS, v); this.twist.kick(LOINS, v * 1.6); this.twist.kick(CHEST, v * 2); this.twist.kick(HEAD, v * 2.4); }

  hit(b: Blow): void {
    const p = b.power, back = Math.max(0, -b.z), side = b.x, up = Math.max(0, b.y), down = Math.max(0, -b.y);
    // speeds in degrees per second. What comes from the side twists, what comes straight bends; the coupled joints do the rest
    switch (b.zone) {
      case 'head':
        this.push(HEAD, p * (-820 * back - 640 * up + 620 * down), p * 980 * side, p * -430 * side);
        this.push(CHEST, p * (-430 * back - 330 * up + 300 * down), p * 560 * side, p * -190 * side);
        this.push(LOINS, p * (-250 * back - 150 * up + 120 * down), p * 330 * side, p * -90 * side);
        this.push(PELVIS, p * -40 * back, p * 210 * side, p * -40 * side);
        this.kick('hipZ', p * -1.15 * back); this.kick('hipX', p * 0.75 * side); this.kick('hipY', p * (1.1 * up - 0.55 * (1 - up) - 0.6 * down));
        this.arms(p, back + 0.4 * up, side, 0.9 - 1.5 * up); this.kick('lsUp', p * 130); this.kick('rsUp', p * 130);
        break;
      case 'chest':
        // the ribs go back between shoulders that stay behind
        this.push(CHEST, p * -520 * back, p * 520 * side, p * -170 * side); this.push(LOINS, p * -300 * back, p * 330 * side, p * -80 * side); this.push(PELVIS, p * 40 * back, p * 200 * side);
        this.kick('hipZ', p * -1.9 * back); this.kick('hipX', p * 0.6 * side); this.kick('hipY', p * -0.7);
        this.kick('lsFw', p * 230 * back); this.kick('rsFw', p * 230 * back); this.arms(p, 1.25 * back, side, 0.5);
        break;
      case 'belly':
        // the hips are knocked out from under the trunk, which folds over the fist
        this.push(PELVIS, p * 170 * back, p * 190 * side); this.push(LOINS, p * 420 * back, p * 250 * side); this.push(CHEST, p * 560 * back, p * 180 * side); this.push(HEAD, p * 260 * back);
        this.kick('hipZ', p * -2.4 * back); this.kick('hipX', p * 0.5 * side); this.kick('hipY', p * (-0.9 + 1.7 * up));
        this.kick('lsFw', p * 190); this.kick('rsFw', p * 190);
        break;
      case 'legs': {
        const s = Math.abs(side) > 0.2 ? side : 0.4;
        this.push(PELVIS, p * 110, 0, p * 230 * s); this.push(LOINS, p * 200, 0, p * -240 * s); this.push(CHEST, p * 260, p * -160 * s, p * -250 * s); this.push(HEAD, p * 150, 0, p * -120 * s);
        this.kick('hipY', p * -2.4); this.kick('hipX', p * 1.1 * s); this.kick('lKn', p * -7);
        this.arms(p, 0.4, -s, -0.9);
        break;
      }
    }
  }
  /** The arms stay where they were while the body goes: they fly open and drop. */
  private arms(p: number, forward: number, side: number, drop: number): void {
    this.kick('lhZ', 2.1 * p * forward); this.kick('rhZ', 2.3 * p * forward); this.kick('lhX', p * (2 - 1.3 * side)); this.kick('rhX', p * (-2.2 - 1.3 * side));
    this.kick('lhY', -2.6 * p * drop); this.kick('rhY', -2.3 * p * drop);
  }
  /**
   * The guard takes a blow: the arms are pressed against the body, trunk and hips give way behind them, the knees catch the rest.
   * `high` 1 at the head, 0 at the hips.
   */
  guard(power: number, high = 0.8): void {
    const low = 1 - high;
    this.kick('lhZ', -2.4 * power); this.kick('rhZ', -1.9 * power); this.kick('lhY', 0.5 * power * high); this.kick('lsFw', -170 * power); this.kick('rsFw', -130 * power); this.kick('lsUp', 90 * power * high); this.kick('rsUp', 90 * power * high);
    this.kick('hipZ', (-1 - 0.6 * low) * power); this.kick('hipY', -0.95 * power);
    this.push(CHEST, (-260 * high + 220 * low) * power, 120 * power); this.push(LOINS, (-120 * high + 260 * low) * power, 70 * power); this.push(HEAD, 160 * power);
  }
  /** Somebody stops from one picture to the next. The hips go on for a moment at `v` metres a second, over the foot that is in front already, and come back. */
  halt(v: number): void { this.kick('hipZ', v); }
  /** `v` is the speed at touchdown in metres per second. */
  land(v: number): void {
    this.kick('hipY', -0.62 * v); this.push(LOINS, 24 * v); this.push(CHEST, 34 * v); this.push(PELVIS, 8 * v); this.push(HEAD, 26 * v);
    // the arms go on down and swing back up
    this.kick('lhY', -0.42 * v); this.kick('rhY', -0.42 * v); this.kick('lhX', 0.12 * v); this.kick('rhX', -0.12 * v);
  }

  /**
   * `speed` is the speed of the body towards its front in metres per second. Somebody who starts on their own leans into the movement,
   * somebody who is pushed lags behind (`pushed` 1).
   */
  apply(p: Pose, speed: number, pushed: number, dt: number): void {
    this.slow += (speed - this.slow) * (1 - Math.exp(-7 * dt));
    const lean = this.lean.step(Math.max(-1, Math.min(1, (speed - this.slow) / 3.2)) * (1 - 2 * pushed), 13, 0.8, dt), { bend, twist, tip } = this;
    for (const n of NAMES) {
      const s = this.springs[n];
      if (s.x === 0 && s.v === 0) continue;
      const [hz, z, most] = CHANNELS[n];
      s.step(0, hz * TAU, z, dt);
      if (Math.abs(s.x) > most) { s.x = Math.sign(s.x) * most; if (s.x * s.v > 0) s.v = 0; }
      else if (Math.abs(s.x) < most * 1e-4 && Math.abs(s.v) < most * 1e-3) s.reset();
      p[P[n]] += s.x;
    }
    bend.step(dt); twist.step(dt); tip.step(dt);
    p[P.hipP] += bend.at(PELVIS) + lean * 7; p[P.spP] += bend.at(LOINS) + lean * 9; p[P.chP] += bend.at(CHEST); p[P.hdP] += bend.at(HEAD) - lean * 8;
    p[P.hipYaw] += twist.at(PELVIS); p[P.spYaw] += twist.at(LOINS); p[P.chYaw] += twist.at(CHEST); p[P.hdYaw] += twist.at(HEAD);
    p[P.hipR] += tip.at(PELVIS); p[P.spR] += tip.at(LOINS); p[P.chR] += tip.at(CHEST); p[P.hdR] += tip.at(HEAD);
    p[P.hipZ] += lean * 0.05; p[P.hipY] -= Math.abs(lean) * 0.03;
  }
  reset(): void { for (const n of NAMES) this.springs[n].reset(); this.bend.reset(); this.twist.reset(); this.tip.reset(); this.lean.reset(); this.slow = 0; }
}
