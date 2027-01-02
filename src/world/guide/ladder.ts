import { ARENAS } from '../city/arenas';
import { ROOFS } from '../city/roofs';
import { RIVALS } from '../fight/rivalList';
import { PORTS } from './dronePorts';
import { DRONE_ICON } from './droneTexts';
import { ARENA_MARKS, type Layer, type Mark, MARKS, ROCKET_MARK, ROOF_MARKS, STATION_MARKS } from '../plan/marks';
import { EGGS } from './eggs';
import { FILES } from './guide';
import { placeAt as atDesk, TAKEN as HIRED } from './hours';
import { JOB_KINDS, type JobKind, JOBS } from './jobs';
import { placeAt, TAKEN } from './speech';

/** Where each kind of job can be had at any time: on the pavement, away from everything else that has a button. tests/unit/ladder.test.ts holds them against the city. */
export const DESKS: Readonly<Record<JobKind, { x: number; z: number }>> = {
  parcel: { x: 35, z: 319 }, race: { x: -300, z: 112 }, sign: { x: -159, z: 1072.5 }, lost: { x: 642.5, z: -1.5 }, photo: { x: 1294.5, z: 121.5 },
  rally: { x: 597.5, z: 898.5 }, taxi: { x: -590, z: -535 }, drift: { x: -1948, z: 511 }, drone: { x: 865, z: 2294 }, clues: { x: 1634, z: -501.5 }, deal: { x: -568, z: -141 }, speech: placeAt(TAKEN.side, TAKEN.ahead), hours: atDesk(HIRED.side, HIRED.ahead),
};
const CLIP = 'M5 4h4V2h6v2h4v18H5z M8 9v1.800h8V9z M8 13v1.800h8V13z M8 17v1.800h5V17z', FOLDER = 'M3 5h6.500l2 2.500H21V19.500H3z M7 11.500v1.800h10v-1.800z', QUERY = 'M7.600 8.600a4.400 4.400 0 1 1 6.200 4c-.4.2-.6.500-.6 1v1.200h-2.400v-1.300c0-1.500.9-2.500 2.100-3A2 2 0 1 0 10 8.600z M10.800 16.800h2.400v2.600h-2.400z';
export const TASK_MARKS: readonly Mark[] = JOB_KINDS.map((kind) => ({ id: `auftrag-${kind}`, layer: 'tasks', ...DESKS[kind], title: JOBS[kind].name, text: JOBS[kind].say, calm: false, icon: CLIP }));

/** What somebody has done in the city, as it stands in the save. */
export interface Done { beaten: readonly string[]; arenas: Readonly<Record<string, { wins: number }>>; /** famous places and parties somebody has been to */ seen: readonly string[]; found: readonly string[]; /** kinds of jobs */ done: readonly string[] }
const count = (all: readonly { id: string }[], had: readonly string[]) => all.filter((e) => had.includes(e.id)).length, OPEN = MARKS.filter((m) => !m.calm);
/** Everything that counts, and how many of the hundred per cent it is worth. Nobody collects memorials. */
export const PARTS = [
  { layer: 'rivals', share: 30, all: RIVALS.length, n: (d: Done) => count(RIVALS, d.beaten) },
  { layer: 'arenas', share: 20, all: ARENAS.length * 5, n: (d: Done) => ARENAS.reduce((n, a) => n + Math.min(5, d.arenas[a.id]?.wins ?? 0), 0) },
  // three more came later: whoever had all of them keeps their hundred per cent, so three of them may be left out
  { layer: 'tasks', share: 15, all: JOB_KINDS.length - 3, n: (d: Done) => Math.min(JOB_KINDS.length - 3, d.done.length) },
  { layer: 'places', share: 15, all: OPEN.length, n: (d: Done) => count(OPEN, d.seen) },
  { layer: 'roofs', share: 5, all: ROOFS.length, n: (d: Done) => count(ROOF_MARKS, d.seen) },
  { layer: 'files', share: 7, all: FILES.length, n: (d: Done) => count(FILES, d.found) },
  { layer: 'secrets', share: 8, all: EGGS.length, n: (d: Done) => count(EGGS, d.found) },
] as const satisfies readonly { layer: Layer; share: number; all: number; n(d: Done): number }[];
export const percentOf = (d: Done): number => Math.floor(PARTS.reduce((s, p) => s + (p.share * p.n(d)) / p.all, 0) + 1e-6);

/** From how many per cent on somebody is what, and what opens for them with it. The memorials are always there. */
export const STEPS: readonly { at: number; name: string; opens: readonly string[] }[] = [
  { at: 0, name: 'Zugezogen', opens: ['gate', 'reichstag', 'kanzleramt', 'potsdamer', 'friedrichstrasse', 'alexanderplatz', 'arena-plenum', 'arena-sparpaket', 'dach-zwanglos', 'auftrag-parcel', 'auftrag-race', 'auftrag-sign', 'auftrag-deal', 'auftrag-speech', 'auftrag-hours'] },
  { at: 3, name: 'Praktikum', opens: ['gendarmenmarkt', 'auftrag-lost', 'dach-haushaltsloch'] },
  { at: 6, name: 'Sachbearbeitung', opens: ['museumsinsel', 'hkw', 'arena-aktenregen', 'auftrag-photo'] },
  { at: 10, name: 'Referat', opens: ['hauptbahnhof', 'arena-gleis-null', 'dach-hauptbahnhof', 'auftrag-taxi'] },
  { at: 14, name: 'Ausschuss', opens: ['fernsehturm', 'rathaus', 'arena-schwebezeit', 'dach-planwirtschaft'] },
  { at: 19, name: 'Fraktion', opens: ['checkpoint', 'arena-kolonnade', 'dach-aktenkeller', 'auftrag-rally'] },
  { at: 25, name: 'Staatssekretariat', opens: ['charite', 'dach-kernsanierung', 'akten'] },
  { at: 31, name: 'Ministerium', opens: ['siegessaeule', 'bellevue', 'arena-gegenwind', 'auftrag-drift'] },
  { at: 38, name: 'Kabinett', opens: ['hackesche-hoefe', 'volksbuehne', 'arena-rampenlicht', 'dach-ueberstunden', 'auftrag-clues'] },
  { at: 46, name: 'Kanzlerkandidatur', opens: ['hallesches-tor', 'oranienplatz', 'arena-umspannwerk', 'dach-zimmerlaut', 'dach-bauamt', 'auftrag-drone'] },
  { at: 55, name: 'Kanzleramt', opens: ['arena-ladepark', 'dach-vertagt', 'geheimnisse'] },
  { at: 100, name: 'Berliner Legende', opens: [] },
];
/** Not a place: with these the files, and later roughly the secrets, are on the map. */
export const RADARS: Readonly<Record<string, string>> = { akten: 'Alle Geheimakten', geheimnisse: 'Spuren aller Geheimnisse' };
const AT = new Map(STEPS.flatMap((s) => s.opens.map((id) => [id, s.at] as const)));
export const stepOf = (percent: number): number => STEPS.findLastIndex((s) => percent >= s.at);
/** Whoever has been there, has won there or has done it before keeps it. */
const had = (d: Done, id: string) => d.seen.includes(id) || !!d.arenas[id.replace('arena-', '')]?.wins || d.done.includes(id.replace('auftrag-', ''));
/** From how many per cent on it is open, as long as it is not. */
export const lockOf = (d: Done, percent: number, id: string): number | undefined => { const at = AT.get(id) ?? 0; return percent >= at || had(d, id) ? undefined : at; };

/** Where the drones land: no job that somebody has to do, but found with them. */
const PORT_MARKS: readonly Mark[] = PORTS.map(({ id, x, z }) => ({ id: `port-${id}`, layer: 'tasks', x, z, title: 'Drohnenport', text: 'Am Pult bestellst Du eine Drohne. Sie bringt Wahlgeschenke, diesmal wirklich.', calm: false, icon: DRONE_ICON }));

const LADDER = [...MARKS, ...ARENA_MARKS, ...ROOF_MARKS, ...TASK_MARKS];
export const TITLES: ReadonlyMap<string, string> = new Map([...LADDER.map((m) => [m.id, m.title] as const), ...Object.entries(RADARS)]);
/** A secret that has not been found yet is somewhere around here, so many metres at most to each side. */
const ROUGH = 20, about = (v: number) => Math.round(v / (2 * ROUGH)) * 2 * ROUGH;
/** What stands on the maps for somebody. `lock`: from how many per cent on it is open; `done`: there is nothing more to do there. */
export interface Sign { mark: Mark; lock?: number; done: boolean }
export function signsOf(d: Done, percent: number): Sign[] {
  const files = lockOf(d, percent, 'akten') === undefined, secrets = lockOf(d, percent, 'geheimnisse') === undefined;
  return [
    ...LADDER.map((mark): Sign => ({ mark, lock: lockOf(d, percent, mark.id), done: mark.rule ? d.arenas[mark.id.slice(6)]?.wins === 5 : d.seen.includes(mark.id) || d.done.includes(mark.id.replace('auftrag-', '')) })),
    // a way to get about, open for everybody
    ...STATION_MARKS.map((mark): Sign => ({ mark, done: false })), { mark: ROCKET_MARK, done: false },
    ...PORT_MARKS.map((mark): Sign => ({ mark, done: false })),
    // what has been found is gone from the street, and from the map
    ...(files ? FILES : []).filter((f) => !d.found.includes(f.id)).map(({ id, x, z }): Sign => ({ done: false, mark: { id: `akte-${id}`, layer: 'files', x, z, title: 'Geheimakte', text: 'Hier liegt eine Geheimakte. Sie leuchtet golden.', calm: false, icon: FOLDER } })),
    ...(secrets ? EGGS : []).filter((e) => !d.found.includes(e.id)).map(({ id, x, z, riddle }): Sign => ({ done: false, mark: { id: `geheim-${id}`, layer: 'secrets', x: about(x), z: about(z), title: 'Geheimnis in der Nähe', text: riddle, calm: false, icon: QUERY } })),
  ];
}
