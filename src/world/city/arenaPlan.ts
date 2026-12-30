/**
 * What stands around the stage of each arena and has a body, in its own metres: along the stage, towards the camera (which looks from +z), half the
 * width and depth, and the height. The stage (8 m to both sides, 1.5 to the back) and all before it stay free. ArenaShapes.ts draws the same.
 */
export type Block = readonly [u: number, v: number, w: number, d: number, h: number];
const mirrored = (...b: Block[]): Block[] => b.flatMap((e) => [e, [-e[0], e[1], e[2], e[3], e[4]] as const]);
export const ARENA_BLOCKS: Readonly<Record<string, readonly Block[]>> = {
  plenum: [[0, -3.4, 0.8, 0.45, 1.3], ...mirrored([3.4, -6, 1.6, 1.1, 1.3], [6.3, -4.4, 1.3, 1.3, 1.3]), [0, -6.8, 1.9, 1.1, 1.3]],
  kolonnade: [[0, -5.5, 6.9, 0.7, 6]],
  sparpaket: [[0, -5.2, 2.3, 1.6, 3], ...mirrored([5.4, -4.6, 1.2, 1, 2.2])],
  aktenregen: [[0, -5.6, 4.6, 0.5, 3.4], ...mirrored([6.8, -4, 0.7, 0.6, 4.6])],
  schwebezeit: [[0, -5.6, 1.4, 1.4, 1.6], ...mirrored([6.6, -4.2, 0.6, 0.6, 1.2])],
  umspannwerk: [[0, -5.6, 2.3, 1, 2.6], ...mirrored([5.6, -4.8, 0.9, 0.9, 5])],
  'gleis-null': [[0, -5.6, 7.4, 1, 3.4]],
  rampenlicht: [[0, -5.4, 6.6, 0.7, 5.4]],
  gegenwind: [...mirrored([5.6, -5, 0.3, 0.3, 6]), [0, -6.4, 0.3, 0.3, 7.5], [-2.8, -4.6, 1.5, 0.5, 1], [2.8, -4.6, 1.5, 0.5, 1]],
  ladepark: [[0, -5.6, 1.2, 1, 3.2], ...mirrored([3.6, -5.2, 0.45, 0.35, 2.3], [6.2, -4.6, 0.45, 0.35, 2.3])],
};
