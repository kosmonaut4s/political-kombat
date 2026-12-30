import type { Emit, SpriteId } from '@/game/effects/Particles';
import type { Fx } from '@/game/effects/Fx';

/** What is in the air around somebody who enters or presents themselves. */
export type Air = 'raute' | 'fog' | 'sparks' | 'leaves' | 'bubbles' | 'frost' | 'stars' | 'coins' | 'dust' | 'embers' | 'flashes' | 'papers' | 'glow' | 'smoke' | 'show';

const r = (a: number, b: number) => a + Math.random() * (b - a);
/** Round the body, `from`..`to` metres above the ground. */
const ring = (wide: number, from: number, to: number) => { const a = r(0, 6.283); return { x: Math.cos(a) * wide * r(0.5, 1), y: r(from, to), z: Math.sin(a) * wide * r(0.5, 1) }; };
type Made = Emit & { x: number; y: number; z: number };

const mist = (color: string, alpha: number): Made => ({ sprite: 'smoke', additive: false, ...ring(0.75, 0.02, 0.45), vx: r(-0.35, 0.35), vy: r(0.05, 0.4), vz: r(-0.2, 0.3), size: r(0.45, 0.85), grow: 2.1, life: r(1, 1.9), color, alpha, drag: 1.2, spin: r(-0.5, 0.5) });
const mote = (color: string, power: number, size = 0.05): Made => ({ sprite: 'dot', ...ring(0.8, 0.1, 1.9), vx: r(-0.2, 0.2), vy: r(0.15, 0.7), vz: r(-0.2, 0.2), size: r(0.5, 1.3) * size, grow: 0.3, life: r(0.8, 1.7), color, power, drag: 0.6 });
/** Something solid that is thrown up and comes down again, tumbling. */
const thing = (sprite: SpriteId, color: string, size: number, up = 3): Made => ({ sprite, additive: false, ...ring(0.35, 0.7, 1.5), vx: r(-1.9, 1.9), vy: r(0.5, 1) * up, vz: r(-0.6, 1.4), size: r(0.8, 1.25) * size, life: r(1.3, 2.3), color, gravity: 4.6, drag: 0.9, spin: r(-7, 7), rot: r(0, 6.28) });
const spark = (color: string, y0 = 0.05, y1 = 0.25): Made => ({ sprite: 'spark', ...ring(0.35, y0, y1), vx: r(-3.4, 3.4), vy: r(1.4, 5), vz: r(-0.6, 1.8), size: r(0.03, 0.06), life: r(0.25, 0.65), color, power: 3, gravity: 9, drag: 1.4, stretch: 1.6 });
/** A camera that goes off somewhere in the dark behind. */
const bulb = (): Made => ({ sprite: 'flare', x: r(-4.5, 4.5), y: r(0.9, 2.3), z: r(-5.5, -3), size: r(0.35, 0.8), grow: 1.4, life: r(0.07, 0.15), color: '#e8f1ff', power: 5 });

/** `rate`: how many a second on the way. `burst`: how many of `pop` when the pose is struck. */
const AIRS: Readonly<Record<Air, { rate: number; each: () => Made; burst: number; pop: () => Made }>> = {
  raute: { rate: 9, each: () => mote('#8fb4ff', 2), burst: 12, pop: () => ({ ...mote('#cfdcff', 2.6, 0.1), sprite: 'raute', ...ring(0.25, 0.95, 1.2), vx: r(-1.4, 1.4), vy: r(-0.4, 1.6), vz: r(0.2, 1), size: r(0.1, 0.2), life: r(0.6, 1.1) }) },
  fog: { rate: 24, each: () => mist('#97a3b3', 0.2), burst: 9, pop: () => mist('#aab6c4', 0.2) },
  sparks: { rate: 14, each: () => spark('#ffb45a'), burst: 26, pop: () => spark('#ffd08a', 0.05, 0.4) },
  leaves: { rate: 13, each: () => ({ ...thing('leaf', '#79b53d', 0.09, 1.6), vx: r(0.4, 1.8), gravity: 0.7, drag: 0.8, life: r(1.4, 2.6) }), burst: 18, pop: () => ({ ...thing('leaf', '#93c94f', 0.1, 2.6), gravity: 1.6 }) },
  bubbles: { rate: 16, each: () => ({ ...mote('#ffcf62', 1.5), sprite: 'bubble', size: r(0.03, 0.09), vy: r(0.4, 1.1) }), burst: 22, pop: () => ({ ...mote('#ffdf8c', 1.8), sprite: 'bubble', ...ring(0.5, 0.1, 1.3), size: r(0.04, 0.12), vy: r(0.7, 1.8) }) },
  frost: { rate: 18, each: () => (Math.random() < 0.5 ? mist('#a9cfe6', 0.13) : { ...mote('#d9f1ff', 1.7), sprite: 'flake', size: r(0.03, 0.07), vy: r(-0.4, 0.1), spin: r(-2, 2) }), burst: 16, pop: () => ({ ...mote('#e6f6ff', 2.2), sprite: 'flake', size: r(0.04, 0.1), vx: r(-1.3, 1.3), vy: r(-0.2, 1.2) }) },
  stars: { rate: 9, each: () => ({ ...mote('#ffd84a', 1.9), sprite: 'star', size: r(0.05, 0.1), spin: r(-2, 2) }), burst: 12, pop: () => ({ ...mote('#ffe27a', 2.5), sprite: 'star', ...ring(0.4, 1, 1.7), vx: r(-1.8, 1.8), vy: r(-0.2, 1.5), size: r(0.08, 0.17), spin: r(-4, 4) }) },
  coins: { rate: 7, each: () => mote('#ffd75a', 2.2, 0.04), burst: 16, pop: () => thing('coin', '#ffce45', 0.075) },
  dust: { rate: 16, each: () => mist('#a39a8a', 0.16), burst: 12, pop: () => ({ ...mist('#b1a795', 0.22), vx: r(-1.6, 1.6) }) },
  embers: { rate: 18, each: () => ({ ...mote('#ff5a2a', 2.8), sprite: 'ember', size: r(0.03, 0.07), vy: r(0.5, 1.4) }), burst: 22, pop: () => ({ ...mote('#ff7a3a', 3.2), sprite: 'ember', size: r(0.04, 0.09), vx: r(-1.2, 1.2), vy: r(0.8, 2.4) }) },
  flashes: { rate: 9, each: bulb, burst: 9, pop: bulb },
  papers: { rate: 5, each: () => ({ ...thing('paper', '#e6e2d6', 0.17, 1.4), gravity: 1.3 }), burst: 15, pop: () => ({ ...thing('paper', '#eeeade', 0.19, 3.4), gravity: 2.6 }) },
  glow: { rate: 20, each: () => mote('#ffdca0', 2, 0.045), burst: 18, pop: () => mote('#ffe9bd', 2.6, 0.07) },
  smoke: { rate: 26, each: () => mist('#565c66', 0.3), burst: 10, pop: () => (Math.random() < 0.6 ? mist('#666d78', 0.3) : { ...mote('#ff8a4a', 2.4), sprite: 'ember' }) },
  show: { rate: 11, each: () => (Math.random() < 0.55 ? bulb() : mote('#ffd66a', 2.2, 0.05)), burst: 24, pop: () => (Math.random() < 0.25 ? bulb() : { ...thing('coin', '#ffd24f', 0.05, 3.2), sprite: Math.random() < 0.6 ? 'coin' : 'star' }) },
};

/** The air round a place, picture by picture; `k` 0..1 is how much of it there is. */
export function breathe(air: Air, fx: Fx, x: number, z: number, dt: number, k: number) {
  for (let n = AIRS[air].rate * fx.particles.density * k * dt; n > 0; n--) if (Math.random() < n) put(fx, AIRS[air].each(), x, z);
}
/** All at once, when a pose is struck. */
export function burst(air: Air, fx: Fx, x: number, z: number) { for (let i = fx.particles.count(AIRS[air].burst); i > 0; i--) put(fx, AIRS[air].pop(), x, z); }
/** Ballots and paper in the colour of whoever has won, coming down over the place. */
export function rain(fx: Fx, x: number, dt: number, k: number, accent: string) {
  for (let n = 90 * fx.particles.density * k * dt; n > 0; n--) if (Math.random() < n) {
    const ballot = Math.random() < 0.3;
    fx.particles.emit({ sprite: ballot ? 'paper' : 'shard', additive: false, x: x + r(-3, 3), y: r(3.2, 4.4), z: r(-2.4, 1.1), vx: r(-0.5, 0.5), vy: r(-1.4, -0.5), vz: r(-0.3, 0.3), size: ballot ? r(0.14, 0.2) : r(0.05, 0.09), life: r(2.6, 4), color: ballot ? '#ece7da' : PAPER[Math.floor(Math.random() * 3)] ?? accent, gravity: 0.5, drag: 0.8, spin: r(-6, 6) });
  }
}
/** Confetti in one colour: larger than those between the ballots, so that the colour is what one sees. */
export function confetti(fx: Fx, x: number, dt: number, k: number, colour: string) {
  for (let n = 70 * fx.particles.density * k * dt; n > 0; n--) if (Math.random() < n) fx.particles.emit({ sprite: 'shard', additive: false, x: x + r(-3.4, 3.4), y: r(3.2, 4.6), z: r(-2.6, 0.9), vx: r(-0.6, 0.6), vy: r(-1.3, -0.4), vz: r(-0.3, 0.3), size: r(0.1, 0.19), life: r(2.8, 4.2), color: colour, power: 1.5, gravity: 0.5, drag: 0.8, spin: r(-7, 7), rot: r(0, 6.28) });
}
const PAPER = ['#ffd257', '#f3efe4', undefined];
function put(fx: Fx, e: Made, x: number, z: number) { e.x += x; e.z += z; fx.particles.emit(e); }
