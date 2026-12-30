import { EGGS } from '../guide/eggs';

/** A place where something is new: where one stands to look at it (a quarter turn looks to +x), and what to try there. The admin gets them on the large map. */
export interface NewPlace { id: string; x: number; z: number; heading: number; title: string; text: string }
/** What an update has brought, for the page "Was ist neu". The newest comes first; the whole list is CHANGELOG.md. */
export interface News { version: string; title: string; points: readonly string[]; places: readonly NewPlace[] }

export const NEWS: readonly News[] = [
  {
    version: '0.18.0', title: 'Berlin wird größer',
    points: [
      'Berlin reicht jetzt bis zum Alexanderplatz und nach Kreuzberg, über den Landwehrkanal zum Halleschen Tor und zum Oranienplatz. Karte und Minikarte sind mitgewachsen.',
      'Zwölf neue Läden: Eisdiele, Friseur, Apotheke, Uhren, Haifischbecken, Robotertiere, Lampen, Musik, Pfandhaus, Reisebüro, Fitness und Stempel.',
      'Aufträge: Roboter und Passanten brauchen Deine Hilfe. Eilpost, Amtsrallye, Unterschriften und Fundbüro bringen Credits.',
      'Bürgeramt: Mit N oder dem Knopf 🏛️ einkaufen, handeln, eigene Aufträge ausschreiben und sehen, was die Stadt diese Woche schafft.',
      'Arena besitzen: Für 800 Credits gehört Dir eine Arena sieben Tage lang sicher. Wer dort kämpft, zahlt Eintritt, und Du verdienst mit.',
      'Lichtshow auf Stein: Gendarmenmarkt, Unter den Linden und die Ministerien tragen Aktenregen, goldene Risse, Lichtefeu, Uhrwerke und leuchtende Bögen.',
      'Gesten: Mit G oder dem Knopf 👋 winken, lachen, tanzen oder Muskeln zeigen. Alle in der Nähe sehen es.',
      'Straßenbahn, Wassertaxis und Polizeiboote: Am Alexanderplatz fährt die Ringbahn, auf der Spree und den Kanälen sind Boote unterwegs.',
      'Hochbahn: Über Kreuzberg fährt jetzt die Linie U0. Am Schild einsteigen, über den Kanal fahren und am nächsten Halt wieder raus.',
      'Neue Fahrzeuge: Die Kehrmaschine kehrt alles unter den Teppich, der Wahlkampfwagen verspricht alles, der Retro-Kleinwagen hatte zwölf Jahre Lieferzeit. Am Straßenrand steht jetzt ein Schwebebike zum Mitnehmen.',
      'Jedes Auto fahren: Unter ein Auto stellen, E drücken, einsteigen. Alle zehn Arten fahren sich anders, vom Rennwagen bis zum Linienbus, und bleiben für alle dort stehen, wo Du sie abstellst.',
      'Neue Fahrphysik: Gas, Bremse, Rückwärtsgang, Handbremse zum Driften und Turbo mit Umschalt. Dazu Leuchtspuren, Funken, Gischt, fliegende Formulare, Tacho, Dreck, Kratzer, Regentropfen und Aufkleber.',
      'Echter Lack: Alle Fahrzeuge spiegeln jetzt die Stadt um sie herum, mit Metallic-Lack, Klarlack, spiegelnden Scheiben, Regentropfen und Turbinenrädern. Auch Straßenbahn, Hochbahn, Boote und Schwebebike.',
      'Echte Technik: Die Fahrzeuge hängen in Federn, nicken beim Bremsen, schalten durch die Gänge und lenken mit den Vorderrädern. Hinter den Scheiben sitzt jemand am Steuer. Bremsen glühen, Dellen bleiben eine Weile und flicken sich mit Licht selbst.',
      'Neue Töne: Stadtbrummen, Wind, Regen, Spree und S-Bahn, eigene Motoren für jedes Fahrzeug und neue Stimmen für alle Figuren.',
      'Navigation: Auf der großen Karte einen Ort, einen Gegner oder irgendeinen Punkt antippen und die Route starten. Karte, Minikarte und Lichtpfeile auf der Straße zeigen den Weg.',
      'Berlin wächst weiter, nach Norden und Westen: Hauptbahnhof, Charité, Neue Synagoge, Hackesche Höfe und Volksbühne, dazu Tiergarten, Siegessäule, Schloss Bellevue und Lützowplatz. Karte und Minikarte zeigen alles.',
      'Geheimnisse: In allen Vierteln stehen zwanzig seltsame Dinge, die etwas können. Hinhören, hinsehen, ausprobieren. Rätsel und Belohnungen stehen im Bürgeramt unter Geheimnisse.',
      'Sechs neue Aufträge: Dienstwagenrallye, Driftprüfung, Taxischein mit eigenwilligen Fahrgästen, Beweisfoto, Verdächtige Drohne und Spurensuche.',
    ],
    places: [
      { id: 'fahren', x: 300, z: 283, heading: 1.6, title: 'Auto anhalten', text: 'Unter ein fliegendes Auto stellen und E drücken. Fahren, driften, Turbo zünden: Wie fühlt es sich an?' },
      { id: 'lack', x: 1000, z: 300, heading: 1.5, title: 'Spiegelnder Lack', text: 'Auf ein Auto warten oder einsteigen und langsam an den Läden vorbeifahren: Spiegeln Lack und Scheiben die Straße schön genug?' },
      { id: 'technik', x: 700, z: 500, heading: 1.5, title: 'Fahrzeuge mit Innenleben', text: 'Alle Fahrzeuge aus der Nähe ansehen: Innenraum, Lack und Schatten. Dann hart bremsen und einmal gegen eine Mauer fahren.' },
      { id: 'fernsehturm', x: 1985, z: -60, heading: 2.35, title: 'Fernsehturm', text: 'Steht jetzt wirklich da. Hinlaufen und nach oben sehen.' },
      { id: 'rathaus', x: 1950, z: 40, heading: 0.75, title: 'Rotes Rathaus', text: 'Neues Viertel: Fassade, Platz davor und Licht ansehen.' },
      { id: 'alexanderplatz', x: 2325, z: -300, heading: -2.2, title: 'Alexanderplatz', text: 'Neues Viertel: Passen Platz, Häuser und Verkehr?' },
      { id: 'nikolai', x: 1935, z: 300, heading: 0, title: 'Nikolaiviertel', text: 'Enge Gassen: Kommt man überall durch? An der Kirche bleibt es ruhig.' },
      { id: 'checkpoint', x: 758, z: 1285, heading: 0.1, title: 'Checkpoint Charlie', text: 'Neues Viertel im Süden: Kreuzung, Läden und Verkehr ansehen.' },
      { id: 'topographie', x: 235, z: 1316, heading: 0.6, title: 'Topographie des Terrors', text: 'Ein Gedenkort: Ist es dort wirklich ruhig, ohne Neon und Musik?' },
      { id: 'hallesches-tor', x: 836, z: 2338, heading: -0.54, title: 'Hallesches Tor', text: 'Kreuzberg: Fährt der Verkehr unter der Hochbahn durch, und kommt man ans Wasser?' },
      { id: 'hochbahn', x: 1801, z: 2316, heading: 0.9, title: 'Hochbahn Prinzenstraße', text: 'Am gelben Schild mit der Hochbahn fahren: Hält sie, und kommst Du gut wieder runter?' },
      { id: 'moeckernbruecke', x: 268, z: 2206, heading: -1.1, title: 'Möckernbrücke', text: 'Hier endet die Hochbahn im Bahnhof. Der Weiterbau ist vertagt.' },
      { id: 'oranienplatz', x: 2440, z: 1961, heading: 2.64, title: 'Oranienplatz', text: 'Der grüne Platz in Kreuzberg: Häuser, Läden und Passanten ansehen.' },
      { id: 'juedisches-museum', x: 1046, z: 1880, heading: 0.5, title: 'Jüdisches Museum Berlin', text: 'Ein ruhiger Ort: Bleibt es rund um das Museum ohne Neon und Musik?' },
      { id: 'konzerthaus', x: 935, z: 625, heading: -1.57, title: 'Konzerthaus', text: 'Auf dem Konzerthaus regnet es Akten. Bei den beiden Domen bleibt es ruhig.' },
      { id: 'zeughaus', x: 1229, z: 205, heading: 3.14, title: 'Zeughaus', text: 'Lichtshow auf der Fassade gegenüber: goldene Risse im Stein.' },
      { id: 'tram', x: 1910, z: -175, heading: -2.9, title: 'Straßenbahn', text: 'Ring ohne Ende: An der Haltestelle warten, bis die Bahn kommt. Weicht man ihr richtig aus?' },
      { id: 'boote', x: 640, z: -300, heading: -1, title: 'Boote auf der Spree', text: 'Wassertaxis und die Entenpolizei kommen alle paar Augenblicke vorbei.' },
      { id: 'schwebebike', x: 221, z: 300, heading: 2.4, title: 'Schwebebike und neuer Verkehr', text: 'Am Bordstein steht ein Schwebebike. Aufsteigen, Gas geben und auf den Verkehr achten: Wer findet Kehrmaschine und Wahlkampfwagen?' },
      { id: 'hauptbahnhof', x: -600, z: -552, heading: 3.14, title: 'Hauptbahnhof', text: 'Neues Viertel im Norden: Bahnhof, Vorplatz und Humboldthafen ansehen.' },
      { id: 'charite', x: 110, z: -700, heading: -2.8, title: 'Charité', text: 'Krankenhausviertel: Kommt man zwischen den Häusern überall durch?' },
      { id: 'synagoge', x: 1083, z: -604, heading: 2.75, title: 'Neue Synagoge', text: 'Ein ruhiger Ort: Bleibt es an der Synagoge und in der Großen Hamburger Straße ohne Neon und Musik?' },
      { id: 'hackesche-hoefe', x: 1674, z: -594.5, heading: -1.2, title: 'Hackesche Höfe', text: 'Rosenthaler Straße: Läden, Verkehr und Höfe ansehen.' },
      { id: 'volksbuehne', x: 2228.5, z: -796, heading: 2.62, title: 'Volksbühne', text: 'Rosa-Luxemburg-Platz: Theater, Platz und Straßen drumherum ansehen.' },
      { id: 'siegessaeule', x: -1952, z: 494, heading: -2.94, title: 'Siegessäule', text: 'Neues Viertel im Westen: Hinüber auf den Großen Stern und einmal rund um die Säule laufen.' },
      { id: 'bellevue', x: -1660, z: 163, heading: -1.92, title: 'Schloss Bellevue', text: 'Vom Schloss an der Spree entlang bis zum Haus der Kulturen der Welt laufen.' },
      { id: 'hkw', x: -965, z: 118, heading: 3.14, title: 'Haus der Kulturen der Welt', text: 'Dach, Wasserbecken und Weg am alten Stadtrand: Merkt man noch, wo die Stadt früher endete?' },
      { id: 'luetzowplatz', x: -1838, z: 1500, heading: 0, title: 'Lützowplatz', text: 'Botschaften, Landwehrkanal und Häuser im Südwesten ansehen.' },
    ],
  },
  { version: '0.17.0', title: 'Emojis in 3D', points: ['Vor jedem bewerteten Gebäude schwebt das Emoji, das dort gerade vorn liegt, mit eigener Lichtshow.', 'Die rechte Maustaste öffnet kein Menü des Browsers mehr.'], places: [] },
  { version: '0.16.0', title: 'Ein Berlin für alle', points: ['Alle sehen dieselben Passanten und Fahrzeuge, auch Taxis.', 'Orte bewerten und Ideen hinterlassen, mit B oder dem Knopf 👍💡.', 'Kämpfe der anderen sehen und zuschauen.'], places: [] },
];
/** The places of the newest update, for the map of the admin, who also gets the hidden things there. */
export const NEW_PLACES: readonly NewPlace[] = [...NEWS[0].places, ...EGGS.map(({ id, x, z, turn, title, riddle }) => ({ id: `geheim-${id}`, x: x + Math.sin(turn) * 2.3, z: z + Math.cos(turn) * 2.3, heading: turn + Math.PI, title, text: riddle }))];
