# Bekannte Einschränkungen

## Rechtliches – vor einer öffentlichen Verbreitung klären

Das Projekt zeigt erkennbare lebende Personen in einer erfundenen, satirischen Handlung. Das ist hier dokumentiert, aber **nicht anwaltlich geprüft**. Offen sind insbesondere:

1. **Persönlichkeitsrecht und Recht am eigenen Bild** (Art. 1 und 2 GG, §§ 22, 23 KUG). Satire über Personen der Zeitgeschichte ist weit geschützt, aber nicht grenzenlos. Eine Kampfspiel-Darstellung und erst recht eine kommerzielle Nutzung können anders bewertet werden als eine Karikatur.
2. **Namensrecht** (§ 12 BGB) bei Nutzung echter Namen als Produktmerkmal.
3. **Marken.** „Political Kombat“ lehnt sich im Klang an „Mortal Kombat“ an, eine Marke von Warner Bros. Vor einer Veröffentlichung unter diesem Namen, vor allem in App-Stores, sollte eine Markenprüfung stattfinden oder ein eigener Name gewählt werden. Schriftzug, Symbol und Gestaltung sind eigenständig.
4. **Hoheitszeichen.** Bundesadler und Sternenkreis wurden bewusst nicht übernommen. Im Plenarsaal hängt ein eigener, müder Vogel, der Sternenkreis eines Spezialangriffs ist verändert. Die Flaggen der Bundesrepublik und der EU sind als Dekoration zu sehen.
5. **Altersfreigabe.** Gewalt ist Slapstick ohne Blut. Für App-Stores und kommerzielle Angebote ist dennoch eine Einstufung nötig (IARC, USK).
6. **Impressum und Datenschutzerklärung** fehlen und sind für ein öffentliches Angebot in Deutschland meist Pflicht. Das Spiel überträgt selbst keine Daten; der Hosting-Anbieter protokolliert Zugriffe.

Vorbereitete Ausweichlösung: Fantasienamen sind ein Schalter in den Einstellungen, Modelle und Porträts sind je Figur austauschbar (siehe [CHARACTER_SYSTEM.md](CHARACTER_SYSTEM.md)).

Drei Dinge aus den Bildvorlagen wurden bewusst geändert:

* „Endgültige Lösung“ heißt „Endgültiger Kanzler-Konter“, weil die Vorlage nach einem Tarnbegriff der NS-Zeit klingt.
* „BlackRock-Strike“ heißt „Schwarzfels-Schlag“, weil der Name eine geschützte Firmenmarke ist.
* Statt des Drachen-Emblems gibt es ein eigenes Zeichen, weil der Drache im Kreis zu „Mortal Kombat“ gehört.

## Darstellung

* Die Figuren sind stilisiert, nicht fotorealistisch. Kleidung wird mit dem Körper verformt und nicht als Stoff simuliert, daher können Kragen und Sakko bei extremen Posen durchdringen.
* Haare sind Flächen mit Transparenz; bei sehr nahen Kameras fallen einzelne Kanten auf.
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
