# Baustelle

Kran, Gerüst, Bauzaun, Maschinen und Drohnen, die in Berlin dort stehen, wo gerade am Spiel gebaut wird. Nur in der Entwicklung (bis auf den Auszug für den Alexanderplatz, siehe unten): Die Dateien liegen neben dem Code in `src/world/view/site/` und kommen in keine veröffentlichte Fassung.

```
python -I tools/site/load.py <roh>
blender --background --factory-startup --python tools/site/build.py -- <roh> <arbeit> show
blender --background --factory-startup --python tools/site/build.py -- <roh> <arbeit> <arbeit>/out
python -I tools/site/webp.py <arbeit> src/world/view/site
```

Der zweite Befehl macht ein Bild aller Teile (`<arbeit>/show.jpg`), der dritte `site.glb` in `<arbeit>/out` und die vier Bögen in `<arbeit>`. `site.glb` gehört danach nach `src/world/view/site/`.

- `load.py` lädt 18 freie Modelle (alle CC0, siehe `ASSET_REGISTER.md`).
- `build.py` baut in Blender, was es nicht frei gibt: Gerüst, Zaun, Kran, Tafel, Drohne. Es ruft am Ende `sheets.py` auf.
- `sheets.py` verkleinert die freien Modelle, trennt ab, was sich dreht, und legt alles auf zwei Bögen.
- `platz.py` macht daraus den kleinen Auszug für alle Spieler, die Baustellen am Alexanderplatz: `python -I tools/site/platz.py src/world/view/site public/assets/works`.
