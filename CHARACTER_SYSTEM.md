# Figurensystem

## Aufbau

Jede Figur ist ein Eintrag in `src/game/characters/roster.ts`. Die Kampf-Engine enthält keine Sonderfälle für einzelne Figuren.

| Feld | Bedeutung |
| --- | --- |
| `name`, `alias` | Name und Fantasiename (Einstellung „Fantasienamen“) |
| `boss` | Endgegner der längeren Modi, kämpft dort mit der Boss-Regel (siehe [COMBAT_SYSTEM.md](COMBAT_SYSTEM.md)) |
| `model`, `look` | GLB-Datei sowie Haut, Augen, Haare, Brille, Kette; bei den neun neuen Figuren nur Augen und zweite Stofffarbe |
| `outfits` | Farben für Jacke, Hose, Hemd, Krawatte, Schuhe |
| `stats` | acht Werte von 1 bis 10, Summe immer 46 |
| `specials` | drei Spezialangriffe: neutral, Richtung, geduckt; `look` wählt den Effekt aus `effects/skills` |
| `combos` | Kombo-Routen, wahlweise mit eigenem Schlusstreffer |
| `finishers` | zwei bis drei Schlussworte |
| `stance`, `intro`, `victory`, `defeat` | Haltung und Szenen |
| `temper` | Temperament der Deckung: ruhig, fest, federnd, unruhig |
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
| **Donald Trump** | Der Golfplatzbesitzer | Boss · Kraft | Zollschranke, Abschlag, Goldreserve | Goldstandard, Fristlos |
| **Wladimir Putin** | Der Judoka | Boss · Konter | Der lange Tisch, Schlagschuss, Schwarzgurt | Väterchen Frost, Bitte Platz nehmen |
| **Wolodymyr Selenskyj** | Der Bühnenprofi | Boss · Tempo | Scheinwerfer, Tanzturnier, Mikrofonwurf | Konzertflügel, Rampenlicht |

Alle drei Bosse sind von Anfang an spielbar, dann aber ohne Boss-Regel. Ihre Angriffe spielen auf Golf, Judo, Eishockey, Showbühne und lange Tische an. Krieg, Kriegswaffen und Uniformen kommen nicht vor.

## Modelle

| | Neun neue Figuren | Sechs ältere Figuren |
| --- | --- | --- |
| Wer | Merkel, Scholz, Merz, Habeck, Söder, Weidel, Trump, Putin, Selenskyj | Baerbock, Lindner, Pistorius, Wagenknecht, Gysi, Lauterbach |
| Grundlage | gelieferte, unbewegliche 3D-Modelle | parametrischer Körper von MakeHuman (CC0) |
| Werkzeug | `tools/characters/sculpt` ([Ablauf](tools/characters/sculpt/README.md)) | `tools/characters/build_characters.py` mit Maßen aus `roster.json` |
| Dreiecke | rund 39.000 | 40.000 bis 49.000 |
| Knochen | 53 und 14 Hilfsknochen für Schultern, Ellbogen, Hüfte und Knie | 53 |
| Gesicht | vier Formen (Wut, Schmerz, Lächeln, offener Mund), Augen und Lider im Shader mit Blickrichtung und Blinzeln | fünf Formen einschließlich Blinzeln |
| Farbe | gebackene Textur, Jacke und zweite Stofffläche umfärbbar | Stoff, Haut und Haare einzeln einfärbbar |

**Ehrliche Einordnung:** Die neun neuen Figuren sind deutlich näher an den Vorbildern als die sechs älteren. Der Unterschied im Stil ist sichtbar, wenn beide Arten gegeneinander kämpfen. Mit passenden Modellen lassen sich die sechs auf demselben Weg ersetzen.

## Bewegung

Drei Quellen greifen ineinander:

1. **Aufnahmen echter Menschen** (`public/assets/motion`, 37 Ausschnitte): Schläge, Tritte und Würfe, Gesten und Tänze, Atmen, Federn, Rennen, Stürze und Aufstehen. `tools/motion/convert.mjs` überträgt sie auf das Skelett, `animation/motion.ts` spielt sie ab. Fehlt die Datei, springt das Spiel auf die gezeichneten Bewegungen zurück.
2. **Gezeichnete Posen** (`animation/clips.ts`): Deckung, Konter, Requisiten, einzelne Szenen, Putins Tanz (`life.ts`). Ein Clip besteht aus wenigen Posen mit Zeitangaben aus den Frame-Daten des Angriffs.
3. **Körperphysik und laufende Regeln**: Füße am Boden, Reaktion auf Treffer, nachschwingende Hände, Jacken und Haare, Blick zum Gegner, Gewichtsverlagerung, Ermüdung im letzten Drittel des Balkens, Lidschlag. Aufbau, Messwerte und offene Punkte stehen in [ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md).

Aufgenommene Schläge werden zeitlich so verzerrt, dass die Faust genau dann ankommt, wenn die Trefferzone aktiv wird (`animation/strikes.ts`). Die Simulation weiß nichts davon, deshalb ändert eine Aufnahme nie das Spielgefühl.

### Was der Körper nicht darf

`PoseRig` prüft jede Pose nach dem Zusammenmischen:

* **Arme und Beine bleiben außerhalb des Körpers und voneinander.** `Trunk` misst Bauch, Brust und Kopf jeder Figur am eigenen Netz, `limbs.ts` Arme und Beine. Nötig, weil die aufgenommenen Personen schlanker waren und keine Sakkos trugen.
* **Schultern, Ellbogen und Knie bleiben im menschlichen Bereich**, auch in der Geschwindigkeit.
* **Füße stehen auf dem Boden** und nicht darin oder darüber.
* **Kein Arm bleibt so stehen, dass er als verbotener Gruß gelesen werden kann** (§ 86a StGB). Ein einzelner gestreckter, erhobener Arm mit offener Hand wird gebeugt. Fäuste, beide Arme gleichzeitig, der Zeigefinger nach oben und angewinkelte Arme sind erlaubt. `tests/unit/rig.test.ts` spielt dazu alle Szenen, Angriffe und Aufnahmen mit allen Figuren ab und urteilt aus 24 Blickrichtungen.

Neue Posen und Aufnahmen laufen automatisch durch diese Prüfung.

### Neue Aufnahme einbauen

1. Ausschnitt in `tools/motion/clips.json` eintragen (Datei, Bildnummern, Drehung; die erste Zeile dort erklärt die Felder).
2. `MOCAP_DIR=<Ordner> node tools/motion/convert.mjs --only <name>` lädt und überträgt ihn.
3. Im Entwicklungsserver mit `tools/studio.html` ansehen, dann `npm run check:motion -- <figur>` und `npm test`.

## Neue Figur oder Ersatz eines Abbilds

1. Modell erzeugen: entweder ein fertiges 3D-Modell durch [tools/characters/sculpt](tools/characters/sculpt/README.md) schicken, oder einen Eintrag in `tools/characters/roster.json` anlegen und `build_characters.py` ausführen.
2. Eintrag in `roster.ts` schreiben.
3. `npm run assets:previews -- portrait_<id>` ausführen.
4. `npm test` prüft Summe der Werte, Dateien, Angriffe, Kombos und Armhaltungen, `npm run check:motion` alle Bewegungen am neuen Körper. `npm run balance` zeigt die Stärke.
5. Herkunft und Lizenz in [ASSET_REGISTER.md](ASSET_REGISTER.md) eintragen.

Zum Austausch eines Abbilds reicht es, `model`, `look`, `name` und das Porträt zu ändern. Spielstände und Kampfwerte bleiben gültig.
