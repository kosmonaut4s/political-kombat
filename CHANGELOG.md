# Änderungen

## 0.2.0 – 24. Dezember 2026

**Neue Figuren**
* Merkel, Scholz, Merz, Habeck, Söder und Weidel durch die gelieferten 3D-Modelle ersetzt
* Trump, Putin und Selenskyj als Bosse neu dabei, jeweils mit eigenen Spezialangriffen, Kombos und zwei Schlussworten
* bewegliche Finger, Mimik, Blick zum Gegner und Lidschlag, Jacken und Hosen umfärbbar
* neues Titelbild und neue Porträts

**Bosskämpfe**
* mehr Lebensenergie und ein Wutausbruch je Runde mit Druckwelle, wenn der Computer einen Boss spielt
* drei Bosse am Ende des Wahlkampfs, jeder fünfte Gegner der Dauersitzung, drei neue Story-Kapitel

**Bewegung**
* 38 Aufnahmen echter Menschen für Schläge, Tritte, Würfe, Gesten, Tänze, Atmen, Rennen, Stürze und Aufstehen
* Figuren verlagern ihr Gewicht, ermüden im letzten Drittel des Balkens und bleiben auch am Boden und nach dem Kampf in Bewegung
* Hände und Unterarme tauchen nicht mehr in Bauch und Brust ein
* automatische Prüfung gegen Armhaltungen, die als verbotener Gruß gelesen werden könnten

**Behoben**
* Aufgenommene Gesten sprangen am Ende der Schleife
* Unterlegene Figuren standen nach manchen Schlussworten noch einmal auf und brachen erneut zusammen
* Der Bodenschatten lag neben liegenden Figuren
* Knöpfe und Texte überlagerten sich auf schmalen und flachen Handybildschirmen, auch der Name eines gegnerischen Spezialangriffs und der Pausenknopf; im Turnier war die eigene Paarung auf dem Handy nicht zu sehen
* Der Hinweis auf eine neue Version lag verrutscht über den Überschriften und konnte auf langsamen Geräten schon beim ersten Besuch erscheinen. Er steht jetzt nur noch im Hauptmenü, unten rechts
* Geänderte Modelle und Texturen konnten aus einem alten Zwischenspeicher kommen; ihre Adressen enthalten jetzt eine Prüfsumme

**Geändert**
* Spielstärke aller fünfzehn Figuren neu abgestimmt
* Tippen auf den Bildschirm überspringt Auftritt und Schlusswort

Spielstände und Einstellungen aus 0.1 bleiben gültig.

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
