# Der Lieferroboter

`public/assets/robot` ist eigene Arbeit, nur mit Blender und Pillow gebaut, nach einem Bild des Projektinhabers mit sechs Ansichten. Nichts wurde geladen. Schrift: Barlow Condensed (OFL), liegt dem Spiel schon bei.

| Schritt | Datei |
| --- | --- |
| Aufdrucke, Fugen, Schlitze, Kratzer, je Seite ein Blatt | `art.py` |
| Form: Platten über einem dunklen Kern, Visier, Mast, ein Rad | `build.py` |
| Bilder aus den Ansichten der Vorlage, zum Vergleichen | `show.py` |
| Texturen backen, verdeckte Flächen entfernen, `robot.glb` schreiben (nah und fern) | `bake.py` |

`<arbeit>` ist ein leerer Ordner. Blender 5, Python mit Pillow und NumPy, eine Grafikkarte mit OptiX.

```
python tools/robot/art.py <arbeit>
blender --background --factory-startup --python tools/robot/build.py -- <arbeit> show
blender --background --factory-startup --python tools/robot/build.py -- <arbeit> public/assets/robot
python -c "from PIL import Image; [Image.open(f'<arbeit>/{n}.png').convert('RGB').save(f'public/assets/robot/{n}.webp', quality=q, method=6) for n, q in (('robot', 90), ('robot-n', 94))]"
```

Das Rad gibt es nur einmal, das Spiel setzt es sechsmal ein und dreht es. Woraus eine Ecke ist und was sie bewegt, steht in zwei Zahlen (`_PART`), die `src/world/view/city/LifeRobotLook.ts` liest. Maße von Rädern und Achsen stehen auch in `LifeRobotPose.ts`; `tests/unit/robot.test.ts` vergleicht beide.
