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
| 11 | Prüfung auf echten Geräten | **offen, nächster Schritt** |
| 12 | sechs ältere Figuren auf den Stand der neun neuen bringen | fertig, Herkunft der Modelle noch zu belegen |
| 13 | Körpermechanik, Partnerbewegungen, Effektlabor V5, Ultimates | fertig |
| 14 | Inszenierung: Hauptmenü, Figurenvorstellung, Kampfeinstieg, Finale | fertig |
| 15 | Story als 3D-Szenen | in Arbeit |
| 16 | Online | offen, braucht einen Server |

## Nächster Meilenstein: 0.5 „Story in 3D“

Die zehn Kapitel laufen als Szenen mit den echten Figuren, Kamera, Untertiteln und Requisiten. Grundlage ist `src/game/cinematic`.

## Danach: 0.6 „Läuft auf echten Geräten“

1. Prüfliste aus [TESTING.md](TESTING.md) auf mindestens einem iPhone, einem Android-Handy und einem PC mit Grafikkarte durchgehen.
2. Gemessene Bildraten in die Geräte-Erkennung (`rendering/quality.ts`) einarbeiten.
3. Balance mit echten Partien nachziehen.
4. Tonspeicher auf iPhones messen und bei Bedarf senken.

Fertig, wenn ein Kampf auf einem drei Jahre alten Mittelklasse-Handy durchgehend mindestens 30 und auf einem PC mit Grafikkarte 60 Bilder pro Sekunde erreicht.

## Später

| Fassung | Ziel | Abhängigkeit |
| --- | --- | --- |
| 0.7 | Online-Duell mit privater Einladung | Server für die Vermittlung, Budget, Datenschutzerklärung |
| 0.8 | Rangliste und Zuschauen | Server-Prüfung der Kämpfe, Konten |
| 1.0 | öffentliche Veröffentlichung | Rechtsprüfung, Markenname, Altersfreigabe, Impressum |
