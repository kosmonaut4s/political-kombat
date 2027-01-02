import type { Deed } from './headlines';

/**
 * The poll: what Berlin thinks of the player, in per cent. Whoever helps rises, whoever hits or pushes somebody falls, and on Sundays everybody loses two points, because it is Sunday.
 * Everything here is plain numbers and words; people/crowd.ts has the passers-by act on it, components/world-guide/Poll.tsx shows it.
 */
export const START = 50; const LEAST = 1, MOST = 99;
/** What they call it, from how many per cent on. */
export const TIERS = [
  { from: 0, name: 'Unten durch', says: 'Man wechselt die Straßenseite, wenn Du kommst.' }, { from: 20, name: 'Umstritten', says: 'Man schüttelt den Kopf und meint Dich.' }, { from: 40, name: 'Geht so', says: 'Man kennt Dich. Man weiß nur nicht, woher.' },
  { from: 60, name: 'Beliebt', says: 'Man winkt Dir zu, sogar ohne Kamera.' }, { from: 80, name: 'Volksliebling', says: 'Man jubelt. Die Konkurrenz spricht von einem Messfehler.' },
] as const;
export const tierOf = (n: number): number => { let i = TIERS.length - 1; while (i && n < TIERS[i].from) i--; return i; };
/** The same for the passers-by, from -1 to 1; around the middle nobody takes notice. */
export const regardOf = (n: number): number => (tierOf(n) === 2 ? 0 : Math.max(-1, Math.min(1, (n - START) / 40)));

/** What counts: points, seconds until the same counts again, and how the institute puts it. */
type Cause = { by: number; rest: number; why: string };
const OFTEN = 90, HELPED = 'Hat mitgemacht, statt eine Erklärung abzugeben.', VOTED = 'Hat abgestimmt. Das können nicht alle behaupten.';
export type Heard = Deed | 'struck' | 'bumped' | 'scared' | 'asked' | 'turned';
const CAUSES: Partial<Record<Heard, Cause>> = {
  job: { by: 3, rest: 0, why: 'Hat geholfen, ohne nach der Zuständigkeit zu fragen.' }, speech: { by: 2, rest: 0, why: 'Hat lange geredet und nichts versprochen. Das kommt an.' }, hours: { by: 4, rest: 0, why: 'Hat zugehört und gleich geholfen. Ganz ohne Formular.' }, deal: { by: 3, rest: 0, why: 'Hat drei Seiten geeinigt. Alle sind gleich unzufrieden.' },
  repair: { by: 1, rest: 0, why: 'Es ist wieder hell. Das sehen sogar Nichtwähler.' }, pig: { by: 2, rest: 0, why: HELPED }, files: { by: 2, rest: 0, why: HELPED }, bear: { by: 2, rest: 0, why: HELPED }, hole: { by: 2, rest: 0, why: HELPED },
  yes: { by: 1, rest: 0, why: VOTED }, no: { by: 1, rest: 0, why: VOTED }, half: { by: 1, rest: 0, why: VOTED }, egg: { by: 1, rest: 0, why: 'Hat etwas gefunden, was niemand verloren haben will.' }, file: { by: 1, rest: 0, why: 'Hat Akten gefunden. Transparenz kommt gut an.' },
  wave: { by: 1, rest: OFTEN, why: 'Hat gewinkt. Das gilt heute schon als Programm.' }, laugh: { by: 1, rest: OFTEN, why: 'Hat gelacht, und zwar nicht über die Wähler.' }, dance: { by: 1, rest: OFTEN, why: 'Hat getanzt. Endlich Bewegung in der Politik.' },
  eat: { by: 1, rest: OFTEN, why: 'Isst im Stehen. Volksnäher geht es nicht.' }, muscles: { by: -1, rest: OFTEN, why: 'Hat Muskeln gezeigt. Gefragt waren Argumente.' }, fly: { by: -1, rest: OFTEN, why: 'Ist abgehoben. Diesmal wörtlich.' },
  asked: { by: 1, rest: OFTEN, why: 'Hat nachgefragt. In den Ämtern sucht man noch die Antwort.' },
  turned: { by: -1, rest: OFTEN, why: 'Hat die Seite gewechselt. Man kennt sich ja.' },
  struck: { by: -5, rest: 0, why: 'Hat jemanden gehauen, der wählen darf.' }, bumped: { by: -1, rest: 8, why: 'Hat gedrängelt. Die Warteschlange ist empört.' }, scared: { by: -2, rest: 20, why: 'Fährt, als gäbe es keine Fußgänger. Die gibt es aber.' },
};
/** Why it goes back to the middle when nothing happens. */
const UP = ['Gefragt wurden drei Leute. Einer hat genickt.', 'Man hat Dich verwechselt, zu Deinen Gunsten.', 'Die Befragten hatten gerade gegessen.'] as const;
const DOWN = ['Gefragt wurden drei Leute. Zwei kennen Dich.', 'Ein Komma ist verrutscht. Es bleibt jetzt so.', 'Es hat geregnet. Einer muss schuld sein.'] as const;
export const SUNDAY = 'Du hast alles richtig gemacht. Es ist aber Sonntag.';
/** What nobody shows a player who has not done anything: seconds between two surveys, and until the Sunday is noticed. */
export const SURVEY = 240, NOTICED = 25;

export interface Change { from: number; to: number; why: string; /** it is Sunday */ sunday?: true }
/** Everything that is said about it, for the check of the translations. */
export const POLL_TEXTS: readonly string[] = [...TIERS.flatMap((t) => [t.name, t.says]), ...Object.values(CAUSES).map((c) => c.why), ...UP, ...DOWN, SUNDAY];

const day = (now: Date): number => Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
/** The institute. It knows when it has asked last; how many per cent there are stands in the save. */
export class Institute {
  private clock = 0; private asks = SURVEY; private told = 0; private readonly last = new Map<Heard, number>();

  /** Something has happened; null where it changes nothing. */
  hear(what: Heard, from: number): Change | null {
    const c = CAUSES[what]; if (!c || this.clock < (this.last.get(what) ?? -Infinity) + c.rest) return null;
    this.last.set(what, this.clock); return this.change(from, c.by, c.why);
  }
  /** Time goes by. `sunday`: the last one that was counted, as a number of days. */
  update(dt: number, from: number, now: Date, sunday: number): (Change & { day?: number }) | null {
    this.clock += dt; if (now.getDay() === 0 && this.clock > NOTICED && day(now) !== sunday) { const c = this.change(from, -2, SUNDAY); return { ...(c ?? { from, to: from, why: SUNDAY }), sunday: true, day: day(now) }; }
    if ((this.asks -= dt) > 0) return null; this.asks = SURVEY; const n = this.told++, by = from === START ? (n % 2 ? 1 : -1) : Math.sign(START - from), list = by > 0 ? UP : DOWN; return this.change(from, by, list[n % list.length]);
  }
  private change(from: number, by: number, why: string): Change | null { const to = Math.max(LEAST, Math.min(MOST, from + by)); return to === from ? null : { from, to, why }; }
}
