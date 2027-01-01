# Audio-Inventar

Stand vor dem Umbau „Audio 2.0“ (Kopf 52274eb, Version 0.18.0 in Arbeit). Alle Zahlen sind an den ausgelieferten Dateien gemessen (ffmpeg und numpy). Gehört hat diese Bestandsaufnahme niemand.
LUFS: Lautheit nach BS.1770; bei Klängen unter 0,4 s auf ein Fenster von 0,4 s bezogen. Schwerpunkt: mittlere Frequenz des Spektrums.

## Nachtrag 1.1.2027: Aufnahmen als Kern

245 der 662 Klänge haben jetzt Aufnahmen als Kern (`"real":1` in `stock.json`), zusammen 8,6 statt 6,2 MB. Gemessen an den fertigen Dateien mit `python tools/recordings/check.py`: höchste Spitze 0,97; bei allen 34 Schleifen ist der Sprung an der Naht kleiner als die größten Sprünge innerhalb, und die Lautheit ändert sich dort nicht auffällig. Gegen den früheren Klang (Mitte der Fassungen): im Kampf, im Menü und bei einzelnen Klängen der Stadt gleich laut, die lautesten Schläge bis 1,3 LU leiser; Schleifen 0 bis 3,6 LU leiser, weil man sie auf kleinen Lautsprechern jetzt besser hört. Fassungen desselben Klangs liegen höchstens 1,1 LU auseinander, vorher bis 4,3. Gehört hat auch das niemand; die Hörprobe auf der Baustelle ist dafür da.

Bauen: `python tools/recordings/build.py <combat|interface|city|vehicles|light> [Datei …]`. Dafür müssen die Aufnahmen aus `sources.json` neben dem Spielordner in `roh-ton/clips` liegen. `npm run assets:sounds` lässt diese Dateien in Ruhe, außer man nennt sie.

Die Zahlen darunter sind der Stand davor.

## Aufbau

| Teil | Datei | Aufgabe |
| --- | --- | --- |
| Verwalter | `src/game/audio/AudioManager.ts` | einziger Zugang: Effekte, Rufe, Musik, Ortsklang, Freischalten nach der ersten Berührung |
| Mischpult | `Mixer.ts` | Wege für Musik, Effekte, Ort und Stimme, Hall, Kompressor, Begrenzer |
| Lager | `Stock.ts`, `stock.json` | lädt `public/assets/audio/<Paket>.mp3` bei Bedarf und schneidet die Klänge heraus |
| Synthesizer | `synth.ts`, `sfx.ts`, `instruments.ts`, `ambience.ts`, `city.ts`, `voice.ts`, `speech.ts` | Rezepte; rechnet auch im Spiel, wenn eine Datei fehlt |
| Noten | `tracks.ts`, `theory.ts`, `Sequencer.ts` | 15 Stücke als Daten, drei Schichten nach Spannung |
| Auslöser | `fightAudio.ts`, `src/app/uiSound.ts`, `src/hooks/useMusic.ts`, `src/world/sound/*` | Kampf, Knöpfe, Bildschirme, Stadt |
| Werkzeug | `tools/render-sounds.mjs` | rechnet alles in Chrome und packt es mit ffmpeg |

Format: MP3 (LAME, variable Bitrate), 44,1 kHz, dunkle Klänge 16 bis 32 kHz. 111 Dateien, 662 Klänge, 6,47 MB. Grenze im Test: 6,5 MB.

## Lautstärke

Vier Regler (`political-kombat/settings/1`, Feld `audio`): Gesamt 0,85, Musik 0,65, Effekte 0,9, Stimmen 0,8, dazu die Ansage (Sprachausgabe des Geräts). Kein eigener Schalter für stumm: Der Knopf im Hauptmenü setzt „Gesamt“ auf 0 und danach auf 0,85, der alte Wert ist weg.

## Musik und Orte: wer was verlangt

| Bildschirm | Musik | Ort |
| --- | --- | --- |
| Hauptmenü | `menu`, bei ernsten Ansagen `story`, im Vorspann keine | keiner, im Vorspann `storm` |
| Kampfarten, Büro, Online, Profil, Einstellungen | `menu` | keiner |
| Kämpfer, Arena, Plan | `select` | keiner |
| Lobby, Plan vor dem Finale, Story | `story` | keiner |
| Kampf | je Arena `storm`, `plenum`, `chancellery`, `gate`, `studio`, `press`; auf der Straße `street`; maskierter Gegner `boss`; die drei Bosse `crisis`; Ende `finisher`, `victory` | je Arena `storm`, `hall`, `night`, `plaza`, `studio`, `press` |
| Berlin | `berlin`, am Gedenkort keine | Klang der Stadt aus `src/world/sound` |

## Befunde

**Fehler und Lücken**

1. `brand/fight-impact.wav.b64` (WAV, 161 KB) läuft über ein eigenes `<audio>`-Element am Mischpult vorbei: kein Begrenzer, keine Pause im Hintergrund. Herkunft und Lizenz sind nicht belegt.
2. Musik beginnt bei jedem Wechsel zwischen Hauptmenü und Auswahl wieder bei Takt 1.
3. Ein Regler für alles, was kein Lied und kein Ruf ist: Oberfläche, Schläge, Regen und Verkehr hängen zusammen.
4. Bei 16 Stimmen fällt immer die älteste weg, auch der K.o. für einen Schritt. Keine Rangfolge, keine Grenze je Klang.
5. Nach der ersten Berührung werden alle Effekte geholt, auch die des Kampfes (rund 1 MB), selbst wenn niemand kämpft.
6. Kein sparsamer Modus für schwache Handys, nur in der Stadt eine kleinere Stimmenzahl.

**Fehlende Klänge**

* Oberfläche: Regler und Schalter, Bildschirmwechsel, Online, Wahl der Figur, Aufstellen, Boss, Wahl der Arena. Alles klingt nach `uiMove` oder `uiConfirm`.
* `uiError` wird von der Oberfläche nie gespielt, nur von einem Finisher und einem Fund in Berlin.
* Kampf: Tritte klingen wie Schläge; kein eigener Klang für den Konter, der sitzt (`counter`).
* Alle Figuren teilen sich `special` und `ultimate`.
* Berlin: keine Industrie, keine Werbung, kein Klang der Technik; jedes Viertel hat dieselbe Mischung.

**Mehrfach verwendet**

* `hitHeavy` liegt unter jedem schweren Treffer jeder Art, `finisherHit` dient Ultimate, Finisher und Menüvorspann.
* `cheer` und `ooh` stehen im Kampf, in Filmen und in der Stadt.
* Gleiche Aufnahmen in zwei Dateien gibt es nicht (jeder Schlüssel liegt in genau einer Datei, geprüft durch `tests/unit/sounds.test.ts`).

**Ungenutzt**

* Kein Klang, kein Instrument und kein Stück ist ohne Verwendung.

## Klänge

Die Auslöser stammen aus einer Textsuche nach dem Namen; einzelne Treffer meinen etwas Gleichnamiges, etwa eine Bewegung.

### Oberfläche, Kampf, Besonderes

**interface.mp3** (90 KB)

| Klang | Zahl | Länge s | Spitze | LUFS | Schwerpunkt Hz | Auslöser |
| --- | --: | --- | --- | --- | --- | --- |
| `gong` | 1 | 1.90 | 0.84 | -16.7 | 116 | fightAudio.ts, Entrance.ts, MenuStage.ts, modeScenes.ts, scenes.ts und 3 weitere |
| `whoosh` | 2 | 0.72 | 0.39 bis 0.45 | -18.8 bis -18.6 | 2301 bis 2304 | Entrance.ts, Finale.ts, MenuStage.ts, Presentation.ts, scenes.ts und 8 weitere |
| `uiMove` | 2 | 0.05 | 0.30 | -36.3 bis -36.0 | 1091 bis 1094 | uiSound.ts, eggs.ts |
| `uiConfirm` | 1 | 0.33 | 0.49 | -23.5 | 804 | uiSound.ts, scenes.ts, meetings.ts, eggs.ts |
| `uiBack` | 1 | 0.29 | 0.36 | -27.4 | 525 | uiSound.ts, eggs.ts |
| `uiError` | 1 | 0.26 | 0.34 | -20.8 | 265 | FinisherDirector.ts, eggs.ts |
| `uiStart` | 1 | 1.79 | 0.86 | -22.5 | 355 | uiSound.ts, TitleScreen.tsx, WorldScreen.tsx, eggs.ts |
| `tick` | 1 | 0.09 | 0.52 | -25.8 | 1164 | StreetFightScreen.tsx, fightAudio.ts, modeScenes.ts, scenes.ts, FinisherDirector.ts und 4 weitere |

**fight.mp3** (513 KB)

| Klang | Zahl | Länge s | Spitze | LUFS | Schwerpunkt Hz | Auslöser |
| --- | --: | --- | --- | --- | --- | --- |
| `hitLight` | 4 | 0.22 bis 0.24 | 0.69 bis 0.72 | -21.0 bis -19.8 | 862 bis 962 | fightAudio.ts, Bout.ts, Brawl.ts, Bout.ts |
| `hitHeavy` | 4 | 0.35 bis 0.37 | 0.92 bis 0.97 | -17.4 bis -15.4 | 233 bis 261 | Animator.ts, fightAudio.ts, Bout.ts, scenes.ts, FinisherDirector.ts und 7 weitere |
| `hitEnergy` | 3 | 0.73 bis 0.81 | 0.83 bis 0.89 | -20.3 bis -17.3 | 775 bis 875 | fightAudio.ts |
| `hitFire` | 3 | 0.66 bis 0.68 | 0.89 bis 0.94 | -16.7 bis -15.2 | 810 bis 829 | fightAudio.ts |
| `hitWind` | 3 | 0.60 bis 0.61 | 0.81 bis 0.91 | -18.2 bis -17.8 | 1575 bis 1743 | fightAudio.ts, arenaFilms.ts, sights.ts |
| `hitShock` | 3 | 0.42 bis 0.47 | 0.89 bis 0.90 | -18.6 bis -15.8 | 1405 bis 1707 | fightAudio.ts, arenaFilms.ts, eggs.ts |
| `hitMetal` | 3 | 0.52 bis 0.54 | 0.89 bis 0.95 | -17.6 bis -16.3 | 356 bis 378 | fightAudio.ts, scenes.ts, arenaFilms.ts, meetings.ts, eggs.ts |
| `block` | 4 | 0.28 | 0.51 bis 0.57 | -23.2 bis -22.1 | 1030 bis 1102 | ChallengeCard.tsx, fightAudio.ts, Bout.ts, bund.ts, FinisherDirector.ts und 1 weitere |
| `whiffLight` | 4 | 0.14 | 0.23 bis 0.24 | -25.8 bis -24.6 | 2639 bis 3372 | fightAudio.ts, modeScenes.ts, scenes.ts, eggs.ts |
| `whiffHeavy` | 4 | 0.27 | 0.37 bis 0.39 | -21.9 bis -20.6 | 1746 bis 2151 | fightAudio.ts, meetings.ts, results.ts |
| `jump` | 2 | 0.17 | 0.36 bis 0.38 | -21.6 bis -21.4 | 1442 bis 1554 | ControlTips.tsx, fightAudio.ts, FinisherDirector.ts |
| `land` | 3 | 0.20 bis 0.24 | 0.44 | -27.7 bis -25.1 | 323 bis 327 | fightAudio.ts, Entrance.ts, Finale.ts, Presentation.ts, WorldScreen.tsx und 5 weitere |
| `fall` | 3 | 0.38 | 0.75 bis 0.77 | -17.3 bis -16.8 | 701 bis 805 | fightAudio.ts, Bout.ts, FightView.ts, FinisherDirector.ts, arenaFilms.ts und 2 weitere |
| `dodge` | 2 | 0.24 | 0.42 bis 0.47 | -21.1 bis -20.2 | 2725 bis 2846 | fightAudio.ts, eggs.ts |
| `grab` | 2 | 0.22 bis 0.23 | 0.58 | -20.8 bis -19.9 | 1426 bis 1481 | fightAudio.ts, baseMoves.ts, sim.ts, eggs.ts |
| `parry` | 2 | 1.02 bis 1.25 | 0.63 bis 0.71 | -21.8 bis -20.8 | 1633 bis 2387 | fightAudio.ts, Bout.ts, eggs.ts |
| `special` | 2 | 1.10 | 0.62 bis 0.64 | -17.3 bis -16.6 | 837 bis 872 | StreetFightScreen.tsx, fightAudio.ts, ultimates.ts, baseMoves.ts, FinisherDirector.ts und 2 weitere |
| `ultimate` | 1 | 2.60 | 0.86 | -17.0 | 4732 | ComboHints.tsx, fightAudio.ts, eggs.ts |
| `spawn` | 3 | 0.28 bis 0.30 | 0.57 bis 0.60 | -22.2 bis -20.9 | 1087 bis 1196 | fightAudio.ts, eggs.ts |
| `teleport` | 2 | 1.10 | 0.57 bis 0.59 | -20.0 bis -19.6 | 954 bis 959 | fightAudio.ts, scenes.ts, FinisherDirector.ts, WorldScreen.tsx, arenaFilms.ts und 1 weitere |
| `ko` | 1 | 1.68 | 0.97 | -20.5 | 162 | fightAudio.ts, FinisherDirector.ts, Brawl.ts |
| `stepStone` | 5 | 0.14 bis 0.16 | 0.18 bis 0.21 | -37.8 bis -35.4 | 599 bis 868 | index.ts, arenaFilms.ts, meetings.ts, sights.ts, eggs.ts |
| `stepWet` | 5 | 0.14 bis 0.17 | 0.19 bis 0.20 | -36.2 bis -31.9 | 2330 bis 3013 | index.ts, eggs.ts, CitySound.ts |
| `stepHall` | 5 | 0.25 bis 0.31 | 0.18 bis 0.20 | -38.1 bis -35.4 | 504 bis 608 | index.ts, eggs.ts |

**special.mp3** (364 KB)

| Klang | Zahl | Länge s | Spitze | LUFS | Schwerpunkt Hz | Auslöser |
| --- | --: | --- | --- | --- | --- | --- |
| `armor` | 2 | 0.47 bis 0.50 | 0.79 | -19.9 bis -18.1 | 638 bis 687 | fightAudio.ts |
| `tech` | 2 | 0.27 | 0.59 | -26.9 bis -24.3 | 598 bis 599 | fightAudio.ts |
| `expire` | 2 | 0.27 bis 0.30 | 0.27 | -28.6 bis -27.9 | 2685 bis 2791 | fightAudio.ts, scenes.ts, arenaFilms.ts, sights.ts, eggs.ts |
| `heal` | 1 | 1.63 | 0.41 | -20.0 | 489 | fightAudio.ts, arenaFilms.ts, eggs.ts |
| `buff` | 1 | 1.31 | 0.68 | -17.4 | 2169 | PlaceCard.tsx, fightAudio.ts, Cutscene.ts, scenes.ts, WorldScreen.tsx und 4 weitere |
| `noEnergy` | 1 | 0.20 | 0.34 | -16.7 | 229 | desk.tsx, fightAudio.ts, WorldScreen.tsx, eggs.ts |
| `combo` | 1 | 1.20 | 0.50 | -19.0 | 2407 | PlaceCard.tsx, fightAudio.ts, WorldScreen.tsx, arenaFilms.ts, eggs.ts |
| `finisherStart` | 1 | 2.50 | 0.94 | -19.6 | 1426 | Entrance.ts, FinisherDirector.ts |
| `finisherHit` | 1 | 1.93 | 0.96 | -16.0 | 394 | fightAudio.ts, MenuStage.ts, FinisherDirector.ts, eggs.ts |
| `thunder` | 2 | 3.45 bis 3.62 | 0.92 bis 0.94 | -20.5 bis -18.6 | 169 bis 189 | regierungsviertel.ts, fightAudio.ts, scenes.ts, arenaFilms.ts |
| `cheer` | 2 | 2.99 bis 3.00 | 0.57 bis 0.59 | -16.4 bis -16.0 | 926 bis 956 | fightAudio.ts, Entrance.ts, Finale.ts, manners.ts, Presentation.ts und 10 weitere |
| `ooh` | 2 | 1.99 | 0.52 | -17.3 bis -16.7 | 525 bis 549 | fightAudio.ts, Entrance.ts, Finale.ts, scenes.ts, WorldScreen.tsx und 6 weitere |
| `cameraFlash` | 4 | 0.32 | 0.35 bis 0.37 | -31.2 bis -28.3 | 4928 bis 6444 | presse.ts, Finale.ts, modeScenes.ts, scenes.ts, WorldScreen.tsx und 2 weitere |

### Orte

| Klang | Zahl | Länge s | Spitze | LUFS | Schwerpunkt Hz |
| --- | --: | --- | --- | --- | --- |
| `place/storm` | 1 | 9.00 | 0.30 | -22.3 | 1377 |
| `place/night` | 1 | 10.00 | 0.07 | -33.4 | 214 |
| `place/hall` | 1 | 10.00 | 0.22 | -27.7 | 656 |
| `place/plaza` | 1 | 10.00 | 0.11 | -29.9 | 264 |
| `place/studio` | 1 | 9.00 | 0.09 | -32.5 | 423 |
| `place/press` | 1 | 9.00 | 0.18 | -28.2 | 624 |

### Stadt

| Klang | Zahl | Länge s | Spitze | LUFS | Schwerpunkt Hz |
| --- | --: | --- | --- | --- | --- |
| `city/wind` | 1 | 8.30 | 0.08 | -35.3 | 234 |
| `city/draught` | 1 | 7.10 | 0.07 | -36.4 | 444 |
| `city/rain` | 1 | 6.70 | 0.08 | -33.4 | 2084 |
| `city/leaves` | 1 | 5.90 | 0.11 | -32.0 | 1806 |
| `city/roof` | 1 | 5.30 | 0.12 | -35.6 | 575 |
| `city/traffic` | 1 | 11.30 | 0.08 | -35.9 | 186 |
| `city/crowd` | 1 | 9.70 | 0.18 | -31.6 | 628 |
| `city/water` | 1 | 7.90 | 0.13 | -33.7 | 603 |
| `city/crickets` | 1 | 9.10 | 0.17 | -31.3 | 4023 |
| `city/neon` | 1 | 5.00 | 0.07 | -34.4 | 172 |
| `city/vent` | 1 | 4.30 | 0.08 | -35.3 | 262 |
| `city/stall` | 1 | 4.70 | 0.12 | -29.1 | 3220 |
| `city/rotor` | 1 | 3.70 | 0.09 | -33.5 | 513 |
| `city/moto` | 1 | 3.10 | 0.30 | -26.0 | 181 |
| `city/bike` | 1 | 2.90 | 0.09 | -31.3 | 228 |
| `city/scooter` | 1 | 2.30 | 0.11 | -31.0 | 362 |
| `city/tyres` | 1 | 4.10 | 0.14 | -28.3 | 1958 |
| `city/taxi` | 1 | 3.70 | 0.28 | -25.2 | 463 |
| `city/rails` | 1 | 4.40 | 0.36 | -22.8 | 237 |
| `city/boat` | 1 | 5.70 | 0.23 | -26.6 | 517 |
| `city/patrol` | 1 | 4.90 | 0.33 | -23.3 | 817 |
| `city/start` | 1 | 0.95 | 0.29 | -22.9 | 339 |
| `city/brake` | 2 | 0.68 bis 0.69 | 0.24 bis 0.28 | -24.3 bis -23.2 | 1200 bis 1250 |
| `city/car` | 4 | 2.85 | 0.44 bis 0.47 | -20.3 bis -18.9 | 2326 bis 2511 |
| `city/bus` | 2 | 3.83 | 0.54 bis 0.59 | -18.4 bis -18.0 | 2130 bis 2145 |
| `city/flyer` | 2 | 4.91 bis 4.93 | 0.25 | -26.6 bis -26.4 | 400 bis 503 |
| `city/sbahn` | 1 | 7.95 | 0.30 | -26.4 | 254 |
| `city/siren` | 1 | 7.74 | 0.24 | -21.5 | 501 |
| `city/tram` | 1 | 1.39 | 0.30 | -25.6 | 1382 |
| `city/station` | 2 | 2.43 bis 3.02 | 0.32 | -22.1 bis -22.0 | 762 bis 823 |
| `city/clock` | 2 | 6.56 bis 6.58 | 0.34 | -25.4 bis -24.7 | 366 bis 446 |
| `city/beep` | 5 | 0.45 bis 0.93 | 0.26 | -20.3 bis -15.5 | 950 bis 1726 |
| `city/sayM` | 4 | 0.99 bis 1.99 | 0.40 | -23.5 bis -21.4 | 487 bis 636 |
| `city/sayF` | 4 | 1.37 bis 1.94 | 0.39 | -24.0 bis -20.9 | 556 bis 831 |
| `city/laughM` | 2 | 1.01 bis 1.14 | 0.39 | -25.9 bis -22.6 | 657 bis 952 |
| `city/laughF` | 2 | 0.83 bis 1.01 | 0.38 bis 0.39 | -21.4 bis -21.1 | 725 bis 1066 |
| `city/pigeons` | 2 | 1.08 | 0.33 bis 0.34 | -25.5 bis -24.7 | 1217 bis 1230 |
| `city/boom` | 2 | 2.03 bis 2.06 | 0.99 bis 1.07 | -20.3 bis -20.1 | 229 bis 269 |
| `city/crackle` | 1 | 1.71 | 0.44 | -30.0 | 4218 |

### Töne der Musik

| Datei | Töne | KB |
| --- | --: | --: |
| `title_pad` | 3 | 61 |
| `title_pluck` | 3 | 14 |
| `title_sub` | 2 | 9 |
| `title_gavel` | 2 | 7 |
| `title_shutter` | 4 | 13 |
| `title_bell` | 2 | 19 |
| `title_kicktech` | 1 | 3 |
| `music_pad` | 7 | 145 |
| `music_pluck` | 6 | 27 |
| `music_sub` | 3 | 13 |
| `music_acid` | 12 | 39 |
| `music_bell` | 7 | 66 |
| `music_swell` | 1 | 54 |
| `music_reese` | 8 | 228 |
| `music_lead` | 10 | 278 |
| `music_crash` | 1 | 58 |
| `music_hat` | 3 | 7 |
| `music_horn` | 12 | 279 |
| `music_choir` | 10 | 292 |
| `music_taiko` | 3 | 14 |
| `music_kick` | 1 | 3 |
| `music_shaker` | 3 | 9 |
| `music_basssaw` | 10 | 43 |
| `music_strings` | 16 | 465 |
| `music_brass` | 15 | 523 |
| `music_hatopen` | 1 | 8 |
| `music_clap` | 1 | 9 |
| `music_boom` | 1 | 10 |
| `music_march` | 4 | 13 |
| `music_strstac` | 17 | 65 |
| `music_tom` | 3 | 9 |
| `music_anvil` | 2 | 16 |
| `music_pizz` | 11 | 22 |
| `music_rim` | 2 | 3 |
| `music_snare` | 2 | 8 |
| `music_funkbass` | 5 | 26 |
| `music_epiano` | 7 | 62 |
| `music_clav` | 4 | 16 |
| `music_marimba` | 6 | 14 |
| `music_piano` | 15 | 239 |
| `music_stab` | 9 | 54 |
| `music_clock` | 2 | 3 |
| `music_siren` | 3 | 43 |
| `music_blip` | 3 | 13 |

### Rufe

19 Dateien `voice_<Hertz>.mp3`, zusammen 684 KB, je 13 Rufe (leicht, schwer, Schmerz, K.o., Sieg).

---

# Nach dem Umbau (Audio 2.0, 31.12.2026)

Alles oben ist der Stand davor. Gemessen wurde mit denselben Werkzeugen; gehört hat auch diese Fassung bis hier niemand.

| | vorher | nachher |
| --- | --- | --- |
| Dateien | 111 | 126 |
| Klänge | 662 | 741 |
| Größe | 6,47 MB | 6,08 MB |
| davon Musik (samt Anfang des Menüs) | 3,40 MB | 1,00 MB |
| Regler | 4 | 7, dazu ein Schalter für stumm und „Sparsamer Klang“ |

**Neu komponiert:** Oberfläche, Kampf, Besonderes, 16 Sätze Techniken (15 Figuren und der Held der Story), 30 Instrumente, 15 Stücke, 7 Orte (neu: `lobby`, leise hinter jedem Menü) und an der Stadt Wind, Zugluft, Regen, Verkehr, Menge, Neon, Sirene, Schwebewagen, Autos, Bahnhofsgong, Knall, Lichtwand, Fabrik, ferne Menge, Verteilerkästen, Reklame und Stahl.

**Unverändert:** Rufe der Figuren (19 Dateien), Motoren und Fahrgeräusche, Laub, Dach, Wasser, Grillen, Lüftung, Imbiss, Drohne, S-Bahn, Straßenbahn, Uhr am Alexanderplatz, Tauben, Helfer, Gemurmel und Lachen einzelner Passanten, Knistern. Die Musik der Dachpartys rechnet `src/world/sound/roofMusic.ts` selbst.

## Kanäle

`routing.ts` sagt für jeden Klang, durch welchen Kanal er geht und wie wichtig er ist: `music`, `ui`, `combat`, `special`, `ambience`, `voice`. Höchstens 18 Stimmen zugleich (sparsam 9) und 4 vom selben Klang; wird es eng, weicht die unwichtigste. Die Stadt hat eigene 14 (sparsam 9).

## Viertel

`src/world/sound/quarters.ts` gibt neun Vierteln je acht Werte: Verkehr, Licht, ferne Menge, Industrie, Technik, Reklame, Sirenen und wie weit sich die Musik öffnet. Dazwischen wird stufenlos gemischt, und auch bei hoher Fahrt dauert ein Wechsel gut zwei Sekunden. Was wirklich dasteht (Schilder, Bäume, Wasser, Leute, Autos), bestimmt weiter `Surroundings.ts`. An Gedenkorten bleiben Wind und Regen.
