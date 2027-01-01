import { type Solid } from '../core/chunk';

/**
 * The coalition talks before the Chancellery. Three people who belong to no party sit at three tables, and somebody runs between them with the treaty. Whoever signs is happier by one, and the next one round the
 * circle less happy by one, so nothing is ever won or lost in all. A chapter is done when all three are equally unhappy.
 */
type Three = readonly [number, number, number];
/** How happy somebody can be, and how happy everybody is in the end: as many arms of the chandelier are lit. */
export const MOST = 6, EVEN = 2;
export const MOODS: readonly string[] = ['Steht gleich auf', 'Beleidigt', 'Unzufrieden', 'Skeptisch', 'Zufrieden', 'Begeistert', 'Triumphiert'];
/** In the order in which one annoys the next. `glad`: what they say when they have signed, `cross`: when the one before them has. */
export const WHO: readonly { id: string; name: string; short: string; glad: readonly string[]; cross: readonly string[] }[] = [
  { id: 'mehr', name: 'Frau Mehr', short: 'Mehr', glad: ['Das nehme ich. Das daneben auch.', 'Mehr! Egal wovon.', 'Da fehlt noch eine Null. Oder zwei.'], cross: ['Das ist ja nur das Doppelte!', 'Weniger als alles? Niemals.', 'Ich werde hier klein gerechnet!'] },
  { id: 'weniger', name: 'Herr Weniger', short: 'Weniger', glad: ['Gestrichen. Herrlich.', 'Ein Strich muss reichen.', 'Kürzer geht immer.'], cross: ['Zu viele Seiten. Zu viele Wörter.', 'Das ist mir viel zu viel.', 'Ein halber Kompromiss reicht doch.'] },
  { id: 'spaeter', name: 'Dr. Später', short: 'Später', glad: ['Vertagt. Wunderbar.', 'Das prüfen wir nach der Prüfung.', 'Ich unterschreibe. Morgen.'], cross: ['Heute schon? Das geht zu schnell.', 'Kann das nicht die nächste Regierung?', 'Ein Termin? Mit Datum?'] },
];
/** What has to be agreed on, and how everybody feels about it before anybody has talked. Each is harder than the one before. */
export const CHAPTERS: readonly { name: string; start: Three }[] = [
  { name: 'Wer bezahlt das alles?', start: [3, 3, 0] },
  { name: 'Wer darf es verkünden?', start: [4, 2, 0] },
  { name: 'Wer war es am Ende nicht?', start: [5, 1, 0] },
];
/** Seconds for all of it. */
export const TALKS = 150;

/** `again`: the same one cannot sign twice running; `leaves`: the next one is at the very bottom already and would get up and go. */
export type Signed = 'signed' | 'chapter' | 'done' | 'again' | 'leaves';
export class Deal {
  chapter = 0; moods: [number, number, number]; private last = -1;
  /** how everybody feels at the start of each chapter */
  constructor(readonly starts: readonly Three[]) { this.moods = [...starts[0]]; }
  /** Why that one cannot sign now, or null. */
  why(i: number): 'again' | 'leaves' | null { return i === this.last ? 'again' : this.moods[(i + 1) % 3] < 1 ? 'leaves' : null; }
  sign(i: number): Signed {
    const why = this.why(i); if (why) return why;
    this.moods[i]++; this.moods[(i + 1) % 3]--; this.last = i; if (this.moods.some((m) => m !== EVEN)) return 'signed';
    this.last = -1; const next = this.starts[++this.chapter]; if (!next) return 'done'; this.moods = [...next]; return 'chapter';
  }
}
/** The chapters with everybody in another part each time. */
export const startsOf = (rnd: () => number): Three[] => CHAPTERS.map(({ start: s }) => { const k = Math.floor(rnd() * 3); return [s[k % 3], s[(k + 1) % 3], s[(k + 2) % 3]]; });

/** The middle of the circle on the court before the Chancellery. Whoever looks at all of it stands towards +`ahead`, which is the east, and has the building behind it. */
export const COURT = { x: -580, z: -141, yaw: Math.PI / 2 } as const;
/** Metres from the middle to each table, where on the circle they stand, where everybody looks to, and from how near somebody can be asked to sign. */
export const ROUND = 7.6, ANGLES: Three = [(-80 * Math.PI) / 180, Math.PI, (80 * Math.PI) / 180], GAZE = 6, REACH = 3.3;
/** A place on the court: to the side as seen from the front, and towards whoever looks. */
export const courtAt = (side: number, ahead: number): { x: number; z: number } => { const c = Math.cos(COURT.yaw), s = Math.sin(COURT.yaw); return { x: COURT.x + side * c + ahead * s, z: COURT.z - side * s + ahead * c }; };
/** The tables; `turn`: where whoever sits there looks to, on the court. */
export const TABLES = ANGLES.map((a) => { const side = Math.sin(a) * ROUND, ahead = Math.cos(a) * ROUND; return { side, ahead, turn: Math.atan2(-side, GAZE - ahead), ...courtAt(side, ahead) }; });
/** Metres that the chair stands behind the middle of the table; and as seen by whoever sits there, where the clock of the last one stands, and where the volumes of the first one lie. */
export const SEATED = 1.12, CLOCK = { side: 1.9, ahead: -1.25, turn: -0.3 } as const, HEAPS = [[-1.3, -0.8], [1.2, -0.85]] as const;
/** The table that somebody is at, or -1. */
export const tableAt = (x: number, z: number): number => TABLES.findIndex((t) => Math.hypot(t.x - x, t.z - z) < REACH);

/** A place beside a table, as whoever sits there sees it: to their left, and in front of them. */
export const beside = (t: (typeof TABLES)[number], u: number, v: number): { x: number; z: number } => { const c = Math.cos(t.turn), s = Math.sin(t.turn); return courtAt(t.side + u * c + v * s, t.ahead - u * s + v * c); };

const ring = (x: number, z: number, r: number, n = 8): number[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; }).flat();
/** Nobody walks through a table or a chair, and passers-by leave the whole circle alone. */
export const FURNITURE = (y: number): Solid[] => TABLES.flatMap((t, i) => { const post = (u: number, v: number, r: number, high: number): Solid => { const p = beside(t, u, v); return { ring: ring(p.x, p.z, r), base: y - 0.5, top: y + high, thin: true }; }; return [post(0, 0, 0.84, 0.78), post(0, -SEATED, 0.5, 1.3), ...(i === 0 ? HEAPS.map(([u, v]) => post(u, v, 0.34, 0.6)) : []), ...(i === 2 ? [post(CLOCK.side, CLOCK.ahead, 0.4, 2.2)] : [])]; });
export const KEPT = (y: number): Solid[] => [{ ring: ring(COURT.x, COURT.z, ROUND + 2.6, 12), base: y - 0.5, top: y + 3 }];
