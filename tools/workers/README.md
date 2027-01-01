# Die arbeitenden Roboter

`public/assets/workers` entsteht aus sechs freien Modellen von mint.gg (CC0). Herkunft, Größe und Prüfsummen stehen in `ASSET_REGISTER.md`.

```
node tools/workers/build.mjs <Ordner mit den .glb> [sweep|lamp|vote|office|demo …]
python -I tools/workers/pictures.py <Ordner mit den .glb> public/assets/workers
```

| Was geschieht | Wo |
| --- | --- |
| Modell in bewegliche Teile zerlegen, Dreiecke für nah und fern verringern | `build.mjs` |
| Bilder verkleinern, fremde Schriften und Zeichen entfernen | `pictures.py` |
| Runden durch die Stadt suchen: nur freies Pflaster, nie an stillen Orten, keine Kehrtwende auf der Stelle | `rounds.test.ts` |

Die Runden braucht man nur neu, wenn sich Straßen oder Plätze ändern. Die Suche läuft in Vitest und dauert etwa vier Minuten:

```
cp tools/workers/rounds.test.ts tests/unit/tmp.test.ts
node node_modules/vitest/vitest.mjs run tests/unit/tmp.test.ts --testTimeout=3600000
rm tests/unit/tmp.test.ts
```

Sie schreibt `src/world/guide/workerRounds.ts`, und `rounds.txt` nennt Länge und Halte. Ob eine Runde noch frei ist, prüft `tests/unit/workers.test.ts` bei jedem Testlauf.

Bewegung: `src/world/view/city/WorkerMoves.ts`. Aussehen und Schrift: `WorkerLook.ts`. Licht und Hologramme: `Workers.ts` im selben Ordner. Texte: `src/world/guide/workerTexts.ts`.
