# Das Robotertaxi

`public/assets/taxi` entsteht aus dem freien Modell „Car Concept“ (CC BY 4.0, Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH). Herkunft, Größe und Prüfsumme stehen in `ASSET_REGISTER.md`.

```
node tools/taxi/build.mjs <CarConcept.glb>
```

| Was geschieht | Wo |
| --- | --- |
| Nummernschild, Emblem und alle Bilder weglassen: dort stehen Logos, die nicht frei sind | `DROP`, `MATS` |
| Dreiecke verringern, je Teil verschieden stark, für die Nähe und für alle anderen | `KEEP` |
| Karosserie in 38 Platten zerlegen | `PLATES` |
| Lichtlinien entlang der offenen Kanten von Türen, Haube, Dach und Heck | `loops`, `ribbon` |
| Schmale Kapsel auf dem Dach, aus der das Taxizeichen leuchtet | `pod` |

Wie jede Platte aus dem Roboter kommt, steht in `src/world/view/city/RoboTaxiMoves.ts`. Eine neue Platte braucht dort einen Eintrag, sonst schlägt `tests/unit/roboTaxi.test.ts` fehl. Lack, Leder, Glas, Schrift und alle Lichter macht `RoboTaxiLook.ts`.
