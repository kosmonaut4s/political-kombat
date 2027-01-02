import type { Law } from './vote';

/**
 * "Eilmeldung!": whatever the player does in the city is an affair of state. The walls of lamps (view/city/Media.ts) break off what they show and report it, with a live picture of the player.
 * All offices are made up, nobody is named, and nobody is quoted: the joke is how seriously everything is taken.
 */
export type Deed = 'won' | 'lost' | 'pig' | 'files' | 'bear' | 'hole' | 'cut' | 'yes' | 'no' | 'half' | 'nobody' | 'job' | 'deal' | 'speech' | 'hours' | 'office' | 'egg' | 'file' | 'repair' | 'wave' | 'laugh' | 'dance' | 'muscles' | 'bench' | 'drive' | 'fly' | 'eat' | 'loved' | 'hated' | 'sunday' | 'count';
/** What is on the walls: up to three lines, a sentence that runs through below, and where it was. */
export interface Flash { deed: Deed; head: string; more: string; place: string }

/** Headline, its lines parted by |, and what runs through below. */
export const STORIES: Readonly<Record<Deed, readonly (readonly [head: string, more: string])[]>> = {
  won: [
    ['TRITT SITZT!|SCHUHGRÖSSE|WIRD GEPRÜFT', 'Der Ausschuss für Fußbekleidung tagt noch heute, spätestens aber in vier Jahren.'],
    ['FÄUSTE FLIEGEN|OHNE|FLUGERLAUBNIS', 'Das Amt für Handkanten bittet, das Formular 7b nachzureichen.'],
    ['ZWEIKAMPF|ENDET MIT|MEHRHEIT', 'Eine Stimme dafür, eine liegt am Boden. Das Ergebnis gilt als eindeutig.'],
  ],
  lost: [
    ['AM BODEN|ABER|BODENSTÄNDIG', 'Die Umfragewerte steigen: Liegen gilt jetzt als Nähe zur Basis.'],
    ['NIEDERLAGE|WAR EIN|TEILERFOLG', 'Aus dem Umfeld des Gehwegs heißt es, das sei strategisch gewesen.'],
  ],
  pig: [['SCHWEIN VOLL|HAUSHALT|TROTZDEM LEER', 'Das Ministerium für Restgeld spricht von einem Missverständnis in Gold.']],
  files: [['ALLE AKTEN|ERLEDIGT|KOPIE FEHLT', 'Ohne Kopie gilt das Original als Gerücht. Es wird neu gestempelt.']],
  bear: [['BÄR TANZT|AMT FÜR RUHE|TANZT MIT', 'Die Kommission für Rhythmus spricht von einem Präzedenzfall in vier Vierteln.']],
  hole: [['LOCH GESTOPFT|ALLE|MISSTRAUISCH', 'Das Ministerium prüft, ob das Loch auch wirklich beantragt war.']],
  cut: [['PERSON|EINGESPART|WIEDER DA', 'Das Amt für Kürzungen rechnet nach und kommt auf eine Person zu viel.']],
  yes: [['GESETZ|ANGENOMMEN:|WAS NUN?', 'Die Verwaltung wurde vom Ergebnis überrascht.']],
  no: [['ABGELEHNT!|ALLES BLEIBT|WIE ES IST', 'Alle Seiten sprechen von einem Sieg. Das Gesetz spricht nicht mehr.']],
  half: [['HALBES GESETZ|GANZ|BESCHLOSSEN', 'Welche Hälfte gilt, klärt eine Kommission. Sie ist zur Hälfte besetzt.']],
  nobody: [['NIEMAND DA|SITZUNG AUF|DIENSTAG', 'Das Haus war nicht beschlussfähig. Immerhin das wurde beschlossen.']],
  job: [
    ['PERSON HILFT|EINFACH SO|AMT RATLOS', 'Der Auftrag wurde am selben Tag erledigt. Fachleute sprechen von einem Fehler im Ablauf.'],
    ['AUFTRAG FERTIG|VERFAHREN|BLEIBT OFFEN', 'Die Sache ist erledigt, der Vorgang leider noch nicht.'],
  ],
  speech: [['GROSSE REDE|NIEMAND WEISS|WORÜBER', 'Das Publikum klatschte elf Minuten. Auf Nachfrage konnte sich niemand an ein Wort erinnern.'], ['GROSSER APPLAUS|FÜR KEINE|AUSSAGE', 'Fachleute loben die Klarheit, mit der nichts gesagt wurde.']],
  hours: [['AMT HILFT|EINFACH SO|SOFORT', 'Zehn Menschen gingen zufrieden nach Hause. Eine Kommission klärt, wie das passieren konnte.'], ['ZIMMER 12|BLEIBT|LEER', 'Der Schreibtisch davor hat alles erledigt. Das Zimmer fühlt sich übergangen.']],
  deal: [['EINIGUNG!|ALLE GLEICH|UNZUFRIEDEN', 'Drei Seiten nennen das Ergebnis schmerzhaft. Damit gilt es als ausgewogen.']],
  office: [['BEFÖRDERT!|URKUNDE WÄCHST|AUFGABE NICHT', 'Die Urkunde passt nicht mehr durch die Tür. Eine größere Tür ist beantragt.']],
  egg: [['GEHEIMNIS|GELÜFTET|FENSTER KLEMMT', 'Die Behörde für Geheimes bestreitet, dass es sie gibt. Sie ist heute bis 15 Uhr erreichbar.']],
  file: [['AKTE GEFUNDEN|ALLES|GESCHWÄRZT', 'Auf Seite drei ist ein Komma lesbar. Die Aufklärung schreitet voran.']],
  repair: [['LICHT GEHT AN|ZUSTÄNDIGKEIT|WEITER DUNKEL', 'Jemand hat repariert, ohne vorher eine Studie zu bestellen.']],
  wave: [['PERSON WINKT|WEM?|STAB TAGT', 'Ob es ein Gruß oder ein Antrag war, soll ein Gutachten klären.']],
  laugh: [['GELÄCHTER|OHNE|ANMELDUNG', 'Das Amt für Ernst der Lage ist ernstlich besorgt.']],
  dance: [['TANZ AUF DER|STRASSE|EILANTRAG', 'Die Gegenseite fordert einen eigenen Tanz, mit weniger Schritten und mehr Pausen.']],
  muscles: [['STARKE ARME|HAUSHALT|BLEIBT SCHLAFF', 'Gefordert wird ein Nachtragsbizeps in zweistelliger Höhe.']],
  bench: [['SITZUNG|ERÖFFNET|AUF PARKBANK', 'Punkt eins: sitzen. Punkt zwei: weiter sitzen. Punkt drei wird vertagt.']],
  drive: [['PERSON FÄHRT|SELBST!|STAB IM STAU', 'Die Fahrbereitschaft wurde nicht gefragt und ist gekränkt.']],
  fly: [['ABGEHOBEN!|BODENHAFTUNG|VERMISST', 'Zum ersten Mal ist das wörtlich gemeint.']],
  eat: [['IMBISS OHNE|KRISENSTAB|SENF OFFEN', 'Die Soßenfrage wird in den Vermittlungsausschuss verwiesen.']],
  loved: [['UMFRAGE: TOP!|NIEMAND WEISS|WARUM', 'Das Institut hat zweimal nachgerechnet und fragt jetzt nach Urlaub.']],
  hated: [['UMFRAGE: FLOP!|NIEMAND|ÜBERRASCHT', 'Die Fehlertoleranz liegt bei 100 Prozent. Das ist die gute Nachricht.']],
  sunday: [['ES IST SONNTAG|ALLE VERLIEREN|ZWEI PUNKTE', 'Das Institut nennt es eine Tradition. Am Montag will man darüber reden.']],
  count: [['HOCHRECHNUNG|ALLE SEHEN SICH|ALS SIEGER', 'Das Ergebnis hängt am Fernsehturm. Die Verlierer hängen noch am Mikrofon.'], ['NEUE ZAHLEN|DAS LICHT|WECHSELT', 'Der Abstand ist knapp, sagt das Studio. Das sagt es jede Stunde.']],
};
/** These are reported at once. All others are trifles: one of them has to wait until nothing else has happened for a while, and the same one even longer. */
const LARGE: ReadonlySet<Deed> = new Set<Deed>(['won', 'lost', 'pig', 'files', 'bear', 'hole', 'yes', 'no', 'half', 'nobody', 'job', 'deal', 'speech', 'hours', 'office', 'egg', 'file', 'loved', 'hated', 'sunday']);
/** Seconds on air. Then how long the walls show their own programme at least: before something large, before a trifle, and before the same trifle again. */
export const AIR = 16;
export const REST = { large: 12, small: 100, same: 600 } as const;
/** After so many seconds what could not be told is no news any more. */
export const STALE = 90;

/** The desk where all reports come in. What is large waits until the walls are free, the newest first; a trifle that comes at the wrong time is no news. */
export class Newsroom {
  private ends = -Infinity; private since = 0; private next: (() => Flash) | null = null; private readonly last = new Map<Deed, number>(); private readonly told = new Map<Deed, number>();

  /** `law`: what was voted on, its effect is what runs through then. */
  report(deed: Deed, now: number, place: string, law?: Law): void {
    const large = LARGE.has(deed); if (!large && (this.next || now < this.ends + REST.small || now < (this.last.get(deed) ?? -Infinity) + REST.same)) return;
    this.since = now; this.next = () => { const all = STORIES[deed], n = this.told.get(deed) ?? 0, [head, more] = all[n % all.length]; this.told.set(deed, n + 1); this.last.set(deed, now); return { deed, head, more: law && deed !== 'no' && deed !== 'nobody' ? law.holds : more, place }; };
  }
  /** Something is to be told. */
  get waits(): boolean { return !!this.next; }
  /** What goes on air now, if anything. `free`: the player sees the city, and no film or window covers it. */
  air(now: number, free: boolean): Flash | null { if (now > this.since + STALE) this.next = null; if (!this.next || !free || now < this.ends + REST.large) return null; const flash = this.next(); this.next = null; this.ends = now + AIR; return flash; }
}
