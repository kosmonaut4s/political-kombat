# Fiktive Figuren für den Story-Modus

Die beiden erwachsenen Körpervorlagen und jeweils drei Gesichter entstehen aus generischen MakeHuman-Formdaten. Die Werte in `build.py` sind eigenständige Kombinationen; es gibt keine Vorlage aus dem Politiker-Roster, keine Fotos und keine Scans. `m_hair_N`, `m_suit_N` und `m_skin_N` sind austauschbare gewichtete Netze am vorhandenen Spielrig. Die Varianten teilen Haut- und Stofftexturen. Gesicht und Körper werden bei Auswahl geladen, nicht alle sechs Modelle auf einmal.

## Quellen

- [MakeHuman Community / MPFB](https://github.com/makehumancommunity/mpfb2): Basisnetz, spätere Formvarianten, Texturen, Haare, Kleidung und Rig aus den CC0-Asset-Paketen. CC0 1.0.
- [HumanGenWeb, a8ee33f](https://github.com/NastyFFM/HumanGenWeb/tree/a8ee33f): exportierte MakeHuman-Daten (`data/`). Mesh/Targets und System-Assets laut Projekt-README CC0 1.0.
- [vrm-avatar-maker, 1435345](https://github.com/ffunch/vrm-avatar-maker/tree/1435345): aufbereitete Varianten und Texturen, CC0-Asset-Katalog (`web/assets/`, siehe `ASSETS.md` dort); keine Übernahme des App-Codes.
- Eingesetzte Kleidung: `male_elegantsuit01`, `male_casualsuit03`, `male_casualsuit04`, `shoes01`. Haare: `short01`, `short04`, `afro01`, `bob01`, `ponytail01`. Augenbrauen: `eyebrow001`. Eigene Vorlagenporträts aus den Modulfiguren gerendert. Der Hintergrund stammt aus der Bundestag-Arena dieses Spiels.

## Optionaler Neubau der Assets

Zum Spielen ist kein Python nötig; die Binärdateien werden schon mitgeliefert. Für einen Neuaufbau: obige Quellenstände in getrennte Ordner laden; Python mit NumPy, SciPy und Pillow verwenden, dann `python tools/characters/story/build.py <HumanGenWeb-Ordner> <vrm-avatar-maker-Ordner>` ausführen. Mit `STORY_OUT` lässt sich für den Vergleich ein Ausgabeordner außerhalb von `public/assets` setzen. Es werden nur die Story-GLBs und ihre MakeHuman-Texturen erzeugt. `--models-only` bzw. `--textures-only` beschränken die Ausgabe entsprechend. Die bereits gerenderten Porträts und der Arena-Hintergrund werden nicht verändert.

## Reparatur der Kleidung (`repair.py`)

MakeHuman bindet Kleidung für ausgestreckte Arme. `build.py` ruft deshalb am Ende `repair.py` auf (nur NumPy und SciPy). `STORY_RAW=1` lässt die Reparatur weg, danach `python tools/characters/story/repair.py <Ordner mit unreparierten *.glb> <Zielordner>`. Ein repariertes Modell trägt `asset.extras.repaired` und wird kein zweites Mal angenommen, weil jeder Schritt Ecken verschiebt. Im Repository liegt das Ergebnis als Base64-Text unter `brand/assets/story/`.

- `armpits`: Zwischen Ärmel und Körper wechselten die Knochengewichte innerhalb von zwei Zentimetern. Bei hängendem Arm faltete sich dort eine Tasche mit harten Kanten, die wie ein Loch aussah. Gewichte und Form werden über gut zehn Zentimeter verteilt, Säume bleiben, wo sie sind.
- `vent`: Der Schlitz hinten im Jackett bekommt eine Stoffbahn zwischen seinen Kanten.
- `hem`: Die Hose lag nur einen halben Zentimeter unter der Jacke. Was von ihr niemand sieht, rückt nach innen: bis 3,4 cm weit oben, 1,4 cm am Saum, nichts eine Handbreit darunter.
- `sleeves`: Haut tief im Ärmel und unter dem Stoff entfällt, die übrige folgt dem Stoff darüber. Wo über der Haut nichts liegt, etwa im offenen Kragen, bleibt sie; an der Spitze des Ausschnitts (`collar`) reicht sie zwei Zentimeter weiter unter das Hemd.

Die Maske des Anzugs (`suit_mask`, aus `build_characters.py`) färbte den Ansatz des rechten Ärmels wie die Hose; ihr Feld beginnt jetzt darüber. Geprüft wird das mit den echten Modellen in `tests/unit/storyClothes.test.ts`.
