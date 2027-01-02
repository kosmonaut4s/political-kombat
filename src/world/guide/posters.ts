/**
 * The avenue of election posters: holograms of invented offices along the street. Whoever looks away and back again finds another promise
 * there, with the same smile. Only the small print stays. Nothing here is what anybody has really promised.
 */
export const SMALL = 'Gilt bis zur Wahl.';
/** What is on a poster that has nothing left to promise; then it starts again. */
export const EMPTY = 'Uns fällt nichts mehr ein.|Wählen Sie uns trotzdem.';
/** Who smiles (a picture of faces.webp), for which office, in which of the HUES, and its promises: what is said, and what comes after it. */
export interface Office { face: string; name: string; hue: 0 | 1 | 2 | 3; says: readonly string[] }
export const OFFICES: readonly Office[] = [
  { face: 'm1', name: 'Amt für Zuversicht', hue: 2, says: ['Morgen wird besser.|Übermorgen erst recht.', 'Alles wird gut.|Näheres regelt ein Ausschuss.', 'Licht am Ende des Tunnels.|Der Tunnel wird verlängert.', 'Wir schauen nach vorn.|Hinten liegt noch was.', 'Zuversicht für alle.|Solange der Vorrat reicht.', 'Kopf hoch!|Die Decke ist neu.'] },
  { face: 'f1', name: 'Ministerium für Übermorgen', hue: 0, says: ['Wir digitalisieren das.|Das Faxgerät weiß Bescheid.', 'Die Zukunft beginnt.|Bitte nehmen Sie noch Platz.', 'Schnelles Netz für alle.|Das Kabel ist schon bestellt.', 'Wir denken in Jahrzehnten.|So lange dauert es auch.', 'Heute planen.|Übermorgen neu planen.', 'Die Zukunft kommt.|Sie steht noch im Stau.'] },
  { face: 'm2', name: 'Behörde für Bürokratieabbau', hue: 3, says: ['Weniger Formulare!|Der Antrag liegt bei.', 'Ein Amt weniger.|Dafür gründen wir ein neues.', 'Einfach. Digital.|In dreifacher Ausfertigung.', 'Wir streichen Paragraf 1.|Näheres regelt Paragraf 2.', 'Jedes zweite Formular fällt weg.|Das erste wird doppelt so lang.', 'Alles aus einer Hand.|Die Hand ist im Urlaub.'] },
  { face: 'f3', name: 'Amt für Wohnungen in Aussicht', hue: 1, says: ['Wohnungen für alle!|Besichtigung mit 400 anderen.', 'Jedem ein Dach.|Die Wände folgen.', 'Wir bauen!|Das Modell ist schon fertig.', 'Die Mieten sinken.|Der Keller ist noch frei.', 'Hier entstehen Wohnungen.|Bisher entstand dieses Plakat.', 'Mehr Platz zum Leben.|Bitte rücken Sie zusammen.'] },
  { face: 'm4', name: 'Bundesamt für Pünktlichkeit', hue: 0, says: ['Alle Züge pünktlich!|Ab wann, sagen wir rechtzeitig.', 'Sechs Minuten sind keine Verspätung.|Sieben prüfen wir.', 'Nie wieder Stau.|Wir nennen es jetzt Parken.', 'Ein Takt für alle.|Die Pausen sind länger.', 'Wir kommen an.|Der Tag steht noch nicht fest.', 'Wir sind pünktlich.|Die Uhr geht vor.'] },
  { face: 'f4', name: 'Ministerium für Entlastung', hue: 1, says: ['Sie werden entlastet.|Halten Sie so lange das hier.', 'Mehr Geld für alle.|Bitte hinten anstellen.', 'Wir sparen.|Fangen Sie schon mal an.', 'Keine neuen Schulden.|Die alten reichen noch.', 'Alles wird billiger.|Die Preise wissen es noch nicht.', 'Steuern runter!|Sie heißen jetzt Beiträge.'] },
  { face: 'm6', name: 'Amt für klare Worte', hue: 3, says: ['Ja.|Grundsätzlich. Im Prinzip.', 'Klare Kante!|Aus Sicherheitsgründen abgerundet.', 'Wir sagen, was ist.|Was war, wird geprüft.', 'Versprochen ist versprochen.|Mehr war nicht versprochen.', 'Ein Wort ist ein Wort.|Zwei sind ein Kompromiss.', 'Wir reden nicht um den heißen Brei.|Er ist inzwischen kalt.'] },
  { face: 'm7', name: 'Behörde für Bewährtes', hue: 2, says: ['Alles bleibt anders.|Wie immer.', 'Wir halten Kurs.|Wohin, steht im Anhang.', 'Erfahrung zählt.|Wir sind erst bei drei.', 'Früher war alles besser.|Wir machen es wieder früher.', 'Neue Ideen!|Gut abgelagert.', 'Wir bleiben dabei.|Wobei, wird noch geklärt.'] },
];

/** Seconds that a promise has to have been in the picture, and then out of it, before another one is there. */
export const READ = 0.5, AWAY = 0.45;
/** What one poster promises right now. It only changes while nobody looks. */
export class Promises {
  /** -1: nothing left */ at: number; private first: number; private seen = 0; private away = 0;
  constructor(private readonly many: number, start = 0) { this.at = this.first = start % many; }
  /** `looked`: it was in the last picture. True when there is another one now. */
  update(dt: number, looked: boolean): boolean {
    if (looked) { this.seen += dt; this.away = 0; return false; }
    if (this.seen < READ || (this.away += dt) < AWAY) return false;
    this.next(); return true;
  }
  /** The next one; after the last of them it has run dry, and then it begins again. */
  next(): void { const n = this.at < 0 ? this.first : (this.at + 1) % this.many; this.at = this.at >= 0 && n === this.first ? -1 : n; this.seen = this.away = 0; }
}

/** The middle of the park path that runs over the lawn beside the street, straight towards the Victory Column. */
const PATH: readonly (readonly [x: number, z: number])[] = [[-1292, 443.6], [-1316, 446], [-1332, 446.4], [-1356, 446.8], [-1380, 447.7], [-1404, 448.4]];
export const midAt = (x: number): number => { let i = 1; while (i < PATH.length - 1 && PATH[i][0] > x) i++; const [[a, p], [b, q]] = [PATH[i - 1], PATH[i]]; return p + ((q - p) * (x - a)) / (b - a); };
/** Where somebody comes onto it, with the whole avenue ahead; and where the sign hangs over it. */
export const ENTRY = { x: -1290, z: 443.3, heading: -1.5 } as const, GATE = { x: -1297, high: 4.9 } as const;
/** Metres from the middle of the path to a poster, how far it is turned from those who come towards the path, and how close one has to be to ask. */
const ASIDE = 4.7, TURNED = 0.6, CLOSE = 4.6;
/** In pairs, in the order in which somebody passes them. `turn`: its front looks to +z at 0, as everywhere. */
export interface Poster { x: number; z: number; turn: number; office: Office; /** which of its promises is there first */ start: number }
export const POSTERS: readonly Poster[] = OFFICES.map((office, i) => { const x = -1305 - 26 * (i >> 1), side = i % 2 ? -1 : 1; return { x, z: midAt(x) + side * ASIDE, turn: Math.PI / 2 + side * TURNED, office, start: (i * 5 + 2) % office.says.length }; });
/** The one that somebody at this place can ask, or -1. */
export function closest(x: number, z: number): number { let best = -1, far = CLOSE; for (const [i, p] of POSTERS.entries()) { const d = Math.hypot(p.x - x, p.z - z); if (d < far) { far = d; best = i; } } return best; }
/** All that can be promised here. */
export const ALL = OFFICES.reduce((n, o) => n + o.says.length, 0);
