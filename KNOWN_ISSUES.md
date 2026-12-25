# Bekannte Einschränkungen

## Rechtliches – vor einer öffentlichen Verbreitung klären

Das Projekt zeigt erkennbare lebende Personen in einer erfundenen, satirischen Handlung. Das ist hier dokumentiert, aber **nicht anwaltlich geprüft**. Offen sind insbesondere:

1. **Persönlichkeitsrecht und Recht am eigenen Bild** (Art. 1 und 2 GG, §§ 22, 23 KUG). Satire über Personen der Zeitgeschichte ist weit geschützt, aber nicht grenzenlos. Eine Kampfspiel-Darstellung und erst recht eine kommerzielle Nutzung können anders bewertet werden als eine Karikatur.
2. **Namensrecht** (§ 12 BGB) bei Nutzung echter Namen als Produktmerkmal.
3. **Drei Personen aus dem Ausland.** Für Donald Trump, Wladimir Putin und Wolodymyr Selenskyj kann zusätzlich ausländisches Recht gelten, in den USA etwa das „Right of Publicity“ der Bundesstaaten. Satire ist dort weitgehend geschützt, ein verkauftes Produkt mit echtem Namen und Gesicht kann anders beurteilt werden. Amtierende Staatsoberhäupter können außerdem gegen Beleidigungen vorgehen (§ 185 StGB); den eigenen Straftatbestand dafür (§ 103 StGB) gibt es seit 2018 nicht mehr.
4. **Herkunft der fünfzehn gelieferten 3D-Modelle.** Wer sie erstellt hat, womit, und ob sie bearbeitet und veröffentlicht werden dürfen, ist nicht belegt (siehe [ASSET_REGISTER.md](ASSET_REGISTER.md)). Die Testfassung ist seit dem 24. Dezember 2026 öffentlich erreichbar. Bis das geklärt ist, sollte der Link nur im kleinen Kreis bleiben.
5. **Marken.** „Political Kombat“ lehnt sich im Klang an „Mortal Kombat“ an, eine Marke von Warner Bros. Vor einer Veröffentlichung unter diesem Namen, vor allem in App-Stores, sollte eine Markenprüfung stattfinden oder ein eigener Name gewählt werden. Schriftzug, Symbol und Gestaltung sind eigenständig.
6. **Hoheitszeichen.** Bundesadler und Sternenkreis wurden bewusst nicht übernommen. Im Plenarsaal hängt ein eigener, müder Vogel, der Sternenkreis eines Spezialangriffs ist verändert. Die Flaggen der Bundesrepublik und der EU sind als Dekoration zu sehen.
7. **Altersfreigabe.** Gewalt ist Slapstick ohne Blut. Für App-Stores und kommerzielle Angebote ist dennoch eine Einstufung nötig (IARC, USK).
8. **Impressum und Datenschutzerklärung** fehlen und sind für ein öffentliches Angebot in Deutschland meist Pflicht. Das Spiel überträgt selbst keine Daten; der Hosting-Anbieter protokolliert Zugriffe.

Vorbereitete Ausweichlösung: Fantasienamen sind ein Schalter in den Einstellungen, Modelle und Porträts sind je Figur austauschbar (siehe [CHARACTER_SYSTEM.md](CHARACTER_SYSTEM.md)). Für alle zwölf deutschen Figuren lassen sich die früheren, frei lizenzierten Körper jederzeit neu erzeugen.

Bewusste Grenzen bei der Darstellung: kein Krieg, keine Kriegswaffen, keine Uniformen, keine erfundenen Zitate, nichts Herabwürdigendes. Im Hauptmenü brennt das Reichstagsgebäude deshalb nicht, und Putin und Selenskyj kämpfen dort nicht gegeneinander. Eine automatische Prüfung verhindert Armhaltungen, die als verbotener Gruß (§ 86a StGB) gelesen werden könnten.

Drei Dinge aus den Bildvorlagen wurden bewusst geändert:

* „Endgültige Lösung“ heißt „Endgültiger Kanzler-Konter“, weil die Vorlage nach einem Tarnbegriff der NS-Zeit klingt.
* „BlackRock-Strike“ heißt „Schwarzfels-Schlag“, weil der Name eine geschützte Firmenmarke ist.
* Statt des Drachen-Emblems gibt es ein eigenes Zeichen, weil der Drache im Kreis zu „Mortal Kombat“ gehört.

## Darstellung

* Lindners Vorlage war ein grobes Modell ohne Farben. Haut, Haar und Anzug sind selbst gemalt und wirken aus der Nähe glatter als bei den anderen.
* Aus nächster Nähe sieht man bei den sechs neuen Figuren kleine Fehler am Netz: gezackte Ränder unter weit gehobenen Armen, ausgefranste Kragenkanten beim Drehen des Kopfes, bei Pistorius ein Riss im Revers unter dem Unterarm.
* Kleidung wird mit dem Körper verformt. Jackensaum und lange Haare schwingen nach, eine vollständige Stoffsimulation gibt es nicht. Kragen und Revers können bei extremen Posen durchdringen.
* Arme und Hände drücken in einzelnen Bildern schneller Bewegungen rund fünf Zentimeter in Stoff oder Bauch, an der Achselfalte bis zu 9. Schläge und Tritte dringen im Augenblick des Treffers bis zu 15 cm in den Gegner ein, Würfe bis zu 29 cm auf der abgewandten Seite. Alle Werte stehen in [TESTING.md](TESTING.md).
* Füße gleiten in schnellen Angriffen, beim Rennen und in Stürzen um bis zu acht Zentimeter je Bild. Im Stehen und Gehen stehen sie fest.
* An einzelnen Stellen springt ein Arm oder Bein noch für ein Bild um 5 bis 10 cm zur Seite, einmal um 14 cm: die Wade eines Geworfenen in dem Bild, in dem der Wurf ihn loslässt. Gezählt wurden 30 solche Stellen über alle Figuren.
* Läuft jemand unter einem springenden Gegner hindurch und der landet auf ihm, springt beim Umdrehen ein Fuß für ein Bild um bis zu 64 cm oder gleitet um bis zu 12 cm. Die Körper überschneiden sich dabei kurz um bis zu 16 cm.
* Taucht jemand aus kürzester Entfernung unter einem Schlag hindurch, der schon läuft, streift er den Gegner und dringt für ein Bild bis zu 17 cm ein.
* Wer mit einem Hammer zuschlägt und dabei sehr dicht steht, wird bis zu 35 cm weiter hinten gezeichnet, als die Simulation rechnet. Sonst träfe der Stiel statt des Kopfes.
* Kontert man einen Hammer oder Schläger, greift die Hand nicht danach. Der Konter zählt trotzdem.
* Der Kampf läuft auf einer Linie. Zur Seite geht es nur mit dem Ausweichschritt (Ausweichen + hoch oder runter), und auch der ändert nur das Bild, nicht die Linie der Simulation. Freies Umkreisen wie in Tekken gibt es nicht.
* Brillen und Schmuck bewegen sich nicht einzeln, Haare nur, wo sie lang sind.
* Endet ein Kampf unentschieden, gibt es kein Finale, sondern nur eine kurze Pause vor dem Ergebnis.
* Die Story-Szenen sind für das Querformat gebaut. Im Hochformat rückt die Kamera nach, trotzdem kann jemand bis zu 1,6 Sekunden aus dem Bild geraten.
* Ein Wechsel der Grafikstufe wirkt bei Schatten, Spiegelungen und Texturen erst im nächsten Kampf.

## Ton

* Während eines Kampfes liegen rund 72 MB Ton im Arbeitsspeicher. Auf älteren iPhones kann das knapp werden.
* Beim ersten Besuch lädt zuerst, was zu sehen ist. Über eine langsame Verbindung setzt die Menümusik deshalb später ein, und einzelne Instrumente kommen erst nach. Bei 5 Mbit/s dauert es vom Öffnen der Seite bis zum lebendigen Menü knapp 19 Sekunden, bei 40 Mbit/s gut 5.
* Der Stummschalter am iPhone schaltet vermutlich auch das Spiel stumm.
* Ansagen und Erzähler der Story sprechen, wenn eingeschaltet, mit der Stimme des Geräts. Fehlt dort eine deutsche Stimme, bleibt der Erzähler stumm und es gibt nur Untertitel. Auf einem echten Gerät gehört wurde das noch nicht.
* Schritte kennen nur drei Böden: Stein, nassen Stein und Hallenboden. Der rote Teppich am Kanzleramt klingt deshalb wie Stein.

## Geräte

* Nicht auf echten Geräten geprüft (siehe [TESTING.md](TESTING.md)). Das gilt auch für das behobene Ruckeln im Menü: nachgewiesen ist es auf einem Rechner ohne Grafikkarte mit gedrosseltem Prozessor. Wie viele Bildpunkte die Grafik eines bestimmten Handys schafft, lässt sich so nicht messen.
* iPhones erlauben Webseiten keinen Vollbildmodus. Abhilfe: zum Startbildschirm hinzufügen.
* Das Querformat lässt sich nur unter Android erzwingen. Im Hochformat ist das Spiel spielbar, aber eng.

## Entwicklung

* `npm audit` meldet mittelschwere Hinweise in Abhängigkeiten der PWA-Werkzeuge (Workbox). Sie betreffen nur den Build, nicht das ausgelieferte Spiel.
* Kein Online-Modus.
