import { Rng } from '@/utils/random';
import { DECK, onRoof, type Roof } from '../city/roofs';
import { SWITCH } from '../guide/tale';
import { CAST, type Clip, MOVES } from './cast';
import type { Person } from './crowd';

/** Somebody at a party on a roof. They belong to nobody's crowd: what they do only follows from the time, so everybody sees the same. */
export interface RoofGuest extends Person { /** their place */ px: number; pz: number; clips: readonly Clip[]; /** seconds they are ahead of the others */ off: number }

const DANCE: readonly Clip[] = ['dance', 'dance', 'dance', 'clap', 'dance', 'laugh', 'cheer'], BAR: readonly Clip[] = ['drink', 'talk', 'laugh', 'drink', 'listen'], EDGE: readonly Clip[] = ['laugh', 'photo', 'drink', 'talk', 'dance'];
/** Seconds of one thing, in which one turns into the next, and the space each of them needs from the player. */
const EACH = 9, MIX = 0.35, SPACE = 0.7;
const place = (rng: Rng): [u: number, v: number, face: number, clips: readonly Clip[]][] => {
  const floor: [number, number, number, readonly Clip[]][] = [], shake = () => rng.range(-0.22, 0.22);
  // most look at the desk, some at each other
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) floor.push([i * 1.4 + shake(), j * 1.35 - 0.3 + shake(), rng.next() < 0.65 ? Math.PI + rng.range(-0.5, 0.5) : rng.range(-Math.PI, Math.PI), DANCE]);
  for (let i = floor.length - 1; i > 0; i--) { const k = rng.int(i + 1); [floor[i], floor[k]] = [floor[k], floor[i]]; }
  const bar: typeof floor = [-0.4, 0.8, 2.2].map((v) => [4.55, v, Math.PI / 2 + rng.range(-0.35, 0.35), BAR]), edge: typeof floor = [[-1.6, 6.3, 0.3, EDGE], [2.2, 6.4, -0.2, EDGE], [3.1, 6.2, -1, EDGE], [-4.6, -3, 2.3, EDGE], [-5.3, -2.2, 1.9, EDGE], [4.9, 4.7, -2.2, EDGE]];
  // however few there are, somebody makes the music, somebody pours, and most of the others dance
  return [[0, -6.05, 0, ['dance', 'clap', 'dance', 'cheer']], [6.25, 1, -Math.PI / 2, ['talk', 'idle', 'laugh', 'listen']], ...floor.splice(0, 5), bar[0], ...floor.splice(0, 4), edge[0], ...floor.splice(0, 4), bar[1], edge[1], edge[3], ...floor.splice(0, 5), bar[2], edge[2], edge[4], ...floor, edge[5]];
};

/** The first `most` guests of a party, among the first `kinds` of CAST. */
export function guestsOf(roof: Roof, most: number, kinds: number): RoofGuest[] {
  const rng = new Rng([...roof.id].reduce((n, c) => n * 31 + c.charCodeAt(0) >>> 0, 7));
  return place(rng).map(([u, v, face, clips]): RoofGuest => {
    const { x, z } = onRoof(roof, u, v), own = rng.next();
    return { avatar: rng.int(1 << 16) % kinds, own, x, y: roof.y + DECK.high, z, px: x, pz: z, heading: roof.turn + face, clips, off: rng.range(EACH, 400), clip: 'idle', at: 0, from: 'idle', fromAt: 0, mix: 0, umbrella: false, there: 1, tilt: 0, speed: 0, guest: -1, guise: -1 };
  }).filter((g) => Math.hypot(g.px - SWITCH.x, g.pz - SWITCH.z) > 3.7 /* the main switch stands at the rail of one of them */).slice(0, most);
}
/** What they do at this time. Whoever dances beside the player makes room. */
export function party(guests: readonly RoofGuest[], time: number, x: number, y: number, z: number): void {
  for (const p of guests) {
    const t = time + p.off, k = Math.floor(t / EACH), into = t - k * EACH, does = (n: number) => p.clips[(n * 7 + Math.floor(n / p.clips.length)) % p.clips.length], long = (c: Clip) => MOVES[CAST[p.avatar].sex][c].seconds;
    p.clip = does(k); p.at = into % long(p.clip); p.from = does(k - 1); p.fromAt = (into + EACH) % long(p.from); p.mix = Math.max(0, 1 - into / MIX);
    const dx = p.px - x, dz = p.pz - z, d = Math.hypot(dx, dz), push = Math.abs(y - p.y) < 2 && d < SPACE ? SPACE - d : 0;
    p.x = p.px + (d > 0.01 ? dx / d : 1) * push; p.z = p.pz + (d > 0.01 ? dz / d : 0) * push;
  }
}
