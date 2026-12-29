# Figurensystem

## Aufbau

Jede Figur ist ein Eintrag in `src/game/characters/roster.ts`. Die Kampf-Engine enthält keine Sonderfälle für einzelne Figuren.

| Feld | Bedeutung |
| --- | --- |
| `name`, `alias` | Name und Fantasiename (Einstellung „Fantasienamen“) |
| `boss` | Endgegner der längeren Modi, kämpft dort mit der Boss-Regel (siehe [COMBAT_SYSTEM.md](COMBAT_SYSTEM.md)) |
| `model`, `look` | GLB-Datei sowie Augenfarbe (`iris`), zweite umfärbbare Stofffläche (`second`: Krawatte oder Hose), Wimpern (`lashes`), Farbe des Brillengestells (`glasses`), Farbe des Uhrenarmbands (`watch`, siehe „Armbanduhr“) und die Hände (`hands`, siehe „Hände“) |
| `outfits` | Farben für Jacke, Hose, Hemd, Krawatte, Schuhe |
| `stats` | acht Werte von 1 bis 10, Summe immer 46 |
| `specials` | drei Spezialangriffe: neutral, Richtung, geduckt; `look` wählt den Effekt aus `effects/skills` |
| `combos` | Kombo-Routen, wahlweise mit eigenem Schlusstreffer |
| `finishers` | zwei bis drei Schlussworte |
| `stance`, `intro`, `victory`, `defeat` | Haltung und Szenen |
| `temper` | Temperament der Deckung: ruhig, fest, federnd, unruhig |
| `MANNERS` in `cinematic/manners.ts` | Gangart, zwei bis drei Ruhehaltungen, Gesten, Verhalten nach einer Niederlage, Gesichtsausdruck |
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
| Boris Pistorius | Der Verteidiger | Allrounder | Marschbefehl, Dienstappell, Eilbeschaffung | Zeitenwende, Sonderzustellung |
| Sahra Wagenknecht | Die Dissidentin | Technik | Talkshow-Monolog, Neugründung, Widerspruch | Bündnisbruch, Abmoderiert |
| Gregor Gysi | Der Anwalt | Technik | Pointe, Zwischenruf, Aktenlage | Schlusspointe, Redezeit abgelaufen |
| Karl Lauterbach | Der Professor | Distanz | Studienlage, Nächste Welle, Salzverbot | Studienberg, Booster |
| **Donald Trump** | Der Golfplatzbesitzer | Boss · Kraft | Zollschranke, Abschlag, Goldreserve | Goldstandard, Fristlos |
| **Wladimir Putin** | Der Judoka | Boss · Konter | Der lange Tisch, Schlagschuss, Schwarzgurt | Väterchen Frost, Bitte Platz nehmen |
| **Wolodymyr Selenskyj** | Der Bühnenprofi | Boss · Tempo | Scheinwerfer, Tanzturnier, Mikrofonwurf | Konzertflügel, Rampenlicht |

Alle drei Bosse sind von Anfang an spielbar, dann aber ohne Boss-Regel. Ihre Angriffe spielen auf Golf, Judo, Eishockey, Showbühne und lange Tische an. Krieg, Kriegswaffen und Uniformen kommen nicht vor.

### Die eigene Figur der Story

Die Story spielt man mit einer sechzehnten, erfundenen Figur. Sie entsteht im Editor (`#/story/figur`) aus zwei Körpern, je drei Gesichtern, fünf Frisuren, drei Outfits und einigen Farben. `storyAvatar.ts` macht daraus einen gewöhnlichen Figureneintrag mit der Kennung `storyhero`: Schulterstoß, Drehtritt, Aufwärtshaken, drei Kombos und ein Schlusswort. Sie steht nicht in `roster.ts`, deshalb gibt es sie nur in der Story, nicht online und nicht in den anderen Modi. Ihre Modelle kommen aus MakeHuman-Formdaten (CC0) und haben mit den fünfzehn Modellen nichts zu tun, siehe [tools/characters/story](tools/characters/story/README.md).

## Modelle

Alle fünfzehn Figuren sind aus gelieferten, unbeweglichen 3D-Modellen entstanden und laufen durch dieselben Werkzeuge: `tools/characters/sculpt` ([Ablauf](tools/characters/sculpt/README.md)).

| | Erste Lieferung | Zweite Lieferung | Lindner |
| --- | --- | --- | --- |
| Wer | Merkel, Scholz, Merz, Habeck, Söder, Weidel, Trump, Putin, Selenskyj | Baerbock, Wagenknecht, Pistorius, Gysi, Lauterbach | Lindner |
| Geliefert | feines Netz mit Farben | feines Netz mit Farben | grobes Netz (6.932 Dreiecke) mit Normalmap, **ohne Farben** |
| Eigenes daran | Mundraum, Zähne, Skelett, Gesichtsformen; seit 0.5.2 neue Bindung an den Schultern, getrennte Ärmel, neue Ärmelenden | dazu Brillen als eigenes Netz, Baerbocks Haar als eigenes Netz | dazu verfeinertes Netz und **alle Farben**, gemalt mit `paint.py` |

| Gemeinsam | |
| --- | --- |
| Dreiecke | 32.900 bis 36.600 ohne Hände; dazu in der feinsten Stufe 14.432 je Hand, die nur aus der Nähe zu sehen ist |
| Knochen | 53 und 14 Hilfsknochen für Schultern, Ellbogen, Unterarme, Hüfte und Knie; für die Hände kommen im Spiel 26 weitere Hilfsknochen dazu |
| Gesicht | vier Formen (Wut, Schmerz, Lächeln, offener Mund), Augen und Lider im Shader mit Blickrichtung und Blinzeln |
| Farbe | gebackene Textur, Jacke und zweite Stofffläche umfärbbar. Hemd, Schuhe, Haut und Haare behalten in jedem Outfit ihre Farbe |
| Stoff | Jackensaum und langes Haar schwingen mit und legen sich auf den Boden, statt hineinzusinken (`cloth.ts`). Wo der Stoff unter gehobenen Armen stark gedehnt oder umgeschlagen ist, bestimmt im Shader (`sculpt.ts`) die Fläche selbst das Licht |
| Größe | 1,6 bis 2,1 MB je Figur mit Texturen, dazu einmal 0,5 MB für die Hände aller |

### Hände

Alle fünfzehn Figuren tragen dieselbe fein modellierte Hand, jede in ihrer eigenen Größe. Sie liegt als `public/assets/characters/hands.glb` im Spiel (0,4 MB), dazu drei Texturen `hands_c`, `hands_m` und `hands_n` für Farbe, Glanz und Relief. In LOW entfällt das Relief. Herkunft und Lizenz: [ASSET_REGISTER.md](ASSET_REGISTER.md).

`wearHands` in `characters/hands.ts` zieht sie einer Figur an, sobald ihr Modell geladen ist:

1. Die Datei enthält eine linke Hand in zwei Ausführungen, kräftig und schlank. Beide werden nach `build` gemischt, auf `length` gebracht und für rechts gespiegelt.
2. Die Fingerknochen der Figur rücken an die Knöchel der neuen Hand. Dadurch beugt sich jeder Finger dort, wo er seine Gelenke hat.
3. Dazu kommen 13 Hilfsknochen je Hand, damit Gelenke beim Beugen nicht einfallen.
4. Beide Hände sind zusammen ein eigenes Netz (`m_hands`) mit eigenem Skelett aus 58 Knochen. 32 davon gehören der Figur, die übrigen sind die Hilfsknochen.

Sechs Detailstufen mit 14.432, 5.103, 1.972, 952, 510 und 143 Dreiecken je Hand werden wie beim Körper nach der Größe im Bild gewählt. Sie weichen um 0 bis 5 mm von der feinsten ab. Haut und Nägel werden getrennt vereinfacht: Ein zu grober Nagel bekäme dunkle Flecken.

Was zur Figur gehört, steht im Roster unter `look.hands`:

| Feld | Bedeutung |
| --- | --- |
| `length` | Meter vom Handgelenk bis zur Spitze des Mittelfingers |
| `build` | 0 schlank bis 1 breit |
| `wear` | Falten und Adern, 0,35 jung bis 0,95 alt |
| `tone` | Hautton, passend zum Gesicht |

| Figur | Handlänge | Anteil an der Körpergröße |
| --- | --- | --- |
| Merkel | 17,0 cm | 10,3 % |
| Scholz | 18,4 cm | 10,6 % |
| Merz | 20,6 cm | 10,5 % |
| Habeck | 19,4 cm | 10,6 % |
| Söder | 20,6 cm | 10,7 % |
| Weidel | 18,4 cm | 10,3 % |
| Baerbock | 17,6 cm | 10,2 % |
| Lindner | 19,2 cm | 10,5 % |
| Pistorius | 19,0 cm | 10,7 % |
| Wagenknecht | 17,3 cm | 10,2 % |
| Gysi | 18,0 cm | 10,5 % |
| Lauterbach | 19,0 cm | 10,5 % |
| Selenskyj | 18,6 cm | 10,7 % |
| Putin | 18,6 cm | 10,7 % |
| Trump | 20,0 cm | 10,4 % |

### Armbanduhr

Lindner trägt links eine Uhr mit dunklem Lederband, Stahlgehäuse, Stundenstrichen und zwei Zeigern. Sie entsteht ganz im Code (`wearWatch` in `characters/watch.ts`), ohne Modelldatei und ohne Markennamen. Wer im Roster `look.watch` mit einer Bandfarbe hat, bekommt sie angezogen, sobald die Hände sitzen:

1. Band und Gehäuse liegen auf der Haut von `m_hands`, so wie sie gemessen wird. Das Gehäuse sitzt dort, wo der Ärmel endet, sodass die Manschette einen Teil verdeckt.
2. Jede Ecke des Bands folgt den Hilfsknochen `fore_h_l`, `wrist_h_l` und `hand_l` wie die Haut darunter. Das Gehäuse bleibt in einem Stück und folgt der Haut unter seiner Mitte.
3. Sie ist ein eigenes Netz (`m_watch`) mit einem Material, also ein zusätzlicher Zeichenaufruf in jeder Qualitätsstufe. Die drei Detailstufen haben 488, 212 und 76 Dreiecke. Ist sie im Bild nur noch zwei bis drei Pixel groß, wird sie nicht mehr gezeichnet.

Das sind übliche Verhältnisse für die Spielfiguren und keine Messungen an den dargestellten Personen. Wie sich die Finger bewegen, steht in [ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md).

### Schultern und Ärmel

* **Bindung:** Die Ausgangslage der Modelle sind hängende Arme. Die gelieferten Modelle stehen in Kampfhaltung; bis 0.5.1 waren sie auch so gebunden. Warum das die Schultern verformt hat, steht in [ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md).
* **Getrennte Ärmel:** Bei Merkel, Scholz, Merz, Trump, Putin, Selenskyj und Lindner waren Ärmel und Jacke auf beiden Seiten zusammengewachsen, bei Söder, Habeck, Weidel und Lauterbach mindestens links. Sie sind unter der Achsel getrennt, die Innenseiten haben eigenen Stoff. Bei Baerbock, Wagenknecht, Pistorius und Gysi waren sie schon getrennt.
* **Ärmelenden:** neuer Saum mit Futter bei allen. Darunter eine Hemdmanschette bei Scholz, Merz, Habeck, Söder, Weidel, Putin, Trump, Lindner, Gysi, Lauterbach und Pistorius, ein Strickbündchen bei Selenskyj, ein glatter Ärmel bei Merkel, Baerbock und Wagenknecht.

Die Hände entstehen in [tools/characters/hands](tools/characters/hands/README.md), Ärmel und Schultern in [tools/characters/sculpt](tools/characters/sculpt/README.md); der Ablauf steht jeweils in der README. Danach muss immer `npm run assets:figures` laufen: Es rechnet Detailstufen und Körpermaße neu in die Figurendateien. Hat sich das Netz geändert, kommt danach `npm run assets:touch -- <id>` und legt die Hände dieser Figur neu an ihren Körper an. Tests melden, wenn eins von beiden vergessen wurde.

**Früherer Weg:** Bis Version 0.3 waren Baerbock, Wagenknecht, Pistorius, Gysi, Lauterbach und Lindner parametrische MakeHuman-Körper (CC0). Dieser Weg bleibt als Ersatz erhalten, falls ein geliefertes Modell nicht verwendet werden darf: `tools/characters/build_characters.py` baut Figur und Texturen aus `roster.json`, `src/game/characters/materials.ts` stellt sie dar, sobald `look` die Felder von `CharacterLook` enthält. Die alten Werte für `look` und die fertigen Dateien stehen im Commit `61d7c2b`.

## Bewegung

Drei Quellen greifen ineinander:

1. **Aufnahmen echter Menschen** (`public/assets/motion`, 57 Ausschnitte): Schwünge und Würfe mit Requisiten, Gesten und Tänze, 17 Gangarten, drei Arten zu rennen, Atmen, Federn, Stürze und Aufstehen. `tools/motion/convert.mjs` überträgt sie auf das Skelett, `animation/motion.ts` spielt sie ab. Fehlt die Datei, springt das Spiel auf die gezeichneten Bewegungen zurück.
2. **Gezeichnete Posen** (`animation/clips.ts`): Grundschläge und Tritte, die Grundhaltung jeder Figur, Deckung, Konter, Würfe, einzelne Szenen, Putins Tanz (`life.ts`). Ein Clip besteht aus wenigen Posen mit Zeitangaben aus den Frame-Daten des Angriffs.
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

1. Ausschnitt in `tools/motion/clips.json` eintragen (Datei, Bildnummern, Drehung; die erste Zeile dort erklärt die Felder). Eine Gangart bekommt zusätzlich `tidy`, damit `tools/motion/gait.mjs` ihre Beine richtet.
2. `MOCAP_DIR=<Ordner> node tools/motion/convert.mjs --only <name>` lädt und überträgt ihn.
3. Im Entwicklungsserver mit `tools/studio.html` ansehen, dann `npm run check:motion -- <figur>` und `npm test`.

## Fertige Helden

Statt der selbst gebauten Figur kann man in Berlin, in den Straßenkämpfen und in der Story einen fertigen Helden spielen. Es gibt drei Arten, die Auswahl schreibt sie über jede Karte: Fantasy mit Viktoria, Nyra (`elfe`), Balduin Bär (`baer`), Gräfin Nox (`vampir`) und Ignaz Glut (`drache`), Cyber mit Kai 9 (`cyborg`) und den Zirkus, siehe [Die Zirkusfiguren](#die-zirkusfiguren). Wer im Spiel ist, sagt `HEROES` in `heroes/index.ts`. Alle sind erfunden.

* **Eintrag:** `src/game/characters/heroes/<id>.ts` mit Werten (Summe `STAT_BUDGET`), drei Fähigkeiten, Schlussangriff, Haltung und Gesten.
* **Im Spiel** bleibt es die eigene Figur: `avatarConfig` gibt jedem Helden die Kennung `storyhero`, damit Story, Straßen und Filme ihn finden. Der Spielstand merkt sich nur `hero`; die selbst gebaute Figur bleibt daneben erhalten, unbekannte Namen werden übergangen.
* **Modell:** `public/assets/heroes/<id>.glb` bringt seine Materialien mit (`own.ts`) und wird erst geladen, wenn jemand den Helden wählt.

### Vertrag für die Modelldatei

| Was | Regel |
| --- | --- |
| Skelett | genau die 53 Knochen der Spielfiguren an den Stellen aus `base.glb`, ohne Drehung und Skalierung. Meter, y nach oben, Blick nach +z, Sohlen auf 0 |
| Eigene Knochen | für Flügel, Schweif, Ohren: Name `x_…`, an einem der 53 befestigt, Eigenschaft `swing` = Grad um x, y und z, Sekunden je Schwingung, Versatz 0 bis 1 |
| Netze | höchstens 9, Name `m_…`, je genau ein Material, höchstens vier Gewichte je Ecke |
| Namen mit Wirkung | `m_skin`: Licht scheint durch. `m_eyes`, `m_brows`, `m_lashes`, `m_teeth`: kein Schatten. `m_hair…` hängt und schwingt, `m_suit…` schwingt am Saum. `m_x_…` gehört nicht zum Körper, Arme und Beine weichen ihm nicht aus |
| Stoff | `_SWAY` je Ecke: 0 fest bis 1 frei |
| Gesicht | Formen `angry`, `pain`, `smile`, `blink`, `open`; ohne `blink` und `open` geht es nicht |
| Material | Farbe, Relief, Metall und Rauheit, Leuchten bis Stärke 4. Alpha `MASK` für Haar und Federn, `BLEND` nur für Brauen und Wimpern. Kein Glas, kein Klarlack, kein Schillern. Metall mit Rauheit 0,18 bis 0,5, sonst wird es nachts schwarz |
| Hände | fünf Finger, damit Fäuste und Gesten stimmen; Krallen dürfen darauf sitzen |
| Größe | höchstens 45.000 Dreiecke, Bilder bis 1024 × 1024 (die Haut 2048), 3 MB je Datei; alle Helden zusammen samt ihren Bildern für die Auswahl 26 MB (`content.test.ts`) |

### Von der Beschreibung zur Datei

1. `python tools/characters/heroes/base.py <id>` baut aus `<id>.json` (Körpermaße, Haut, übernommene Teile) den Körper `base.glb`. Die Quellen liegen nicht im Repository; ihren Ordner nennt `PK_HEROES` oder die Datei `.work` neben dem Skript.
2. `tools/characters/heroes/<id>.py` baut Gewand, Rüstung, Haar und alle Bilder und schreibt `<id>_raw.glb`. Der Aufruf steht oben in jedem Skript; meist läuft es in Blender, der Drache braucht nur Python.
3. `python tools/characters/heroes/pack.py <roh.glb> public/assets/heroes/<id>.glb` bringt die Datei in die Form des Spiels und prüft den Vertrag. Bei `WRONG:` wurde nichts geschrieben.
4. `npm run assets:figures -- <id>` rechnet Detailstufen und Körpermaße hinein. Ohne diesen Schritt schlägt der Test fehl.
5. In `tools/studio.html` ansehen, dann `npm test`: `heroes.test.ts` prüft Werte, Vertrag, Sohlen und Hände.

**Noch ein Held:** Eintrag schreiben und in `HEROES` (`heroes/index.ts`) aufnehmen, die fünf Schritte gehen, mit `npm run assets:previews -- hero_<id>` das Bild für die Auswahl aufnehmen, Herkunft in [ASSET_REGISTER.md](ASSET_REGISTER.md) eintragen. Teile unter CC BY gehören zusätzlich in `public/assets/heroes/CREDITS.txt`. Die Auswahl ist für elf Helden und die eigene Figur eingerichtet, also für zwölf Karten; eine dreizehnte braucht in `src/components/heroes/heroes.css` eine dritte Reihe, und die Summe aller Helden in `content.test.ts` wächst mit.

### Die Zirkusfiguren

Die dritte Art neben Fantasy und Cyber ist der politische Zirkus. Im Eintrag steht dafür `circus: true` und `fantasy: false`, die Auswahl schreibt dann „Zirkus“ über die Karte.

Es sind erfundene Typen, keine wirklichen Personen: Gemeint ist immer eine Rolle im Betrieb, nie ein Mensch, und keine der Figuren darf einem ähnlich sehen. Zu den Regeln für alle Figuren (kein Krieg, keine Kriegswaffen, Slapstick ohne Blut) kommen für sie diese:

* **Keine Uniform** und nichts, was wie eine aussieht: keine Schulterstücke, keine Orden, keine Tressen.
* **Kein Gruß:** keine Armhaltung, die man für einen verbotenen Gruß halten könnte, also nie ein gestreckt erhobener Arm. Statt der erhobenen Faust, die jeder andere Held der Story zeigt, zeigen sie deshalb ihre eigenen Gesten (`manner` in `heroConfig`, `heroes/index.ts`). Als Geste taugen weder `fistup`, `point`, `salute` noch `wave`, auch nicht als Ersatz ohne die Aufnahmen (aus `explain` wird dann `point`), und als Finisher keine Falltür (`trapdoor`), deren Sieger mit gestrecktem Arm auf den Gegner zeigt. `tests/unit/heroes.test.ts` prüft das.
* **Nichts zum Fürchten:** freundliche, alberne Zirkusleute, kein Horrorclown.
* **Keine Partei** wird genannt, weder im Namen noch in Spruch, Beschreibung oder Angriff.

Entworfen wurden fünf; im Spiel sind die, die in `HEROES` stehen. Der Witz steckt jeweils in Name, Spruch und den Namen der Angriffe:

* **Fanny Farbenspiel** (`farbenspiel`), Harlekin der Koalitionen: Ihr Kostüm trägt Rot, Gelb und Grün auf einmal und knirscht an jeder Naht, der schwarze Flicken für das nächste Bündnis ist schon angenäht; die Angriffe gehen den Weg einer Koalition von der Sondierung über den Koalitionsbruch bis zur Neuwahl.
* **Pierrot Sprechzettel** (`sprechzettel`), Regierungssprecher als Pantomime: Er sagt nichts, aber das ausführlich und vom Zettel („Kein Kommentar“, „Sprachregelung“, „Dementi“), und am Ende steht ein Hintergrundgespräch, aus dem niemand zitieren darf.
* **Direktor Drehtür** (`drehtuer`), Zirkusdirektor mit besten Kontakten: Er wechselt zwischen Ausschuss und Aufsichtsrat wie durch eine Drehtür; „Karenzzeit“ heißt die Wartefrist vor dem neuen Posten, „Nebeneinkunft“, was dabei abfällt.
* **Lutz Luftikus** (`luftikus`), Ballonclown im Dauerwahlkampf: An jedem Ballon hängt ein Versprechen („Wahlgeschenk“, „Luftnummer“, „Heiße Luft“), und beim Kassensturz nach der Wahl ist die Luft raus.
* **Marionetta Linientreu** (`linientreu`), Marionette aus der dritten Reihe: die Hinterbänklerin, die abstimmt, wie man sie hält („Fraktionszwang“, „Hammelsprung“), obwohl sie die Fäden längst durchgeschnitten hat; ihr Schlussangriff ist die „Gewissensfrage“.

## Neue Figur oder Ersatz eines Abbilds

1. Modell erzeugen: ein fertiges 3D-Modell durch [tools/characters/sculpt](tools/characters/sculpt/README.md) schicken. Ohne Vorlage geht auch der frühere Weg über `tools/characters/roster.json` und `build_characters.py`.
2. Eintrag in `roster.ts` schreiben, mit `look.hands`: Handlänge rund 10,2 bis 10,7 % der Körpergröße.
3. `npm run assets:figures -- <id>`, dann `npm run assets:touch -- <id>` und `npm run assets:previews -- portrait_<id>` ausführen. Dazu gehören ein eigener Stand in `animation/stands.ts` und Ruhehaltungen in `cinematic/manners.ts`.
4. `npm test` prüft Summe der Werte, Dateien, Angriffe, Kombos, Hände und Armhaltungen, `npm run check:motion` alle Bewegungen am neuen Körper. `npm run balance` zeigt die Stärke.
5. Herkunft und Lizenz in [ASSET_REGISTER.md](ASSET_REGISTER.md) eintragen.

Zum Austausch eines Abbilds reicht es, `model`, `look`, `name` und das Porträt zu ändern. Spielstände und Kampfwerte bleiben gültig.
