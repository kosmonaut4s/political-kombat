# Projektstatus

Stand: 24. Dezember 2026, Version 0.2.0

## Kurzfassung

Das Spiel ist vom Titelbild bis zum Ergebnis spielbar: fünfzehn Figuren, darunter drei Bosse, sechs Arenen, sieben Spielmodi, Tastatur, Gamepad und Touch. Es wurde im Browser auf einem Rechner ohne Grafikkarte geprüft. **Auf echten Handys und mit echten Grafikkarten lief es noch nicht.** Einen Online-Modus gibt es nicht.

## Fertig

| Bereich | Umfang |
| --- | --- |
| Kampf | Simulation mit 60 Schritten pro Sekunde, 16 Grundangriffe je Figur, Kombos, Abbrüche, Konter, Griff, Ausweichen, Energie, Runden |
| Figuren | 15 Figuren, 45 Spezialangriffe, 31 Schlussworte, Auftritt, Sieg und Niederlage |
| Neue Modelle | Merkel, Scholz, Merz, Habeck, Söder, Weidel, Trump, Putin und Selenskyj aus den gelieferten 3D-Modellen, mit beweglichen Händen, Mimik, Blick und umfärbbarer Kleidung |
| Bosse | Trump, Putin und Selenskyj mit mehr Lebensenergie und einem Wutausbruch je Runde, wenn der Computer sie spielt; auch selbst spielbar |
| Bewegung | 38 Aufnahmen echter Menschen für Schläge, Tritte, Tänze, Atmen, Stürze; Hände bleiben außerhalb des Körpers, Arme im menschlichen Bereich |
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
| Logiktests | 232 von 232 |
| Browser-Tests gegen den fertigen Build | 17 von 17 |
| Durchlauf in Firefox 162 und WebKitGTK 2.52 | ein Kampf je Browser in MEDIUM und HIGH, ohne Fehlermeldung |
| Balance, 12.600 Kämpfe Computer gegen Computer | Siegquoten 46 bis 55 % |
| Boss-Regel, 1.440 Kämpfe bei gleicher Spielstärke | Bosse gewinnen 85 bis 89 % |

Einzelheiten und die Liste des Ungeprüften stehen in [TESTING.md](TESTING.md).

## Fehlt

| Punkt | Grund |
| --- | --- |
| Baerbock, Lindner, Pistorius, Wagenknecht, Gysi, Lauterbach im neuen Stil | dafür liegen keine Modelle vor; der Weg vom Modell zur Figur ist fertig |
| Nachweis der Rechte an den neun Modellen | nur vom Projektinhaber zu klären, siehe [ASSET_REGISTER.md](ASSET_REGISTER.md) |
| Online | braucht einen Server; Rollback-Kern und Nachrichtenformat sind vorbereitet und getestet |
| Rechtsprüfung | nur durch einen Anwalt möglich, siehe [KNOWN_ISSUES.md](KNOWN_ISSUES.md) |
| Messwerte echter Geräte | in der Entwicklungsumgebung nicht vorhanden |

## Als Nächstes

Prüfliste für echte Geräte aus [TESTING.md](TESTING.md) durchgehen und die Bildraten in die Geräte-Erkennung einarbeiten. Weitere Schritte: [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md).
