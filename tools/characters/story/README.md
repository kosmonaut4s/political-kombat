# Fiktive Figuren für den Story-Modus

Die beiden erwachsenen Körpervorlagen und jeweils drei Gesichter entstehen aus generischen MakeHuman-Formdaten. Die Werte in `build.py` sind eigenständige Kombinationen; es gibt keine Vorlage aus dem Politiker-Roster, keine Fotos und keine Scans. `m_hair_N`, `m_suit_N` und `m_skin_N` sind austauschbare gewichtete Netze am vorhandenen Spielrig. Die Varianten teilen Haut- und Stofftexturen. Gesicht und Körper werden bei Auswahl geladen, nicht alle sechs Modelle auf einmal.

## Quellen

- [MakeHuman Community / MPFB](https://github.com/makehumancommunity/mpfb2): Basisnetz, spätere Formvarianten, Texturen, Haare, Kleidung und Rig aus den CC0-Asset-Paketen. CC0 1.0.
- [HumanGenWeb, a8ee33f](https://github.com/NastyFFM/HumanGenWeb/tree/a8ee33f): exportierte MakeHuman-Daten (`data/`). Mesh/Targets und System-Assets laut Projekt-README CC0 1.0.
- [vrm-avatar-maker, 1435345](https://github.com/ffunch/vrm-avatar-maker/tree/1435345): aufbereitete Varianten und Texturen, CC0-Asset-Katalog (`web/assets/`, siehe `ASSETS.md` dort); keine Übernahme des App-Codes.
- Eingesetzte Kleidung: `male_elegantsuit01`, `male_casualsuit03`, `male_casualsuit04`, `shoes01`. Haare: `short01`, `short04`, `afro01`, `bob01`, `ponytail01`. Augenbrauen: `eyebrow001`. Eigene Vorlagenporträts aus den Modulfiguren gerendert. Der Hintergrund stammt aus der Bundestag-Arena dieses Spiels.

## Optionaler Neubau der Assets

Zum Spielen ist kein Python nötig; die Binärdateien werden schon mitgeliefert. Für einen Neuaufbau: obige Quellenstände in getrennte Ordner laden; Python mit NumPy, SciPy und Pillow verwenden, dann `python tools/characters/story/build.py <HumanGenWeb-Ordner> <vrm-avatar-maker-Ordner>` ausführen. Mit `STORY_OUT` lässt sich für den Vergleich ein Ausgabeordner außerhalb von `public/assets` setzen. Es werden nur die Story-GLBs und ihre MakeHuman-Texturen erzeugt. `--models-only` bzw. `--textures-only` beschränken die Ausgabe entsprechend. Die bereits gerenderten Porträts und der Arena-Hintergrund werden nicht verändert.
