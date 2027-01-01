import { Box3, BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { type Arrays, KIND, MEMORIAL, SIGN, SURF, WIDE } from '../../city/format';
import { isOurs, REICHSTAG, REPLACED, toStill, WAR_MEMORIAL, WAR_PLAN } from '../../city/places';
import { ROOFS } from '../../city/roofs';
import type { CityData } from '../../city/source';
import { CELLS, CHUNK, type Chunk } from '../../core/chunk';
import { DOORS, FORM, type Kind, KINDS, LOOK, type Look, RECIPES } from './BuildingsRecipe';

export { FORM, LOOK, type Look };
/** Bits of a wall: it looks at a street, it has no windows, nothing around it may shine or advertise, it is an added part and not a wall at all. */
export const FRONT = 1, BLIND = 2, QUIET = 4, PART = 8;
/** A part that is BLIND as well only stands for a model that is drawn near the player. Then the corners hold, in place of `u` and `eaves`, where that model is in the piece, in steps of 5 mm from so many metres beside its middle, and a `low` if it is on a roof. */
export const ASIDE = 160;
/** What an added part is made of; stored in place of the width of a wall. */
export const MATTER = { trim: 0, metal: 1, awning: 2, balcony: 3, glow: 4, plant: 5, /** a ledge cut into teeth */ teeth: 6, /** what brings the rain down, 11 cm wide */ pipe: 7 } as const;
/** Matters of parts that the files of the builders add: each has eight numbers of its own, from these on. The shader hands such a part to the Part function of its file. */
export const OWN = { walls: 8, windows: 16, art: 24, light: 32 } as const;
/** The edge of a flat roof, and the gutter of a steep one; wlPart paints them. */
export const PARAPET = OWN.walls, GUTTER = OWN.walls + 1;
/** A small house on a roof, over the stairs or the lift; `low` is then the height of that roof. */
export const CABIN = OWN.walls + 2;
export type Uniforms = Record<string, { value: unknown }>;
/** Small lights: five numbers each, x, y, z, which one of these, and how large. Red ones warn aircraft and blink, the others hang on cables. */
export const BULB = { red: 0, warm: 1, cyan: 2, pink: 3 } as const, BULB_SIZE = 5;

/** The tent above the court of the Sony Center; its model is in LandmarksTent. */
const TENT = { x: -391, z: 1000, r: 72, high: 40 };

/** Houses everybody knows: x, z and what they are made of. Red brick, glass, clay and glass, two of pale stone, and the two cubes above the station. */
const KNOWN: readonly [number, number, Look][] = [[-287, 1110, LOOK.brick], [-280, 1032, LOOK.glass], [-257, 1147, LOOK.glass], [-198, 949, LOOK.stone], [-265, 947, LOOK.stone], [-204, 1138, LOOK.glass], [-218, 1014, LOOK.glass], [45, 392, LOOK.glass],
  // Unter den Linden: the arsenal, five palaces, the opera, the old library, the university, the theatre and the opera in Behrenstraße
  ...([[1229, 130], [1181, 259], [1224, 236], [1287, 232], [944, 256], [900, 257], [972, 307], [1075, 287], [1004, 108], [1139, 54], [1105, 23], [538, 342]] as const).map(([x, z]): [number, number, Look] => [x, z, LOOK.baroque]),
  // the Museum Island, the concert hall, the state library and the guard house
  ...([[1360, -17], [1294, -96], [1208, -193], [1108, -272], [1320, -184], [868, 622], [864, 115], [1132, 147]] as const).map(([x, z]): [number, number, Look] => [x, z, LOOK.museum]),
  ...([[911, 532], [926, 716], [874, 535], [897, 719], [1084, 388], [1511, 26]] as const).map(([x, z]): [number, number, Look] => [x, z, LOOK.church]),
  [1261, 375, LOOK.brick], [833, -168, LOOK.brick], [1231, -86, LOOK.modern], [750, -16, LOOK.office], [703, -197, LOOK.old]];

/** East of the ministries: shops of glass and stone along Friedrichstraße, slabs in Leipziger Straße, brick and plaster north of the Spree, stone around Gendarmenmarkt. */
function eastOf(kind: number, high: number, x: number, z: number, pick: (...l: [number, Look][]) => Look): Look {
  if (kind === KIND.state || kind === KIND.culture) return pick([0.4, LOOK.state], [0.25, LOOK.baroque], [0.2, LOOK.modern], [0.1, LOOK.brick]);
  if (z > 850) return high > 45 ? LOOK.slab : pick([0.3, LOOK.slab], [0.2, LOOK.glass], [0.2, LOOK.old], [0.12, LOOK.brick]);
  if (z < -200) return pick([0.38, LOOK.brick], [0.34, LOOK.old], [0.1, LOOK.glass], [0.08, LOOK.stone]);
  if (x < 800) return pick([0.34, LOOK.glass], [0.26, LOOK.stone], [0.14, LOOK.old], [0.08, LOOK.brick]);
  return pick([0.28, LOOK.stone], [0.26, LOOK.old], [0.16, LOOK.baroque], [0.12, LOOK.glass], [0.08, LOOK.brick]);
}
/** The official data say what a house is for and not what it looks like, so the quarter decides: sandstone around the gate, slabs in Wilhelmstraße, glass at Potsdamer Platz. */
function lookOf(kind: number, seed: number, high: number, x: number, z: number): Look {
  const r = ((seed * 40503) & 0xffff) / 65536, pick = (...l: [number, Look][]) => { let s = 0; for (const [p, k] of l) if (r < (s += p)) return k; return LOOK.office; };
  if (kind === KIND.memorial) return LOOK.memorial;
  if (kind === KIND.canopy) return x > -245 && x < -140 && z > -30 && z < 110 ? LOOK.state : LOOK.canopy; // the porch of the Reichstag counts as a canopy
  for (const [kx, kz, l] of KNOWN) if (Math.hypot(kx - x, kz - z) < 16) return l;
  if (Math.hypot(x - WAR_MEMORIAL.x, z - WAR_MEMORIAL.z) < 20) return LOOK.state; // its terrace is of stone
  if (kind === KIND.other && high < 9) return LOOK.plain; // whatever is higher than a shed is a house of its quarter
  if (Math.hypot(x - REICHSTAG.x, z - REICHSTAG.z) < 20) return LOOK.palace;
  if (x > 500) return eastOf(kind, high, x, z, pick);
  if (kind === KIND.state || kind === KIND.culture) return z < -20 && x < 120 ? LOOK.modern : LOOK.state;
  if (Math.hypot(x - TENT.x, z - TENT.z) < 105) return LOOK.glass;
  if (z > 860 && x < -60) return pick([0.42, LOOK.glass], [0.14, LOOK.brick], [0.18, LOOK.stone]);
  if (kind === KIND.commerce && high > 38) return pick([0.6, LOOK.glass]);
  if (z > 130 && z < 470 && x > -140) return pick([0.55, LOOK.stone], [0.27, LOOK.old]);
  if (kind !== KIND.commerce) return x > -60 && x < 190 && z > 470 && z < 900 ? pick([0.8, LOOK.slab], [0.1, LOOK.stone]) : pick([0.5, LOOK.old], [0.2, LOOK.slab], [0.12, LOOK.brick]);
  return pick([0.24, LOOK.old], [0.2, LOOK.stone], [0.1, LOOK.brick], [0.18, LOOK.glass]);
}
/** Metres to the memorial for the murdered Jews of Europe, 0 in it. */
export const toMemorial = (x: number, z: number) => Math.hypot(Math.max(MEMORIAL.x0 - x, 0, x - MEMORIAL.x1), Math.max(MEMORIAL.z0 - z, 0, z - MEMORIAL.z1));
const quietAt = (x: number, z: number) => toMemorial(x, z) < 110 || stillAt(x, z), stillAt = (x: number, z: number) => Math.hypot(x - WAR_MEMORIAL.x, z - WAR_MEMORIAL.z) < WAR_PLAN.quiet || toStill(x, z) < 4;
/** Three numbers from 0 to 1 that make each house a little different, the same here and in the shader. */
export const traits = (seed: number) => [(seed & 31) / 31, ((seed >> 5) & 31) / 31, ((seed >> 10) & 31) / 31] as const;
/** A number from 0 to 1 that is always the same for the same two. */
export const chance = (a: number, b: number) => { let t = Math.imul(a ^ (b * 0x9e3779b1), 0x85ebca6b); t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };

/** The four numbers from 0 to 1 that the shader calls vRnd, and the first two of wnR, which it makes of them: which way the windows are built, and one more. */
export const lots = (seed: number) => {
  let r = Math.imul(seed & 0x7fff, 2654435761); r ^= r >>> 15; r = Math.imul(r, 2246822519); r ^= r >>> 13; r = Math.imul(r, 3266489917); r ^= r >>> 16;
  const own = [r & 255, (r >>> 8) & 255, (r >>> 16) & 255, r >>> 24].map((v) => v / 255), way = own[1] * 5.37 + own[3] * 9.13 + own[0] * 3.71; return { own, way: Math.floor((way - Math.floor(way)) * 3.999) };
};
/** How the bays and storeys of a wall lie, as the shader counts them: height of the ground floor and of a storey, number and width of the bays, number of storeys with windows above the ground floor. */
export function gridOf({ look, seed }: Readonly<House>, wide: number, eaves: number) {
  const f = FORM[look], [s, t] = traits(seed), ground = f[4] * (0.94 + 0.12 * t), storey = f[1] * (0.95 + 0.11 * s), n = Math.max(1, Math.floor(wide / (f[0] * (0.88 + 0.3 * t)) + 0.4)); return { ground, storey, n, bay: wide / n, floors: Math.floor((eaves - ground - 0.7) / storey) };
}
/** The window of a storey, as wnShape cuts it: half its width, and its head above the floor. */
export function windowOf({ look, seed }: Readonly<House>, bay: number, storey: number) {
  const f = FORM[look], way = (RECIPES[(Object.keys(LOOK) as (keyof typeof LOOK)[])[look]].ways ?? RECIPES.state.ways!)[lots(seed).way], sill = way[2] < 0 ? f[6] : way[2], wide = way[0] === 0 ? Math.min(f[2] * (0.88 + 0.26 * traits(seed)[2]), bay - 0.5) : Math.min(way[0] < 0 ? bay + way[0] : way[0], bay - 0.12);
  return { half: wide / 2, sill, head: sill + (way[1] === 0 ? f[3] : way[1] < 0 ? storey + way[1] - sill : way[1]) };
}
/** Room that the house door takes from the shop in the middle of a front, so many metres from its left end. */
export const ENTRY = 2.8;
/** The shops of a front so wide, each from where to where and with its number, as wlShop has them in the shader; and where the house door has its middle, if half of it is so wide. Narrow fronts have none. */
export function shopsOf(wide: number, half: number): { shops: { x0: number; x1: number; i: number }[]; entry: number } {
  const n = Math.max(1, Math.floor(wide / 5.2 + 0.5)), k = wide / n, d = wide > 7 ? Math.floor(n / 2) : -1, all = k - ENTRY < 1.9, shops: { x0: number; x1: number; i: number }[] = [];
  for (let i = 0; i < n; i++) if (i !== d || !all) shops.push({ x0: i * k + (i === d ? ENTRY : 0), x1: (i + 1) * k, i });
  return { shops, entry: d * k + (all ? k / 2 : half + 0.12) };
}
/** What is above the windows of the first floor, as wlWall decides it: 0 nothing, 1 a ledge, 2 a gable or an arch; and the number of the house that says which of the two. */
export function hoodOf({ look, seed }: Readonly<House>, { head }: { head: number }, storey: number): [number, number] {
  const { relief, crown } = RECIPES[(Object.keys(LOOK) as (keyof typeof LOOK)[])[look]], plan = lots(seed).own[1], room = storey - ((plan * 4) % 1 > 0.45 ? relief[2] : 0) - head - relief[3] - 0.2;
  return [crown[0] <= 0 ? 0 : crown[1] > 1.5 && room > crown[0] ? 2 : room > 0 ? 1 : 0, (plan * 8) % 1];
}

/** What is known of a house: the height of the ground at its foot, its height above that, the number of its own from the survey, its look and the bit QUIET. */
export interface House { foot: number; high: number; seed: number; look: Look; bits: number; /** quiet only because of the memorial: its walls far from there are not */ wide?: boolean; /** a model of our own stands in its place */ gone?: boolean }
/** The lower left corner of a wall, the direction along it and the one it looks at. */
export interface Place { x: number; z: number; tx: number; tz: number; nx: number; nz: number }

/** The corners of a box (1: at its end, 2: at the top, 4: in front) for its front, both ends, the bottom, the top and the back. */
const FACES = [4, 5, 7, 6, 1, 3, 7, 5, 0, 4, 6, 2, 0, 1, 5, 4, 2, 6, 7, 3, 1, 0, 2, 3];
/** Which faces of a box are made, one bit for each in the order of FACES: without bottom and top, without the top, all but the one at the wall, and with that one as well; the long edge of a roof without ends, as the next one goes on behind its corner, seen from above or from below; and what stands on something. */
export const ENDS = 7, HANGS = 15, ALL = 31, AROUND = 63, RIM = 49, LEDGE = 25, STANDS = 55;
/** Where a builder's file puts boxes: from a to b along the wall, between two heights above sea (h.foot is the foot of the house), from `back` to `out` in front of it; `matter` is one of OWN. */
export interface Parts { box(p: Readonly<Place>, h: Readonly<House>, matter: number, faces: number, a: number, b: number, y0: number, y1: number, back: number, out: number, droop?: number, low?: number): void;
  /** a part of the wall that stands so far before it, with windows in its front like any wall */
  bay(p: Readonly<Place>, h: Readonly<House>, a: number, b: number, y0: number, y1: number, out: number, eaves: number): void;
  /** a plate with an edge all around: its corners (along the wall, and above sea) against the clock, the first two are its foot, which nobody sees */
  plate(p: Readonly<Place>, h: Readonly<House>, matter: number, corners: readonly (readonly [number, number])[], back: number, out: number): void;
  /** a model with its foot at x along the wall, y above sea and so far before it, in such a part of its size; `paint` is one of PAINTS, `own` a number from 0 to 1 of its own, below 0 it looks the other way. See BuildingsParts */
  fit(p: Readonly<Place>, h: Readonly<House>, kind: Kind, x: number, y: number, out: number, wide: number, high: number, paint?: number, own?: number): void;
  /** whether a door of this house stands less than so many metres from x already */
  doorBy(p: Readonly<Place>, h: Readonly<House>, x: number, r: number): boolean;
  /** a box that is there as long as the model at x and `at` before the wall is too far away to be drawn: with those on walls, with those on roofs (1), or with the railings (2) */
  stand(p: Readonly<Place>, h: Readonly<House>, matter: number, faces: number, a: number, b: number, y0: number, y1: number, back: number, out: number, x: number, at: number, group?: number): void }
/** A wall that is at least a metre wide. Metres: its width, from where to where its upper edge runs, the height of that edge and of its lower edge above the foot of the house. `id` is a number of the wall for `chance`, `hides` says whether a sign hangs in a place. */
export interface Wall { p: Readonly<Place>; h: Readonly<House>; wide: number; a: number; b: number; /** from where to where its foot runs: below a gable that is more than its upper edge */ from: number; to: number; eaves: number; low: number; blind: boolean; front: boolean; /** the widest one of its house */ main: boolean; id: number; fine: boolean; hides(blade: boolean, x0: number, x1: number, y0?: number, y1?: number): boolean }
/** What a builder's file adds to the shapes of the houses of a piece. Both are asked for every wall, so they must be quick and must give the same answer every time. */
export interface Extra {
  /** true makes a wall blind that is not: no windows, balconies or machines. x and z are its middle in the world, nx and nz where it looks. The blocks of the horizon are not asked. */
  blind?(w: { h: Readonly<House>; wide: number; eaves: number; low: number; front: boolean; x: number; z: number; nx: number; nz: number }): boolean;
  /** boxes in front of a wall, after the ones that are there; without `fine` (LOW) only what is seen from afar */
  dress?(out: Parts, w: Wall): void;
  /** what stands on a flat triangle of a roof, whose height above sea is y: p is its middle, `corners` lie along p and away from it, `box` is how far what stands in the middle reaches, `room` how far the middle is from the next edge */
  deck?(out: Parts, p: Readonly<Place>, h: Readonly<House>, y: number, corners: readonly (readonly [number, number])[], box: number, room: number, seed: number, fine: boolean): void;
}
const more = <T extends Float32Array | Int8Array | Uint16Array | Int16Array | Uint32Array>(a: T, room: number): T => { const b = new (a.constructor as new (n: number) => T)(room); b.set(a); return b; };

/** Room to work in that grows and is kept, because new arrays for each piece would cost more time than all the rest. `done` copies what is used. */
const work = { pos: new Float32Array(0), nor: new Int8Array(0), wall: new Uint16Array(0), house: new Int16Array(0), idx: new Uint32Array(0) };

/** Small things on the walls of one square of a piece: where they are in its index, and the box around them. */
export interface Trifles { from: number; count: number; box: Box3 }
/** Squares along one side of a piece. */
const SQUARES = 4, CORNER = new Vector3();
/** Whether a box is too thin to be seen from the other end of the street. What shines, a long edge of a roof and a mast against the sky are not. */
const thin = (matter: number, wide: number, high: number, deep: number) => matter === MATTER.pipe || (matter !== MATTER.glow && matter !== PARAPET && high < 1.5 && [wide, high, deep].sort((a, b) => a - b)[1] < (wide > 4 ? 0.3 : 0.75));

/** Corners with everything the shader wants to know about their wall and house. */
class Corners {
  private n = 0;
  /** of each thin box its first index, how many, and its square */
  private readonly thin: number[] = []; private readonly squares: (Box3 | undefined)[] = [];
  indices = 0;
  /** The first ones and their index are there from the beginning; `set` fills them in. */
  constructor(own: number, idx: ArrayLike<number>) {
    this.room(own); if (idx.length > work.idx.length) work.idx = new Uint32Array(idx.length * 2);
    work.idx.set(idx); this.n = own; this.indices = idx.length;
  }
  private room(corners: number) {
    const n = this.n + corners, r = n * 2;
    if (n * 4 > work.nor.length) { work.pos = more(work.pos, r * 3); work.nor = more(work.nor, r * 4); work.wall = more(work.wall, r * 4); work.house = more(work.house, r * 4); }
  }
  /** The normal is times 127; `u`, `wide` (or what a part is made of), `eaves` and `low` are in cm, the last two from the foot of the house. */
  set(i: number, x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, wide: number, eaves: number, low: number, bits: number, h: House) {
    const k = i * 4, { pos, nor, wall, house } = work;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
    wall[k] = u; wall[k + 1] = wide; wall[k + 2] = Math.max(0, eaves); wall[k + 3] = Math.min(4095, Math.max(0, Math.floor(low / 10))) * 16 + bits;
    house[k] = h.foot * 100; house[k + 1] = h.high * 100; house[k + 2] = h.seed & 0x7fff; house[k + 3] = h.look;
  }
  put(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, wide: number, eaves: number, low: number, bits: number, h: House): number { this.room(4); this.set(this.n, x, y, z, nx, ny, nz, u, wide, eaves, low, bits, h); return this.n++; }
  tri(a: number, b: number, c: number) { if (this.indices + 3 > work.idx.length) work.idx = more(work.idx, this.indices * 2 + 4096); const { idx } = work; idx[this.indices++] = a; idx[this.indices++] = b; idx[this.indices++] = c; }
  drop(t: number) { work.idx.fill(0, t, t + 3); }
  /** The next so many indices are of a thin thing that reaches from here to there. */
  private small({ x, z, tx, tz, nx, nz }: Place, a: number, b: number, y0: number, y1: number, back: number, out: number, count: number) {
    const cell = (v: number) => Math.min(SQUARES - 1, Math.max(0, Math.floor((v / CHUNK + 0.5) * SQUARES))), q = cell(z + (tz * (a + b)) / 2) * SQUARES + cell(x + (tx * (a + b)) / 2), box = (this.squares[q] ??= new Box3());
    this.thin.push(this.indices, count, q); for (const u of [a, b]) for (const d of [back, out]) { box.expandByPoint(CORNER.set(x + tx * u + nx * d, y0, z + tz * u + nz * d)); box.expandByPoint(CORNER.setY(y1)); }
  }
  /** A box in front of a wall: from a to b along it, between two heights and from `back` to `out` away from it. The first few of its faces are enough where nobody sees the others. */
  box(p: Place, h: House, matter: number, faces: number, a: number, b: number, y0: number, y1: number, back: number, out: number, droop = 0, low = 0) {
    let many = 0; for (let f = faces; f; f &= f - 1) many++; this.room(many * 4);
    const { tx, tz, nx, nz } = p, bits = h.bits | PART;
    if (thin(matter, b - a, y1 - y0, out - back)) this.small(p, a, b, y0 - droop, y1, back, out, many * 6);
    for (let f = 0; f < 6; f++) {
      if (!((faces >> f) & 1)) continue;
      const n0 = f === 0 ? nx : f === 1 ? tx : f === 2 ? -tx : f === 5 ? -nx : 0, n1 = f === 3 ? -127 : f === 4 ? 127 : 0, n2 = f === 0 ? nz : f === 1 ? tz : f === 2 ? -tz : f === 5 ? -nz : 0, first = this.n;
      for (let k = f * 4; k < f * 4 + 4; k++) { const c = FACES[k], u = c & 1 ? b : a, d = c & 4 ? out : back; this.set(this.n++, p.x + tx * u + nx * d, (c & 2 ? y1 : y0) - (c & 4 ? droop : 0), p.z + tz * u + nz * d, n0 * 127, n1, n2 * 127, (f === 1 || f === 2 ? d - back : u - a) * 100, matter, 0, low * 100, bits, h); }
      this.tri(first, first + 1, first + 2); this.tri(first, first + 2, first + 3);
    }
  }
  bay(p: Place, h: House, a: number, b: number, y0: number, y1: number, out: number, eaves: number) {
    const { tx, tz, nx, nz } = p;
    // the front, and both sides as walls that look along the other one; x and z are the left end of each, seen from outside
    for (const [at, to, wide, n0, n2] of [[a, out, b - a, nx, nz], [b, out, out, tx, tz], [a, 0, out, -tx, -tz]]) {
      const x = p.x + tx * at + nx * to, z = p.z + tz * at + nz * to, first = this.n;
      for (const [u, y] of [[0, y0], [wide, y0], [wide, y1], [0, y1]]) this.put(x + n2 * u, y, z - n0 * u, n0 * 127, 0, n2 * 127, u * 100, wide * 100, eaves * 100, (y0 - h.foot) * 100, h.bits | FRONT, h);
      this.tri(first, first + 1, first + 2); this.tri(first, first + 2, first + 3);
    }
  }
  readonly fits: number[] = []; private readonly doors: number[] = [];
  doorBy({ x: px, z: pz, tx, tz }: Place, { seed }: House, x: number, r: number) { const { doors } = this; for (let i = 0; i < doors.length; i += 3) if (doors[i + 2] === seed && Math.hypot(doors[i] - px - tx * x, doors[i + 1] - pz - tz * x) < r) return true; return false; }
  fit(p: Place, h: House, kind: Kind, x: number, y: number, out: number, wide: number, high: number, paint = 0, own = 0) { const s = own < 0 ? -1 : 1; if (kind in DOORS || kind === 'shutter') this.doors.push(p.x + p.tx * x, p.z + p.tz * x, h.seed); this.fits.push(KINDS.indexOf(kind), p.x + p.tx * x + p.nx * out, y, p.z + p.tz * x + p.nz * out, p.nx * s, p.nz * s, wide, high, h.foot, h.seed & 0x7fff, h.bits & QUIET, paint, own); }
  stand(p: Place, h: House, matter: number, faces: number, a: number, b: number, y0: number, y1: number, back: number, out: number, x: number, at: number, group = 0) {
    const from = this.n; this.box(p, h, matter, faces, a, b, y0, y1, back, out, 0, group); const { wall } = work, u = (p.x + p.tx * x + p.nx * at + ASIDE) * 200, v = (p.z + p.tz * x + p.nz * at + ASIDE) * 200;
    for (let k = from * 4; k < this.n * 4; k += 4) { wall[k] = u; wall[k + 2] = v; wall[k + 3] |= BLIND; }
  }
  plate(p: Place, h: House, matter: number, corners: readonly (readonly [number, number])[], back: number, out: number) {
    const { tx, tz, nx, nz } = p, bits = h.bits | PART, n = corners.length, x0 = corners[0][0], put = ([u, y]: readonly [number, number], d: number, n0: number, n1: number, n2: number) => this.put(p.x + tx * u + nx * d, y, p.z + tz * u + nz * d, n0 * 127, n1 * 127, n2 * 127, (u - x0) * 100, matter, 0, 0, bits, h);
    const us = corners.map(([u]) => u), ys = corners.map(([, y]) => y); this.small(p, Math.min(...us), Math.max(...us), Math.min(...ys), Math.max(...ys), back, out, (n - 2) * 3 + (n - 1) * 6);
    const first = corners.map((c) => put(c, out, nx, 0, nz))[0]; for (let i = 2; i < n; i++) this.tri(first, first + i - 1, first + i);
    for (let i = 1; i < n; i++) { const c = corners[i], e = corners[(i + 1) % n], dx = e[0] - c[0], dy = e[1] - c[1], l = Math.hypot(dx, dy) || 1, k = dy / l, v = put(c, out, tx * k, -dx / l, tz * k); put(c, back, tx * k, -dx / l, tz * k); put(e, back, tx * k, -dx / l, tz * k); put(e, out, tx * k, -dx / l, tz * k); this.tri(v, v + 1, v + 2); this.tri(v, v + 2, v + 3); }
  }
  /** The index begins with what is always drawn, which is all that the geometry itself shows; behind it come the thin things, square by square. */
  done(): { geometry: BufferGeometry; trifles: Trifles[] } {
    const g = new BufferGeometry(), n = this.n, { pos, nor, wall, house } = work, all = work.idx, { thin } = this, idx = new Uint32Array(this.indices), trifles: Trifles[] = [];
    let to = 0; const copy = (from: number, end: number) => { idx.set(all.subarray(from, end), to); to += end - from; };
    let from = 0; for (let i = 0; i < thin.length; i += 3) { copy(from, thin[i]); from = thin[i] + thin[i + 1]; } copy(from, this.indices); g.setDrawRange(0, to);
    for (const [q, box] of this.squares.entries()) if (box) { const start = to; for (let i = 0; i < thin.length; i += 3) if (thin[i + 2] === q) copy(thin[i], thin[i] + thin[i + 1]); trifles.push({ from: start, count: to - start, box }); }
    g.setAttribute('position', new BufferAttribute(pos.slice(0, n * 3), 3)); g.setAttribute('normal', new BufferAttribute(nor.slice(0, n * 4), 4, true)); g.setAttribute('aWall', new BufferAttribute(wall.slice(0, n * 4), 4)); g.setAttribute('aHouse', new BufferAttribute(house.slice(0, n * 4), 4));
    g.setIndex(new BufferAttribute(n > 65535 ? idx : new Uint16Array(idx), 1));
    return { geometry: g, trifles };
  }
}

/** Cornices, balconies, awnings, machines and pipes in front of a wall whose upper edge runs from a to b. None of them comes in the way of the signs on it. */
function dress(out: Corners, p: Place, h: House, wide: number, a: number, b: number, eaves: number, low: number, blind: boolean, front: boolean, id: number, fine: boolean, signs: readonly Hung[]) {
  const { look, foot, seed } = h, [s, t] = traits(seed), top = foot + eaves, quiet = (h.bits & QUIET) > 0;
  const flat = h.high - eaves < 0.4;
  if (look === LOOK.plain || eaves < 4) { // sheds and low houses: sheet metal around a flat roof, a gutter below a steep one
    if (eaves > 2.3 && b - a > 1.2) { if (flat) out.box(p, h, PARAPET, RIM, a - 0.08, b + 0.08, top - 0.16, top + 0.14, -0.2, 0.08); else if (fine) out.box(p, h, GUTTER, ALL, a - 0.05, b + 0.05, top - 0.1, top + 0.05, 0.02, 0.15); }
    return;
  }
  const classic = look === LOOK.old || look === LOOK.stone || look === LOOK.state || look >= LOOK.palace;
  if (b - a > 1.2) {
    if (classic) { out.box(p, h, MATTER.trim, fine ? ALL : LEDGE, a - 0.5, b + 0.5, top - 0.24, top + 0.04, -0.3, 0.5); if (fine && b - a > 3) out.box(p, h, MATTER.teeth, HANGS, a - 0.24, b + 0.24, top - 0.56, top - 0.24, 0, 0.3); }
    else if (!flat) out.box(p, h, look === LOOK.glass ? MATTER.metal : MATTER.trim, fine ? ALL : LEDGE, a - 0.1, b + 0.1, top - 0.3, top + 0.1, -0.3, 0.1);
    // around a flat roof the wall goes on as a parapet, around a steep one runs a gutter
    if (flat) out.box(p, h, PARAPET, RIM, a - 0.1, b + 0.1, top - (classic ? 0 : 0.3), top + (classic ? 0.62 : 0.5), -0.3, classic ? -0.02 : 0.1);
    else if (fine && look !== LOOK.glass) { const out0 = classic ? 0.5 : 0.1; out.box(p, h, GUTTER, ALL, a - 0.1, b + 0.1, top - 0.1, top + 0.05, out0, out0 + 0.14); }
  }
  const { ground, storey, n, bay, floors } = gridOf(h, wide, eaves), shops = front && low < 1.5 && look <= LOOK.office && wide > 4;
  if (classic && low < 1.5 && eaves > 9) out.box(p, h, MATTER.trim, ALL, -0.12, wide + 0.12, foot + ground - 0.2, foot + ground + 0.08, 0, 0.14);
  if (blind || look > LOOK.office || wide < 3) return;
  const any = (k: number) => chance(seed ^ (id << 8), k), hides = (blade: boolean, x0: number, x1: number, y0 = -Infinity, y1 = Infinity) => signs.some((g) => g.blade === blade && x0 < g.x1 && x1 > g.x0 && y0 < g.y1 && y1 > g.y0);
  if (shops && look <= LOOK.slab) { // awnings above some of the shops
    for (const { x0, x1, i } of shopsOf(wide, 1).shops) if (any(i) < 0.3 && !hides(false, x0, x1)) out.box(p, h, MATTER.awning, ALL, x0 + 0.35, x1 - 0.35, foot + 2.95, foot + 3.12, 0.02, 1.35, 0.55);
  }
  const from = Math.max(0, Math.ceil((low - ground) / storey));
  if (look === LOOK.slab || (look === LOOK.old && t > 0.35) || (look === LOOK.brick && t > 0.6)) { // columns of balconies
    const iron = irons(h), deep = look === LOOK.slab && !iron ? 1.35 : 1.05, every = look === LOOK.slab ? 2 : 3, first = Math.floor(s * every), w = Math.min(bay - 0.3, 2.9), free = (c: number, l: number) => { const y = foot + ground + l * storey; return !hides(true, (c + 0.5) * bay - w / 2 - 1.2, (c + 0.5) * bay + w / 2 + 1.2, y - 0.4, y + 1.6); };
    if (wide > 7) for (let c = first; c < n; c += every) for (let l = from; l < floors; l++) if (free(c, l)) balcony(out, p, h, (c + 0.5) * bay - w / 2, (c + 0.5) * bay + w / 2, foot + ground + l * storey, deep);
    if (fine && wide > 7) for (let c = first, k = 700; c < n; c += every) for (let l = from; l < floors; l++, k++) if (any(k) < 0.24 && free(c, l)) { const y = foot + ground + l * storey, x = (c + 0.5) * bay, x0 = x - w * (0.25 + 0.2 * any(k + 1)), x1 = x + w * 0.42; bed(out, p, h, x0, x1, y + 0.62, deep - 0.06, 0.9 + 0.3 * any(k + 2)); }
  }
  // gardens on flat roofs that hang over the edge
  if (fine && (look === LOOK.slab || look === LOOK.office || look === LOOK.modern) && b - a > 6 && any(5) < 0.55) for (let x = a + 0.5, k = 900; x < b - 1.5; k += 2) { const l = Math.min(b - 0.4 - x, 1.4 + 2.6 * any(k)); if (any(k + 1) < 0.6) bed(out, p, h, x, x + l, top + (flat ? 0.5 : 0), -0.3, 0.9 + 0.5 * any(k + 3)); x += l + 0.3; }
  if (fine && look === LOOK.glass && t > 0.45 && wide > 6 && eaves > 14) for (let c = 0; c <= n; c += 2) out.box(p, h, MATTER.metal, ENDS, c * bay - 0.05, c * bay + 0.05, foot + Math.max(low, ground), top - 0.3, 0, 0.32); // fins
  if (quiet || !fine || look >= LOOK.glass) return;
  // what the future has added: cooling machines below windows, and a duct up to the roof
  const machines = RECIPES[(Object.keys(LOOK) as (keyof typeof LOOK)[])[look]].cyber[3];
  for (let l = from, k = 40; l < floors; l++) for (let c = 0; c < n; c++, k++) if (any(k) < machines * (front ? 1 : 2.2)) { const y = foot + ground + l * storey + 0.02, x = (c + 0.5) * bay + (any(k + 7) - 0.5) * 0.5; out.fit(p, h, 'power', x, y - 0.33, 0.02, 1, 1); out.stand(p, h, MATTER.metal, HANGS, x - 0.42, x + 0.42, y, y + 0.55, 0.03, 0.38, x, 0.02); }
  if (wide > 9 && any(3) < (front ? 0.18 : 0.4)) { const x = any(4) < 0.5 ? 0.5 : wide - 0.5; out.box(p, h, MATTER.metal, ENDS, x - 0.1, x + 0.1, foot + Math.max(low, 0), top - 0.6, 0.05, 0.22); }
}

/** A sign on a wall: from where to where along it, its lowest and highest point, and whether it sticks out. */
interface Hung { x0: number; x1: number; y0: number; y1: number; blade: boolean }
/** The signs of a piece that hang on one wall or so close beside it, even around a corner, that a balcony would reach them. */
function hungOn(p: Place, wide: number, s: ArrayLike<number>): Hung[] {
  const l: Hung[] = [];
  for (let o = 0; o < s.length; o += 9) {
    const type = s[o + 6]; if (type !== SIGN.band && type !== SIGN.blade) continue;
    const dx = s[o] / 100 - CHUNK / 2 - p.x, dz = s[o + 2] / 100 - CHUNK / 2 - p.z, out = dx * p.nx + dz * p.nz, x = dx * p.tx + dz * p.tz, blade = type === SIGN.blade, half = blade ? 0.15 : s[o + 4] / 200, high = s[o + 5] / 200;
    if (out > -4 && out < 4 && x > -4.5 && x < wide + 4.5 && ((blade && out > -1.5) || Math.sin(s[o + 3] / 1e4) * p.nx + Math.cos(s[o + 3] / 1e4) * p.nz > 0.95)) l.push({ x0: x - half, x1: x + half, y0: s[o + 1] / 100 - high, y1: s[o + 1] / 100 + high, blade });
  }
  return l;
}

/** The houses of a piece, seen from its middle, and the small lights on and between them, see BULB. Without `fine` the small things are left out. */
export function housesOf(c: Chunk, fine: boolean, extras: readonly Extra[] = []): { geometry: BufferGeometry; /** what of its index is only for those who are near */ trifles: Trifles[]; bulbs: number[]; /** the models, FIT numbers each, see BuildingsParts */ fits: Float32Array } {
  const { a } = c.city!, { pos, u, b, n, idx, signs } = a, count = b.length, out = new Corners(count, idx), ox = (c.cx + 0.5) * CHUNK, oz = (c.cz + 0.5) * CHUNK, half = CHUNK / 2, houses: House[] = [], boxes: [number, number, number, number][] = [], added: number[] = [], bulbs: number[] = [], fronts: Front[] = [];
  const step = CHUNK / CELLS, near = (v: number) => Math.min(CELLS, Math.max(0, Math.round((v + half) / step))), level = (x: number, z: number) => c.heights[near(z) * (CELLS + 1) + near(x)];
  const road = (x: number, z: number) => { const i = Math.round((x + half) * 2), j = Math.round((z + half) * 2); return i < 0 || j < 0 || i >= SURF || j >= SURF || a.surf[j * SURF + i] > 128; };
  for (let s = 0; s < count;) { // cellars reach below the street, so the foot of a house is where the ground around it is
    const h = b[s]; let e = s, sum = 0, low = Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (; e < count && b[e] === h; e++) { const x = pos[e * 3] / WIDE, z = pos[e * 3 + 2] / WIDE; sum += level(x, z); low = Math.min(low, pos[e * 3 + 1] / WIDE); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const x = ox + (x0 + x1) / 2, z = oz + (z0 + z1) / 2, base = a.base[h] / 100, top = a.top[h] / 100, foot = Math.max(base, Math.min(top, sum / (e - s)));
    houses[h] = { foot, high: top - foot, seed: a.seed[h], look: lookOf(a.kind[h], a.seed[h], top - foot, x, z), bits: quietAt(x, z) ? QUIET : 0, wide: !stillAt(x, z), gone: top - foot > 200 /* the television tower, see LandmarksFar */ || isOurs(x, z) || a.kind[h] === KIND.canopy && ((top - foot > TENT.high && Math.hypot(x - TENT.x, z - TENT.z) < TENT.r) || REPLACED.some(([px, pz]) => Math.hypot(x - px, z - pz) < 2)) };
    boxes[h] = [x0, x1, z0, z1]; if (houses[h].look === LOOK.canopy && low < foot + 1.5 && top - foot > 4) added.push(h);
    s = e;
  }
  // The data call everything a canopy that is built on to a house, arcades and whole wings as well. What stands on the ground has the look and the colours of the house that it belongs to: of all that it touches the one that is as high as it is.
  for (const h of added) {
    const [x0, x1, z0, z1] = boxes[h]; let best = Infinity, of: House | null = null;
    for (const [i, o] of houses.entries()) { if (!o || o.gone || o.high < 4 || o.look === LOOK.canopy || o.look === LOOK.memorial || added.includes(i)) continue; const [a0, a1, c0, c1] = boxes[i], gap = Math.hypot(Math.max(0, a0 - x1, x0 - a1), Math.max(0, c0 - z1, z0 - c1)), d = gap * 9 + Math.abs(o.high - houses[h].high); if (gap < 1.5 && d < best) { best = d; of = o; } }
    if (of) { houses[h].look = of.look; houses[h].seed = of.seed; } else if (houses[h].high > 9) houses[h].look = LOOK.glass;
  }
  const place: Place = { x: 0, z: 0, tx: 1, tz: 0, nx: 0, nz: 1 }, turned = new Float32Array(houses.length * 2);
  const widest = new Uint16Array(houses.length); for (let v = 0; v < count; v++) if (Math.abs(n[v * 3 + 1]) < 13 && u[v] > widest[b[v]]) widest[b[v]] = u[v];
  // Which corners belong to one wall is not stored; it shows in how `u` goes on from one to the next.
  for (let s = 0; s < count;) {
    let h = houses[b[s]]; const q = s * 3, nx = n[q], ny = n[q + 1], nz = n[q + 2], up = ny > 64 || ny < -64, l = Math.hypot(nx, nz) || 1;
    let e = s + 1, wide = u[s], low = pos[q + 1], high = low, second = -32768, sx = pos[q], sz = pos[q + 2];
    for (; e < count; e++) {
      const p = e * 3; if (b[e] !== b[s] || n[p] !== nx || n[p + 1] !== ny || n[p + 2] !== nz) break;
      const dx = (pos[p] - pos[p - 3]) / WIDE, dz = (pos[p + 2] - pos[p - 1]) / WIDE, most = 0.05 + 0.008 * Math.sqrt(dx * dx + dz * dz);
      if (!up && (Math.abs((dx * nz - dz * nx) / l - (u[e] - u[e - 1]) / 100) > most || Math.abs(dx * nx + dz * nz) / l > most * 2)) break;
      const y = pos[p + 1]; if (u[e] > wide) wide = u[e]; if (y < low) low = y; if (y > high) { second = high; high = y; } else if (y > second) second = y;
      sx += pos[p]; sz += pos[p + 2];
    }
    if (!up && h.bits & QUIET && h.wide && toMemorial(ox + sx / (e - s) / WIDE, oz + sz / (e - s) / WIDE) > 130) h = { ...h, bits: h.bits & ~QUIET };
    const eaves = second / WIDE - h.foot, under = low / WIDE - h.foot; let bits = h.bits;
    if (!up && !h.gone) {
      const x = sx / (e - s) / WIDE, z = sz / (e - s) / WIDE, dx = nx / l, dz = nz / l;
      for (let d = 3; d <= 24 && !(bits & FRONT); d += 3) if (road(x + dx * d, z + dz * d)) bits |= FRONT;
      // the court below the tent is a street as well: what looks to its middle
      const ax = TENT.x - 9 - ox - x, az = TENT.z - 4 - oz - z, away = Math.hypot(ax, az); if (away < 62 && ax * dx + az * dz > away * 0.4) bits |= FRONT;
      if (h.look <= LOOK.slab && h.high < 26 && high - second > WIDE * 0.8 && (h.seed ^ s) % 5 < 3) bits |= BLIND; // a wall below a gable that the next house was to be built against
      if (!(bits & BLIND) && wide > 100 && Math.abs(ny) < 13 && extras.some((e) => e.blind?.({ h, wide: wide / 100, eaves, low: under, front: (bits & FRONT) > 0, x: ox + x, z: oz + z, nx: dx, nz: dz }))) bits |= BLIND;
      if ((h.look <= LOOK.plain || h.look >= LOOK.palace) && wide > 100 && Math.abs(ny) < 13) {
        let from = Infinity, to = 0, from0 = Infinity, to0 = 0; for (let v = s; v < e; v++) { if (pos[v * 3 + 1] > high - WIDE * 0.3) { from = Math.min(from, u[v]); to = Math.max(to, u[v]); } if (pos[v * 3 + 1] < low + WIDE * 0.3) { from0 = Math.min(from0, u[v]); to0 = Math.max(to0, u[v]); } }
        Object.assign(place, { tx: dz, tz: -dx, nx: dx, nz: dz, x: pos[q] / WIDE - (dz * u[s]) / 100, z: pos[q + 2] / WIDE + (dx * u[s]) / 100 });
        turned[b[s] * 2] = dx; turned[b[s] * 2 + 1] = dz;
        const hung = hungOn(place, wide / 100, signs);
        dress(out, place, h, wide / 100, from / 100, to / 100, eaves, under, (bits & BLIND) > 0, (bits & FRONT) > 0, s, fine, hung);
        for (const x of extras) x.dress?.(out, { p: place, h, wide: wide / 100, a: from / 100, b: to / 100, from: from0 / 100, to: to0 / 100, eaves, low: under, blind: (bits & BLIND) > 0, front: (bits & FRONT) > 0, main: wide >= widest[b[s]], id: s, fine, hides: (blade, x0, x1, y0 = -Infinity, y1 = Infinity) => hung.some((g) => g.blade === blade && x0 < g.x1 && x1 > g.x0 && y0 < g.y1 && y1 > g.y0) });
        if (fine && bits & FRONT && under < 1.5 && eaves > 7) fronts.push({ ...place, wide: wide / 100, eaves, h });
      }
    }
    for (let v = s; v < e; v++) { const p = v * 3; out.set(v, pos[p] / WIDE, pos[p + 1] / WIDE, pos[p + 2] / WIDE, nx, ny, nz, u[v], wide || 1 /* a steep piece of a roof can have none, and the shader divides by it */, eaves * 100, under * 100, bits, h); }
    s = e;
  }
  equip(out, a, houses, turned, bulbs, ox, oz, fine, extras);
  cables(out, fronts, bulbs, (x, z) => road(x, z) && toMemorial(ox + x, oz + z) > 75);
  return { ...out.done(), bulbs, fits: Float32Array.from(out.fits) };
}

interface Front extends Place { wide: number; eaves: number; h: House }
/** Cables with small lights from one side of a narrow street to the other, where two fronts look at each other. `may` says whether one may hang above a place. */
export function cables(out: Pick<Corners, 'put' | 'tri'>, fronts: readonly Front[], bulbs: number[], may: (x: number, z: number) => boolean) {
  const PARTS = 8;
  for (const [i, a] of fronts.entries()) {
    if (a.nx < 0 || (a.nx === 0 && a.nz < 0)) continue; // the other side finds this one
    for (let s = 3 + 5 * chance(a.h.seed, i), k = 0; s < a.wide - 1; s += 12 + 9 * chance(a.h.seed, i * 31 + k), k++) {
      const x = a.x + a.tx * s, z = a.z + a.tz * s; let far = 25, to: Front | null = null;
      for (const b of fronts) {
        const turn = a.nx * b.nx + a.nz * b.nz; if (turn > -0.94) continue;
        const d = ((b.x - x) * b.nx + (b.z - z) * b.nz) / turn, along = (x + a.nx * d - b.x) * b.tx + (z + a.nz * d - b.z) * b.tz;
        if (d > 0 && d < far && along > 0.5 && along < b.wide - 0.5) { far = d; to = b; }
      }
      if (!to || far < 7 || !may(x + (a.nx * far) / 2, z + (a.nz * far) / 2)) continue;
      const own = chance(a.h.seed + k, i + 9), up = (f: Front) => f.h.foot + Math.min(f.eaves - 0.8, 6.2 + 3.5 * own), ya = up(a), yb = up(to), sag = far * 0.06, y = (t: number) => ya + (yb - ya) * t - sag * 4 * t * (1 - t), bits = a.h.bits | PART;
      let last = -1;
      for (let j = 0; j <= PARTS; j++) {
        const t = j / PARTS, v = [0, 0.03].map((e) => out.put(x + a.nx * far * t, y(t) + e, z + a.nz * far * t, a.tx * 127, 0, a.tz * 127, 0, MATTER.metal, 0, 0, bits, a.h))[0];
        if (last >= 0) { out.tri(last, last + 1, v); out.tri(v, last + 1, v + 1); out.tri(last, v, last + 1); out.tri(v, v + 1, last + 1); }
        last = v;
      }
      const n = Math.floor(far / 0.8); for (let j = 1; j < n; j++) { const t = j / n; bulbs.push(x + a.nx * far * t, y(t) - 0.06, z + a.nz * far * t, own < 0.55 ? BULB.warm : j % 2 ? BULB.cyan : BULB.pink, 0.2); }
    }
  }
}

/** Where a level at the height y cuts a triangle, as two ends x and z; null if it does not. */
function cutAt(corners: readonly number[][], y: number): [number, number][] | null {
  const cuts: [number, number][] = []; for (let i = 0; i < 3; i++) { const a = corners[i], b = corners[(i + 1) % 3]; if (a[1] > y !== b[1] > y) { const t = (y - a[1]) / (b[1] - a[1]); cuts.push([a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t]); } }
  return cuts.length < 2 ? null : cuts;
}
/** A chimney on a steep roof, a little below its ridge. */
function chimney(out: Corners, h: House, corners: readonly number[][], n0: number, n2: number, seed: number) {
  const ys = corners.map((c) => c[1]), low = Math.min(...ys), high = Math.max(...ys), y = low + (high - low) * 0.76, l = Math.hypot(n0, n2), cut = high - low > 1.8 && low > h.foot + 5 && l > 0 && chance(seed, 411) < 0.5 && cutAt(corners, y); if (!cut) return;
  const [[ax, az], [bx, bz]] = cut, t = 0.3 + 0.4 * chance(seed, 412), nx = n0 / l, nz = n2 / l, p: Place = { x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx: nz, tz: -nx, nx, nz }, s = 0.85 + 0.35 * chance(seed, 413); if (Math.hypot(bx - ax, bz - az) < 1.6) return;
  out.fit(p, h, 'stack', 0, y - 0.55, 0, 1, s); out.stand(p, h, MATTER.trim, ALL, -0.36, 0.36, y - 0.6, y + 2.3 * s - 0.55, -0.36, 0.36, 0, 0, 1);
}
/** Windows that stand in a steep roof, every few metres along it. Both triangles of a slope count from the same place, so the row goes on from one to the other. */
function dormers(out: Corners, h: House, corners: readonly number[][], n0: number, n1: number, n2: number) {
  const l = Math.hypot(n0, n2), steep = l / n1, nx = n0 / l, nz = n2 / l, ys = corners.map((c) => c[1]), low = Math.min(...ys), high = Math.max(...ys), y = low + Math.max(0.5, (high - low) * 0.22); if (steep < 0.5 || steep > 4 || high - low < 2.6 || low < h.foot + 6 || chance(h.seed, 405) < 0.25) return;
  const cuts = cutAt(corners, y); if (!cuts) return;
  const along = ([x, z]: readonly number[]) => x * nz - z * nx, [p, q] = cuts, from = Math.min(along(p), along(q)), to = Math.max(along(p), along(q)), every = 3.4 + 1.6 * chance(h.seed, 406), deep = p[0] * nx + p[1] * nz;
  for (let s = Math.ceil((from + 0.5) / every) * every; s < to - 0.5; s += every) {
    const place: Place = { x: s * nz + deep * nx, z: -s * nx + deep * nz, tx: nz, tz: -nx, nx, nz };
    out.box(place, h, OWN.windows, ENDS, -0.72, 0.72, y - 0.2, y + 1.35, -1.4 / steep - 0.1, 0.1, 0, y - 0.2 - h.foot); out.box(place, h, MATTER.metal, ALL, -0.84, 0.84, y + 1.35, y + 1.45, -1.5 / steep - 0.1, 0.28);
  }
}
/** How far railings of iron are models that one sees through. Further away a painted box does. */
export const RAILS = 26;
/** Whether the balconies of a house have railings of iron; the shader knows it as well. */
const irons = ({ look, seed }: House) => look === LOOK.old || traits(seed)[0] > 0.5;
/** A balcony from a to b whose floor is at y. */
export function balcony(out: Parts, p: Readonly<Place>, h: Readonly<House>, a: number, b: number, y: number, deep: number) {
  if (!irons(h)) { out.box(p, h, MATTER.balcony, ALL, a, b, y - 0.14, y + 0.98, 0, deep); return; }
  const x = (a + b) / 2, at = deep - 1.05; out.box(p, h, MATTER.balcony, ALL, a, b, y - 0.14, y, 0, deep);
  out.fit(p, h, 'rail', x, y, at, (b - a) / 2.6, 1); out.stand(p, h, MATTER.balcony, ENDS, a + 0.01, b - 0.01, y, y + 0.98, 0, deep - 0.01, x, at, 2);
}
/** A row of boxes with flowers from x0 to x1, with its back at `back`. */
function bed(out: Corners, p: Place, h: House, x0: number, x1: number, y: number, back: number, high: number) {
  const n = Math.max(1, Math.round((x1 - x0) / 1.15)), each = (x1 - x0) / n;
  for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * each; out.fit(p, h, 'flowers', x, y, back, each / 1.1, high); out.stand(p, h, MATTER.plant, AROUND, x - each / 2, x + each / 2, y, y + 0.5 * high, back + 0.02, back + 0.38, x, back); }
}
/** Machines, stairs, chimneys, gardens and aerials on the roofs, and a place for a red light on each corner of the high ones. */
function equip(out: Corners, { idx, pos, n, b }: Arrays, houses: readonly House[], turned: Float32Array, bulbs: number[], ox: number, oz: number, fine: boolean, extras: readonly Extra[]) {
  const p: Place = { x: 0, z: 0, tx: 1, tz: 0, nx: 0, nz: 1 }, red = (x: number, y: number, z: number, size: number) => { if (toMemorial(ox + x, oz + z) > 75) bulbs.push(x, y, z, BULB.red, size); }; let corners = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const i = idx[t] * 3, j = idx[t + 1] * 3, k = idx[t + 2] * 3, h = houses[b[idx[t]]];
    if (h.gone) { out.drop(t); continue; }
    if (n[i + 1] < 118 && n[i + 1] > 45 && (h.look <= LOOK.brick || h.look === LOOK.baroque)) { const c = [i, j, k].map((v) => [pos[v] / WIDE, pos[v + 1] / WIDE, pos[v + 2] / WIDE]); chimney(out, h, c, n[i], n[i + 2], h.seed + t); if (fine) dormers(out, h, c, n[i], n[i + 1], n[i + 2]); continue; }
    if (n[i + 1] < 122 || h.look > LOOK.plain) continue;
    const ax = (pos[j] - pos[i]) / WIDE, az = (pos[j + 2] - pos[i + 2]) / WIDE, bx = (pos[k] - pos[i]) / WIDE, bz = (pos[k + 2] - pos[i + 2]) / WIDE, area = Math.abs(ax * bz - az * bx) / 2, any = (v: number) => chance(h.seed + t, v), y = pos[i + 1] / WIDE;
    if (h.high > 45 && y > h.foot + h.high - 3 && area > 8 && any(9) < 0.6 && corners < 12) { corners++; red(pos[i] / WIDE, y + 0.6, pos[i + 2] / WIDE, 1); }
    if (area < 14 || y < h.foot + 6) continue;
    const nx = turned[b[idx[t]] * 2], nz = turned[b[idx[t]] * 2 + 1] || (nx ? 0 : 1), size = Math.min(4.5, Math.sqrt(area) * 0.3), old = h.look <= LOOK.stone;
    Object.assign(p, { x: (pos[i] + pos[j] + pos[k]) / 3 / WIDE, z: (pos[i + 2] + pos[j + 2] + pos[k + 2]) / 3 / WIDE, tx: nz, tz: -nx, nx, nz });
    if (Math.hypot(ox + p.x - TENT.x, oz + p.z - TENT.z) < 62) continue; // no room below the tent
    if (ROOFS.some((r) => Math.hypot(ox + p.x - r.x, oz + p.z - r.z) < 15)) continue; // people dance here
    const w = size * (0.35 + 0.3 * any(1)), d = size * (0.3 + 0.25 * any(2)), stairs = w > 0.95 && d > 0.8, up = stairs ? 2.4 + 0.7 * any(3) : 1.1 + 1.2 * any(3);
    if (extras.length) {
      const flat = [i, j, k].map((v) => { const x = pos[v] / WIDE - p.x, z = pos[v + 2] / WIDE - p.z; return [x * p.tx + z * p.tz, x * p.nx + z * p.nz] as const; }), longest = Math.max(Math.hypot(ax, az), Math.hypot(bx, bz), Math.hypot(ax - bx, az - bz)), box = any(0) < 0.75 ? Math.hypot(w, d) : 0;
      for (const e of extras) e.deck?.(out, p, h, y, flat, box, (2 * area) / longest / 3, h.seed + t, fine);
    }
    if (any(0) < 0.75) { out.box(p, h, stairs ? CABIN : old ? MATTER.trim : MATTER.metal, STANDS, -w, w, y - 0.1, y + up, -d, d, 0, y - h.foot); out.box(p, h, old ? MATTER.trim : MATTER.metal, AROUND, -w - 0.14, w + 0.14, y + up, y + up + 0.13, -d - 0.14, d + 0.14); }
    if (fine && h.look >= LOOK.slab && h.look !== LOOK.plain && area > 24 && any(8) < 0.5) for (let e = 0; e < 3; e++) { const x = (any(20 + e) - 0.5) * size * 2.6, l = 0.6 + 1.3 * any(30 + e), o = (e - 1) * (d + 1.1); if (Math.abs(o) > d || Math.abs(x) - l > w) for (const back of [0, -0.5]) bed(out, p, h, x - l, x + l, y, o + back, 1.2 + 0.5 * any(40 + e)); }
    if (h.high > 24 && area > 40 && any(6) < 0.35) { // a mast with rings of light
      const high = 7 + 9 * any(7), x = -w - 0.8; out.box(p, h, MATTER.metal, ENDS, x - 0.08, x + 0.08, y - 0.1, y + high, -0.08, 0.08);
      for (const t of [0.45, 0.7, 0.9]) out.box(p, h, h.bits & QUIET ? MATTER.metal : MATTER.glow, HANGS, x - 0.16, x + 0.16, y + high * t, y + high * t + 0.12, -0.16, 0.16);
      red(p.x + p.tx * x, y + high + 0.2, p.z + p.tz * x, 0.7);
    }
    if (any(4) < 0.22) { const r = 0.05, high = 3 + 6 * any(5); if (h.high > 18) red(p.x + p.tx * (w + 0.55), y + high + 0.1, p.z + p.tz * (w + 0.55), 0.45); out.box(p, h, MATTER.metal, ENDS, w + 0.5, w + 0.5 + r * 2, y - 0.1, y + high, -r, r); out.box(p, h, MATTER.metal, HANGS, w - 0.1, w + 1.2, y + high * 0.8, y + high * 0.8 + 0.06, -r, r); }
  }
}

/** The plain blocks of the horizon, dressed like the houses they stand for, and where in the index the ones of each piece are. */
export function blocksOf({ parts, a: { pos, seed, idx, kind, foot: feet } }: Awaited<ReturnType<CityData['far']>>): { geometry: BufferGeometry; parts: Map<string, [number, number]> } {
  const out = new Corners(0, []), list = new Map<string, [number, number]>(), put = (v: number, nx: number, ny: number, nz: number, u: number, wide: number, h: House) => out.put(pos[v * 3] / 10, pos[v * 3 + 1] / 10, pos[v * 3 + 2] / 10, nx, ny, nz, u, wide, h.high * 100, 0, h.bits | FRONT, h);
  for (const [key, [start, count]] of Object.entries(parts)) {
    // a house can be several bodies: like the near one it is judged by the middle of all of them and by the highest
    const boxes = new Map<number, number[]>(), id = (v: number) => seed[v] * 65536 + feet[v];
    for (let i = start; i < start + count; i++) { const v = idx[i], k = id(v), x = pos[v * 3] / 10, y = pos[v * 3 + 1] / 10, z = pos[v * 3 + 2] / 10, o = boxes.get(k); if (!o) boxes.set(k, [x, x, z, z, y, v]); else { o[0] = Math.min(o[0], x); o[1] = Math.max(o[1], x); o[2] = Math.min(o[2], z); o[3] = Math.max(o[3], z); o[4] = Math.max(o[4], y); } }
    const whole = new Map([...boxes].map(([k, [x0, x1, z0, z1, top, v]]): [number, House] => { const x = (x0 + x1) / 2, z = (z0 + z1) / 2, foot = feet[v] / 10, high = top - foot; return [k, { foot, high, seed: seed[v], look: lookOf(kind[v], seed[v], high, x, z), bits: quietAt(x, z) ? QUIET : 0, gone: isOurs(x, z) }]; }));
    const from = out.indices; let h: House = { foot: 0, high: 0, seed: 0, look: LOOK.plain, bits: 0 }, block = -1;
    for (let i = start; i < start + count;) {
      const p = idx[i], q = idx[i + 1], r = idx[i + 2];
      if (whole.get(id(p))!.gone) { i += 3; continue; }
      if (pos[p * 3 + 1] === pos[q * 3 + 1]) { const v = put(p, 0, 127, 0, 0, 0, h); put(q, 0, 127, 0, 0, 0, h); put(r, 0, 127, 0, 0, 0, h); out.tri(v, v + 1, v + 2); i += 3; continue; }
      const x = pos[p * 3] / 10, z = pos[p * 3 + 2] / 10, dx = pos[r * 3] / 10 - x, dz = pos[r * 3 + 2] / 10 - z, l = Math.hypot(dx, dz) || 1, nx = (dz / l) * 127, nz = (-dx / l) * 127;
      // a new block begins where the corners do not go on from the last wall
      if (p !== block) h = whole.get(id(p))!;
      block = r; const v = put(r, nx, 0, nz, 0, l * 100, h); put(p, nx, 0, nz, l * 100, l * 100, h); put(q, nx, 0, nz, l * 100, l * 100, h); put(r + q - p, nx, 0, nz, 0, l * 100, h); out.tri(v, v + 1, v + 2); out.tri(v, v + 2, v + 3); i += 6;
    }
    list.set(key, [from, out.indices - from]);
  }
  return { geometry: out.done().geometry, parts: list };
}
