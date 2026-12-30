import { PROP, TREE } from '../../city/format';
import { CHUNK, type Chunk } from '../../core/chunk';

/** Half the width of a car and of a bus, metres between the road and their floor, their height with everything they do up there, and the air that they keep around them. */
export const CAR = { half: 1, low: 3.6, high: 2.1 }, BUS = { half: 1.28, low: 3.6, high: 3.75 }, AIR = 0.22;
/** Leaves may brush a car by this much. */
const BRUSH = 0.15;

/** Widest part of a crown between two heights above the ground, as the shader of the trees draws it. */
export function crown(high: number, r: number, shape: number, y0: number, y1: number): number {
  const from = Math.max(high * (shape < TREE.slim ? 0.3 : 0.14), Math.min(2.3, high * 0.5)), half = (high - from) * 0.54, mid = from + (high - from) * 0.456, k = (Math.max(y0, Math.min(y1, mid)) - mid) / half;
  return k * k >= 1 ? 0 : r * Math.sqrt(1 - k * k);
}

/** What the lanes have to keep away from in a piece of the city, for `avoid`, and where its traffic lights are, x and z in turn. */
export function postsOf(c: Chunk): { posts: number[]; lights: number[] } {
  const { trees, lamps, props } = c.city!.a, ox = c.cx * CHUNK, oz = c.cz * CHUNK, posts: number[] = [], lights: number[] = [], put = (x: number, z: number, r: number) => { posts.push(x, z, r + CAR.half + AIR, r + BUS.half + AIR); };
  for (let i = 0; i < trees.length; i += 6) {
    const high = trees[i + 3] / 10, wide = trees[i + 4] / 10, shape = trees[i + 5], trunk = 0.08 + 0.011 * high + AIR;
    // the same rule as in PropsNear: five metres is what the register says when nobody has measured the crown
    const r = Math.max(1.2, wide === 5 && shape !== TREE.slim ? Math.max(5, high * 0.44) : wide) / 2, leaf = (b: typeof CAR) => Math.max(trunk, crown(high, r, shape, b.low, b.low + b.high) - BRUSH) + b.half;
    posts.push(ox + trees[i] / 100, oz + trees[i + 2] / 100, leaf(CAR), leaf(BUS));
  }
  for (let i = 0; i < lamps.length; i += 6) put(ox + lamps[i] / 100, oz + lamps[i + 2] / 100, lamps[i + 4] ? 0.12 : 0.3);
  for (let i = 0; i < props.length; i += 5) {
    const x = ox + props[i] / 100, z = oz + props[i + 2] / 100, kind = props[i + 4];
    if (kind === PROP.signal) lights.push(x, z);
    if (kind === PROP.signal || kind === PROP.mast || kind === PROP.flagpole) put(x, z, 0.2);
  }
  return { posts, lights };
}

/** Places are kept in steps of 8 cm, distances in millimetres; how many there are takes two numbers. shortcut: 16 bits reach 2730 m from the middle, finer steps or a city beyond that need 32. */
const PLACE = 12, ROOM = 1000;
/** All of them for the whole city in one file (assets/cars/posts.bin, made by tests/unit/cars.test.ts with POSTS=1): every device has to know the same lanes from the beginning, or the cars would drive differently for everybody. */
export const packPosts = (posts: readonly number[], lights: readonly number[]): Int16Array => Int16Array.from([(posts.length / 4) & 0x7fff, (posts.length / 4) >> 15, ...posts.map((v, i) => Math.round(v * (i % 4 < 2 ? PLACE : ROOM))), ...lights.map((v) => Math.round(v * PLACE))]);
export function unpackPosts(a: Int16Array): { posts: number[]; lights: number[] } { const n = (a[0] + a[1] * 0x8000) * 4 + 2; return { posts: Array.from(a.subarray(2, n), (v, i) => v / (i % 4 < 2 ? PLACE : ROOM)), lights: Array.from(a.subarray(n), (v) => v / PLACE) }; }
