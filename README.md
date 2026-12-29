# POLITICAL KOMBAT

Ein satirisches 3D-Kampfspiel für den Browser. Zwölf Figuren aus der deutschen Politik und drei Bosse (Trump, Putin, Selenskyj) treten in sechs Arenen gegeneinander an: mit Kombos, Spezialangriffen, Ultimates und Slapstick-Finishern. Menü, Kampfeinstieg, Finale und Story laufen als 3D-Szenen in Echtzeit, ohne vorgerenderte Videos. Es läuft ohne Installation auf Windows, macOS, Linux, Android, iPhone und iPad, auf Deutsch oder Englisch.

Dazu kommt ein begehbares Berlin-Mitte bei Nacht im Cyber-Stil, gebaut aus amtlichen Geodaten: mit Passanten, Imbissständen, Lichterfest am Brandenburger Tor, Feuerwerk und eigenem Klang. Die fünfzehn Figuren stehen dort auf der Straße und lassen sich herausfordern. In Berlin und in der Story spielt man eine selbst gestaltete Figur oder einen fertigen Helden: Siegesgöttin, Elfe, Bär, Vampirin, Drache, Cyborg oder eine Figur aus dem politischen Zirkus, erfundene Typen und keine wirklichen Personen. Seit Version 0.9.0 gehört Berlin zum Spiel: Wer alle zehn Kapitel der Story gewonnen hat, kommt hinein.

**Testfassung spielen:** <https://pk.pixelmine.online/>

> **Fiktion und Satire.** Alle Handlungen, Werte und Texte im Spiel sind erfunden. Niemand der dargestellten Personen hat an dem Spiel mitgewirkt, ihm zugestimmt oder die gezeigten Dinge gesagt oder getan. Es gibt keine nachgemachten Stimmen, keine Fotos und keine Zitate. In den Einstellungen lassen sich alle Namen durch Fantasienamen ersetzen. Vor einer öffentlichen oder kommerziellen Verbreitung bitte den Abschnitt „Rechtliches“ in [KNOWN_ISSUES.md](KNOWN_ISSUES.md) lesen.

## Starten

Voraussetzung: Node.js ab Version 22.

```bash
npm install
npm run dev        # Entwicklungsserver, http://localhost:5173
```

```bash
npm run build      # Typprüfung und Produktions-Build nach dist/
npm run preview    # fertigen Build ansehen, http://localhost:4173
```

Zum Testen auf dem Handy im selben WLAN zeigt `npm run dev` eine zweite Adresse an („Network“).

## Steuerung

| Aktion | Tastatur 1 | Tastatur 2 | Gamepad |
| --- | --- | --- | --- |
| Laufen, ducken | A / D, S | ← / →, ↓ | Steuerkreuz oder linker Stick |
| Springen | W oder Leertaste | ↑ | ↑ |
| Leichter / schwerer Schlag | J / K | Num 4 / Num 5 | X / Y |
| Leichter / schwerer Tritt | U / I | Num 1 / Num 2 | A / B |
| Blocken | L | Num 6 | RT |
| Ausweichen, mit hoch / runter zur Seite | Shift links | Num 0 | LB |
| Spezialangriff | O | Num 3 | RB |
| Ultimate bei vollem Energiebalken | E | Num 9 | rechter Stick gedrückt |
| Griff | P | Num + | LT |
| Pause | Esc | – | Start |

Rennen: zweimal kurz nach vorn. Konter: Blocken + leichter Schlag. Die drei Spezialangriffe liegen auf O, Richtung + O und ducken + O. Alle Tasten sind in den Einstellungen änderbar. Auf Touchgeräten erscheinen ein Steuerkreuz und zehn Knöpfe, deren Größe und Lage sich einstellen lassen.

In der Auswahl: Enter oder A bestätigt, R lost eine Figur aus, O oder Y wechselt das Outfit, T oder X zeigt die Techniken, Esc oder B geht zurück.

Kampfeinstieg, Schlusswort und Finale überspringt jeder Angriffsknopf oder ein Tipp auf das Bild. Story-Szenen haben eigene Knöpfe für Pause, Weiter und Überspringen. „Lebendiges Menü“ unter Einstellungen → Grafik schaltet die Szenen in Menü und Story ab, dann erscheinen Bild und Text.

In Berlin: W A S D gehen, Maus umsehen, Umschalt rennen, Leertaste springen, E herausfordern oder ansehen, V Perspektive, M Karte, C Figur wählen, Esc zurück. Am Gamepad gehen und umsehen mit den Sticks, auf Touchgeräten links ziehen zum Gehen und rechts ziehen zum Umsehen. Diese Tasten sind fest.

## Spielmodi

| Modus | Inhalt |
| --- | --- |
| Einzeldebatte | Einzelkampf gegen den Computer |
| Streitgespräch | zwei Personen an einem Gerät |
| Wahlkampf | Arcade mit acht Kämpfen, am Ende warten die drei Bosse |
| Parteitag | Turnier mit acht Figuren, ohne Bosse |
| Dauersitzung | Survival mit einem Balken, jeder fünfte Gegner ist ein Boss |
| Story | „Das verschwundene Rednerpult“, zehn Kapitel mit 3D-Szenen vor und nach dem Kampf, die letzten drei gegen die Bosse. Gespielt wird mit einer eigenen, erfundenen Figur aus dem Editor oder einem der fertigen Helden |
| Berlin (offene Welt) | Berlin-Mitte im Cyber-Stil aus amtlichen Geodaten, zu Fuß, offen nach dem zehnten Kapitel der Story, danach im Hauptmenü unter „Story Mode“: fünfzehn Gegner stehen in der Stadt und kämpfen auf der Straße, vor Passanten als Publikum, mit Karten und kurzen Filmen. Gespielt wird mit der eigenen Figur oder einem der fertigen Helden. Bisher nur für eine Person |
| Training | Debug-Ansicht mit Trefferzonen, Skelett, IK-Zielen und Kräften, Frame-Daten, Eingabeanzeige, einstellbarer Partner, Skill-Labor mit allen 16 Skills und Ultimates |
| Online | privater Raum mit Code: zwei Personen an zwei Geräten, unter ihrem Nickname. Keine Suche nach Unbekannten, keine Rangliste |

## Befehle

| Befehl | Zweck |
| --- | --- |
| `npm run check` | Lint, Logiktests und Build |
| `npm test` | Logiktests (Vitest) |
| `npm run test:e2e` | Browser-Tests gegen den fertigen Build (vorher `npm run build`) |
| `npm run check:motion` | misst alle Bewegungen aller Figuren und vergleicht sie mit Grenzwerten, mit `-- habeck` nur eine Figur |
| `npm run record -- <ordner>` | filmt feste Kampfsituationen als Bildfolgen, zum Vergleich zweier Fassungen |
| `cd server && npm test` | Tests des kleinen Servers für Online-Räume, Feedback und Admin-Bereich |
| `npm run balance` | misst die Stärke aller Figuren gegeneinander, mit `-- 40 0.7 boss` die Boss-Regel |
| `npm run assets:figures` | rechnet Detailstufen und Körpermaße in die Figurendateien, nach jeder Änderung an einem Modell |
| `npm run assets:touch` | legt die Hände jeder Figur an ihren Körper an (verschränkte Arme, Raute, Hände an der Hüfte und andere), nach jeder Änderung an einem Modell |
| `npm run assets:sounds` | rechnet alle Klänge neu, nach jeder Änderung an den Rezepten in `src/game/audio` (braucht `ffmpeg`) |
| `npm run assets:previews` | erzeugt Porträts und Arena-Bilder neu |

Wie ein 3D-Modell zur Spielfigur wird, steht in [tools/characters/sculpt](tools/characters/sculpt/README.md), wie die Passanten gebaut werden, in [tools/people](tools/people/README.md).

Freie Assets: Die Passanten stammen aus der Microsoft Rocketbox Avatar Library (MIT), die Körper der fertigen Helden aus MakeHuman (CC0), Haare, Stiefel und weitere Teile einiger Helden aus den Sammlungen der MakeHuman Community (CC0, an drei Helden auch CC BY), die Fahrzeuge in Berlin von mint.gg und grab3d.com (CC0), die Stadt aus Geodaten des Geoportals Berlin (dl-de/zero-2-0). Quellen, Lizenzen und Änderungen stehen in [ASSET_REGISTER.md](ASSET_REGISTER.md).

## Dokumentation

[PROJECT_STATUS](PROJECT_STATUS.md) · [ARCHITECTURE](ARCHITECTURE.md) · [DEVELOPMENT_PLAN](DEVELOPMENT_PLAN.md) · [COMBAT_SYSTEM](COMBAT_SYSTEM.md) · [CHARACTER_SYSTEM](CHARACTER_SYSTEM.md) · [ANIMATION_SYSTEM](ANIMATION_SYSTEM.md) · [ASSET_REGISTER](ASSET_REGISTER.md) · [TESTING](TESTING.md) · [DEPLOYMENT](DEPLOYMENT.md) · [KNOWN_ISSUES](KNOWN_ISSUES.md) · [CHANGELOG](CHANGELOG.md) · [ONLINE](ONLINE.md) · [ADMIN](ADMIN.md) · [LEGAL](LEGAL.md) · [server](server/README.md)
