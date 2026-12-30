/**
 * The parties on the roofs. Pure data, found once in the surveyed houses: flat over at least ten metres around, 20 to 45 metres up, no house of the state, of a church or
 * of an embassy, far from every calm place, with a free pavement below. tests/unit/roofs.test.ts holds them against the houses.
 */
export interface Roof {
  id: string; title: string; /** what the wall of light says */ line: string;
  /** the middle of the deck and the height of the roof; +v of the deck looks to the street, in the direction `turn` */
  x: number; z: number; y: number; turn: number;
  /** where one stands in front of the lift in the street, with the house behind */
  foot: { x: number; z: number };
}
export const ROOFS: readonly Roof[] = [
  { id: 'hauptbahnhof', title: 'Verspätungsparty', line: 'Anschluss verpasst? Dann tanz!', x: -650.5, z: -518.5, y: 44.46, turn: -1.261, foot: { x: -660.99, z: -515.01 } },
  { id: 'kernsanierung', title: 'Club Kernsanierung', line: 'Die Miete steigt. Der Bass auch.', x: 1356.5, z: -933.5, y: 22.76, turn: -2.875, foot: { x: 1353.79, z: -944.07 } },
  { id: 'planwirtschaft', title: 'Club Planwirtschaft', line: 'Fünf Jahre geplant, heute getanzt', x: 2473.5, z: -217.5, y: 27.84, turn: 0.961, foot: { x: 2482.77, z: -211.2 } },
  { id: 'zwanglos', title: 'Fraktionszwanglos', line: 'Hier stimmt jeder mit den Füßen ab', x: 740.5, z: 134.5, y: 21.6, turn: -3.056, foot: { x: 739.57, z: 123.33 } },
  { id: 'haushaltsloch', title: 'Haushaltsloch', line: 'Nach unten offen, nach oben laut', x: -352.5, z: 1224.5, y: 33.34, turn: -0.345, foot: { x: -356.6, z: 1236.3 } },
  { id: 'aktenkeller', title: 'Aktenkeller, 10. Stock', line: 'Streng geheim. Bitte weitersagen.', x: 955.5, z: 1392.5, y: 38.94, turn: -3.037, foot: { x: 954.41, z: 1381.45 } },
  { id: 'ueberstunden', title: 'Überstunden', line: 'Der Letzte macht das Licht an', x: 1400.5, z: 1048.5, y: 28.94, turn: -3.066, foot: { x: 1399.68, z: 1037.22 } },
  { id: 'bauamt', title: 'Bauamt Open Air', line: 'Genehmigt bis 2049', x: 2084.5, z: 1787.5, y: 22.6, turn: 1.099, foot: { x: 2094.25, z: 1792.63 } },
  { id: 'vertagt', title: 'Sitzung vertagt', line: 'Wir tanzen im Stehen weiter', x: -682.5, z: 1875.5, y: 26.34, turn: 2.748, foot: { x: -678.2, z: 1865.27 } },
  { id: 'zimmerlaut', title: 'Zimmerlautstärke', line: 'Die Nachbarn sind eingeladen', x: 605.5, z: 2091.5, y: 26.7, turn: 1.621, foot: { x: 616.67, z: 2091.27 } },
];
/** What the maps say about each of them. */
export const ROOF_TEXT = 'Party auf dem Dach. Am leuchtenden Eingang fährt ein Aufzug nach oben.';

/** Metres: height of the deck, half its width, how much of each corner is missing, and the rail around it. */
export const DECK = { high: 0.15, half: 7.4, cut: 2.4, rail: 1.1 } as const;
const { half: H, cut: K } = DECK;
/** The outline of the deck, u and v in turn. */
export const OUTLINE: readonly (readonly [u: number, v: number])[] = [[H - K, -H], [H, K - H], [H, H - K], [H - K, H], [K - H, H], [-H, H - K], [-H, K - H], [K - H, -H]];
/** What stands on it: middle, half width, half depth and height above the deck. The picture is made from the same numbers. */
export const ON_DECK = {
  desk: [0, -5.3, 1.5, 0.4, 1.05], wall: [0, -6.75, 3.6, 0.15, 3.9], left: [-4.3, -6, 0.55, 0.5, 2.3], right: [4.3, -6, 0.55, 0.5, 2.3],
  bar: [5.4, 1, 0.35, 1.9, 1.1], shelf: [6.95, 1, 0.2, 1.9, 2.2], lift: [-6.3, 2.6, 0.85, 0.95, 2.7],
} as const satisfies Record<string, readonly [u: number, v: number, w: number, d: number, h: number]>;

/** A place on the deck, or with the same axes beside anything else, in the world. */
export const onRoof = ({ x, z, turn }: { x: number; z: number; turn: number }, u: number, v: number): { x: number; z: number } => { const s = Math.sin(turn), c = Math.cos(turn); return { x: x + c * u + s * v, z: z - s * u + c * v }; };
/** Where the lift puts somebody down on the roof, looking at the dance floor. */
export const upstairs = (r: Roof) => ({ ...onRoof(r, -4.7, 2.6), y: r.y + DECK.high, heading: r.turn + Math.PI / 2 });

/** Metres from the lift within which its button works, and how far up or down somebody may be from its door. */
const REACH = 1.7, LEVEL = 1.5;
/** The lift somebody stands at, and where they are. `ground`: height of the street there. */
export function liftAt(x: number, y: number, z: number, ground: (x: number, z: number) => number | null): { roof: Roof; up: boolean } | null {
  for (const roof of ROOFS) {
    const { foot } = roof, top = upstairs(roof);
    if (Math.hypot(foot.x - x, foot.z - z) < REACH && Math.abs(y - (ground(foot.x, foot.z) ?? NaN)) < LEVEL) return { roof, up: true };
    if (Math.hypot(top.x - x, top.z - z) < REACH && Math.abs(y - top.y) < LEVEL) return { roof, up: false };
  }
  return null;
}
