# Die Hände der Figuren

Alle fünfzehn Figuren tragen dieselbe Hand: `public/assets/characters/hands.glb` mit den drei Bildern `public/assets/textures/hands_{c,n,m}.webp`. Es ist eine linke Hand in zwei Ausprägungen (Mann und Frau) mit fünf einzeln beweglichen Fingern; Größe, Ausprägung, Hautton und Falten stellt `src/game/characters/hands.ts` je Figur ein, die Finger bewegt `src/game/animation/fingers.ts`. Diese Werkzeuge bauen die Dateien aus einer freien Vorlage.

## Vorlage

Hände der „Godot XR Tools“ von Miodrag Sejic (DigitalN8m4r3), CC0 1.0, [GodotVR/godot-xr-tools](https://github.com/GodotVR/godot-xr-tools), Stand `6c6189bdfcdf855052ef1aeb9f3e0ec4c7a7eb60`. Die fünf Dateien liegen nicht im Repository, zusammen sind sie 4 MB groß:

```bash
cd tools/characters/hands && mkdir -p work/kit
from=https://raw.githubusercontent.com/GodotVR/godot-xr-tools/6c6189bdfcdf855052ef1aeb9f3e0ec4c7a7eb60/addons/godot-xr-tools/hands
for f in model/hand_l.gltf model/Hand_Nails_L.gltf textures/caucasian_realistic_baseColor.png textures/hands_normal.png textures/hands_occlusionRoughnessMetallic.png; do curl -sSf -o work/kit/$(basename $f) $from/$f; done
```

Dazu kommen aus `../sculpt`: `hands.npz` (die alte Hand; auf sie wird die Vorlage gelegt, damit Handgelenk und Finger zu den Skeletten passen) und `template_rig.json` (Fingergelenke der Skelette).

## Voraussetzungen

- Python mit `numpy scipy opencv-python-headless pillow numba embreex xatlas bpy`. Gelaufen ist es mit Python 3.13.18, bpy 5.3.1, numpy 2.5.5, scipy 1.18.1, opencv 5.1.0.95, pillow 13.0.0, numba 0.68.1, embreex 4.4.0.post1 und xatlas 0.0.11. Andere Versionen können die Ecken anders zählen und die Bilder anders packen.
- Node und die Pakete des Spiels (`npm ci`) für die Detailstufen (`levels.mjs`)
- `HANDS_WORK=<Ordner>` für die Zwischenergebnisse (ohne Angabe `work/`, steht in `.gitignore`), `HANDS_KIT=<Ordner>` für die Vorlage (ohne Angabe `work/kit/`)

## Ablauf

Alle Schritte ohne Angaben aufrufen, `python3 -I <Schritt>.py`. Die Zeiten stammen von einem Rechner mit vier Kernen, auf dem nebenher anderes lief.

| Schritt | Aufruf | Ergebnis | Zeit |
| --- | --- | --- | --- |
| 1 | `kit.py` | `frame.npz`: Vorlage auf die alte Hand gelegt und ausgerichtet (x zum Mittelfinger, y aus dem Handrücken, z zum Daumen; Millimeter) | 1 s |
| 2 | `quads.py` | `quads.npz`: Vierecke statt Dreiecke, Nägel und Haut getrennt | 1 s |
| 3 | `mesh.py` | `shape0–2.npz`: Proportionen berichtigt, Stumpf des Unterarms, eigenes Blatt für die Bilder (`uv.py`), ein- und zweimal unterteilt | 8 s |
| 4 | `bake.py` | `skin.npz`: Farbe als Anteil am mittleren Hautton, Relief mit Adern und Falten, Rauheit | 20 s |
| 5 | `build.py` | `builds.npz`: Hand eines Mannes und einer Frau | 1 s |
| 6 | `export.py` | `hands.glb` und drei WebP-Bilder direkt ins Spiel; `OUT_C` und `OUT_T` lenken sie um | 2 s |

Gemeinsam benutzt werden `cage.py` (Proportionen und Gelenke), `rig.py` (Knochen, Gewichte, Beugung wie in `fingers.ts`), `relief.py` (Knöchel, Sehnen, Elle) und `paths.py`.

Zwei Werkzeuge liefern Zahlen für den Quelltext:

| Aufruf | Ergebnis | Zeit |
| --- | --- | --- |
| `shapes.py` (nach Schritt 3) | Handformen für `SHAPES` in `fingers.ts`: Die Finger sollen sich oder einen Griff berühren, ohne ineinander zu drücken | 28 s |
| `tone.py` (mit `SCULPT_WORK`) | Hautton der alten Hände und des Gesichts jeder Figur für `hands` in `roster.ts` | 7 s |

`strip.py <figur.glb> <ziel.glb>` nimmt einer fertigen Figur die alten Hände ab, siehe Schritt 13 in [../sculpt/README.md](../sculpt/README.md).

## Was sich nachbauen lässt und was nicht

Am 25.12.2026 aus der Vorlage neu gebaut: `hands.glb` und alle drei Bilder sind Byte für Byte gleich mit den ausgelieferten.

- `shapes.py` ergibt die Zahlen von `soft`, `grip` und `pinch` genau; `loose`, `flat` und `fan` sind von Hand gesetzt. Bei `fist` und `point` stimmen die vier Finger. Der **Daumen** dieser beiden Formen stammt aus einer späteren Suche mit den Fingern des Spiels selbst, bei der der Daumen nachgibt; dieses Programm gibt es nicht mehr. Wer beide Formen neu rechnet, muss den Daumen von Hand nachstellen und das Ergebnis mit `tools/hands.html` ansehen.
- `tone.py` braucht Zwischenergebnisse, die nur aus den Originalen der Figuren entstehen (`<id>_mesh2.npz`, `<id>_parts.npz`). Ohne die Originale läuft es nicht.
- `BENT` in `export.py` sind die Faust und die gespreizte Hand, mit denen die Detailstufen gerechnet wurden. Die Faust ist ein früherer Stand als die in `fingers.ts`; sie bleibt so, damit dieselbe Datei entsteht.
