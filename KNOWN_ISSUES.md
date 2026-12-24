# Bekannte Einschränkungen

## Rechtliches – vor einer öffentlichen Verbreitung klären

Das Projekt zeigt erkennbare lebende Personen in einer erfundenen, satirischen Handlung. Das ist hier dokumentiert, aber **nicht anwaltlich geprüft**. Offen sind insbesondere:

1. **Persönlichkeitsrecht und Recht am eigenen Bild** (Art. 1 und 2 GG, §§ 22, 23 KUG). Satire über Personen der Zeitgeschichte ist weit geschützt, aber nicht grenzenlos. Eine Kampfspiel-Darstellung und erst recht eine kommerzielle Nutzung können anders bewertet werden als eine Karikatur.
2. **Namensrecht** (§ 12 BGB) bei Nutzung echter Namen als Produktmerkmal.
3. **Drei Personen aus dem Ausland.** Für Donald Trump, Wladimir Putin und Wolodymyr Selenskyj kann zusätzlich ausländisches Recht gelten, in den USA etwa das „Right of Publicity“ der Bundesstaaten. Satire ist dort weitgehend geschützt, ein verkauftes Produkt mit echtem Namen und Gesicht kann anders beurteilt werden. Amtierende Staatsoberhäupter können außerdem gegen Beleidigungen vorgehen (§ 185 StGB); den eigenen Straftatbestand dafür (§ 103 StGB) gibt es seit 2018 nicht mehr.
4. **Herkunft der neun gelieferten 3D-Modelle.** Wer sie erstellt hat, womit, und ob sie bearbeitet und veröffentlicht werden dürfen, ist nicht belegt (siehe [ASSET_REGISTER.md](ASSET_REGISTER.md)). Die Testfassung ist seit dem 24. Dezember 2026 öffentlich erreichbar. Bis das geklärt ist, sollte der Link nur im kleinen Kreis bleiben.
5. **Marken.** „Political Kombat“ lehnt sich im Klang an „Mortal Kombat“ an, eine Marke von Warner Bros. Vor einer Veröffentlichung unter diesem Namen, vor allem in App-Stores, sollte eine Markenprüfung stattfinden oder ein eigener Name gewählt werden. Schriftzug, Symbol und Gestaltung sind eigenständig.
6. **Hoheitszeichen.** Bundesadler und Sternenkreis wurden bewusst nicht übernommen. Im Plenarsaal hängt ein eigener, müder Vogel, der Sternenkreis eines Spezialangriffs ist verändert. Die Flaggen der Bundesrepublik und der EU sind als Dekoration zu sehen.
7. **Altersfreigabe.** Gewalt ist Slapstick ohne Blut. Für App-Stores und kommerzielle Angebote ist dennoch eine Einstufung nötig (IARC, USK).
8. **Impressum und Datenschutzerklärung** fehlen und sind für ein öffentliches Angebot in Deutschland meist Pflicht. Das Spiel überträgt selbst keine Daten; der Hosting-Anbieter protokolliert Zugriffe.

Vorbereitete Ausweichlösung: Fantasienamen sind ein Schalter in den Einstellungen, Modelle und Porträts sind je Figur austauschbar (siehe [CHARACTER_SYSTEM.md](CHARACTER_SYSTEM.md)). Für Merkel, Scholz, Merz, Habeck, Söder und Weidel lassen sich die früheren, frei lizenzierten Figuren jederzeit neu erzeugen.

Bewusste Grenzen bei der Darstellung: kein Krieg, keine Kriegswaffen, keine Uniformen, keine erfundenen Zitate, nichts Herabwürdigendes. Eine automatische Prüfung verhindert Armhaltungen, die als verbotener Gruß (§ 86a StGB) gelesen werden könnten.

Drei Dinge aus den Bildvorlagen wurden bewusst geändert:

* „Endgültige Lösung“ heißt „Endgültiger Kanzler-Konter“, weil die Vorlage nach einem Tarnbegriff der NS-Zeit klingt.
* „BlackRock-Strike“ heißt „Schwarzfels-Schlag“, weil der Name eine geschützte Firmenmarke ist.
* Statt des Drachen-Emblems gibt es ein eigenes Zeichen, weil der Drache im Kreis zu „Mortal Kombat“ gehört.

## Darstellung

* Neun Figuren stammen aus den gelieferten Modellen, sechs (Baerbock, Lindner, Pistorius, Wagenknecht, Gysi, Lauterbach) aus der älteren Erzeugung. Der Stilunterschied ist sichtbar.
* Kleidung wird mit dem Körper verformt. Jackensaum und lange Haare schwingen nach, eine vollständige Stoffsimulation gibt es nicht. Kragen und Revers können bei extremen Posen durchdringen.
* Arme und Hände drücken in einzelnen Bildern schneller Bewegungen rund fünf Zentimeter in Stoff oder Bauch, an der Achselfalte bis zu 7,5. In 0.2.0 waren es bis zu zwölf. Alle Werte stehen in [ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md).
* Füße gleiten in schnellen Angriffen, beim Rennen und in Stürzen um bis zu siebeneinhalb Zentimeter je Bild. Im Stehen und Gehen stehen sie fest.
* Kontert man einen Hammer oder Schläger, greift die Hand nicht danach. Der Konter zählt trotzdem.
* Der Kampf läuft auf einer Linie. Seitwärts geht es nur mit dem Ausweichschritt.
* Brillen, Haare und Schmuck der neun neuen Figuren sind Teil des Netzes und bewegen sich nicht einzeln.
* Haare der sechs älteren Figuren sind Flächen mit Transparenz; bei sehr nahen Kameras fallen einzelne Kanten auf.
* Ein Wechsel der Grafikstufe wirkt bei Schatten, Spiegelungen und Texturen erst im nächsten Kampf.

## Ton

* Musik, Effekte und Rufe werden im Browser erzeugt. Während eines Kampfes liegen rund 72 MB Ton im Arbeitsspeicher. Auf älteren iPhones kann das knapp werden.
* Der Stummschalter am iPhone schaltet vermutlich auch das Spiel stumm.

## Geräte

* Nicht auf echten Geräten geprüft (siehe [TESTING.md](TESTING.md)).
* iPhones erlauben Webseiten keinen Vollbildmodus. Abhilfe: zum Startbildschirm hinzufügen.
* Das Querformat lässt sich nur unter Android erzwingen. Im Hochformat ist das Spiel spielbar, aber eng.

## Entwicklung

* `npm audit` meldet mittelschwere Hinweise in Abhängigkeiten der PWA-Werkzeuge (Workbox). Sie betreffen nur den Build, nicht das ausgelieferte Spiel.
* Kein Online-Modus.
