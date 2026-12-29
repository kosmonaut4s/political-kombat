# Bekannte Einschränkungen

## Rechtliches – vor einer öffentlichen Verbreitung klären

Das Projekt zeigt erkennbare lebende Personen in einer erfundenen, satirischen Handlung. Das ist hier dokumentiert, aber **nicht anwaltlich geprüft**. Offen sind insbesondere:

1. **Persönlichkeitsrecht und Recht am eigenen Bild** (Art. 1 und 2 GG, §§ 22, 23 KUG). Satire über Personen der Zeitgeschichte ist weit geschützt, aber nicht grenzenlos. Eine Kampfspiel-Darstellung und erst recht eine kommerzielle Nutzung können anders bewertet werden als eine Karikatur.
2. **Namensrecht** (§ 12 BGB) bei Nutzung echter Namen als Produktmerkmal.
3. **Drei Personen aus dem Ausland.** Für Donald Trump, Wladimir Putin und Wolodymyr Selenskyj kann zusätzlich ausländisches Recht gelten, in den USA etwa das „Right of Publicity“ der Bundesstaaten. Satire ist dort weitgehend geschützt, ein verkauftes Produkt mit echtem Namen und Gesicht kann anders beurteilt werden. Amtierende Staatsoberhäupter können außerdem gegen Beleidigungen vorgehen (§ 185 StGB); den eigenen Straftatbestand dafür (§ 103 StGB) gibt es seit 2018 nicht mehr.
4. **Herkunft der fünfzehn gelieferten 3D-Modelle.** Der Projektinhaber hat sie nach eigener Angabe (27. Dezember 2026) selbst mit KI-Unterstützung erstellt. Welches Werkzeug es war und was dessen Bedingungen erlauben, ist nicht dokumentiert. Dasselbe gilt für Logo, App-Symbol, die Vorlage der Menüleiste und den Einschlagklang beim Druck auf „Fight“ (siehe [ASSET_REGISTER.md](ASSET_REGISTER.md)). Die Testfassung ist seit dem 24. Dezember 2026 öffentlich erreichbar. Bis das geklärt ist, sollte der Link nur im kleinen Kreis bleiben.
5. **Marken.** „Political Kombat“ lehnt sich im Klang an „Mortal Kombat“ an, eine Marke von Warner Bros. Vor einer Veröffentlichung unter diesem Namen, vor allem in App-Stores, sollte eine Markenprüfung stattfinden oder ein eigener Name gewählt werden. Schriftzug, Symbol und Gestaltung sind eigenständig.
6. **Hoheitszeichen.** Bundesadler und Sternenkreis wurden bewusst nicht übernommen. Im Plenarsaal hängt ein eigener, müder Vogel, der Sternenkreis eines Spezialangriffs ist verändert. Die Flaggen der Bundesrepublik und der EU sind als Dekoration zu sehen.
7. **Altersfreigabe.** Gewalt ist Slapstick ohne Blut. Für App-Stores und kommerzielle Angebote ist dennoch eine Einstufung nötig (IARC, USK).
8. **Impressum und Datenschutz.** Das Impressum nennt seit dem 29. Dezember 2026 Name, Anschrift und E-Mail des Projektinhabers ([DEPLOYMENT.md](DEPLOYMENT.md)). Der Datenschutztext beschreibt, was wirklich übertragen und gespeichert wird, ist aber nicht anwaltlich geprüft. Die Zählung der Besucher legt seit 0.8.3 nichts mehr im Browser ab. Dass sie so ohne Einwilligung auskommt, ist vertretbar, aber nicht gesichert ([LEGAL.md](LEGAL.md)).
9. **Fremde freie Teile.** Die Passanten (Microsoft Rocketbox Avatar Library, MIT) und Haare und Stiefel an drei der Helden, Nyra, Gräfin Nox und Kai 9 (Sammlungen der MakeHuman Community, CC BY), verlangen, dass ihre Urheber genannt werden. Die Texte dazu liegen neben den Dateien und werden mit ausgeliefert (`assets/people/LICENSE.txt`, `assets/heroes/CREDITS.txt`), und die Seite „Hinweise und Quellen“ nennt die Urheber und verlinkt beide Dateien. Ob das genügt, hat kein Jurist geprüft. Nicht belegt ist auch, wie die Hautbilder und Kleidungsteile dieser fremden Modelle entstanden sind (siehe „Offene Punkte“ in [ASSET_REGISTER.md](ASSET_REGISTER.md)).

Vorbereitete Ausweichlösung: Fantasienamen sind ein Schalter in den Einstellungen, Modelle und Porträts sind je Figur austauschbar (siehe [CHARACTER_SYSTEM.md](CHARACTER_SYSTEM.md)). Für alle zwölf deutschen Figuren lassen sich die früheren, frei lizenzierten Körper jederzeit neu erzeugen.

Bewusste Grenzen bei der Darstellung: kein Krieg, keine Kriegswaffen, keine Uniformen, keine erfundenen Zitate, nichts Herabwürdigendes. Im Hauptmenü brennt das Reichstagsgebäude deshalb nicht, und Putin und Selenskyj kämpfen dort nicht gegeneinander. Eine automatische Prüfung verhindert Armhaltungen, die als verbotener Gruß (§ 86a StGB) gelesen werden könnten.

Drei Dinge aus den Bildvorlagen wurden bewusst geändert:

* „Endgültige Lösung“ heißt „Endgültiger Kanzler-Konter“, weil die Vorlage nach einem Tarnbegriff der NS-Zeit klingt.
* „BlackRock-Strike“ heißt „Schwarzfels-Schlag“, weil der Name eine geschützte Firmenmarke ist.
* Statt des Drachen-Emblems gibt es ein eigenes Zeichen, weil der Drache im Kreis zu „Mortal Kombat“ gehört.

## Offene Welt (nach zehn Kapiteln der Story über „Story Mode“ im Hauptmenü, Adresse `#/berlin`; Testfläche unter `#/berlin/test`)

Stand vom Abend des 28. Dezember 2026. Wo eine Zahl steht, stammt sie aus dem Bericht dessen, der das Stück gebaut oder geprüft hat, gemessen auf einem einzigen, schnellen Rechner.

### Welt

* Berlin zu mehreren zeigt, wo die anderen gerade sind, und lässt zwei von ihnen gegeneinander kämpfen. Passanten und Gegner laufen auf jedem Gerät für sich. Den Kampf zweier Spieler sehen nur die beiden, für alle anderen stehen sie still da. Der Sieg bringt nur Credits im eigenen Browser, weil der Server das Ergebnis nicht prüfen kann. Melden oder Ausblenden einzelner Spieler gibt es noch nicht; wer Ruhe will, schaltet auf offline. Mit zwei Browsern auf einem Rechner geprüft, nicht über eine langsame Leitung und nicht mit zwei Handys. Es gibt eine einzige Stadt mit 20 Plätzen; wer die Seite offen lässt, belegt einen davon. Den Ort meldet jedes Gerät selbst, der Server prüft ihn nur auf Form.
* Der Filter für Namen ist eine kurze Liste und lässt sich umgehen. Melden oder Ausblenden einzelner Spieler gibt es noch nicht.
* Credits liegen ungeschützt im Browser und lassen sich dort ändern. Bevor es etwas dafür gibt, gehören sie auf den Server.
* Berlin ist bis zum zehnten Kapitel der Story gesperrt. Die Sperre liest den Spielstand im Browser und ist kein Schutz: Wer den Spielstand ändert, kommt hinein. Die Testfläche ist für alle offen, Admins kommen ohne Story in die Stadt. Für diese Ausnahme genügt im veröffentlichten Spiel eine im Tab gespeicherte Anmeldung, die der Server nicht bestätigt hat; die Cheats gibt es damit nicht.
* Weg in die Stadt: Das zehnte Kapitel wurde in den Prüfungen nicht von Hand gespielt, der Kampf wurde über die Debug-Hilfe beendet. Nicht ausprobiert sind echte Handys, ein echter Controller, Safari, Firefox, ein Bildschirmleser und die beiden Admin-Knöpfe zur Story mit einer vom Server bestätigten Anmeldung.
* „Spielstand löschen“ in den Einstellungen setzt auch die Story auf null und sperrt Berlin damit wieder. Die Filme der Stadt, die schon gesehen wurden, bleiben gesehen.
* Wer Berlin gesperrt vorfindet, lädt den Code der Stadt trotzdem herunter, bevor er zu den Kapiteln geleitet wird.
* Beim ersten Laden der Stadt steht die Seite einige Sekunden still. Der Ladefilm zeigt so lange ein Bild und ruckelt.
* Der Ladefilm bleibt mindestens zwei Sekunden, auch wenn die Stadt schneller bereit wäre. Er kennt nur zwei Schritte, weil die Welt nichts Feineres meldet. Die Zeilen des Erzählers werden gezeigt, nicht gesprochen. Kommt ein Bild nicht an, bleibt das Band schwarz mit Titel, Schritten und Zeile. Bis der Code der Stadt selbst da ist, sieht man noch das Menü mit gedrückter Platte oder eine leere Warteseite, nicht den Film.
* Controller: Auf Wartebildschirmen, die nur den Zurück-Pfeil zeigen, führt nur noch B zurück. Ausprobiert wurde das mit einem nachgebildeten Controller am Ladefilm, nicht an jedem dieser Bildschirme.
* Auf dem hochkant gehaltenen Handy ist der Titel der Kapitelliste rechts abgeschnitten.
* Der Fortschritt der Story liegt nur im Browser: Wer ihn löscht oder das Gerät wechselt, spielt sie noch einmal.
* Innenräume fehlen. Außerhalb der 1,5 × 1,75 km endet die Stadt.
* Jeder Besuch beginnt am Pariser Platz, der Standort wird nicht gespeichert. Die Wege sind lang: Die kürzeste Runde zu allen fünfzehn Gegnern, die ein Prüfer fand, misst rund 4,3 km Luftlinie. An einen Ort springen kann nur der Admin.
* Straßen und Stadtmöbel stammen aus einer Befahrung von 2014. Was danach gebaut wurde, fehlt oder steht anders. Parkwege im Tiergarten sind in den Daten nur zum Teil enthalten.
* Unterführungen, Tunnel, U-Bahn-Eingänge und Treppen im Freien fehlen: Das Gelände hat je Stelle nur eine Höhe.
* Füße passen sich einem Hang nicht an, sie stehen dort zum Teil in der Luft oder im Boden.
* Mit eigenen Augen (Taste V) ist der eigene Körper nicht zu sehen.
* Durch Gegner, Bänke, Poller, Automaten, Müllbehälter und Baustellen geht man hindurch. An den Imbissständen sind Wagen, Neonschild, Deichsel, Aufsteller und Tische fest, nicht aber die Markise mit ihren Streben und die Lichterketten.
* Die Tasten der Welt sind fest und stehen nicht in der Tastenbelegung. Auf Controllern ohne Standardbelegung dreht der rechte Stick die Kamera nicht.
* Wer in eine Grube gerät, die auf allen Seiten steiler als 50 Grad ist, kommt nicht wieder heraus. Auf der Testfläche gibt es keine; die Grube an der Behrenstraße ist zugeschüttet.

### Boden und Häuser

* Der Boden neben den Straßen ist gegenüber der Vermessung geglättet (siehe [ASSET_REGISTER.md](ASSET_REGISTER.md)). Die Höhe des Hotels Adlon und die Höhe der Stelen ohne glaubhaften Messwert sind geschätzt, nicht gemessen.
* Einzelne Hausfronten stehen noch 0,7 bis 1,0 m über oder unter dem Boden davor, vor allem lange Häuser an Straßen, die zu einer Brücke ansteigen, und die Nordseite des Marie-Elisabeth-Lüders-Hauses. Die Ansicht gibt jedem Haus nur eine Bodenhöhe. Der Test dazu lässt bis zu 1,1 m zu und sieht Türen, die näher als etwa 45 m am Wasser liegen, nicht an.
* Zwischen den Stelen des Mahnmals ist das Bild in HIGH fast schwarz.
* Im Hof des Sony Centers haben die Läden Schaufenster, aber keine Schilder.
* Am Potsdamer Platz ziehen helle und farbige Lichtflecken über die Fahrbahn. Vermutet werden die Lichter der Schwebeautos, nachgesehen hat es niemand.
* Hinter den Pfeilern des Sowjetischen Ehrenmals stieg in einem Bild des Abends ein orangefarbener Lichtstrahl auf. Welche Ebene ihn zeichnet, ist nicht geklärt.
* Am Reichstag liegt das Lichterfest nur auf Vorhalle, Giebel und Türmen, nicht auf der Hauptwand.

### Passanten und Straßenleben

* Passanten überqueren keine Straße, jeder bleibt auf seiner Insel aus Gehweg. Auch das Publikum eines Straßenkampfs steht nicht auf der Fahrbahn: Neben einem Bordstein ist der Halbkreis abgeschnitten.
* In LOW sind höchstens zwölf Passanten unterwegs, in MEDIUM 24, in HIGH 44 und in ULTRA 60. Mancher Blick bleibt deshalb leer: Ihr Erbauer sah in HIGH auf dem Rasen vor dem Reichstag und in LOW am Potsdamer Platz niemanden.
* Mit eigenen Augen (Taste V) können neue Passanten ab 70 m Entfernung im Blickfeld erscheinen.
* Tauben fliegen nur vor der Spielfigur auf, nicht vor Autos und nicht vor einem Straßenkampf. Tauben und Lieferroboter weichen Passanten nicht aus.
* Am Haar der Passanten zeigen sich in HIGH aus zweieinhalb Metern dünne helle Linien an den Rändern und einzelne Lücken zwischen den Strähnen. Die Ursache ist nicht belegt.
* Kleinigkeiten an den Modellen: Der Helm des Bauarbeiters ist einfarbig gelb, eine Frau hat aus nächster Nähe ein winziges schwarzes Dreieck im Haar, beim Trinken wird der Becher nur gehalten, und Frauen telefonieren mit der Bewegung der Männer.
* An den Ständen kreuzt die Lichterkette von vorn die Zeile unter dem Neonschild. Am Dönerstand am Potsdamer Platz sinken die Tischfüße bis zu 14 cm in den Boden.

### Straßenkampf

* Ein Straßenkampf braucht ebenen, freien Boden. In engen Gassen und am Hang heißt es deshalb: „Hier ist kein Platz für einen Kampf. Ein paar Schritte weiter geht es.“
* Bänke und Poller meidet die Platzsuche, wo es geht, schließt sie aber nicht aus. Sie können im Bild eines Kampfes stehen.
* Auf hochkant gehaltenen Handys sieht die Kampfkamera an engen Stellen bis zu 93 Grad weit, mit „Kamera weit“ bis zu 107. Beide Figuren bleiben gleich groß, die Umgebung wirkt gedehnt. Beim Schlusswort steht der Verlierer dort am linken Bildrand.
* Im Querformat eines Handys verdeckt die Karte der Herausforderung beide Figuren.
* Die Lichtringe am Boden gehen im Kampf von der Mitte zwischen beiden aus, nicht von den Füßen.
* Geschosse und Requisiten eines Kampfes fehlen im einfachen Spiegelbild der Straße und bekommen kein Straßenlicht.
* Wer auf dem Pariser Platz gewinnt und nach Süden schaut, hat das Feuerwerk zum Sieg im Rücken: Zum Mahnmal hin steigt nichts auf.
* Die Spielstärke der eigenen Figur mit allen Kombos wurde nicht gemessen. Vorher hatte sie drei Kombos, in der Story ist sie also stärker als bisher.
* Bis zum späten Abend des 28. Dezember wurde der Boden im Umkreis von rund 14 m um die Figur nach einem Straßenkampf für ein bis zwei Sekunden schwarz. Ein Prüfer sah es nach zwei ganzen Straßenkämpfen, am Rechner und im nachgebildeten Handy hochkant; ein Erbauer sah den nahen Boden am Pariser Platz zweimal schwarz werden und bleiben, als er die Figur per Skript in kleinen Sprüngen versetzte. Als Ursache nennt der Prüfer die Lichtringe unter den Schritten (`StreetsSteps.ts`, `StreetsShader.ts`): Hielt die Welt mitten im Lauf an, bekam ein gemerkter Schritt keinen gültigen Ort. Seine Korrektur steht jetzt im Code. Er hat sie vorher nur im eigenen Browser ausprobiert; nach dem Einbau hat niemand nachgesehen.

### Helden

* Die Helden gibt es nur als eigene Figur in Berlin und in der Story. In der Figurenauswahl der anderen Modi stehen sie nicht.
* Balduin Bär: Sein Erbauer hat ihn im Studio und beim Gehen und Rennen in Berlin angesehen. Nicht ausprobiert sind ein echter Kampf, seine Spezialangriffe, ein Film mit ihm, der Blick mit eigenen Augen, niedrigere Grafikstufen und Handys. Hebt er den linken Arm, rutscht die Schulterplatte hinter die Schulter. Die Hände wirken noch recht menschlich. Die Fellbüschel haben keine gröberen Stufen für die Ferne und kosten in jeder Entfernung gleich viel.
* Die Auswahl mit zwölf Karten (elf Helden und die eigene Figur, 29.12.2026) wurde im laufenden Spiel mit den echten Modellen in Chrome angesehen: der Dialog in Berlin bei 1366 × 768, 1920 × 1080 und 1024 × 576 und auf nachgebildeten Handys hochkant (390 × 844) und quer (844 × 390), der Story-Editor bei 1366 × 768, 1920 × 1080 und hochkant, mit Maus, Tastatur, nachgebildetem Touch und simuliertem Controller. Auf Englisch nur der Dialog bei 1366 × 768 und der Editor hochkant. Nicht angesehen sind ein echtes Handy, ein echter Controller, Firefox und Safari. Für mehr als zwölf Karten ist sie nicht eingerichtet.
* Im Story-Editor steht der Text zum gewählten Helden unter den drei Kartenreihen. Auf einem hochkant gehaltenen Handy sieht man ihn erst nach einem Wisch nach unten im Feld; bei 1366 × 768 sind Name, Spruch, Beschreibung und Kampfstil gleich zu sehen, Angriffe und Werte erst nach dem Rollen, und das geht mit einem Controller nicht.
* Pfeiltasten und Steuerkreuz springen in der Auswahl zum nächstgelegenen Bedienelement: „links“ von der ersten Karte einer Reihe führt zum Zurück-Knopf, „rechts“ von der letzten im Story-Editor in die Leiste darüber. Im Dialog wählt schon der Fokus, deshalb wählt „hoch“ vom Knopf „Das bin ich“ die Karte, die ihm am nächsten liegt. Das war schon mit sieben Karten so.
* Viktoria: Ihr Erbauer hat sie in Berlin in HIGH an Standbildern vom Stehen, Gehen und Rennen angesehen. Nicht ausprobiert sind beide Arme ganz erhoben, ein Sprung, ein echter Kampf, ein Film, niedrigere Grafikstufen, Handys und die gröberen Stufen aus der Ferne. In Berlin wirken Rüstung und Haar eher wie braune Bronze als wie Gold. Aus der Nähe ist der Haaransatz eine harte Zackenlinie, die Schwungfedern schneiden leicht ineinander und unterbrechen dort die Lichtlinien der Flügel, und vorn am kurzen Rock liegen kleine dunkle Flecken. Ihr Bild in der Auswahl ist älter als das letzte Modell.
* Gräfin Nox: Ihr Erbauer hat sie nur an Standbildern angesehen, in Berlin und in einzelnen Kampfhaltungen. Nicht gesehen sind sie in Bewegung, also auch das Schwingen des Mantels, ein echter Kampf, ein Film, die Story, die Auswahl, niedrigere Grafikstufen und Handys. Beim schnellen Rennen und in der Hocke kommt der hintere Unterschenkel durch den Mantel, im Liegen stehen dessen vordere Ecken steif in die Luft.
* Zu Nyra, Ignaz Glut und Kai 9 lag am 28. Dezember bis 23:44 Uhr noch kein Bericht ihrer Erbauer vor. Die Modelle liegen im Spiel. An den Porträts fielen auf: bei Nyra ein gezackter Bruch in der Jacke unter dem rechten Arm und eine Haarsträhne, die durch die Jacke geht, bei Gräfin Nox spitze Zacken an den Spitzenmanschetten.
* Wer einen Helden wählt, bekommt als Stil wieder „Alle Kombos“, weil ein anderer Stil die Angriffe des Helden ersetzen würde.
* Die Karte „Eigene Figur“ zeigt einen grauen Umriss, bis der Story-Editor einmal geöffnet wurde. Auf einem hochkant gehaltenen Handy schneidet ihr Bild die Stirn ab.
* Acht Spezialangriffe der Helden zeigen vor dem Treffer keinen Effekt, nicht einmal die Luftspur eines gewöhnlichen Schlags.
* Ignaz Glut kann am Bildrand verschwinden, während Hörner oder Schweif noch zu sehen sein müssten: Die Kugel, die über die Sichtbarkeit entscheidet, ist kleiner als er. Im Spiel gesehen hat das niemand.
* Die Helden werden für das Spielen ohne Netz nicht zwischengespeichert.

### Karten, Filme und Cheats

* Auf der großen Karte lassen sich die Gesichter der Gegner nicht antippen, eine Karte mit Text haben nur die Orte. Auf einem hochkant gehaltenen Handy kann die Legende den Namen eines Orts am unteren Rand verdecken, bis die Karte verschoben wird.
* Filme in der Stadt: Die Kamera weicht Wänden aus, aber nicht Masten und Stadtmöbeln. Bei Putin steht aus einer Richtung ein bis zwei Sekunden lang ein Mast vor ihm. Die Schlussfilme von Scholz, Baerbock, Merz, Habeck und Lindner gleichen einander, weil sie nichts mitbringen.
* In den Filmen der Spielmodi zeigt die Kopfzeile auf hochkant gehaltenen Handys nur den Modus, nicht den Titel der Szene.
* Admin-Cheats: Beim Fliegen durch Häuser rückt die Kamera an den Kopf und sieht durch Wände. Mit zehnfachem Tempo kommt man zu Fuß durch sehr dünne Dinge. Eine eigene Flughaltung gibt es nicht. Auf dem Zeltdach des Sony Centers steht man auf der alten vermessenen Form statt auf den gezeichneten Segeln. Spielen zwei Personen, wirken Cheats und Vorführungen nur für die erste.
* Zwei Kombos (LP, LK, LP, HP und HP, LK, HP) treffen nur am Rand der Bühne vollständig. Die Vorführung schiebt den Gegner deshalb erst dorthin; bewegt er sich oder schlägt er zurück, kann sie misslingen.

### Ruhige Darstellung

* „Ruhige Darstellung“ erreicht in der Stadt nicht alles: Die holografischen Schilder flackern weiter, Laser und Suchscheinwerfer bewegen sich wie sonst, Plakate behalten ein schwaches Flackern, Tauben fliegen in gewohntem Tempo auf, und an den Fenstern laufen Tropfen. Angesehen wurde die ruhige Fassung nur an Standbildern.

### Grafikstufen und Leistung

* In LOW fehlen Einzelheiten: Automaten, Baustellen, Lichtkegel der Autos, die Lichtsäule über dem Bären, Rauch und Lichtschein des Feuerwerks. Das Lichterfest zeigt dort drei der sechs Bilder. Ringe von Tropfen in den Pfützen und das Wasser am Bordstein gibt es nur in HIGH und ULTRA.
* Echte Spiegelungen in den Fenstern gibt es nur in HIGH und ULTRA. Schaufenster sind auch in MEDIUM schlicht, und in MEDIUM spiegeln die Pfützen das Feuerwerk nicht.
* In den Fensterspiegelungen fehlen Bäume, Autos, Passanten, Feuerwerk, Drohnen, der Reichstag und die Bilder der Lichtwände. Das Brandenburger Tor ist darin immer derselbe warme Schein.
* Das Licht eines Feuerwerks wirft keinen Schatten: Ein Schlag hinter einem Haus hellt auch Wände auf, die dunkel bleiben müssten.
* Autos berühren sich an Kreuzungen gelegentlich und warten dort bis zu drei Minuten. In einigen engen Nebenstraßen fahren keine.
* Beim ersten Besuch steht die Seite still, während die Stadt ihr erstes Bild aufbaut: auf dem Rechner des Prüfers 3,6 bis 5,4 Sekunden. Ein Wechsel der Grafikstufe hielt das Spiel beim ersten Mal 2 bis 3 Sekunden an, gemessen vor einer Korrektur an den Lichtern der Stadt und danach nicht mehr; mit der Einstellung AUTO kann das mitten im Spaziergang geschehen.
* Beim Nachladen dicht bebauter Teilstücke kann auf langsamen Geräten ein Bild ausfallen.
* In der Konsole des Browsers erscheint gelegentlich 12 bis 36 Mal hintereinander die Warnung „glGetProgramiv: Program object expected“. Im Bild war davon nichts zu sehen, die Ursache ist nicht gefunden.

### Nicht geprüft

* Geprüft wurde die offene Welt bisher nur auf einem einzigen Rechner in Chrome, nicht auf echten Handys, nicht mit echten Controllern, nicht in Safari und nicht in Firefox. Handy und Controller wurden im Browser nachgebildet.
* Vieles vom Abend des 28. Dezember wurde nur in HIGH angesehen. Das Lichterfest hat kein Bild in MEDIUM und ULTRA, Bodenlicht und Fensterspiegelungen wurden in LOW und MEDIUM vor den letzten Änderungen angesehen. Die Passanten hat ihr Erbauer in LOW, MEDIUM und HIGH angesehen, in ULTRA nicht.
* Nur an Standbildern beurteilt, nicht in Bewegung: die Fensterspiegelungen beim Vorbeigehen, die Übergänge des Lichterfests, der Rasen am Reichstag und die Bewegungsschleifen der Passanten beim Tanzen, Jubeln, Klatschen und Reden.
* Nur im Logiktest, nicht im Browser gesehen: das Ausweichen und Stolpern der Passanten, der Bogen der Lieferroboter um die Spielfigur und die Wandsicherung der Filmkamera.
* Schatten: Gemeldet war, dass Schatten beim Gehen flackern. Die Schattenkarte des Mondlichts folgte der Spielfigur in Schritten von zwei Metern, jetzt folgt sie in ganzen Punkten ihrer Karte. Belegt ist die Besserung nicht wie verlangt: Es gibt einen Lauf nach der Änderung an einem Stand in HIGH, kein Vorher und Nachher und nichts in MEDIUM. LOW hat keine Schattenkarte, dort liegt nur ein dunkler Fleck unter jedem Stand. Dunkle Streifen unter dem Tresen, die ein Handyfoto zeigte, ließen sich nicht mehr nachstellen; ihre Ursache ist eine Vermutung.
* Imbissstände: Ihr Erbauer ist im Browser in drei der acht Stände hineingelaufen, die anderen fünf sind nur im Logiktest geprüft. Nicht angesehen sind die Kamera um einen Stand, ein Straßenkampf direkt daneben und LOW und MEDIUM.
* Drohnen über der Stadt: Sie stehen im Code, ein Bericht dazu lag am späten Abend des 28. Dezember nicht vor.
* Nicht geprüft ist, ob das Punktraster, mit dem Autos nahe dem Holocaust-Mahnmal ausgeblendet werden, wie gewollt aussieht.
* Nicht ausprobiert: das Feuerwerk nach einem wirklich gewonnenen Straßenkampf (im Code steht der Aufruf), das Publikum bei einem Film in der Stadt, das Finale nach fünfzehn echten Siegen (nur mit vorbereitetem Spielstand) und ein langer Aufenthalt in der Stadt. Markisen unter Schriftbändern werden jetzt weggelassen; das ist nur im Code geändert und auf keinem Bild nachgesehen.

## Darstellung

* Hände am eigenen Körper sind für jede Figur in den Haltungen angepasst, die sie im Spiel zeigt. In Ruhe bleibt zwischen Finger und Stoff höchstens 3,6 mm Luft, und keine Hand drückt tiefer als 2,9 mm ein. Beim Atmen und bei Gewichtswechseln sind es bis zu 8 und 7 mm. Eine Ausnahme: Hält Weidel, nach rechts schauend, ihr Handgelenk, liegt eine Fingerkuppe zeitweise gut 1 cm hinter der offenen Jackenkante.
* Auf dem Weg in eine Ruhehaltung kommt eine Hand dem anderen Arm für einzelne Bilder bis zu 5 cm zu nahe, am ehesten bei Lindner, Söder und Putin.
* Knickt Lindners linke Hand weit nach hinten, verschwindet das Gehäuse seiner Armbanduhr unter dem Handrücken. Das betrifft wenige Bilder in Würfen und Kontern.
* Bei einigen Figuren sieht man aus der Nähe noch feine Linien an der Achselnaht, am deutlichsten bei Gysi.
* Sind Hände im Bild kleiner als etwa 60 Bildpunkte, zeigen sich an den Fingerspitzen einzelne dunkle Bildpunkte.
* Ob Schultern, Ärmel und Hände in jeder Bewegung gut aussehen, wurde an Bildern entschieden, nicht gemessen. Die Bewegungsprüfung misst nur, ob etwas ineinandersteckt, springt oder rutscht.
* Lindners Vorlage war ein grobes Modell ohne Farben. Haut, Haar und Anzug sind selbst gemalt und wirken aus der Nähe glatter als bei den anderen.
* Bei verschränkten Armen bleibt unter der linken Schulter ein Absatz, weil der Oberarm weit nach innen geht.
* In Selenskyjs Kampfhaltung bleibt es unter der linken Achsel dunkel, weil dort Luft zwischen Arm und Körper ist und kein Licht hineinfällt. Der Schatten seines Ärmels hat auf dem Bauch eine gezackte Kante.
* Aus nächster Nähe bleiben am Hals kleine Reste: bei Lindner eine ausgefranste Kante zwischen Hals und rechtem Kragen und in der Kampfhaltung ein kleiner weißer Punkt hinter dem linken, bei Söder ein winziger heller Punkt auf dem linken Revers, bei Baerbock rechts eine leicht unebene Kante am Ausschnitt, bei Gysi ein blasser Strich unter dem Kinn. Gysis Augäpfel sind in der Lidöffnung noch etwas uneben. Merz’ Brille ist an den Bügeln rau, so wie in der Vorlage.
* Kleidung wird mit dem Körper verformt. Jackensaum und lange Haare schwingen nach, eine vollständige Stoffsimulation gibt es nicht. Kragen und Revers können bei extremen Posen durchdringen.
* Arme und Hände drücken auch in einzelnen Bildern schneller Bewegungen bis zu fünf Zentimeter in Stoff oder Bauch, an der Achselfalte bis zu gut 8. Schläge und Tritte dringen im Augenblick des Treffers bis zu 12 cm in den Gegner ein, Spezialangriffe bis zu 16 cm, Würfe bis zu 28 cm auf der abgewandten Seite. Alle Werte stehen in [TESTING.md](TESTING.md).
* Füße gleiten in schnellen Angriffen, beim Rennen und in Stürzen um bis zu 8 Zentimeter je Bild. Im Stehen bewegen sie sich höchstens 4 mm, beim Gehen rutschen nur die Zehen beim Abdrücken bis zu 1,2 cm.
* In einzelnen Angriffen und Stürzen springt ein Arm oder Bein noch für ein Bild hin und zurück, höchstens um 8,2 cm (Wagenknechts Unterschenkel beim Feger) und um 8,1 cm (Selenskyjs Unterarm im Sturz).
* Wer gefegt wird, duckt sich manchmal erst mit gesenktem Kopf, bevor er fällt, in 2 von 20 gemessenen Fällen.
* Beim Konter gegen den Golfschläger springt dessen Kopf in etwa zwei Bildern von der Hüfte zur erhobenen Hand, und die Leuchtspur zeichnet den Knick nach.
* Wer aus dem Gehen oder Rennen anhält, sinkt mit der Hüfte noch um bis zu 3,8 cm, am meisten Gysi. Bei Lindner rutscht nach kurzem Gehen ein Fuß für ein Bild um bis zu 5 cm. Wer nach wenigen Schritten anhält, sofort umkehrt oder gleich in die Deckung geht, bei dem springt ein Körperteil für ein Bild um 8 bis 11 cm; gemessen bei Lindner, Weidel, Merz und Scholz.
* Wird jemand mitten im Laufen hochgeschleudert, springt ein Fuß noch in 4 von 660 gemessenen Fällen für ein Bild um mehr als 30 cm.
* Läuft jemand unter einem springenden Gegner hindurch und der landet auf ihm, springt beim Umdrehen ein Fuß für ein Bild um bis zu 64 cm oder gleitet um bis zu 12 cm. Die Körper überschneiden sich dabei kurz um bis zu 16 cm.
* Taucht jemand aus kürzester Entfernung unter einem Schlag hindurch, der schon läuft, streift er den Gegner und dringt für ein Bild bis zu 17 cm ein.
* Wer mit einem Hammer zuschlägt und dabei sehr dicht steht, wird bis zu 14 cm weiter hinten gezeichnet, als die Simulation rechnet, und fasst den Stiel bis zu 14 cm näher am Kopf. Sonst träfe der Stiel statt des Kopfes.
* Wird ein Tritt gefangen, liegt die Hand außen am Schuh. Steht der Fänger rechts, rutscht sie in den letzten ein bis zwei Bildern vor dem Loslassen 2 bis 5 cm hinein. Beim Loslassen dringt das Bein für ein Bild noch bis zu 13 cm in den Fänger ein. Ein Test misst das für stehende Tritte, für geduckte und für Sprungtritte nicht.
* Der Kampf läuft auf einer Linie. Zur Seite geht es nur mit dem Ausweichschritt (Ausweichen + hoch oder runter), und auch der ändert nur das Bild, nicht die Linie der Simulation. Freies Umkreisen wie in Tekken gibt es nicht.
* Brillen und Schmuck bewegen sich nicht einzeln, Haare nur, wo sie lang sind.
* Endet ein Kampf unentschieden, gibt es kein Finale, sondern nur eine kurze Pause vor dem Ergebnis.
* Die Story-Szenen sind für das Querformat gebaut. Im Hochformat rückt die Kamera nach. Fährt sie los, kann jemand bis zu 0,3 Sekunden aus dem Bild sein, auf Tablets bis zu 0,4. Das gilt für alle, die im Querformat deutlich zu sehen sind. Wer dort nur am Rand steht, kann im Hochformat bis zu 1,5 Sekunden fehlen.
* Überschriften und Knöpfe nehmen die schmale Schrift des Rechners, wenn es eine gibt: Arial Narrow auf Macs und mit Office, Bahnschrift unter Windows. Das Spiel misst beim Start, wie breit sie ist, und richtet Namen und Ansagen danach. Geprüft ist das mit einer Schrift so breit wie Arial Narrow und mit 4 % Zugabe. Bahnschrift selbst lag nicht vor. In sehr kleinen Fenstern, etwa 800 × 500 Punkte, werden lange erfundene Namen in der Auswahl getrennt oder gekürzt.
* Ist ein quer gehaltenes Handy keine 320 Punkte hoch, zeigt die Auswahl die Werte der Figur nur über der Liste der Techniken. Mit einer Schriftgröße von 200 % im Browser ist auf 568 × 320 Punkten die oberste Reihe der Figuren angeschnitten, und die Knöpfe für die Stärke des Computers sind halb verdeckt; auf 320 Punkten Breite bricht „Weiter zum Ort“ um.
* Senkt die Automatik die Grafikstufe von selbst, wirkt das bei Schatten, Spiegelungen und Texturen erst im nächsten Kampf. Eine Stufe, die man in der Pause wählt, gilt sofort. Bricht ihr Laden ab, bleiben Bilder, die schon da waren, bis zum Neuladen der Seite im Speicher, gemessen bis zu 79 MB.
* Nimmt der Browser der Seite die Grafikkarte weg, kommt das Bild von selbst zurück, und der Kampf geht dort weiter, wo er war. Geprüft ist das mit der Funktion, mit der Browser diesen Fall nachstellen, nicht auf einem Handy. Jeder solche Verlust belegt rund 1 MB Arbeitsspeicher, bis die Seite neu geladen wird.

## Eigene Figur der Story

* Sie ist einfacher gebaut als die fünfzehn anderen: eigene, gröbere Hände statt des gemeinsamen fein modellierten Paars, und keine Haltung, in der die Hände am eigenen Körper anliegen.
* Die Frisur „Afro“ ist seit 0.8.0 nicht mehr wählbar, weil ihr Modell voller Löcher war. Wer sie gewählt hatte, bekommt die kurze Frisur.

## Online

* Nur private Räume für zwei Personen mit Code, ohne Konten. Keine Suche nach Unbekannten, keine Rangliste, kein Zuschauen, kein Wiederverbinden nach einem Abbruch.
* Der Server rechnet den Kampf nicht nach. Ein verändertes Programm kann den eigenen Kampf verderben; beide Seiten sehen dann, dass die Stände auseinanderlaufen.
* Bei 200 ms Verzögerung je Richtung werden höchstens 21 von rund 280 Treffern und Blocks kurz gezeigt und wieder zurückgenommen, bei 40 ms höchstens zwei. Verloren geht keiner, und ein K. o. wird nie falsch gemeldet.
* Der Server geht nur von selbst online, wenn bei GitHub ein Schlüssel dafür hinterlegt ist ([DEPLOYMENT.md](DEPLOYMENT.md)). Solange er fehlt, läuft die Fassung weiter, die zuletzt von Hand ausgeliefert wurde. Bis Server 0.3.2 läuft, gibt es in der Statistik nur Besuche, keine Besucher.

## Ton

* Während eines Kampfes liegen je nach Arena 73 bis 81 MB Ton im Arbeitsspeicher, der größte Teil davon Musik (nachgerechnet; bis 0.8.4 waren es 87 bis 100 MB). Auf älteren iPhones kann das knapp werden.
* Beim ersten Besuch lädt zuerst, was zu sehen ist. Über eine langsame Verbindung setzt die Menümusik deshalb später ein, und einzelne Instrumente kommen erst nach. Bei 5 Mbit/s dauert es vom Öffnen der Seite bis zum lebendigen Menü knapp 19 Sekunden, bei 40 Mbit/s gut 5.
* Der Stummschalter am iPhone schaltet vermutlich auch das Spiel stumm.
* Ansagen und Erzähler der Story sprechen, wenn eingeschaltet, mit der Stimme des Geräts. Fehlt dort eine deutsche Stimme, bleibt der Erzähler stumm und es gibt nur Untertitel. Auf einem echten Gerät gehört wurde das noch nicht.
* Schritte kennen nur drei Böden: Stein, nassen Stein und Hallenboden. Der rote Teppich am Kanzleramt hat keinen eigenen Klang; er liegt aber 6,5 m hinter der Linie, auf der gekämpft wird.
* Den Klang der Stadt in Berlin hat noch niemand gehört. Pegel, Übergänge und die Stille an den Gedenkorten hat sein Erbauer gemessen, nicht abgehört. Nicht in einer Mischung gemessen sind Spree, Neon und Lichtwände, Stand, Bahnhof, Sirene, Rotor und Tauben. Vorbeifahrende Schwebeautos wurden nur mit einem ausgedachten Auto getestet. Die Nähte der Schleifen sind nach dem Umwandeln in MP3 nicht noch einmal gemessen.
* Die Geräusche der Stadt sind im Rechner erzeugt, keine Aufnahmen. Wo die drei Bahnhöfe zu hören sind, ist nach der Karte geschätzt.

## Geräte

* Nicht auf echten Geräten geprüft (siehe [TESTING.md](TESTING.md)). Das gilt auch für das behobene Ruckeln im Menü: nachgewiesen ist es auf einem Rechner ohne Grafikkarte mit gedrosseltem Prozessor. Wie viele Bildpunkte die Grafik eines bestimmten Handys schafft, lässt sich so nicht messen.
* iPhones erlauben Webseiten keinen Vollbildmodus. Abhilfe: zum Startbildschirm hinzufügen.
* Das Querformat lässt sich nur unter Android erzwingen. Im Hochformat ist das Spiel spielbar, aber eng.
* Ist im Browser eine Schriftgröße von 200 % eingestellt, findet der eingeklappte Knopf „Training einstellen“ auf sehr kleinen, quer gehaltenen Handys keinen freien Platz und liegt auf den Angriffstasten. Geöffnet verdeckt die Leiste auf niedrigen Handys Namen und Energiebalken, bis man sie einklappt.
* Wer Touch-Knöpfe bis 0.8.1 auf einem hochkant gehaltenen Handy links neben das Steuerkreuz gelegt hat, muss sie einmal neu hinziehen. Von selbst geht das nicht: Die alten Fassungen haben nicht gespeichert, wie das Handy gehalten wurde.
* Auf Handys sind einige Knöpfe niedriger als 40 Punkte: in der Auswahl „Aufstellen“, „Zurück“ und „Zufall“ 38, „Techniken“ 32, im Training „Training einstellen“ 33 und die Kacheln der Figuren auf den kleinsten Handys 28 bis 35.

## Entwicklung

* Wer das Spiel vor dem 27. Dezember 2026 installiert hat, behält die alte Fassung, weil sich die Adresse geändert hat (siehe [DEPLOYMENT.md](DEPLOYMENT.md)).
