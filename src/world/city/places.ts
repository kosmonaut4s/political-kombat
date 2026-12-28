import { CHUNK, chunkOf, type Solid, type Thing } from '../core/chunk';

/** A model of our own: its middle, and where its front looks to (a quarter turn is +x). Its own x runs along the front, its z out of it. */
export interface Place { x: number; z: number; turn: number }
/** The Brandenburg Gate looks to the east, into the city. Middle, turn and the places of the columns are those of the official footprint. */
export const GATE: Place = { x: -82.15, z: 301.3, turn: 1.6606 };
export const GATE_PLAN = {
  /** middles of the columns along the front, and how far their two rows are from the middle; half a plinth, a column and a wall behind them */
  across: [-15.17, -9.46, -3.715, 3.715, 9.46, 15.17], row: 4.72, plinth: 1.02, column: 0.9, wall: { w: 0.75, d: 3.75 },
  /** ground, plinth, underside and top of the beam */
  y: [0.9, 1.2, 14.4, 20.65],
  /** one of the two houses, the other one is its mirror image: rooms between columns, on two steps, half the width and depth and the middle of each */
  steps: [[8, 5.35, 24.3, 0, 1.15], [5.55, 9.3, 25.6, 14, 1.15], [7.75, 5, 24.3, 0, 1.4], [5.2, 9, 25.6, 14, 1.4]], house: [3.17, 6.7, 25.6, 14.28], roofs: [[8.05, 5.05, 24.3, 0], [5.2, 9, 25.6, 14]], under: 8.95, ridge: 11.9,
  small: 0.45, posts: [...[0, 1, 2, 3, 4, 5].map((k) => [21.1 + 1.8 * k, 22.3]), ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap((k) => [[21.1, 22.3 - 2.05 * k], [30.1, 22.3 - 2.05 * k]]), ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => [17 + 2.07 * k, -4.3]), ...[-2.15, 0, 2.15, 4.3].map((z) => [31.49, z]), [17, 4.3], [19.07, 4.3]],
} as const;
/** The Reichstag looks to the west. The house itself is in the official data, only its porch, its steps and what is on the roof are not. */
export const REICHSTAG: Place = { x: -187.5, z: 40.2, turn: -1.6023 };
export const REICHSTAG_PLAN = { posts: [-13.6, -8.16, -2.72, 2.72, 8.16, 13.6], row: 47.5, pedestal: 1.35, /** height of the porch, half its width, from the wall to the first step */ floor: 3.7, w: 16.5, from: 43, to: 67.5, steps: 11, tread: 0.75, foot: 0.8 } as const;
export const CITY_START = { x: -22, z: 296, heading: GATE.turn - Math.PI };

/** Boards beside famous places: x, z, where the writing looks to, title and text. */
export const BOARDS: readonly { id: string; x: number; z: number; turn: number; title: string; text: string }[] = [
  { id: 'gate', x: -34, z: 288.5, turn: 1.15, title: 'Brandenburger Tor', text: 'Erbaut 1788 bis 1791 von Carl Gotthard Langhans. Obendrauf die Quadriga, heute mit eigenem Stromanschluss.' },
  { id: 'reichstag', x: -262, z: 58, turn: -1.6, title: 'Reichstagsgebäude', text: 'Sitz des Deutschen Bundestages. Die Kuppel leuchtet, solange drinnen jemand redet. Also immer.' },
  { id: 'kanzleramt', x: -545, z: -140, turn: 1.57, title: 'Bundeskanzleramt', text: 'Hier wird regiert, vertagt und Kaffee gekocht.' },
  { id: 'potsdamer', x: -190, z: 1030, turn: 2.2, title: 'Potsdamer Platz', text: 'Einst der verkehrsreichste Platz Europas, dann Mauerstreifen, dann Baustelle, jetzt Zukunft.' },
  { id: 'memorial', x: -118, z: 478, turn: Math.PI, title: 'Denkmal für die ermordeten Juden Europas', text: 'Entworfen von Peter Eisenman, eröffnet 2005. 2.711 Stelen erinnern an sechs Millionen ermordete Menschen. Ein Ort der Stille.' },
];
/** Half the width and depth of a board, and its height. */
export const BOARD = { w: 0.42, d: 0.08, h: 2.15 };
const Y = 1; // the squares around them are about this high; the picture puts the boards on the ground

/** Box or post in the world, from what it is in a model of our own. */
function shape({ x, z, turn }: Place, corners: readonly (readonly [number, number])[], base: number, top: number, thin?: boolean): Solid {
  const s = Math.sin(turn), c = Math.cos(turn);
  return { ring: corners.flatMap(([a, b]) => [x + c * a + s * b, z - s * a + c * b]), base, top, ...(thin && { thin }) };
}
const box = (p: Place, w: number, d: number, a: number, b: number, base: number, top: number, thin?: boolean) => shape(p, [[a - w, b - d], [a + w, b - d], [a + w, b + d], [a - w, b + d]], base, top, thin);
const post = (p: Place, r: number, a: number, b: number, base: number, top: number, thin?: boolean) => shape(p, Array.from({ length: 8 }, (_, i) => [a + r * Math.cos((i + 0.5) * Math.PI / 4), b + r * Math.sin((i + 0.5) * Math.PI / 4)] as const), base, top, thin);

/** Things of the city that are not in the official data, exactly where the picture has them. */
const SOLIDS: Solid[] = BOARDS.map((b) => box(b, BOARD.w, BOARD.d, 0, 0, Y - 2, Y + BOARD.h));
{
  const { across, row, plinth, column, wall, y: [, low, under, top], steps, house, roofs, under: eaves, ridge, small, posts } = GATE_PLAN;
  for (const a of across) {
    SOLIDS.push(box(GATE, wall.w, wall.d, a, 0, -2, under));
    for (const b of [-row, row]) SOLIDS.push(box(GATE, plinth, plinth, a, b, -2, low), post(GATE, column, a, b, -2, under));
  }
  SOLIDS.push(box(GATE, 16, 5.6, 0, 0, under, top));
  for (const s of [-1, 1]) {
    for (const [w, d, a, b, h] of steps) SOLIDS.push(box(GATE, w, d, s * a, b, -2, h));
    for (const [w, d, a, b] of roofs) SOLIDS.push(box(GATE, w, d, s * a, b, eaves, ridge));
    SOLIDS.push(box(GATE, house[0], house[1], s * house[2], house[3], -2, eaves));
    for (const [a, b] of posts) SOLIDS.push(post(GATE, small, s * a, b, -2, eaves, true));
  }
  const r = REICHSTAG_PLAN;
  for (let k = 0; k < r.steps; k++) { const to = r.to + (r.steps - 1 - k) * r.tread; SOLIDS.push(box(REICHSTAG, r.w, (to - r.from) / 2, 0, (to + r.from) / 2, -2, r.foot + ((r.floor - r.foot) * (k + 1)) / r.steps)); }
  for (const a of r.posts) SOLIDS.push(box(REICHSTAG, r.pedestal, r.pedestal, a, r.row, -2, 27.7));
}

export function placesIn(cx: number, cz: number): { solids: Solid[]; things: Thing[] } {
  const x0 = cx * CHUNK, z0 = cz * CHUNK, touches = (s: Solid) => s.ring.some((v, i) => i % 2 === 0 && chunkOf(v) === cx && chunkOf(s.ring[i + 1]) === cz);
  return {
    solids: SOLIDS.filter(touches).map((s) => ({ ...s, ring: s.ring.map((v, i) => v - (i % 2 ? z0 : x0)) })),
    things: BOARDS.filter((b) => chunkOf(b.x) === cx && chunkOf(b.z) === cz).map(({ id, x, z, title, text }) => ({ id: `berlin-${id}`, x, y: Y, z, title, text })),
  };
}
