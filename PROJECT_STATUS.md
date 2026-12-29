# Projektstatus

Stand: 29. Dezember 2026, Version 0.10.1 mit Straßenkampf ohne Anfrage, Fantasiefiguren als Passanten, Lichterketten sowie Einstellungen und Ausgang über Escape in Berlin. Mit 0.10.0 kamen das Viertel im Osten, Roboter als Helfer, Cyber-Taxi und Energie. Mit 0.9.4 kam die neue Handy-Steuerung. Mit 0.9.3 kamen neue Menümusik, Steuerungstipps und mehr Credits. Mit 0.9.2 kamen Kämpfe gegen andere Spieler in Berlin, ein Schalter für online und offline, neue Musik und ein neuer Lauf. Mit 0.9.1 kamen Mitspieler in Berlin und Duelle mit Passanten. Mit 0.9.0 dazugekommen ist Berlin als offene Welt nach den zehn Kapiteln der Story, mit Straßenkämpfen und elf erfundenen Helden; Einzelheiten stehen im [CHANGELOG](CHANGELOG.md) unter 0.9.0, die Grenzen in [KNOWN_ISSUES.md](KNOWN_ISSUES.md). Die Zahlen unter „Geprüft“ stammen aus den Ständen davor. Der geplante Ausbau zur Berliner Online-Welt: [Architektur-Audit](docs/BERLIN_ARCHITECTURE_AUDIT.md).

## Kurzfassung

Das Spiel ist vom Titelbild bis zum Ergebnis spielbar: fünfzehn Figuren, darunter drei Bosse, sechs Arenen, acht Spielmodi, Tastatur, Gamepad und Touch, auf Deutsch und Englisch. Es wurde im Browser auf einem Rechner ohne Grafikkarte geprüft. **Auf echten Handys und mit echten Grafikkarten wurde es dabei nicht gemessen.** Zwei Personen können über einen privaten Raum mit Code gegeneinander antreten.

## Fertig

| Bereich | Umfang |
| --- | --- |
| Kampf | Simulation mit 60 Schritten pro Sekunde, 16 Grundangriffe je Figur, Kombos, Abbrüche, Konter, Griff, Ausweichen auch zur Seite, Energie, Ultimates, Runden |
| Figuren | 15 Figuren, 45 Spezialangriffe, 15 Ultimates, 31 Schlussworte, eigene Haltung, Gangart, Gesten, Auftritt, Sieg und Niederlage |
| Modelle | alle fünfzehn Figuren aus gelieferten 3D-Modellen, mit Mimik, Blick und umfärbbarer Kleidung; Lindners Farben selbst gemalt; Schultern neu an das Skelett gebunden, Ärmel bis kurz unter die Achsel von der Jacke getrennt, neue Ärmelenden |
| Hände | ein fein modelliertes Handpaar für alle, nach einer CC0-Vorlage, in Größe, Breite, Hautton und Alter an die Figur angepasst; jeder Finger einzeln beweglich, acht Handformen; die Hände umfassen Requisiten, Ärmel und Revers |
| Körpersprache | jede Figur hat ihren eigenen Stand und zwei bis drei Ruhehaltungen: verschränkte Arme, Raute, Hände an der Hüfte, auf dem Rücken oder vor dem Bauch, eine Hand am Handgelenk oder an der Manschette. Hände und Finger liegen dabei am eigenen Körper an, an der Haut jeder Figur eingemessen |
| Bosse | Trump, Putin und Selenskyj mit mehr Lebensenergie und einem Wutausbruch je Runde, wenn der Computer sie spielt; auch selbst spielbar |
| Bewegung | 57 Aufnahmen echter Menschen, darunter 20 Gang- und Laufarten, und gezeichnete Schläge, Kraft aus Bein, Hüfte, Rumpf und Schulter, IK für Hände und Füße, Selbstkollision, Gelenkgrenzen, Füße am Boden, Übergänge mit Trägheit |
| Zusammenspiel | fünf Partnerwürfe, Deckung geht zum Schlag und gibt nach, Arme und Beine bleiben außerhalb des Gegners |
| Körperphysik | Trefferstoß läuft durch Hüfte, Lende, Brust und Kopf, je nach Stelle, Richtung und Wucht, Ausfallschritte, geführter Sturz, nachschwingende Hände, Jacken und Haare |
| Effekte | alle 16 Moves des gelieferten Effektlabors V5 und eigene Effekte für die übrigen Spezialangriffe, Kombo-Enden und Schlussworte, an Knochen und echte Treffer gebunden; Skill-Labor im Training |
| Inszenierung | lebendiges 3D-Hauptmenü, Figurenvorstellung, Kampfeinstieg in vier Teilen, Finale mit Gewinner und Verlierer, zwanzig Story-Szenen mit Untertiteln, alles überspringbar |
| Kamera | Kampfkamera mit Gewicht, eigene Einstellungen für Würfe, Ultimates und den letzten Schlag, Tiefenunschärfe ab HOCH |
| Debug-Ansicht | Trefferzonen, Skelett, Gelenke, Körpervolumen, IK-Ziele, Tempo, Schwerpunkt, Bodenkontakt und Trefferwucht im Training |
| Arenen | Regierungsviertel bei Unwetter, Plenarsaal, Kanzleramt, Brandenburger Tor, Talkshow-Studio, Pressezentrum |
| Modi | Einzeldebatte, Streitgespräch (zwei Personen), Wahlkampf, Parteitag, Dauersitzung, Story mit eigener Figur und 3D-Szenen vor und nach jedem Kampf, Training, Online |
| Offene Welt | Berlin-Mitte bei Nacht, offen nach dem zehnten Kapitel der Story: Straßenkämpfe gegen alle fünfzehn Figuren, Passanten, Karten, Filme, bisher nur für eine Person |
| Helden | elf erfundene Helden für Berlin und die Story, sechs aus Fantasy und Cyber, fünf aus dem politischen Zirkus |
| Online | privater Raum mit Code, Rollback mit gemeinsamem Start und Tempo, Revanche; beide Seiten sehen denselben Kampf und dieselbe Ergebnistabelle |
| Rückmeldungen | Feedback im Spiel mit Antwort, Admin-Bereich mit Ankündigung, Wartungshinweis, Schaltern und Zählung |
| Sprachen | Deutsch und Englisch, umschaltbar |
| Darstellung | vier Qualitätsstufen und Automatik, Wechsel auch im laufenden Kampf, Detailstufen für Figuren; das Bild kommt von selbst zurück, wenn der Browser die Grafikkarte wegnimmt |
| Bedienung | Tasten und Gamepad frei belegbar, Touch-Knöpfe verschiebbar und skalierbar |
| Ton | Musik, Geräusche, Schritte nach Boden und Gewicht, Publikum, Rufe aus eigener Synthese, getrennte Lautstärken |
| PWA | Installation, Offline-Start, selbsttätiger Wechsel auf neue Fassungen im Menü, nie im Kampf |

## Geprüft

| Prüfung | Ergebnis |
| --- | --- |
| TypeScript streng, ESLint | ohne Meldung |
| Logiktests | 1424 von 1424 bestanden, am Server 83 von 83 |
| Bewegungsprüfung, elf Situationen, 15 Figuren | In 0.8.5 waren es 137.263 Messwerte, alle innerhalb der Grenzen, siehe [TESTING.md](TESTING.md). Nach der Zusammenführung mit Berlin noch nicht neu gemessen |
| Browser-Tests gegen den fertigen Build | 98 Tests, seit 0.8.5 Bedingung für das Veröffentlichen. Nach der Zusammenführung mit Berlin noch nicht gelaufen; davor bestanden 78 von 78 in 0.8.5 und 44 von 44 im Zweig mit Berlin |
| Öffentliche Testfassung, zuletzt 0.8.4, unter <https://pk.pixelmine.online/> | Kampf mit Tastatur bis zur Revanche, Kampf per Touch, Auswahl, Trainingsleiste auf dem Handy, Editor der Story-Figur und Installationsdaten bestanden, dazu Kampf und Auswahl nach verlorener Grafik. Je Start wird genau ein Besuch gemeldet, im Browser bleibt davon nichts. Dazu ein ganzer Online-Kampf zwischen zwei Browserseiten über den echten Server, auf beiden mit demselben Ergebnis |
| Online, nachgebildetes Netz mit 20 bis 200 ms je Richtung, je Fall drei bis vier ganze Kämpfe | kein Treffer, kein K. o. und kein Schlusswort ging verloren, beide Seiten zählen dasselbe. Dazu fünf ganze Kämpfe mit zwei echten Browserseiten, einer davon mit dem Server von 0.7.9 |
| Grafikspeicher | über fünf Kämpfe gleich, ebenso Menü, Story-Szenen, Ultimates und Schlussworte (gemessen in 0.5.0) |
| Effekte in Firefox 162 und WebKitGTK 2.52 | alle 45 Spezialangriffe, 15 Ultimates und 31 Schlussworte ohne ungültige Bildpunkte; dazu je acht Story-Szenen, alles ohne Fehlermeldungen (0.5.0). Mit den neuen Händen noch einmal als Stichprobe: acht Figuren mit je drei Spezialangriffen und zwei Schlussworten, ohne ungültige Bildpunkte und ohne Meldungen |
| Balance, 18.900 Kämpfe Computer gegen Computer | Siegquoten 48 bis 52 % |
| Boss-Regel, 1.440 Kämpfe bei gleicher Spielstärke | Bosse gewinnen 83 bis 86 % |

Einzelheiten und die Liste des Ungeprüften stehen in [TESTING.md](TESTING.md).

## Fehlt

| Punkt | Grund |
| --- | --- |
| Nachweis der Rechte an Modellen, Logo, Menüvorlage und Einschlagklang | nur vom Projektinhaber zu klären, siehe [ASSET_REGISTER.md](ASSET_REGISTER.md) |
| Suche nach Gegnern und Rangliste | bräuchten Konten und einen Server, der Kämpfe nachrechnet |
| Online-Welt | Spielerprofile mit Nickname (Spielstand auf dem Server, Passwort freiwillig) ab 0.11.0; ein Weltserver, der Spielstände prüft, fehlt |
| Neuer Server (0.3.2) bei Fly.io | braucht einmalig einen Schlüssel des Projektinhabers, siehe [DEPLOYMENT.md](DEPLOYMENT.md) |
| Rechtsprüfung | nur durch einen Anwalt möglich, siehe [KNOWN_ISSUES.md](KNOWN_ISSUES.md) |
| Messwerte echter Geräte | in der Entwicklungsumgebung nicht vorhanden |

## Als Nächstes

Die Prüfliste für echte Geräte aus [TESTING.md](TESTING.md) durchgehen und die Bildraten in die Geräte-Erkennung einarbeiten. Weitere Schritte: [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md).
