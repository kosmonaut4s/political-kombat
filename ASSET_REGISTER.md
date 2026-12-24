# Asset-Register

Jede ausgelieferte Datei unter `public/assets` steht hier mit Herkunft und Lizenz. Ein Test (`tests/unit/content.test.ts`) schlägt fehl, sobald eine Datei fehlt.

**Grundregel:** keine Fotos, keine Scans, keine Musik Dritter, keine Aufnahmen oder Nachahmungen echter Stimmen. Fremdes Material kommt nur mit bekannter Herkunft ins Spiel; was davon noch zu belegen ist, steht unter „Offene Punkte“.

## Figuren

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/characters/*` – `merkel`, `scholz`, `merz`, `habeck`, `soeder`, `weidel`, `trump`, `putin`, `zelensky` (9 GLB) | 3D-Modelle, vom Projektinhaber am 24.12.2026 geliefert | **noch zu belegen**, siehe „Offene Punkte“ | mit `tools/characters/sculpt` umgebaut: Netz verkleinert, Hände, Mundraum und Zähne ergänzt, Farbe und Relief neu gebacken, Farbränder gesäubert, Skelett, Gewichte, Gesichtsformen und Färbemasken selbst erzeugt. Die Originaldateien liegen nicht im Repository |
| `assets/characters/*` – `baerbock`, `lindner`, `pistorius`, `wagenknecht`, `gysi`, `lauterbach` (6 GLB) | Körper, Gelenke, Formziele, Anzug, Schuhe, Augen, Wimpern, Zähne, Augenbrauen: MakeHuman-Team über [HumanGenWeb](https://github.com/NastyFFM/HumanGenWeb) (Stand `a8ee33f`) und [vrm-avatar-maker](https://github.com/ffunch/vrm-avatar-maker) (Stand `1435345`) | CC0 1.0 | Maße und Gesichter mit eigenen Werten aus `tools/characters/roster.json`; Schnitt, Unterteilung, Gewichte, Gesichtsformen, Kurzhaar, Bartschatten, Haarknoten und Perlenkette selbst erzeugt |

Verwendete Einzelteile: `male_elegantsuit01`, `shoes01`, `eyelashes01`, `teeth_front`, Augenbrauen `eyebrow001`, `002`, `003`, `006`, `010` und `012`, Frisuren `long01`, `ponytail01`, `short03` und `short04` (alle MakeHuman-Team), Brillen `sagerfrogs_glasses_04`, `tbm_glasses_frames_01` (spamrakuen).

Die Rezepte der sechs ersetzten MakeHuman-Figuren stehen weiter in `tools/characters/roster.json` (`"sculpted": true`). Damit lassen sie sich jederzeit neu bauen, falls ein geliefertes Modell nicht verwendet werden darf.

Einordnung der Modelle: **satirische Karikaturen**, keine lizenzierten Abbilder. Rechte an der Abbildung der Personen sind nicht eingeholt (siehe [KNOWN_ISSUES.md](KNOWN_ISSUES.md)).

## Texturen

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/textures/*` – `skin_*`, `eye_*`, `lashes`, `teeth`, `shoes`, `brow_*`, `hair_*` | MakeHuman-Team (Quellen wie oben) | CC0 1.0 | verkleinert, Haare und Brauen auf Helligkeit reduziert, damit sie im Spiel einfärbbar sind |
| `assets/textures/*` – `x_spamrakuen_*` | spamrakuen, MakeHuman-Community | CC0 1.0 | verkleinert |
| `assets/textures/*` – `suit_mask`, `suit_detail`, `fabric_normal`, `fur`, `strands` | selbst erzeugt, `tools/characters/build_characters.py`; Masken anhand der CC0-Anzugtextur | eigener Inhalt | – |
| `assets/textures/env/*` | selbst erzeugt, `tools/textures/build_textures.py` | eigener Inhalt | rein rechnerisch, ohne Fotos |
| `assets/textures/*` – `sculpt_*` | aus den neun gelieferten Modellen gebacken, `tools/characters/sculpt` | wie die Modelle | Farbe, Relief, Masken für Stoff, Glanz und Krawatte |

## Bewegungen

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/motion/*` | [Carnegie Mellon University Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), BVH-Fassung von Bruce Hahne, geladen über den Spiegel [una-dinosauria/cmu-mocap](https://github.com/una-dinosauria/cmu-mocap) | laut README der BVH-Fassung: “CMU places no restrictions on the use of the original dataset”, “free for use in research and commercial projects worldwide” | 37 Ausschnitte (`tools/motion/clips.json`) auf das Skelett des Spiels übertragen, geglättet, als eigene Posenwerte gespeichert (`tools/motion/convert.mjs`) |

Gewünschter Hinweis der Datenbank: “The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.” Es sind Aufnahmen von Freiwilligen, nicht von den dargestellten Personen.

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
| Musik, Geräusche, Publikum, Rufe | `src/game/audio` (Synthese zur Laufzeit) |
| Ansagen | Sprachausgabe des Geräts, sofern eingeschaltet; keine Stimme einer realen Person |

## Schrift und Software

| Bestandteil | Lizenz |
| --- | --- |
| Barlow, Barlow Condensed (Jeremy Tribby) | SIL Open Font License 1.1 |
| three.js, React, React Router, Zustand, Tailwind CSS, Workbox | MIT |

Der Build legt die vollständigen Lizenztexte der Bibliotheken als `licenses.md` neben das Spiel.

## Offene Punkte

| Punkt | Stand |
| --- | --- |
| Herkunft und Nutzungsrecht der neun gelieferten 3D-Modelle | vom Projektinhaber zu belegen (womit erstellt, von wem, ob Bearbeitung und Veröffentlichung erlaubt sind) |
| Urheber der gelieferten Effekt-Dateien | vom Projektinhaber zu bestätigen |
| Recht am eigenen Bild und Namensrecht der fünfzehn Personen, bei dreien auch nach ausländischem Recht | nicht geklärt |
| Bedingungen der Bewegungsdaten | vor einer Vermarktung mit dem aktuellen Text auf mocap.cs.cmu.edu abgleichen |
| Markenprüfung „Political Kombat“ | nicht erfolgt |
| Lizenz des eigenen Codes | nicht festgelegt, bis dahin alle Rechte vorbehalten |
| Von Hand gefertigte Figurenmodelle | nicht vorhanden |
