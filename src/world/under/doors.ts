import type { Hole, Solid } from '../core/chunk';
import { FALL, type Flight, FLIGHTS, inRoom, linesOf, PLATFORM, RUN, STAIR } from './area';
import { LINES, STATIONS, type StationId } from './net';

/**
 * How one gets from the street to a platform and back. The stairs of both lead to one and the same passage, of which each has its half: whoever is through
 * the middle of it goes on in the other one. So nobody waits, and the city and what lies below it never have to be there in the same picture.
 */
const { half, wall, flat, room, steps, rise, run } = STAIR, WIDE = half + wall, LONG = flat - 0.1;
/** Heights above the pavement: the wall around the stairs, and the house over the passage at its front and behind that. */
export const PARAPET = 1.1, HOUSE = [3.3, 2.5] as const;

/** One end of a passage: where its stairs end, and the direction that leads on into it. */
export interface End { id: StationId; /** null: in the street */ line: string | null; x: number; y: number; z: number; yaw: number }
export interface Door extends End { line: null; /** the mouth of the stairs and the pavement there */ mouth: { x: number; y: number; z: number } }
export const DOORS: readonly Door[] = STATIONS.map(({ id, door: [x, z, yaw, y] }) => ({ id, line: null, x: x + Math.sin(yaw) * RUN, z: z + Math.cos(yaw) * RUN, y: y - FALL, yaw, mouth: { x, y, z } }));
const ENDS = new Map(FLIGHTS.map((f): [Flight, End] => { const { hall, s } = f, [x, z] = inRoom(hall, s * (STAIR.from + RUN), 0); return [f, { id: hall.id!, line: hall.line, x, z, y: hall.floor + PLATFORM.high + FALL, yaw: Math.atan2(hall.dx * s, hall.dz * s) }]; })), endOf = (f: Flight): End => ENDS.get(f)!;
/** Every way through a passage. From the street one comes to the first line of a station, and from there to the other one. */
export const WAYS: readonly { from: End; to: End }[] = [
  ...FLIGHTS.map((f) => ({ from: endOf(f), to: f.to === 'street' ? DOORS.find((d) => d.id === f.hall.id)! : endOf(FLIGHTS.find((o) => o.hall === f.to && o.to !== 'street')!) })),
  ...DOORS.map((d) => ({ from: d, to: endOf(FLIGHTS.find((f) => f.hall.id === d.id && f.hall.line === linesOf(d.id)[0] && f.to === 'street')!) })),
];

/** How far into the passage of an end somebody is, and how far across it; null when they are not in it. */
export function within(e: End, x: number, y: number, z: number): [into: number, across: number] | null {
  const s = Math.sin(e.yaw), c = Math.cos(e.yaw), dx = x - e.x, dz = z - e.z, u = dx * s + dz * c, v = dx * c - dz * s;
  return u > 0 && u < flat && Math.abs(v) < WIDE && Math.abs(y - e.y) < 1.5 ? [u, v] : null;
}
/** The way somebody has to take on the other side who is through the middle of a passage. */
export const wayAt = (x: number, y: number, z: number): { from: End; to: End } | null => WAYS.find(({ from }) => (within(from, x, y, z)?.[0] ?? 0) > STAIR.pass) ?? null;
/** The same place in the passage as the other end has it, and by how much everything is turned there. */
export function across({ from, to }: { from: End; to: End }, x: number, y: number, z: number): { x: number; y: number; z: number; turn: number } {
  const [u, v] = within(from, x, y, z) ?? [STAIR.pass, 0], s = Math.sin(to.yaw), c = Math.cos(to.yaw), into = LONG - u;
  return { x: to.x + s * into - c * v, z: to.z + c * into + s * v, y: to.y + (y - from.y), turn: to.yaw + Math.PI - from.yaw };
}

/** What is missing in the pavement for the stairs and the passage. */
export const holeOf = ({ mouth: { x, z }, y, yaw }: Door): Hole => ({ x, z, s: Math.sin(yaw), c: Math.cos(yaw), long: RUN + flat + wall, half: WIDE, y });
/** Everything of an entrance that is in the way, with its corners in the world. */
export function doorSolids({ mouth: { x, y, z }, yaw }: Door): Solid[] {
  const s = Math.sin(yaw), c = Math.cos(yaw), low = y - FALL, end = RUN + flat, box = (l0: number, l1: number, a0: number, a1: number, base: number, top: number, thin?: true): Solid => ({ ring: [[l0, a0], [l1, a0], [l1, a1], [l0, a1]].flatMap(([l, a]) => [x + s * l + c * a, z + c * l - s * a]), base, top, ...(thin && { thin }) });
  return [
    ...Array.from({ length: steps }, (_, i) => box(i * run, (i + 1) * run, -WIDE, WIDE, low - 0.4, y - (i + 1) * rise)),
    ...[-WIDE, half].flatMap((a) => [box(0, RUN, a, a + wall, low - 0.4, y + PARAPET, true), box(RUN, end, a, a + wall, low - 0.4, low + room)]),
    box(end, end + wall, -WIDE, WIDE, low - 0.4, low + room), box(RUN, RUN + flat / 2, -WIDE, WIDE, low + room, y + HOUSE[0]), box(RUN + flat / 2, end + wall, -WIDE, WIDE, low + room, y + HOUSE[1]),
  ];
}
const ALL = DOORS.map((d) => ({ d, hole: holeOf(d), solids: doorSolids(d) }));
/** What stands on the pavement there, for the passers-by. */
export const STANDS: readonly Solid[] = DOORS.map((d) => { const { x, z, s, c, long, half: w } = holeOf(d); return { ring: [[-0.4, -w], [long, -w], [long, w], [-0.4, w]].flatMap(([l, a]) => [x + s * l + c * a, z + c * l - s * a]), base: d.mouth.y - 1, top: d.mouth.y + HOUSE[0] }; });
export const doorsIn = (x0: number, z0: number, side: number) => ALL.filter(({ d: { mouth: { x, z } } }) => x > x0 - 16 && x < x0 + side + 16 && z > z0 - 16 && z < z0 + side + 16);
/** The nearest entrance within `r` metres of its mouth. */
export function doorNear(x: number, z: number, r: number): Door | null { let best: Door | null = null, least = r; for (const d of DOORS) { const far = Math.hypot(d.mouth.x - x, d.mouth.z - z); if (far < least) { least = far; best = d; } } return best; }
/** The colours of the lines that stop there, the first one first. */
export const coloursOf = (id: StationId): string[] => linesOf(id).map((l) => LINES.find((o) => o.id === l)!.colour);
