/**
 * How a piece of the real city is stored: a short description in JSON and plain arrays behind it, packed with gzip. `tools/world/build.mjs` writes
 * it and the game reads it, so nothing may be imported here.
 */
const TYPES = { i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, u32: Uint32Array };
type Plain = Int8Array | Uint8Array | Int16Array | Uint16Array | Uint32Array;
export type Arrays = Record<string, Plain>;
const MAGIC = 0x31574b50, even = (n: number) => (n + 3) & ~3;

export function pack(info: object, arrays: Arrays): Uint8Array {
  let at = 0;
  const list: Record<string, [string, number, number]> = {};
  for (const [name, a] of Object.entries(arrays)) {
    list[name] = [Object.entries(TYPES).find(([, T]) => a instanceof T)![0], at, a.length]; at += even(a.byteLength);
  }
  const head = new TextEncoder().encode(JSON.stringify({ info, list })), start = 8 + even(head.length), out = new Uint8Array(start + at), view = new DataView(out.buffer);
  view.setUint32(0, MAGIC, true); view.setUint32(4, head.length, true); out.set(head, 8);
  for (const [name, a] of Object.entries(arrays)) out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), start + list[name][1]);
  return out;
}

export function unpack(data: ArrayBuffer): { info: unknown; arrays: Arrays } {
  const view = new DataView(data);
  if (data.byteLength < 8 || view.getUint32(0, true) !== MAGIC) throw new Error('Das ist kein Teil der Welt.');
  const length = view.getUint32(4, true), { info, list } = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 8, length))) as { info: unknown; list: Record<string, [keyof typeof TYPES, number, number]> }, start = 8 + even(length);
  return { info, arrays: Object.fromEntries(Object.entries(list).map(([name, [type, at, n]]) => [name, new TYPES[type](data, start + at, n)])) };
}

/** What was surveyed and can be walked on: from the Tiergarten to Alexanderplatz, and in the south over the Landwehr Canal to Hallesches Tor and Oranienplatz. */
export const AREA = { x0: -1000, z0: -500, x1: 2500, z1: 2500 } as const;
/** Metres above the sea that count as y = 0. */
export const LEVEL = 34;
/** Corners of buildings and of what somebody runs into are stored in steps of 2 cm from the middle of their chunk, because they reach far beyond it. */
export const WIDE = 50;
/** Samples of the ground picture along one side of a chunk (every half metre, both edges included) and of the light that falls on it (every two). */
export const SURF = 501, GLOW = 126;
/** Distances in the ground picture: 128 is the edge of a surface, more is inside, eighths of a metre. The fourth layer is the distance to the middle of the road. */
export const SURF_STEP = 8, SURF_LAYERS = ['road', 'green', 'water', 'lane'] as const;
/** Light on the ground is stored as 255 * sqrt(value / GLOW_MOST). */
export const GLOW_MOST = 4;
/** The colours of the neon, as light without a curve. */
export const NEON: readonly (readonly [number, number, number])[] = [[1, 0.04, 0.42], [0.02, 0.72, 1], [0.42, 0.08, 1], [1, 0.36, 0.03], [0.1, 1, 0.42], [1, 0.05, 0.06]];
export const LAMP: readonly [number, number, number] = [0.5, 0.78, 1], CALM: readonly [number, number, number] = [0.72, 0.7, 0.66];

/** The memorial to the murdered Jews of Europe. Nothing shines or advertises in or around it. */
export const MEMORIAL = { x0: -200, z0: 485, x1: 70, z1: 645 };

/** What a building is used for, from the code in the official data. */
export const KIND = { home: 0, homeAndShop: 1, commerce: 2, state: 3, culture: 4, memorial: 5, canopy: 6, other: 7 } as const;
/** Over the entrance, out of the wall, a hologram before it, and a wall of lamps. */
export const SIGN = { band: 0, blade: 1, holo: 2, wall: 3 } as const;
export const PROP = { bollard: 0, bench: 1, column: 2, flagpole: 3, signal: 4, mast: 5 } as const;
export const TREE = { round: 0, oval: 1, slim: 2, conifer: 3 } as const;
