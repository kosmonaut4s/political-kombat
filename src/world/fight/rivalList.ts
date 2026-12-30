// Not called rivals.ts: on Windows that would be the same file as Rivals.ts.
import type { ArenaPlace } from '../city/arenas';

/** An opponent who stands in the city. `id` is that of the fighter: each of them is there once. */
export interface Rival { id: string; x: number; z: number; /** 0 looks to +z, a quarter turn to +x */ heading: number; why: string; /** 0 to 1, as for the CPU */ skill: number }

/** How a fight with a passer-by has come about. */
export type How = 'provoked' | 'offered' | 'attacked' | 'arena';
/** A fight in an arena: against the opponent of this level (1 to 5); `pays` is false once a win there has been paid today. */
export interface ArenaBout { place: ArenaPlace; level: number; pays: boolean }
/** Comes with a challenge whose opponent is a passer-by. `begin`: before every bout; the person leaves the street and a mask comes off. */
export interface Passer { how: How; masked: boolean; arena?: ArenaBout; begin(): void }

/** Four around the start, the others where their office, their embassy or their next appointment is. Every place has room for a fight; a test looks at that. */
export const RIVALS: readonly Rival[] = [
  { id: 'scholz', x: -26.5, z: 295, heading: 1.35, skill: 0.2, why: 'Steht schon den ganzen Abend hier. Auf Nachfrage teilt er mit, dass er sich dazu nicht äußert.' },
  { id: 'trump', x: -30, z: 321, heading: -2, skill: 0.75, why: 'Möchte das Tor kaufen. Dass es nicht zu verkaufen ist, hält er für ein Eröffnungsangebot.' },
  { id: 'baerbock', x: -5, z: 270, heading: -1.2, skill: 0.4, why: 'Nur auf der Durchreise. Der Koffer ist schon weiter als sie.' },
  { id: 'gysi', x: 53, z: 291, heading: -1.5, skill: 0.35, why: 'Hat drei Minuten Redezeit bekommen. Das war vor einer Dreiviertelstunde.' },
  { id: 'putin', x: 247, z: 300, heading: -1.6, skill: 0.9, why: 'Wartet vor der Botschaft. Sein Tisch ist sechs Meter lang und passt nicht durch das Tor.' },
  { id: 'merz', x: -285, z: 45, heading: 1.6, skill: 0.55, why: 'Wollte schon im ersten Durchgang gewinnen. Es wurde dann der zweite.' },
  { id: 'weidel', x: -100, z: 20, heading: 0, skill: 0.5, why: 'Lehnt den Kampf ab, die Regeln auch und den Gehweg sowieso.' },
  { id: 'merkel', x: -545, z: -125, heading: 1.6, skill: 0.65, why: 'Ist rein zufällig in der Gegend. Den Weg zum alten Büro kennt sie noch auswendig.' },
  { id: 'habeck', x: -329, z: 340, heading: 3.1, skill: 0.3, why: 'Erklärt den Bäumen die Wärmepumpe. Die Bäume haben noch Rückfragen.' },
  { id: 'lauterbach', x: 96, z: -151, heading: 0, skill: 0.35, why: 'Kennt eine Studie, die von diesem Kampf abrät. Er möchte sie wiederholen.' },
  { id: 'soeder', x: -158, z: 1015, heading: -1.6, skill: 0.45, why: 'Sucht in Berlin etwas Ordentliches zu essen und hat bisher nur Currywurst gefunden.' },
  { id: 'wagenknecht', x: -38, z: 1052, heading: 3.1, skill: 0.45, why: 'Hat sich von ihrer Gruppe getrennt und eine neue gegründet. Bisher ein Mitglied.' },
  { id: 'lindner', x: 361, z: 1132, heading: -1.6, skill: 0.3, why: 'Wollte lieber nicht kämpfen als falsch kämpfen. Heute macht er eine Ausnahme.' },
  { id: 'zelensky', x: -502, z: 1158, heading: 1.6, skill: 0.8, why: 'Kommt gerade von der einen Bühne und muss in zwanzig Minuten auf der nächsten stehen.' },
  { id: 'pistorius', x: -807, z: 1146, heading: 1.6, skill: 0.6, why: 'Seit heute früh einsatzbereit. Das Material folgt in zwei bis drei Haushaltsjahren.' },
];

/** The only one on the plain test area. */
export const PARTNER: Rival = { id: 'scholz', x: 112, z: 148, heading: 1.5, skill: 0.2, why: 'Übt hier für den Ernstfall. Der wurde auf nächste Woche verschoben.' };

/** What is said where nobody fights, see `nearMemorial`. */
export const CALM_TEXT = 'Hier wird nicht gekämpft. Das ist ein Ort der Stille.';

/** Metres from which on a figure is fetched and given back, and by how many somebody else has to be nearer to take a place that is not free. */
const NEAR = 60, FAR = 80, NEARER = 15;
/** Whose figure is to be fetched or given back next, one at a time. `d` are the metres to the player, `there`: it is loaded or on its way. */
export function turnover(all: readonly { id: string; d: number; there: boolean }[], most: number): { fetch?: string; drop?: string } {
  let far: { id: string; d: number } | null = null, next: { id: string; d: number } | null = null, n = 0;
  for (const a of all) if (a.there) { n++; if (!far || a.d > far.d) far = a; } else if (a.d < NEAR && (!next || a.d < next.d)) next = a;
  if (far && (far.d > FAR || n > most || (next && n === most && far.d > next.d + NEARER))) return { drop: far.id };
  return next && n < most ? { fetch: next.id } : {};
}
