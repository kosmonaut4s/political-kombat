import type { Solid } from '../core/chunk';
import { STEPS } from './ladder';

/**
 * Appointments before Bellevue Palace. Whoever rises to the next of STEPS finds a certificate there: the higher the office, the larger the certificate and the smaller the task that is written on it.
 * The stamp is pressed by the white horse of bureaucracy. Offices and tasks are made up, and no real person appears.
 */
/** For each of STEPS: what is to be done there, and what is said at the appointment. Nobody is appointed for the first. */
export const OFFICES: readonly { task: string; says: string }[] = [
  { task: 'Komm erst mal an.', says: '' },
  { task: 'Rette Berlin.', says: 'Dein erstes Amt! Den Händedruck ersetzt der Amtsschimmel, der ist neutral und hat immer Zeit. Deine Aufgabe im Praktikum: Rette Berlin. Bis Freitag.' },
  { task: 'Rette einen Bezirk.', says: 'Befördert! In der Sachbearbeitung bekommst Du einen eigenen Stempel. Also fast, gedrückt wird er vom Amtsschimmel. Deine Aufgabe: Rette einen Bezirk. Der Reihe nach.' },
  { task: 'Rette eine Straße.', says: 'Ein ganzes Referat! Es ist zuständig, nur nie für das, was gerade gefragt wird. Deine Aufgabe: Rette eine Straße. Eine kurze reicht.' },
  { task: 'Rette die Sitzung.', says: 'Willkommen im Ausschuss! Hier wird gründlich beraten, was gestern schon beschlossen war. Deine Aufgabe: Rette die Sitzung. Es fehlen Kekse.' },
  { task: 'Sei dafür.', says: 'Jetzt hast Du eine Fraktion und eine eigene Meinung. Sie liegt als Kopie bei. Deine Aufgabe: Sei dafür. Wofür, wird nachgereicht.' },
  { task: 'Halte die Mappe.', says: 'Das Staatssekretariat! Ab heute trägst Du Verantwortung, und zwar von Raum zu Raum. Deine Aufgabe: Halte die Mappe.' },
  { task: 'Unterschreibe hier.', says: 'Ein ganzes Ministerium! Tausende wissen dort genau, was zu tun ist. Jemand muss nur noch unterschreiben. Deine Aufgabe: Unterschreibe hier.' },
  { task: 'Sitz aufrecht.', says: 'Das Kabinett! Ab jetzt wird gefilmt, wie Du einen Raum betrittst und wieder verlässt. Deine Aufgabe: Sitz aufrecht.' },
  { task: 'Lächle.', says: 'Die Kandidatur! Du bist jetzt für alles und gegen den Rest. Dein Gesicht hängt bald an jeder Laterne. Deine Aufgabe: Lächle.' },
  { task: 'Nicke.', says: 'Das Kanzleramt! Höher geht es nicht, nur später. Die Urkunde ist inzwischen größer als die Tür. Deine Aufgabe: Nicke.' },
  { task: 'Bitte nichts anfassen.', says: 'Jetzt bist Du eine Berliner Legende! Ein Büro gibt es dafür nicht, nur einen Platz im Geschichtsbuch. Deine Aufgabe: Bitte nichts anfassen.' },
];
/** Metres from the lower to the upper edge of the frame; and how high the letters of the task are, in dots of a certificate of 1306. */
export const SIZES: readonly number[] = [1.6, 1.3, 1.8, 2.4, 3.1, 4, 5, 6.2, 7.6, 9.2, 11.5, 14], LETTERS: readonly number[] = [60, 104, 84, 68, 54, 43, 34, 27, 22, 18, 15, 12];

/** The certificate. Its paper is counted in dots: how large it is, where the stamp goes, and where the task is written. In the file of the frame, in metres: the paper in its opening, and the whole frame. */
export const SHEET = { w: 1024, h: 1306, seal: { x: 512, y: 1012, r: 232 }, line: 612 } as const, PAPER = { w: 0.392, h: 0.5, y: -0.004, z: 0.013 } as const, FRAME = 0.771;
/** Parts of the height of the frame: dots of the paper, and a line of it above the middle. */
const part = (dots: number): number => ((dots / SHEET.h) * PAPER.h) / FRAME, above = (line: number): number => PAPER.y / FRAME + part(SHEET.h / 2 - line);
export const STAMPED = { y: above(SHEET.seal.y), r: part(SHEET.seal.r) } as const;
/** Metres: how high above the middle of the certificate the task is written, about how wide it is, and how far below the line before it. */
export const taskOf = (n: number): { y: number; wide: number; gap: number } => ({ gap: part(88) * SIZES[n], y: above(SHEET.line) * SIZES[n], wide: part(Math.min(SHEET.w * 0.8, LETTERS[n] * 0.5 * OFFICES[n].task.length)) * SIZES[n] });

/** What is kept in the save when somebody was appointed. */
export const officeId = (n: number): string => `amt-${n}`;
export const OFFICE_IDS: readonly string[] = STEPS.slice(1).map((_, i) => officeId(i + 1));
/** The certificate that stands at the palace for somebody who has come as far as `step`: for which office, and whether it still waits for its stamp. Whoever has missed some is only appointed for the highest. */
export function deedOf(step: number, films: readonly string[]): { n: number; due: boolean } { const had = OFFICE_IDS.findLastIndex((id) => films.includes(id)) + 1; return { n: Math.max(step, had), due: step > had }; }
/** With that appointment all below it are done as well. */
export const upTo = (n: number): string[] => OFFICE_IDS.slice(0, n) as string[];

/** The middle of the place on the lawn: whoever looks at the certificate stands towards +`ahead`, which is where the street is, and has the palace behind it. */
export const LAWN = { x: -1720.3, z: 147.3, yaw: -1.92 + Math.PI } as const;
export const lawnAt = (side: number, ahead: number): { x: number; z: number } => { const c = Math.cos(LAWN.yaw), s = Math.sin(LAWN.yaw); return { x: LAWN.x + side * c + ahead * s, z: LAWN.z - side * s + ahead * c }; };
/** Where the candleholders stand in pairs, the first ones at the street; and the stamp, as long as nobody is appointed. */
export const PAIRS = [21.5, 16, 10.5, 5] as const, ASIDE = 7.4, HORSE = { side: -11.2, ahead: 1.2, turn: 1.05, high: 4.4 } as const;
/** How high the middle of a certificate floats while it is looked at, and while it is stamped; and where somebody stands before it. */
export const hangs = (size: number): number => size / 2 + 1.1, lies = (size: number): number => 1 + size * 0.12, front = (size: number): number => size / 2 + 1.7;
/** How large the writing over it is, times 11 by 2.3 m; and how high its middle and its upper edge are. */
export const titled = (size: number): { size: number; y: number; top: number } => { const s = Math.min(1.35, Math.max(0.55, 0.42 + size * 0.075)), foot = hangs(size) + size / 2 + 0.5; return { size: s, y: foot + 1.25 * s, top: foot + 2.5 * s }; };
/** How near somebody has to be. */
export const isNear = (x: number, z: number, n: number): boolean => Math.hypot(LAWN.x - x, LAWN.z - z) < front(SIZES[n]) + 4.5;

const ring = (side: number, ahead: number, r: number, n = 8): number[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, p = lawnAt(side + Math.cos(a) * r, ahead + Math.sin(a) * r); return [p.x, p.z]; }).flat();
/** Nobody walks through a candleholder, the horse or the certificate, and passers-by leave all of it alone. `floor`: of the ground at a place. */
export const blocks = (n: number, floor: (side: number, ahead: number) => number): Solid[] => {
  const w = SIZES[n] * 0.43, post = (side: number, ahead: number, r: number, high: number): Solid => { const y = floor(side, ahead); return { ring: ring(side, ahead, r), base: y - 0.6, top: y + high, thin: true }; }, y = floor(0, 0);
  return [...PAIRS.flatMap((z) => [-ASIDE, ASIDE].map((x) => post(x, z, 0.72, 5.5))), post(HORSE.side, HORSE.ahead, 1.25, HORSE.high), { ring: [[-w, -0.25], [w, -0.25], [w, 0.3], [-w, 0.3]].flatMap(([u, v]) => { const p = lawnAt(u, v); return [p.x, p.z]; }), base: y - 0.6, top: y + hangs(SIZES[n]) + SIZES[n] / 2, thin: true }];
};
export const AROUND = (y: number): Solid[] => [{ ring: ring(0, 10, 17, 14), base: y - 2, top: y + 3 }];
