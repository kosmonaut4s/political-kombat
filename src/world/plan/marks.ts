import { BOARDS, GATE, REICHSTAG } from '../city/places';

/** A famous place on the maps. `calm`: a memorial, which gets no neon, no glow and nothing that moves. */
export interface Mark { id: string; x: number; z: number; title: string; text: string; /** drawn in a square of 24 */ icon: string; calm: boolean }

/** The way somebody looks: a point upwards, in a square of 24. */
export const ARROW = 'M12 1.5 L20 21 L12 16.6 L4 21 Z';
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
  memorial: { x: -17, z: 562, icon: 'M3.6 10h4.6v10H3.6z M9.8 6h4.4v14H9.8z M15.8 12h4.6v8h-4.6z' },
};
export const MARKS: readonly Mark[] = BOARDS.map(({ id, x, z, title, text, calm }) => { const own = OWN[id]; return { id, x: own?.x ?? x, z: own?.z ?? z, title, text, calm: !!calm, icon: own?.icon ?? 'M12 2.6l7.4 9.4-7.4 9.4L4.6 12z' }; });
