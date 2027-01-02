import type { Heard } from './poll';

/**
 * "Die Lage um Viertel nach Ewig": the news of the city about the city. What all players have done on the day before is the whole of it: one top story, three numbers and the outlook.
 * The server counts (server/src/daily.js); without it only what this player has done counts. Everybody in it is made up, nobody is named and nobody is quoted.
 */
/** How often something was done on a day. */
export type Deeds = Readonly<Partial<Record<Heard, number>>>;
/** What stands beside the anchor as a picture of light; each of them is a model that the city has anyway. */
export type Prop = 'pig' | 'bear' | 'files' | 'gold' | 'ram' | 'rostrum' | 'bureau' | 'fuse' | 'nothing';
export interface Story { /** any of these has happened */ of: readonly Heard[]; /** lines on the wall, parted by | */ head: string; /** what the anchor says */ says: string; prop: Prop }
/** The first one that has happened is the top story. */
export const STORIES: readonly Story[] = [
  { of: ['pig'], head: 'SPARSCHWEIN|GEFASST', says: 'Das goldene Sparschwein ist gefasst. Es schweigt. Der Inhalt: ein Knopf und ein Versprechen.', prop: 'pig' },
  { of: ['hole'], head: 'HAUSHALTSLOCH|GESTOPFT', says: 'Das Haushaltsloch ist zu. Niemand weiß, mit wessen Geld. Es wird nachgegraben.', prop: 'gold' },
  { of: ['yes', 'no', 'half'], head: 'GESETZ|ENTSCHIEDEN', says: 'Über ein Gesetz wurde abgestimmt. Alle Seiten haben gewonnen. Nur das Gesetz liegt noch im Flur.', prop: 'ram' },
  { of: ['bear'], head: 'BÄR TANZT|STADT FOLGT', says: 'In Berlin tanzt wieder der Bär. Die Verwaltung tanzt mit: zwei Schritte vor, drei zurück.', prop: 'bear' },
  { of: ['files'], head: 'AKTENREGEN|BEENDET', says: 'Es hat Akten geregnet. Alle sind eingesammelt. Gelesen hat sie niemand.', prop: 'files' },
  { of: ['speech', 'deal', 'office'], head: 'GROSSE REDE|KLEINER SINN', says: 'Eine große Rede hat die Stadt bewegt. Wohin, wird gerade geprüft.', prop: 'rostrum' },
  { of: ['hours', 'job'], head: 'AMT HILFT|SOFORT', says: 'Jemand hat geholfen, und zwar am selben Tag. Die Ermittlungen laufen.', prop: 'bureau' },
  { of: ['repair'], head: 'LICHT|BRENNT WIEDER', says: 'In Berlin brennt wieder Licht. Jemand hat es repariert, ohne vorher eine Studie zu bestellen.', prop: 'fuse' },
];
/** On a day without any of it. */
export const QUIET: Story = { of: [], head: 'NICHTS|PASSIERT', says: 'Gestern ist in Berlin nichts passiert. Die Regierung spricht von einem vollen Erfolg.', prop: 'nothing' };
/** What can be counted, and what stands below its number. */
export const LABELS: Readonly<Partial<Record<Heard, string>>> = {
  pig: 'Hände am Sparschwein', hole: 'Spaten im Haushaltsloch', yes: 'Stimmen mit Ja', no: 'Stimmen mit Nein', half: 'Stimmen mit Jein', bear: 'Tänze mit dem Bären', files: 'Helfer im Aktenregen', speech: 'Reden ohne Inhalt', deal: 'Einigungen auf später', office: 'Beförderungen', hours: 'Sprechstunden mit Hilfe',
  job: 'Aufträge erledigt', repair: 'Lichter repariert', won: 'Argumente mit der Faust', lost: 'Niederlagen mit Würde', wave: 'Mal gewinkt', dance: 'Tänze ohne Antrag', laugh: 'Mal gelacht', muscles: 'Mal Stärke gezeigt', bench: 'Sitzungen auf der Parkbank', drive: 'Fahrten ohne Chauffeur', fly: 'Mal abgehoben', eat: 'Imbisse ohne Krisenstab', egg: 'Geheimnisse gelüftet', file: 'Akten gefunden', cut: 'Personen eingespart',
};
export const COUNTED = Object.keys(LABELS) as Heard[];
/** The last of the three numbers is never one of the city: these are always right. */
const SURE: readonly (readonly [label: string, n: number])[] = [['Verantwortliche', 0], ['Rücktritte', 0], ['Neue Kommissionen', 7], ['Einsichten', 0], ['Krisengipfel', 12]];
const SPARE: readonly (readonly [label: string, n: number])[] = [['Anträge verloren', 1], ['Mal vertagt', 3]];
const ENDS = ['Die Aussichten: heiter bis zuständig. Gute Nacht.', 'Die Aussichten: vereinzelt Einsicht, ab Mittag wieder Nebel. Gute Nacht.', 'Die Aussichten: Es bleibt dabei. Wobei, wird morgen entschieden. Gute Nacht.'] as const;
export const SAYS = { hello: 'Guten Abend. Es ist Viertel nach Ewig. Die Lage ist unverändert ernst.', numbers: 'Und nun die Zahlen. Jede für sich stimmt.', ends: ENDS } as const;
export const SIGNS = { show: 'DIE LAGE', late: 'um Viertel nach Ewig', top: 'TOPMELDUNG', numbers: 'ZAHLEN DES TAGES', outlook: 'AUSSICHTEN', anchor: 'Frau Ernst', job: 'am Pult', day: 'Das war gestern in Berlin', tomorrow: 'Morgen: dasselbe, nur später' } as const;

export interface Bulletin { top: Story; numbers: readonly { label: string; n: number }[]; end: string }
/** `day`: a number of days, so that it is another one tomorrow. */
export function bulletinOf(n: Deeds, day: number): Bulletin {
  const top = STORIES.find((s) => s.of.some((d) => n[d])) ?? QUIET, all = COUNTED.map((d) => ({ d, n: n[d] ?? 0 })).filter((e) => e.n > 0).sort((a, b) => b.n - a.n || COUNTED.indexOf(a.d) - COUNTED.indexOf(b.d)).slice(0, 2).map((e) => ({ label: LABELS[e.d]!, n: e.n }));
  const [label, k] = SURE[day % SURE.length]; for (const [l, m] of SPARE) if (all.length < 2) all.push({ label: l, n: m }); return { top, numbers: [...all, { label, n: k }], end: ENDS[day % ENDS.length] };
}

const DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
/** Days since 1970 as the calendars of Berlin have it: a new one begins there at midnight. */
export const dayOf = (seconds: number): number => Date.parse(`${DATE.format(seconds * 1000)}T00:00:00Z`) / 86_400_000;

/** What this player has done today and on the last day before it, and the day on which they saw the news. */
export interface Diary { day: number; today: Deeds; before: { day: number; n: Deeds }; seen: number }
export const EMPTY: Diary = { day: 0, today: {}, before: { day: 0, n: {} }, seen: 0 };
/** The same on another day. */
export const turnedTo = (d: Diary, day: number): Diary => (day === d.day ? d : { ...d, day, today: {}, before: { day: d.day, n: d.today } });
export const noted = (d: Diary, day: number, what: Heard): Diary => { const t = turnedTo(d, day); return LABELS[what] ? { ...t, today: { ...t.today, [what]: (t.today[what] ?? 0) + 1 } } : t; };
/** What is told on a day: what the server knows of the day before, or else this player alone. */
export const yesterday = (d: Diary, day: number, all: { day: number; n: Deeds } | null): Deeds => { const t = turnedTo(d, day); return all && all.day === day - 1 && Object.keys(all.n).length ? all.n : t.before.day === day - 1 ? t.before.n : {}; };
