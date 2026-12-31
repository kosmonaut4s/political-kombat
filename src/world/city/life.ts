import { toStill } from './format';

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
export interface District { id: string; name: string; /** what is wrong with it */ why: string; x: number; z: number; r: number; /** the last metres of `r`, over which the dark thins out */ soft: number; heart: Place; spots: readonly Spot[] }

/** The World Clock and the fountain, where both really are. */
export const CLOCK: Place = { x: 2348, z: -190, turn: 0 }, FOUNTAIN: Place = { x: 2371, z: -259, turn: 0 };

/** What stands in a district and changes with it: half its width and depth and its height, the same before and after, so that nobody ever stands inside of something new. */
export const SITE = { clock: [0.95, 0.95, 10.4], fountain: [11.5, 11.5, 0.64], bed: [2.2, 1.1, 0.75], cafe: [0.75, 0.75, 1.1], market: [1.7, 1.2, 2.6], works: [1.5, 1, 1.8], stage: [4.6, 2.6, 1.1], cabinet: [0.6, 0.35, 1.6], board: [0.45, 0.16, 2.6], speaker: [0.2, 0.2, 4.2], valve: [0.35, 0.35, 0.9] } as const;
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
}];
/** How much of a place belongs to a district: 1 inside, 0 outside, and nothing at places that are to be left in peace. */
export const within = (d: District, x: number, z: number): number => {
  const k = Math.min(1, Math.max(0, (d.r - Math.hypot(x - d.x, z - d.z)) / d.soft)); if (!k) return 0;
  return k * k * (3 - 2 * k) * Math.min(1, Math.max(0, (toStill(x, z) - 5) / 20));
};
export const inDistrict = (x: number, z: number): boolean => DISTRICTS.some((d) => within(d, x, z) > 0);
export const districtAt = (x: number, z: number): District | null => DISTRICTS.find((d) => within(d, x, z) > 0.5) ?? null;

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
