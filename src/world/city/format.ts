/**
 * How a piece of the real city is stored: a short description in JSON and plain arrays behind it, packed with gzip. `tools/world/build.mjs` writes
 * it and the game reads it, so nothing may be imported here.
 */
const TYPES = { i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, u32: Uint32Array };
type Plain = Int8Array | Uint8Array | Int16Array | Uint16Array | Uint32Array;
export type Arrays = Record<string, Plain>;
const MAGIC = 0x32574b50, even = (n: number) => (n + 3) & ~3;

/**
 * `steps`: of these arrays only the difference to the value so many places before is stored, for each of the numbers in turn. What lies side by side in a
 * picture or a triangle is nearly the same, so gzip makes much less of it.
 */
export function pack(info: object, arrays: Arrays, steps: Readonly<Record<string, readonly number[]>> = {}): Uint8Array {
  let at = 0;
  const list: Record<string, [string, number, number, ...(readonly number[])]> = {};
  for (const [name, a] of Object.entries(arrays)) {
    list[name] = [Object.entries(TYPES).find(([, T]) => a instanceof T)![0], at, a.length, ...(steps[name] ?? [])]; at += even(a.byteLength);
  }
  const head = new TextEncoder().encode(JSON.stringify({ info, list })), start = 8 + even(head.length), out = new Uint8Array(start + at), view = new DataView(out.buffer);
  view.setUint32(0, MAGIC, true); view.setUint32(4, head.length, true); out.set(head, 8);
  for (const [name, all] of Object.entries(arrays)) {
    const a = all.slice(); for (const s of steps[name] ?? []) for (let i = a.length - 1; i >= s; i--) a[i] -= a[i - s];
    out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), start + list[name][1]);
  }
  return out;
}

export function unpack(data: ArrayBuffer): { info: unknown; arrays: Arrays } {
  const view = new DataView(data);
  if (data.byteLength < 8 || view.getUint32(0, true) !== MAGIC) throw new Error('Das ist kein Teil der Welt.');
  const length = view.getUint32(4, true), { info, list } = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 8, length))) as { info: unknown; list: Record<string, [keyof typeof TYPES, number, number, ...number[]]> }, start = 8 + even(length);
  return { info, arrays: Object.fromEntries(Object.entries(list).map(([name, [type, at, n, ...steps]]) => {
    const a = new TYPES[type](data, start + at, n); for (const s of steps.reverse()) for (let i = s; i < n; i++) a[i] += a[i - s];
    return [name, a];
  })) };
}

/** What was surveyed and can be walked on: from the Victory Column and Bellevue to Alexanderplatz, in the north to the main station, the Charité and Rosenthaler Platz, in the south over the Landwehr Canal to Hallesches Tor and Oranienplatz. */
export const AREA = { x0: -2250, z0: -1250, x1: 2500, z1: 2500 } as const;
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

/** Churches and two more memorials: nobody shines, advertises, is loud or fights within `r` metres. The New Guard House, the memorial of the burning of the books, both domes and their churches, St. Hedwig, Friedrichswerder and the cathedral; then the exhibition on the terror of the National Socialists with the rest of the wall, the place where Peter Fechter died, the memorial in Rosenstraße, and the churches in the east and the south; last Anhalter Bahnhof, the Jewish Museum, the place of the synagogue in Lindenstraße, and the churches south of them. */
export const STILL: readonly { x: number; z: number; r: number }[] = [
  { x: 1132, z: 152, r: 44 }, { x: 1020, z: 300, r: 30 }, { x: 893, z: 533, r: 38 }, { x: 911, z: 718, r: 38 }, { x: 1082, z: 386, r: 34 }, { x: 1261, z: 375, r: 36 }, { x: 1505, z: 26, r: 75 },
  { x: 331, z: 1386, r: 140 }, { x: 1234, z: 1309, r: 30 }, { x: 1668, z: -275, r: 34 },
  { x: 1931, z: -130, r: 50 }, { x: 1942, z: 286, r: 42 }, { x: 2315, z: 270, r: 36 }, { x: 2293, z: 114, r: 38 }, { x: 56, z: 1545, r: 30 }, { x: 1070, z: 1721, r: 26 }, { x: 1836, z: 1677, r: 34 }, { x: 2424, z: 1657, r: 32 }, { x: 2460, z: 1402, r: 30 },
  { x: 187, z: 1652, r: 42 }, { x: 1070, z: 1915, r: 78 }, { x: 1272, z: 1555, r: 36 }, { x: 413, z: 1766, r: 30 }, { x: 1846, z: 2091, r: 32 }, { x: -901, z: 2458, r: 38 }, { x: 1135, z: 2553, r: 60 },
  // in the north the New Synagogue and that of Adass Jisroel, Große Hamburger Straße, Sophienkirche, Koppenplatz, the workshop for the blind of Otto Weidt, Garnisonfriedhof, Dorotheenstädtischer Friedhof, the former prison in Lehrter Straße, and the churches
  { x: 1060, z: -634, r: 75 }, { x: 1020, z: -865, r: 28 }, { x: 1440, z: -588, r: 90 }, { x: 1470, z: -696, r: 58 }, { x: 1314, z: -1019, r: 40 }, { x: 1623, z: -546, r: 17 }, { x: 1745, z: -1013, r: 72 }, { x: 389, z: -1002, r: 105 }, { x: -845, z: -886, r: 118 },
  { x: 822, z: -776, r: 28 }, { x: 836, z: -1099, r: 30 }, { x: 1174, z: -1034, r: 28 }, { x: 1040, z: -1230, r: 26 }, { x: 418, z: -949, r: 28 }, { x: 2128, z: -1249, r: 34 }, { x: -1956, z: -713, r: 40 },
  // in the west the resistance memorial in the Bendlerblock and the memorial beside it, the churches, and the stone for the homosexual victims at Nollendorfplatz
  { x: -1112, z: 1236, r: 62 }, { x: -1365, z: 1244, r: 30 }, { x: -1235, z: 1978, r: 34 }, { x: -1465, z: 2026, r: 38 }, { x: -1023, z: 1808, r: 32 }, { x: -1749, z: 2126, r: 14 },
];
/** Plain numbers: when they are read from the objects, V8 12 (Node 22, browsers of 2024) throws its compiled code away at every call, and the passers-by cost more than twice as much. */
const RINGS = Float64Array.from(STILL.flatMap((s) => [s.x, s.z, s.r]));
/** Metres to the nearest of them, less than 0 inside. */
export const toStill = (x: number, z: number): number => { let d = Infinity; for (let i = 0; i < RINGS.length; i += 3) d = Math.min(d, Math.hypot(x - RINGS[i], z - RINGS[i + 1]) - RINGS[i + 2]); return d; };
