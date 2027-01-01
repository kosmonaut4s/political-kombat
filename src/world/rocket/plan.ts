/**
 * The space port of Berlin: where it stands, what the rocket is made of, and how each part is come by. PixelMine has the other ends of the line, see links.ts.
 * Metres; the middle of the rocket is the origin of everything that is given as an offset.
 */
export const AXIS = { x: -432, z: -319 } as const;
/** The round stand on the meadow: its middle beside the rocket (the tower is heavier), radius and height of its top, and the steps around it. */
export const PAD = { aside: 4, r: 13, top: 3.3, rise: 0.28, tread: 0.7, steps: 6 } as const;
/** The launch tower: what its deck covers and how high that is, and the shaft in it. */
export const TOWER = { west: -4.62, east: 12.76, half: 7.39, deck: 4.3, shaft: [4.9, 9.4, 2.3], high: 42 } as const;
/** Where the rocket stands on the deck, how much larger it is than in its file, and its turn: two of its four tanks beside the tower. */
export const STAND = { y: 4.1, scale: 1.06, turn: Math.PI / 4 } as const;
/** The desk at the edge of the stand, and metres from it within which it can be used. */
export const DESK = { x: AXIS.x + 1.5, z: AXIS.z + 10.6, reach: 3.4 } as const;
/** Where one comes out of the rocket, looking at Berlin. */
export const EXIT = { x: AXIS.x + 4, z: AXIS.z + 10.4, heading: 0 } as const;

/** Picked up where it lies, or earned: jobs done, people beaten in the street, fights won in an arena. All of it counts from the moment somebody takes over the site. */
export type How = { find: readonly [x: number, z: number] } | { jobs: number } | { street: number } | { arena: number };
export interface Part { id: string; name: string; /** its file in assets/rocket, if it is seen in the street */ model?: 'engine' | 'panel' | 'suit' | 'helmet' | 'oxygen'; how: How; /** how one gets it */ hint: string; /** what is said when it is there */ text: string }
/** In the order in which they are put in: a rocket is built from below. */
export const PARTS: readonly Part[] = [
  { id: 'triebwerk', name: 'Triebwerk', model: 'engine', how: { find: [201, 1707.5] }, hint: 'Am alten Anhalter Bahnhof steht ein Triebwerk. Es wartet dort seit Jahren auf Anschluss.', text: 'Ein Triebwerk, fast neu. Der Zettel daran sagt: „Zug fällt heute aus.“' },
  { id: 'tank', name: 'Treibstofftank', how: { jobs: 3 }, hint: 'Den Tank gibt es gegen Fleiß: Erledige Aufträge in der Stadt.', text: 'Der Tank ist da. Gefüllt wird er mit heißer Luft aus drei Ausschüssen.' },
  { id: 'booster', name: 'Hilfsraketen', how: { street: 4 }, hint: 'Die Hilfsraketen bewacht niemand freiwillig. Setz Dich auf der Straße durch.', text: 'Vier Hilfsraketen. Für jeden Koalitionspartner eine, und eine in Reserve.' },
  { id: 'computer', name: 'Bordcomputer', model: 'panel', how: { find: [2119, -235] }, hint: 'Am Fernsehturm hat jemand einen Bordcomputer abgestellt. Er sendet noch.', text: 'Der Bordcomputer läuft. Das letzte Update ist aus einer anderen Legislaturperiode.' },
  { id: 'schild', name: 'Hitzeschild', how: { arena: 1 }, hint: 'Den Hitzeschild gibt es als Preis: Gewinne einen Kampf in einer Arena.', text: 'Der Hitzeschild hält alles aus, sogar eine Talkshow.' },
];
/** What whoever flies has to have. */
export const KIT: readonly Part[] = [
  { id: 'anzug', name: 'Raumanzug', model: 'suit', how: { find: [-1860, 560] }, hint: 'Nahe der Siegessäule hängt ein Raumanzug. Die Größe passt, wenn Du die Luft anhältst.', text: 'Der Raumanzug sitzt. Reinigung nur mit Genehmigung.' },
  { id: 'helm', name: 'Helm', model: 'helmet', how: { find: [840, 690] }, hint: 'Der Helm liegt am Gendarmenmarkt.', text: 'Helm gefunden. Von innen sieht jede Debatte gleich viel leiser aus.' },
  { id: 'sauerstoff', name: 'Sauerstoff', model: 'oxygen', how: { find: [-1000, 260] }, hint: 'Frische Luft gibt es im Tiergarten, abgefüllt in Flaschen.', text: 'Sauerstoff für eine Reise. Oder für zwei Minuten Haushaltsdebatte.' },
];
export const ALL: readonly Part[] = [...PARTS, ...KIT];
/** Up to which height of its file the rocket stands with that many parts in it; the tanks at its sides come with the third. */
export const GROWN = [0, 3.4, 18.6, 18.6, 25.6, 33] as const;

/** What somebody has of it. `got`: picked up; `built`: how many of PARTS are in; `suited`: they wear the suit now. */
export interface Rocket { begun: boolean; got: readonly string[]; built: number; jobs: number; street: number; arena: number; suited: boolean; flights: number }
export const FRESH: Rocket = { begun: false, got: [], built: 0, jobs: 0, street: 0, arena: 0, suited: false, flights: 0 };
/** How much of it is done, and how much it takes. */
export function share(r: Rocket, { id, how }: Part): readonly [now: number, all: number] {
  if ('find' in how) return [r.got.includes(id) ? 1 : 0, 1];
  const [now, all] = 'jobs' in how ? [r.jobs, how.jobs] : 'street' in how ? [r.street, how.street] : [r.arena, how.arena]; return [Math.min(now, all), all];
}
export const has = (r: Rocket, p: Part): boolean => { const [now, all] = share(r, p); return r.begun && now >= all; };
/** What the desk offers next. Parts go in from below, so one that is already there may have to wait. */
export type Step = { do: 'begin' | 'fly' | 'suit' } | { do: 'build' | 'seek'; part: Part };
export function next(r: Rocket): Step {
  if (!r.begun) return { do: 'begin' };
  const part = PARTS[r.built];
  if (part) return { do: has(r, part) ? 'build' : 'seek', part };
  const lacks = KIT.find((p) => !has(r, p)); if (lacks) return { do: 'seek', part: lacks };
  return { do: r.suited ? 'fly' : 'suit' };
}
/** What lies in the street for somebody and has not been picked up. */
export const lying = (r: Rocket): readonly (Part & { how: { find: readonly [number, number] } })[] => (r.begun ? ALL.filter((p): p is Part & { how: { find: readonly [number, number] } } => 'find' in p.how && !r.got.includes(p.id)) : []);

/** Corners, underside and top, around the axis and above the ground of the city: what somebody can stand on or run into. */
export function blocks(): { corners: [number, number][]; base: number; top: number }[] {
  const ring = (r: number): [number, number][] => Array.from({ length: 28 }, (_, i) => [PAD.aside + r * Math.cos((i / 28) * Math.PI * 2), r * Math.sin((i / 28) * Math.PI * 2)]), T = TOWER, [w, e, h] = T.shaft;
  const box = (a: number, b: number, c: number, d: number): [number, number][] => [[a, c], [b, c], [b, d], [a, d]];
  return [
    ...Array.from({ length: PAD.steps }, (_, k) => ({ corners: ring(PAD.r + k * PAD.tread), base: -2, top: PAD.top - k * PAD.rise })),
    { corners: box(T.west, T.east, -T.half, T.half), base: -2, top: PAD.top + T.deck }, { corners: box(w, e, -h, h), base: -2, top: PAD.top + T.high },
    { corners: box(DESK.x - AXIS.x - 0.65, DESK.x - AXIS.x + 0.65, DESK.z - AXIS.z - 1, DESK.z - AXIS.z - 0.45), base: -2, top: PAD.top + 1.3 },
  ];
}
