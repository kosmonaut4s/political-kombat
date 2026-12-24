# Entwicklungsplan

| Phase | Inhalt | Stand |
| --- | --- | --- |
| 1 | Projektbasis, strenge Typen, Ordnerstruktur | fertig |
| 2 | Kampfsimulation, Trefferzonen, Zustände, Tests | fertig |
| 3 | Figuren-Pipeline, Skelett, Animation | fertig in stilisierter Qualität |
| 4 | Renderer, Qualitätsstufen, Kamera, Effekte | fertig, auf echten Grafikkarten ungemessen |
| 5 | sechs Arenen | fertig |
| 6 | zwölf Figuren mit Spezialangriffen und Schlussworten | fertig |
| 7 | Menüs, HUD, Steuerung für Tastatur, Gamepad, Touch | fertig, Gamepad ohne echtes Gerät geprüft |
| 8 | Arcade, Turnier, Survival, Story, Training | fertig |
| 9 | Ton | fertig, Klangurteil steht aus |
| 10 | PWA, Tests, Veröffentlichung | fertig |
| 11 | Prüfung auf echten Geräten | **offen, nächster Schritt** |
| 12 | Figuren in Studioqualität | offen, braucht Handarbeit und geklärte Rechte |
| 13 | Online | offen, braucht einen Server |

## Nächster Meilenstein: 0.2 „Läuft auf echten Geräten“

1. Prüfliste aus [TESTING.md](TESTING.md) auf mindestens einem iPhone, einem Android-Handy und einem PC mit Grafikkarte durchgehen.
2. Gemessene Bildraten in die Geräte-Erkennung (`rendering/quality.ts`) einarbeiten.
3. Balance mit echten Partien nachziehen.
4. Tonspeicher auf iPhones messen und bei Bedarf senken.

Fertig, wenn ein Kampf auf einem drei Jahre alten Mittelklasse-Handy durchgehend mindestens 30 und auf einem PC mit Grafikkarte 60 Bilder pro Sekunde erreicht.

## Danach

| Fassung | Ziel | Abhängigkeit |
| --- | --- | --- |
| 0.3 | hochwertigere Köpfe, Haare und Kleidung | 3D-Künstler oder lizenzierte Modelle, geklärte Bildnisrechte |
| 0.4 | Online-Duell mit privater Einladung | Server für die Vermittlung, Budget, Datenschutzerklärung |
| 0.5 | Rangliste und Zuschauen | Server-Prüfung der Kämpfe, Konten |
| 1.0 | öffentliche Veröffentlichung | Rechtsprüfung, Markenname, Altersfreigabe, Impressum |
