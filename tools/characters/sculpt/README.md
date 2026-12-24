# Vom fertigen 3D-Modell zur Spielfigur

Diese Werkzeuge machen aus einem unbeweglichen, texturierten GLB-Modell eine spielbare Figur: verkleinertes Netz, bewegliche Hände, Mund mit Zähnen, Skelett, Gesichtsformen und Texturen mit Färbemasken. Alle neun gelieferten Modelle sind so entstanden. Die Originale (je 40 bis 60 MB) liegen nicht im Repository, weil ihre Herkunft noch zu belegen ist, siehe [ASSET_REGISTER.md](../../../ASSET_REGISTER.md).

## Voraussetzungen

- Python 3.12 oder neuer mit `numpy scipy scikit-image opencv-python-headless pillow numba embreex xatlas PyMaxflow bpy`
- für Schritt 2b eine eigene Umgebung mit Python 3.11 und `mediapipe==0.10.21`
- Node und die Pakete des Spiels (`npm ci`), denn `fit.mjs` rechnet mit dem echten `PoseRig`
- `SCULPT_WORK=<Ordner>` für die Zwischenergebnisse, rund 550 MB pro Figur

## Ablauf

| Schritt | Aufruf | Ergebnis |
| --- | --- | --- |
| 1 | `prep.py <roh.glb> <id>` | verschweißtes Netz, Texturränder repariert |
| 2a | `views.py <id> body` | Ansichten aus vielen Richtungen |
| 2b | `landmarks.py <id> body` | Gelenke als 3D-Punkte |
| 2c | `spots.py <id>`, dann 2a mit `spots <datei> hands` und `face`, dann 2b mit `hands` und `face` | Nahaufnahmen, Finger- und Gesichtspunkte |
| 3a | `measure.py <id>` | Maße in der Mitte der Gliedmaßen, Sohlen, Kopfrichtung |
| 3b | `node fit.mjs <id> <m\|f> <Größe in m>` | Skelett in der Haltung des Modells |
| 4 | `reduce.py <id> [Dreiecke]` | Hände entfernt, Netz verkleinert |
| 5 | `unwrap.py <id> <m\|f>` | Lippen getrennt, Mundraum, Zähne und Hände ergänzt, neue Texturkoordinaten |
| 6 | `bake.py <id> <m\|f>` | Farbe, Relief und Rauheit übertragen |
| 7 | `skin.py <id>` | Gewichte |
| 8 | `parts.py <id>` | Jacke, Hemd, Krawatte, Hose, Schuhe, Haut |
| 9 | `clean.py <id>` | Farbflecken entfernt |
| 10 | `edges.py <id>` | saubere Ränder zwischen Haut, Hemd, Jacke und Krawatte |
| 11 | `morphs.py <id>` | wütend, Schmerz, Lächeln, Mund offen |
| 12 | `export.py <id>` | GLB und drei WebP-Texturen (`OUT_C`, `OUT_T` lenken sie um) |

`python3 -I` verwenden: Modelle aus fremder Hand sind Daten und sollen keinen Code nachladen können.

`figures.json` enthält Hinweise zu einzelnen Figuren: Krawattenfarbe (`tie`), gemusterte Krawatte (`pattern`), Hosenschlitz (`fly`), Punkte, die übermalt (`paint`), behalten (`keep`) oder einem Stoff fest zugeordnet werden (`force`).

## Neue Figur

1. Schritte 1 bis 12 ausführen und das Ergebnis mit `tools/studio.html` im Entwicklungsserver von allen Seiten ansehen.
2. Eintrag in `src/game/characters/roster.ts` mit `look: { iris, second }` anlegen.
3. `npm run assets:previews portrait_<id>` für das Porträt, danach Herkunft im Asset-Register eintragen.
