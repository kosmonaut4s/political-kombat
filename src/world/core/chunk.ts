/**
 * The world is made of square pieces that are loaded on their own. x runs to the east, z to the south and y up, all in metres. The origin is a
 * point in the middle of Berlin in the official grid (EPSG:25833), so that surveyed data only has to be shifted.
 */
export const ORIGIN = { east: 390_000, north: 5_820_000 };
export const fromGrid = (east: number, north: number): { x: number; z: number } => ({ x: east - ORIGIN.east, z: ORIGIN.north - north });

/** Length of a side, and how many squares of the ground it is divided into. */
export const CHUNK = 250, CELLS = 50;
export const chunkOf = (v: number): number => Math.floor(v / CHUNK);
export const keyOf = (cx: number, cz: number): string => `${cx}_${cz}`;

/**
 * Something with upright walls and a flat top: a house, a wall, a step. Its corners are x and z in turn, seen from the corner of its chunk, and
 * it lies completely within that chunk. `base` is above the ground where there is a way through below.
 */
export interface Solid { ring: readonly number[]; base: number; top: number; /** look of it, for the picture only */ kind?: number }
/** Something that can be used by whoever stands in front of it. Unlike a corner of a solid its place is one in the world. */
export interface Thing { id: string; x: number; y: number; z: number; title: string; text: string }
export interface Chunk {
  cx: number;
  cz: number;
  /** height of the ground at (CELLS + 1)² points, row by row from north to south */
  heights: Float32Array;
  solids: readonly Solid[];
  things: readonly Thing[];
}
