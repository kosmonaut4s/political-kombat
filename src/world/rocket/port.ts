/**
 * What stands around the rocket: the apron, the control centre, the workshop and the fuel store. Metres from the axis of the rocket, +x east and +z south; tools/rocket/port.py builds the large things with the same numbers.
 */
import { PAD } from './pad';

/** The apron: what it covers, how high it is above the ground of the city, and the steps around it. */
export const APRON = { x0: 15, x1: 68.5, z0: -13, z1: 38.5, top: PAD.top - 0.7, steps: 5, rise: 0.28, tread: 0.7 } as const;
/** The control centre with its door of glass, open to the west; the workshop; where the tanks lie; the ring for landing. */
export const CENTRE = { x: 36, z: -4, deep: 4.5, wide: 7, high: 4.7 } as const, HALL = { x: 55, z: 24, long: 9.5, wide: 8.35 } as const, STORE = { x: 57, z: -3 } as const, CIRCLE = { x: 29, z: 23, r: 8 } as const;
/** Where one stands to use something: the pump, the test of all systems, and the lift of the tower below and above. */
export const PUMP = { x: 22.5, z: -7.6 } as const, TEST = { x: 34.2, z: -3.3 } as const;
/** Masts with lamps, and how high these are. */
export const MASTS: readonly (readonly [number, number])[] = [[19, 37], [43, 37], [67, 37], [67, 13.5], [67, -11.5], [29, -12.5]], LAMP = 10.3;

export type Prop = 'terminal' | 'rack' | 'pump' | 'barrel' | 'crate' | 'arm' | 'truck' | 'barrier' | 'hangar' | 'dish' | 'engine' | 'power';
/** x, z, turn, and how high above the apron. */
type At = readonly [x: number, z: number, turn: number, y?: number];
const W = -Math.PI / 2, UP = 0.16;
export const PROPS: Readonly<Record<Prop, readonly At[]>> = {
  terminal: [[35.2, -3.3, W, UP], [35.2, -6.2, W, UP], [35.2, -9, W, UP], [37.6, -1.8, W, UP + 0.18], [37.6, -4.6, W, UP + 0.18], [37.6, -7.4, W, UP + 0.18]],
  rack: [[35.4, 2.1, Math.PI, UP], [36.6, 2.1, Math.PI, UP], [37.8, 2.1, Math.PI, UP], [34.4, -10.1, 0, UP], [35.6, -10.1, 0, UP], [36.8, -10.1, 0, UP], [62.4, 23, W], [62.4, 24.2, W], [62.4, 25.4, W]],
  pump: [[PUMP.x + 1.1, PUMP.z - 0.6, -0.9]],
  barrel: [[26, -9.6, 0.3], [26.9, -9.2, 1.4], [26.5, -8.6, 2.2], [45.2, 14.2, 0.2], [46, 14.5, 1.9], [45.4, 15, 3.1], [45.6, 14.6, 0.8, 1.15]],
  crate: [[44.4, 33.6, 0.1], [46.2, 33.8, -0.2], [45.2, 33.7, 0.35, 0.95], [44.3, 35, 1.5], [60.5, 9.9, 0.4], [51.2, 24, W], [61.8, 28.6, 0.2], [61.6, 28.7, 0.5, 0.95]],
  arm: [[46.5, 20.5, 2.4], [52, 27.4, 2.6]], engine: [[51.2, 24, W, 0.95]], power: [[61.6, 19.6, W]],
  truck: [[56, 6.4, Math.PI / 2]], barrier: [[27, 37.2, 0], [29.8, 37.2, 0], [38, 37.2, 0], [40.8, 37.2, 0], [20.5, 30.5, 0.9], [37.5, 15.5, -0.8]],
  hangar: [[HALL.x, HALL.z, W]], dish: [[CENTRE.x - 1.5, CENTRE.z + 3.6, 0.6, CENTRE.high + 0.34]],
};
/** Half of what it takes up on the ground, and its height; what is not here cannot be run into. */
const SIZE: Partial<Record<Prop, readonly [number, number, number]>> = { terminal: [0.45, 0.45, 1.5], rack: [0.5, 0.5, 2.1], pump: [0.5, 0.5, 2], barrel: [0.35, 0.35, 1.15], crate: [0.75, 0.45, 0.95], arm: [0.9, 0.9, 2.6], engine: [0.55, 1.1, 1.8], power: [1.2, 1, 2], truck: [1.5, 4.25, 3], barrier: [1.3, 0.35, 1.2] };

export interface Block { corners: [number, number][]; base: number; top: number }
/** A box around a middle, turned. */
const block = (x: number, z: number, a: number, b: number, turn: number, base: number, top: number): Block => { const c = Math.cos(turn), s = Math.sin(turn); return { corners: ([[-a, -b], [a, -b], [a, b], [-a, b]] as const).map(([p, q]) => [x + p * c + q * s, z - p * s + q * c]), base, top }; };
/** Everything of it somebody can stand on or run into. */
export function portBlocks(): Block[] {
  const { x0, x1, z0, z1, top, steps, rise, tread } = APRON, C = CENTRE, H = HALL, wall = (x: number, z: number, a: number, b: number, high: number, low = 0) => block(x, z, a, b, 0, top + low - (low ? 0 : 0.5), top + high), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const stairs = 18, from = 11.9, to = 3.9;
  return [
    ...Array.from({ length: steps }, (_, k) => block(cx, cz, (x1 - x0) / 2 + k * tread, (z1 - z0) / 2 + k * tread, 0, -2, top - k * rise)),
    // the control centre: its floor, three walls, the glass beside the door, and the roof
    wall(C.x, C.z, C.deep, C.wide, 0.16), wall(C.x + C.deep - 0.2, C.z, 0.3, C.wide, C.high), wall(C.x, C.z - C.wide + 0.1, C.deep, 0.3, C.high), wall(C.x, C.z + C.wide - 0.1, C.deep, 0.3, C.high), wall(C.x + 1.4, C.z + 0.2, 1.2, 4.7, 0.34),
    wall(C.x - C.deep, C.z - 2.29, 0.15, 4.56, C.high), wall(C.x - C.deep, C.z + 5.71, 0.15, 1.14, C.high), wall(C.x, C.z, C.deep + 0.45, C.wide + 0.6, C.high + 0.34, C.high - 0.1),
    // the workshop is open to the west
    wall(H.x + H.long - 0.3, H.z, 0.3, H.wide, 7), wall(H.x + 0.8, H.z - H.wide + 0.5, H.long - 0.9, 0.5, 5), wall(H.x + 0.8, H.z + H.wide - 0.5, H.long - 0.9, 0.5, 5), wall(H.x - H.long + 1.4, H.z - 6.4, 0.5, 1.8, 6), wall(H.x - H.long + 1.4, H.z + 6.4, 0.5, 1.8, 6),
    // the tanks, the one that stands, and the pipe
    ...[-3.6, 2.2].map((z) => wall(STORE.x, STORE.z + z, 5.7, 1.8, 4.5)), block(STORE.x + 7.3, STORE.z - 0.7, 1.35, 1.35, Math.PI / 4, top - 0.5, top + 8.6), wall(34, -11.3, 15, 0.5, 0.66),
    ...MASTS.map(([x, z]) => wall(x, z, 0.3, 0.3, 9)),
    ...(Object.keys(SIZE) as Prop[]).flatMap((p) => { const [a, b, h] = SIZE[p]!; return PROPS[p].map(([x, z, turn, y = 0]) => block(x, z, a, b, turn, top + y - (y ? 0 : 0.5), top + y + h)); }),
    // the stairs to the deck of the tower
    ...Array.from({ length: stairs }, (_, k) => block(from - ((k + 0.5) * (from - to)) / stairs, -8.25, 0.25, 0.75, 0, PAD.top - 0.3, PAD.top + ((k + 1) * 5) / stairs)), block(3, -8.25, 0.95, 0.8, 0, PAD.top + 4.7, PAD.top + 5),
  ];
}
