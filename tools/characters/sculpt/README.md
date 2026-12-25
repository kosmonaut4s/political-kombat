# Vom fertigen 3D-Modell zur Spielfigur

Diese Werkzeuge machen aus einem unbeweglichen, texturierten GLB-Modell eine spielbare Figur: verkleinertes Netz, bewegliche Hände, Mund mit Zähnen, Skelett, Gesichtsformen und Texturen mit Färbemasken. Alle fünfzehn Figuren des Spiels sind so entstanden. Die Originale (je 40 bis 60 MB, bei Lindner 5 MB) liegen nicht im Repository, weil ihre Herkunft noch zu belegen ist, siehe [ASSET_REGISTER.md](../../../ASSET_REGISTER.md).

## Voraussetzungen

- Python 3.12 oder neuer mit `numpy scipy scikit-image opencv-python-headless pillow numba embreex xatlas PyMaxflow bpy`
- für Schritt 2b eine eigene Umgebung mit Python 3.11 und `mediapipe==0.10.21`
- Node und die Pakete des Spiels (`npm ci`), denn `fit.mjs` rechnet mit dem echten `PoseRig`
- `SCULPT_WORK=<Ordner>` für die Zwischenergebnisse, rund 550 MB pro Figur

## Ablauf

| Schritt | Aufruf | Ergebnis |
| --- | --- | --- |
| 1 | `prep.py <roh.glb> <id>` | verschweißtes Netz, Texturränder repariert |
| | `refine.py <roh.glb> <id> <Größe in m>` | statt `prep.py`, wenn nur ein grobes Netz mit Normalmap vorliegt: feines Netz, dessen Falten aus der Normalmap kommen |
| 1b | `paint.py <id>` | nur für ein Modell ohne Farben: malt Farbe und Rauheit, siehe „Modell ohne Farben“ |
| 2a | `views.py <id> body` | Ansichten aus vielen Richtungen |
| 2b | `landmarks.py <id> body` | Gelenke als 3D-Punkte |
| 2c | `spots.py <id>`, dann 2a mit `spots <datei> hands` und `face`, dann 2b mit `hands` und `face` | Nahaufnahmen, Finger- und Gesichtspunkte |
| 3a | `measure.py <id>` | Maße in der Mitte der Gliedmaßen, Sohlen, Kopfrichtung |
| 3b | `node fit.mjs <id> <m\|f> <Größe in m>` | Skelett in der Haltung des Modells |
| 3c | `glasses.py <id>` | nur mit `wire`: verschmolzene Brille herausgeschnitten und als saubere Linien beschrieben |
| 3d | `hair.py <id>` | nur mit `loose`: langes Haar von Schultern und Hals gelöst |
| 3e | `arms.py <id>` | Oberarme vom Rumpf gelöst, beide Seiten geschlossen |
| 4 | `reduce.py <id> [Dreiecke]` | Hände entfernt, Netz verkleinert |
| 5 | `unwrap.py <id> <m\|f>` | Lippen getrennt, Mundraum, Zähne und Hände (`hands.py`) ergänzt, Ärmelenden erneuert (`cuffs.py`), neue Texturkoordinaten |
| 6 | `bake.py <id> <m\|f>` | Farbe, Relief und Rauheit übertragen |
| 6b | `retouch.py <id>` | aufgemalte Reste von Brille, Ohrringen und Strähnen aus der Haut entfernt |
| 7 | `skin.py <id>` | Gewichte |
| 8 | `parts.py <id>` | Jacke, Hemd, Krawatte, Hose, Schuhe, Haut |
| 9 | `clean.py <id>` | Farbflecken entfernt, Schatten der angewinkelten Arme aus dem Stoff genommen (`shade.py`) |
| 10 | `edges.py <id>` | saubere Ränder zwischen Haut, Hemd, Jacke und Krawatte |
| 11 | `morphs.py <id>` | wütend, Schmerz, Lächeln, Mund offen |
| 12 | `export.py <id>` | GLB und drei WebP-Texturen (`OUT_C`, `OUT_T` lenken sie um); Brille und langes Haar als eigene Netze `m_glasses` und `m_hair` am Kopf. Die sechs Modelle der zweiten Lieferung werden enger gepackt (WebP 82/62/70 statt 86/78/82, Stoffbewegung nur für die schwingenden Punkte), damit alle fünfzehn zusammen klein bleiben. Wird eine Figur größer als 2,06 MB, sinkt die Qualität in kleinen Schritten weiter |
| 13 | `npm run assets:figures -- <id>` | Detailstufen und Körpermaße in der GLB-Datei, damit sie nicht jedes Gerät beim Laden ausrechnen muss; auch nach jeder späteren Änderung am Netz |

Die Schritte 3c, 3d, 3e und 6b gelten für die sechs Modelle der zweiten Lieferung (Baerbock, Wagenknecht, Lindner, Gysi, Lauterbach, Pistorius). Die ersten neun laufen ohne sie durch und bleiben dadurch unverändert.

`python3 -I` verwenden: Modelle aus fremder Hand sind Daten und sollen keinen Code nachladen können.

## Hinweise je Figur

`figures.json` enthält, was ein Modell braucht und die Werkzeuge nicht selbst erkennen:

| Bereich | Einträge |
| --- | --- |
| Stoffe | Farbe von Krawatte (`tie`), Hemd (`shirt`) und Brillendraht (`wire`, Stärke `wire_mm`), gemusterte Krawatte (`pattern`), Umriss der Krawatte (`strip`), Hosenschlitz (`fly`), Saum und Jackenrand (`hem`, `edge`, `tail`), Ausschnitt (`neckline`, `collar`, `top`, `veil`), Nacken (`nape`) |
| Farbe | Punkte, die übermalt (`paint`), behalten (`keep`) oder einem Stoff fest zugeordnet werden (`force`); Striche auf der Haut (`retouch`); Schatten der Arme (`lift`) und dunkle Risse (`cracks`) im Stoff |
| Arme | Gewicht der Handgelenke bei der Anpassung (`wrists`), Knochen auf die gemessenen Gelenke setzen (`arms`), neue Ärmelenden (`cuffs`), Trennung von Arm und Rumpf (`free`, mit Umrissen in `hints`, wenn die Rinne nicht eindeutig ist) |
| Haar und Netz | Höhe, ab der langes Haar gelöst wird (`loose`), Bart (`beard`), einzelne abstehende Fäden (`cut`) |

## Modell ohne Farben

Von Lindner gibt es nur ein grobes Netz mit 6.932 Dreiecken und einer Normalmap, keine Farbe. `refine.py` rechnet daraus ein feines Netz. `paint.py` malt es an:

- `paint_<id>.json` benennt Flächen jedes Materials aus festen Blickrichtungen. Von dort breiten sich die Materialien über die Oberfläche aus und treffen sich in den Falten des Reliefs.
- Jedes Material hat ein eigenes Rezept: Haut mit Rötungen, Poren und Bartschatten, Haare und Brauen als Strähnen entlang des Reliefs, Stoff mit Webart, Falten und Nähten. Wo sich die Figur selbst verschattet, wird es dunkler.
- `paint.py <id> materials` zeigt nur die Flächen in Signalfarben. Damit lassen sich die Umrisse prüfen.

Alle Farben dieser Figur sind also selbst gewählt und gemalt, geliefert ist nur die Form.

## Neue Figur

1. Schritte 1 bis 13 ausführen und das Ergebnis mit `tools/studio.html` im Entwicklungsserver von allen Seiten ansehen.
2. Eintrag in `src/game/characters/roster.ts` mit `look: { iris, second }` anlegen.
3. `npm run assets:previews portrait_<id>` für das Porträt, danach Herkunft im Asset-Register eintragen.
