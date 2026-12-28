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
8. **Impressum und Datenschutzerklärung** fehlen und sind für ein öffentliches Angebot in Deutschland meist Pflicht. Das Spiel sendet Besuche, gestartete Kämpfe, eine zufällige Browser-Kennung und Feedback an den eigenen Server; beide Hosting-Anbieter können Zugriffe protokollieren. Unter „Hinweise und Quellen“ steht dazu ein Text, im Impressum fehlen noch Name und Anschrift.

Vorbereitete Ausweichlösung: Fantasienamen sind ein Schalter in den Einstellungen, Modelle und Porträts sind je Figur austauschbar (siehe [CHARACTER_SYSTEM.md](CHARACTER_SYSTEM.md)). Für alle zwölf deutschen Figuren lassen sich die früheren, frei lizenzierten Körper jederzeit neu erzeugen.

Bewusste Grenzen bei der Darstellung: kein Krieg, keine Kriegswaffen, keine Uniformen, keine erfundenen Zitate, nichts Herabwürdigendes. Im Hauptmenü brennt das Reichstagsgebäude deshalb nicht, und Putin und Selenskyj kämpfen dort nicht gegeneinander. Eine automatische Prüfung verhindert Armhaltungen, die als verbotener Gruß (§ 86a StGB) gelesen werden könnten.

Drei Dinge aus den Bildvorlagen wurden bewusst geändert:

* „Endgültige Lösung“ heißt „Endgültiger Kanzler-Konter“, weil die Vorlage nach einem Tarnbegriff der NS-Zeit klingt.
* „BlackRock-Strike“ heißt „Schwarzfels-Schlag“, weil der Name eine geschützte Firmenmarke ist.
* Statt des Drachen-Emblems gibt es ein eigenes Zeichen, weil der Drache im Kreis zu „Mortal Kombat“ gehört.

## World Engine (Testfläche unter `#/berlin`)

* Die Umgebung ist erfunden. Echte Berliner Daten, Menüeintrag, Mitspieler und Figuren am Weg fehlen noch.
* Füße passen sich einem Hang nicht an, sie stehen dort zum Teil in der Luft oder im Boden.
* Mit eigenen Augen (Taste V) ist der eigene Körper nicht zu sehen.
* Die Tasten der Welt sind fest und stehen nicht in der Tastenbelegung. Auf Controllern ohne Standardbelegung dreht der rechte Stick die Kamera nicht.
* Wer in eine Grube gerät, die auf allen Seiten steiler als 50 Grad ist, kommt nicht wieder heraus. Auf der Testfläche gibt es keine.
* Auf echten Handys und mit echten Controllern ist die Welt noch nicht ausprobiert.

## Darstellung

* Verschränkte Arme, Hände an der Hüfte und Merkels Raute sind gezeichnete Haltungen, die für alle Figuren gleich sind: Mal bleibt zwischen Hand und Stoff ein Spalt, mal drückt die Hand bis zu 5 cm hinein. Wagenknechts linke Hand schwebt bei verschränkten Armen rund 5 cm vor dem anderen Arm. Eine Anpassung je Figur kommt mit 0.6.0.
* Im lockeren Stand sind die Haltungen der Figuren noch fast gleich, und die Oberarme stehen weiter vom Körper ab, als sie sollten. Eigene Ruhehaltungen kommen mit 0.6.0.
* Im lockeren Stand schneidet der Jackensaum bei einigen Figuren durch die hängenden Hände, am ehesten an der linken Hand von Weidel, Habeck, Söder, Putin und Gysi. Selenskyjs Hände stecken dabei bis zu 5 cm in der Hose. Das gab es schon vor 0.5.2. Die eigenen Ruhehaltungen in 0.6.0 sollen es beheben.
* Knickt Lindners linke Hand weit nach hinten, verschwindet das Gehäuse seiner Armbanduhr unter dem Handrücken. Das betrifft wenige Bilder in Würfen und Kontern.
* An einzelnen Schultern sieht man aus der Nähe noch kleine Fehler, vor allem dunkle oder helle Stellen an der Achselnaht. Am ehesten fallen sie bei Söder, Weidel und Trump links und bei Selenskyj rechts auf, dazu ein dunkler Fleck an Lindners rechtem Ellbogen.
* Sind Hände im Bild kleiner als etwa 60 Bildpunkte, zeigen sich an den Fingerspitzen einzelne dunkle Bildpunkte.
* Ob Schultern, Ärmel und Hände in jeder Bewegung gut aussehen, wurde an Bildern entschieden, nicht gemessen. Die Bewegungsprüfung misst nur, ob etwas ineinandersteckt, springt oder rutscht.
* Lindners Vorlage war ein grobes Modell ohne Farben. Haut, Haar und Anzug sind selbst gemalt und wirken aus der Nähe glatter als bei den anderen.
* Bei verschränkten Armen bleibt unter der linken Schulter ein Absatz, weil der Oberarm weit nach innen geht. An Selenskyjs rechter Achsel ist aus der Nähe eine Kante im Stoff zu sehen. Bei Merkel, Habeck und Söder ist die Schnittkante in der Achsel ganz aus der Nähe leicht ausgefranst.
* In Selenskyjs Kampfhaltung ist unter der linken Achsel ein schmaler schwarzer Spalt zu sehen. Hebt Trump den Arm, zeigen sich darunter dunkle Kerben. An Lindners rechtem Ärmelende sind aus der Nähe schmale Schlitze. Wird als Nächstes behoben.
* Aus nächster Nähe sieht man bei den sechs neuen Figuren kleine Fehler am Netz: ausgefranste Kragenkanten beim Drehen des Kopfes, bei Pistorius ein Riss im Revers unter dem Unterarm.
* Kleidung wird mit dem Körper verformt. Jackensaum und lange Haare schwingen nach, eine vollständige Stoffsimulation gibt es nicht. Kragen und Revers können bei extremen Posen durchdringen.
* Arme und Hände drücken auch in einzelnen Bildern schneller Bewegungen bis zu fünf Zentimeter in Stoff oder Bauch, an der Achselfalte bis zu gut 8. Schläge und Tritte dringen im Augenblick des Treffers bis zu 12 cm in den Gegner ein, Spezialangriffe bis zu 16 cm, Würfe bis zu 28 cm auf der abgewandten Seite. Alle Werte stehen in [TESTING.md](TESTING.md).
* Füße gleiten in schnellen Angriffen, beim Rennen und in Stürzen um bis zu 8 Zentimeter je Bild. Im Stehen bewegen sie sich höchstens 4 mm, beim Gehen rutschen nur die Zehen beim Abdrücken bis zu 1,2 cm.
* An 21 Stellen über alle Figuren springt ein Arm oder Bein noch für ein Bild um 5 bis 11 cm zur Seite (0.5.2: 30 Stellen). Am weitesten springt die Wade eines Geworfenen in dem Bild, in dem der Wurf ihn loslässt.
* Wer anhält, geht dabei kurz in die Knie: aus dem Gehen bis zu 5 cm, aus dem Rennen bis zu 8 cm, nach schnellem Hin und Her einmal 9 cm.
* Wird jemand mitten im Laufen hochgeschleudert, bewegt sich ein Fuß in einzelnen Bildern um 30 bis 49 cm weiter. Bei gut zwei Dritteln dieser Treffer sind es weniger als 30 cm.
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
* Online gibt es nur private Räume für zwei Personen, ohne Konten und ohne Wiederverbinden nach einem Abbruch.
