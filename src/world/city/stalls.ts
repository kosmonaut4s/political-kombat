/** Where something to eat is sold in the street. `turn`: the way the counter looks; whoever queues stands in front of it. */
export interface Stall { x: number; z: number; turn: number; kind: 'wurst' | 'doener' | 'kaffee' }

/** The streets around the Gate are turned a little against the grid: along them to the east. */
const EAST = 1.6606, WEST = EAST - Math.PI, NORTH = EAST + Math.PI / 2;
/** Each on level stone, with four metres of room on all sides and no road before the counter; tests/unit/cityLife.test.ts looks at that. */
export const STALLS: readonly Stall[] = [
  // Pariser Platz: the first one lights up on the left, beside the Gate and not in front of it, for whoever starts
  { x: -52.5, z: 330, turn: 2.9, kind: 'wurst' },
  { x: 2, z: 318, turn: NORTH, kind: 'kaffee' },
  // on the promenade of Unter den Linden, clear of the stairs down to the station
  { x: 64.5, z: 287, turn: EAST, kind: 'doener' },
  { x: 128, z: 282.5, turn: WEST, kind: 'wurst' },
  // between the Reichstag and its lawn
  { x: -252, z: 104, turn: WEST, kind: 'kaffee' },
  // Potsdamer Platz: beside the station and on the big square south of the crossing
  { x: -194, z: 1001, turn: EAST, kind: 'wurst' },
  { x: -204, z: 1088, turn: NORTH, kind: 'doener' },
  // in the court of the Sony Center
  { x: -402, z: 1007, turn: EAST, kind: 'kaffee' },
  // the north and the west: before the central station, the yard of the Charité, and before the House of World Cultures
  { x: -572, z: -548, turn: Math.PI, kind: 'kaffee' },
  { x: 128, z: -706, turn: -Math.PI / 2, kind: 'doener' },
  { x: -1005, z: 90, turn: Math.PI / 2, kind: 'kaffee' },
];
