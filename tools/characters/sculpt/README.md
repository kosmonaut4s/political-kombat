# Vom fertigen 3D-Modell zur Spielfigur

Diese Werkzeuge machen aus einem unbeweglichen, texturierten GLB-Modell eine spielbare Figur: verkleinertes Netz, Mund mit Zähnen, Skelett, Gesichtsformen und Texturen mit Färbemasken, Ärmel, die zu den beweglichen Händen passen, und Schultern, die jeder Haltung der Arme folgen. Die Hände selbst sind für alle Figuren dieselben und entstehen in [tools/characters/hands](../hands/README.md). Alle fünfzehn Figuren des Spiels sind so entstanden. Die Originale (je 40 bis 60 MB, bei Lindner 5 MB) liegen nicht im Repository, weil ihre Herkunft noch zu belegen ist, siehe [ASSET_REGISTER.md](../../../ASSET_REGISTER.md).

## Voraussetzungen

- Python 3.12 oder neuer mit `numpy scipy scikit-image opencv-python-headless pillow numba embreex xatlas PyMaxflow bpy`
- für Schritt 2b eine eigene Umgebung mit Python 3.11 und `mediapipe==0.10.21`
- Node und die Pakete des Spiels (`npm ci`), denn `fit.mjs`, `worn.mjs` und Schritt 16 rechnen mit dem Skelett und den Händen des Spiels
- `SCULPT_WORK=<Ordner>` für die Zwischenergebnisse, rund 550 MB pro Figur für die Schritte 1 bis 12, 6 MB für die übrigen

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
| 4 | `reduce.py <id> [Dreiecke]` | Hände des Modells entfernt, Netz verkleinert |
| 5 | `unwrap.py <id> <m\|f>` | Lippen getrennt, Mundraum und Zähne ergänzt, Ärmelenden erneuert (`cuffs.py`, nur wo `cuffs` es verlangt), neue Texturkoordinaten. Die Hände aus `hands.py`, die hier dazukommen, sind nur noch Platzhalter: Sie legen Handgelenk und Größe fest, Schritt 13 nimmt sie wieder heraus |
| 6 | `bake.py <id> <m\|f>` | Farbe, Relief und Rauheit übertragen |
| 6b | `retouch.py <id>` | aufgemalte Reste von Brille, Ohrringen und Strähnen aus der Haut entfernt |
| 7 | `skin.py <id>` | Gewichte |
| 8 | `parts.py <id>` | Jacke, Hemd, Krawatte, Hose, Schuhe, Haut |
| 9 | `clean.py <id>` | Farbflecken entfernt, Schatten der angewinkelten Arme aus dem Stoff genommen (`shade.py`) |
| 10 | `edges.py <id>` | saubere Ränder zwischen Haut, Hemd, Jacke und Krawatte |
| 11 | `morphs.py <id>` | wütend, Schmerz, Lächeln, Mund offen |
| 12 | `export.py <id>` | GLB und drei WebP-Texturen (`OUT_C`, `OUT_T` lenken sie um), noch mit den Platzhaltern an den Handgelenken und in der Haltung des Modells; Brille und langes Haar als eigene Netze `m_glasses` und `m_hair` am Kopf. Die sechs Modelle der zweiten Lieferung werden enger gepackt (WebP 82/62/70 statt 86/78/82, Stoffbewegung nur für die schwingenden Punkte), damit alle fünfzehn zusammen klein bleiben. Wird eine Figur größer als 2,06 MB, sinkt die Qualität in kleinen Schritten weiter |
| 12b | `cracks.py <id> [Ordner]` | nur wo das gelieferte Modell einen Riss in Farbe und Relief hat (Merz, linker Ärmel): übermalt ihn in allen drei Texturen entlang der Linien, die oben im Programm stehen. Nach jedem neuen `export.py` wiederholen, weil es die Texturen neu schreibt. `cracks.py ends <id,id,…\|all> [Ordner]` kommt nach Schritt 14: rollt die Ärmelenden flach ab und übermalt, was die alte Hemdmanschette als hellen Rand auf dem Stoff über dem neuen Saum hinterlassen hat, dazu schwarz gefüllte Löcher (`SPOTS` oben im Programm). Liest die GLB-Dateien nur |
| 13 | `../hands/strip.py <id>.glb bare/<id>.glb` | alte Hände heraus, alles andere bleibt Bit für Bit gleich |
| 13b | `node worn.mjs [<id> …]` | die neuen Hände, wie das Spiel sie der Figur ansetzt, nach `worn/`. Die Figur muss dafür in `roster.ts` stehen und in `public/assets/characters` liegen |
| 14 | `sleeves.py <id,id,…\|all> [bare] [sleeves]` | Ärmelenden: zerrissener Stoff am Handgelenk weg, der Ärmel dort enger, neuer Saum mit Futter und Hemdmanschette (oder Bündchen), passend zu den neuen Händen. Wo der Stoff weit hinauf zerrissen ist (`TORN`, Lindner), folgt der Schnitt genau der Kante des neuen Stoffs, der alte reicht an steilen Stellen weiter darunter und die Kante ist nach innen umgeschlagen; sonst klaffen dort Schlitze, durch die man die Manschette oder ins Dunkle sieht |
| 15 | `binding.py <id,id,…\|all> [sleeves] [bound]` | entspannen, trennen, binden, siehe „Schultern“ |
| 15c | `seam.py <id,id,…\|all> [sleeves] [Ordner]` | nimmt unter den Achseln aus Relief und Farbe, was von der alten Falte zwischen Ärmel und Jacke geblieben ist, siehe „Schultern“; bei den Figuren in `LIGHT` (Putin) außerdem helle Haarlinien und Punkte im dunklen Stoff. Ändert nur zwei Texturen, die GLB-Datei nicht. Einmal nach jedem neuen `export.py`, nach Schritt 15 |
| 12c | `collar.py <id,id,…> [Ordner] [Ergebnisse]` | saubere Kanten zwischen Hals, Hemdkragen und Revers auch dort, wo man erst beim Drehen des Kopfes hinsieht. Arbeitet auf den fertigen Bildern, ein zweiter Lauf findet nichts mehr |
| 15d | `chin.py <id,id,…> [Ordner] [Ergebnisse]` | hängt ein bärtiges Kinn an den Kopf, siehe „Bart über dunklem Hemd“; `chin.py check all` misst alle Figuren, `chin.py paint habeck` malt neu, was der gesenkte Kopf verdeckt hat |
| 15e | `weld.py <id,id,…\|all> [Ordner] [Ergebnisse]` | schließt haarfeine Risse: Wo eine Insel der Textur oder das Kopfstück endet, ist jeder Netzpunkt je Seite einmal gespeichert. Hingen die Seiten an verschiedenen Knochen, klaffte die Haut bei jeder Bewegung. Alle Punkte an einer Stelle bekommen dieselben Gewichte. Nach jedem Schritt, der bindet (15, 15d); `weld.py check all` zählt nur |
| 15f | `neckline.py <id,id,…\|all> [Ordner] [Ergebnisse]` | glatte Linien zwischen Hals, Hemd und Jacke, siehe „Hals und Kragen“. Ändert das Netz und alle drei Texturen. **Je Figur nur einmal**, danach 15e und 16 |
| 15g | `sockets.py <id,id,…\|all> [Ordner] [Ergebnisse]` | schließt eine hohle Augenhöhle: Bei Pistorius war die Vorlage hinter der rechten Pupille offen, 3 cm tief. Augen und Lider malt der Shader von vorn auf die Haut, also auch auf den Grund des Lochs. `sockets.py check all` misst nur. Danach 16 |
| 15h | `gutter.py <id,id,…\|all> [Ordner] [Ergebnisse]` | nimmt helle Zickzacklinien aus dem Stoff, siehe „Helle Linien im Stoff“. Ändert nur die Maske `_m.webp`, kein Netz. `gutter.py check all` misst nur |
| 15i | `eyeball.py <id,id,…\|all> [Ordner] [Ergebnisse]` | rundet, was in der Öffnung eines Auges liegt. Wo die Vorlage dort eine Stufe hat, verschwand die halbe Iris von der Seite hinter einer geraden Kante (Pistorius rechts). Die Punkte wandern nur entlang der Blickrichtung von vorn, dort ändert sich also nichts. Bisher für die acht Figuren Weidel, Baerbock, Lindner, Pistorius, Wagenknecht, Gysi, Lauterbach und Selenskyj angewendet. `eyeball.py check all` misst nur. Danach 16 |
| 15j | `touchup.py <id,id,…> [Ordner] [Ergebnisse]` | bessert einzelne Stellen an Merz und Söder aus (Krawattenknoten, Halsausschnitt, Fleck am Gürtel), siehe „Einzelne Stellen ausbessern“. `touchup.py show <id> …` zeigt eine Stelle mit Maßgitter |
| 16 | `npm run assets:figures -- <id>` | Detailstufen und Körpermaße in der GLB-Datei, damit sie nicht jedes Gerät beim Laden ausrechnen muss; auch nach jeder späteren Änderung am Netz |
| 17 | `mend.py <id,id,…\|all> [Ordner] [Ergebnisse]` | kleine Ausbesserungen von Hand, einzeln aufgelistet in `mend.json`: Flecken, helle Risse und unsaubere Stofflinien in Farbe, Relief und Maske, zerknitterte Stellen auch im Netz. `mend.py show <id> <bild.png> '<Blick>'` zeigt eine Stelle mit Millimeterraster, daraus stammen die Zahlen. Immer von den Bildern der Version 0.8.2 (Commit 22292b5) und den Modellen nach 15h ausgehen, damit jedes Bild nur einmal neu gespeichert wird. Nur Söder geht von den Bildern der Version 0.8.4 aus (Commit a2ea13c), weil 15j seine Bilder nach 0.8.2 noch einmal bearbeitet hat. Bei Weidel läuft vorher `gutter.py` über die Maske dieses Commits. Danach 16. `all` meint nur die Figuren aus `mend.json`. Stellen, die erst bei gedrehtem Kopf zu sehen sind, zeigt `"look"` im Blick; `"fold"` hellt gemalte Schatten in Falten auf, `"lean"` flacht gemalte Falten im Relief ab, `"dark"` malt neben einer Stofflinie den Schatten der Kante mit. Nicht ungesehen auf andere Figuren anwenden: Die Randkorrektur am Ende legte Weidel einen grauen Streifen an den weißen Kragen, bei ihr wirkt sie deshalb nur neben den ausgebesserten Stellen (`"rims": false`) |

Die Schritte 3c, 3d, 3e und 6b gelten für die sechs Modelle der zweiten Lieferung (Baerbock, Wagenknecht, Lindner, Gysi, Lauterbach, Pistorius). Die ersten neun laufen ohne sie durch und bleiben dadurch unverändert.

`python3 -I` verwenden: Modelle aus fremder Hand sind Daten und sollen keinen Code nachladen können.

`template_rig.json` enthält die Skelette von Scholz (`m`) und Merkel (`f`) aus Version 0.1.0. `fit.mjs` geht von ihren Maßen aus und übernimmt die Finger, `../hands/export.py` richtet die Hand danach aus.

## Fertige Figuren weiterbearbeiten

Die Schritte 13 bis 16 brauchen keine Originale, nur die fertige GLB-Datei. So sind die fünfzehn Figuren des Spiels zu ihren jetzigen Ärmeln und Schultern gekommen: Sie wurden nicht neu exportiert, denn von den ersten neun gibt es nur Zwischenergebnisse eines älteren Stands, mit denen `export.py` abbricht (`KeyError: 'ao'`). Ausgangspunkt ist der Commit `7be83f9`, der letzte vor den Detailstufen: `strip.py` kürzt deren Listen nicht mit.

```bash
cd tools/characters/sculpt && export SCULPT_WORK=$PWD/work && mkdir -p $SCULPT_WORK/old $SCULPT_WORK/bare
for id in merkel scholz merz habeck soeder weidel baerbock lindner pistorius wagenknecht gysi lauterbach zelensky putin trump; do
  git show 7be83f9:public/assets/characters/$id.glb > $SCULPT_WORK/old/$id.glb
  python3 -I ../hands/strip.py $SCULPT_WORK/old/$id.glb $SCULPT_WORK/bare/$id.glb   # 1 s je Figur
done
node worn.mjs               # 2 s
python3 -I sleeves.py all   # 5 s je Figur
python3 -I binding.py all   # etwa 1 Minute je Figur
cp $SCULPT_WORK/bound/*.glb ../../../public/assets/characters/ && npm --prefix ../../.. run assets:figures
python3 -I chin.py habeck,zelensky && python3 -I weld.py all   # Kinn und Risse, 15d und 15e
python3 -I neckline.py all && python3 -I sockets.py pistorius && python3 -I weld.py all && npm --prefix ../../.. run assets:figures   # Hals, Kragen und Auge, 15f und 15g, rund 1 Minute je Figur
# nur wenn die Bilder frisch aus export.py kommen, sonst sind sie schon übermalt:
# python3 -I cracks.py ends all && python3 -I seam.py all
# und immer, wenn eine Maske neu geschrieben wurde: python3 -I gutter.py all
```

Die Schritte 14 und 15 gehen von erhobenen Fäusten aus, der Haltung der gelieferten Modelle. Für eine Figur, die sie schon hinter sich hat, sind sie nicht gedacht: immer wieder bei `bare` anfangen.

Am 25.12.2026 mit diesen Programmen nachgerechnet: Schritt 13 bis 16 für alle fünfzehn Figuren. Am Ende stand jedes Mal Byte für Byte die Datei, die im Spiel liegt. Das gilt mit den Handdaten von damals; mit frischen aus `worn.mjs` weichen einzelne Punkte am Ärmelsaum um höchstens 0,2 Mikrometer ab. Danach wurde Schritt 15 geändert (Armloch bei 8,5 cm, siehe unten) und mit Schritt 16 für alle fünfzehn neu gerechnet, ausgehend von denselben Dateien aus Schritt 14; bei Baerbock, Gysi und Trump ergab ein zweiter Lauf von Schritt 15 Byte für Byte dieselbe Datei. Am 26.12.2026 lief Schritt 15 und 16 nach den Änderungen an `sleeves.py` und `armpit.py` noch einmal für alle fünfzehn: Vierzehn Dateien kamen Byte für Byte gleich heraus, nur Lindner ist neu.

Die Schritte 14 und 15 suchen in den Bildern der Figur nach ruhigen Stellen für den neuen Stoff. Seit `cracks.py ends` und `seam.py` darüber gegangen sind, finden sie zum Teil andere, gleich gute Stellen: Netz und Gewichte bleiben gleich, einige Texturkoordinaten des neuen Stoffs nicht. Wer die Dateien Byte für Byte wiederholen will, legt für diese beiden Schritte die Bilder aus dem Commit `834cbbf` hin. Nur Merz’ Ärmel stammen von einem noch älteren Bild, Schritt 14 trifft sie auf 0,2 mm genau.

## Schultern

Die Modelle kamen mit erhobenen Fäusten. Auf ein Skelett in dieser Haltung gebunden, sah jede ruhig stehende Figur aus, als wären ihre Schultern gebrochen: Der Stoff musste die ganze Strecke nach unten mitgehen. `binding.py` macht deshalb dreierlei:

1. **Entspannen** (`relax.py`): Die Arme gehen in die Haltung, die sie am häufigsten haben, hängend und leicht gebeugt. Der Stoff verhält sich dabei elastisch (`elastic.py`), Falten des erhobenen Arms werden geglättet, beide Ärmel gleich dick.
2. **Trennen** (`armpit.py`): Wo Ärmel und Jacke unter der Achsel zusammengewachsen sind, wird entlang der Falte geschnitten, bis 8,5 cm unter das Schultergelenk (`TOP`, für 1,75 m Größe). Mit 12 cm hing der Stoff dazwischen unter jedem gehobenen Arm wie ein Flügel. Innenseite des Ärmels und Seite der Jacke bekommen neuen Stoff von einer möglichst großen ruhigen Stelle daneben, damit das Gewebe erkennbar bleibt. Das Ergebnis bleibt in `relaxed/` liegen, bis sich die Figur oder eines der Programme ändert.
3. **Binden**: Für zwölf Haltungen des Arms zeigt der elastische Stoff, wie die Schulter mitgehen müsste. Die Gewichte von Rumpf, Schlüsselbein, Hilfsknochen und Arm werden so gewählt, dass sie dem am nächsten kommen. Tief in der Achsel richten sich die Normalen nach den Haltungen, in denen man sie sieht (`facing`), sonst leuchtet dort bei gehobenem Arm ein Streifen. Die linken Schulterpolster von Wagenknecht und Lauterbach stehen in der Vorlage weiter vor als die rechten und werden vorher herangeholt (`PAD`), sonst sehen sie bei verschränkten Armen aus wie Puffärmel.

Danach stört noch, was in den Bildern steht. Relief und Farbe zeigen unter der Achsel weiter die Falte, in der Ärmel und Jacke eins waren: fingerbreit, steil und dunkel. Solange die Arme hingen, sah das niemand. Jetzt läuft sie am Rand des neuen Stoffs entlang und stand unter jedem gehobenen Arm als ausgefranste, dunkel gekerbte Kante. `seam.py` nimmt sie heraus. Je näher am Schnitt, desto flacher muss das Relief sein (2,5 Grad am Schnitt, frei ab 4,5 cm) und desto näher muss die Farbe an der des neuen Stoffs liegen; was schon in diesen Grenzen liegt, bleibt, wie es ist. Gewebe und Falten der Jacke weiter weg ändern sich nicht. Keine Bilddatei wird dadurch mehr als 8 % größer, die meisten werden kleiner.

Dunkel bleibt es in der Achsel trotzdem: Zwischen Arm und Rumpf ist jetzt wirklich Luft, und dorthin kommt kein Licht. Das ist kein Loch im Netz.

`girdle.py` enthält dieselben Formeln und Zahlen für das Schlüsselbein wie `GIRDLE` und `LIMIT` in `src/game/animation/arms.ts`. Wer sie dort ändert, muss sie hier nachziehen und Schritt 15 für alle Figuren wiederholen.

Zum Ansehen ohne Texturen: `relax.py <ids> <bild.jpg>` zeigt die Figur vorher und entspannt, `armpit.py <ids> <bild.jpg>` Ärmel und Jacke einzeln rund um die Achsel.

## Bart über dunklem Hemd

`skin.py` sucht den Stoff nach der Farbe. Graue Stoppeln direkt über einem schwarzen Hemd hielt es für Stoff: Die Unterseite von Habecks Kinn hing deshalb bis zur Hälfte am Brustkorb, bei Selenskyj ein kleineres Stück. In der Datei ist der Kopf gesenkt, da fällt es nicht auf. Sobald die Figur geradeaus schaut, zog sich der Bart zu einem langen Lappen, bei Habeck um 4 cm. `chin.py` gibt das Kinn ganz dem Kopf und lässt die Anteile von dort zur Kehle gleichmäßig in das übergehen, was ringsum schon stimmt. `check` sagt für jede Figur, wie weit sich das Kinn vom Kopf löst, wenn er sich um 20° hebt oder senkt: vorher 30,0 mm bei Habeck und 12,1 mm bei Selenskyj, jetzt 0; bei den übrigen dreizehn höchstens 4,3 mm. `tests/unit/rig.test.ts` prüft es bei jedem Stand.

Wo der Kiefer in Habecks Vorlage auf der Schulter lag, hatte das Bild einen glatten braunen Fleck ohne Stoppeln, und Haut und Hemd liefen in langen Zacken ineinander. `paint` setzt dort Farbe aus der Umgebung und Stoppeln von einer sauberen Stelle der linken Wange ein und zieht eine glatte Kante zum Hemd.

## Hals und Kragen

In den Vorlagen ist der Kopf gesenkt und zur Seite gedreht. Haut und Hemdkragen liegen dort eng aufeinander, und genauso eng liegt das Bild auf dem Netz. Schaut die Figur geradeaus, zieht sich der Streifen auseinander: Ein Bildpunkt war dann bis zu 10 mm lang und lag schräg über der Kante. Was man mit solchen Punkten malt, bekommt Zacken, egal wie sauber die Linie gedacht ist. `collar.py` konnte sie nur weicher machen.

`neckline.py` schneidet den Streifen aus dem Bild und gibt ihm an einer freien Stelle einen eigenen Platz, mit gleichmäßigen Punkten von 0,6 bis 0,8 mm. Dann legt es zwei glatte Linien auf die Oberfläche, eine zwischen Haut und Stoff, eine zwischen Hemd und Jacke, und malt neu, was auf der falschen Seite steht oder fleckig ist. Wer unter der Jacke nichts trägt, das man am Hals sieht, bekommt nur eine Linie. Kehle, Krawatte, Haare und Bart bleiben unberührt. Alte Netzpunkte behalten ihre Nummern, neue kommen hinten an. Was nur für einzelne Figuren gilt, steht oben im Programm, etwa Merkels Halskette (`ABOVE`) oder Habecks abstehender Kragen (`LOOSE`): Innen ist er so dunkel wie das Haar, das darauf liegt. Ohne den Hinweis hält das Programm ihn für Haar und malt dazwischen Haut.

Das Programm braucht Netz und Texturen im selben Stand und darf nicht über sein eigenes Ergebnis laufen. Ausgangsstand für alle fünfzehn ist der Commit `4eaebed` (Version 0.8.0). Wer die Schritte 13 bis 15 wiederholt, holt auch die Texturen von dort, sonst passen sie nicht zum Netz.

## Helle Linien im Stoff

Die Maske sagt dem Shader, was Jacke ist (Rot) und wie rau sie ist. Bei neun Figuren war sie zwischen den Inseln der Textur schwarz. Beim Verkleinern, beim Speichern als WebP und in den Mipmaps mischte sich dieses Schwarz in die letzten Punkte jeder Insel. Dort galt Stoff nur noch halb als Stoff und glänzte: Jede Inselgrenze lief als helle Zickzacklinie über Rücken, Ärmel und Beine, am deutlichsten an der Achsel. `gutter.py` nimmt für die Punkte am Rand, was die nächsten gesunden Punkte auf der Oberfläche sagen, auch über die Grenze hinweg, und füllt den Raum zwischen den Inseln mit dem nächsten Rand. Weidel und Selenskyj kamen erst in Version 0.8.5 an die Reihe; bei ihnen waren außerhalb der Inseln noch 46 und 43 % verloren, jetzt 11 und 5 %. `check` nennt, wie viel Prozent des Stoffs am Rand verloren sind. Was nach dem Lauf übrig bleibt (5 bis 13 %), sind echte Grenzen zwischen Jacke, Hemd und Haut.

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

1. Schritte 1 bis 12 ausführen.
2. Eintrag in `src/game/characters/roster.ts` mit `look: { iris, second, hands }` anlegen; den Hautton für `hands` misst `../hands/tone.py`.
3. Schritte 13 bis 16 ausführen und das Ergebnis mit `tools/studio.html` im Entwicklungsserver von allen Seiten ansehen. Welche Figur Hemd, Strick oder einen zerrissenen Ärmel trägt, steht oben in `sleeves.py`.
4. `npm run assets:previews portrait_<id>` für das Porträt, danach Herkunft im Asset-Register eintragen.

## Einzelne Stellen ausbessern

`touchup.py` (Schritt 15j) liest die Umrisse aus `touchup.json`. Alle Angaben sind Millimeter ab dem Halsgelenk, gesehen aus der Richtung `from` (Drehung, Neigung).
* `even`: Dreiecke mit weit gezogenen Bildpunkten (Krawattenknoten: bis 4,3 mm je Bildpunkt) bekommen einen neuen Platz im Bild mit etwa 0,6 mm.
* `smooth`: glättet das Netz im Umriss. `paint`: malt Haut, Hemd, Jacke oder Krawatte aus der Umgebung neu; `fill` nimmt nur einen Fleck heraus.
* **Nur einmal je Figur anwenden**, immer auf den Stand vor Schritt 15j (Commit d7d7826), nie auf das eigene Ergebnis. Danach `npm run assets:figures -- <id>`.
* Der Umriss trifft auch Stoff, der bis 4 mm dahinter liegt. Zu lange Umrisse färben deshalb verdeckte Lagen, die man von der Seite sieht. Also immer aus mehreren Richtungen ansehen.
