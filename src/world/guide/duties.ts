import type { Stop } from './jobs';

/** What the server says about a mission of another player, as far as the world has to know it. */
export interface Asked { id: string; type: string; points?: readonly Stop[]; area?: Stop & { r: number }; part?: { seen: readonly number[] } }
/** What is left of it: places, one after the other where that counts, or for something hidden only the area. */
export interface Duty { id: string; stops: readonly (Stop & { r?: number })[]; inOrder: boolean }
const IN_ORDER: readonly string[] = ['transport', 'timed', 'contest'];

export function dutyOf({ id, type, points, area, part }: Asked): Duty {
  const seen = part?.seen ?? [];
  return { id, inOrder: IN_ORDER.includes(type), stops: area ? (seen[0] ? [] : [area]) : (points ?? []).filter((_, i) => !seen[i]) };
}
/** Where to go next: the next one in an order, otherwise the nearest one. */
export function goalOf({ stops, inOrder }: Duty, x: number, z: number): (Stop & { r?: number }) | null {
  const far = (s: Stop) => Math.hypot(s.x - x, s.z - z);
  return inOrder ? stops[0] ?? null : stops.reduce<(Stop & { r?: number }) | null>((a, b) => (a && far(a) <= far(b) ? a : b), null);
}
