# Die Drohnen und ihre Ports

`public/assets/drones` entsteht aus 19 freien Modellen von mint.gg (CC0). Herkunft, Größe und Prüfsummen stehen in `ASSET_REGISTER.md`. Das Werkzeug zum Zerlegen teilen sie sich mit den Robotern (`tools/workers/cut.mjs`).

```
node tools/drones/build.mjs <Ordner mit den .glb> [film|press|parcel|box|pad|desk|spark|gift-crown …]
python -I tools/workers/pictures.py <Ordner mit den .glb> public/assets/drones drones
```

Die Plätze der Ports sucht `ports.test.ts`: freies, ebenes Pflaster, nie an stillen Orten, nicht auf der Runde eines Roboters, und eine Flugbahn zwischen den Häusern hindurch. Das braucht man nur neu, wenn sich Straßen, Plätze oder Runden ändern, und dauert etwa 20 Sekunden:

```
cp tools/drones/ports.test.ts tests/unit/tmp.test.ts
node node_modules/vitest/vitest.mjs run tests/unit/tmp.test.ts --testTimeout=3600000
rm tests/unit/tmp.test.ts
```

Es schreibt `src/world/guide/dronePorts.ts`. Ob ein Port noch frei steht, prüft `tests/unit/drones.test.ts` bei jedem Testlauf.

Ablauf und was Mitspieler davon hören: `src/world/guide/drones.ts`. Texte: `droneTexts.ts` daneben. Modelle und Shader: `src/world/view/city/Gears.ts`. Flug, Licht und Hologramme: `DroneShow.ts` im selben Ordner.
