# Asset-Register

Jede ausgelieferte Datei unter `public/assets` steht hier mit Herkunft und Lizenz. Ein Test (`tests/unit/content.test.ts`) schlägt fehl, sobald eine Datei fehlt.

**Grundregel:** keine Fotos, keine Scans, keine fremden Spielmodelle, keine Musik Dritter, keine Aufnahmen oder Nachahmungen echter Stimmen.

## Figuren

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/characters/*` (12 GLB) | Körper, Gelenke, Formziele, Anzug, Schuhe, Augen, Wimpern, Zähne, Augenbrauen: MakeHuman-Team über [HumanGenWeb](https://github.com/NastyFFM/HumanGenWeb) (Stand `a8ee33f`) und [vrm-avatar-maker](https://github.com/ffunch/vrm-avatar-maker) (Stand `1435345`) | CC0 1.0 | Maße und Gesichter mit eigenen Werten aus `tools/characters/roster.json`; Schnitt, Unterteilung, Gewichte, Gesichtsformen, Kurzhaar, Bartschatten, Haarknoten und Perlenkette selbst erzeugt |

Verwendete Einzelteile: `male_elegantsuit01`, `shoes01`, `eyelashes01`, `teeth_front`, Augenbrauen `eyebrow001`, `002`, `003`, `006`, `007`, `009`, `010` und `012`, Frisuren `bob01`, `long01`, `ponytail01`, `short01` bis `short04` (alle MakeHuman-Team), Brillen `sagerfrogs_glasses_03`, `sagerfrogs_glasses_04`, `tbm_glasses_frames_01` (spamrakuen).

Einordnung der Modelle: **stilisierte Karikaturen in Arbeit**, keine fertigen, lizenzierten Abbilder. Rechte an der Abbildung der Personen sind nicht eingeholt (siehe [KNOWN_ISSUES.md](KNOWN_ISSUES.md)).

## Texturen

| Dateien | Herkunft | Lizenz | Bearbeitung |
| --- | --- | --- | --- |
| `assets/textures/*` – `skin_*`, `eye_*`, `lashes`, `teeth`, `shoes`, `brow_*`, `hair_*` | MakeHuman-Team (Quellen wie oben) | CC0 1.0 | verkleinert, Haare und Brauen auf Helligkeit reduziert, damit sie im Spiel einfärbbar sind |
| `assets/textures/*` – `x_spamrakuen_*` | spamrakuen, MakeHuman-Community | CC0 1.0 | verkleinert |
| `assets/textures/*` – `suit_mask`, `suit_detail`, `fabric_normal`, `fur`, `strands` | selbst erzeugt, `tools/characters/build_characters.py`; Masken anhand der CC0-Anzugtextur | eigener Inhalt | – |
| `assets/textures/env/*` | selbst erzeugt, `tools/textures/build_textures.py` | eigener Inhalt | rein rechnerisch, ohne Fotos |

## Menübilder und Symbole

| Dateien | Herkunft | Lizenz |
| --- | --- | --- |
| `assets/ui/*` (Porträts, Arenen, Titelbild) | Aufnahmen aus dem eigenen Spiel, `npm run assets:previews` | eigener Inhalt |
| `icons/*` | selbst gezeichnet, `tools/render-icons.mjs` | eigener Inhalt |

Die vom Auftraggeber geschickten Bilder dienten nur als Vorlage für Kleidung, Spezialangriffe und Seitenaufbau. Sie sind weder im Spiel noch im Repository enthalten.

## Im Programm erzeugt

| Inhalt | Quelle |
| --- | --- |
| sechs Arenen samt Publikum, Fahnen und Einrichtung | `src/game/arenas` |
| Requisiten der Angriffe und Schlussworte | `src/game/effects/props` |
| Partikel und Treffer-Effekte | `src/game/effects` |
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
| Recht am eigenen Bild und Namensrecht der zwölf Personen | nicht geklärt |
| Markenprüfung „Political Kombat“ | nicht erfolgt |
| Lizenz des eigenen Codes | nicht festgelegt, bis dahin alle Rechte vorbehalten |
| Von Hand gefertigte Figurenmodelle | nicht vorhanden |
