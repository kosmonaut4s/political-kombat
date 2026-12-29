# Entwicklungsplan

| Phase | Inhalt | Stand |
| --- | --- | --- |
| 1 | Projektbasis, strenge Typen, Ordnerstruktur | fertig |
| 2 | Kampfsimulation, Trefferzonen, Zustände, Tests | fertig |
| 3 | Figuren-Pipeline, Skelett, Animation, Körperphysik | fertig, alle fünfzehn Figuren aus gelieferten Modellen |
| 4 | Renderer, Qualitätsstufen, Kamera, eigene Effekte für jeden Angriff | fertig, auf echten Grafikkarten ungemessen |
| 5 | sechs Arenen | fertig |
| 6 | fünfzehn Figuren mit Spezialangriffen und Schlussworten, davon drei Bosse | fertig |
| 7 | Menüs, HUD, Steuerung für Tastatur, Gamepad, Touch | fertig, Gamepad ohne echtes Gerät geprüft |
| 8 | Arcade, Turnier, Survival, Story, Training, Bosskämpfe | fertig |
| 9 | Ton | fertig, Klangurteil steht aus |
| 10 | PWA, Tests, Veröffentlichung | fertig |
| 11 | Prüfung auf echten Geräten | **offen**, als Nächstes |
| 12 | sechs ältere Figuren auf den Stand der neun neuen bringen | fertig, Herkunft der Modelle noch zu belegen |
| 13 | Körpermechanik, Partnerbewegungen, Effektlabor V5, Ultimates | fertig |
| 14 | Inszenierung: Hauptmenü, Figurenvorstellung, Kampfeinstieg, Finale | fertig |
| 15 | Story als 3D-Szenen | fertig |
| 16 | Gehen und Laufen, Schultern und Ärmel, neue Hände, Griffe, Kampfhaltungen, Schläge, Leute im Hintergrund (0.5.2 und 0.5.3) | umgesetzt, offene Punkte in [KNOWN_ISSUES.md](KNOWN_ISSUES.md) |
| 17 | Kontakt der Arme und Hände mit dem eigenen Körper, eigene Ruhehaltungen (0.8.0) | umgesetzt, offene Punkte in [KNOWN_ISSUES.md](KNOWN_ISSUES.md) |
| 18 | Online: privater Raum mit Code | fertig (Grundlage 0.6.0, überarbeitet in 0.8.0). Suche nach Gegnern und Rangliste offen, Online-Welt siehe [Audit](docs/BERLIN_ARCHITECTURE_AUDIT.md) |
| 19 | Englische Fassung, eigene Story-Figur, neues Hauptmenü, Feedback und Admin-Bereich (0.5.4 bis 0.7.9) | fertig, Fehler daraus in 0.8.0 behoben |
| 20 | Offene Welt Berlin nach der Story, Straßenkämpfe, elf Helden (0.9.0) | umgesetzt, offene Punkte in [KNOWN_ISSUES.md](KNOWN_ISSUES.md) |
| 21 | Berlin zu mehreren: einander sehen; Duelle mit Passanten, Credits (0.9.1); Kämpfe zwischen Spielern, online oder offline (0.9.2) | umgesetzt; Ausgeben der Credits, Melden und Ausblenden von Spielern offen |

## Nächster Meilenstein: „Läuft auf echten Geräten“

1. Prüfliste aus [TESTING.md](TESTING.md) auf mindestens einem iPhone, einem Android-Handy und einem PC mit Grafikkarte durchgehen.
2. Gemessene Bildraten in die Geräte-Erkennung (`rendering/quality.ts`) einarbeiten.
3. Balance mit echten Partien nachziehen.
4. Tonspeicher auf iPhones messen und bei Bedarf senken.

Fertig, wenn ein Kampf auf einem drei Jahre alten Mittelklasse-Handy durchgehend mindestens 30 und auf einem PC mit Grafikkarte 60 Bilder pro Sekunde erreicht.

## Später

| Ziel | Abhängigkeit |
| --- | --- |
| Rangliste, Suche nach Gegnern, Zuschauen | Nachrechnen der Kämpfe auf dem Server, Konten, Datenschutzerklärung dafür |
| 1.0, öffentliche Veröffentlichung | Rechtsprüfung, Markenname, Altersfreigabe, Impressum, Nachweis der Rechte an Modellen, Klang und Logo |
