# Figurensystem

## Aufbau

Jede Figur ist ein Eintrag in `src/game/characters/roster.ts`. Die Kampf-Engine enthält keine Sonderfälle für einzelne Figuren.

| Feld | Bedeutung |
| --- | --- |
| `name`, `alias` | Name und Fantasiename (Einstellung „Fantasienamen“) |
| `model`, `look` | GLB-Datei sowie Haut, Augen, Haare, Brille, Kette |
| `outfits` | Farben für Jacke, Hose, Hemd, Krawatte, Schuhe |
| `stats` | acht Werte von 1 bis 10, Summe immer 46 |
| `specials` | drei Spezialangriffe: neutral, Richtung, geduckt |
| `combos` | Kombo-Routen, wahlweise mit eigenem Schlusstreffer |
| `finishers` | zwei bis drei Schlussworte |
| `stance`, `intro`, `victory`, `defeat` | Haltung und Szenen |
| `voice` | Grundton der synthetischen Rufe in Hertz, keine Nachahmung einer echten Stimme |

Die Werte sind reine Spielwerte. Weil alle dieselbe Summe haben, wird niemand politisch bewertet. Ein Test prüft das.

## Figuren

| Figur | Fantasiename | Stil | Spezialangriffe | Schlussworte |
| --- | --- | --- | --- | --- |
| Angela Merkel | Die Altkanzlerin | Konter | Alternativlos, Große Koalition, Der ruhige Konter | Merkel-Macht, Endgültiger Kanzler-Konter, Euro-Exit |
| Olaf Scholz | Der Schweiger | Konter | Erinnerungslücke, Der stille Konter, Kanzlerblock | Scholz-Schock, Ampel-Aus |
| Friedrich Merz | Der Sauerländer | Kraft | Kanzleransage, Richtungswechsel, Wirtschaftshammer | Merz-Macht, Schwarzfels-Schlag |
| Robert Habeck | Der Küstenphilosoph | Distanz | Energiewende, Windstoß, Heizhammer | Klima-Kollaps, Wärmepumpen-Regen |
| Markus Söder | Der Landesvater | Kraft | Bier-Boost, Brezn-Schlag, Freistaat-Defensive | Bayern-Ultimatum, Weiß-blauer Donner |
| Alice Weidel | Die Ökonomin | Druck | Freiheitsschlag, EU-Exit, Marktwirtschaft | Grenzenlos, Kurssturz |
| Annalena Baerbock | Die Weltreisende | Tempo | Diplomatenpass, 360-Grad-Wende, Trampolin | 360-Grad-Finale, Diplomatische Eiszeit |
| Christian Lindner | Der Selbstoptimierer | Tempo | Schuldenbremse, Überholspur, Koalitionsflucht | Schwarze Null, Vollbremsung |
| Boris Pistorius | Der Verteidiger | Allrounder | Marschbefehl, Dienstappell, Sondervermögen | Zeitenwende, Sonderzustellung |
| Sahra Wagenknecht | Die Dissidentin | Technik | Talkshow-Monolog, Neugründung, Widerspruch | Bündnisbruch, Abmoderiert |
| Gregor Gysi | Der Anwalt | Technik | Pointe, Zwischenruf, Aktenlage | Schlusspointe, Redezeit abgelaufen |
| Karl Lauterbach | Der Professor | Distanz | Studienlage, Nächste Welle, Salzverbot | Studienberg, Booster |

## Modelle

Die Modelle entstehen aus dem parametrischen Körper von MakeHuman (CC0). `tools/characters/build_characters.py` liest die Maße aus `roster.json`, formt Körper und Gesicht, setzt Anzug, Schuhe und Haare an und schreibt je Figur eine GLB-Datei mit 53 Knochen und fünf Gesichtsformen (Wut, Schmerz, Lächeln, Blinzeln, offener Mund).

**Ehrliche Einordnung:** Das sind stilisierte Figuren, die an die Vorbilder erinnern. Es sind keine fotorealistischen Abbilder und keine fertigen Modelle auf dem Stand großer Studioproduktionen. Dafür bräuchte es Arbeit von Hand in einem 3D-Programm und geklärte Bildnisrechte.

## Animation

Alle Bewegungen sind selbst geschrieben. Ein Clip besteht aus wenigen Posen (`animation/pose.ts`) mit Zeitangaben aus den Frame-Daten des Angriffs; dadurch passen Bild und Trefferzone immer zusammen. Hände und Füße werden mit inverser Kinematik gesetzt.

## Neue Figur oder Ersatz eines Abbilds

1. Eintrag in `tools/characters/roster.json` anlegen und die GLB-Datei erzeugen, oder ein eigenes Modell mit denselben Knochennamen nach `public/assets/characters` legen.
2. Eintrag in `roster.ts` schreiben.
3. `npm run assets:previews -- portrait_<id>` ausführen.
4. `npm test` prüft Summe der Werte, Dateien, Angriffe und Kombos. `npm run balance` zeigt die Stärke.

Zum Austausch eines Abbilds reicht es, `model`, `look`, `name` und das Porträt zu ändern. Spielstände und Kampfwerte bleiben gültig.
