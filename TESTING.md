# Tests

| Ebene | Befehl | Inhalt |
| --- | --- | --- |
| Typen | `npm run typecheck` | TypeScript im strengen Modus für App, Tests und Werkzeuge |
| Regeln | `npm run lint` | ESLint mit React-Hooks-Regeln |
| Logik | `npm test` | 334 Tests: Kampfregeln, Kombos, Runden, Schlusswort, Boss-Regel, KI, Modi, Figurendaten, Speicherprüfung, Rollback, Rechenausdrücke in Shadern |
| Armhaltung | `npm test` | Teil der Logiktests, rechnet mit den echten GLB-Dateien: Aufnahmen vollständig und ohne Sprung am Schleifenende, keine Pose wie ein verbotener Gruß (24 Blickrichtungen) |
| Kontakt | `npm test` | Teil der Logiktests: Jeder Treffer der Simulation berührt im Bild den Körper des Gegners, der Konter hält Faust oder Fuß fest, Baerbock landet auf den Schultern |
| Effekte | `npm test` | Teil der Logiktests: Alle Effekte hängen an den Knochen, wandern mit der Figur, enden bei Unterbrechung und sind auch in LOW zu sehen; Ablauf der vier gelieferten Effekte |
| Bewegung | `npm run check:motion` | misst alle Bewegungen aller Figuren auf der sichtbaren Haut und vergleicht mit Grenzwerten, siehe unten. Dauer rund eineinhalb Minuten |
| Browser | `npm run build && npm run test:e2e` | 18 Tests am Produktions-Build in Chromium: Menüs, Tastatur, Kampf, Pause, Training mit Debug-Ansicht, Arcade, Story, Bosskampf, Touch mit mehreren Fingern, Offline-Start, Wechsel auf eine neue Fassung |
| Balance | `npm run balance -- 40 0.7` | Siegquoten aller Paarungen, mit `boss` am Ende die Boss-Regel |

Die Browser-Tests rechnen die Grafik auf dem Prozessor (SwiftShader). Sie prüfen Abläufe, nicht die Bildrate. Mit `?debug` in der Adresse ist der laufende Kampf unter `window.__fight` erreichbar; nur so können die Tests eine Partie schnell zu Ende spielen. Das betrifft nur das eigene Gerät, eine Online-Wertung gibt es nicht.

## Bewegungsprüfung

`npm run check:motion` rechnet ohne Browser. Jede der fünfzehn Figuren spielt alle Clips einzeln und 36 Szenen im Kampf, darunter Stehen, Gehen, Rennen, Springen, Ducken, Ausweichen, Blocken, alle Schläge, Tritte und Spezialangriffe, Treffer, Stürze und Aufstehen. Dazu kommen Auftritt, K. o. durch leichten und schweren Treffer mit Siegerpose und jedes Schlusswort. Gemessen wird auf dem Netz, das auch gezeichnet wird. Liegt ein Wert über seiner Grenze, nennt der Befehl Figur, Bewegung und Bild und endet mit einem Fehler. GitHub führt ihn bei jedem Stand aus.

| Nr. | Situation | Messung | schlechtester Wert / Grenze |
| --- | --- | --- | --- |
| 1 | Arm durchdringt den Torso | Unterarm im Rumpf | 3,9 / 4,5 cm |
| | | Oberarm im Rumpf (Achselfalte) | 7,5 / 8,5 cm |
| 2 | Hand verschwindet im Körper | Hand im Rumpf, Kopf, Arm, Bein | 4,3 / 5,5 · 3,1 / 4 · 3,8 / 4,5 · 5,3 / 6,5 cm |
| | | verdeckter Teil der Hand | 27 / 35 % |
| 3 | Beine durchdringen sich | Unterschenkel, Fuß, Oberschenkel | 4,7 / 5,5 · 4,7 / 5,5 · 6,5 / 8 cm |
| 4 | Fuß sinkt in den Boden | Sohle, liegender Körper | 2,3 / 3 · 5,3 / 6 cm |
| 5 | Knie bewegen sich unnatürlich | Beugung, Abweichung von der Fußrichtung | 148 / 149° · 80 / 88° |
| 6 | Füße gleiten | Stehen, Gehen, Ducken, Blocken, Springen | 0,7 / 1 cm je Bild |
| | | Angriff, Rennen, Treffer, Sturz | 7,5 / 9 cm je Bild |
| 7 | Körperteile springen beim Wechsel | ohne Treffer, Angriff, Treffer und Sturz | 30 / 36 · 65 / 75 · 40 / 46 cm je Bild |
| | | Auftritt und Siegerpose | 25 / 30 cm je Bild |
| 8 | Effekte lösen sich von den Figuren | `tests/unit/skills.test.ts` | 80 Tests |
| 9 | Treffer passen nicht zur Trefferzone | `tests/unit/contact.test.ts` | 21 Tests |
| 10 | Gleichgewicht beim Rückstoß | Schwerpunkt neben den Füßen | 19 / 23 cm |
| | | Zeit bis zum Ausfallschritt, auf einem Bein | 29 / 36 · 31 / 38 Bilder |
| | | dasselbe benommen vor einem Schlusswort | 45 / 52 · 46 / 52 Bilder |

Alle Grenzen stehen in `tests/unit/limits.ts`. Sie liegen etwas über dem heutigen schlechtesten Wert. Sie verhindern also Rückschritte und sind kein Beweis dafür, dass jede Bewegung schön aussieht.

Dass die Prüfung anschlägt, wurde mit absichtlich eingebauten Fehlern getestet: ohne Fußverankerung, ohne Beintrennung, ohne Rumpfmaß, ohne Bodenhöhe, ohne Übergang, mit freien Knien und ohne Ausfallschritt. Jedes Mal meldete sie die passende Situation. Dasselbe gilt für die Effekt-Tests mit fünf eingebauten Fehlern.

## Von Hand geprüft

Bildschirmaufnahmen in Chromium: alle Menüs bei 1280×720, 844×390 (Handy quer), 667×331 (kleines iPhone quer), 390×844 (Handy hoch) und 1180×820 (Tablet), alle sechs Arenen, alle Spezialangriffe und die fünf Arten von Schlussworten.

Für 0.2.0 dazu: alle fünfzehn Figuren von allen Seiten, alle 38 Aufnahmen, Auftritte und Siegerszenen, Wutausbruch der Bosse, die Übergänge nach einem Schlusswort.

Für 0.3.0 dazu: alle Spezialangriffe, Kombo-Enden und Schlussworte als Bildfolgen neben ihrer Vorlage, die vier gelieferten Effekte mit Treffer und Gegenwehr, Kontakt aller Grundangriffe bei großen und kleinen Gegnern, Aufstehen, Rückstoß, Sturz und Landung in allen sechs Arten von Schlussworten, Titel und Hauptmenü in sechs Fenstergrößen, Debug-Ansicht auf Desktop und Handy.

Die öffentliche Testfassung 0.3.0 wurde in Chromium unter ihrer echten Adresse geprüft: ein Kampf mit Tastatur, einer per Touch, Installationsdaten, Menü und Kampf ohne Verbindung.

Außerdem in WebKitGTK 2.52 (gleiche Browserfamilie wie Safari, aber nicht Safari selbst) und Firefox 162:

* 0.2.0, jeweils in MEDIUM und HIGH: Menü, Auswahl, Laufen, Treffer, Spezialangriff, Pause, keine Fehlermeldungen
* 0.3.0, WebKitGTK in MEDIUM und Firefox in HIGH: alle 45 Spezialangriffe und zwei Schlussworte je Figur, keine ungültigen Bildpunkte, keine Fehlermeldungen. Nach dem letzten Umbau der Stürze noch einmal als Stichprobe mit je zwei Figuren

Solche Durchläufe haben schon zwei Fehler gezeigt, die in Chromium nicht auffielen: grelle Linien (behoben in 0.1.1) und einen Hinweis auf eine neue Fassung beim ersten Besuch (behoben in 0.2.0).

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
