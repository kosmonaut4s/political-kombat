import { BOARDS } from '../city/places';
import { type Rival, RIVALS } from '../fight/rivalList';

/** What the little robots want for their help, in credits. */
export const PRICE = { tip: 5, tour: 10, rival: 10, file: 20, energy: 30, taxi: 40 } as const;

/** Said one after the other, and then from the beginning. */
export const HELP: readonly string[] = [
  'Fünfzehn Gegner stehen in der Stadt. Fang mit den schwachen an: Die Sterne auf der Karte vor dem Kampf zeigen, wie stark jemand ist.',
  'Jeder Kampf in Berlin kostet Energie, ein Boss mehr als doppelt so viel. Sie kommt mit der Zeit zurück. Ungeduldige zahlen bei mir.',
  'Wer Passanten anrempelt, kann Pech haben: Hinter manchem Gesicht steckt eine Maske. Der Gewinn ist dann hoch, der Verlust auch.',
  'Fordert dich jemand auf der Straße heraus, musst du nicht annehmen. Geh einfach weiter. Das nennt man hier Enthaltung.',
  'Irgendwo in der Stadt liegen Geheimakten. Sie leuchten golden und bringen Credits. Ich weiß, wo sie sind. Umsonst ist das nicht.',
  'Credits gibt es für jeden Sieg, auch im Menü unter Fight. Dort kostet ein Kampf keine Energie.',
  'Auf der großen Karte siehst du alle Gegner, auch die besiegten. Die sehen sich allerdings als moralische Sieger.',
  'Als neue Figur kämpfst du anders. Unter „Figur“ kannst du dich jederzeit umziehen, ganz ohne Parteiausschluss.',
  'Wenn viele Leute im Weg stehen: Rennen hilft. In der Politik hilft meistens Aussitzen.',
  'Ist dir die Stadt zu voll, spiel offline. Ist sie dir zu leer, schalte oben auf online und fordere andere heraus.',
  'Zu weit zum Laufen? Ich kann mehr, als man mir ansieht. Bestell ein Taxi, steig ein und zeig mir auf der Karte dein Ziel.',
  'An den Orten der Stille wird nicht gekämpft. Da rolle nicht einmal ich hin.',
];

/** A file that somebody has lost. It lies where nobody passes by chance. */
export interface SecretFile { id: string; x: number; z: number; title: string; text: string }
export const FILES: readonly SecretFile[] = [
  { id: 'tor', x: -83, z: 309, title: 'Akte 1: Das Tor', text: 'Kostenvoranschlag für ein zweites Brandenburger Tor, falls das erste gerade gesperrt ist. Abgelehnt, weil dann beide gesperrt wären.' },
  { id: 'reichstag', x: -30, z: 46, title: 'Akte 2: Die Kuppel', text: 'Protokoll der kürzesten Sitzung aller Zeiten: vier Minuten. Drei davon waren die Begrüßung.' },
  { id: 'kanzleramt', x: -614, z: -130, title: 'Akte 3: Der Kaffee', text: 'Im Kanzleramt gibt es siebzehn Kaffeemaschinen. Zuständig sind vier Ministerien, entkalkt hat noch keines.' },
  { id: 'spree', x: 246, z: -126, title: 'Akte 4: Die Ente', text: 'Eine Ente auf der Spree gilt seit Jahren als Beobachterin. Sie beobachtet vor allem Brot.' },
  { id: 'tiergarten', x: -374, z: 366, title: 'Akte 5: Der Fuchs', text: 'Der Fuchs im Tiergarten hat mehr Ortskenntnis als jeder Ausschuss. Ein Beraterhonorar lehnt er ab, er nimmt Currywurst.' },
  { id: 'sony', x: -410, z: 1028, title: 'Akte 6: Das Dach', text: 'Das Dach am Potsdamer Platz sollte an einen Berg erinnern. Es erinnert die Hausverwaltung vor allem ans Fensterputzen.' },
  { id: 'leipziger', x: 178, z: 814, title: 'Akte 7: Der achteckige Tisch', text: 'Am Leipziger Platz wurde ein runder Tisch geplant. Nach acht Einwänden hatte er acht Ecken.' },
  { id: 'linden', x: 628, z: 334, title: 'Akte 8: Die Linden', text: 'Zählung der Linden unter den Linden: 306. Oder 298. Die Kommission zählt noch und bittet um Schatten.' },
  { id: 'friedrichstrasse', x: 740, z: -116, title: 'Akte 9: Der letzte Zug', text: 'Der letzte pünktliche Zug wurde hier 2019 gesehen. Hinweise nimmt jeder Schalter entgegen, der geöffnet hat.' },
  { id: 'gendarmenmarkt', x: 794, z: 694, title: 'Akte 10: Die zwei Dome', text: 'Beide Dome halten sich für den schöneren. Es wurde ein Vermittler bestellt. Er bevorzugt das Konzerthaus.' },
  { id: 'museumsinsel', x: 1210, z: -122, title: 'Akte 11: Das älteste Stück', text: 'Ältestes Ausstellungsstück der Museumsinsel: ein Bauantrag. Er ist sechstausend Jahre alt und in Bearbeitung.' },
];

type Spot = { readonly x: number; readonly z: number };
const nearest = <T extends Spot>(all: readonly T[], x: number, z: number, more: (e: T) => number = () => 0): T | null => all.reduce<T | null>((a, b) => (a && Math.hypot(a.x - x, a.z - z) + more(a) <= Math.hypot(b.x - x, b.z - z) + more(b) ? a : b), null);
/** Whom to fight next: near, and rather weak than strong. */
export const nextRival = (beaten: readonly string[], x: number, z: number): Rival | null => nearest(RIVALS.filter((r) => !beaten.includes(r.id)), x, z, (r) => r.skill * 500);
export const nextFile = (found: readonly string[], x: number, z: number): SecretFile | null => nearest(FILES.filter((f) => !found.includes(f.id)), x, z);
/** The next famous place of the tour, in front of its board. When all have been shown it begins again, but not where somebody already is. */
export function nextPlace(shown: readonly string[], x: number, z: number): (Spot & { id: string; title: string }) | null {
  const all = BOARDS.filter((b) => !b.calm).map((b) => ({ id: b.id, title: b.title, x: b.x + Math.sin(b.turn) * 2, z: b.z + Math.cos(b.turn) * 2 })), left = all.filter((b) => !shown.includes(b.id));
  return nearest(left.length ? left : all.filter((b) => Math.hypot(b.x - x, b.z - z) > 40), x, z);
}
