# Asset-Register

Jede ausgelieferte Datei unter `public/assets` steht hier mit Herkunft und Lizenz. Ein Test (`tests/unit/content.test.ts`) schlägt fehl, sobald eine Datei fehlt.

**Grundregel:** keine Fotos, keine Scans, keine Musik Dritter, keine Aufnahmen oder Nachahmungen echter Stimmen. Fremdes Material kommt nur mit bekannter Herkunft ins Spiel; was davon noch zu belegen ist, steht unter „Offene Punkte“.

## Fiktive Story-Figuren

| Dateien | Herkunft und Bearbeitung | Lizenz |
| --- | --- | --- |
| `assets/story/*` | Sechs original kombinierte erwachsene Gesichter mit austauschbaren Haaren und Kleidungsnetzen, auf Basis von MakeHuman/MPFB; Vorlagenbilder aus diesen Figuren gerendert, `plenum.webp` aus der vorhandenen Arena-Vorschau `arena_bundestag.webp`, `profile.svg` als eigene Fallback-Grafik | MakeHuman-Daten CC0 1.0; Spielgrafiken wie unten |
| `assets/textures/skin_young_*.webp`, `assets/textures/hair_*.webp`, `assets/textures/eye_brown.webp`, `assets/textures/brow_eyebrow001.webp`, `assets/textures/lashes.webp`, `assets/textures/teeth.webp`, `assets/textures/shoes.webp`, `assets/textures/suit_*.webp`, `assets/textures/fabric_normal.webp` | MakeHuman/MPFB-Texturen, für Farben, Materialmasken und vorhandenen Spielshader aufbereitet | CC0 1.0 bzw. im Spiel prozedural erzeugt |

Die Modelldaten und Quellenstände stehen in [tools/characters/story/README.md](tools/characters/story/README.md). Keine Figuren aus dem normalen Roster dienen als Modellvorlage.

## Figuren

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/characters/*` – `merkel`, `scholz`, `merz`, `habeck`, `soeder`, `weidel`, `trump`, `putin`, `zelensky` (9 GLB) | 3D-Modelle, vom Projektinhaber am 24.12.2026 geliefert | vom Projektinhaber selbst mit KI-Unterstützung erstellt (Angabe 27.12.2026); KI-Werkzeug und dessen Bedingungen nicht dokumentiert | mit `tools/characters/sculpt` umgebaut: Netz verkleinert, Mundraum und Zähne ergänzt, Farbe und Relief neu gebacken, Farbränder gesäubert, Skelett, Gewichte, Gesichtsformen und Färbemasken selbst erzeugt; seit 0.5.2 Ärmel von der Jacke getrennt, Ärmelenden neu, Schultern neu gebunden. Die Originaldateien liegen nicht im Repository |
| `assets/characters/*` – `baerbock`, `wagenknecht`, `pistorius`, `gysi`, `lauterbach` (5 GLB) | 3D-Modelle, vom Projektinhaber am 24.12.2026 geliefert | vom Projektinhaber selbst mit KI-Unterstützung erstellt (Angabe 27.12.2026); KI-Werkzeug und dessen Bedingungen nicht dokumentiert | wie oben; dazu Oberarme vom Rumpf gelöst, Ärmelenden erneuert, Brillen neu gebaut, Baerbocks Haar als eigenes Netz, aufgemalte Reste von Brillen und Ohrringen entfernt |
| `assets/characters/*` – `lindner` (1 GLB) | grobes 3D-Modell mit Normalmap, ohne Farben, vom Projektinhaber am 24.12.2026 geliefert | Form: vom Projektinhaber selbst mit KI-Unterstützung erstellt (Angabe 27.12.2026); Farben: eigener Inhalt | Netz verfeinert, alle Farben und Oberflächen selbst gemalt (`tools/characters/sculpt/paint.py`), danach wie oben |
| `assets/characters/*` – `hands` (1 GLB, die Hände aller fünfzehn Figuren) | `Hand_Nails_L.gltf` aus [GodotVR/godot-xr-tools](https://github.com/GodotVR/godot-xr-tools), Stand `6c6189bdfcdf855052ef1aeb9f3e0ec4c7a7eb60`, Ordner `addons/godot-xr-tools/hands` | **CC0 1.0**, siehe unten | Proportionen und Form neu, zwei Ausführungen, eigene Gelenke und Gewichte, sechs Detailstufen; im Spiel je Figur in Größe und Breite angepasst und für rechts gespiegelt |

**Hände.** Die Lizenz steht im selben Ordner in `License.md`: Verzicht auf alle Rechte nach CC0 1.0, erklärt am 7. November 2022 in Österreich vom Urheber, der dort als „DigitalN8m4r3“ auftritt. Laut `About.md` daneben ist die Hand mit MakeHuman Community Edition erzeugt, in Blender leicht verändert und in Substance Painter texturiert; das MakeHuman-Projekt erhebt auf solche Ausgaben keinen Anspruch. Beide Dateien wurden am 25.12.2026 gelesen. Es sind keine Scans und keine Abgüsse der Hände der dargestellten Personen.

**Hände der Hintergrundleute:** im Code erzeugt (`src/game/arenas/kitPeople.ts`), Gelenkmaße aus demselben CC0-Handmodell; keine neue Datei.

Bis 0.5.1 stammten die Hände aus einem Körper des MakeHuman-Teams über [HumanGenWeb](https://github.com/NastyFFM/HumanGenWeb) (Stand `a8ee33f`), CC0 1.0. Form, Gewichte und Haut liegen noch als `hands.npz`, `hands_m.webp` und `hands_f.webp` in `tools/characters/sculpt`, weil die Werkzeuge sie zum Bauen einer neuen Figur brauchen. Ausgeliefert werden sie nicht mehr.

**Nicht mehr ausgeliefert:** Zwölf Figuren gab es bis Version 0.1, sechs davon bis Version 0.3 als parametrische MakeHuman-Körper (CC0). Ihre Rezepte stehen weiter in `tools/characters/roster.json`. `build_characters.py` baut sie samt Texturen neu, falls ein geliefertes Modell nicht verwendet werden darf. Quellen: MakeHuman-Team über HumanGenWeb und [vrm-avatar-maker](https://github.com/ffunch/vrm-avatar-maker) (Stand `1435345`), Brillen von spamrakuen, alles CC0 1.0. Die fertigen Dateien enthält der Commit `61d7c2b`.

Einordnung der Modelle: **satirische Karikaturen**, keine lizenzierten Abbilder. Rechte an der Abbildung der Personen sind nicht eingeholt (siehe [KNOWN_ISSUES.md](KNOWN_ISSUES.md)).

## Fertige Helden

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/heroes/*` – `viktoria`, `baer`, `drache` (3 GLB) | erfundene Figuren. Körper, Haut, Augen und Zähne: MakeHuman-Team, Quellen wie unter „Nicht mehr ausgeliefert“ | Körper CC0 1.0; alles Übrige eigener Inhalt | Körper geformt und vereinfacht; Gewand, Rüstung, Haar, Flügel, Fell, Schuppen, Hörner, Schweif und Bilder selbst gebaut und gemalt (`tools/characters/heroes/<id>.py`) |
| `assets/heroes/*` – `elfe` (1 GLB) | Körper und Anzug wie oben; Haar `elvs_hazel_hair` von Elvaerwyn, Stiefel `mindfront_shoes_biker_boots_female` von Mindfront | Körper und Anzug CC0 1.0; **Haar und Stiefel CC BY** | wie oben; Teile angepasst und neu gefärbt, Schaltkreise und Leuchten selbst gemalt |
| `assets/heroes/*` – `vampir` (1 GLB) | Körper wie oben; Haar `elvs_50s_updo` von Elvaerwyn, Stiefel `punkduck_riding_boots` von punkduck, Handschuhe `toigo_gloves_medium` von Margaret Toigo | Körper und Handschuhe CC0 1.0; **Haar und Stiefel CC BY** | wie oben; Mantel, Weste, Spitze und Schmuck selbst gebaut |
| `assets/heroes/*` – `cyborg` (1 GLB) | Körper wie oben; Haar `elvs_maxwell_hair` von Elvaerwyn, Stiefel `mindfront_shoes_biker_boots_male` und Haut `mindfront_aksel_skin` von Mindfront, Hose `cortu_cargo_pants` von Cortu Johnstone | Körper, Haut und Hose CC0 1.0; **Haar und Stiefel CC BY** | wie oben; Maschinenteile und Mantel selbst gebaut |
| `assets/heroes/*` – `sprechzettel` (1 GLB) | erfundene Figur. Körper, Haut, Augen, Zähne und Wimpern wie oben; Stiefel `shoes04` vom MakeHuman-Team | Körper und Stiefel CC0 1.0; alles Übrige eigener Inhalt | wie oben; Stiefel schwarz gefärbt, Brauen entfernt; Bluse, Hose, Halskrause, Kappe, Bommeln, Zettel und Schminke selbst gebaut und gemalt (`tools/characters/heroes/sprechzettel.py`) |
| `assets/heroes/*` – `luftikus` (1 GLB) | erfundene Figur. Körper mit Haut, Augen, Brauen, Wimpern und Zähnen: MakeHuman-Team, Quellen wie oben; keine weiteren fremden Teile | Körper CC0 1.0; alles Übrige eigener Inhalt | Körper geformt, davon bleiben Kopf und Hände; Schminke, Handschuhe, Jacke, Hemd, Hose, Socken, Schuhe, Nase, Haar, Blume, Ballons und alle Bilder selbst gebaut und gemalt (`tools/characters/heroes/luftikus.py`) |
| `assets/heroes/*` – `drehtuer` (1 GLB) | erfundene Figur. Körper, Haut, Augen, Zähne, Brauen und Wimpern wie oben; Haar `short04` und Schuhe `shoes01` vom MakeHuman-Team | Körper, Haar und Schuhe CC0 1.0; alles Übrige eigener Inhalt | wie oben; Haar unter dem Hut abgeschnitten und dunkler gefärbt, Schuhe neu bemalt (schwarz, weiße Gamaschen) und mit der Kleidung zu einem Netz verbunden; Frack mit Schößen, Weste, Hemd, Hose, Handschuhe, Zylinder, Schnurrbart, Fliege, Visitenkarten und alle Bilder selbst gebaut und gemalt (`tools/characters/heroes/drehtuer.py`) |
| `assets/heroes/*` – `farbenspiel` (1 GLB) | erfundene Figur. Körper mit Haut, Augen, Brauen, Wimpern und Zähnen: MakeHuman-Team, Quellen wie oben; keine weiteren fremden Teile | Körper CC0 1.0; alles Übrige eigener Inhalt | Körper geformt, davon bleiben Gesicht, Hals und Hände; Rautenkostüm mit schwarzem Flicken, Halskrause, Manschetten, Narrenkappe mit zwei Zipfeln und Schellen, Schnabelschuhe, die gemalte Halbmaske und alle Bilder selbst gebaut und gemalt (`tools/characters/heroes/farbenspiel.py`) |
| `assets/heroes/*` – `linientreu` (1 GLB) | erfundene Figur. Körper, Haut, Augen, Zähne, Brauen und Wimpern wie oben; Schuhe `cortu_t-bar` von Cortu Johnstone (Sammlung `shoes01` der MakeHuman Community, in der Datei des Teils steht „CC0“) | Körper und Schuhe CC0 1.0; alles Übrige eigener Inhalt | Körper geformt, davon bleiben Kopf, Hals, Hände, Füße und der Rumpf unter dem Kleid; Haut als Porzellan neu gemalt (Wangen, Wimpern, Mund, Kieferfugen), Schuhe ohne ihr Bild schwarz lackiert; gedrechselte Glieder mit Kugelgelenken, Bubikopf, Kleid, Kragen, Schleife, durchgeschnittene Fäden und Spielkreuz selbst gebaut, alle Bilder vom Skript gemalt (`tools/characters/heroes/linientreu.py`) |
| `assets/heroes/CREDITS.txt` | Nennung der Urheber mit Titel, Lizenz, Adresse und Änderungen, wie CC BY es verlangt | eigener Text | muss bei jedem neuen Teil unter CC BY ergänzt werden |

Die Teile stammen aus den Sammlungen der [MakeHuman Community](https://files.makehumancommunity.org/asset_packs/) (`hair02`, `shoes03`, `gloves01`, `skins02`), geladen am 28.12.2026. In den Dateien der Stiefel steht „CC BY 4.0“, in denen von Elvaerwyn „CC BY“ ohne Version.

## Texturen

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/textures/env/*` | selbst erzeugt, `tools/textures/build_textures.py` | eigener Inhalt | rein rechnerisch, ohne Fotos |
| `assets/textures/*` – `sculpt_*` | aus den gelieferten Modellen gebacken, bei `lindner` selbst gemalt, `tools/characters/sculpt` | wie die Modelle | Farbe, Relief, Masken für Stoff, Glanz und Krawatte |
| `assets/textures/*` – `hands_c`, `hands_m`, `hands_n` | aus `caucasian_realistic_baseColor.png`, `hands_occlusionRoughnessMetallic.png` und `hands_normal.png`, gleiche Quelle wie die Hände (`addons/godot-xr-tools/hands/textures`) | CC0 1.0 | Farbe, Rauheit und Relief neu berechnet; der Hautton jeder Figur entsteht im Spiel |

## Bewegungen

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/motion/*` | [Carnegie Mellon University Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), BVH-Fassung von Bruce Hahne, geladen über den Spiegel [una-dinosauria/cmu-mocap](https://github.com/una-dinosauria/cmu-mocap) | laut README der BVH-Fassung: “CMU places no restrictions on the use of the original dataset”, “free for use in research and commercial projects worldwide” | 57 Ausschnitte (`tools/motion/clips.json`) auf das Skelett des Spiels übertragen, geglättet, als eigene Posenwerte gespeichert (`tools/motion/convert.mjs`); bei Gang und Lauf die Beine neu berechnet (`tools/motion/gait.mjs`) |

Gewünschter Hinweis der Datenbank: “The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.” Es sind Aufnahmen von Freiwilligen, nicht von den dargestellten Personen.

Aufnahmen für Gehen und Rennen seit 0.5.2:

| Aufnahme | Verwendung |
| --- | --- |
| 07_12 | Gang im Kampf, alle Figuren, für Absätze eigens berechnet |
| 09_01, 16_46, 16_45 | Rennen: schwer (Merkel, Scholz, Söder, Trump), schnell (die übrigen in flachen Schuhen), auf Absätzen (Weidel, Baerbock, Wagenknecht) |
| 91_29, 12_01, 16_58, 142_04, 137_42 | Gang von Merkel, Scholz, Merz, Habeck, Söder |
| 16_47, 142_08, 39_05, 08_03, 69_05 | Gang von Weidel, Baerbock, Lindner, Pistorius, Wagenknecht |
| 49_01, 82_11, 08_10, 82_09, 132_44 | Gang von Gysi, Lauterbach, Selenskyj, Putin, Trump |

Die Zuordnung ist frei gewählt und ahmt keinen echten Gang nach.

## Klang

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/audio/*` (126 MP3: 35 mit Instrumenten der Musik, Oberfläche, Kampf, Besonderes, 16 mit Techniken je Figur, Auswahl der Figuren, 7 Orte, 19 mit Rufen und 45 Klänge der Stadt, `city_*.mp3`) | selbst erzeugt: Rezepte in `src/game/audio` (Effekte und Techniken in `recipes/`, Instrumente in `instruments.ts`, Orte in `ambience.ts`, Stadt in `city.ts`, Stimmen in `speech.ts` und `voice.ts`), am 31.12.2026 vorab berechnet mit `npm run assets:sounds` | eigener Inhalt | keine Aufnahmen, keine fremden Klänge, keine Stimme einer realen Person. Oberfläche, Kampf, Besonderes, Musik, Orte und die meisten Stadtklänge sind seit 0.18.0 neu komponiert; Rufe und die Motoren der Fahrzeuge sind unverändert |

Die 45 Klänge der Stadt sind: Wind, Wind zwischen Häusern, Regen auf Stein, auf Laub und auf einem Dach, das ferne Brummen der Stadt, Menschenmenge, Wasser, Grillen, Neon, Lüftung, Imbiss, Drohne; Motorrad, E-Bike, E-Scooter, Reifen, Flugtaxi, Straßenbahn, Wassertaxi, Polizeiboot, Anfahren und Bremsen; vorbeifahrende Autos und Busse, fliegende Autos, S-Bahn, Sirene, die Glocke der Straßenbahn, der Gong im Bahnhof (ohne Ansage), ein eigenes Glockenspiel am Alexanderplatz, Tauben, die Töne der kleinen Helfer, Gemurmel und Lachen von Passanten Knall und Knistern des Feuerwerks sowie Lichtwände, Fabrik, ferne Menge, Verteilerkästen, Leuchtreklame und Stahl aus den Höfen. Alle sind errechnet. Die Stimmen entstehen aus erfundenen Maßen für Größe und Alter der Figur; keine Stimme einer realen Person wurde aufgenommen, gemessen oder nachgeahmt, und das Gemurmel enthält keine Wörter. Neu berechnet am 31.12.2026 mit `npm run assets:sounds -- <Dateien>` im installierten Chrome (`PW_CHANNEL=chrome`).

## Menübilder und Symbole

| Dateien | Herkunft | Lizenz |
| --- | --- | --- |
| `assets/ui/*` (Porträts, Arenen, Titelbild, Figurengruppen `cast_bosses` und `cast_group`, Bilder der fertigen Helden `hero_*`) | Aufnahmen aus dem eigenen Spiel, `npm run assets:previews` | eigener Inhalt, abgebildete Figuren wie oben. Die Bilder der Helden zeigen bei `elfe`, `vampir` und `cyborg` auch Haar und Stiefel unter CC BY; ihre Urheber stehen in `assets/heroes/CREDITS.txt` |
| `assets/ui/berlin/*.webp` (Luftbild von Berlin für den Ladebildschirm: `all` und 60 feine Stücke) | Aufnahmen aus dem eigenen Spiel am 31.12.2026: offene Welt bei Nacht auf Qualität HIGH, ohne Anzeige und Spielfigur, mit `tools/luftbild/foto.mjs` aufgenommen und mit `tools/luftbild/bild.py` zusammengesetzt | eigener Inhalt. Zu sehen sind die Stadt aus den Geodaten von Berlin und die Modelle, die in diesem Verzeichnis stehen |
| `assets/ui/berlin_tor.webp` (Hintergrund der Lobby) | Aufnahmen aus dem laufenden eigenen Spiel am 28. und 29.12.2026: offene Welt bei Nacht auf Qualität HIGH, ohne Anzeige, ohne Spielfigur und ohne Gegner, mit einem Playwright-Skript in 1600 × 900 Punkten aufgenommen und mit PIL auf WebP mit 1280 × 720 Punkten umgerechnet (Qualität 68, zusammen 217 kB) | eigener Inhalt. Zu sehen sind die Stadt aus den Geodaten von Berlin (dl-de/zero-2-0, siehe unten) und klein im Bild Passanten (Rocketbox, MIT, `assets/people/LICENSE.txt`) |
| `assets/shops/back.webp`, `assets/shops/front.webp` (24 Läden hinter den Schaufenstern von Berlin, je ein Bild des Raums und eins der Auslage) | Am 29.12.2026 selbst gebaut und gerendert mit Blender (`tools/shops/shops.py`, zusammengesetzt mit `tools/shops/pack.py`), ohne fremde Modelle und Bilder. Namen und Sprüche der Läden sind erfunden | eigene Arbeit |
| `brand/logo.png.b64` (Build erzeugt `assets/ui/logo.<hash>.png`) | KI-generiert am 27.12.2026, vom Projektinhaber aus drei Entwürfen ausgewählt (goldene Faust, rote Sprechblase mit Parlamentsgebäude, Schriftzug „POLITICAL KOMBAT“); als transparent ausgeschnittenes PNG (ohne Hintergrund) im Spiel eingesetzt | eigener Inhalt, KI-Werkzeug und dessen Bedingungen wie bei den Figurenmodellen noch zu dokumentieren |
| `brand/logo-wide.png.b64` (Build erzeugt `assets/ui/logo-wide.<hash>.png`) | KI-generiert am 27.12.2026, breite Banner-Fassung des Logos (Parlament und goldene Faust links, Schriftzug in einer Zeile); schwarz ausgeschnitten als transparentes PNG, kleines Eck-Logo im Hauptmenü | eigener Inhalt, KI-Werkzeug wie oben |
| `brand/icon-*.png.b64` (Build erzeugt `icons/*.png`) | KI-generiert am 27.12.2026, vom Projektinhaber aus drei Entwürfen ausgewählt (goldenes P, rotes K, gelber Blitz auf Schwarz); weiße Ecken schwarz gefüllt, daraus 192/512/maskable/Apple-Touch/Favicon erzeugt. Ersetzt die bis 0.5.3 selbst gezeichneten Symbole | eigener Inhalt, KI-Werkzeug wie oben |

Die vom Projektinhaber geschickten Bilder dienten nur als Vorlage für Kleidung, Spezialangriffe, Effekte und Seitenaufbau. Sie sind weder im Spiel noch im Repository enthalten.

## Im Programm erzeugt

| Inhalt | Quelle |
| --- | --- |
| sechs Arenen samt Publikum, Fahnen und Einrichtung | `src/game/arenas` |
| Requisiten der Angriffe und Schlussworte | `src/game/effects/props` |
| Partikel und Treffer-Effekte | `src/game/effects` |
| Effekte der Angriffe und Schlussworte | `src/game/effects/skills`, selbst geschrieben. Kanzlerblock, Grüner Wirbel, Schwarzfels-Schlag und Kanzler-Konter (`given.ts`) übernehmen Farben, Abfolge und Größen aus zwei Programmdateien, die der Projektinhaber am 24.12.2026 geliefert hat (`political-skills-world-vfx.mjs`, `political-vfx-primitives.mjs`). Die Dateien selbst liegen nicht im Repository |
| 16 Skills und Ultimates | `src/game/effects/world`, nach TypeScript übertragen aus dem Effektlabor V5, das der Projektinhaber am 24.12.2026 geliefert hat (`political-*-vfx.mjs`, `political-ultimate-props.mjs`, Shader und Requisiten). Der Adler darin ist eine freie Lichtfigur, nicht das Bundeswappen. Die Dateien selbst liegen nicht im Repository |
| Menü, Kampfeinstieg, Finale, Figurenvorstellung, Story-Szenen samt Requisiten | `src/game/cinematic`, `src/game/modes/scenes.ts`, selbst geschrieben, in Echtzeit aus den Figuren und Arenen des Spiels |
| 3D-Menüleiste samt Einblendung, Lichtspur, Schockwelle und Funken | `src/components/ui/MenuHud.tsx`, nach TypeScript übertragen aus einem Prototyp, den der Projektinhaber am 27.12.2026 geliefert hat (`political-kombat-hud.html`, `.css`, `.mjs`, aus seinem Meshy-Projekt). Titel, Statuszeile und Wiederholknopf daraus wurden nicht übernommen, ebenso wenig die mitgelieferten three.js-Dateien: Das Spiel nutzt seine eigene three-Fassung (MIT) |
| Musik (Ablauf), Mischung und Hall; jeder Klang auch dann, wenn seine Datei nicht ankommt | `src/game/audio` |
| Ansagen und Erzähler der Story | Sprachausgabe des Geräts, sofern eingeschaltet; keine Stimme einer realen Person |

## Geodaten von Berlin

| Bestandteil | Herkunft und Lizenz |
| --- | --- |
| Weltstücke unter `public/assets/world` (`assets/world/*.bin` und `assets/world/manifest.json`: Gebäude, Gelände, Straßen, Wasser, Bäume, Laternen, Stadtmöbel) | Geoportal Berlin (gdi.berlin.de): 3D-Gebäudemodelle LoD2, Geländemodell DGM1, Straßenbefahrung 2014, Baumbestand, öffentliche Beleuchtung, Gewässerkarte, Grünanlagen, Detailnetz, Reale Nutzung 2021. Datenlizenz Deutschland – Zero – Version 2.0 (dl-de/zero-2-0), keine Pflicht zur Namensnennung. Abgerufen am 28.12.2026, für das Viertel im Osten (LoD2-Kacheln 391_5818 bis 391_5820 und die zugehörigen Kartendienste) am 29.12.2026, umgewandelt mit `tools/world/build.mjs` und gegenüber den amtlichen Daten verändert, siehe unten |
| Fassaden, Neonschilder, Hologramme, Himmel, Wahrzeichen, Lichterfest am Brandenburger Tor und am Reichstag, Feuerwerk, Autos, Drohnen, Imbissstände, Tauben, Lieferroboter und Fuchs | `src/world/view/city`, selbst geschrieben; keine Marken, keine fremden Bilder. Die Passanten sind fremde Modelle und stehen in der nächsten Tabelle |

**Abweichungen von den amtlichen Daten.** Die Weltstücke geben die Vermessung nicht unverändert wieder. Geändert am 28.12.2026:

| Was | Wie | Wo im Werkzeug |
| --- | --- | --- |
| Boden neben den Straßen | Die Vermessung enthält auch Erdhaufen, Baugruben und die Treppen von Bahnhöfen. Was zwischen den Straßen liegt, ist ungefähr auf deren Höhe gebracht. In Parks geben die Wege die Höhe vor, und der Boden darf umso weiter davon abweichen, je tiefer er im Park liegt. Unverändert bleiben niedrige Ufer, die Tunnelrampe, die Auffahrt am Reichstag, die Terrasse des sowjetischen Ehrenmals, das Stelenfeld und das Brandenburger Tor | `tools/world/level.mjs` (`level`) |
| Brücken | Straßen laufen über niedrigen Ufern als Brücken weiter, statt ins Flussbett abzusinken | `tools/world/level.mjs`, `tools/world/build.mjs` |
| Boden an den Häusern | Der Boden kommt an jeder Hauswand bis an deren Fuß herauf oder hinunter; ein langes Haus am Hang ist in Stufen geteilt, jeder Teil ist ein eigenes Haus | `tools/world/level.mjs` (`doorsteps`), `tools/world/build.mjs` |
| Stelenfeld des Denkmals für die ermordeten Juden Europas | Die eine flache Platte, auf der die Stelen in den Daten stehen, ist weggelassen; der Boden senkt sich wie vermessen. Etwa die Hälfte der Stelen hat in den Daten keine eigene Höhe, sondern runde drei Meter, einige die eines Baums darüber. Glaubhafte Messwerte bleiben, die übrigen Höhen sind aus den Nachbarn geschätzt: am Rand niedrig, zur Mitte hin höher, höchstens 4,7 m | `tools/world/memorial.mjs`, `tools/world/build.mjs` |
| Hotel Adlon | In den Daten nur halb so hoch wie gebaut; jetzt Traufe bei 22 m und Mansarddach bis 27 m, von Hand gesetzt und nicht vermessen | `tools/world/build.mjs` (`ADLON`) |
| Brandenburger Tor mit seinen beiden Torhäusern | Fünf Gebäude der Daten sind weggelassen, an ihrer Stelle steht ein eigenes Modell | `tools/world/build.mjs` (`REPLACED`), `src/world/view/city` |

Die Dateinamen der Weltstücke tragen eine Prüfsumme ihres Inhalts und ändern sich mit jedem Bau; welche gelten, steht in `assets/world/manifest.json`.

## Passanten der Stadt

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/people/*` (23 Personen `.glb`, Bewegungen `moves_f.bin` und `moves_m.bin`, `LICENSE.txt`; `blows.bin` stammt nicht von dort: Kampfbewegungen des Spiels, aus eigenen Posen und `assets/motion/*`, umgerechnet mit `tools/people/blows.mjs`) | Microsoft Rocketbox Avatar Library, github.com/microsoft/Microsoft-Rocketbox, Stand 0943055db6ec570bcef9f2c8b41c9e5467c808f9; erfundene Personen, keine realen | MIT, Copyright (c) 2020 Microsoft; Lizenztext liegt als `assets/people/LICENSE.txt` bei | Dreiecke und Knochen verringert, Bilder zu einem je Person gepackt, Herstellername auf einer Jacke übermalt, Helm einfarbig, Bewegungen gekürzt und zur Schleife geschlossen; Vorlagen und Änderungen im Einzelnen in `tools/people/README.md` |

## Fahrzeuge der Stadt

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/cars/cars.*` (`cars.glb` mit zehn Fahrzeugen und vier Zweirädern, `cars.webp` mit ihren Oberflächen) | Retro-Kleinwagen, Kehrmaschine, Wahlkampfwagen und Schwebebike sind eigene Arbeit, in Blender gebaut mit `tools/cars/own.py`; dazu acht Modelle von mint.gg und eines von grab3d.com, geladen am 29.12.2026; ohne Markennamen. Grab3D nennt für viele seiner Modelle einen KI-Entwurf als Anfang, Mint macht keine Angabe | eigene Modelle: wie das Spiel; die geladenen: CC0 1.0, auch gewerblich und ohne Nennung; Marken- und Patentrechte sind nicht umfasst | Maße, Form und Farben geändert, Dreiecke verringert; Vorlagen und Änderungen im Einzelnen in `tools/cars/README.md` |
| `assets/cars/rides.glb`, `assets/cars/rides.webp` (Straßenbahn, Wassertaxi, Polizeiboot) | Straßenbahn von grab3d.com (steht in der Datei), beide Boote von mint.gg (nach dem Erzeuger in der Datei, dort steht keine Quelle), geladen am 29.12.2026 | CC0 1.0, wie oben | Straßenbahn am Gelenk geteilt, Gleisstück und Stromabnehmer entfernt; beim Polizeiboot Mast gekürzt, Flaggenbild auf dem Dach, Emblem und Schrift auf den Motoren übermalt; Maße und Farben geändert, Dreiecke verringert; im Einzelnen in `tools/cars/README.md` |
| `assets/robot/*` (`robot.glb` mit Körper und Rad, nah und fern, `robot.webp` mit den Farben, `robot-n.webp` mit Relief und Schatten) | eigene Arbeit, in Blender gebaut mit `tools/robot/build.py` nach einem Bild des Projektinhabers vom 31.12.2026; nichts geladen | wie das Spiel; Schrift Barlow Condensed: SIL OFL 1.1 | Texturen aus dem Modell gebacken, 2048 × 2048 |
| `assets/fest/pig.glb` (goldenes Sparschwein, nah und fern, und seine Münze) | eigene Arbeit, in Blender gebaut mit `tools/fest/pig.py`; nichts geladen | wie das Spiel | Gold, Gravur, Nähte und Augen entstehen im Code, es gibt kein Bild dazu |
| `assets/fest/files.glb` (Aktenkoffer, nah und fern, Geheimakte und Stempel) | eigene Arbeit, in Blender gebaut mit `tools/fest/files.py`; nichts geladen | wie das Spiel | Leder, Messing, Aktendeckel und Stempelabdruck entstehen im Code, es gibt kein Bild dazu |
| `assets/vote/ram.glb` (Widder, unter dem sich Odysseus festhält, nah und fern) | 3D-Scan „Ulysses escaping from Polyphemus the Cyclops“, antike Skulptur in der Galleria Doria Pamphilj in Rom, aus dem Archiv Three D Scans von Oliver Laric, threedscans.com/doria-pamphili-gallery/ulysses-escaping-from-polyphemus-the-cyclops, geladen am 1.1.2027: `sheep_version_06.stl.zip`, 122.002.168 Byte, SHA-256 `98d1479280ecb01e66cddc727671a896629c4729f8ef841edcc9d88e8133214d` | Die Seite nennt sich selbst „free 3D scan archive“; das Projekt beschreibt seine Scans als frei ladbar und ohne urheberrechtliche Einschränkungen. Eine förmliche Lizenz wie CC0 steht dort nicht. Die Skulptur selbst ist antik | Mit `tools/vote/ram.py` von 3.997.268 auf 34.002 und 5.200 Dreiecke verringert, in Teile und Gelenke eingeteilt; Gold, Marmor und Licht entstehen im Code |
| `assets/vote/door.glb`, `assets/vote/door*.webp` (Flügeltür mit Rahmen) | „Large Castle Door“ von Rico Cilliers, polyhaven.com/a/large_castle_door, geladen am 1.1.2027 | **CC0 1.0** | Mit `tools/vote/door.py` in Rahmen und zwei Flügel geteilt, Bilder auf 2048 und 1024 Punkte verkleinert, Metall und Schatten in den Alphakanal gelegt; der Bogen darum ist eigene Arbeit im Code |
| `assets/hole/hole.glb` (`rock_07`, `rock_09`, nah und fern), `assets/hole/rock*.webp` (Brocken am Rand des Haushaltslochs) | „Rock 07“ und „Rock 09“ von Jenelle van Heerden, polyhaven.com/a/rock_07 und polyhaven.com/a/rock_09, geladen am 1.1.2027 | **CC0 1.0** | Mit `tools/hole/parts.py` auf 1100 und 300 Dreiecke verringert, beide Bilder auf ein Blatt gelegt und verkleinert |
| `assets/hole/rubble*.webp`, `assets/hole/layers*.webp`, `assets/hole/earth-n*.webp` (aufgerissener Boden und Erdschichten) | „Concrete Debris“ und „Concrete Layers“ von Amal Kumar, polyhaven.com/a/concrete_debris und polyhaven.com/a/concrete_layers, geladen am 1.1.2027 | **CC0 1.0** | Mit `tools/hole/parts.py` verkleinert und zusammengelegt; Form, Farbe und Licht des Schachts sind eigene Arbeit im Code |
| `assets/hole/hole.glb` (`bar`), `assets/hole/bar*.webp` (Goldbarren) | „Finance 0001“ von TextureCan, texturecan.com/models/details/530, geladen am 1.1.2027: `gold_bar.zip`, 7.109.811 Byte, SHA-256 `de9b5495f0520791265053daeb7497ee1af949bb3f25156a8fc561f01969680c` | Laut Nutzungsbedingungen der Seite stehen alle „PBR textures, graphics and photos“ unter **CC0 1.0**; 3D-Modelle sind in diesem Satz nicht wörtlich genannt. **Vor einer Veröffentlichung klären oder den Barren ersetzen** | Mit `tools/hole/parts.py` gedreht und verkleinert, die Prägung als eigenes Bild |
| `assets/deal/deal.glb`, `assets/deal/*.webp` (Tisch, Sessel, Kronleuchter, Standuhr und Koalitionsvertrag samt Bücherstapeln) | Fünf Modelle von Poly Haven, geladen am 1.1.2027: „Round Wooden Table 01“ von Ulan Cabanilla, polyhaven.com/a/round_wooden_table_01, 1.318.211 Byte; „Arm Chair 01“ von Kirill Sannikov, polyhaven.com/a/ArmChair_01, 2.805.307 Byte; „Chandelier 03“ von Kirill Sannikov, polyhaven.com/a/Chandelier_03, 2.674.489 Byte; „Vintage Grandfather Clock 01“ von Yann Kervran und James Ray Cock, polyhaven.com/a/vintage_grandfather_clock_01, 7.125.237 Byte; „Book Encyclopedia Set 01“ von John Malcolm, polyhaven.com/a/book_encyclopedia_set_01, 4.682.980 Byte | **CC0 1.0** | Mit `tools/deal/parts.py` umgebaut: Leuchter in sechs einzeln schaltbare Arme, Glas und Flammen geteilt, Zeiger der Uhr abgetrennt, ein Band ohne seinen Titel auf ein eigenes Blatt gelegt, alle Bilder verkleinert; die fernen Stufen von Leuchter und Buch mit `tools/deal/thin.py` in Blender. Goldprägung, Flammen und Licht sind eigene Arbeit im Code |
| `assets/office/office.glb`, `assets/office/*.webp` (Kerzenleuchter, Rahmen der Urkunde und der Amtsschimmel) | Drei Modelle von Poly Haven, geladen am 1.1.2027: „Brass Candleholders“ von Tina, polyhaven.com/a/brass_candleholders, 31.746.423 Byte; „Fancy Picture Frame 02“ von Rob Tuytel und Rico Cilliers, polyhaven.com/a/fancy_picture_frame_02, 4.242.842 Byte; „Horse Statue 01“ von Rico Cilliers, polyhaven.com/a/horse_statue_01, 2.367.790 Byte | **CC0 1.0** | Mit `tools/office/thin.py` in Blender ausgedünnt und in eine nahe und eine ferne Stufe geteilt, mit `tools/office/parts.py` gepackt: Flammen als eigenes Teil, alle Bilder verkleinert. Urkunde, Stempelbild, Gold, Flammen und Licht sind eigene Arbeit im Code |
| `assets/fest/bear.glb` (Roboterbär auf seinem Kassettenrekorder, nah und fern) | eigene Arbeit, in Blender gebaut mit `tools/fest/bear.py`; nichts geladen | wie das Spiel | Lack, Chrom, Leuchtplatten, Schrift und Bildschirm entstehen im Code, es gibt kein Bild dazu |
| `assets/sky/glider.glb` (Schwebewagen mit Innenraum, Türen, Rotoren und Pilot, nah und fern) | eigene Arbeit, in Blender gebaut mit `tools/sky/glider.py`; nichts geladen | wie das Spiel | Lack, Leder, Glas und Anzeigen entstehen im Code, es gibt kein Bild dazu |
| `assets/fountain/*` (`fountain.glb` mit dem Brunnen der Völkerfreundschaft, `light*.webp` mit Licht und Schatten, `band*.webp` mit dem Bilderring und seinem Relief) | eigene Arbeit, in Blender gebaut mit `tools/fountain/build.py`, Bilderring gemalt mit `tools/fountain/band.py`; nichts geladen. Fotos des Originals (Walter Womacka, 1970) nur angesehen, seine Bilder sind nicht übernommen | wie das Spiel; die Form folgt einem Kunstwerk, das dauerhaft auf einem öffentlichen Platz steht | Licht aus dem Modell gebacken, 2048 und 1024 Pixel; Bilderring 4096 × 2048 und 2048 × 1024; Kupfer, Granit, Fliesen und Wasser entstehen im Code |
| `assets/worldclock/*` (`clock.glb` mit Uhr, Stundenring und Planeten, `light*.webp` mit Licht und Schatten, `names*.webp` mit Städtenamen und Weltkarte, `figures.bin` mit den Lichtpunkten der Erde und von 13 Wahrzeichen) | eigene Arbeit: Uhr in Blender gebaut mit `tools/worldclock/build.py`, Blech mit `sheet.py`, Lichtpunkte mit `figures.py`. Weltkarte: Landflächen 1:50 Mio. von Natural Earth 4.1.0, geladen am 1.1.2027 als npm-Paket world-atlas 2.0.2 (Michael Bostock, github.com/topojson/world-atlas), mit `land.py` umgerechnet in `tools/worldclock/land.png`; die großen Seen fehlen dort und sind von Hand gezeichnet. Sonst nichts geladen. Fotos des Originals (Erich John, 1969) nur angesehen. Schrift der Ziffern und Namen: Barlow (OFL 1.1), siehe oben | wie das Spiel; Karte gemeinfrei (Natural Earth), das Paket steht unter der ISC-Lizenz (Text unter dieser Tabelle); die Form folgt einem Werk, das dauerhaft auf einem öffentlichen Platz steht; alle 13 Wahrzeichen sind von Leuten gebaut, die seit über 70 Jahren tot sind | Licht aus dem Modell gebacken, 2048 und 1024 Pixel; Blech 4096 × 2048 und 2048 × 1024; Metall, Email und Rost entstehen im Code |
| `assets/domes/*` (`figures.glb` mit den zwei Kuppelfiguren und drei Steinfiguren vom Gendarmenmarkt, nah und fern, dazu je ein Bild mit Falten und Tiefe) | eigene Arbeit, in Blender gebaut mit `tools/domes/`; nichts geladen. Der Körper darunter ist der einer Heldin des Spiels vom MakeHuman-Team, Quellen wie unter `assets/heroes`. Fotos der Originale auf Wikimedia Commons nur angesehen | Körper CC0 1.0; alles Übrige wie das Spiel | Körper geformt, Gewänder als Stoff berechnet, alles zu einem Stück verschmolzen und vereinfacht; Bilder aus dem Modell gebacken, 2048, 1024, 512 und 256 Pixel |
| `assets/sky/airship.glb` (Gondel des Luftschiffs mit Lounge, Brücke und Kapitän, dazu ein Triebwerk, nah und fern) | eigene Arbeit, in Blender gebaut mit `tools/sky/airship.py`; nichts geladen | wie das Spiel | Stoffe, Holz, Glas und Anzeigen entstehen im Code, es gibt kein Bild dazu; die Hülle baut `SkyShip.ts` |
| `assets/under/train.glb` (Wagen der U-Bahn mit Innenraum, Türen und Führerstand, nah und fern) | eigene Arbeit, in Blender gebaut mit `tools/under/train.py`; nichts geladen | wie das Spiel | Lack, Sitzstoff, Glas, Zielanzeige und Linienplan entstehen im Code, es gibt kein Bild dazu; kein Zeichen eines Betreibers |
| `assets/tale/*` (Laterne Nummer 1826 `lantern`, die Hauptsicherung `fuse` und Herr Lampe vom Amt für Licht `clerk`: je ein Modell und sechs Bilder für Farbe, Relief und Material, groß und `-low`; dazu zwei Gesichter `-face` für die Gesprächskarte) | eigene Arbeit, in Blender gebaut und gebacken mit `tools/tale/` (`art.py`, `figures.py`, `pack.py`); die beiden Gesichter sind Aufnahmen aus dem Spiel; nichts geladen | wie das Spiel | Augen, Glas, Flamme und Glühfaden rechnet `TaleLook.ts`, die Bewegung `TalePose.ts`; Kasten, Zettel, Schalter und Hebel baut `TaleShapes.ts` |
| `assets/under/band.glb` (der trommelnde Fahrkartenautomat auf sechs Bahnsteigen) | eigene Arbeit, in Blender gebaut mit `tools/under/band.py`; nichts geladen | wie das Spiel | Bewegung (`src/world/view/UnderBand.ts`) und seine drei Stücke (`src/world/sound/bandMusic.ts`) entstehen im Code, die Stücke sind selbst geschrieben |
| `assets/under/platform.glb` (Bank, Kiosk und Automaten der Bahnsteige) | eigene Arbeit, in Blender gebaut mit `tools/under/platform.py`; nichts geladen | wie das Spiel | Holz, Waren, Beschriftung und Plakate entstehen im Code (`src/world/view/UnderPosters.ts`), alle Namen und Sprüche sind erfunden |
| `assets/ground/*.webp` (Oberflächen des Bodens: `tar`, `mosaic`, `cobble`, `grit`, `plate`) | [ambientCG](https://ambientcg.com), geladen am 01.01.2027 als `_1K-JPG`: Asphalt031 (8,7 MB), PavingStones151 (8,7 MB), PavingStones070 (9,0 MB), Granite002A (4,4 MB), MetalPlates015A (5,3 MB) | CC0 1.0 | mit `tools/ground/pack.py` zu je einem Graubild aus Neigung, Helligkeit und Höhe gepackt; Farbe, Nässe, Fugen und Licht entstehen im Code |
| `assets/cars/posts.bin` (Bäume, Laternen und Ampeln neben den Fahrspuren) | errechnet aus den Weltstücken oben mit `tests/unit/cars.test.ts` | wie die Weltstücke | nur Orte und Abstände |

Lizenztext von world-atlas (ISC):

> Copyright 2013-2019 Michael Bostock
>
> Permission to use, copy, modify, and/or distribute this software for any purpose
> with or without fee is hereby granted, provided that the above copyright notice
> and this permission notice appear in all copies.
>
> THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
> REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
> FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
> INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
> OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
> TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
> THIS SOFTWARE.

## Baustelle (nur Entwicklung)

Nicht Teil einer veröffentlichten Fassung. Geladen am 31.12.2026, siehe `tools/site/README.md`.

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `src/world/view/site/raw.webp`, `raw-n.webp` und die zugehörigen Teile in `site.glb` | mint.gg: Minibagger, Betonmischer, Schubkarre, Rüttelplatte, Lichtmast, Presslufthammer, Bewehrungsstahl, Bretterstapel, Ziegelstapel, Kieshaufen, Kabeltrommel, Leitkegel, Baumulde. Poly Haven: `concrete_road_barrier_02`, `portable_generator`, `metal_toolbox`, `cement_bag`, `portable_welding_cart` | CC0 1.0 | verkleinert, drehende Teile abgetrennt, auf einen gemeinsamen Bogen gelegt (`tools/site/sheets.py`) |
| `src/world/view/site/own.webp`, `own-n.webp` und die übrigen Teile in `site.glb` (Gerüst, Bauzaun, Turmdrehkran, Tafel, Drohne) | eigene Modelle, in Blender gebaut (`tools/site/build.py`) | wie der Code | – |

`assets/works/*` (`works.glb`, `works.webp`, `works-n.webp`) ist ein kleiner Auszug daraus und **Teil der veröffentlichten Fassung**: Lichtmast, Betonmischer, Schubkarre, Kieshaufen, Kabeltrommel, Leitkegel, Stromaggregat, Zementsack und Werkzeugkiste (alle CC0, Herkunft wie oben), dazu Absperrung, Warnlampe und Gerüst (eigene Modelle). Gemacht mit `tools/site/platz.py`.

`assets/signal/*` (`signal.glb`, `signal.webp`, `signal-n.webp`): die alte Ampel am Potsdamer Platz, eigenes Modell, in Blender gebaut (`tools/signal/build.py`, Werkstoffe und Backen aus `tools/site`), Rechte wie der Code. Teil der veröffentlichten Fassung.

## Schrift und Software

| Bestandteil | Lizenz |
| --- | --- |
| Barlow, Barlow Condensed (Jeremy Tribby) | SIL Open Font License 1.1 |
| three.js, React, React Router, Zustand, Tailwind CSS, Workbox | MIT |

Der Build legt die vollständigen Lizenztexte der Bibliotheken als `licenses.md` neben das Spiel.

## Offene Punkte

| Punkt | Stand |
| --- | --- |
| KI-Werkzeug der fünfzehn 3D-Modelle (Ersteller: Projektinhaber selbst, mit KI-Unterstützung, Angabe 27.12.2026) | Werkzeug und dessen Nutzungsbedingungen (v. a. kommerziell) noch zu dokumentieren |
| Urheber der gelieferten Effekt-Dateien | vom Projektinhaber zu bestätigen |
| Prototyp der Menüleiste (Meshy) | was die Bedingungen von Meshy erlauben, ist vom Projektinhaber zu belegen. Der mitgelieferte Einschlagklang `fight-impact.wav` ohne belegte Herkunft wird seit 0.18.0 nicht mehr abgespielt, `uiFight` ersetzt ihn; die Datei `brand/fight-impact.wav.b64` bleibt liegen, bis der Projektinhaber entscheidet |
| KI-Werkzeug von Logo und App-Symbol | Werkzeug und Nutzungsbedingungen noch zu dokumentieren |
| Recht am eigenen Bild und Namensrecht der fünfzehn Personen, bei dreien auch nach ausländischem Recht | nicht geklärt |
| Bedingungen der Bewegungsdaten | vor einer Vermarktung mit dem aktuellen Text auf mocap.cs.cmu.edu abgleichen |
| Markenprüfung „Political Kombat“ | nicht erfolgt |
| Lizenz des eigenen Codes | nicht festgelegt, bis dahin alle Rechte vorbehalten |
| Von Hand gefertigte Figurenmodelle | nicht vorhanden |
| Grundregel „keine Fotos, keine Scans“ bei fremden Hautbildern und Kleidungsteilen | nicht geprüft für die Passanten (Rocketbox) und für die Teile der MakeHuman Community an den Helden: Wie deren Bilder entstanden sind, ist im Repository nicht belegt. `tools/characters/heroes/viktoria.py` nennt das Hautbild von MakeHuman selbst eine Fotografie, von der es Poren, Lippen und Nägel übernimmt. Die Regel ist daran zu messen oder genauer zu fassen |
| Nennung der Urheber fremder Teile (CC BY an drei Helden, MIT bei den Passanten) | `assets/heroes/CREDITS.txt` und `assets/people/LICENSE.txt` liegen neben den Dateien und werden mit ausgeliefert. Seit dem 29.12.2026 nennt die Seite „Hinweise und Quellen“ (`src/screens/CreditsScreen.tsx`) Elvaerwyn, Mindfront, punkduck und die Rocketbox-Bibliothek und verlinkt beide Dateien; ob Wortlaut und Ort der Nennung den Lizenzen genügen, hat kein Jurist geprüft |
