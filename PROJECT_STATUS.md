# Projektstatus

Stand: 25. Dezember 2026, Version 0.4.0

## Kurzfassung

Das Spiel ist vom Titelbild bis zum Ergebnis spielbar: fünfzehn Figuren, darunter drei Bosse, sechs Arenen, sieben Spielmodi, Tastatur, Gamepad und Touch. Es wurde im Browser auf einem Rechner ohne Grafikkarte geprüft. **Auf echten Handys und mit echten Grafikkarten lief es noch nicht.** Einen Online-Modus gibt es nicht.

## Fertig

| Bereich | Umfang |
| --- | --- |
| Kampf | Simulation mit 60 Schritten pro Sekunde, 16 Grundangriffe je Figur, Kombos, Abbrüche, Konter, Griff, Ausweichen auch zur Seite, Energie, Ultimates, Runden |
| Figuren | 15 Figuren, 45 Spezialangriffe, 15 Ultimates, 31 Schlussworte, eigene Haltung, Gangart, Gesten, Auftritt, Sieg und Niederlage |
| Modelle | alle fünfzehn Figuren aus gelieferten 3D-Modellen, mit beweglichen Händen, Mimik, Blick und umfärbbarer Kleidung; Lindners Farben selbst gemalt |
| Bosse | Trump, Putin und Selenskyj mit mehr Lebensenergie und einem Wutausbruch je Runde, wenn der Computer sie spielt; auch selbst spielbar |
| Bewegung | 44 Aufnahmen echter Menschen und gezeichnete Schläge, Kraft aus Bein, Hüfte, Rumpf und Schulter, IK für Hände und Füße, Selbstkollision, Gelenkgrenzen, Füße am Boden, Übergänge mit Trägheit |
| Zusammenspiel | fünf Partnerwürfe, Deckung geht zum Schlag und gibt nach, Arme und Beine bleiben außerhalb des Gegners |
| Körperphysik | Trefferstoß läuft durch Hüfte, Lende, Brust und Kopf, je nach Stelle, Richtung und Wucht, Ausfallschritte, geführter Sturz, nachschwingende Hände, Jacken und Haare |
| Effekte | alle 16 Moves des gelieferten Effektlabors V5 und eigene Effekte für die übrigen Spezialangriffe, Kombo-Enden und Schlussworte, an Knochen und echte Treffer gebunden; Skill-Labor im Training |
| Inszenierung | lebendiges 3D-Hauptmenü, Figurenvorstellung, Kampfeinstieg in vier Teilen, Finale mit Gewinner und Verlierer, alles überspringbar |
| Kamera | Kampfkamera mit Gewicht, eigene Einstellungen für Würfe, Ultimates und den letzten Schlag, Tiefenunschärfe ab HOCH |
| Debug-Ansicht | Trefferzonen, Skelett, Gelenke, Körpervolumen, IK-Ziele, Tempo, Schwerpunkt, Bodenkontakt und Trefferwucht im Training |
| Arenen | Reichstag bei Unwetter, Plenarsaal, Kanzleramt, TV-Studio, Pressekonferenz, Regierungsviertel |
| Modi | Einzeldebatte, Streitgespräch (zwei Personen), Wahlkampf, Parteitag, Dauersitzung, Story, Training |
| Darstellung | vier Qualitätsstufen und Automatik, Wechsel auch im laufenden Kampf, Detailstufen für Figuren |
| Bedienung | Tasten und Gamepad frei belegbar, Touch-Knöpfe verschiebbar und skalierbar |
| Ton | Musik, Geräusche, Publikum, Rufe aus eigener Synthese, getrennte Lautstärken |
| PWA | Installation, Offline-Start, Hinweis auf neue Fassungen |

## Geprüft

| Prüfung | Ergebnis |
| --- | --- |
| TypeScript streng, ESLint | ohne Meldung |
| Logiktests | 606 von 606 |
| Bewegungsprüfung, elf Situationen, 15 Figuren | alle innerhalb der Grenzen, siehe [TESTING.md](TESTING.md) |
| Browser-Tests gegen den fertigen Build | 25 von 25 |
| Öffentliche Testfassung auf GitHub Pages | Kampf mit Tastatur, Kampf per Touch, Installationsdaten und Offline-Start: 5 von 5 Tests gegen die echte Adresse |
| Effekte in Firefox 162 und WebKitGTK 2.52 | in 0.3.0: alle 45 Spezialangriffe und zwei Schlussworte je Figur, ohne ungültige Bildpunkte und Fehlermeldungen. Für 0.4.0 noch nicht wiederholt |
| Balance, 18.900 Kämpfe Computer gegen Computer | Siegquoten 48 bis 52 % |
| Boss-Regel, 1.440 Kämpfe bei gleicher Spielstärke | Bosse gewinnen 83 bis 86 % |

Einzelheiten und die Liste des Ungeprüften stehen in [TESTING.md](TESTING.md).

## Fehlt

| Punkt | Grund |
| --- | --- |
| Story als 3D-Szenen | in Arbeit; bis dahin erzählt der Text zwischen den Kämpfen |
| Nachweis der Rechte an den fünfzehn Modellen | nur vom Projektinhaber zu klären, siehe [ASSET_REGISTER.md](ASSET_REGISTER.md) |
| Online | braucht einen Server; Rollback-Kern und Nachrichtenformat sind vorbereitet und getestet |
| Rechtsprüfung | nur durch einen Anwalt möglich, siehe [KNOWN_ISSUES.md](KNOWN_ISSUES.md) |
| Messwerte echter Geräte | in der Entwicklungsumgebung nicht vorhanden |

## Als Nächstes

Prüfliste für echte Geräte aus [TESTING.md](TESTING.md) durchgehen und die Bildraten in die Geräte-Erkennung einarbeiten. Weitere Schritte: [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md).
