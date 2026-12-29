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
  memorial: { x: -17, z: 562, icon: 'M3.6 10h4.6v10H3.6z M9.8 6h4.4v14H9.8z M15.8 12h4.6v8h-4.6z' },
};
export const MARKS: readonly Mark[] = BOARDS.map(({ id, x, z, title, text, calm }) => { const own = OWN[id]; return { id, x: own?.x ?? x, z: own?.z ?? z, title, text, calm: !!calm, icon: own?.icon ?? 'M12 2.6l7.4 9.4-7.4 9.4L4.6 12z' }; });
