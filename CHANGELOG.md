# Änderungen

## 0.1.1 – 24. Dezember 2026

* Grelle, gepunktete Linien im Kampf in Safari und Firefox beseitigt. Ursache waren Rechenausdrücke in den Shadern, deren Ergebnis die Grafiksprache nicht festlegt (negative Basis bei `pow`, vertauschte Grenzen bei `smoothstep`). Ein Test verhindert, dass solche Ausdrücke zurückkommen; zusätzlich fängt die Nachbearbeitung ungültige Bildpunkte ab.
* Browsertests auf GitHub auf vier Rechner verteilt, weil die Rechner dort ohne Grafikchip nur wenige Bilder pro Sekunde schaffen.

## 0.1.0 – 24. Dezember 2026

Erste spielbare Fassung.

**Kampf**
* feste Simulation mit 60 Schritten pro Sekunde, 17 Zustände, Frame-Daten, Trefferzonen
* Kombos, Abbrüche, Schadensabnahme, Konter, Griff mit Lösen, Ausweichen, Sprung- und Tiefangriffe
* zwölf Figuren mit je drei Spezialangriffen, eigenen Kombos und zwei bis drei Schlussworten
* Computergegner mit stufenloser Stärke

**Darstellung**
* zwölf Figurenmodelle mit Skelett und Mimik, sechs Arenen
* Kampfkamera, Zeitlupe, Schlusswort-Regie, Spiegelungen, Bloom
* Stufen LOW bis ULTRA und automatische Anpassung

**Rundherum**
* Einzelkampf, zwei Personen an einem Gerät, Arcade, Turnier, Survival, Story mit sieben Kapiteln, Training
* Tastatur, Gamepads, Touch mit einstellbarer Anordnung; alle Tasten änderbar
* Musik, Geräusche und Rufe aus eigener Synthese
* installierbar, Menü und einmal geladene Figuren und Arenen auch ohne Verbindung

**Vorbereitet, aber nicht spielbar**
* Online-Kämpfe (Rollback-Kern und Nachrichtenformat)
