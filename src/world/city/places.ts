import { blocks, FOUNTAIN_Y } from './fountain';
import { CLOCK, FORM, ROUND_ONES, SIGNAL_TOWER, SITE, SITES } from './life';
import { CLOCK_Y, DRUM } from './worldClock';
import { EGGS } from '../guide/eggs';
import { PILLAR, PILLARS, railAt, STATIONS } from './hochbahn';
import { AXIS, blocks as rocketBlocks } from '../rocket/plan';
import { CHUNK, chunkOf, type Hole, type Solid, type Thing } from '../core/chunk';
import { doorsIn } from '../under/doors';
import { ARENA_BLOCKS } from './arenaPlan';
import { ARENAS } from './arenas';
import { domeBlocks } from './dome';
import { roofBlocks } from './parliament';
import { DECK, ON_DECK, OUTLINE, type Roof, ROOFS } from './roofs';
import { STALLS } from './stalls';
export { STILL, toStill } from './format';
export { FORM, SIGNAL_TOWER };

/** A model of our own: its middle, and where its front looks to (a quarter turn is +x). Its own x runs along the front, its z out of it. */
export interface Place { x: number; z: number; turn: number }
/** The Brandenburg Gate looks to the east, into the city. Middle, turn and the places of the columns are those of the official footprint. */
export const GATE: Place = { x: -82.15, z: 301.3, turn: 1.6606 };
export const GATE_PLAN = {
  /** middles of the columns along the front, and how far their two rows are from the middle; half a plinth, a column and a wall behind them */
  across: [-15.17, -9.46, -3.715, 3.715, 9.46, 15.17], row: 4.72, plinth: 1.02, column: 0.9, wall: { w: 0.75, d: 3.75 },
  /** ground, plinth, underside and top of the beam */
  y: [0.9, 1.2, 14.4, 20.62],
  /** the steps on it that the Quadriga stands on: half their width and depth, and their height */
  stage: [[10.4, 4.6, 20.92], [8.4, 4.2, 21.22], [5.1, 3.7, 21.75], [4.85, 3.5, 21.95]],
  /** one of the two houses, the other one is its mirror image: rooms between columns, on two steps, half the width and depth and the middle of each */
  steps: [[8, 5.35, 24.3, 0, 1.15], [5.55, 9.3, 25.6, 14, 1.15], [7.75, 5, 24.3, 0, 1.4], [5.2, 9, 25.6, 14, 1.4]], house: [3.17, 6.7, 25.6, 14.28], roofs: [[8.05, 5.05, 24.3, 0], [5.2, 9, 25.6, 14]], under: 8.95, ridge: 11.9,
  small: 0.45, posts: [...[0, 1, 2, 3, 4, 5].map((k) => [21.1 + 1.8 * k, 22.3]), ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap((k) => [[21.1, 22.3 - 2.05 * k], [30.1, 22.3 - 2.05 * k]]), ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => [17 + 2.07 * k, -4.3]), ...[-2.15, 0, 2.15, 4.3].map((z) => [31.49, z]), [17, 4.3], [19.07, 4.3]],
} as const;
/** The Reichstag looks to the west. The house itself is in the official data, only its porch, its steps and what is on the roof are not. */
export const REICHSTAG: Place = { x: -187.5, z: 40.2, turn: -1.6023 };
export const REICHSTAG_PLAN = { posts: [-13.6, -8.16, -2.72, 2.72, 8.16, 13.6], row: 47.5, pedestal: 1.35, /** height of the porch, half its width, from the wall to the first step */ floor: 3.7, w: 16.5, from: 43, to: 67.5, steps: 11, tread: 0.75, foot: 0.8 } as const;
/** The Soviet War Memorial looks to Straße des 17. Juni. Its roof is part of a circle in the official data, which do not say what holds it up. Around it nothing shines or advertises. */
export const WAR_MEMORIAL: Place = { x: -473.4, z: 252.4, turn: 0.077 };
export const WAR_PLAN = { /** radius of the curve, and how far along it (radians, to both sides) the pillars stand */ r: 33.2, pillars: [0.125, 0.228, 0.331, 0.434, 0.537], w: 0.62, d: 1.7, /** ground, underside and top of the beam, top of the pillar in the middle and half its width */ y: [2.9, 9.4, 10.72, 13], middle: 1.5, quiet: 70, /** stairs from the street up to the terrace: half their width, where they begin, how many and how deep, foot and top */ stairs: { w: 9, from: 47.5, edge: 48.9, count: 6, tread: 0.42, foot: 0.65, top: 2.11 } } as const;
/** For each of its stairs: how far it reaches and how high it is. */
export const warSteps = () => { const { edge, count, tread, foot, top } = WAR_PLAN.stairs; return Array.from({ length: count }, (_, k) => ({ to: edge + (count - 1 - k) * tread, high: foot + ((top - foot) * (k + 1)) / count })); };
/** The Victory Column on the Großer Stern, with the middle and the turn of its official footprint, which knows only a third of its height. */
export const COLUMN: Place = { x: -1959.7, z: 454.8, turn: 0.086 };
/** The drum below the great dome of the New Synagogue, whose official model ends in a plain cone. */
export const SYNAGOGUE: Place = { x: 1058.7, z: -635.6, turn: 0 };
/** Half the width and depth of the blocks of its base, radius of the hall, and heights: ground, top of the base, top of the hall. */
export const COLUMN_PLAN = { base: [[11.5, 11.5], [8.1, 13.2], [13.2, 8.1]], hall: 7.9, y: [0.4, 10, 20] } as const;
/** The front of the Chancellery on the court of honour, before the wall of the official data, and the free pillars before that: how far along the front, and how high. */
export const CHANCELLERY: Place = { x: -626.3, z: -143.55, turn: 1.5457 };
export const CHANCELLERY_PLAN = { pillars: [[-20.5, 27], [-10.5, 31.5], [10.5, 31.5], [20.5, 27]], out: 4.2, w: 0.75, ground: 0.9 } as const;
/** Roofs of the official data in whose place we have models of our own: the middle of each. */
export const REPLACED = [[-462.2, 254.3], [-484.1, 255.8], [-138.6, 1026.7]] as const;
/** The two domed towers on Gendarmenmarkt with the middle and the turn of the square, and the house of concerts between them, which looks to the east. */
export const FRENCH: Place = { x: 909.9, z: 532, turn: 0.0759 }, GERMAN: Place = { x: 925, z: 716.4, turn: 0.0759 };
/** The porches of a tower: from its middle to the wall, to the row of columns and to the edge of the floor, and half its width; the columns along the row, and their radius. The walls are in the official data. */
export const TWIN_PLAN = { wall: 17.4, half: 12.6, row: 18.9, edge: 20.2, r: 0.8, cols: [-11.75, -7.05, -2.35, 2.35, 7.05, 11.75], floor: 2, top: 14.4, steps: 6, rise: 0.27, tread: 0.36 } as const;
/** The concert hall between the towers, its front looks to +x; Schiller stands before it. Its porch: the floor, the stair (its first step, how many, how high and deep), half its width, how far to the side and to the front the walls beside it reach, and the columns. */
export const HALL: Place = { x: 868.4, z: 622.2, turn: 0.0759 }, SCHILLER: Place = { x: 921.2, z: 617.9, turn: 0.0759 };
export const HALL_PLAN = { floor: 4.8, half: 11, from: 33, steps: 27, rise: 0.15, tread: 0.36, side: 13.75, out: 44.2, row: 31.3, r: 0.85, cols: [-12.75, -7.65, -2.55, 2.55, 7.65, 12.75], top: 16.7 } as const;
/** The middle of each house of the data that a model of our own takes the place of. Their walls stay in the way as they are. */
export const OURS = [[912.2, 532], [928.5, 530.5], [908.4, 513.3], [911.3, 550.6], [927, 716.2], [943.3, 714.6], [923, 697.5], [926.2, 734.9], [874.1, 534.5], [892.4, 523.6], [893.8, 542.9], [897.8, 718.1], [868.4, 622.2], [897, 619.6],
  [-183, 40.4], [-232.9, 38.9], [-155.4, 10.4], [-157.2, 72.3], [-180.4, 7.3], [-187.3, 7.1], [-170.1, 1.4], [-189.2, 73.8], [-182.3, 74]] as const;
export const isOurs = (x: number, z: number) => OURS.some(([a, b]) => Math.abs(a - x) < 1.2 && Math.abs(b - z) < 1.2);
export const CITY_START = { x: -22, z: 296, heading: GATE.turn - Math.PI };

/** Boards beside famous places: x, z, where the writing looks to, title and text. `calm`: a memorial, whose board does not shine and has no film. */
export const BOARDS: readonly { id: string; x: number; z: number; turn: number; title: string; text: string; calm?: true }[] = [
  { id: 'gate', x: -34, z: 288.5, turn: 1.15, title: 'Brandenburger Tor', text: 'Erbaut 1788 bis 1791 von Carl Gotthard Langhans. Obendrauf die Quadriga, heute mit eigenem Stromanschluss.' },
  { id: 'reichstag', x: -262, z: 58, turn: -1.6, title: 'Reichstagsgebäude', text: 'Sitz des Deutschen Bundestages. Die Kuppel leuchtet, solange drinnen jemand redet. Also immer.' },
  { id: 'kanzleramt', x: -545, z: -140, turn: 1.57, title: 'Bundeskanzleramt', text: 'Hier wird regiert, vertagt und Kaffee gekocht.' },
  { id: 'potsdamer', x: -190, z: 1030, turn: 2.2, title: 'Potsdamer Platz', text: 'Einst der verkehrsreichste Platz Europas, dann Mauerstreifen, dann Baustelle, jetzt Zukunft.' },
  { id: 'memorial', calm: true, x: -118, z: 478, turn: Math.PI, title: 'Denkmal für die ermordeten Juden Europas', text: 'Entworfen von Peter Eisenman, eröffnet 2005. 2.711 Stelen erinnern an sechs Millionen ermordete Menschen. Ein Ort der Stille.' },
  { id: 'friedrichstrasse', x: 649, z: -30, turn: 0, title: 'Bahnhof Friedrichstraße', text: 'Früher Grenzbahnhof mit Tränen zum Abschied, heute Umsteigebahnhof mit Tränen wegen der Anschlüsse.' },
  { id: 'gendarmenmarkt', x: 938, z: 634, turn: Math.PI / 2, title: 'Gendarmenmarkt', text: 'Zwei Dome, ein Konzerthaus und fast keine Baustelle. Für Berliner Verhältnisse verdächtig fertig.' },
  { id: 'museumsinsel', x: 1366, z: 88, turn: 0, title: 'Museumsinsel', text: 'Fünf Museen auf einer Insel, seit 1999 Welterbe. Saniert wird voraussichtlich, bis auch die Baugerüste ausgestellt werden.' },
  { id: 'bebelplatz', calm: true, x: 1008, z: 285, turn: Math.PI, title: 'Bebelplatz', text: 'Hier verbrannten Nationalsozialisten am 10. Mai 1933 die Bücher verfemter Autorinnen und Autoren. Unter einer Glasplatte erinnern leere Regale daran, geschaffen von Micha Ullman.' },
  { id: 'wache', calm: true, x: 1124, z: 180, turn: 0, title: 'Neue Wache', text: 'Erbaut von Karl Friedrich Schinkel, seit 1993 zentrale Gedenkstätte für die Opfer von Krieg und Gewaltherrschaft. In der Mitte steht die Skulptur Mutter mit totem Sohn nach Käthe Kollwitz.' },
  { id: 'fernsehturm', x: 1990, z: -64, turn: -0.79, title: 'Berliner Fernsehturm', text: '368 Meter hoch und seit 1969 das höchste Bauwerk Deutschlands. Von oben sieht man ganz Berlin, außer man hat reserviert. Dann ist Nebel.' },
  { id: 'rathaus', x: 1953, z: 43, turn: -2.39, title: 'Rotes Rathaus', text: 'Erbaut von 1861 bis 1869. Rot wegen der Ziegel, nicht wegen der Zahlen. Bei den Zahlen gibt es keinen Zusammenhang, sagt die Verwaltung.' },
  { id: 'alexanderplatz', x: 2322, z: -302, turn: 0.94, title: 'Alexanderplatz', text: 'Seit 1805 nach Zar Alexander I. benannt. Hier verabreden sich alle, die sich danach trotzdem nicht finden.' },
  { id: 'checkpoint', x: 762.6, z: 1285, turn: -Math.PI / 2, title: 'Checkpoint Charlie', text: 'Von 1961 bis 1990 Grenzübergang zwischen Ost und West. Heute kontrolliert hier nur noch die Schlange vor dem Souvenirladen.' },
  { id: 'topographie', calm: true, x: 235, z: 1319, turn: Math.PI, title: 'Topographie des Terrors', text: 'Hier standen zwischen 1933 und 1945 die Zentralen der Geheimen Staatspolizei und der SS, von 1939 an auch das Reichssicherheitshauptamt. Eine Ausstellung dokumentiert ihre Verbrechen.' },
  { id: 'anhalter', calm: true, x: 172, z: 1659, turn: -2.5, title: 'Anhalter Bahnhof', text: 'Einst einer der größten Bahnhöfe Berlins. Ab 1942 wurden von hier mehr als 9.600 jüdische Berlinerinnen und Berliner nach Theresienstadt deportiert.' },
  { id: 'juedisches-museum', calm: true, x: 1049, z: 1879, turn: -1.15, title: 'Jüdisches Museum Berlin', text: 'Eröffnet 2001, entworfen von Daniel Libeskind. Das Museum erzählt die Geschichte und Gegenwart jüdischen Lebens in Deutschland.' },
  { id: 'hallesches-tor', x: 825, z: 2341, turn: Math.PI / 2, title: 'Hallesches Tor', text: 'Seit 1902 fährt hier die Hochbahn. Sie heißt U-Bahn, fährt oben und hält das bis heute für völlig normal.' },
  { id: 'oranienplatz', x: 2447, z: 1946, turn: -0.5, title: 'Oranienplatz', text: 'Früher lag hier ein Kanal. 1926 wurde er zugeschüttet, weil er stank. Seitdem sucht man in Berlin nach anderen Ursachen.' },
  { id: 'hauptbahnhof', x: -600, z: -570, turn: 0, title: 'Berlin Hauptbahnhof', text: 'Eröffnet 2006. Züge fahren auf zwei Ebenen, Verspätungen auf allen fünf.' },
  { id: 'siegessaeule', x: -1980.5, z: 477, turn: -0.76, title: 'Siegessäule', text: 'Seit 1873 aus Gold und Stein, seit 1939 am Großen Stern. 67 Meter hoch, 285 Stufen, kein Aufzug. Der Antrag läuft.' },
  { id: 'bellevue', x: -1654.5, z: 163.5, turn: 1.3, title: 'Schloss Bellevue', text: 'Erbaut 1786. Hier wohnt das höchste Amt im Staat. Es unterschreibt, mahnt und hat den schönsten Vorgarten.' },
  { id: 'hkw', x: -950, z: 46.5, turn: 0, title: 'Haus der Kulturen der Welt', text: 'Eröffnet 1957 als Kongresshalle. Die Berliner nennen sie Schwangere Auster. Der Termin steht seitdem noch nicht fest.' },
  { id: 'volksbuehne', x: 2236, z: -812, turn: -0.5, title: 'Volksbühne', text: 'Theater am Rosa-Luxemburg-Platz, eröffnet 1914. Das Stück dauert sechs Stunden. Die Diskussion danach auch.' },
  { id: 'charite', x: 62, z: -822, turn: 0, title: 'Charité', text: 'Gegründet 1710, eine der größten Unikliniken Europas. Der Turm heißt Bettenhaus, das Wartezimmer heißt Geduld.' },
  { id: 'hackesche-hoefe', x: 1649, z: -560, turn: 1.2, title: 'Hackesche Höfe', text: 'Acht Höfe hintereinander, eröffnet 1906. Wer den Ausgang sucht, findet erst einmal eine Galerie.' },
  { id: 'synagoge', calm: true, x: 1083.5, z: -607, turn: -0.39, title: 'Neue Synagoge', text: 'Eingeweiht 1866 als größte Synagoge Deutschlands. In der Pogromnacht 1938 verhinderte der Polizist Wilhelm Krützfeld ihre Zerstörung. Heute bewahrt das Centrum Judaicum hier jüdische Geschichte.' },
  { id: 'grosse-hamburger', calm: true, x: 1406, z: -589.5, turn: -1.3, title: 'Alter Jüdischer Friedhof', text: 'Der älteste jüdische Friedhof Berlins, 1943 von der Gestapo zerstört. Aus dem Altenheim davor wurde ein Sammellager. Von hier wurden Zehntausende jüdische Menschen in den Tod deportiert.' },
  { id: 'widerstand', calm: true, x: -1083.5, z: 1240, turn: 1.27, title: 'Gedenkstätte Deutscher Widerstand', text: 'Im Hof des Bendlerblocks wurden in der Nacht zum 21. Juli 1944 Beteiligte des gescheiterten Umsturzversuchs gegen Hitler erschossen. Die Ausstellung erinnert an alle, die sich dem Nationalsozialismus widersetzten.' },
];
/** Half the width and depth of a board, and its height. */
export const BOARD = { w: 0.42, d: 0.08, h: 2.15 };
const SQUARE = 2.7; // the height of Alexanderplatz
const Y = 1; // the squares around them are about this high; the picture puts the boards on the ground

/** Box or post in the world, from what it is in a model of our own. */
function shape({ x, z, turn }: Place, corners: readonly (readonly [number, number])[], base: number, top: number, thin?: boolean): Solid {
  const s = Math.sin(turn), c = Math.cos(turn);
  return { ring: corners.flatMap(([a, b]) => [x + c * a + s * b, z - s * a + c * b]), base, top, ...(thin && { thin }) };
}
const box = (p: Place, w: number, d: number, a: number, b: number, base: number, top: number, thin?: boolean) => shape(p, [[a - w, b - d], [a + w, b - d], [a + w, b + d], [a - w, b + d]], base, top, thin);
const post = (p: Place, r: number, a: number, b: number, base: number, top: number, thin?: boolean) => shape(p, Array.from({ length: 8 }, (_, i) => [a + r * Math.cos((i + 0.5) * Math.PI / 4), b + r * Math.sin((i + 0.5) * Math.PI / 4)] as const), base, top, thin);

/** Things of the city that are not in the official data, exactly where the picture has them. */
const SOLIDS: Solid[] = BOARDS.map((b) => box(b, BOARD.w, BOARD.d, 0, 0, Y - 2, Y + 2 + BOARD.h)); // the ground at Hallesches Tor is the highest
{
  for (const [u, side] of PILLARS) { const { x, z } = railAt(u, side); SOLIDS.push(post({ x, z, turn: 0 }, PILLAR, 0, 0, -6, 8.2)); }
  for (const s of SITES) { const [w, d, h] = SITE[s.kind]; if (s.kind === 'fountain') SOLIDS.push(...blocks().map((b) => shape(s, b.corners, FOUNTAIN_Y + b.base, FOUNTAIN_Y + b.top, b.thin))); else SOLIDS.push(ROUND_ONES.includes(s.kind) ? post(s, w, 0, 0, SQUARE - 2, SQUARE + h) : box(s, w, d, 0, 0, SQUARE - 2, SQUARE + h)); }
  SOLIDS.push(post({ ...CLOCK, turn: 0 }, DRUM.r, 0, 0, CLOCK_Y + DRUM.hub, CLOCK_Y + DRUM.top)); // whoever comes from above lands on the drum
  SOLIDS.push(post(SIGNAL_TOWER, 1.75, 0, 0, -1, 11));
  { // the form: three steps that one can go up, its foot and the board, and the pen beside it; the lawn there is 0.63 high
    const y = 0.63; for (const [w, d, h] of [[6.5, 2.9, 0.28], [5.95, 2.35, 0.56], [5.4, 1.8, 0.84], [5.12, 0.95, 1.96], [4.65, 0.34, 14.4]]) SOLIDS.push(box(FORM, w, d, 0, 0, -1, y + h));
    for (const [r, h] of [[1.12, 0.36], [0.92, 0.84]]) SOLIDS.push(post(FORM, r, 7.35, 0.75, -1, y + h)); SOLIDS.push(post(FORM, 0.5, 7.1, 0.75, -1, y + 8.6));
  }
  for (const b of rocketBlocks()) SOLIDS.push(shape({ ...AXIS, turn: 0 }, b.corners, b.base, b.top));
  for (const e of EGGS) if (e.body) SOLIDS.push(box(e, e.body[0], e.body[1], 0, 0, Y - 4, Y + 2.6));
  for (const { door: { x, y, z } } of STATIONS) SOLIDS.push(post({ x, z, turn: 0 }, 0.12, 0, 0, y - 1, y + 3.5));
  const { across, row, plinth, column, wall, y: [, low, under, top], steps, house, roofs, under: eaves, ridge, small, posts } = GATE_PLAN;
  for (const a of across) {
    SOLIDS.push(box(GATE, wall.w, wall.d, a, 0, -2, under));
    for (const b of [-row, row]) SOLIDS.push(box(GATE, plinth, plinth, a, b, -2, low), post(GATE, column, a, b, -2, under));
  }
  SOLIDS.push(box(GATE, 16, 5.6, 0, 0, under, top));
  for (const [w, d, h] of GATE_PLAN.stage) SOLIDS.push(box(GATE, w, d, 0, 0, under, h));
  for (const s of [-1, 1]) {
    for (const [w, d, a, b, h] of steps) SOLIDS.push(box(GATE, w, d, s * a, b, -2, h));
    for (const [w, d, a, b] of roofs) SOLIDS.push(box(GATE, w, d, s * a, b, eaves, ridge));
    SOLIDS.push(box(GATE, house[0], house[1], s * house[2], house[3], -2, eaves));
    for (const [a, b] of posts) SOLIDS.push(post(GATE, small, s * a, b, -2, eaves, true));
  }
  const r = REICHSTAG_PLAN;
  for (let k = 0; k < r.steps; k++) { const to = r.to + (r.steps - 1 - k) * r.tread; SOLIDS.push(box(REICHSTAG, r.w, (to - r.from) / 2, 0, (to + r.from) / 2, -2, r.foot + ((r.floor - r.foot) * (k + 1)) / r.steps)); }
  for (const a of r.posts) SOLIDS.push(box(REICHSTAG, r.pedestal, r.pedestal, a, r.row, -2, 27.7));
  for (const { ring, base, top } of domeBlocks()) SOLIDS.push(shape(REICHSTAG, ring, base, top));
  for (const { ring, base, top, thin } of roofBlocks()) SOLIDS.push(shape(REICHSTAG, ring, base, top, thin));
  const w = WAR_PLAN, c = CHANCELLERY_PLAN;
  for (const q of w.pillars.flatMap((v) => [-v, v])) SOLIDS.push(box({ x: WAR_MEMORIAL.x + Math.sin(WAR_MEMORIAL.turn) * w.r, z: WAR_MEMORIAL.z + Math.cos(WAR_MEMORIAL.turn) * w.r, turn: WAR_MEMORIAL.turn - q }, w.w, w.d, 0, -w.r, 0, w.y[1]));
  for (const [a, b] of COLUMN_PLAN.base) SOLIDS.push(box(COLUMN, a, b, 0, 0, -2, COLUMN_PLAN.y[1]));
  SOLIDS.push(post(COLUMN, COLUMN_PLAN.hall, 0, 0, 9, COLUMN_PLAN.y[2]), post(COLUMN, 4, 0, 0, 19, 60));
  SOLIDS.push(box(WAR_MEMORIAL, w.middle, w.middle, 0, 0, 0, w.y[3]));
  for (const { to, high } of warSteps()) SOLIDS.push(box(WAR_MEMORIAL, w.stairs.w, (to - w.stairs.from) / 2, 0, (to + w.stairs.from) / 2, -1, high));
  for (const [a, h] of c.pillars) SOLIDS.push(box(CHANCELLERY, c.w, c.w, a, c.out, -2, h));
  SOLIDS.push(box(CHANCELLERY, 24, 1, 0, 0.9, -2, 37.6));
  {
    const h = HALL_PLAN, mid = -0.25; // the porch, the stair, the walls beside it with what stands on them, the columns, and the monument with its fence
    for (let k = 0; k <= h.steps; k++) { const to = h.from + k * h.tread; SOLIDS.push(box(HALL, (to - 24) / 2, k ? h.half : h.side, (to + 24) / 2, mid, -2, h.floor - k * h.rise)); }
    for (const e of [-1, 1]) { const a = mid + (e * (h.half + h.side)) / 2, w = (h.side - h.half) / 2; SOLIDS.push(box(HALL, (h.out - h.from) / 2, w, (h.out + h.from) / 2, a, -2, h.floor + 0.1), box(HALL, 1.9, 0.9, h.out - 2.3, a, h.floor, h.floor + 3.4)); }
    for (const a of h.cols) SOLIDS.push(post(HALL, h.r * 1.3, h.row, mid + a, 0, h.top));
    SOLIDS.push(post(SCHILLER, 3.78, 0, 0, -2, 1.6), post(SCHILLER, 1.6, 0, 0, -2, 8.4));
  }
  const { half, edge, row: line, steps: many, tread, rise, floor, cols } = TWIN_PLAN;
  for (const p of [FRENCH, GERMAN]) {
    for (let k = 0; k < many; k++) { const o = k * tread, w = half + 0.7 + o, d = edge + o, y = floor - k * rise; SOLIDS.push(box(p, w, d, 0, 0, -2, y), box(p, (d - w) / 2, w, (d + w) / 2, 0, -2, y)); }
    for (const a of cols) for (const [u, v] of [[a, line], [a, -line], [line, a]]) SOLIDS.push(post(p, TWIN_PLAN.r * 1.3, u, v, -2, TWIN_PLAN.top));
  }
}

/**
 * What of a stall has a body, in its own metres as LifeStalls.ts draws it: half the width and depth, the middle along the counter and out of it, and
 * heights above its ground. The awning is none of it: one stands at the counter below it.
 */
export const STALL_PLAN = {
  /** the van with its counter, from the ground to the roof; and the neon on it, which a camera would fly through */
  van: [1.63, 1.17, 0, 0.22, 2.6], sign: [1.75, 0.2, 0, 0.565, 2.6, 3.58],
  /** the tow bar with its leg, and the board on the pavement: low, so that a fight keeps away from them as well */
  bar: [0.38, 0.05, -2.01, 0, 0.5], board: [0.3, 0.22, -1.35, 2.5, 0.9],
  /** the tables to stand at: where, how wide, their top, and the mast for the bulbs */
  tables: [[-2.45, 2.5], [2.45, 2.7]], table: [0.36, 1.12, 2.75],
} as const;
/** Everything of a stall that is in the way, on ground that is `y` high. */
export function stallSolids(s: Place, y: number): Solid[] {
  const { van, sign, bar, board, tables, table: [r, top, mast] } = STALL_PLAN;
  return [
    box(s, van[0], van[1], van[2], van[3], y - 2, y + van[4]), box(s, sign[0], sign[1], sign[2], sign[3], y + sign[4], y + sign[5]),
    ...[bar, board].map(([w, d, a, b, h]) => box(s, w, d, a, b, y - 2, y + h)),
    // a camera gets past the mast but not through the table, and nobody climbs onto it: the bulbs hang there
    ...tables.flatMap(([a, b]) => [post(s, r, a, b, y - 2, y + top), post(s, r, a, b, y - 2, y + mast, true)]),
  ];
}

/** `high`: the ground at a place in the world, which only the piece itself knows. `low` as in a chunk. */
/** The deck of a party on a roof with its rail, and what stands on it. `open`: there is no rail on the side of its sign. */
export function roofSolids(r: Roof, open = false): Solid[] {
  const y = r.y + DECK.high;
  return [shape(r, OUTLINE, r.y - 0.5, y), ...OUTLINE.flatMap(([u, v], i) => { const [a, b] = OUTLINE[(i + 1) % OUTLINE.length]; if (open && v === b && v > 0) return []; const k = 1 - 0.12 / Math.hypot((u + a) / 2, (v + b) / 2); return shape(r, [[u, v], [a, b], [a * k, b * k], [u * k, v * k]], r.y - 0.5, y + DECK.rail); }), ...Object.values(ON_DECK).map(([u, v, w, d, h]) => box(r, w, d, u, v, r.y - 0.5, y + h))];
}
export function placesIn(cx: number, cz: number, high: (x: number, z: number) => number = () => Y): { solids: Solid[]; things: Thing[]; low: number[]; holes: Hole[] } {
  const x0 = cx * CHUNK, z0 = cz * CHUNK, touches = (s: Solid) => s.ring.some((v, i) => i % 2 === 0 && chunkOf(v) === cx && chunkOf(s.ring[i + 1]) === cz);
  // a stall at the edge is in both pieces
  const near = STALLS.filter((s) => Math.abs(s.x - x0 - CHUNK / 2) < CHUNK / 2 + 5 && Math.abs(s.z - z0 - CHUNK / 2) < CHUNK / 2 + 5);
  const rings = ARENAS.filter((a) => Math.abs(a.x - x0 - CHUNK / 2) < CHUNK / 2 + 10 && Math.abs(a.z - z0 - CHUNK / 2) < CHUNK / 2 + 10).flatMap((a) => { const y = high(a.x, a.z); return ARENA_BLOCKS[a.id].map(([u, v, w, d, h]) => box({ x: a.x, z: a.z, turn: a.yaw }, w, d, u, v, y - 2, y + h)); });
  const roofs = ROOFS.filter((r) => Math.abs(r.x - x0 - CHUNK / 2) < CHUNK / 2 + 10 && Math.abs(r.z - z0 - CHUNK / 2) < CHUNK / 2 + 10).flatMap((r) => roofSolids(r));
  const doors = doorsIn(x0, z0, CHUNK);
  return {
    holes: doors.map((d) => d.hole),
    solids: [...SOLIDS, ...rings, ...roofs, ...doors.flatMap((d) => d.solids), ...near.flatMap((s) => stallSolids(s, high(s.x, s.z)))].filter(touches).map((s) => ({ ...s, ring: s.ring.map((v, i) => v - (i % 2 ? z0 : x0)) })),
    low: near.flatMap((s) => [STALL_PLAN.bar, STALL_PLAN.board].map(([, , a, b]) => shape(s, [[a, b]], 0, 0).ring)).filter(([x, z]) => chunkOf(x) === cx && chunkOf(z) === cz).flatMap(([x, z]) => [x - x0, z - z0]),
    things: BOARDS.filter((b) => chunkOf(b.x) === cx && chunkOf(b.z) === cz).map(({ id, x, z, title, text }) => ({ id: `berlin-${id}`, x, y: Y, z, title, text })),
  };
}
