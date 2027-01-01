import { ARENAS } from '../city/arenas';
import { BOARDS, GATE, REICHSTAG } from '../city/places';
import { ROOF_TEXT, ROOFS } from '../city/roofs';
import type { Kind } from '../guide/fests';
import { AXIS } from '../rocket/plan';
import { STATIONS } from '../under/net';

/** What can be shown on the maps, and hidden again. The first eight are signs of their own, see `Mark`. */
export const LAYERS = ['places', 'still', 'arenas', 'roofs', 'stations', 'tasks', 'files', 'secrets', 'rivals', 'beaten', 'life', 'fest', 'locked', 'names', 'fellows', 'robots', 'news'] as const;
export type Layer = (typeof LAYERS)[number];
export const LAYER_NAMES: Readonly<Record<Layer, string>> = {
  places: 'Berühmte Orte', still: 'Orte der Stille', arenas: 'Arenen', roofs: 'Dachpartys', stations: 'U-Bahn', tasks: 'Aufträge', files: 'Geheimakten', secrets: 'Geheimnisse', rivals: 'Gegner', beaten: 'Besiegte Gegner',
  life: 'Stadtaufbau', fest: 'Stadtereignis', locked: 'Noch Verschlossenes', names: 'Straßennamen', fellows: 'Mitspieler (Minikarte)', robots: 'Roboter (Minikarte)', news: 'Neu in Berlin',
};
/** A famous place on the maps. `calm`: a memorial, which gets no neon, no glow and nothing that moves. */
export interface Mark { id: string; layer: Layer; x: number; z: number; title: string; text: string; /** drawn in a square of 24 */ icon: string; calm: boolean; /** what is special in an arena; only arenas have it */ rule?: string; /** a party on a roof */ roof?: boolean; /** stairs to a station of the underground */ rail?: boolean }

/** The way somebody looks: a point upwards, in a square of 24. */
export const ARROW = 'M12 1.5 L20 21 L12 16.6 L4 21 Z';
/** Something that is not open yet. */
export const LOCK = 'M6.800 10V7.800a5.200 5.200 0 0 1 10.400 0V10H19v11H5V10z M9.200 10h5.600V7.800a2.800 2.800 0 0 0-5.600 0z';
const PILLARS = 'M4 11h2.3v8.4H4z M8.6 11h2.3v8.4H8.6z M13.1 11h2.3v8.4h-2.3z M17.7 11H20v8.4h-2.3z M3 20.4h18V22H3z';
/** Its sign, and where the middle of the place itself is: a board stands where there was room for it. */
const OWN: Readonly<Partial<Record<string, { icon: string; x?: number; z?: number }>>> = {
  gate: { x: GATE.x, z: GATE.z, icon: `M3 6.4h18V10H3z M8.4 5.4L12 1.8l3.6 3.6z ${PILLARS}` },
  reichstag: { x: REICHSTAG.x, z: REICHSTAG.z, icon: `M7.6 7.4a4.4 4.4 0 0 1 8.8 0z M3 8.4h18V10H3z ${PILLARS}` },
  kanzleramt: { x: -652, z: -138, icon: 'M4 3.5h16V20H4z M12 7a4.8 4.8 0 1 0 0 9.6A4.8 4.8 0 0 0 12 7z' },
  potsdamer: { icon: 'M3.6 21V10l4.6-3v14z M9.8 21V2.6h4.6V21z M16 21V6.4l4.4 3V21z' },
  friedrichstrasse: { x: 660, z: -100, icon: 'M6 3.4h12v12.200H6z M8 5.600h8v4.800H8z M8.600 17h1.800L8 21H5.800z M13.600 17h1.800l2.800 4H16z' },
  gendarmenmarkt: { x: 868, z: 622, icon: `M12 1.8l9 5.400H3z M3 8.4h18V10H3z ${PILLARS}` },
  museumsinsel: { x: 1356, z: -20, icon: `M3 7.400h18V10H3z ${PILLARS}` },
  bebelplatz: { x: 1020, z: 300, icon: 'M4 5h16v2H4z M4 11h16v2H4z M4 17h16v2H4z M4 5h1.6v14H4z M18.4 5H20v14h-1.6z' },
  wache: { x: 1132, z: 147, icon: 'M3.4 9.4L12 5l8.6 4.4V21H15v-7H9v7H3.4z' },
  fernsehturm: { x: 2081, z: -156, icon: 'M11.200 1.6h1.600V8.200a3.300 3.300 0 0 1 .7 6.200L14.600 22H9.400l1.100-7.600a3.300 3.300 0 0 1 .7-6.200z' },
  rathaus: { x: 2016, z: 125, icon: 'M9.600 21V2.600h4.800V21z M3 9.400h5.400V21H3z M15.600 9.400H21V21h-5.400z' },
  alexanderplatz: { icon: 'M12 2.400a9.600 9.600 0 1 0 0 19.200a9.600 9.600 0 0 0 0-19.200z M11 6h2v5.600l4 2.400-1 1.700-5-3z' },
  checkpoint: { icon: 'M3 4h2.400v17H3z M6.400 8.600h5v3.600h-5z M11.400 8.600h4.800v3.600h-4.800z M16.200 8.600H21v3.600h-4.800z' },
  topographie: { x: 331, z: 1386, icon: 'M3 6h18v2.400H3z M3 11h18v2.400H3z M3 16h18v2.400H3z' },
  anhalter: { x: 187, z: 1652, icon: 'M3 4h18v3H3z M4 8h3v13H4z M10.500 8h3v13h-3z M17 8h3v13h-3z' },
  'juedisches-museum': { x: 1070, z: 1915, icon: 'M3 6l5-3 3 6 5-4 5 7-4 9-3-1 3-7-2-3-5 4-3-6-1 1z' },
  'hallesches-tor': { icon: 'M3 9.400h18v2.800H3z M5.400 3.600h13.200v4.800H5.400z M5 12.800h2.200V21H5z M16.800 12.800H19V21h-2.200z' },
  oranienplatz: { icon: 'M12 2.400a6 6 0 0 1 1.300 11.900V21h-2.600v-6.700A6 6 0 0 1 12 2.400z' },
  hauptbahnhof: { x: -620, z: -683, icon: 'M4 17.4h16v2.200H4z M4 15.600a8 8 0 0 1 16 0h-2.200a5.800 5.800 0 0 0-11.600 0z M7 21l1.600-1.400h6.800L17 21z M10.900 9.600h2.200v6h-2.200z' },
  siegessaeule: { x: -1959.7, z: 454.8, icon: 'M10.600 8h2.800v8h-2.800z M8 16.600h8v2.200H8z M5.600 19.400h12.800V22H5.600z M12 1.600l1.200 2.200 4-1.400-3.200 4.200h-4L6.800 2.400l4 1.400z' },
  bellevue: { x: -1755, z: 128, icon: 'M3 11h18v10H3z M8.400 10.200L12 6.200l3.600 4z M11.400 2h1.200v4h-1.200z M12.600 2h4v2.200h-4z' },
  hkw: { x: -950, z: -6, icon: 'M2.400 12.600C6 6.200 18 6.200 21.600 12.600 18 10.400 6 10.400 2.400 12.600z M6 13.600h12v2.200H6z M4 17h16v2.200H4z' },
  volksbuehne: { x: 2266, z: -846, icon: 'M3 9.400L12 4.400l9 5v2H3z M4 12.400h2.200V20H4z M8.200 12.400h2.200V20H8.200z M13.600 12.400h2.200V20h-2.200z M17.800 12.400H20V20h-2.200z M3 20.600h18V22H3z' },
  charite: { x: 78, z: -846, icon: 'M9.600 3h4.800v6.600H21v4.800h-6.600V21H9.600v-6.600H3V9.600h6.600z' },
  'hackesche-hoefe': { x: 1590, z: -590, icon: 'M3 4h18v17h-3V7H6v14H3z M8 9h8v12h-2.200v-9.800h-3.600V21H8z' },
  synagoge: { x: 1059, z: -634, icon: 'M12 1.600a6 6 0 0 1 5 8.400H7a6 6 0 0 1 5-8.400z M5 11h14v10H5z' },
  'grosse-hamburger': { x: 1455, z: -580, icon: 'M5 21V9a3.500 3.500 0 0 1 7 0v12z M13.600 21v-8a2.800 2.800 0 0 1 5.600 0v8z' },
  widerstand: { x: -1120, z: 1230, icon: 'M3 5h18v3H3z M3 8h3v13H3z M18 8h3v13h-3z M10.800 11h2.400v10h-2.400z' },
  memorial: { x: -17, z: 562, icon: 'M3.6 10h4.6v10H3.6z M9.8 6h4.4v14H9.8z M15.8 12h4.6v8h-4.6z' },
};
export const MARKS: readonly Mark[] = BOARDS.map(({ id, x, z, title, text, calm }) => { const own = OWN[id]; return { id, layer: calm ? 'still' : 'places', x: own?.x ?? x, z: own?.z ?? z, title, text, calm: !!calm, icon: own?.icon ?? 'M12 2.6l7.4 9.4-7.4 9.4L4.6 12z' }; });
/** The fight arenas on both maps. They are no famous places: nobody rates them, and nothing is said about them in the street. */
export const ARENA_MARKS: readonly Mark[] = ARENAS.map(({ id, x, z, title, ruleName, ruleText }) => ({ id: `arena-${id}`, layer: 'arenas', x, z, title, text: ruleText, rule: ruleName, calm: false, icon: 'M3 8.200a9 4 0 0 1 18 0v7.600a9 4 0 0 1-18 0z M5.400 8.400a6.600 2.400 0 0 0 13.200 0 6.600 2.400 0 0 0-13.200 0z M7 1.600h1.600v4H7z M15.400 1.600H17v4h-1.600z' }));
/** The parties on the roofs, where the lift is. A ball of mirrors over a roof. */
export const ROOF_MARKS: readonly Mark[] = ROOFS.map(({ id, title, foot }) => ({ id: `dach-${id}`, layer: 'roofs', ...foot, title, text: ROOF_TEXT, roof: true, calm: false, icon: 'M11.300 1.400h1.400v3.100a5.600 5.600 0 1 1-1.400 0z M2.600 18h18.800v2H19v2.400h-2V20H7v2.400H5V20H2.600z' }));
/** The space port. It is open to everybody, and no famous place that could be rated. */
export const ROCKET_MARK: Mark = { id: 'raumhafen', layer: 'places', ...AXIS, title: 'Raumhafen Berlin-Mitte', text: 'Von hier fliegst Du in die Pixelwelt: zur Lobby-Insel oder nach Litauen. Vorher baust Du die Rakete und suchst einen Raumanzug.', calm: false, icon: 'M12 1.500c2.800 2.200 4 5.300 4 8.500v5H8v-5c0-3.200 1.200-6.300 4-8.500z M6.800 11v8.500L3.600 21v-5.500z M17.200 11v8.500l3.200 1.500v-5.500z M10 16.200h4L12 22.500z' };
/** The stairs to the underground, where they are in the street. */
export const STATION_MARKS: readonly Mark[] = STATIONS.map(({ id, name, text, door: [x, z] }) => ({ id: `bahn-${id}`, layer: 'stations', x, z, title: `U ${name}`, text, rail: true, calm: false, icon: 'M4 2.500h5v11a3 3 0 0 0 6 0v-11h5v11a8 8 0 0 1-16 0z' }));
/** What the city does for everybody, in the same square of 24 as the other signs: the golden piggy bank, its slot is a hole, the briefcase with the files, the head of the bear, a ballot box, and a bar of gold over a hole. */
export const FEST_ICONS: Record<Kind, string> = {
  pig: 'M19.5 9.500c0-.6.4-1.300 1-1.700l-.5-1.300c-1.300 0-2.200.4-2.900 1C15.800 6.600 14 6 12 6c-.9 0-1.700.1-2.500.3A3 3 0 1 0 5.800 8.300 6.400 6.400 0 0 0 3.500 11H2v4h2c.4.8 1 1.500 1.800 2.100V20h3v-1.500c1 .3 2.100.5 3.200.5s2.200-.2 3.200-.5V20h3v-2.900c1.700-1.200 2.800-3 2.800-5.100 0-.9-.2-1.700-.5-2.500zM8 11.500A1 1 0 1 1 8 9.500a1 1 0 0 1 0 2zm6-2.500h-4V7.700h4z',
  files: 'M8.500 6.500V3.500h7v3H21.500v14h-19v-14zM10.300 6.500h3.400V5.300h-3.400zM4.300 12.200v1.500h5.700v1.800h4v-1.800h5.700v-1.500z',
  bear: 'M5.600 2.600a3.600 3.600 0 0 1 3.300 2.200 9.600 9.600 0 0 1 6.200 0A3.600 3.600 0 1 1 19.700 9.300c.8 1.200 1.300 2.700 1.300 4.200 0 4.600-4 8-9 8s-9-3.400-9-8c0-1.500.5-3 1.300-4.200A3.600 3.600 0 0 1 5.600 2.600z M8.300 10.200a1.400 1.400 0 1 0 0 2.800 1.400 1.400 0 0 0 0-2.800z M15.700 10.200a1.400 1.400 0 1 0 0 2.800 1.400 1.400 0 0 0 0-2.800z M12 13.800c-2 0-3.500 1.200-3.500 2.700s1.500 2.700 3.500 2.700 3.500-1.200 3.500-2.700-1.500-2.700-3.500-2.700z M10.700 15h2.600L12 16.700z',
  hole: 'M8.200 2h7.600l2.200 5.600H6z M12 10.800c5.800 0 10.300 2.300 10.300 5.500S17.800 22 12 22 1.700 19.500 1.700 16.300 6.200 10.800 12 10.800z M12 13c-4.200 0-7.300 1.400-7.300 3.200S7.800 19.400 12 19.400s7.300-1.400 7.300-3.200S16.200 13 12 13z',
  vote: 'M7.500 1.500h9v7h-9zM9.500 3.500v1.200h5V3.500zM9.500 6v1.200h5V6zM2.500 10h4v1.600h11V10h4v12h-19zM10.700 19.700l5.700-5.700-1.400-1.400-4.300 4.300-1.900-1.900-1.400 1.400z',
};
