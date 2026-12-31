/**
 * What lies below Berlin: the stations of three real lines, in the same metres as the city above them. Each place is a crossing of streets in the data
 * of the city, so a stair in the street and the platform under it belong together. The way between two stations is only as true as a straight line.
 */
export interface Station { id: string; name: string; x: number; z: number; /** the mouth of its stairs in the street, the direction they go down in, and the height of the pavement there: found by a search for level pavement where nothing stands, along the houses */ door: readonly [x: number, z: number, yaw: number, y: number]; /** a word about it for the sign on the platform */ text: string }
export const STATIONS = [
  { id: 'hauptbahnhof', name: 'Hauptbahnhof', x: -620, z: -640, door: [-614, -599.5, 4.712, 0.62], text: 'Vier Ebenen, drei davon sind Rolltreppen.' },
  { id: 'bundestag', name: 'Bundestag', x: -357, z: -62, door: [-363, -45.5, 1.571, 0.8], text: 'Hier steigt man aus, wenn man noch etwas zu sagen hat.' },
  { id: 'brandenburger-tor', name: 'Brandenburger Tor', x: 129, z: 281, door: [111, 308, 1.702, 0.33], text: 'Das Tor ist oben. Unten ist es genauso voll.' },
  { id: 'unter-den-linden', name: 'Unter den Linden', x: 676, z: 238, door: [670, 238, 1.571, 0.81], text: 'Umsteigen ist möglich, aber noch nicht genehmigt.' },
  { id: 'museumsinsel', name: 'Museumsinsel', x: 1182, z: 196, door: [1195.5, 209.5, 3.272, 0.33], text: 'Über den Gleisen ein Himmel voller Sterne. Er war teurer als der Zug.' },
  { id: 'rotes-rathaus', name: 'Rotes Rathaus', x: 1923, z: 111, door: [1926, 96, 5.498, 1.88], text: 'Endlich fertig. Der Bericht dazu folgt.' },
  { id: 'alexanderplatz', name: 'Alexanderplatz', x: 2322, z: -302, door: [2328, -311, 4.189, 2.77], text: 'Drei Linien, neun Ausgänge, keiner davon ist Deiner.' },
  { id: 'oranienburger-tor', name: 'Oranienburger Tor', x: 590, z: -799, door: [590, -788.5, 3.272, 0.85], text: 'Das Tor ist seit 1867 weg. Der Name wartet auf Bescheid.' },
  { id: 'friedrichstrasse', name: 'Friedrichstraße', x: 648, z: -77, door: [661.5, -77, 3.272, -0.69], text: 'Umsteigen in alles, was gerade nicht fährt.' },
  { id: 'stadtmitte', name: 'Stadtmitte', x: 723, z: 881, door: [685.5, 834.5, 0.131, 0.49], text: 'Zwei Bahnsteige und ein langer Tunnel für Gespräche, die man nicht führen will.' },
  { id: 'kochstrasse', name: 'Kochstraße', x: 763, z: 1384, door: [793, 1346.5, 0.131, 1.05], text: 'Früher war hier die Grenze, heute die Schlange.' },
  { id: 'hallesches-tor', name: 'Hallesches Tor', x: 660, z: 2330, door: [664.5, 2303, 0, 2.2], text: 'Halb unter der Erde, halb darüber. Ein Kompromiss.' },
  { id: 'potsdamer-platz', name: 'Potsdamer Platz', x: -190, z: 1030, door: [-199, 1016.5, 0.131, 1.24], text: 'Der Bahnsteig ist länger als die Baugenehmigung.' },
  { id: 'wilhelmstrasse', name: 'Wilhelmstraße', x: 294, z: 846, door: [292.5, 868.5, 3.403, 0.93], text: 'Zwischen zwei Ministerien. Niemand ist zuständig.' },
  { id: 'hausvogteiplatz', name: 'Hausvogteiplatz', x: 1181, z: 748, door: [1194.5, 757, 3.272, 0.97], text: 'Spiegel an der Treppe: Hier sieht man sich beim Gehen zu.' },
  { id: 'spittelmarkt', name: 'Spittelmarkt', x: 1533, z: 880, door: [1564.5, 895, 5.236, 1.5], text: 'Fenster zum Wasser. Einziger Bahnhof mit Aussicht auf Besserung.' },
  { id: 'maerkisches-museum', name: 'Märkisches Museum', x: 2201, z: 743, door: [2187.5, 780.5, 1.963, 1.29], text: 'Hohe Decke, ein Gewölbe, kein Empfang.' },
  { id: 'klosterstrasse', name: 'Klosterstraße', x: 2265, z: 404, door: [2295, 398, 4.581, 1.27], text: 'Alte Wagen auf den Wänden, noch ältere auf den Gleisen.' },
] as const satisfies readonly Station[];
export type StationId = (typeof STATIONS)[number]['id'];
export const station = (id: StationId): Station => STATIONS.find((s) => s.id === id)!;

/** The lines with a name of the game, and the numbers of the real ones they follow. */
export const LINES: readonly { id: string; colour: string; stops: readonly StationId[] }[] = [
  { id: 'U5', colour: '#c98a4b', stops: ['hauptbahnhof', 'bundestag', 'brandenburger-tor', 'unter-den-linden', 'museumsinsel', 'rotes-rathaus', 'alexanderplatz'] },
  { id: 'U6', colour: '#a06ad6', stops: ['oranienburger-tor', 'friedrichstrasse', 'unter-den-linden', 'stadtmitte', 'kochstrasse', 'hallesches-tor'] },
  { id: 'U2', colour: '#ff4b2b', stops: ['potsdamer-platz', 'wilhelmstrasse', 'stadtmitte', 'hausvogteiplatz', 'spittelmarkt', 'maerkisches-museum', 'klosterstrasse', 'alexanderplatz'] },
];

/** In which stations somebody plays, on the platform of which line, and which of TUNES: none of them lies below a place of silence. */
export const BANDS: readonly { id: StationId; line: string; tune: number }[] = [
  { id: 'hauptbahnhof', line: 'U5', tune: 1 }, { id: 'alexanderplatz', line: 'U5', tune: 0 }, { id: 'friedrichstrasse', line: 'U6', tune: 1 }, { id: 'hallesches-tor', line: 'U6', tune: 2 }, { id: 'potsdamer-platz', line: 'U2', tune: 2 }, { id: 'spittelmarkt', line: 'U2', tune: 0 },
];

/** Every stretch of tunnel once, however many lines use it. */
export const TUNNELS: readonly { line: string; a: StationId; b: StationId; long: number }[] = LINES.flatMap(({ id, stops }) => stops.slice(1).map((b, i) => { const p = station(stops[i]), q = station(b); return { line: id, a: stops[i], b, long: Math.hypot(q.x - p.x, q.z - p.z) }; }));

/** The stations on the way with the fewest metres, both ends with it; null where no tunnel leads. */
export function ride(from: StationId, to: StationId): StationId[] | null {
  const best = new Map<StationId, { d: number; by: StationId | null }>([[from, { d: 0, by: null }]]), done = new Set<StationId>();
  for (;;) {
    let at: StationId | null = null; for (const [k, v] of best) if (!done.has(k) && (at === null || v.d < best.get(at)!.d)) at = k;
    if (at === null) return null;
    if (at === to) { const way: StationId[] = []; for (let k: StationId | null = to; k; k = best.get(k)!.by) way.unshift(k); return way; }
    done.add(at); const d = best.get(at)!.d;
    for (const t of TUNNELS) { const next = t.a === at ? t.b : t.b === at ? t.a : null; if (next && d + t.long < (best.get(next)?.d ?? Infinity)) best.set(next, { d: d + t.long, by: at }); }
  }
}
