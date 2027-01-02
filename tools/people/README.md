# Passanten der Stadt

Die dreiundzwanzig Leute unter `public/assets/people` und ihre Bewegungen stammen aus der **Microsoft Rocketbox Avatar Library**, [github.com/microsoft/Microsoft-Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), Stand `0943055db6ec570bcef9f2c8b41c9e5467c808f9`. MIT-Lizenz, Copyright (c) 2020 Microsoft; der Lizenztext liegt als `LICENSE.txt` neben den Dateien. Es sind erfundene Personen, keine realen.

| Datei | Vorlage | Datei | Vorlage |
| --- | --- | --- | --- |
| `m1` | Male_Adult_07 | `f1` | Female_Adult_09 |
| `m2` | Business_Male_03 | `f2` | Female_Adult_04 |
| `m3` | Male_Adult_04 | `f3` | Female_Adult_15 |
| `m4` | Male_Adult_18 | `f4` | Business_Female_01 |
| `m5` | Male_Adult_03 | `f5` | Female_Adult_07 |
| `m6` | Male_Adult_17 | `f6` | Female_Adult_14 |
| `m7` | Construction_Male_07 | `f7` | Female_Adult_01 |
| `m8` | Male_Adult_01 | `f8` | Female_Adult_05 |
| `m9` | Male_Adult_06 | `f9` | Female_Adult_12 |
| `m10` | Male_Adult_10 | `f10` | Female_Party_01 |
| `m11` | Male_Adult_13 | `m12` | Male_Adult_20 |
| `m13` | Gardener_Male_01 | | |

## Was geändert wurde

- Form: zwei Stufen mit höchstens 6500 und 1200 Dreiecken. Keine Ecke wurde verschoben, beide Stufen teilen sich dieselben Ecken. Was im Kopf nie zu sehen ist, wie die Mundhöhle, fehlt.
- Knochen: 34 statt 80. Das Gesicht hängt am Kopf, Ring- und kleiner Finger am Mittelfinger, die letzten Fingerglieder am vorletzten. Oberschenkel hängen an der Hüfte und Schlüsselbeine an der Brust, wo sie sich auch im Original nicht wegbewegen.
- Bild: Körper, Kopf und Haare in einem WebP von 1536 x 1024. Leere Flächen sind mit den Farben daneben gefüllt. Der Name eines Herstellers auf der Jacke von `m6` ist übermalt, der Helm von `m7` ist einfarbig gelb.
- Bewegungen: 20 Bilder in der Sekunde, nur Drehungen und der Ort der Hüfte. Aus langen Aufnahmen ist ein Stück genommen, dessen Ende zum Anfang passt; die letzte Viertelsekunde führt dorthin zurück. Beim Gehen und Laufen ist die Vorwärtsbewegung herausgerechnet. `umbrella` ist gespiegelt, damit der Schirm in der rechten Hand ist. `phone` haben die Frauen von den Männern.

## Neu bauen

Zum Spielen ist nichts davon nötig, die fertigen Dateien liegen im Repository. Gebraucht werden Blender 5.3, Node und Python mit NumPy und Pillow. `<roh>` enthält je Vorlage einen Ordner mit ihrem Namen, darin die `.fbx` und die Bilder `*_body_color.tga`, `*_head_color.tga` und `*_opacity_color.tga`, dazu den Ordner `bewegungen` mit den `*.max.fbx`. `<arbeit>` ist ein leerer Ordner für Zwischenstände.

```
blender --background --factory-startup --python tools/people/take.py -- <roh> <arbeit> people
blender --background --factory-startup --python tools/people/take.py -- <roh> <arbeit> moves f
blender --background --factory-startup --python tools/people/take.py -- <roh> <arbeit> moves m
node tools/people/thin.mjs <arbeit>
python -I tools/people/pack.py <roh> <arbeit>
blender --background --factory-startup --python tools/people/check.py -- numbers
```

Ändern sich die Bewegungen, gehören Sekunden und Meter aus `<arbeit>/moves_*.json` nach `src/world/people/cast.ts`. `check.py` liest nur die fertigen Dateien und rechnet wie das Spiel: Füße am Boden, Gang ohne Rutschen, Übergang ohne Ruck. Mit `picture` statt `numbers` zeichnet es jede Person in jeder Bewegung.

`node tools/people/blows.mjs` rechnet Schläge, Deckung, Treffer, Sturz und Aufstehen aus den Bewegungen des Kampfes nach `public/assets/people/blows.bin`. Nötig, sobald sich `combat/baseMoves.ts` oder eine dieser Bewegungen ändert; Namen und Bilder stehen in `src/world/people/blows.ts`.

Neue Bewegungen kommen hinten an, ohne die alten neu zu rechnen: Eintrag in `MORE` in `take.py`, die alten `moves_f.bin` und `moves_m.bin` in den Arbeitsordner kopieren, dann `take.py` mit `more f` und `more m` laufen lassen. Die Reihenfolge muss zu `CLIPS` in `src/world/people/cast.ts` passen.
