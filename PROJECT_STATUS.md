# Projektstatus

Stand: 28. Dezember 2026, Version 0.7.9. Die Tabellen unten beschreiben im Wesentlichen 0.5.4, spätere Änderungen stehen im [CHANGELOG](CHANGELOG.md). Der geplante Ausbau zur Berliner Online-Welt: [Architektur-Audit](docs/BERLIN_ARCHITECTURE_AUDIT.md).

## Kurzfassung

Das Spiel ist vom Titelbild bis zum Ergebnis spielbar: fünfzehn Figuren, darunter drei Bosse, sechs Arenen, sieben Spielmodi, Tastatur, Gamepad und Touch. Es wurde im Browser auf einem Rechner ohne Grafikkarte geprüft. **Auf echten Handys und mit echten Grafikkarten lief es noch nicht.** Online gibt es private Räume für zwei Personen.

## Fertig

| Bereich | Umfang |
| --- | --- |
| Kampf | Simulation mit 60 Schritten pro Sekunde, 16 Grundangriffe je Figur, Kombos, Abbrüche, Konter, Griff, Ausweichen auch zur Seite, Energie, Ultimates, Runden |
| Figuren | 15 Figuren, 45 Spezialangriffe, 15 Ultimates, 31 Schlussworte, eigene Haltung, Gangart, Gesten, Auftritt, Sieg und Niederlage |
| Modelle | alle fünfzehn Figuren aus gelieferten 3D-Modellen, mit Mimik, Blick und umfärbbarer Kleidung; Lindners Farben selbst gemalt; Schultern neu an das Skelett gebunden, Ärmel bis kurz unter die Achsel von der Jacke getrennt, neue Ärmelenden |
| Hände | ein fein modelliertes Handpaar für alle, nach einer CC0-Vorlage, in Größe, Breite, Hautton und Alter an die Figur angepasst; jeder Finger einzeln beweglich, acht Handformen; die Hände umfassen Requisiten, Ärmel und Revers |
| Bosse | Trump, Putin und Selenskyj mit mehr Lebensenergie und einem Wutausbruch je Runde, wenn der Computer sie spielt; auch selbst spielbar |
| Bewegung | 57 Aufnahmen echter Menschen, darunter 20 Gang- und Laufarten, und gezeichnete Schläge, Kraft aus Bein, Hüfte, Rumpf und Schulter, IK für Hände und Füße, Selbstkollision, Gelenkgrenzen, Füße am Boden, Übergänge mit Trägheit |
| Zusammenspiel | fünf Partnerwürfe, Deckung geht zum Schlag und gibt nach, Arme und Beine bleiben außerhalb des Gegners |
| Körperphysik | Trefferstoß läuft durch Hüfte, Lende, Brust und Kopf, je nach Stelle, Richtung und Wucht, Ausfallschritte, geführter Sturz, nachschwingende Hände, Jacken und Haare |
| Effekte | alle 16 Moves des gelieferten Effektlabors V5 und eigene Effekte für die übrigen Spezialangriffe, Kombo-Enden und Schlussworte, an Knochen und echte Treffer gebunden; Skill-Labor im Training |
| Inszenierung | lebendiges 3D-Hauptmenü, Figurenvorstellung, Kampfeinstieg in vier Teilen, Finale mit Gewinner und Verlierer, zwanzig Story-Szenen mit Untertiteln, alles überspringbar |
| Kamera | Kampfkamera mit Gewicht, eigene Einstellungen für Würfe, Ultimates und den letzten Schlag, Tiefenunschärfe ab HOCH |
| Debug-Ansicht | Trefferzonen, Skelett, Gelenke, Körpervolumen, IK-Ziele, Tempo, Schwerpunkt, Bodenkontakt und Trefferwucht im Training |
| Arenen | Regierungsviertel bei Unwetter, Plenarsaal, Kanzleramt, Brandenburger Tor, Talkshow-Studio, Pressezentrum |
| Modi | Einzeldebatte, Streitgespräch (zwei Personen), Wahlkampf, Parteitag, Dauersitzung, Story mit 3D-Szenen vor und nach jedem Kampf, Training |
| Darstellung | vier Qualitätsstufen und Automatik, Wechsel auch im laufenden Kampf, Detailstufen für Figuren |
| Bedienung | Tasten und Gamepad frei belegbar, Touch-Knöpfe verschiebbar und skalierbar |
| Ton | Musik, Geräusche, Schritte nach Boden und Gewicht, Publikum, Rufe aus eigener Synthese, getrennte Lautstärken |
| PWA | Installation, Offline-Start, selbsttätiger Wechsel auf neue Fassungen im Menü, nie im Kampf |

## Geprüft

| Prüfung | Ergebnis |
| --- | --- |
| TypeScript streng, ESLint | ohne Meldung |
| Logiktests | 790 von 790 bestanden |
| Bewegungsprüfung, elf Situationen, 15 Figuren | 136.495 Messwerte, alle innerhalb der Grenzen, siehe [TESTING.md](TESTING.md) |
| Browser-Tests gegen den fertigen Build | 44 von 44 bestanden |
| Öffentliche Testfassung auf GitHub Pages | Kampf mit Tastatur, per Touch und mit nachgebildetem Controller, Story-Szene, Installationsdaten und Offline-Start: zuletzt 10 von 10 Tests gegen die echte Adresse (0.5.2), nach jeder Veröffentlichung neu |
| Grafikspeicher | über fünf Kämpfe gleich, ebenso Menü, Story-Szenen, Ultimates und Schlussworte (gemessen in 0.5.0) |
| Effekte in Firefox 162 und WebKitGTK 2.52 | alle 45 Spezialangriffe, 15 Ultimates und 31 Schlussworte ohne ungültige Bildpunkte; dazu je acht Story-Szenen, alles ohne Fehlermeldungen (0.5.0). Mit den neuen Händen noch einmal als Stichprobe: acht Figuren mit je drei Spezialangriffen und zwei Schlussworten, ohne ungültige Bildpunkte und ohne Meldungen |
| Balance, 18.900 Kämpfe Computer gegen Computer | Siegquoten 48 bis 52 % |
| Boss-Regel, 1.440 Kämpfe bei gleicher Spielstärke | Bosse gewinnen 83 bis 86 % |

Einzelheiten und die Liste des Ungeprüften stehen in [TESTING.md](TESTING.md).

## Fehlt

| Punkt | Grund |
| --- | --- |
| Hände, die den eigenen Körper wirklich berühren (verschränkte Arme, Hände an der Hüfte, Raute) | in Arbeit für 0.6.0 |
| eigene Ruhehaltung für jede Figur | in Arbeit für 0.6.0 |
| Nachweis der Rechte an den fünfzehn Modellen | nur vom Projektinhaber zu klären, siehe [ASSET_REGISTER.md](ASSET_REGISTER.md) |
| Online-Welt | Konten, Datenbank und Weltserver fehlen; private Räume laufen |
| Rechtsprüfung | nur durch einen Anwalt möglich, siehe [KNOWN_ISSUES.md](KNOWN_ISSUES.md) |
| Messwerte echter Geräte | in der Entwicklungsumgebung nicht vorhanden |

## Als Nächstes

Version 0.6.0 fertigstellen: Arme und Hände mit echtem Kontakt zum eigenen Körper, eigene Ruhehaltungen. Danach die Prüfliste für echte Geräte aus [TESTING.md](TESTING.md) durchgehen und die Bildraten in die Geräte-Erkennung einarbeiten. Weitere Schritte: [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md).
