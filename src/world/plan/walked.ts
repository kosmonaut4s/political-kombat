import { COLS, DISTRICTS, middleOf, readWalk, TILE, TILES, type Walked } from '../city/life';

/** A picture of where somebody has been in a district, one point for each square, and the metres it covers. Both maps lay it over the plan. */
export interface Lit { canvas: HTMLCanvasElement; x: number; z: number; w: number; h: number }
const BOXES = DISTRICTS.map(({ id }) => { const all = TILES[id].map((k) => [k % COLS, Math.floor(k / COLS)]), i0 = Math.min(...all.map(([i]) => i)) - 1, j0 = Math.min(...all.map(([, j]) => j)) - 1, [x, z] = middleOf(j0 * COLS + i0); return { id, all, i0, j0, x: x - TILE / 2, z: z - TILE / 2, w: Math.max(...all.map(([i]) => i)) - i0 + 2, h: Math.max(...all.map(([, j]) => j)) - j0 + 2 }; });
export function litOf(walked: Walked): Lit[] {
  return BOXES.filter(({ id }) => walked[id]).map(({ id, all, i0, j0, x, z, w, h }) => {
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!; canvas.width = w; canvas.height = h; c.fillStyle = 'rgb(255 205 96 / 0.42)';
    readWalk(id, walked[id]).forEach((on, k) => { if (on) c.fillRect(all[k][0] - i0, all[k][1] - j0, 1, 1); }); return { canvas, x, z, w: w * TILE, h: h * TILE };
  });
}
