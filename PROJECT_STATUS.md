# Projektstatus

Stand: 24. Dezember 2026, Version 0.1.0

## Kurzfassung

Das Spiel ist vom Titelbild bis zum Ergebnis spielbar: zwölf Figuren, sechs Arenen, sieben Spielmodi, Tastatur, Gamepad und Touch. Es wurde im Browser auf einem Rechner ohne Grafikkarte geprüft. **Auf echten Handys und mit echten Grafikkarten lief es noch nicht.** Einen Online-Modus gibt es nicht.

## Fertig

| Bereich | Umfang |
| --- | --- |
| Kampf | Simulation mit 60 Schritten pro Sekunde, 16 Grundangriffe je Figur, Kombos, Abbrüche, Konter, Griff, Ausweichen, Energie, Runden |
| Figuren | 12 Figuren, 36 Spezialangriffe, 25 Schlussworte, Auftritt, Sieg und Niederlage |
| Arenen | Reichstag bei Unwetter, Plenarsaal, Kanzleramt, TV-Studio, Pressekonferenz, Regierungsviertel |
| Modi | Einzeldebatte, Streitgespräch (zwei Personen), Wahlkampf, Parteitag, Dauersitzung, Story, Training |
| Darstellung | vier Qualitätsstufen und Automatik, Wechsel auch im laufenden Kampf |
| Bedienung | Tasten und Gamepad frei belegbar, Touch-Knöpfe verschiebbar und skalierbar |
| Ton | Musik, Geräusche, Publikum, Rufe aus eigener Synthese, getrennte Lautstärken |
| PWA | Installation, Offline-Start, Hinweis auf neue Fassungen |

## Geprüft

| Prüfung | Ergebnis |
| --- | --- |
| TypeScript streng, ESLint | ohne Meldung |
| Logiktests | 115 von 115 |
| Browser-Tests gegen den fertigen Build | 15 von 15 |
| Balance, 2.772 Kämpfe Computer gegen Computer | Siegquoten 44 bis 55 % |

Einzelheiten und die Liste des Ungeprüften stehen in [TESTING.md](TESTING.md).

## Fehlt

| Punkt | Grund |
| --- | --- |
| Fotorealistische Figuren | braucht Handarbeit in einem 3D-Programm oder lizenzierte Modelle und geklärte Bildnisrechte |
| Online | braucht einen Server; Rollback-Kern und Nachrichtenformat sind vorbereitet und getestet |
| Rechtsprüfung | nur durch einen Anwalt möglich, siehe [KNOWN_ISSUES.md](KNOWN_ISSUES.md) |
| Messwerte echter Geräte | in der Entwicklungsumgebung nicht vorhanden |

## Als Nächstes

Prüfliste für echte Geräte aus [TESTING.md](TESTING.md) durchgehen und die Bildraten in die Geräte-Erkennung einarbeiten. Weitere Schritte: [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md).
