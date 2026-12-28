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
| `assets/audio/*` (58 MP3: Instrumente der Musik, Geräusche, Orte, Rufe) | selbst erzeugt: dieselben Rezepte wie bisher (`src/game/audio`), vorab berechnet mit `npm run assets:sounds` | eigener Inhalt | keine Aufnahmen, keine fremden Klänge, keine Stimme einer realen Person |

## Menübilder und Symbole

| Dateien | Herkunft | Lizenz |
| --- | --- | --- |
| `assets/ui/*` (Porträts, Arenen, Titelbild, Figurengruppen `cast_bosses` und `cast_group`) | Aufnahmen aus dem eigenen Spiel, `npm run assets:previews` | eigener Inhalt, abgebildete Figuren wie oben |
| `brand/logo.png.b64` (Build erzeugt `assets/ui/logo.<hash>.png`) | KI-generiert am 27.12.2026, vom Projektinhaber aus drei Entwürfen ausgewählt (goldene Faust, rote Sprechblase mit Parlamentsgebäude, Schriftzug „POLITICAL KOMBAT“); als transparent ausgeschnittenes PNG (ohne Hintergrund) im Spiel eingesetzt | eigener Inhalt, KI-Werkzeug und dessen Bedingungen wie bei den Figurenmodellen noch zu dokumentieren |
| `brand/logo-wide.png.b64` (Build erzeugt `assets/ui/logo-wide.<hash>.png`) | KI-generiert am 27.12.2026, breite Banner-Fassung des Logos (Parlament und goldene Faust links, Schriftzug in einer Zeile); schwarz ausgeschnitten als transparentes PNG, kleines Eck-Logo im Hauptmenü | eigener Inhalt, KI-Werkzeug wie oben |
| `brand/icon-*.png.b64` (Build erzeugt `icons/*.png`) | KI-generiert am 27.12.2026, vom Projektinhaber aus drei Entwürfen ausgewählt (goldenes P, rotes K, gelber Blitz auf Schwarz); weiße Ecken schwarz gefüllt, daraus 192/512/maskable/Apple-Touch/Favicon erzeugt. Ersetzt die selbst gezeichneten Symbole aus `tools/render-icons.mjs` | eigener Inhalt, KI-Werkzeug wie oben |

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
| Musik (Ablauf), Mischung und Hall; jeder Klang auch dann, wenn seine Datei nicht ankommt | `src/game/audio` |
| Ansagen und Erzähler der Story | Sprachausgabe des Geräts, sofern eingeschaltet; keine Stimme einer realen Person |

## Geodaten von Berlin

| Bestandteil | Herkunft und Lizenz |
| --- | --- |
| Weltstücke unter `public/assets/world` (Gebäude, Gelände, Straßen, Wasser, Bäume, Laternen, Stadtmöbel) | Geoportal Berlin (gdi.berlin.de): 3D-Gebäudemodelle LoD2, Geländemodell DGM1, Straßenbefahrung 2014, Baumbestand, öffentliche Beleuchtung, Gewässerkarte, Grünanlagen, Detailnetz, Reale Nutzung 2021. Datenlizenz Deutschland – Zero – Version 2.0 (dl-de/zero-2-0), keine Pflicht zur Namensnennung. Abgerufen am 28.12.2026, umgewandelt mit `tools/world/build.mjs` |
| Fassaden, Neonschilder, Hologramme, Himmel, Wahrzeichen | `src/world/view/city`, selbst geschrieben; keine Marken, keine fremden Bilder |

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
| Recht am eigenen Bild und Namensrecht der fünfzehn Personen, bei dreien auch nach ausländischem Recht | nicht geklärt |
| Bedingungen der Bewegungsdaten | vor einer Vermarktung mit dem aktuellen Text auf mocap.cs.cmu.edu abgleichen |
| Markenprüfung „Political Kombat“ | nicht erfolgt |
| Lizenz des eigenen Codes | nicht festgelegt, bis dahin alle Rechte vorbehalten |
| Von Hand gefertigte Figurenmodelle | nicht vorhanden |

- Meshy HUD prototype (political-kombat-hud.html/.css/.mjs, Papa's Meshy project, 2026-12-27): 0.6.15 adapted its effects; 0.6.16 integrates its 3D geometry/intro/trail/shockwave/sparks, rebuilt in TypeScript on the project's three.js 0.188 (uploaded three.core.js/three.module.js not vendored; three.js is MIT, see LICENSE.bin). Demo title/status/replay button omitted.
- fight-impact.wav (Meshy HUD prototype, Papa supplied 2026-12-27): FIGHT confirm impact sound, stored as brand/fight-impact.wav.b64, emitted hashed as assets/audio/fight-impact.<hash>.wav.
