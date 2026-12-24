# Tests

| Ebene | Befehl | Inhalt |
| --- | --- | --- |
| Typen | `npm run typecheck` | TypeScript im strengen Modus für App, Tests und Werkzeuge |
| Regeln | `npm run lint` | ESLint mit React-Hooks-Regeln |
| Logik | `npm test` | 232 Tests: Kampfregeln, Kombos, Runden, Schlusswort, Boss-Regel, KI, Modi, Figurendaten, Speicherprüfung, Rollback, Rechenausdrücke in Shadern |
| Bewegung | `npm test` | Teil der Logiktests, rechnet mit den echten GLB-Dateien: Aufnahmen vollständig und ohne Sprung am Schleifenende, Hände außerhalb des Körpers, keine springenden Ellbogen, keine Pose wie ein verbotener Gruß (24 Blickrichtungen) |
| Browser | `npm run build && npm run test:e2e` | 17 Tests am Produktions-Build in Chromium: Menüs, Tastatur, Kampf, Pause, Arcade, Story, Bosskampf, Touch mit mehreren Fingern, Offline-Start, Wechsel auf eine neue Fassung |
| Balance | `npm run balance -- 40 0.7` | Siegquoten aller Paarungen, mit `boss` am Ende die Boss-Regel |

Die Browser-Tests rechnen die Grafik auf dem Prozessor (SwiftShader). Sie prüfen Abläufe, nicht die Bildrate. Mit `?debug` in der Adresse ist der laufende Kampf unter `window.__fight` erreichbar; nur so können die Tests eine Partie schnell zu Ende spielen. Das betrifft nur das eigene Gerät, eine Online-Wertung gibt es nicht.

## Von Hand geprüft

Bildschirmaufnahmen in Chromium: alle Menüs bei 1280×720, 844×390 (Handy quer), 667×331 (kleines iPhone quer), 390×844 (Handy hoch) und 1180×820 (Tablet), alle sechs Arenen, alle Spezialangriffe und die fünf Arten von Schlussworten.

Für 0.2.0 dazu: alle fünfzehn Figuren von allen Seiten, alle 38 Aufnahmen, Auftritte und Siegerszenen, Wutausbruch der Bosse, die Übergänge nach einem Schlusswort.

Version 0.2.0 außerdem in WebKitGTK 2.52 (gleiche Browserfamilie wie Safari, aber nicht Safari selbst) und Firefox 162, jeweils in MEDIUM und HIGH: Menü, Auswahl, Laufen, Treffer, Spezialangriff, Pause, keine Fehlermeldungen. Solche Durchläufe haben schon zwei Fehler gezeigt, die in Chromium nicht auffielen: grelle Linien (behoben in 0.1.1) und einen Hinweis auf eine neue Fassung beim ersten Besuch (behoben in 0.2.0).

Ungültige Bildpunkte zählt `window.invalidPixels()` in `tools/arena.html`, in `tools/fight.html` der Schalter `check`. SwiftShader zeigt solche Fehler nicht, Mesa schon.

## Nicht geprüft

* echte Geräte: Android, iPhone, iPad
* Safari auf iPhone, iPad und Mac
* Bildrate auf echten Grafikkarten
* echte Gamepads (Zuordnung nach Web-Standard, aber ohne Gerät getestet)
* Klang mit den eigenen Ohren; gemessen wurden Lautstärke, Übersteuerung und Aussetzer

## Prüfliste für echte Geräte

1. Seite öffnen, Titel antippen, Ton hörbar?
2. Einzeldebatte starten. Unter Einstellungen → Grafik „Bildrate anzeigen“ einschalten und den Wert notieren.
3. Gleichzeitig laufen und schlagen. Verschiebt oder vergrößert sich die Seite?
4. Während des Kampfes die App wechseln und zurückkehren. Der Kampf muss pausiert sein.
5. Zum Startbildschirm hinzufügen, von dort starten, danach im Flugmodus noch einmal.
