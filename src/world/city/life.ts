import { AREA, toStill } from './format';

/** The parts of a district that come back one by one. The first four are also the channels of the picture in view/city/LifeField.ts. */
export const CATS = ['strom', 'haus', 'natur', 'platz', 'leute', 'bahn', 'klang'] as const;
export type Cat = (typeof CATS)[number];
/** The order in which the server counts them, as in server/src/revival.js. */
export const SENT: readonly Cat[] = ['strom', 'haus', 'natur', 'leute', 'bahn', 'platz', 'klang'];
export const CAT_NAMES: Readonly<Record<Cat, string>> = { strom: 'Strom und Licht', haus: 'Häuser und Läden', natur: 'Bäume und Wiesen', leute: 'Menschen', bahn: 'Bahn und Verkehr', platz: 'Plätze und Technik', klang: 'Klang und Stimmung' };
export type Levels = Readonly<Record<Cat, number>>;
/** 1 everywhere: how the city is where nothing is broken. */
export const ALIVE: Levels = { strom: 1, haus: 1, natur: 1, platz: 1, leute: 1, bahn: 1, klang: 1 };

export const STAGES = [
  { least: 0, name: 'Die tote Stadt', text: 'Dunkel. Verlassen. Nicht zuständig.' },
  { least: 0.15, name: 'Das Erwachen', text: 'Die ersten Lichter gehen an. Jemand hat den Schalter gefunden.' },
  { least: 0.5, name: 'Neues Leben', text: 'Menschen, Bäume und Kaffee sind zurück.' },
  { least: 0.9, name: 'Berlin lebt', text: 'Eine Stadt. Ohne Antrag.' },
] as const;
export const meanOf = (l: Levels): number => CATS.reduce((n, c) => n + l[c], 0) / CATS.length;
export const stageOf = (l: Levels): number => STAGES.findLastIndex((s) => meanOf(l) >= s.least - 1e-6);
/** Levels that look like a stage, for whoever wants to see it before it is there. Not all parts are equally far. */
export const PREVIEW: readonly Levels[] = [
  { strom: 0, haus: 0, natur: 0, platz: 0, leute: 0, bahn: 0, klang: 0 },
  { strom: 0.45, haus: 0.25, natur: 0.12, platz: 0.35, leute: 0.2, bahn: 0.25, klang: 0.2 },
  { strom: 0.8, haus: 0.72, natur: 0.8, platz: 0.75, leute: 0.65, bahn: 0.7, klang: 0.6 },
  ALIVE,
];

/** The same as in places.ts, which reads this file. */
interface Place { x: number; z: number; turn: number }
/** Something broken that somebody can repair there. `body`: what is done, `done`: what it has brought. */
export interface Spot { id: string; cat: Cat; x: number; z: number; title: string; act: string; done: string }
export interface District { id: string; name: string; /** what is wrong with it */ why: string; x: number; z: number; r: number; /** the last metres of `r`, over which the dark thins out */ soft: number; /** a memorial at its edge that is left in peace, besides those in STILL */ calm?: { x: number; z: number; r: number }; heart: Place; /** its light is that of a signal: red first, then amber, then green; or that of a form: red of a stamp, white of paper, blue of ink */ face?: 'ampel' | 'akte'; spots: readonly Spot[]; /** famous places that get their light show back once somebody comes there: how far from the middle its beams stand, and in which light */ shows: readonly Show[] }
export interface Show { id: string; title: string; x: number; z: number; r: number; hue: 'cyan' | 'gold' | 'pink' | 'green' | /** red, amber and green in turn */ 'ampel' | /** as white as paper */ 'akte' }

/** The first traffic lights of Berlin, a tower with five corners. The data have its body, not its looks. */
export const SIGNAL_TOWER: Place = { x: -138.65, z: 1026.7, turn: 0.1 };
/** The monument to the unknown form on the lawn before the parliament. Nobody has ever filled it in. */
export const FORM: Place = { x: -425, z: 32, turn: Math.PI / 2 };
/** The World Clock and the fountain, where both really are. */
export const CLOCK: Place = { x: 2348, z: -190, turn: 0 }, FOUNTAIN: Place = { x: 2371, z: -259, turn: 0 };

/** What stands in a district and changes with it: half its width and depth and its height, the same before and after, so that nobody ever stands inside of something new. */
export const SITE = { clock: [0.62, 0.62, 10.4], fountain: [11.5, 11.5, 0.64], bed: [2.2, 1.1, 0.75], cafe: [0.75, 0.75, 1.1], market: [1.7, 1.2, 2.6], works: [1.5, 1, 1.8], stage: [4.6, 2.6, 1.1], cabinet: [0.6, 0.35, 1.6], board: [0.45, 0.16, 2.6], speaker: [0.2, 0.2, 4.2], valve: [0.35, 0.35, 0.9] } as const;
export type SiteKind = keyof typeof SITE;
export interface Site extends Place { kind: SiteKind }
export const ROUND_ONES: readonly SiteKind[] = ['clock', 'fountain', 'speaker', 'valve', 'cafe'];
export const SITES: readonly Site[] = [
  { ...CLOCK, kind: 'clock' }, { ...FOUNTAIN, kind: 'fountain' },
  ...([[2378, -161.5, 0.1], [2331, -170, -0.5], [2365, -205, 0.6], [2327, -207, 0.8], [2393, -181, 1.2], [2353, -237, 0.2]] as const).map(([x, z, turn]) => ({ x, z, turn, kind: 'bed' as const })),
  ...([[2392, -202], [2396.5, -206.5], [2391, -211], [2398, -212.5], [2385.5, -213]] as const).map(([x, z]) => ({ x, z, turn: x * 1.7, kind: 'cafe' as const })),
  ...([[2362, -154.5, 3.1], [2408, -178, -1.1], [2413, -188, -1.3], [2385, -237, 0.3]] as const).map(([x, z, turn]) => ({ x, z, turn, kind: 'market' as const })),
  ...([[2399, -242, 0.4], [2333, -224, 1.1], [2417, -232, -0.5]] as const).map(([x, z, turn]) => ({ x, z, turn, kind: 'works' as const })),
  { x: 2338, z: -258, turn: 0, kind: 'stage' }, { x: 2316, z: -229.6, turn: 0.9, kind: 'cabinet' }, { x: 2363.4, z: -225.6, turn: 0.6, kind: 'board' }, { x: 2413.4, z: -259.4, turn: 0, kind: 'speaker' }, { x: 2371, z: -246.4, turn: 0, kind: 'valve' },
];
/** The scaffold at the tired front on the square until somebody has cleaned it: its first corner at the wall, which way the wall looks, and how many fields of 2.4 m and floors it has. */
export const SCAFFOLD = { x: 2437.48, y: 2.97, z: -214.83, turn: -1.213, fields: 10, floors: 12 } as const;
export const DISTRICTS: readonly District[] = [{
  id: 'alexanderplatz', name: 'Alexanderplatz', why: 'Dem Platz wurde der Strom abgestellt, weil auf dem Antrag die vierzehnte Unterschrift fehlt. Seitdem ist niemand zuständig.', x: CLOCK.x, z: CLOCK.z, r: 235, soft: 30, heart: CLOCK,
  spots: [
    { id: 'kasten', cat: 'strom', x: 2318, z: -228, title: 'Stromkasten', act: 'Sicherung wechseln', done: 'Klick. Die Hauptsicherung war seit Jahren nur beleidigt.' },
    { id: 'laterne', cat: 'strom', x: 2396, z: -238, title: 'Laternenkabel', act: 'Kabel flicken', done: 'Es werde Licht. Vorbehaltlich der Abnahme.' },
    { id: 'laden', cat: 'haus', x: 2286, z: -262, title: 'Leerer Laden', act: 'Rollladen ölen', done: 'Der Laden geht wieder auf. Verkauft wird später.' },
    { id: 'fassade', cat: 'haus', x: 2434, z: -214, title: 'Müde Fassade', act: 'Fassade putzen', done: 'Darunter war die ganze Zeit eine Farbe.' },
    { id: 'beet', cat: 'natur', x: 2378, z: -166, title: 'Vertrocknetes Beet', act: 'Beet gießen', done: 'Es wächst. Ganz ohne Bebauungsplan.' },
    { id: 'baum', cat: 'natur', x: 2402, z: -284, title: 'Durstiger Baum', act: 'Wassersack füllen', done: 'Der Baum hat genickt. Vielleicht war es Wind.' },
    { id: 'buehne', cat: 'leute', x: 2338, z: -252, title: 'Verlassene Bühne', act: 'Plakat kleben', done: 'Heute Abend spielt jemand. Eintritt frei, Meinung auch.' },
    { id: 'cafe', cat: 'leute', x: 2388, z: -206, title: 'Gestapelte Stühle', act: 'Stühle aufstellen', done: 'Wo Stühle stehen, setzt sich Berlin hin.' },
    { id: 'schild', cat: 'bahn', x: 2362, z: -224, title: 'Fahrplan von gestern', act: 'Fahrplan erneuern', done: 'Der Zug kommt in 3 Minuten. Es sind immer 3 Minuten.' },
    { id: 'ampel', cat: 'bahn', x: 2340, z: -306, title: 'Tote Ampel', act: 'Ampel neu starten', done: 'Grün. Alle bleiben stehen und staunen.' },
    { id: 'brunnen', cat: 'platz', x: 2371, z: -244.2, title: 'Trockener Brunnen', act: 'Ventil aufdrehen', done: 'Es sprudelt. Das Amt nennt es Wasserschaden.' },
    { id: 'muell', cat: 'platz', x: 2362, z: -160, title: 'Sperrmüll, Jahrgang unbekannt', act: 'Sperrmüll melden', done: 'Abgeholt. Das Sofa war schon Nachbarschaft.' },
    { id: 'uhrwerk', cat: 'klang', x: 2348, z: -183, title: 'Uhrwerk der Weltzeituhr', act: 'Uhrwerk aufziehen', done: 'Sie tickt. In Berlin ist es jetzt wieder jetzt.' },
    { id: 'lautsprecher', cat: 'klang', x: 2412, z: -258, title: 'Stummer Lautsprecher', act: 'Lautsprecher verkabeln', done: 'Die erste Durchsage war „Bitte zurückbleiben“. Schön.' },
  ],
  shows: [
    { id: 'uhr', title: 'Weltzeituhr', x: CLOCK.x, z: CLOCK.z, r: 9, hue: 'gold' }, { id: 'wasser', title: 'Brunnen der Völkerfreundschaft', x: FOUNTAIN.x, z: FOUNTAIN.z, r: 14, hue: 'cyan' }, { id: 'buehne', title: 'Bühne am Alex', x: 2338, z: -258, r: 8, hue: 'pink' },
    { id: 'arena', title: 'Schwebezeit', x: 2302, z: -291, r: 9, hue: 'green' }, { id: 'markt', title: 'Markt der Möglichkeiten', x: 2411, z: -183, r: 8, hue: 'gold' },
  ],
}, {
  // names of places are never used twice: the server writes down who has been where by them
  id: 'potsdamer', name: 'Potsdamer Platz', why: 'Rot, Gelb und Grün streiten in der Ampel über den Haushalt. Solange keine Farbe nachgibt, zahlt niemand den Strom.', x: -190, z: 1000, r: 255, soft: 30, heart: SIGNAL_TOWER, face: 'ampel',
  spots: [
    { id: 'sparlaterne', cat: 'strom', x: -162.5, z: 857.9, title: 'Laterne mit Sparauflage', act: 'Sparauflage entfernen', done: 'Hell. Der Rechnungshof blinzelt schon.' },
    { id: 'aggregat', cat: 'strom', x: -214.6, z: 898.6, title: 'Notstrom, vorläufig seit elf Jahren', act: 'Auf Netzstrom umstellen', done: 'Die Zwischenlösung ist vorbei. Im Amt fließen Tränen.' },
    { id: 'ausverkauf', cat: 'haus', x: 26, z: 1010, title: 'Räumungsverkauf', act: 'Schaufenster umdekorieren', done: 'Das Sonderangebot heißt jetzt Sondervermögen.' },
    { id: 'zeltdach', cat: 'haus', x: -392, z: 998, title: 'Dunkles Zeltdach', act: 'Dachlicht freischalten', done: 'Es leuchtet über allem. Zuständig ist weiter niemand.' },
    { id: 'rasen', cat: 'natur', x: -95, z: 1005, title: 'Haushaltsrasen', act: 'Rasensprenger genehmigen', done: 'Er wächst schneller als der Haushalt. Knapp.' },
    { id: 'schraege', cat: 'natur', x: -211, z: 1218, title: 'Schiefe Wiese', act: 'Schieflage gießen', done: 'Sie ist immer noch schief. Aber jetzt mit Absicht.' },
    { id: 'imbiss', cat: 'leute', x: -190.3, z: 1000.9, title: 'Kalter Grill', act: 'Grill anheizen', done: 'Die Schlange steht. Die erste ohne Wartenummer.' },
    { id: 'wahlsaeule', cat: 'leute', x: -55.1, z: 1114, title: 'Säule voller Versprechen', act: 'Plakat abziehen', done: 'Darunter klebte das Versprechen von der Wahl davor.' },
    { id: 'ampelturm', cat: 'bahn', x: -142.5, z: 1027, title: 'Zerstrittene Ampel', act: 'Koalition neu verhandeln', done: 'Erst Rot, dann Gelb, dann Grün. Nacheinander ging es.' },
    { id: 'rolltreppe', cat: 'bahn', x: -195.5, z: 1016.5, title: 'Rolltreppe, derzeit Treppe', act: 'Rolltreppe starten', done: 'Sie fährt. Abwärts. Aufwärts ist in Planung.' },
    { id: 'geldbrunnen', cat: 'platz', x: -43, z: 1087, title: 'Versiegter Lichtbrunnen', act: 'Mittel freigeben', done: 'Es sprudelt. Nur Licht, das Geld kommt später.' },
    { id: 'sparpaket', cat: 'platz', x: -32, z: 1020.5, title: 'Verschnürtes Sparpaket', act: 'Sparpaket aufschnüren', done: 'Darin war ein kleineres Sparpaket.' },
    { id: 'brummbaer', cat: 'klang', x: -190, z: 1082, title: 'Schlafender Bär', act: 'Bären wecken', done: 'Er brummt wieder. Auf eine Anfrage von 1994.' },
    { id: 'durchsage', cat: 'klang', x: -188.5, z: 1027, title: 'Stumme Ansage', act: 'Ansage einspielen', done: '„Wegen Uneinigkeit verspätet sich die Regierung um wenige Minuten.“' },
  ],
  shows: [
    { id: 'ampelturm', title: 'Die erste Ampel Berlins', x: SIGNAL_TOWER.x, z: SIGNAL_TOWER.z, r: 9, hue: 'ampel' }, { id: 'zeltdach', title: 'Forum unterm Zeltdach', x: -392, z: 998, r: 14, hue: 'cyan' }, { id: 'lichtbrunnen', title: 'Lichtbrunnen am Leipziger Platz', x: -43, z: 1072, r: 15, hue: 'gold' },
    { id: 'sparpaket', title: 'Das Sparpaket', x: -32, z: 1005, r: 9, hue: 'green' }, { id: 'hologramm', title: 'Der Bär von Berlin', x: -198, z: 1085, r: 12, hue: 'pink' },
  ],
}, {
  id: 'regierung', name: 'Regierungsviertel', why: 'Für Licht im Regierungsviertel gibt es ein Formular mit vierzehn Feldern. Ausgefüllt hat es noch niemand, deshalb bleibt es dunkel.', x: -425, z: -12, r: 280, soft: 30, calm: { x: -473.4, z: 252.4, r: 70 }, heart: FORM, face: 'akte',
  // in this order they stand on the form: field 7 is the form itself
  spots: [
    { id: 'notleuchte', cat: 'strom', x: -262, z: 10, title: 'Notleuchte im Dauereinsatz', act: 'Leuchtmittel bewilligen', done: 'Hell. Ein Ausschuss prüft noch, ob es vorher dunkel war.' },
    { id: 'machtwort', cat: 'strom', x: -572, z: -118, title: 'Machtwort ohne Strom', act: 'Machtwort anschließen', done: 'Es wurde gesprochen. Jetzt ist Licht, Rückfragen später.' },
    { id: 'glaskuppel', cat: 'haus', x: -272, z: 40, title: 'Dunkle Glaskuppel', act: 'Transparenz einschalten', done: 'Jetzt sieht man alles. Verstehen ist ein eigener Antrag.' },
    { id: 'buero', cat: 'haus', x: -300, z: -79, title: 'Büro, Licht aus', act: 'Überstunden anordnen', done: 'Es brennt wieder Licht. Ob jemand da ist, wird ermittelt.' },
    { id: 'grasnarbe', cat: 'natur', x: -470, z: 20, title: 'Kahle Stelle im Rasen', act: 'Gras wachsen lassen', done: 'Über manche Sache muss erst Gras wachsen. Hier ging es schnell.' },
    { id: 'zwangbaum', cat: 'natur', x: -500, z: -165, title: 'Baum mit Fraktionszwang', act: 'Zwang lockern', done: 'Jeder Ast wächst jetzt, wohin er will. Es hält trotzdem.' },
    { id: 'feld7', cat: 'platz', x: -418, z: 32, title: 'Das unbekannte Formular', act: 'Feld 7 ausfüllen', done: 'Feld 7 verweist auf Feld 3. Feld 3 verweist auf Feld 7. Passt.' },
    { id: 'kaffee', cat: 'leute', x: -257, z: 101, title: 'Kalter Kaffee', act: 'Kaffee aufwärmen', done: 'Heiß. Die Ausreden dazu sind noch von gestern.' },
    { id: 'schlange', cat: 'leute', x: -300, z: 92, title: 'Besucherschlange ohne Besucher', act: 'Nummern ausgeben', done: 'Nummer 1 ist da. Aufgerufen wird gerade die 847.' },
    { id: 'kanzlerbahn', cat: 'bahn', x: -371.5, z: -43.5, title: 'Kürzeste Linie Berlins', act: 'Strecke freigeben', done: 'Sie fährt. Wer einsteigt, ist fast schon da.' },
    { id: 'schranke', cat: 'bahn', x: -557, z: -88, title: 'Schranke der Fahrbereitschaft', act: 'Schranke öffnen', done: 'Offen. Der Wagen steht seit Jahren bereit, mit laufendem Motor.' },
    { id: 'teppich', cat: 'platz', x: -548, z: -152, title: 'Eingerollter roter Teppich', act: 'Teppich ausrollen', done: 'Er liegt. Ab jetzt wird wieder aufgetreten statt zurück.' },
    { id: 'mikrofon', cat: 'klang', x: -362, z: 28, title: 'Mikrofon ohne Meinung', act: 'Mikrofon öffnen', done: 'Es rauscht. Das war die Zusammenfassung.' },
    { id: 'glocke', cat: 'klang', x: -275, z: 113, title: 'Heisere Sitzungsglocke', act: 'Glocke stimmen', done: 'Sie läutet. Irgendwo setzt sich jemand hin.' },
  ],
  shows: [
    { id: 'formular', title: 'Denkmal des unbekannten Formulars', x: FORM.x, z: FORM.z, r: 10, hue: 'akte' }, { id: 'glaskuppel', title: 'Die gläserne Kuppel', x: -285, z: 38, r: 14, hue: 'gold' }, { id: 'ehrenhof', title: 'Ehrenhof am Kanzleramt', x: -560, z: -141, r: 12, hue: 'pink' },
    { id: 'spreebogen', title: 'Forum im Spreebogen', x: -420, z: -140, r: 12, hue: 'green' }, { id: 'plenum', title: 'Plenum im Freien', x: -349, z: 11, r: 9, hue: 'cyan' },
  ],
}];
/** How much of a place belongs to a district: 1 inside, 0 outside, and nothing at places that are to be left in peace. */
export const within = (d: District, x: number, z: number): number => {
  const k = Math.min(1, Math.max(0, (d.r - Math.hypot(x - d.x, z - d.z)) / d.soft)); if (!k) return 0;
  return k * k * (3 - 2 * k) * Math.min(1, Math.max(0, (Math.min(toStill(x, z), d.calm ? Math.hypot(x - d.calm.x, z - d.calm.z) - d.calm.r : Infinity) - 5) / 20));
};
export const inDistrict = (x: number, z: number): boolean => DISTRICTS.some((d) => within(d, x, z) > 0);
export const districtAt = (x: number, z: number): District | null => DISTRICTS.find((d) => within(d, x, z) > 0.5) ?? null;

/** What somebody has walked past is light for them as well: the ground of the city in squares of so many metres, row by row from its north-western corner. */
export const TILE = 12.5, COLS = Math.ceil((AREA.x1 - AREA.x0) / TILE), ROWS = Math.ceil((AREA.z1 - AREA.z0) / TILE);
export const middleOf = (k: number): [number, number] => [AREA.x0 + ((k % COLS) + 0.5) * TILE, AREA.z0 + (Math.floor(k / COLS) + 0.5) * TILE];
/** The squares of each district, always in the same order: that is how they stand in a save. A district that gets another size needs another name in there. */
export const TILES: Readonly<Record<string, readonly number[]>> = Object.fromEntries(DISTRICTS.map((d) => [d.id, Array.from({ length: COLS * ROWS }, (_, k) => k).filter((k) => within(d, ...middleOf(k)) > 0)]));
/** Where a player has been in each district: one bit for each of its squares, as text. */
export type Walked = Readonly<Record<string, string>>;
export const packWalk = (on: readonly boolean[]): string => { const b = new Uint8Array(Math.ceil(on.length / 8)); on.forEach((v, i) => { if (v) b[i >> 3] |= 1 << (i & 7); }); return b.some(Boolean) ? btoa(String.fromCharCode(...b)) : ''; };
/** What is not whole counts as nothing: it comes out of the browser or from the server. */
export function readWalk(id: string, text: unknown): boolean[] {
  const n = TILES[id]?.length ?? 0; let b = ''; if (typeof text === 'string' && text.length === Math.ceil(Math.ceil(n / 8) / 3) * 4) try { b = atob(text); } catch { /* nothing then */ }
  return Array.from({ length: n }, (_, i) => b.length === Math.ceil(n / 8) && !!(b.charCodeAt(i >> 3) & (1 << (i & 7))));
}
export function parseWalk(v: unknown): Walked { const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>; return Object.fromEntries(DISTRICTS.flatMap(({ id }) => { const t = Object.hasOwn(r, id) ? packWalk(readWalk(id, r[id])) : ''; return t ? [[id, t]] : []; })); }
/** Two ways of the same player: where one of them has been is light. */
export const joinWalk = (a: Walked, b: Walked): Walked => parseWalk(Object.fromEntries(DISTRICTS.map(({ id }) => { const one = readWalk(id, a[id]); return [id, packWalk(readWalk(id, b[id]).map((v, i) => v || one[i]))]; })));
/** Nobody has to get behind every house: with so much of it a district is explored, and the rest of it comes by itself. */
const ENOUGH = 0.9;
export const explored = (on: readonly boolean[]): number => Math.min(1, on.filter(Boolean).length / (ENOUGH * on.length));

/** A place as it stands in the save of whoever has repaired it. */
export const lightKey = (district: string, spot: string): string => `${district}:${spot}`;
/** What pays once for a district in which somebody has repaired everything, see `ONCE` in server/src/catalog.js. */
export const lightPrize = (district: string): string => `licht-${district}`;
export type Lit = Readonly<Record<string, number>>;
/** Metres around a place that has been repaired so often in which everything lives again, and the last of them, over which that ends. */
export const litReach = (n: number): number => (n > 0 ? Math.min(90, 40 + 8 * n) : 0), LIT_SOFT = 14;
/** How often this player has brought back each place, as it stands in their save. */
export type Light = Readonly<Record<string, number>>;
/** How often a district has been brought back as a whole, and what is left until it is once more. It never ends, and nothing goes out in between. */
export const roundOf = (d: District, lit: Lit): number => Math.min(...d.spots.map((s) => lit[s.id] ?? 0));
export const openIn = (d: District, lit: Lit): Spot[] => { const n = roundOf(d, lit); return d.spots.filter((s) => (lit[s.id] ?? 0) <= n); };
/** `n` places of the round that is on, and `all` that has ever been done there. */
export const tally = (d: District, lit: Lit): { round: number; n: number; of: number; all: number } => ({ round: roundOf(d, lit) + 1, n: d.spots.length - openIn(d, lit).length, of: d.spots.length, all: d.spots.reduce((n, s) => n + (lit[s.id] ?? 0), 0) });
/** What is done, and what it brings, where it is light already. */
export const MORE = { act: 'Licht verstärken', done: ['Noch heller. Die Sonnenbrille zahlt keiner.', 'Das sieht man jetzt bis Brandenburg.', 'Die Stromrechnung geht ans Universum.', 'Mehr Licht. Goethe hätte unterschrieben.'] } as const;
/** What the server says of a district. The second half only for somebody with a profile. */
export interface Told { id: string; levels: Levels; stage: number; /** how often each place has been repaired, by whomever */ lit: Lit; /** where this player has ever repaired something */ own?: readonly string[]; mine?: number; today?: number; day?: number; done?: readonly string[]; board?: readonly { nick: string; you: boolean; n: number }[] }
/** The districts as one player has them: everything they have repaired themselves is on, and each part of a district is as far as its places are. */
export const ownLife = (light: Light | null): Told[] => DISTRICTS.map((d) => {
  const has = d.spots.filter((s) => light?.[lightKey(d.id, s.id)]), levels = Object.fromEntries(CATS.map((c) => { const all = d.spots.filter((s) => s.cat === c).length; return [c, all ? has.filter((s) => s.cat === c).length / all : 1]; })) as Record<Cat, number>;
  return { id: d.id, levels, stage: stageOf(levels), lit: Object.fromEntries(has.map((s) => [s.id, light![lightKey(d.id, s.id)]])) };
});
const names = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : undefined);
const count = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : undefined);
/** What comes over the line or lies in the browser is not trusted: what is not whole is left out. */
export function parseLife(v: unknown): Told[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 50).flatMap((d: Record<string, unknown> | null) => {
    if (!d || !DISTRICTS.some((k) => k.id === d.id) || !Array.isArray(d.points) || d.points.length !== SENT.length || !d.points.every((n) => typeof n === 'number' && n >= 0 && n <= 100)) return [];
    const levels = Object.fromEntries(SENT.map((c, i) => [c, (d.points as number[])[i] / 100])) as Record<Cat, number>;
    const board = Array.isArray(d.board) ? d.board.slice(0, 10).flatMap((b: Record<string, unknown> | null) => (b && typeof b.nick === 'string' && count(b.n) !== undefined ? [{ nick: b.nick.slice(0, 40), you: b.you === true, n: count(b.n)! }] : [])) : undefined;
    const told = d.lit && typeof d.lit === 'object' ? (d.lit as Record<string, unknown>) : {}, lit = Object.fromEntries(DISTRICTS.find((k) => k.id === d.id)!.spots.flatMap((s) => { const n = Object.hasOwn(told, s.id) ? count(told[s.id]) : 0; return n ? [[s.id, n]] : []; }));
    return [{ id: d.id as string, levels, stage: stageOf(levels), lit, ...(count(d.mine) !== undefined && { mine: count(d.mine), today: count(d.today) ?? 0, day: count(d.day) ?? 0 }), ...(names(d.done) && { done: names(d.done) }), ...(names(d.own) && { own: names(d.own) }), ...(board && { board }) }];
  });
}
