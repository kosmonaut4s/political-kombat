# Fahrzeuge der Stadt

`public/assets/cars` ist aus freien Modellen gebaut, geladen am 29.12.2026. Beide Seiten geben ihre Modelle unter CC0 1.0 frei: auch gewerblich, ohne Nennung. Marken- und Patentrechte sind davon nicht berührt. Grab3D schreibt, dass viele seiner Modelle als KI-Entwurf beginnen; Mint sagt nichts zur Entstehung.

| Im Spiel | Vorlage | Quelle |
| --- | --- | --- |
| Taxi | Autonomous Robotaxi Pod | mint.gg/free-3d-models/autonomous-robotaxi-pod |
| Auto, Limousine | Retro Futuristic Hover Car | mint.gg/free-3d-models/retro-futuristic-hover-car |
| Flugauto | Futuristic Flying Car | mint.gg/free-3d-models/futuristic-flying-car |
| Lieferwagen | Electric Delivery Van | mint.gg/free-3d-models/electric-delivery-van |
| Ordnungsamt | Futuristic Police Car | mint.gg/free-3d-models/futuristic-police-car |
| Bus | Double-Decker Bus | grab3d.com/models/vehicles/double-decker-bus |
| E-Scooter | Electric Kick Scooter | mint.gg/free-3d-models/electric-kick-scooter |
| E-Bike | Electric Bike | mint.gg/free-3d-models/electric-bike |
| Motorrad | Cyberpunk Motorcycle | mint.gg/free-3d-models/cyberpunk-motorcycle |
| Straßenbahn | `tram.glb` | grab3d.com, steht in der Datei |
| Wassertaxi | `water-taxi-boat.glb` | mint.gg, nach dem Erzeuger in der Datei |
| Polizeiboot (Entenpolizei) | `police-patrol-boat.glb` | mint.gg, nach dem Erzeuger in der Datei |
| Retro-Kleinwagen, Kehrmaschine, Wahlkampfwagen, Schwebebike | `pappe`, `besen`, `stimme`, `schwebe` | eigene Arbeit, gebaut von `own.py`, nichts geladen |

Geändert: auf Meter gebracht, Flügel des Flugautos gekürzt, Limousine in der Mitte verlängert, Dreiecke verringert, Lack grau gemacht, damit jedes Auto seine eigene Farbe bekommt. Kennzeichen, Schilder, Lampen, Neon und Turbinen baut das Spiel selbst dazu, siehe `extras` in `src/world/view/city/CarsShape.ts`.

Straßenbahn: am Gelenk geteilt, damit sie sich in Kurven biegt; Gleisstück und Stromabnehmer entfernt. Polizeiboot: Mast gekürzt, damit es unter die Brücken passt; Flaggenbild, Emblem und Motorschrift übermalt. Schilder, Lampen und Neon baut `extras` in `src/world/view/city/RidesModel.ts`.

## Neu bauen

`<roh>` enthält die `.glb` unter ihren Namen, `<arbeit>` ist ein leerer Ordner. Die eigenen Modelle schreibt `own.py` dort hinein. Gebraucht werden Blender 5, Node und Python mit NumPy und Pillow.

```
blender --background --factory-startup --python tools/cars/own.py -- <roh> <Ordner für Bilder> [Name …]
python tools/cars/sheet.py <roh> <arbeit>
node tools/cars/build.mjs <roh> <arbeit>
python tools/cars/sheet.py <roh> <arbeit> rides
node tools/cars/build.mjs <roh> <arbeit> rides
blender --background --factory-startup --python tools/cars/shade.py -- public/assets/cars/cars.glb public/assets/cars/rides.glb
```

`shade.py` kommt immer zuletzt: es rechnet für jede Ecke aus, wie viel Himmel sie sieht, und merkt an, was zu einem Rad gehört. Beides steht in einer freien Zahl, die Dateien bleiben gleich groß.

`python tools/cars/ways.py [Ordner für Bilder]` (braucht dazu SciPy) sucht aus den Weltstücken die Wege der Boote und den Ring der Straßenbahn und gibt aus, was in `src/world/city/ways.ts` steht. `tests/unit/rides.test.ts` prüft sie.
