import { CHUNK, chunkOf, type Solid, type Thing } from '../core/chunk';

/** The middle of the Brandenburg Gate and how far it is turned (a quarter turn would look to +x). It looks to the east, into the city. */
export const GATE = { x: -82, z: 301, turn: 1.51 };
export const CITY_START = { x: -22, z: 297.5, heading: -Math.PI / 2 };

/** Boards beside famous places: x, z, title and text. */
const BOARDS: readonly [string, number, number, string, string][] = [
  ['gate', -58, 291, 'Brandenburger Tor', 'Erbaut 1788 bis 1791 von Carl Gotthard Langhans. Obendrauf die Quadriga, heute mit eigenem Stromanschluss.'],
  ['reichstag', -262, 58, 'Reichstagsgebäude', 'Sitz des Deutschen Bundestages. Die Kuppel leuchtet, solange drinnen jemand redet. Also immer.'],
  ['kanzleramt', -545, -140, 'Bundeskanzleramt', 'Hier wird regiert, vertagt und Kaffee gekocht.'],
  ['potsdamer', -190, 1040, 'Potsdamer Platz', 'Einst der verkehrsreichste Platz Europas, dann Mauerstreifen, dann Baustelle, jetzt Zukunft.'],
  ['memorial', -118, 478, 'Denkmal für die ermordeten Juden Europas', 'Entworfen von Peter Eisenman, eröffnet 2005. 2.711 Stelen erinnern an sechs Millionen ermordete Menschen. Ein Ort der Stille.'],
];
const board = (x: number, z: number, y: number): Solid => ({ ring: [x - 0.3, z - 0.3, x + 0.3, z - 0.3, x + 0.3, z + 0.3, x - 0.3, z + 0.3], base: y - 1, top: y + 1.5, kind: 3 });
/** Things of the city that are not in the official data. */
const SOLIDS: Solid[] = [];
{ // the gate: six walls to walk between, the beam above them, and its two houses
  const s = Math.sin(GATE.turn), c = Math.cos(GATE.turn), at = (a: number, b: number): [number, number] => [GATE.x + c * a + s * b, GATE.z - s * a + c * b], box = (a: number, b: number, w: number, d: number, base: number, top: number): Solid => ({ ring: [at(a - w / 2, b - d / 2), at(a + w / 2, b - d / 2), at(a + w / 2, b + d / 2), at(a - w / 2, b + d / 2)].flat(), base, top });
  for (const a of [-14.05, -8.55, -3.05, 3.05, 8.55, 14.05]) SOLIDS.push(box(a, 0, 1.75, 11, -2, 15));
  SOLIDS.push(box(0, 0, 31, 11.5, 14, 21));
  for (const e of [-1, 1]) SOLIDS.push(box(e * 24.6, 14, 8, 14, -2, 11));
}
const Y = 1; // the squares around them are about this high; the picture puts the boards on the ground

export function placesIn(cx: number, cz: number): { solids: Solid[]; things: Thing[] } {
  const x0 = cx * CHUNK, z0 = cz * CHUNK, own = ([, x, z]: (typeof BOARDS)[number]) => chunkOf(x) === cx && chunkOf(z) === cz, there = BOARDS.filter(own);
  const touches = (s: Solid) => s.ring.some((v, i) => i % 2 === 0 && chunkOf(v) === cx && chunkOf(s.ring[i + 1]) === cz);
  return {
    solids: [...SOLIDS, ...there.map(([, x, z]) => board(x, z, Y))].filter(touches).map((s) => ({ ...s, ring: s.ring.map((v, i) => v - (i % 2 ? z0 : x0)) })),
    things: there.map(([id, x, z, title, text]) => ({ id: `berlin-${id}`, x, y: Y, z, title, text })),
  };
}
