import type { Plan } from '../city/source';

type Area = Plan['area'];
/** What of the city can be seen: the point in the middle of the picture in metres, and pixels for a metre. */
export interface Sight { x: number; z: number; zoom: number }
/** in CSS pixels */
export interface Size { w: number; h: number }

/** Pixels for a metre from which on there is nothing more to be seen on the plan. */
const CLOSEST = 7;
/** The city reaches at least so far beyond the middle, as a share of the screen: at its edge there is still more city than night. */
const EDGE = 0.15;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const toScreen = (s: Sight, { w, h }: Size, x: number, z: number): [number, number] => [w / 2 + (x - s.x) * s.zoom, h / 2 + (z - s.z) * s.zoom];
export const toWorld = (s: Sight, { w, h }: Size, px: number, py: number): [number, number] => [s.x + (px - w / 2) / s.zoom, s.z + (py - h / 2) / s.zoom];

/** The city is never much smaller than the screen and always fills its middle: so it cannot get lost. */
export function limit(s: Sight, { w, h }: Size, a: Area, closest = CLOSEST): Sight {
  const zoom = clamp(s.zoom, Math.min(w / (a.x1 - a.x0), h / (a.z1 - a.z0)) * 0.94, closest);
  const within = (v: number, from: number, to: number, screen: number) => { const m = Math.min((screen * EDGE) / zoom, (to - from) / 2); return clamp(v, from + m, to - m); };
  return { x: within(s.x, a.x0, a.x1, w), z: within(s.z, a.z0, a.z1, h), zoom };
}
/** Closer or further away; what lies under this point of the screen stays there. */
export function zoomAt(s: Sight, size: Size, a: Area, factor: number, px: number, py: number, closest?: number): Sight {
  const { zoom } = limit({ ...s, zoom: s.zoom * factor }, size, a, closest), [x, z] = toWorld(s, size, px, py);
  return limit({ x: x - (px - size.w / 2) / zoom, z: z - (py - size.h / 2) / zoom, zoom }, size, a, closest);
}
/** A share of the way to another view. The point that both have at the same place of the screen stays there on the whole way. */
export function approach(from: Sight, to: Sight, k: number): Sight {
  const zoom = from.zoom * (to.zoom / from.zoom) ** k, way = 1 / from.zoom - 1 / to.zoom, u = Math.abs(way) < 1e-6 ? k : (1 / from.zoom - 1 / zoom) / way;
  return { x: from.x + (to.x - from.x) * u, z: from.z + (to.z - from.z) * u, zoom };
}

/** How far the rim of the small map is from whoever stands on it: to each side, up and down. */
export interface Rim { side: number; up: number; down: number }
/** On the small map something is shown where it is, or at the rim in its direction. */
export function atRim(x: number, y: number, { side, up, down }: Rim): { x: number; y: number; far: boolean } {
  const k = Math.max(Math.abs(x) / side, y < 0 ? -y / up : y / down);
  return k > 1 ? { x: x / k, y: y / k, far: true } : { x, y, far: false };
}
/** The longest round distance that is not wider than this many pixels. */
export const roundLength = (zoom: number, most: number): number => [1000, 500, 200, 100, 50, 20].find((m) => m * zoom <= most) ?? 10;
