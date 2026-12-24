# Änderungen

## 0.3.0 – 24. Dezember 2026

Gefundene Fehler mit Ursachen, Messwerte vorher und nachher und offene Punkte stehen in [ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md).

**Bewegung und Körper**
* Arme, Hände, Beine und Köpfe weichen Körper, Kleidung und einander aus
* Füße stehen fest auf dem Boden und setzen Schritte, statt zu rutschen; Stürze enden auf dem Boden statt darin
* Knie, Ellbogen und Schultern haben Gelenkgrenzen und eine Höchstgeschwindigkeit
* Bewegungen gehen mit ihrem Schwung ineinander über
* Angriffe holen aus, beginnen in der Hüfte und schwingen nach; schwere sind sichtbar schwerer als leichte
* Jacken und lange Haare schwingen mit
* Verschränkte Arme und Habecks Hochkrempeln neu gezeichnet, beide Arme haben jetzt Platz

**Treffer**
* Kopf, Brust, Bauch und Beine reagieren verschieden, je nach Richtung und Wucht
* Fäuste, Füße und Requisiten treffen den Körper des Gegners, egal wie groß beide sind
* Konter: Die Hand fängt den Schlag, hält ihn fest und zieht ihn zur Seite
* Baerbocks Trampolin landet mit beiden Füßen auf den Schultern und trifft jetzt auch Geduckte
* Ausfallschritte bei Rückstoß, Sturz mit nachschwingenden Armen und Beinen, Aufstehen über die Hocke
* Schlussworte: Flug, Aufprall und Rutschen sind eine durchgehende Bewegung, der Verlierer steht beim Landen nicht mehr kurz auf

**Effekte**
* Kanzlerblock, Grüner Wirbel, Schwarzfels-Schlag und Kanzler-Konter nach den gelieferten Vorlagen, an Händen, Faust und Körper gebunden
* 71 weitere Effekte in den Farben und Themen der Figuren für alle übrigen Spezialangriffe, Kombo-Enden und Schlussworte

**Hauptmenü**
* Trump in der Mitte, links Putin, rechts Selenskyj, davor Merkel, Scholz, Merz, Habeck und Söder

**Training**
* Debug-Ansicht: Skelett, Gelenke, Körpervolumen, IK-Ziele und Beugerichtungen zusätzlich zu den Trefferzonen

**Geändert**
* Trefferzonen der Grundangriffe entsprechen der Länge von Armen und Beinen; viele Angriffe gehen dafür einen kleinen Schritt vor
* Sprungangriffe bleiben bis zur Landung aktiv
* Spielstärke neu abgestimmt
* Putins Siegestanz neu gezeichnet, weil die Aufnahme das Gleichgewicht verlor

**Entwicklung**
* `npm run check:motion` misst alle Bewegungen aller Figuren und schlägt bei Rückschritten fehl, auch auf GitHub
* 101 neue Tests für Effekte und Kontakt

Spielstände und Einstellungen aus 0.1 und 0.2 bleiben gültig.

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
