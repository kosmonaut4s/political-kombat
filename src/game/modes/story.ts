import type { ArenaId } from '@/game/arenas/types';

/**
 * Original, fictional satire told by a narrator. The characters never speak: no line here may be read
 * as a real or invented quotation of a real person.
 */
export interface Chapter {
  title: string;
  opponent: string;
  arena: ArenaId;
  skill: number;
  /** narrator text before the fight, one paragraph per entry */
  before: string[];
  after: string[];
  /** special rule of this chapter */
  twist?: { label: string; time?: 45 | 60 | 99; rounds?: 1 | 2; startHp?: [number, number]; energy?: boolean };
}

export const STORY_TITLE = 'Das verschwundene Rednerpult';
export const STORY_HERO = 'pistorius';

export const STORY: Chapter[] = [
  {
    title: 'Ein Pult fehlt', opponent: 'lindner', arena: 'bundestag', skill: 0.12,
    before: [
      'Berlin, 3:14 Uhr. Der Hausmeister des Plenarsaals macht seine letzte Runde und bleibt stehen. Wo gestern noch das Rednerpult stand, liegen vier Schrauben und eine Quittung über null Euro.',
      'Das Pult ist kein gewöhnliches Möbel. Wer dahinter steht, hat das Wort. Und ohne Pult gilt nach der Geschäftsordnung: Das Wort hat, wer übrig bleibt.',
      'Im Saal brennt noch Licht. Jemand mit sehr weißen Zähnen prüft gerade, ob sich vier Schrauben gewinnbringend verkaufen lassen.',
    ],
    after: ['Die Schrauben sind sichergestellt. An einer klebt goldener Staub aus einem Fernsehstudio.'],
  },
  {
    title: 'Auf Sendung', opponent: 'wagenknecht', arena: 'tvstudio', skill: 0.24,
    before: [
      'Im Studio von „Das letzte Wort“ läuft die Aufzeichnung seit neun Stunden. Der Moderator ist längst zu Hause, das Publikum weiß es nur noch nicht.',
      'Auf der Bühne steht ein Tisch, der verdächtig nach Rednerpult aussieht. Dahinter sitzt jemand, der sich seinen Platz nicht nehmen lässt.',
    ],
    after: ['Es war nur ein Stehtisch. In der Schublade findet sich eine Einladung zu einer Pressekonferenz, die nie angekündigt wurde.'],
    twist: { label: 'Kurze Sendezeit: 45 Sekunden pro Runde', time: 45 },
  },
  {
    title: 'Keine weiteren Fragen', opponent: 'lauterbach', arena: 'presse', skill: 0.36,
    before: [
      'Vierzig Kameras, sechzig Mikrofone, kein einziger Redner. Die Presse wartet seit Dienstag und hat angefangen, sich gegenseitig zu interviewen.',
      'Dann öffnet sich eine Tür. Jemand trägt einen Stapel Studien herein, legt ihn ab und stellt sich quer.',
    ],
    after: ['Zwischen Studie 48 und Studie 49 klemmt ein Lieferschein: „1 Pult, Eiche, gebraucht. Empfänger: Süden.“'],
  },
  {
    title: 'Die Lieferung aus dem Süden', opponent: 'soeder', arena: 'kanzleramt', skill: 0.48,
    before: [
      'Vor dem Kanzleramt parkt ein Lastwagen mit blau-weißer Plane. Es riecht nach Brezn und nach Ambition.',
      'Der Fahrer bestreitet nicht, dass Holz an Bord ist. Er bestreitet nur, dass es jemand anderem gehören könnte.',
    ],
    after: ['Unter der Plane liegen 400 Bierbänke. Kein Pult. Aber eine davon trägt einen frischen Kratzer in Rautenform.'],
    twist: { label: 'Aufgeladen: beide starten mit voller Energie', energy: true },
  },
  {
    title: 'Volksfest am Tor', opponent: 'weidel', arena: 'brandenburg', skill: 0.58,
    before: [
      'Am Brandenburger Tor feiert die Stadt, ohne zu wissen, was. Das ist in Berlin kein Hinderungsgrund.',
      'Mitten im Gedränge steht ein Podest, frisch gezimmert, von allen Seiten beleuchtet. Wer hinaufwill, muss vorbei.',
    ],
    after: ['Das Podest besteht aus Pappe. Auf der Rückseite steht mit Filzstift: „Attrappe. Original siehe Kuppel.“'],
  },
  {
    title: 'Gegenwind', opponent: 'merz', arena: 'regierungsviertel', skill: 0.7,
    before: [
      'Ein Sturm zieht auf. Im Regierungsviertel fliegen Akten, Hüte und Zuständigkeiten durch die Luft.',
      'Vor den Stufen zum Parlament wartet jemand, der sich für das Pult schon die richtige Höhe ausgerechnet hat.',
    ],
    after: ['Der Weg zur Kuppel ist frei. Oben brennt eine einzelne Schreibtischlampe.'],
    twist: { label: 'Angeschlagen: Du startest mit 75 % Gesundheit', startHp: [0.75, 1] },
  },
  {
    title: 'Das letzte Wort', opponent: 'merkel', arena: 'bundestag', skill: 0.86,
    before: [
      'Da steht es: das Rednerpult. Frisch geölt, mit neuen Schrauben und ohne einen einzigen Kratzer.',
      'Daneben liegen ein Schraubendreher, eine Thermoskanne und eine Liste mit der Überschrift „Dinge, die liegen geblieben sind“. Hinter „Pult wackelt“ ist ein Haken.',
      'Es gab also gar keinen Diebstahl, nur eine Reparatur. Aber jetzt sind schon alle hier. Und einer muss ja anfangen.',
    ],
    after: [
      'Um 6:02 Uhr steht das Pult wieder an seinem Platz. Es wackelt nicht mehr.',
      'Die Sitzung beginnt pünktlich. Erster Tagesordnungspunkt: Wer hat eigentlich die 400 Bierbänke bestellt?',
    ],
  },
  // the summit: three chapters with boss rules
  {
    title: 'Generalprobe', opponent: 'zelensky', arena: 'tvstudio', skill: 0.66,
    before: [
      'Die Bierbänke sind geklärt: Berlin richtet heute ein Gipfeltreffen aus. Die Anmeldung kam vor einem halben Jahr und lag seitdem im Ordner „Später“.',
      'Drei Staatsgäste, ein Rednerpult. Wer zuerst sprechen darf, steht in keinem Protokoll.',
      'Im Studio wird der Ton geprobt. Der erste Gast kommt selbst vom Fernsehen, kennt jede Markierung auf dem Boden und räumt die Bühne nur für jemanden, der besser tanzt.',
    ],
    after: ['Die Bühne ist frei, die Kameras sind warm. Im Kanzleramt wird gerade ein Möbelstück geliefert, für das zwei Wände weichen müssen.'],
  },
  {
    title: 'Sechs Meter Abstand', opponent: 'putin', arena: 'kanzleramt', skill: 0.76,
    before: [
      'Der Verhandlungstisch ist da. Er ist so lang, dass am anderen Ende eine eigene Vorwahl gilt.',
      'Der zweite Gast hat schon Platz genommen, ganz hinten, neben einer Judomatte. Die Dolmetscher pendeln mit dem Fahrrad.',
      'Wer das Rednerpult haben will, muss den ganzen Tisch entlang. Das ist vermutlich Absicht.',
    ],
    after: ['Der Tisch wird in der Mitte durchgesägt und ergibt zwei Konferenzräume. Vor dem Brandenburger Tor montiert inzwischen jemand goldene Buchstaben an ein Gebäude, das dem Bund gehört.'],
  },
  {
    title: 'Das größte Pult der Welt', opponent: 'trump', arena: 'brandenburg', skill: 0.88,
    before: [
      'Am Tor steht ein zweites Rednerpult. Es ist vergoldet, vier Meter hoch und hat ein eigenes Treppenhaus.',
      'Der dritte Gast hat es mitgebracht, dazu einen Golfwagen, eine Schranke und eine Preisliste für das Überqueren der Straße.',
      'Nach der Geschäftsordnung darf es nur ein Pult geben. Das aus Eiche wackelt nicht mehr. Bleibt die Frage, wer das andere wegräumt.',
    ],
    after: [
      'Das goldene Pult wird zum Taubenschlag umgewidmet. Die Tauben sind begeistert, der Denkmalschutz weniger.',
      'Kurz vor Mitternacht ist der Gipfel vorbei. Das Eichenpult steht wieder im Plenarsaal, festgeschraubt, diesmal mit fünf Schrauben.',
    ],
  },
];
