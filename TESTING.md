# Tests

| Ebene | Befehl | Inhalt |
| --- | --- | --- |
| Typen | `npm run typecheck` | TypeScript im strengen Modus für App, Tests und Werkzeuge |
| Regeln | `npm run lint` | ESLint mit React-Hooks-Regeln |
| Logik | `npm test` | Kampfregeln, Kombos, Runden, Schlusswort, KI, Modi, Figurendaten, Speicherprüfung, Rollback |
| Browser | `npm run build && npm run test:e2e` | Produktions-Build in Chromium: Menüs, Tastatur, Kampf, Pause, Arcade, Story, Touch mit mehreren Fingern, Offline-Start |
| Balance | `npm run balance -- 14 0.7` | Siegquoten aller Paarungen |

Die Browser-Tests rechnen die Grafik auf dem Prozessor (SwiftShader). Sie prüfen Abläufe, nicht die Bildrate. Mit `?debug` in der Adresse ist der laufende Kampf unter `window.__fight` erreichbar; nur so können die Tests eine Partie schnell zu Ende spielen. Das betrifft nur das eigene Gerät, eine Online-Wertung gibt es nicht.

## Von Hand geprüft

Bildschirmaufnahmen in Chromium: alle Menüs bei 1280×720, 844×390 (Handy quer), 390×844 (Handy hoch) und 1180×820 (Tablet), alle sechs Arenen, alle Spezialangriffe und die fünf Arten von Schlussworten.

## Nicht geprüft

* echte Geräte: Android, iPhone, iPad
* Safari und Firefox
* Bildrate auf echten Grafikkarten
* echte Gamepads (Zuordnung nach Web-Standard, aber ohne Gerät getestet)
* Klang mit den eigenen Ohren; gemessen wurden Lautstärke, Übersteuerung und Aussetzer

## Prüfliste für echte Geräte

1. Seite öffnen, Titel antippen, Ton hörbar?
2. Einzeldebatte starten. Unter Einstellungen → Grafik „Bildrate anzeigen“ einschalten und den Wert notieren.
3. Gleichzeitig laufen und schlagen. Verschiebt oder vergrößert sich die Seite?
4. Während des Kampfes die App wechseln und zurückkehren. Der Kampf muss pausiert sein.
5. Zum Startbildschirm hinzufügen, von dort starten, danach im Flugmodus noch einmal.
