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
  memorial: { x: -17, z: 562, icon: 'M3.6 10h4.6v10H3.6z M9.8 6h4.4v14H9.8z M15.8 12h4.6v8h-4.6z' },
};
export const MARKS: readonly Mark[] = BOARDS.map(({ id, x, z, title, text }) => { const own = OWN[id]; return { id, x: own?.x ?? x, z: own?.z ?? z, title, text, calm: id === 'memorial', icon: own?.icon ?? 'M12 2.6l7.4 9.4-7.4 9.4L4.6 12z' }; });
