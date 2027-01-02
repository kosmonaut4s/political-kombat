import { type End, ENDS } from './links';
import { PAD } from './pad';
import { portBlocks } from './port';

export { PAD };

/**
 * The space port of Berlin: where it stands, what the rocket is made of, and how each part is come by. PixelMine has the other ends of the line, see links.ts.
 * Metres; the middle of the rocket is the origin of everything that is given as an offset.
 */
export const AXIS = { x: -432, z: -319 } as const;
/** The launch tower: what its deck covers and how high that is, and the shaft in it. */
export const TOWER = { west: -4.62, east: 12.76, half: 7.39, deck: 5, shaft: [4.9, 9.4, 2.3], high: 42 } as const;
/** The lift in the shaft: where one gets in on the deck, and where one comes out at the top. */
export const LIFT = { deck: { x: 7.1, z: 3.6 }, roof: { x: 7.1, z: 0 }, reach: 1.6 } as const;
/** Where the rocket stands on the deck, how much larger it is than in its file, and its turn: two of its four tanks beside the tower. */
export const STAND = { y: 4.1, scale: 1.06, turn: Math.PI / 4 } as const;
/** The desk at the edge of the stand, and metres from it within which it can be used. */
export const DESK = { x: AXIS.x + 1.5, z: AXIS.z + 10.6, reach: 3.4 } as const;
/** Where one comes out of the rocket, looking at Berlin. */
export const EXIT = { x: AXIS.x + 4, z: AXIS.z + 10.4, heading: 0 } as const;

/** Picked up where it lies, bought there if it has a `price`, or earned: jobs done, people beaten in the street, fights won in an arena, lights of the city repaired. All of it counts from the moment somebody takes over the site. */
export type How = { find: readonly [x: number, z: number]; price?: number } | { jobs: number } | { street: number } | { arena: number } | { lights: number };
export interface Part { id: string; name: string; /** its file in assets/rocket, if it is seen in the street */ model?: 'engine' | 'panel' | 'suit' | 'helmet' | 'oxygen' | 'gear' | 'box' | 'dish' | 'capsule'; how: How; /** what it is there for */ use: string; /** how one gets it */ hint: string; /** what is said when it is there */ text: string }
/** In the order in which they are put in: a rocket is built from below. */
export const PARTS: readonly Part[] = [
  { id: 'fahrwerk', name: 'Landebeine', model: 'gear', use: 'Fangen den Stoß bei der Landung ab.', how: { find: [829, 2351] }, hint: 'Am Halleschen Tor steht ein Fahrwerk. Es war für einen Flughafen bestellt, der dann doch noch nicht fertig war.', text: 'Die Landebeine sind da. Erst landen, dann prüfen, so steht es im Handbuch.' },
  { id: 'triebwerk', name: 'Triebwerk', model: 'engine', use: 'Hebt alles vom Boden.', how: { find: [201, 1707.5] }, hint: 'Am alten Anhalter Bahnhof steht ein Triebwerk. Es wartet dort seit Jahren auf Anschluss.', text: 'Ein Triebwerk, fast neu. Der Zettel daran sagt: „Zug fällt heute aus.“' },
  { id: 'tank', name: 'Treibstofftank', use: 'Fasst genug für einen Flug.', how: { jobs: 3 }, hint: 'Den Tank gibt es gegen Fleiß: Erledige Aufträge in der Stadt.', text: 'Der Tank ist da. Gefüllt wird er mit heißer Luft aus drei Ausschüssen.' },
  { id: 'booster', name: 'Hilfsraketen', use: 'Schieben mit, bis die Luft dünn wird.', how: { street: 4 }, hint: 'Die Hilfsraketen bewacht niemand freiwillig. Setz Dich auf der Straße durch.', text: 'Vier Hilfsraketen. Für jeden Koalitionspartner eine, und eine in Reserve.' },
  { id: 'steuerung', name: 'Steuerdüsen', model: 'box', use: 'Damit lenkst Du im All.', how: { find: [-1657.5, 2023], price: 120 }, hint: 'Am Nollendorfplatz verkauft jemand Steuerdüsen aus dem Koffer. Mit Quittung.', text: 'Gekauft. Sie lenken nach links, nach rechts und in die Mitte.' },
  { id: 'strom', name: 'Stromspeicher', use: 'Hält Licht, Luft und Funk am Leben.', how: { lights: 3 }, hint: 'Strom bekommt, wer der Stadt Licht gibt: Repariere dunkle Stellen.', text: 'Der Speicher ist voll. Der Strom ist zu hundert Prozent ausgleichsgebucht.' },
  { id: 'computer', name: 'Bordcomputer', model: 'panel', use: 'Findet den Weg, auch ohne Karte.', how: { find: [2119, -235] }, hint: 'Am Fernsehturm hat jemand einen Bordcomputer abgestellt. Er sendet noch.', text: 'Der Bordcomputer läuft. Das letzte Update ist aus einer anderen Legislaturperiode.' },
  { id: 'funk', name: 'Funkanlage', model: 'dish', use: 'Verbindet Dich mit dem Kontrollzentrum.', how: { find: [2452, 1983] }, hint: 'Am Oranienplatz steht eine Funkschüssel. Sie empfängt alles, nur keine Zuständigkeit.', text: 'Die Funkanlage steht. Erste Nachricht: „Ihr Anruf ist uns wichtig.“' },
  { id: 'kapsel', name: 'Cockpit', model: 'capsule', use: 'Dein Platz an der Spitze, mit Fenster.', how: { find: [1445.6, 315.5], price: 250 }, hint: 'Auf dem Schloßplatz steht ein Cockpit zum Verkauf. Nur ein Vorbesitzer, der kam nie los.', text: 'Gekauft. Beinfreiheit wie im Nahverkehr, Aussicht deutlich besser.' },
  { id: 'schild', name: 'Hitzeschild', use: 'Hält Dich kühl, wenn die Luft glüht.', how: { arena: 1 }, hint: 'Den Hitzeschild gibt es als Preis: Gewinne einen Kampf in einer Arena.', text: 'Der Hitzeschild hält alles aus, sogar eine Talkshow.' },
];
/** What whoever flies has to have. */
export const KIT: readonly Part[] = [
  { id: 'anzug', name: 'Raumanzug', model: 'suit', use: 'Ohne ihn steigt hier niemand ein.', how: { find: [-1860, 560] }, hint: 'Nahe der Siegessäule hängt ein Raumanzug. Die Größe passt, wenn Du die Luft anhältst.', text: 'Der Raumanzug sitzt. Reinigung nur mit Genehmigung.' },
  { id: 'helm', name: 'Helm', model: 'helmet', use: 'Hält die Luft drin und die Meinung draußen.', how: { find: [840, 690] }, hint: 'Der Helm liegt am Gendarmenmarkt.', text: 'Helm gefunden. Von innen sieht jede Debatte gleich viel leiser aus.' },
  { id: 'sauerstoff', name: 'Sauerstoff', model: 'oxygen', use: 'Reicht hin und zurück.', how: { find: [-1000, 260] }, hint: 'Frische Luft gibt es im Tiergarten, abgefüllt in Flaschen.', text: 'Sauerstoff für eine Reise. Oder für zwei Minuten Haushaltsdebatte.' },
];
export const ALL: readonly Part[] = [...PARTS, ...KIT];
/** Up to which height of its file the rocket stands with that many parts in it; the tanks at its sides come with the part `SIDES` counts to. */
export const GROWN = [0, 1.3, 3.4, 14, 14, 16.7, 19, 22, 25.3, 30.5, 34] as const;
export const SIDES = PARTS.findIndex((p) => p.id === 'booster') + 1;
/** Credits for a full tank, and how much of it a job brings that is done for the city. */
export const FUEL = { price: 40, job: 25 } as const;

/** What somebody has of it. `got`: picked up; `built`: how many of PARTS are in; `lights`: places repaired; `suited`: they wear the suit now; `fuel`: percent; `checked`: every system was tested since the last flight; `aloft`: where they are flying right now; `been`: where they have landed. */
export interface Rocket { begun: boolean; got: readonly string[]; built: number; jobs: number; street: number; arena: number; lights: number; suited: boolean; fuel: number; checked: boolean; aloft: End | null; starts: number; been: readonly End[]; flights: number }
export const FRESH: Rocket = { begun: false, got: [], built: 0, jobs: 0, street: 0, arena: 0, lights: 0, suited: false, fuel: 0, checked: false, aloft: null, starts: 0, been: [], flights: 0 };
/** How much of it is done, and how much it takes. */
export function share(r: Rocket, { id, how }: Part): readonly [now: number, all: number] {
  if ('find' in how) return [r.got.includes(id) ? 1 : 0, 1];
  const [now, all] = 'jobs' in how ? [r.jobs, how.jobs] : 'street' in how ? [r.street, how.street] : 'lights' in how ? [r.lights, how.lights] : [r.arena, how.arena]; return [Math.min(now, all), all];
}
export const has = (r: Rocket, p: Part): boolean => { const [now, all] = share(r, p); return r.begun && now >= all; };
/** What the desk offers next. Parts go in from below, so one that is already there may have to wait. */
export type Step = { do: 'begin' | 'fuel' | 'check' | 'suit' | 'fly' } | { do: 'build' | 'seek'; part: Part };
export function next(r: Rocket): Step {
  if (!r.begun) return { do: 'begin' };
  const part = PARTS[r.built];
  if (part) return { do: has(r, part) ? 'build' : 'seek', part };
  const lacks = KIT.find((p) => !has(r, p)); if (lacks) return { do: 'seek', part: lacks };
  return { do: r.fuel < 100 ? 'fuel' : !r.checked ? 'check' : r.suited ? 'fly' : 'suit' };
}
/** Takes off: that empties the tank, and afterwards everything has to be tested again. Null when it must not. */
export const depart = (r: Rocket, to: End): Partial<Rocket> | null => (next(r).do === 'fly' ? { aloft: to, starts: r.starts + 1, flights: r.flights + 1, fuel: 0, checked: false } : null);
const visited = (r: Rocket, e: End): End[] => [...r.been.filter((b) => b !== e), e];
/** Lands over there. */
export const arrive = (r: Rocket, to: End): Partial<Rocket> => ({ aloft: null, been: visited(r, to) });
/** Comes back from there. */
export const comeHome = (r: Rocket, from: End): Partial<Rocket> => ({ aloft: null, been: visited(r, from), flights: r.flights + 1, checked: false });
/** Never got there, because nobody answered or the game was closed on the way: nothing is lost. */
export const turnBack = (): Partial<Rocket> => ({ aloft: null, fuel: 100, checked: true });
/** Percent: a flight wears it down, a test of all systems puts it right. */
export const condition = (r: Rocket): number => (!r.built ? 0 : r.checked || !r.flights ? 100 : 65);

/** The way from the first look at the site to a line that runs, in order. All of it follows from what somebody has. */
export const MISSIONS: readonly { name: string; text: string; done(r: Rocket): boolean }[] = [
  { name: 'Ein Raumhafen für Berlin', text: 'Übernimm die Baustelle am Startpult.', done: (r) => r.begun },
  { name: 'Das erste Bauteil', text: 'Finde die Landebeine und bau sie ein.', done: (r) => r.built > 0 },
  { name: 'Schub von unten', text: 'Triebwerk, Tank und Hilfsraketen einbauen.', done: (r) => r.built >= 4 },
  { name: 'Das Kontrollzentrum geht ans Netz', text: 'Mit Strom, Bordcomputer und Funk gehen dort die Bildschirme an.', done: (r) => r.built >= 8 },
  { name: 'Der Raumanzug', text: 'Such Anzug, Helm und Sauerstoff zusammen.', done: (r) => KIT.every((p) => has(r, p)) },
  { name: 'Die Rakete ist fertig', text: 'Bau alle zehn Teile ein.', done: (r) => r.built >= PARTS.length },
  { name: 'Volltanken', text: 'An der Zapfsäule für Credits, oder Du erledigst Aufträge.', done: (r) => r.fuel >= 100 || r.starts > 0 },
  { name: 'Die Freigabe', text: 'Prüfe im Kontrollzentrum alle sechs Systeme.', done: (r) => (r.checked && r.built >= PARTS.length) || r.starts > 0 },
  { name: 'Der erste Start', text: 'Raumanzug anziehen, Ziel wählen, abheben.', done: (r) => r.starts > 0 },
  { name: 'Linienbetrieb', text: 'Besuche beide Ziele: die Lobby-Insel und Litauen.', done: (r) => (Object.keys(ENDS) as End[]).every((e) => r.been.includes(e)) },
];
/** What lies in the street for somebody and has not been picked up. */
export const lying = (r: Rocket): readonly (Part & { how: { find: readonly [number, number] } })[] => (r.begun ? ALL.filter((p): p is Part & { how: { find: readonly [number, number] } } => 'find' in p.how && !r.got.includes(p.id)) : []);

/** Corners, underside and top, around the axis and above the ground of the city: what somebody can stand on or run into. */
export function blocks(): { corners: [number, number][]; base: number; top: number }[] {
  const ring = (r: number): [number, number][] => Array.from({ length: 28 }, (_, i) => [PAD.aside + r * Math.cos((i / 28) * Math.PI * 2), r * Math.sin((i / 28) * Math.PI * 2)]), T = TOWER, [w, e, h] = T.shaft;
  const box = (a: number, b: number, c: number, d: number): [number, number][] => [[a, c], [b, c], [b, d], [a, d]];
  return [
    ...portBlocks(),
    ...Array.from({ length: PAD.steps }, (_, k) => ({ corners: ring(PAD.r + k * PAD.tread), base: -2, top: PAD.top - k * PAD.rise })),
    { corners: box(T.west, T.east, -T.half, T.half), base: -2, top: PAD.top + T.deck }, { corners: box(w, e, -h, h), base: -2, top: PAD.top + T.high },
    { corners: box(DESK.x - AXIS.x - 0.65, DESK.x - AXIS.x + 0.65, DESK.z - AXIS.z - 1, DESK.z - AXIS.z - 0.45), base: -2, top: PAD.top + 1.3 },
  ];
}
