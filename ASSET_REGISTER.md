# Asset-Register

Jede ausgelieferte Datei unter `public/assets` steht hier mit Herkunft und Lizenz. Ein Test (`tests/unit/content.test.ts`) schlägt fehl, sobald eine Datei fehlt.

**Grundregel:** keine Fotos, keine Scans, keine Musik Dritter, keine Aufnahmen oder Nachahmungen echter Stimmen. Fremdes Material kommt nur mit bekannter Herkunft ins Spiel; was davon noch zu belegen ist, steht unter „Offene Punkte“.

## Figuren

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/characters/*` – `merkel`, `scholz`, `merz`, `habeck`, `soeder`, `weidel`, `trump`, `putin`, `zelensky` (9 GLB) | 3D-Modelle, vom Projektinhaber am 24.12.2026 geliefert | **noch zu belegen**, siehe „Offene Punkte“ | mit `tools/characters/sculpt` umgebaut: Netz verkleinert, Hände, Mundraum und Zähne ergänzt, Farbe und Relief neu gebacken, Farbränder gesäubert, Skelett, Gewichte, Gesichtsformen und Färbemasken selbst erzeugt. Die Originaldateien liegen nicht im Repository |
| `assets/characters/*` – `baerbock`, `wagenknecht`, `pistorius`, `gysi`, `lauterbach` (5 GLB) | 3D-Modelle, vom Projektinhaber am 24.12.2026 geliefert | **noch zu belegen**, siehe „Offene Punkte“ | wie oben; dazu Oberarme vom Rumpf gelöst, Ärmelenden erneuert, Brillen neu gebaut, Baerbocks Haar als eigenes Netz, aufgemalte Reste von Brillen und Ohrringen entfernt |
| `assets/characters/*` – `lindner` (1 GLB) | grobes 3D-Modell mit Normalmap, ohne Farben, vom Projektinhaber am 24.12.2026 geliefert | Form: **noch zu belegen**; Farben: eigener Inhalt | Netz verfeinert, alle Farben und Oberflächen selbst gemalt (`tools/characters/sculpt/paint.py`), danach wie oben |

Hände aller fünfzehn Figuren: Körper des MakeHuman-Teams über [HumanGenWeb](https://github.com/NastyFFM/HumanGenWeb) (Stand `a8ee33f`), CC0 1.0. Form, Gewichte und Haut liegen als `hands.npz`, `hands_m.webp` und `hands_f.webp` in `tools/characters/sculpt`.

**Nicht mehr ausgeliefert:** Zwölf Figuren gab es bis Version 0.1, sechs davon bis Version 0.3 als parametrische MakeHuman-Körper (CC0). Ihre Rezepte stehen weiter in `tools/characters/roster.json`. `build_characters.py` baut sie samt Texturen neu, falls ein geliefertes Modell nicht verwendet werden darf. Quellen: MakeHuman-Team über HumanGenWeb und [vrm-avatar-maker](https://github.com/ffunch/vrm-avatar-maker) (Stand `1435345`), Brillen von spamrakuen, alles CC0 1.0. Die fertigen Dateien enthält der Commit `61d7c2b`.

Einordnung der Modelle: **satirische Karikaturen**, keine lizenzierten Abbilder. Rechte an der Abbildung der Personen sind nicht eingeholt (siehe [KNOWN_ISSUES.md](KNOWN_ISSUES.md)).

## Texturen

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/textures/env/*` | selbst erzeugt, `tools/textures/build_textures.py` | eigener Inhalt | rein rechnerisch, ohne Fotos |
| `assets/textures/*` – `sculpt_*` | aus den gelieferten Modellen gebacken, bei `lindner` selbst gemalt, `tools/characters/sculpt` | wie die Modelle | Farbe, Relief, Masken für Stoff, Glanz und Krawatte |

## Bewegungen

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/motion/*` | [Carnegie Mellon University Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), BVH-Fassung von Bruce Hahne, geladen über den Spiegel [una-dinosauria/cmu-mocap](https://github.com/una-dinosauria/cmu-mocap) | laut README der BVH-Fassung: “CMU places no restrictions on the use of the original dataset”, “free for use in research and commercial projects worldwide” | 44 Ausschnitte (`tools/motion/clips.json`) auf das Skelett des Spiels übertragen, geglättet, als eigene Posenwerte gespeichert (`tools/motion/convert.mjs`) |

Gewünschter Hinweis der Datenbank: “The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.” Es sind Aufnahmen von Freiwilligen, nicht von den dargestellten Personen.

## Klang

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/audio/*` (58 MP3: Instrumente der Musik, Geräusche, Orte, Rufe) | selbst erzeugt: dieselben Rezepte wie bisher (`src/game/audio`), vorab berechnet mit `npm run assets:sounds` | eigener Inhalt | keine Aufnahmen, keine fremden Klänge, keine Stimme einer realen Person |

## Menübilder und Symbole

| Dateien | Herkunft | Lizenz |
| --- | --- | --- |
| `assets/ui/*` (Porträts, Arenen, Titelbild, Figurengruppen `cast_bosses` und `cast_group`) | Aufnahmen aus dem eigenen Spiel, `npm run assets:previews` | eigener Inhalt, abgebildete Figuren wie oben |
| `icons/*` | selbst gezeichnet, `tools/render-icons.mjs` | eigener Inhalt |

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

## Schrift und Software

| Bestandteil | Lizenz |
| --- | --- |
| Barlow, Barlow Condensed (Jeremy Tribby) | SIL Open Font License 1.1 |
| three.js, React, React Router, Zustand, Tailwind CSS, Workbox | MIT |

Der Build legt die vollständigen Lizenztexte der Bibliotheken als `licenses.md` neben das Spiel.

## Offene Punkte

| Punkt | Stand |
| --- | --- |
| Herkunft und Nutzungsrecht der fünfzehn gelieferten 3D-Modelle | vom Projektinhaber zu belegen (womit erstellt, von wem, ob Bearbeitung und Veröffentlichung erlaubt sind) |
| Urheber der gelieferten Effekt-Dateien | vom Projektinhaber zu bestätigen |
| Recht am eigenen Bild und Namensrecht der fünfzehn Personen, bei dreien auch nach ausländischem Recht | nicht geklärt |
| Bedingungen der Bewegungsdaten | vor einer Vermarktung mit dem aktuellen Text auf mocap.cs.cmu.edu abgleichen |
| Markenprüfung „Political Kombat“ | nicht erfolgt |
| Lizenz des eigenen Codes | nicht festgelegt, bis dahin alle Rechte vorbehalten |
| Von Hand gefertigte Figurenmodelle | nicht vorhanden |
