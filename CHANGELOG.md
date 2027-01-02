# Änderungen

## 0.21.0 – 2. Januar 2027

* **Raketenflug zwischen PixelMine und Berlin (Prototyp):** Am Spreebogen steht ein Raumhafen mit Startturm. Die Rakete entsteht Teil für Teil aus der Stadt. Dazu Raumanzug, Helm und Sauerstoff aus der Stadt. Was fehlt, steht als Hologramm auf dem Turm. Start und Landung sind Filme in der Stadt, dazwischen liegt ein Flug, auf dem die Würfelrakete zur echten wird und umgekehrt (`src/world/view/FlightView.ts`). Zwischen den Spielen reist nur, wer fliegt: Gegenstände und Credits bleiben, wo sie sind. Andere Spieler sehen Raketenbau und Raumanzug noch nicht
* **Rakete, Raumanzug und Flug neu gebaut:** Die Rakete ist eigenes Modell mit gemalter Haut aus freien Oberflächenscans: drei Etagen beleuchteter Büros, laufende Leuchtschrift in der Sprache des Spielers, vier Hilfsraketen in erfundenen Parteifarben, Glaskuppel. Der Raumanzug leuchtet und trägt ein Rückengerät mit Sauerstoff. Triebwerke, Flammen, Rauch, Funken, Staubring und Lichtkegel bei Start und Landung. Die Umwandlung zwischen Würfeln und echter Rakete geschieht jetzt draußen im All statt kurz vor der Landung. Berlin ist von dort eine Kugel: Das gebaute Gebiet leuchtet mit dem Luftbild der Spielkarte, der Rest ist ein dunkler Straßenplan. Die Stadt selbst bleibt flach
* **Raumhafen ausgebaut:** Neben dem Startturm liegt jetzt ein Vorfeld von 53 mal 51 Metern mit Kontrollzentrum (begehbar, sechs Pulte, drei Wandschirme mit echten Werten der Rakete), Werkstatt mit Roboterarmen, Tanklager mit Leitung zum Turm, Landekreis, Masten, Absperrung und Wegweisern. Eine Treppe führt auf das Deck, ein Aufzug auf die Spitze des Turms. An der Zapfsäule wird getankt, am Pult im Kontrollzentrum geprüft
* **Aus fünf Bauteilen werden zehn:** Landebeine, Triebwerk, Tank, Hilfsraketen, Steuerdüsen, Stromversorgung, Bordcomputer, Funkanlage, Cockpit und Hitzeschild, jedes mit einer Aufgabe und einem eigenen Weg: suchen, kaufen, Aufträge, Straßenkämpfe, Arena oder Lichter reparieren. Vor jedem Flug kommen Treibstoff, Systemprüfung und Freigabe. Zehn Missionen führen durch das Programm. Alte Spielstände mit fünf Teilen werden umgerechnet, wer fertig war, bleibt fertig
* **Der Flug ist steuerbar:** Links und rechts, Schub und Bremse mit Tastatur, Controller oder vier Tasten am Handy, Umsehen durch Ziehen. Zehn Tore geben Genehmigungen, Treibstoff und Energie. Bordanzeigen für Treibstoff, Sauerstoff, Energie, Tempo, Kurs und Ziel, in der Pixelwelt eckig und gelb, bei Berlin aus Licht. Die Rakete kommt immer an, egal was man drückt
* **Übergänge ohne Schwarzbild und ohne Ladebildschirm:** Der Startfilm geht hell in den Flug über. Nach dem Flug sinkt man durch Wolken auf das Luftbild der Stadt zu, die Höhenanzeige ist der Ladestand
* **Triebwerksklang:** Gerechnet, nicht aufgenommen: Grollen, Rauschen und Knistern folgen Schub, Luft und Entfernung
* **Flug abgebrochen?** Wer unterwegs neu lädt, steht wieder am Raumhafen. Ohne Startfreigabe gibt es keinen Flug, auch nicht über die Adresszeile
* **Behoben:** Auf dem Deck des Startturms versank die Figur bis zu den Schienbeinen
* **Das Regierungsviertel bekommt sein Licht zurück:** Drittes dunkles Viertel nach Alexanderplatz und Potsdamer Platz, mit 14 Stellen zum Reparieren und fünf Lichtshows. Reichstag, Glaskuppel und Kanzleramt haben ohne Licht schwarze Fenster und keine Flutlichter; mit dem Strom steigt das Licht an den Mauern hoch. Das sowjetische Ehrenmal am Rand bleibt, wie es ist
* **Denkmal des unbekannten Formulars:** Eigenes Modell aus Blender: Klemmbrett mit Messingblatt, Kette und Stift, 15 Meter hoch. Jede Reparatur hakt ein Feld ab, nach der vierzehnten kommt der Stempel. Zum Schluss steht das Formular in Lichtpunkten am Himmel, wird abgehakt, gestempelt und regnet herunter
* **Lobby-Jagd:** Sieben Aktenkoffer auf den Beinen eines Anzugs laufen durchs Regierungsviertel. Sie suchen sich ihren Weg um Wände, Stufen und Wasser, rufen eine Ausrede, rennen etwa drei Sekunden schneller als der Spieler und hecheln dann. Gefangen wird durch Berühren, zu Fuß. Jeder gibt das Licht im Umkreis von 42 Metern zurück und zeigt seinen Gesetzentwurf; nach dem siebten geht es rund um das Denkmal an. Einmal 60 Credits, danach beliebig oft. Jeder Spieler hat seine eigenen Koffer, der Stand bleibt gespeichert. Die Sprechblase der Licht-Geschichte ist jetzt ein eigenes Modul, das beide benutzen
* **Umfragewert:** Berlin hat eine Meinung über den Spieler, von 1 bis 99 %, Start bei 50. Aufträge, Reparaturen, Stadtereignisse, Funde und Winken heben sie, Schläge gegen Passanten (−5), Drängeln und knappes Vorbeifahren senken sie. Alle vier Minuten fragt das Institut nach und der Wert rückt einen Punkt zur Mitte; an echten Sonntagen gehen einmal zwei Punkte ab. Ab 60 % winken, klatschen und fotografieren Passanten, unter 40 % schütteln sie den Kopf, schimpfen, drehen um oder gehen über die Straße, wenn in der Zeit kein Fahrzeug kommen kann. Über ihnen erscheint ein Stimmzettel aus Licht und fliegt zum Spieler oder fällt auf die Straße. Drei neue Bewegungen (Winken, Kopfschütteln, Schimpfen) je Geschlecht aus der freien Rocketbox-Bibliothek. Der Wert steht oben neben dem Bürgeramt, unter „Dein Berlin“ und im Spielstand
* **Hochrechnung der Viertel:** Was Spieler in einem der zehn Viertel tun, zählt dort als Stimme, höchstens alle zehn Sekunden und dreißigmal in der Stunde je Spieler. Der Server zählt für alle Städte zusammen, nimmt den Ort aus der eigenen Kenntnis und merkt sich die Stimmen über einen Neustart (`server/src/tally.js`). Zur vollen Stunde nehmen Wolken, zwei von drei Hausbeleuchtungen und der Fernsehturm die Farbe des Siegers an, um 18 Uhr Berliner Zeit wechseln alle zehn Farben sich ab. Ohne Stimmen bleibt das Licht, wie es ist. Um den Turm dreht sich die Wahlgrafik als Hologramm. An Gedenkorten bleibt die Farbe weg. Credits gibt es dafür nicht. Ohne Server zählen nur die eigenen Stimmen
* **Phrasen-Duell:** Neuer Auftrag an der Treppe vor dem Reichstag. Zwei Rednerpulte, 24 Stühle mit Publikum auf den Stufen, eine LED-Tafel mit der Frage. Die Antwort kommt in Teilen auf drei Bahnen angeflogen, im Takt der Musik (116 Schläge je Minute): Seifenblasen mit leeren Phrasen fangen, Betonklötze mit Tatsachen vorbeilassen. Volle Treffer bringen Applaus und senken den Inhalt der Rede. Drei Fragen aus fünf, jede Runde etwas schneller, dazwischen antwortet Dr. Sowohl-Alsauch. Am Ende steht die ganze Rede da. Tastatur, Controller und Finger (`src/world/guide/speech.ts`, `src/world/view/SpeechShow.ts`). Lohn wie bei jedem Auftrag, beim ersten Sieg zählt er auch als Auftragsart
* **Bürgersprechstunde:** Neuer Auftrag auf dem Gendarmenmarkt. Man sitzt am Schreibtisch und sieht aus den eigenen Augen: Zehn Leute stehen an, jeder erzählt sein Anliegen in drei Sätzen, der letzte verrät, was fehlt. Sechs Dinge liegen auf dem Tisch, gegeben wird mit Taste, Controller, Finger oder Klick auf das Ding selbst. Wer nur reden will, braucht jemanden, der zuhört. Falsches kostet zehn Sekunden. Wer weitergeschickt wird, geht durch die Tür von Zimmer 12 in einen Flur ohne Ende (`src/world/view/HoursLook.ts`) und kommt am Schluss zurück. Ab sieben erledigten Anliegen in drei Minuten gibt es den Lohn eines Auftrags. Von 16 Anliegen kommen jedes Mal zehn andere. Dazu ein eigenes Musikstück, die „Warteschleife“ (`src/world/guide/hours.ts`, `src/world/view/HoursShow.ts`)
* **Nachtsitzung im Kanzleramt:** Hinter den 56 Feldern der Glasfront liegen Räume mit Tiefe, gerechnet im Shader (`src/world/view/city/NightGlass.ts`) aus Bildern, die Blender von neun eingerichteten Räumen gemacht hat (`tools/night/`). Außer dem letzten Büro wechselt jeder Raum zwischen drei Augenblicken. Die Ringe um das Fenster sind eine Uhr. Davor ein Eingang mit Schiebetüren und Leuchttafel, Pult, drei Kameras mit Scheinwerfern und acht wartende Leute. Wer sich dazustellt, sieht den Film: sechs Absätze, eine einzige Kamerafahrt ohne Schnitt von acht Uhr abends bis vier Uhr früh, mit festen Plätzen bei reduzierter Bewegung. Filme in der Stadt können ihre Kamera jetzt selbst führen (`live` in `src/world/cinema/CityFilm.ts`). Das Haus ist dunkel, bis jemand davorsteht und das Licht dort ankommt
* **Die Lage um Viertel nach Ewig:** Die Nachrichtensendung der Stadt. Ein schwebendes Studio (`tools/tale/studio.py`, `newsdesk.py`) mit gebogener LED-Wand, spiegelndem Boden, Laufband, Sprecherin und einem Hologramm der Topmeldung (`src/world/view/StudioLook.ts`, `LageShow.ts`). Der Server zählt je Tag nur, wie oft etwas getan wurde, nie, wer es war (`server/src/daily.js`, Tabelle `daily`, sieben Tage); ohne Server zählt, was man selbst getan hat (`src/store/diary.ts`). Beim ersten Besuch am Tag sucht sich das Studio freie Luft über der Straße und kommt herunter; unter Bäumen oder an stillen Orten wartet es. Am Potsdamer Platz hängt es immer. Der Film ist eine einzige Kamerafahrt und hat für alle, die ruhige Bilder wollen, vier feste Plätze.
* **Die Drehtür:** Am Pariser Platz steht eine Drehtür aus Bronze, Glas und Licht (`tools/tale/revolving.py`). Wer unter „Aufsicht“ hineingeht und unter „Beratung“ herauskommt, trägt zehn Minuten lang einen neuen Titel über dem Kopf, auch für alle Mitspieler (`src/world/guide/door.ts`, `src/world/actor/wear.ts`). Der Stand der Flügel folgt allein aus der Uhr der Stadt; sie schieben mit jedem Rechenschritt der Figur mit, und niemand kommt durchs Glas. Sechs Passanten wechseln pausenlos die Seite (`src/world/view/DoorShow.ts`). Ändert sich bei einem Mitspieler nur der Titel, wird nur noch sein Schild neu gezeichnet und nicht mehr die ganze Figur neu geladen.
* **Erste Meldungen des Servers:** Der Stand der Hochrechnung und die Zahlen für die Lage kommen an, bevor die Stadt geladen ist. Sie werden jetzt behalten, bis jemand zuhört.
* **Grafikspeicher beim Verlassen von Berlin:** Rede, Sprechstunde, Nachtsitzung, Plakate, Studio, Vertrag und Kanzleramt wurden beim Verlassen nicht freigegeben, ebenso die Lichtbilder der Roboter und Drohnen. Jetzt bleibt nach jedem Besuch gleich viel belegt.
* **Allee der Wahlplakate:** Acht Hologramme erfundener Ämter am Parkweg südlich der Straße des 17. Juni. Jedes Plakat ist ein Fenster mit Wand, Kopf und Schrift in verschiedener Tiefe; der Kopf ist ein Bild mit einer Tiefenkarte, die der Shader entlang des Blicks abtastet (`src/world/view/PosterLook.ts`, `tools/posters/`). Ein Versprechen wechselt nur, solange das Plakat nicht im Bild ist (`src/world/guide/posters.ts`). „Nachhaken“ lässt es zerfallen und zeigt das Kleingedruckte groß; das zählt als kleiner Punkt in der Umfrage. Der Projektor darunter ist mit Zementsäcken beschwert und hängt an einem Generator (`tools/tale/projector.py`).
* **Behoben:** Auf Russisch zeigten die Schilder in der Welt bulgarische Buchstabenformen (т wie m, в wie в mit Bogen), die Menüs nicht. Die Schriftdatei bringt jetzt überall die russischen
* **Behoben:** Lichterketten und Warnlampen auf den Dächern fragten das Licht des Viertels an der falschen Stelle ab und blieben im Dunkeln an
* **Nasse Hauswände, die spiegeln:** Putz, Ziegel, Steinplatten und Blech zeigen die Lichter der Straße aus dem Umgebungsbild, das bisher nur die Fenster benutzten: schwach von vorn, stark im flachen Winkel, schärfer, wo Wasser herunterläuft. Die Wasserspuren sind dunkler. Glatte Steinplatten glänzen auch trocken, Körner unter Pixelgröße glätten sich, damit nichts glitzert. An Gedenkorten bleibt der Glanz schwach. Das Spiegelbild der Straße gibt es auf HOCH und ULTRA; auf MITTEL glänzt die Wand mit Himmel und Straßenlicht, NIEDRIG bleibt unverändert
* **Schwarzes Glas über den Läden, Beton unter den Balkonen:** Das Band über den Schaufenstern spiegelt. Unter Balkonen lag bisher eine einfarbige Leuchtfläche, jetzt Beton mit Flecken und Lampen darin
* **Der Brunnen am Alexanderplatz ist zu hören:** Aufnahmen von drei echten Springbrunnen, lauter, je näher man kommt, bis etwa 45 Meter vom Rand. Er klingt nur, solange Wasser läuft, also erst nach der Reparatur
* **Schritte auf Gras:** Auf Wiesen klingen die eigenen Schritte nach nassem Gras, in sechs Fassungen. Wo ein Grünstreifen über einer Metallplatte am Bordstein liegt, klingt es jetzt nach Gras, wie man es sieht, und nicht mehr nach Metall
* **Karte: Nichts liegt mehr aufeinander:** Die Kreise der Viertel, die Stellen zum Reparieren und das Stadtereignis bekommen ihren Platz jetzt zusammen mit allen anderen Zeichen. Vorher berührten sich bei mittlerer Größe bis zu 47. Der Kreis eines Viertels rückt unter den Platz, wenn er sonst den eigenen Pfeil verdeckt
* **Automatische Grafik auch im Kampf:** Hat AUTO während einer Runde eine Stufe gesenkt, werden Arena und Figuren zwischen zwei Runden dafür neu aufgebaut, mit dem Hinweis „Die Grafik wird umgestellt …“. Bisher galt das erst ab dem nächsten Kampf. Online nicht, dort kann niemand warten
* **Behoben:** Beim Fliegen blitzten schwarze Dreiecke über den Dächern auf. An 6.340 Ecken steiler Dächer teilte die Zeichnung durch null
* **Behoben:** In stillen Zonen, etwa an der Marienkirche, stand „Bei … mitfahren“ an der Straßenbahn, obwohl dort niemand einsteigen kann. Das Angebot erscheint dort nicht mehr

## 0.20.0 – 1. Januar 2027

* **Alexanderplatz: echte Blumen, Cafés und Marktstände:** Die einfachen Formen, die der Platz bisher zurückbekam, sind durch Modelle ersetzt: sechs Betonbeete mit Kante aus rostigem Stahl, Sitzbank und je rund 68 Pflanzen, fünf Kaffeetische mit Schirm und Lichterkette, eine Kreidetafel, vier Marktstände mit Obst, Körben und Laternen, drei Bänke mit einer Wand aus Licht. Die Bühne hat jetzt Traversen, Dach, LED-Wand, bewegliche Scheinwerfer, Schlagzeug, Gitarren, Verstärker und Boxen. Vor dem Erwachen liegen dort Sofa, Fernseher, Reifen, Säcke und Kartons, in den Beeten steht Vertrocknetes, die Stühle stehen auf den Tischen. 18 freie Modelle von Poly Haven und 8 von mint.gg (alle CC0), der Rest in Blender gebaut (`tools/plaza/`), zusammen 5,4 MB, geladen erst in der Nähe. Blumen und Obst erscheinen ab 50 Metern, auf NIEDRIG ab 32 und die Hälfte der Pflanzen
* **Drohnen sind zu hören:** Paketdrohne, Pressedrohne, Kameradrohne und die Drohnen der Mitspieler summen dort, wo sie fliegen, mit der Entfernung leiser, beim Näherkommen höher, mit Paket tiefer. Kern ist die Aufnahme einer echten Drohne. Ein Schwarm ist immer nur ein Klang. An Gedenkorten bleibt alles davon still
* **Arbeitsroboter und Robotertaxi klingen:** Kehrroboter bürsten, die anderen surren beim Fahren, und die Platten des Taxis rasten in dem Moment ein, in dem man es sieht, auch auf dem Rückweg
* **Schritte auf Kopfstein und Metall:** Wo in kleinen Straßen altes Pflaster liegt, klingen die eigenen Schritte danach, Absatz und Sohle auf zwei Steinen. Die Metallplatten auf Plätzen und am Bordstein klingen hohl nach. Der Klang rechnet mit denselben Werten wie die Zeichnung des Bodens (`src/world/sound/underfoot.ts`). Dafür werden die Platten jetzt mit ganzen Zahlen gewürfelt (`StreetsDice.ts`): Sie liegen auf jeder Grafikkarte auf denselben Feldern, gleich viele wie vorher, aber auf anderen
* **Der Lichtlauf ist zu hören:** Auf der Linie am Bordstein steigt ein elektrisches Summen mit dem gesammelten Licht an und klingt danach wieder ab
* Die Hörprobe steht auf der Baustelle jetzt unter der Tafel statt darüber
* **Amt, Stromkasten und Hauptschalter der Lichtgeschichte neu gebaut:** Schalter aus Eiche und Messing mit Aktenschubladen, Telefon, Klingel und Antrag auf Licht; Stromkasten aus genietetem Eisen mit Schiefertafel, Kupferschienen und zwölf Sicherungen; Hauptschalter als Schalttafel mit Zeigern und lebender Kurve. Gebaut in Blender, dazu acht freie Modelle (CC0, siehe ASSET_REGISTER.md). Nah und fern je ein Modell, auf NIEDRIG mit kleineren Bildern
* **Sprechblasen weichen den Anzeigen aus:** Liegt eine Anzeige oder die Minikarte über der Blase, rutscht sie weich daneben, am Computer und am Handy im Querformat
* **Litauisch und Russisch:** Zwei neue Sprachen in den Einstellungen, Litauisch in der Sprache junger Gamer, Russisch locker und per Du. Übersetzt ist alles, was das Spiel sagt oder zeigt, auch Leuchtschilder, Plakate, Hologramme und Anzeigen in der Stadt. Gedenkorte, Kirchen, Datenschutz und Fehlermeldungen sind in beiden Sprachen sachlich. Straßennamen und die Schilder der U-Bahnhöfe bleiben deutsch. Deutsch bleibt die Voreinstellung
* **Nur geladen, wenn gewählt:** Jedes Wörterbuch kommt erst, wenn jemand die Sprache einstellt. Fehlt ein Text, erscheint Englisch, sonst Deutsch
* **Kyrillische Schrift:** Barlow kennt keine russischen Buchstaben. Menüs, HUD, Karte und Schilder holen sie aus Sofia Sans Condensed (OFL 1.1, 28 KB), nur wenn Russisch gewählt ist
* **Mehrzahl, Zahlen und Meter:** „1 kreditas, 2 kreditai, 10 kreditų“: Die Form richtet sich nach der Zahl, Datum und Meter nach der Sprache
* **Der Ansager** spricht in den neuen Sprachen nur, wenn das Gerät eine passende Stimme hat, sonst schweigt er
* Ein Test verlangt ab jetzt für jeden neuen Text alle vier Sprachen, dieselben Platzhalter und auf Schildern nur Zeichen, die es dort gibt
* **Texte durchgesehen:** Alle rund 4000 Texte noch einmal gelesen. Englisch klingt natürlicher und nennt jede Sache überall gleich, Deutsch schreibt „Du“, „Dir“ und „Dein“ überall groß, Litauisch und Russisch sind lockerer, genauer und auf Knöpfen kürzer. Feste Wörter stehen in `src/i18n.woerter.md`
* **Vergessene Texte übersetzt:** Schalter, Zettel, Hauptschalter und Zurufe in der Geschichte vom Licht, der Stempel „ERLEDIGT“, das Zentralarchiv und einige Fehlermeldungen kamen bisher in jeder Sprache deutsch. Ein Test passt darauf auf
* **Behoben:** Auf dem Handy hochkant liefen lange Überschriften aus dem Bild, auch auf Deutsch („Das verschwundene Rednerpult“). Überschriften der Seiten, Spielarten, Kapitel und Arenen richten sich jetzt nach ihrem längsten Wort, Untertitel brechen um
* Kein Muttersprachler hat die Texte geprüft
* **Der große Hammelsprung:** Viertes Stadtereignis, im Wechsel mit Sparschwein, Aktensturm, Bär und Haushaltsloch. Drei fast sechs Meter hohe Türen steigen auf einem von neun Plätzen aus dem Boden: Ja, Nein, Enthaltung. Wer in der Lobby eine Meinung holt und durch eine Tür läuft, hat abgestimmt, so oft er will. Jede Stimme lässt einen Widder aus Licht durch die Tür springen. Sind genug Stimmen da, steht das Ergebnis fest und eine ganze Herde läuft durch die Siegertür, sonst heißt es „Nicht beschlussfähig, vertagt“. 40 Credits wie bei den anderen, bei gleicher Tagesgrenze, verbucht nur vom Server
* **Gesetze, die man spürt:** Fünf erfundene Gesetze stehen reihum zur Wahl. Angenommen gelten sie zehn Minuten in ganz Berlin, auch für alle, die erst später kommen: höher springen, schneller laufen, tanzende Passanten, Feuerwerk oder Aktenstreifen vom Himmel. Gewinnt die Enthaltung, gelten sie zur Hälfte. Bei Gleichstand ist abgelehnt, wie im echten Bundestag. An ruhigen Orten bleibt es ruhig
* **Kurzfilm dazu:** Beim ersten Besuch erzählt ein Film von 26 Sekunden, was Odysseus unter dem Widder mit dem Bundestag zu tun hat. Am Ende läuft die eigene Figur durch die Tür auf die Kamera zu, und ihre Stimme zählt. Er spielt mit den echten Türen auf dem echten Platz
* **Widder und Tür:** Der Widder ist der 3D-Scan einer antiken Skulptur (Three D Scans), von 4 Millionen auf 34.000 Dreiecke verringert und vergoldet. Die Türen sind ein Modell von Poly Haven. Zusammen höchstens 2,8 MB, geladen nur in der Nähe einer Abstimmung
* **Eilmeldung!:** Was jemand in der Stadt tut, wird zur Staatsaffäre. Nach Kampf, Abstimmung, Stadtereignis, Auftrag, Akte oder Geheimnis brechen alle LED-Wände ihr Programm ab und berichten 16 Sekunden lang: roter Einbruch, Schlagzeile, Laufband, Ort und ein Live-Bild der eigenen Figur. Auch die Leuchtbänder der Hochhäuser melden mit. 23 Anlässe mit 27 erfundenen Meldungen, Kleinigkeiten wie Winken höchstens alle 100 Sekunden. Wer keine Wand sieht, liest die Meldung auf der Anzeige
* **Pressekamera:** Ein zweiter Blick in die Stadt, der das Gesicht sucht, Hindernissen ausweicht und nur läuft, während eine Meldung zu sehen ist. Auf NIEDRIG ein einzelnes Foto. An Gedenkorten und Kirchen gibt es keine Presse. Mit reduzierter Bewegung ohne Aufblitzen und Zoom
* **Film dazu:** Beim ersten Mal, vor der nächsten geeigneten Wand (213 der 352 Wände der Stadt haben einen freien Platz dafür). Wände, die noch kein Licht haben, zählen nicht. Auf der Wand läuft dabei kein vorbereitetes Bild, sondern die echte Meldung mit der Figur des Films
* **Das Haushaltsloch:** Fünftes Stadtereignis. Auf einem von neun Plätzen reißt der Boden auf, und mitten in Berlin klafft ein zehn Meter breites Loch, aus dem Licht kommt. Darin kreisen Schattenhaushalt, Zinsen und Altlasten, darüber läuft auf einem Leuchtband mit, wie viel fehlt. Ringsum liegen Goldbarren: aufheben, an den Rand tragen, hineinwerfen. Nach jedem Barren wird das Loch kurz größer und danach kleiner. Wer zu nah herangeht, wird eingespart und fliegt in einem Strahl aus Geldscheinen wieder heraus, ohne Schaden. Ist es voll, schließt es sich mit Feuerwerk, sonst wird es ins nächste Jahr übertragen. Wer fährt, prallt am Rand ab. 40 Credits wie bei den anderen, bei gleicher Tagesgrenze, verbucht nur vom Server
* **Film dazu:** Beim ersten Besuch, 25 Sekunden, mit der eigenen Figur am echten Loch auf dem echten Platz: Es bricht auf, sie wirft Gold hinein, es wird größer, und sie wird eingespart
* **Felsen, Erde und Gold:** Gescannte Felsen und Erdschichten von Poly Haven, umgebaut und verkleinert. Der Barren ist selbst gebaut, mit Gussrippen, Dellen und eigener Prägung: „Steuergeld“, „Bitte sparen“, „Nur geliehen“. Zusammen höchstens 1,5 MB, geladen nur in der Nähe eines Lochs
* **Koalitionsverhandlung:** Elfter Auftrag, von Anfang an offen, auf dem Ehrenhof vor dem Kanzleramt. An drei Tischen unter schwebenden Kronleuchtern sitzen Frau Mehr, Herr Weniger und Dr. Später, alle drei erfunden. Jede Unterschrift macht den einen zufriedener und den nächsten im Kreis unzufriedener, niemand unterschreibt zweimal hintereinander, und wer ganz unten ist, steht auf. Ein Kapitel steht, wenn alle drei gleich unzufrieden sind. Drei Kapitel in zweieinhalb Minuten, jedes Mal mit anderen Rollen, immer lösbar. Die Kerzen zeigen die Laune in Zahl und Farbe, ein Lichtfunke läuft über den Boden zum nächsten Tisch, die Unterschriften stehen in der Luft. 30 Credits wie bei den anderen Aufträgen, verbucht vom Server. Spielt gerade niemand, verhandeln die drei allein weiter und kommen nicht voran
* **Film dazu:** Beim ersten Annehmen, 27 Sekunden, an den echten Tischen mit der eigenen Figur
* **Tische, Sessel, Leuchter, Standuhr, Bücher:** Fünf Modelle von Poly Haven, umgebaut: einzelne Kerzenarme, drehende Zeiger, ein Band als Koalitionsvertrag. Zusammen höchstens 2,6 MB, geladen nur in der Nähe
* **Die Ernennung:** Wer in Berlin eine Stufe aufsteigt, bekommt vor Schloss Bellevue eine Urkunde. Acht sechs Meter hohe Messingleuchter entzünden sich Paar für Paar, die Urkunde schwebt im Goldrahmen vom Himmel, und der Amtsschimmel drückt als riesiger Stempel sein Siegel auf. Je höher das Amt, desto größer die Urkunde (1,3 bis 14 Meter) und desto kleiner die Aufgabe darauf: von „Rette Berlin.“ im Praktikum bis „Nicke.“ im Kanzleramt. Der Platz steht immer da, zeigt das eigene Amt und so viele brennende Kerzen, wie man weit ist
* **Elf Filme dazu:** Für jedes Amt einer, 20 Sekunden, mit eigenem Text und eigener Geste. Ein Knopf (Taste U) bringt von überall zur Ernennung und danach genau dorthin zurück. Wer mehrere Stufen übersprungen hat, wird nur für die höchste ernannt. Mit reduzierter Bewegung gibt es statt des Films den Text und das Feuerwerk
* **Leuchter, Rahmen und Amtsschimmel:** Drei Modelle von Poly Haven, umgebaut, zusammen höchstens 2,1 MB, geladen nur in der Nähe des Schlosses
* **Untertitel:** Nach „Dr.“ wird kein Satz mehr getrennt
* **Hinweise links oben enden über der Minikarte:** Ist auf einem kleinen Bildschirm viel auf einmal los, geht es in einer zweiten Spalte weiter. Auf Handys im Querformat sind Eilmeldung, Gesetz und Beförderung schmaler
* **Sichere Rechnungen in den Shadern:** Bei Haushaltsloch, Hammelsprung und Eilmeldung konnten manche Grafikkarten an einigen Stellen ungültige Werte bekommen. Alle 15 Stellen sind behoben
* **Höhe der Stadtereignisse:** Wurde eine Bühne aufgebaut, während die Stadt dort noch nicht geladen oder die Figur unter der Erde war, stand sie auf falscher Höhe. Jetzt wird sie neu aufgebaut, sobald der Boden bekannt ist
* **Neues Robotertaxi:** Ein echtes Auto statt des alten Taxis, nach dem freien Modell „Car Concept“ (CC BY 4.0) ohne dessen Logos: Perlmuttlack, Kohlefaser, spiegelndes Glas, Innenraum mit Ledersitzen, Lichtlinien an jeder Fuge, Schachbrettband, Augen des Roboters im Kühler und im Armaturenbrett, leuchtende Lufteinlässe unter der Front. Türen öffnen sich nach oben, sobald jemand herankommt. Im Flug liegen die Räder flach und blasen, die Scheiben werden dunkel, hinten steht BESETZT. Dachzeichen und Laufschrift sind ein Hologramm und drehen sich zu jedem, der hinsieht
* **Verwandlung in 38 Platten:** Boden, Räder, Sitze, Türen, Haube, Dach und Scheiben schieben, klappen und rasten einzeln ein, mit Lichtkante, Blitz und Funken. Ein Umriss aus Licht läuft voraus, am Boden zeichnet sich der Grundriss, Staub weht weg, am Ende läuft der Lack von vorn nach hinten darüber. Alles folgt aus einer einzigen Zahl, deshalb sehen Mitspieler dasselbe und der Rückweg ist derselbe rückwärts. Mit reduzierter Bewegung ohne Blitze, Funken und Flackern
* **Passanten machen Platz:** Wer dort steht, wo ein Taxi entsteht oder landet, springt zur Seite; um ein wartendes Taxi gehen alle herum, auch um das von Mitspielern. Bisher standen Leute mitten im Auto
* **Aufwand:** ein Zeichenaufruf für die Karosserie, einer für das Glas, einer für das Licht, ab 26 m Entfernung ein Drittel der Dreiecke. „Niedrig“ lädt nur die einfache Form (300 KB). Ablauf, Preise, Mitfliegen und Server sind unverändert
* **33 arbeitende Roboter:** fünf Berufe nach freien Modellen (mint.gg, CC0), mit eigenen Runden auf freiem Pflaster. Ihre Uhr ist die der Stadt, deshalb sieht sie jeder zur selben Zeit am selben Ort, ohne dass der Server etwas dafür tut. Wer im Weg steht oder mit ihnen redet, hält sie auf, danach holen sie auf. An Gedenkorten und Kirchen fährt keiner
* **Was sie können:** Kehrroboter zeigt Fundstücke und hinterlässt spiegelndes Pflaster; Lampenputzer startet eine Lichtshow über den Platz; Wahlhelfer stellt Fragen und zeigt ein Ergebnis über 100 %; Bürgeramt auf Rädern gibt Nummern aus, ruft sie auf und genehmigt; Demo-Roboter trägt einen von acht Sprüchen. Alles ist kostenlos und bringt keine Credits. Auf dem Laufzettel sammelt man fünf Stempel
* **Kleine Lieferroboter:** Wer sie anspricht, sieht ein Paket aus Licht über ihnen, „Was ist im Paket?“ öffnet es
* **Kamera beim Gespräch:** Der Roboter steht groß im Bild, die Karte daneben, am Handy im Hochformat darunter. Mit weniger Bewegung steht die Kamera still
* **Zwölf Drohnenports mit Wahlgeschenken:** Landeplattform und Pult auf freiem Pflaster großer Plätze, auf beiden Karten eingezeichnet. Die Paketdrohne fliegt auf einer geprüften Bahn zwischen den Häusern an, neigt sich beim Bremsen, lässt das Paket an Lichtseilen herunter und fliegt ab. Zwölf Geschenke mit Satire, jedes wird einmal gesammelt und im Spielstand behalten; kein Geld, kein Vorteil im Kampf. Öffnen kann nur, wer bestellt hat, sehen können es alle in der Nähe: Mitspieler hören nur Port, Geschenk und Sekunden, der Server bleibt unverändert
* **Pressedrohne von Kanal Null:** Sie kommt von selbst zu jedem Straßenkampf, auch zu dem anderer Spieler, und zeigt auf einer Leinwand aus Licht das Bild ihrer Kamera (Hoch und Ultra; darunter ein Testbild). Sie bleibt hinter den beiden, ändert nichts am Kampf und kommt nicht an stille Orte oder wo kein Platz ist. Am Drohnenport lässt sie sich rufen: vier Statements, vier Schlagzeilen. Mitspieler sehen dasselbe. Kosten auf Hoch rund 0,4 ms je Bild
* **Lichtbild am Drohnenport:** Bis zu 1.500 Lichtpunkte (Niedrig 320) fliegen vom Port auf und zeichnen eines von sechs beweglichen Satirebildern über den Platz, mit Namen darunter. Die Kamera schaut mit hoch. Gleiche Technik wie der Drohnentanz am Reichstag, ein Zeichenaufruf. Mitspieler sehen dasselbe Bild im selben Augenblick. Mit weniger Bewegung steht es still. Kosten unter 0,2 ms je Bild
* **Kameradrohne zum Selbststeuern:** Start am Drohnenport, Flug mit Tastatur, Maus, Controller oder Daumen, eigene Anzeige mit Akku (75 s), Höhe, Funk (124 m) und Weg zum Dach. Auf einem großen Flachdach bei jedem der zwölf Ports schwebt eine Leuchtschrift, die erst lesbar wird, wenn man sie von oben in der Bildmitte hält. Zwölf Dachnotizen, jede einmal gesammelt und im Spielstand behalten; kein Geld, kein Vorteil im Kampf. Häuser halten die Drohne auf, über Gedenkorte fliegt sie nicht, ein Kampf ruft sie zurück. Mitspieler sehen sie fliegen; der Server bleibt unverändert. Kosten rund 0,1 ms je Bild
* **Modelle der Drohnen:** 19 freie Modelle (mint.gg, CC0), je nah und fern, 2,8 MB, jedes erst geladen, wenn es gebraucht wird. Ein Shader für alle
* **Kleine Lieferroboter machen den arbeitenden Platz**, statt durch sie hindurchzufahren
* **Geheimakten in der Lobby richtig gezählt:** Dort zählten bisher auch andere Fundstücke mit
* **Alles klingt echt, mit einem Hauch Cyber:** Schläge, Tritte, Blöcke, Stürze, Knöpfe, Schritte auf trockenem und nassem Stein, Regen, Wind, Menschen, Wasser, Türen, Autos, Motorrad, Boote, Straßenbahn, S-Bahn, U-Bahn und Feuerwerk haben jetzt echte Aufnahmen als Kern. Darüber liegt leise die elektrische Schicht von vorher, und alle stehen in denselben Räumen, damit es wie aus einem Guss klingt. 245 Klänge in 54 Dateien aus 201 freien Aufnahmen (CC0). Das Feuerwerk ist zum Teil in Berlin-Neukölln aufgenommen
* **Ruhiger und weniger eintönig:** Regen, Wind, Verkehr und die Arenen wiederholen sich erst nach doppelt bis viermal so langer Zeit. Die Lautstärke bleibt wie vorher, kein Klang übersteuert, an Gedenkorten bleibt es still
* Musik, Techniken der Figuren, Rufe, Ansagen im Bahnhof und Leuchtreklame bleiben berechnet. Fehlt eine Datei, rechnet das Spiel den Klang wie bisher selbst
* Für die Entwicklung: `tools/recordings` baut die Dateien (`build.py`) und misst sie nach (`check.py`). Die Hörprobe auf der Baustelle spielt jeden Klang vorher und neu
* **Alle Häuser neu:** Jede der 15 Bauarten hat ein Rezept aus Oberfläche, Gliederung, Fenstern, Erdgeschoss, Dach und Lichtnote, alles in `BuildingsRecipe.ts`. Neue Viertel bekommen es von selbst aus den Hausdaten, auch die Blöcke am Horizont
* **Echte Oberflächen:** Putz, Sandstein, Travertin, Ziegel, Klinker, Beton, Blech, Dachziegel und Schiefer aus 15 freien Fotomaterialien (CC0) in einem gemeinsamen Bild, 3,2 MB auf HOCH und ULTRA, sonst 0,7 MB. Der Ladebildschirm wartet darauf
* **Bauteile mit Tiefe:** Erker, Gesimse mit Zahnschnitt, Giebel und Bögen über den Fenstern, Türrahmen, Fallrohre und Gauben als Form, dazu Lisenen, Bänder, Eckquader, Rahmen und Fensterbänke als Relief im Shader (NIEDRIG: dieselben Bauteile, das Relief nur als Licht und Schatten)
* **Türen, Dächer und Kleinteile als Modelle:** 24 Teile aus freien 3D-Modellen (CC0): sieben Türen und Tore, Laternen, Klingeln, Kameras, Klimageräte, Schornsteine, Schüsseln, Solarzellen, Funkmast, Rechner, Lüfter, Blumenkästen, dazu Hausnummern und Briefkästen. Die Regeln stehen in `BuildingsParts.ts`, gezeichnet wird rund um den Spieler (`BuildingsFittings.ts`), weiter weg steht ein einfacher Kasten an derselben Stelle. Zusammen 1,3 MB
* **Balkone:** Geländer aus Schmiedeeisen, durch die man die Fenster sieht, an Altbauten und einem Teil der Klinker- und Plattenbauten; ab 26 m ein Kasten in derselben Farbe. Plattenbauten behalten sonst ihre Brüstung aus Beton
* **Dächer:** Attika mit Blechabdeckung und bei einem Teil der Häuser einer Lichtkante, Dachrinnen, Treppenhäuser mit Tür und Lampe, Kies, Bitumen, Blech oder Grün je Bauart
* **Kleine Häuser und Schuppen** haben jetzt auch Tür und Dachkante, und auf NIEDRIG haben die Fenster Sprossen und Läden
* **Anbauten sind richtige Häuser:** Rund 2.800 Hausteile, die in den amtlichen Daten „Überdachung“ heißen, standen als schwarze Glaskästen ohne Tür da. Sie haben jetzt Bauart, Farbe und Türen des Hauses, an dem sie hängen. Auch rund 430 hohe Häuser, die als Blechschuppen galten, gehören jetzt zu ihrem Viertel
* **Gezeichnet wird, was man sieht:** Dünne Teile nur in der Nähe (90 m, NIEDRIG 36 m), Modelle und Horizont nur in Blickrichtung. Scheiben und Gitter haben weiche Kanten
* **Eine Haustür je Haus:** Nebeneingänge stehen mindestens 14 m auseinander, Schuppen haben Rolltore, Terrassenmauern keine Tür
* **Ruhige Häuser beim Laufen:** Sprossen, Türholme, Fallrohre, Vorhangfalten und die Schatten neben Pfosten und Bändern gehen in ihren Mittelton und dann in die Wand über, bevor sie schmaler als anderthalb Bildpunkte werden, auf allen Grafikstufen. Aus der Nähe bleiben alle Formen, wie sie sind
* **Berlin lädt schneller:** Das größte Grafikprogramm der Stadt, das der Häuser, entsteht jetzt, sobald das erste Haus da ist, und nicht erst, wenn alles andere geladen ist
* **Haus und Gehweg gehören zusammen:** Jede Haustür, Ladentür und jedes Rolltor steht auf einem Stein, der bis zum Pflaster reicht, auch wo der Gehweg tiefer liegt. Wo Wand und Boden sich treffen, liegt eine Schattenfuge mit Spritzrand
* **Licht im Haus statt davor:** Lichtbilder über die ganze Front nur noch an einzelnen Häusern, sonst verstecktes Licht hinter Gesimsen und in Fugen. Lichtrahmen nur noch um einen Teil der Schaufenster
* **Behoben:** An Häusern mit gerader Fensterzahl hing das Vordach ein Fenster neben der Tür
* **Baustelle (nur beim Entwickeln):** sechs Felder mit Zahlen (offen, geplant, im Bau, fertig, jetzt testen, abgenommen), Suche und Bereiche, eine Testrunde von Ort zu Ort und Meldungen mit Bild, Stelle und Grafikstufe. Die Antworten gehen an den Entwicklungsserver statt an den Spielserver, der nur zehn in der Stunde annimmt. Ob etwas schon im Spiel ist, stellt die Tafel selbst am Commit fest.
* **Die Lichtlinie am Bordstein hat drei Aufgaben:** Sie zeigt den Weg (grün, mit Lichtern, die zum Ziel laufen; ohne Ziel zur nächsten Stelle, die noch dunkel ist, bis 320 m), sie pocht rot im Umkreis von 34 m um einen Gegner, den man noch nicht besiegt hat, und sie macht Läufer schneller: nach einer Sekunde auf der Linie bis zu 45 %. Nur zu Fuß, nur wo die Stadt Strom hat, nicht an Orten der Stille
* **Neuer Boden:** Asphalt, Mosaik, Großsteinpflaster, Abrieb und Metallplatten aus fünf freien Fotomaterialien (CC0, 2,9 MB auf HOCH und ULTRA, sonst 1,1 MB), berechnet wie bisher, wenn ein Bild fehlt. Kopfsteinpflaster in kleinen Straßen und unter aufgebrochenem Asphalt
* **Technik im Boden:** Metallmodule mit Licht von unten, Leuchtsteine im Bordstein, Lichtpunkte in den Fahrbahnstrichen (ab MITTEL)
* **Minikarte neu:** quer und größer, am Computer unten links, am Handy oben rechts über den Daumenknöpfen. Blickfeld, 50-Meter-Raster, Ringe bei 50 und 100 m, Himmelsrichtungen am Rahmen, Meter bis zum Ziel. Alle Ebenen und Filter bleiben
* **Grafikstufe in Berlin wechseln, ohne dass das Bild steht:** Von „Niedrig“ auf eine höhere Stufe brauchen Straßen, Häuser und Figuren neue Shader, weil Schatten und Lichter dazukommen. Bisher entstanden alle in einem einzigen Bild. Jetzt erscheint die Stadt von oben wie beim Laden, bis alles bereit ist, und man steht danach da, wo man war. Bei einem Kampf oder Film bleibt alles, wie es war
* **Schaufenster werden scharf:** Wer mit „Niedrig“ geladen hat und höher stellt, bekommt die Bilder der Läden sofort in voller Größe statt erst beim nächsten Besuch
* **Figuren der Lichtgeschichte neu gebaut:** Laterne Nummer 1826, die Hauptsicherung und Herr Lampe vom Amt für Licht stehen jetzt fast realistisch in Berlin: Gusseisen mit Patina, dickes schmutziges Glas, Messing, Porzellan mit Haarrissen, Strick, Leder und Tweed, dazu sichtbare Technik wie Kabel, Gelenke, Druckanzeige und Funkkasten. Die Flamme und der Glühfaden beleuchten die Figur von innen
* **Sie leben:** Schritte mit Gewicht, ohne zu rutschen, federnde Knie und Koffer, Augen mit Blende und Lidern, Brauen, Bart und Mund. Sie sehen an, wer gerade spricht, und wer auf der Karte redet, bewegt den Mund. Am Schalter stempelt ein Beamter mit Lampenkopf
* Nah und fern je ein Modell, auf NIEDRIG mit kleineren Bildern. Das Ladebild wartet auf die Figuren, die in der Nähe stehen, und auf die Modelle der noch offenen Kapitel; die Bilder werden neben der Seite entpackt
* Sprechblasen der Figuren füllen nicht mehr den Bildschirm, wenn jemand direkt vor der Kamera spricht.
* Der Lichtschein am Stromkasten der Geschichte hat auf Tür und Dach keine harte Kante mehr
* **Weltzeituhr nach echtem Vorbild:** Neu gebaut in Blender nach Fotos des Originals von Erich John: Säule mit vier kleinen Uhren, Trommel mit 24 Feldern, gebürstetes Aluminium mit eingeätzter Weltkarte und 152 ausgeschnittenen Städtenamen, Stundenring aus farbigem Email mit goldenen Ziffern, Drahtkugel mit Planeten, Windrose im Pflaster. Der Ring zeigt die echte Zeit in allen Zonen, Sommerzeit wie in Berlin
* **Erde aus Licht:** Über der Uhr schwebt eine Weltkugel aus bis zu 16 384 Lichtpunkten mit genauen Küsten nach Natural Earth, echtem Tag, echter Nacht, Städten, Lichtbögen und einem Band mit 24 Städten und ihrer Uhrzeit. Sie neigt sich jedem Betrachter zu
* **Große Show alle fünf Minuten**, für alle zur gleichen Zeit: Countdown, 13 Wahrzeichen, Strahlen aus allen Feldern, Windrose über den Platz. Zur vollen Stunde die Stadt, in der ein neuer Tag beginnt, in der Silvesternacht mit Jahreszahl und Feuerwerk. Mit reduzierter Bewegung eine ruhige Fassung
* **Weltzeituhr fragen** mit E an der Säule: Stadt für Stadt mit Uhrzeit
* **Uhrwerk aufziehen** weckt alles: Vorher steht die Uhr auf fünf vor zwölf, und das Hologramm stottert
* **Deine Lichtspur (zuerst nur am Alexanderplatz):** Wo jemand läuft, fährt oder tiefer als 40 m fliegt, geht die Stadt rechts und links von selbst ins Licht und bleibt es. Kostenlos, endlos, jeder mit eigenem Stand. Der Stand steht als kleines Raster von 12,5 m im Spielstand (höchstens 200 Zeichen je Viertel) und wird zwischen Geräten zusammengeführt
* **Lichtspur an den neuen Häusern:** An schrägen Wänden (am Alexanderplatz fast die Hälfte) zerfielen die Zeichen in Krümel, unter Vordächern und Balkonen zogen sie sich zu Strahlen, und am Rand der Leiterbahnen liefen Pünktchen mit. Die sprechenden Figuren der Licht-Geschichte bleiben frei von den Mustern, und eine Lichtshow begrüßt erst, wenn ihr Licht da ist
* **Spur aus Code:** Zeichen, Leiterbahnen und Raster laufen vom Weg aus über den Boden und klettern an allem hoch, was dort steht. Erst das Muster, dann das fertige Objekt mit Licht. Gerechnet in einem Durchgang über dem fertigen Bild, nur solange eine Spur zu sehen ist
* **Es steigert sich:** Fünf Stufen, je länger jemand am Stück auf neuem Boden unterwegs ist. Reichweite, Tempo, Farben, Klang und Lichtstöße wachsen mit, auf der höchsten Stufe mit Suchscheinwerfern und Feuerwerk
* **Lichtshows:** Weltzeituhr, Brunnen, Bühne, Arena und Markt bekommen ihre Show zurück, wenn jemand dort ankommt. Ist das Viertel zu 90 % erkundet, kommt der Rest von selbst, und der ganze Platz feiert
* **Zweites Viertel: Potsdamer Platz und Leipziger Platz.** Dunkel, weil Rot, Gelb und Grün in der Ampel über den Haushalt streiten. 14 Stellen, fünf Lichtshows, dieselben sieben Bereiche, eigene Farben (Rot, Gelb, Grün) für Spur, Wellen, Funken und Strahlen, eigene Zeichen in der Spur (§ % €, JEIN, HAUSHALT). Bär, Laser, Zeltdach, Lichtbrunnen und Bodenlinien schlafen, bis sie geweckt werden. Das Mahnmal im Norden liegt außerhalb und bleibt hell und ruhig. Wer den Alexanderplatz schon hell hat, behält ihn. Die Geschichte vom Licht führt am Ende dorthin. Einmal 100 Credits, geprüft vom Server
* **Die erste Ampel Berlins** ist neu in Blender gebaut (`tools/signal`): Granitsockel, genietetes Blech, Tür, fünf Uhren mit gehenden Zeigern, Kabine mit drei Hebeln, 15 Lichter mit Blenden, Kupferdach. Kaputt reden die drei Farben durcheinander und die Uhren stehen auf fünf vor zwölf, repariert schaltet sie im Takt. 1,8 MB, geladen nur in der Nähe. Man läuft auch nicht mehr durch sie hindurch
* **Höhepunkt am Potsdamer Platz:** Bei 14 von 14 steigt eine 58 m hohe Ampel aus Licht über den Turm, geht von Rot über Gelb auf Grün, zerspringt und regnet herab, während der Code über das ganze Viertel läuft. Mit reduzierter Bewegung langsam und ohne Zerspringen
* **Anzeige:** Karte, Minikarte, „Dein Licht“ und „Dein Berlin“ zeigen, was erkundet ist
* **Ruhig, wo es ruhig sein soll:** An Orten der Stille keine Muster und keine Show. Mit reduzierter Bewegung nur ein warmer Schimmer ohne Wackeln
* **Offline-Spielen nach dem ersten Besuch:** Auch die Figuren, die das bewegte Hauptmenü beim allerersten Besuch lädt, bleiben jetzt für das Spielen ohne Verbindung auf dem Gerät
* **Hinweise und Quellen:** Die Lizenztexte der Passanten und der Heldenteile öffnen sich auch im fertigen Spiel, der Lizenztext der Schrift Barlow und die Quelle des goldenen Widders sind ergänzt

## 0.19.0 – 1. Januar 2027

* **Berlin lebt wieder (erstes Viertel: Alexanderplatz):** Der Platz beginnt für jeden dunkel, leer und kaputt. Jeder bringt ihn selbst zurück ins Licht, auch allein, ohne Server und ohne Profil, in sieben Bereichen und vier Stufen. Lampen, Fenster, Läden, Laub, Wiesen, Verkehr, Passanten und Klang kommen nach und nach zurück
* **Reparieren:** 14 Stellen auf dem Platz, golden markiert, mit E. Was jemand repariert, bleibt für diese Person hell und steht im Spielstand. Ein Durchlauf dauert allein etwa fünf bis zehn Minuten. Repariert jemand im Umkreis von 60 m, wird es auch dort hell
* **Erwachen mit Wucht:** Jede Reparatur löst eine Lichtsäule, eine Druckwelle, Funken, Klang und eine eigene Erscheinung je Bereich aus: Blitze, Fensterkaskade, Blätterwirbel, Wasserring, Konfetti mit jubelnden Leuten, Lichtspuren und Klangringe. Ein Lichtfunke läuft zur nächsten dunklen Stelle. Wer binnen 40 Sekunden dort ist, baut eine Kette, und alles wird größer. Feuerwerk und Suchscheinwerfer bei jeder Stufe, bei allen 14 Stellen antwortet der ganze Platz. Mit reduzierter Bewegung ohne Wackeln und Flackern
* **Endlos und kostenlos:** Nach 14 von 14 beginnt die nächste Runde, ohne dass ein Licht ausgeht, ohne Tages- oder Wochengrenze und ohne Credits oder Energie. Jede Runde lässt mehr Strahlen über dem Platz stehen, die Welle läuft weiter, das Feuerwerk wird länger. Die 100 Credits gibt es nur beim ersten Mal
* **Ganz Berlin zusammen:** Die gemeinsame Anzeige aller Spieler bleibt. Auch Geheimnisse, Aufträge, Missionen, Arenasiege, Bewertungen und umgesetzte Ideen zählen dafür. Der Server prüft Ort, Wiederholung und Tagesgrenze (jetzt 60 statt 24 Punkte) und zahlt einmal 100 Credits, wenn er alle 14 Reparaturen gesehen hat
* **Geschichte „Wer hat in Berlin das Licht ausgemacht?“:** Fünf Kapitel für jeden Spieler einzeln: die letzte Gaslaterne am Potsdamer Platz treffen, ihren leuchtenden Spuren folgen, die Hauptsicherung am Leipziger Platz fangen, fünf Stempel hinter dem Roten Rathaus holen und auf dem Dach vom Club Überstunden den Hauptschalter umlegen. Dazu drei Filme, in denen die Stadt dunkel wird und das Licht zurückkommt. Der Stand bleibt gespeichert, am Ende gibt es einmalig 60 Credits, geprüft vom Spielserver
* **Weltzeituhr, Brunnen, Cafés, Markt, Beete und Bühne** stehen neu auf dem Platz und verändern sich mit ihm
* **Brunnen der Völkerfreundschaft:** Neu gebaut nach Fotos des Originals von Walter Womacka, in echter Größe: 23 m breit, 6,2 m hoch, Sitzring aus Granit, Becken mit kleinen Fliesen, Ring mit Emailbildern, sechs Kupferblumen und 17 Schalen in einer Spirale. Gehämmertes Kupfer mit Patina und Glas, Wasser mit Tiefe, Wellen, Schaum und Spiegelung, fallende Strahlen von Schale zu Schale, Gischt. Trocken und dunkel, bis jemand das Ventil öffnet, dann laufen Wasser und Licht die Spirale hinunter. Man kann darauf sitzen, hindurchwaten und bis zum Stern klettern. Der Bilderring ist eigene Malerei in der Art des Originals. Ventil und Reparaturstelle stehen knapp fünf Meter weiter südlich. 4,5 MB, auf NIEDRIG 1,6 MB, geladen erst am Platz
* **Baustellen am Alexanderplatz:** Lichtmast, Betonmischer, Kabeltrommel, Zementsäcke und Absperrungen mit Warnlampen als echte Modelle statt einfacher Kästen, dazu ein Gerüst mit zwölf Etagen vor der Fassade, das nach ihrer Reparatur herunterfährt. 1,8 MB, geladen nur, wo noch gebaut wird
* **Licht Stück für Stück:** Wo jemand repariert, laufen Lichter über den Boden zu den Laternen, eine Lichtkante klettert die Häuser hinauf, und Fenster, Läden, Bäume und Menschen kommen dort langsam zurück. Ohne Film, für alle gleichzeitig, und es bleibt hell. Jede weitere Reparatur an derselben Stelle reicht weiter
* **Dein Berlin** als Seite im Bürgeramt: eigenes Licht, besuchte Orte und alles, was schon geschafft ist. Dazu eine Anzeige auf dem Platz mit Kette und nächster Stelle und goldene Lichter auf der Karte
* **Gendarmenmarkt nach echtem Vorbild:** Französischer und Deutscher Dom mit ihren Kirchen, das Konzerthaus und das Schillerdenkmal sind neu gebaut, nach den amtlichen Maßen und Fotos. Säulen, Giebel mit Figuren, Kuppeln mit goldenen Statuen, Apollo im Greifenwagen, Löwen an der Treppe. Treppen und Säulenhallen sind begehbar. Auf NIEDRIG einfacher
* **Figuren auf den Domkuppeln:** Triumphierende Religion (Französischer Dom) und Siegende Tugend (Deutscher Dom) in Blender neu gebaut, nach Fotos der Originale: Gesicht, Haar, Hände, Faltenwurf, Palmzweig, Buch, Weltkugel mit Schlange. Vergoldetes Metall mit Spiegelung, von vier Strahlern beleuchtet. Laterne, Kuppelrippen und Rosetten neu, dazu neue Steinfiguren auf Giebeln, Ecken und in den Nischen und Dächer aus Kupferbahnen. Nah und fern je ein Modell, 4,7 MB, auf NIEDRIG 2,4 MB, geladen erst am Gendarmenmarkt
* **Lichtshow am Konzerthaus:** Notenlinien, Equalizer, fallende Akten und Lichtringe im Wechsel. Mit reduzierter Bewegung steht das Bild still. Die Kirchen bleiben ruhig beleuchtet
* **Neuer Ladebildschirm:** Berlin bei Nacht von oben, aus 60 Aufnahmen des eigenen Spiels (`tools/luftbild`). Das Licht breitet sich vom Startplatz aus, so weit wirklich geladen ist. Die Stadt lässt sich dabei verschieben, vergrößern und antippen. Ersetzt die drei Standbilder
* **Kein Ruckeln nach dem Laden:** Alles in Sichtweite wird vor dem ersten Schritt geladen, gebaut und einmal in jede Richtung gezeichnet, höchstens 60 Sekunden lang. Danach läuft die Welt hinter dem Ladebild schon weiter, bis auch Passanten, Gegner, Schwebewagen und Luftschiff da sind und die Bilder gleichmäßig kommen (höchstens 20 Sekunden). Die Karte im Ladebild und die berechneten Texturen laufen in eigenen Hintergrund-Threads, Bilder werden neben der Seite entpackt, und die Stadt wird in kleinen Schritten gebaut Neue Shader entstehen danach neben dem Bild; was sie braucht, erscheint erst mit ihnen. Neue Stadtstücke werden über mehrere Bilder verteilt gebaut, und beim Ziehen der Karte bewegen sich alle Zeichen als eines
* **Neue Checkpoints:** Aufträge, Missionen, Rennen, Rallyes und Reparaturen haben jetzt Lichtvorhang, Bodenzeichen, Funken und Fernstrahl in einem Stück, darin ein eigenes Modell je Aufgabe aus Metall und Glas (14 Stück, alle selbst gebaut). Alle teilen sich zwei Shader, dadurch ruckelt es nicht mehr, wenn neue erscheinen
* **Große Karte mit zwei Ansichten:** **Satellit** (M) zeigt das echte Berlin von oben: Die Kamera steigt ohne Schnitt hoch und kommt mit M oder Esc genau dahin zurück, wo sie war. **Karte** (P) zeigt den gezeichneten Plan. Oben rechts wechselt man, Ausschnitt und Auswahl bleiben dabei gleich. Beide kann man mit Maus, Finger, Pfeiltasten oder Controller frei verschieben und zoomen, und beide haben Orte, Gegner, Route, Taxi und Aufträge. In Satellit gehen Laufen, Fahren und Fliegen weiter. Auf dem Handy öffnet der Pfeil an der Minikarte Satellit und ein Tipp auf die Minikarte den Plan
* **Stadtfortschritt:** Zwölf Stufen von 0 bis 100 %. Es zählen Gegner (30), Arenen (20), Auftragsarten (15), besuchte Orte (15), Geheimnisse (8), Akten (7) und Dachpartys (5). Orte, Arenen, Dachpartys und Aufträge öffnen Stufe für Stufe, vorher zeigt die Karte ein Schloss. Ab 25 % stehen alle Akten auf der Karte, ab 55 % ungefähr auch die Geheimnisse. Was jemand schon besucht oder gewonnen hat, bleibt offen. Orte der Stille sind immer offen und zählen nicht
* **Kartenfilter:** Mit F, R3 am Controller oder dem Knopf Filter lassen sich 16 Dinge auf großer Karte und Minikarte einzeln ein- und ausblenden. Der Ausschnitt bleibt dabei stehen, die Wahl gilt für dieses Gerät
* **Auftragssäulen:** Zehn feste Stellen in der Stadt geben je eine Auftragsart aus
* **Neuer Lieferroboter:** In Blender neu gebaut nach einer Vorlage mit sechs Ansichten: weiße Platten, schwarzes Visier, Solardach, Mast mit Rundumlicht und Fahne, zwei Kameras, Licht rundum und sechs Stollenreifen mit Leuchtringen. Alle Bewegungen sind neu: Räder rollen ohne zu rutschen und folgen jeder Bordsteinkante, der Körper federt beim Anfahren, Bremsen und in Kurven, die Augen blinzeln, folgen Dir und freuen sich, Blinker und Bremslicht gehen mit, die Fahne liegt im Fahrtwind. Mitspieler sehen dasselbe. Auch die Verwandlung zum Taxi und das Gesicht im Gespräch passen dazu
* **Verwandlung zum Taxi neu:** Statt wirbelnder Platten klappt der Roboter das echte Auto aus sich heraus, in rund 60 Teilen, die auf eigenen Bahnen schwingen, einrasten und an den Fugen leuchten: Boden, Seiten, Front und Heck, Dach. Zurück geht es genauso. Alle in der Nähe sehen dasselbe
* **Reichstag komplett neu gebaut:** Das ganze Haus auf dem amtlichen Grundriss und nach Fotos: Westportal mit sechs Säulen, Giebelrelief und Freitreppe, Bogenfenster zwischen Halbsäulen, vier Ecktürme mit Figuren und Löwenköpfen, Ost-, Nord- und Südseite mit Pilastern, Quadersockel, Zahnschnitt und Konsolen am Gesims. Hinter jedem Fenster liegt ein Raum mit Tiefe, warme Strahler beleuchten den Stein von unten. Oben eine begehbare Dachterrasse mit Glasdächern über den Innenhöfen, Restaurant, Solarfeldern, Lüftungstechnik und Geländer. Ein Aufzug am Westportal fährt hinauf
* **Reichstagskuppel nach echtem Vorbild:** 39 m breit und 23 m hoch, mit 24 Rippen, 17 Ringen und 408 einzelnen Glasscheiben, die sich wie Schuppen überlappen und Himmel und Stadt spiegeln. Innen der Kegel mit 360 Spiegeln, in denen man Boden, Rampen und Nacht sieht, der Sonnenschutz, der langsam herumwandert, zwei Rampen als Doppelspirale mit Besuchern, die Plattform mit runder Bank und die offene Spitze. Das Licht kommt aus dem Saal unter dem Glasboden. Beide Türen und beide Rampen sind begehbar, das Glas hält Spieler und Fahrzeuge auf
* **Siegessäule:** Neu gebaut mit Granitsockel, Bronzereliefs, Säulenhalle mit Glasmosaik, vergoldeten Rohren und einer neuen Viktoria. Dazu eine Lichtshow von 90 Sekunden, für alle gleichzeitig
* **Figurenwahl mit eigener Bühne:** LED-Wand mit einem Lichtzeichen je Figur, das sich beim Auftritt aufbaut, bewegte Scheinwerfer, spiegelnder Boden, Lichtring und die Dinge aus den Spezialangriffen in groß: Windräder, Goldbarren, Bierkrüge, der lange Tisch. Der freie Platz des Gegners leuchtet schon. Alles entsteht im Code, es kommt keine Datei dazu
* **Das goldene Sparschwein ist los:** Alle siebeneinhalb Minuten passiert auf einem von neun Plätzen etwas für alle, reihum eines von drei Ereignissen. Beim ersten bricht ein goldenes Roboter-Sparschwein aus und rennt drei Minuten lang im Kreis. Eine Lichtsäule, die Karte und eine Anzeige zeigen, wo. Jeder Treffer füllt es, je mehr mitspielen, desto mehr passt hinein. Voll tanzt es, spuckt Münzen und fliegt davon, und wer getroffen hat, bekommt 40 Credits, höchstens zwölfmal am Tag. Sonst springt es ins Haushaltsloch. Alle in der Stadt jagen dasselbe Schwein; gemeinsam zählen braucht den neuen Server, allein geht es ohne
* **Aktensturm:** Beim zweiten schwebt ein riesiger Aktenkoffer über einem der neun Plätze herab, platzt auf und lässt leuchtende Geheimakten regnen. Jede fällt für alle an derselben Stelle, eine Lichtsäule zeigt sie, und wer sie fängt, zählt für alle mit. Sind es genug, wirbelt das Papier zusammen und ein haushoher Stempel kracht vom Himmel: ERLEDIGT. 40 Credits wie beim Sparschwein, beides zusammen höchstens zwölfmal am Tag; der Server bleibt unverändert
* **Da steppt der Bär:** Beim dritten landet ein fünf Meter hoher Roboterbär auf seinem Kassettenrekorder, mit Goldkette, Kopfhörern und Turnschuhen. Alle acht Sekunden zeigt sein Bauchbildschirm eine der vier freien Gesten, und er macht sie im Takt der Musik vor. Wer sie in seiner Nähe nachmacht, schickt ihm Noten, und er leuchtet von den Füßen her auf, für alle gleich. Bis zu 30 Leute stehen um ihn herum und tanzen mit. Leuchtet er ganz, gibt es 40 Credits, sonst schläft er ein
* **Schwebewagen neu gebaut:** Eigenes Modell aus Blender mit Glaskuppel, Innenraum, Steuerhorn, Anzeigen für Tempo und Höhe, Flügeltüren und vier Rotoren, in zwei Stufen für nah und fern (1,6 MB, geladen erst nach der Stadt). Im Verkehr am Himmel sitzt jetzt ein Pilot. Man geht hin, die Tür klappt hoch, man steigt ein und am Boden wieder aus, und alle anderen sehen das. Auf dem zweiten Sitz fliegt jemand mit; wer oben aussteigt, schwebt sanft hinunter
* **Luftschiff neu gebaut:** Gondel aus Blender mit Lounge, Bar und Brücke, vier Triebwerke mit drehenden Propellern, in zwei Stufen für nah und fern (2,9 MB, geladen erst nach der Stadt). Die Hülle hat Rippen, Nähte, Positionslichter und den Schein von Laufschrift und Kabine. Wer fliegt, sitzt für alle sichtbar am Steuerrad und hat dort die eigene Sicht; sonst steuert ein Kapitän
* **Mitfliegen in der Lounge:** Schwebt ein Luftschiff, das ein Mitspieler fliegt, langsam über einem, holt E im Lichtstrahl hinauf. Bis zu 16 Gäste haben jeder einen festen Sofaplatz, der bei allen derselbe ist, schauen von innen hinaus und schweben beim Aussteigen im Strahl wieder hinunter. Braucht den neuen Server; ein älterer bietet es nicht an. Drinnen regnet es nicht mehr, und Lichtstrahlen haben weiche Ränder
* **Passanten und Baustellen:** Alle gehen um Gerüststangen, Absperrungen und Maschinen herum, solange sie dort stehen, statt hindurch. Verschwindet die Baustelle, ist der Weg wieder frei
* **Lichterteppich:** Über den Dächern lichtet sich der Dunst, und jede Straße der Stadt ist eine Lichterkette mit fließendem Verkehr: rund 13.000 Lampen, ein Lichtband je Straßenstück und Autos auf festen Reihen, alles in drei Zeichenaufrufen und erst geladen, wenn jemand hoch genug ist. Der ferne Boden zeigt Spree, Parks und Plätze aus dem Stadtplan; das Licht folgt dem Zustand der Viertel
* **U-Bahn unter Berlin:** 18 begehbare Bahnhöfe auf drei Linien mit Tunneln dazwischen. In der Stadt stehen 18 Eingänge mit Treppen, unten geht es ohne Ladebild weiter: In der Mitte des Gangs wechselt das Spiel in einem Wimpernschlag zwischen Stadt und Untergrund. Halle, Licht und Farben sind je Bahnhof verschieden, an Umsteigebahnhöfen führt eine zweite Treppe zur anderen Linie. Karte und Minikarte zeigen die Eingänge, unten zeigt die Minikarte das Netz. Mitspieler sieht man nur auf derselben Seite. Wer unten aufhört, beginnt am nächsten Eingang
* **U-Bahn-Züge:** Auf jeder Linie fährt in beiden Richtungen alle 64 Sekunden ein Zug mit vier begehbaren Wagen, nach demselben Fahrplan für alle. Türen, Einsteigen, Mitfahren und Aussteigen gehen ohne Taste, man läuft einfach. Tafeln am Bahnsteig, eine Anzeige neben der Minikarte und Züge auf der Minikarte zeigen, was kommt. Eigene Geräusche für Fahrt, Motor, Bremsen, Türen, Warnton und Hupe; Ansagen spricht der Sprecher des Browsers, wenn er in den Einstellungen an ist. Mitspieler stehen im Wagen da, wo sie wirklich stehen. Wer auf den Schienen steht, weicht aus. Das Modell ist in Blender gebaut (2,8 MB) und wird erst unten geladen
* **Fahrgäste in der U-Bahn:** Auf den Bahnsteigen und in den Zügen sind Leute unterwegs, jeder mit eigenem Weg: die Treppe herunter, warten (im Stehen oder auf der Bank), einsteigen, Platz nehmen, vor dem Ziel aufstehen, aussteigen und hinauf in die Stadt. Alles folgt allein aus der Uhrzeit, deshalb sehen alle Spieler dieselben Leute, ohne dass etwas übertragen wird. Es sind die Figuren der Stadt, ohne neue Dateien. Schwache Geräte zeigen ein Drittel davon. Bänke sind jetzt fest.
* **Bahnsteige eingerichtet:** Doppelbänke, der Kiosk „Späti unten“ und Automaten als eigene Modelle aus Blender (1,4 MB, geladen erst in der Nähe eines Bahnhofs) und acht leuchtende Plakate je Bahnhof mit erfundenen Sprüchen, alles in den Farben des Bahnhofs. Mit E hinsetzen (Energie kommt schneller zurück), am Kiosk oder Automaten kaufen. Fahrgäste setzen sich nicht auf den Platz, auf dem jemand sitzt
* **Rolltreppen in der U-Bahn:** An jedem Aufgang unter der Erde laufen zwei, rechts hinauf und links hinunter, mit Stufen, die aus dem Boden kommen und wieder darin verschwinden, laufenden Handläufen und Einstiegsplatten mit Pfeilen. Wer stehen bleibt, wird mitgenommen. Fahrgäste stehen auf ihnen, und alle Spieler sehen dieselbe Stufe an derselben Stelle. Ein leiser Motor und das Klacken der Stufen sind zu hören, je näher, desto lauter
* **Straßenmusik in der U-Bahn:** Auf sechs Bahnsteigen trommelt ein ausgemusterter Fahrkartenautomat mit Trichter-Kopf (eigenes Blender-Modell, 0,4 MB) eines von drei selbst geschriebenen Stücken. Arme, Kopf und Becken folgen dem Takt, und alle Spieler hören denselben. Über Gedenkorten spielt niemand
* **Ein Ort, den kein Plan kennt:** Irgendwo an der U6 brummt ein Automat im Takt. Dahinter liegt ein stillgelegter Bahnsteig mit Tanzfläche, Bar, Lichtshow und einem alten Zug als Lounge. Einmalige Belohnung vom Server, Getränke füllen die Energie
* **U-Bahn-Netz auf der großen Karte:** Die drei Linien liegen unter den Straßennamen, mit Bahnhöfen, Nummern und den fahrenden Zügen; mit dem Filter „U-Bahn“ schaltbar
* **Behoben: Uhr zwischen Spielern:** Der Server nannte seine Zeit nur beim Betreten. Hing ein Gerät in dem Moment beim Laden, gingen Züge, Autos und Passanten bei ihm dauerhaft nach. Jetzt schickt er sie mit jeder Bewegung mit (Server muss dafür neu gestartet werden)
* **Boden aus der Nähe:** Asphalt aus gebrochenen Steinen in Bitumen, mit Fahrspuren, offenen und vergossenen Rissen, Flicken und Gullydeckeln. Granitplatten mit eigener Farbe, Neigung, Rissen und abgelaufenen Kanten, buntes Kleinpflaster mit Sandfugen, Bordsteine mit sichtbarer Seite. Alles wird im Code berechnet, es kommt keine Datei dazu. Auf NIEDRIG bleibt der einfache Boden
* **Fassaden aus der Nähe:** Putz, Beton und Ziegel mit Körnung, Naturstein mit Poren, Travertin in Lagen, Haarrisse in altem Putz. Fugen haben eine Licht- und eine Schattenkante. Fensterrahmen und Sprossen haben je Haus eine eigene Farbe und ein Profil, statt das Muster der Wand zu zeigen, und werfen einen schmalen Schatten auf das Glas. Ebenfalls ohne neue Dateien; auf NIEDRIG unverändert
* **Haare der Passanten:** Das farbige Licht der Schilder zeichnet keine leuchtenden Kanten mehr um jede Strähne. Haare werden fast weiß und schwächer beleuchtet und behalten ihre Farbe; Haut und Kleidung sind unverändert. Gefärbte Haare sind grün bis blau, nicht mehr pink
* **Nichts flackert mehr:** Die Tiefe wird jetzt so gespeichert, dass sie auch in der Ferne auf den Millimeter stimmt (umgekehrte Tiefe mit 32 Bit; ältere Browser behalten die alte). Dadurch springen Bildschirme an Hauswänden, ihre Spiegelbilder und ferne Flächen nicht mehr hin und her. Lampenbänder über den Läden, Leuchtschilder, Laufschriften, Dachlaser und Regentropfen auf Schaufenstern werden zu einem ruhigen Schein, bevor sie feiner als ein Bildpunkt sind. In der U-Bahn stehen Schatten und Bodenspiegelung still, ein Feuerwerk blitzt die Häuser nicht mehr schlagartig an, und die Tropfen der Lichtbrunnen springen nicht mehr Häuser, die zum Teil ineinander stehen und sich eine Wand teilen (rund 4000 Stellen), wechseln sich dort nicht mehr ab.
* Behoben: Der Film beim Taxi und die Kamera auf der Hochbahn wurden von der normalen Kamera überschrieben. Neue Figuren und Häuser halten das Bild nicht mehr an, wenn sie zum ersten Mal zu sehen sind
* Admin: Vorschau aller Stufen und einzelner Reparaturen nur für sich, die ganze Verwandlung als Film, Stufe für alle setzen. Postfach nach Viertel gefiltert, schlecht bewertete Orte zuerst
* **Karte räumt auf:** Weit herausgezoomt liegt kein Name mehr auf einem anderen. Wichtige Orte haben Vorrang, was keinen Platz hat, erscheint beim Heranzoomen, und beim Schieben ändert sich nichts. Mehrere „NEU“-Zeichen an einer Stelle sind ein Zeichen mit Zahl, ein Klick darauf zeigt die Liste
* Behoben: Auf dem ersten Weg zum Gendarmenmarkt blieb das Bild zweimal stehen, bis zu 1,2 Sekunden lang. Schuld waren die Kampfarena, deren Shader mit jedem neuen Stück Stadt neu entstanden, und der U-Bahn-Eingang. Beide werden jetzt beim Laden der Stadt vorbereitet, das längste Bild auf dem Weg dauert noch 0,1 Sekunden
* Behoben: Wer in Berlin von Niedrig auf eine höhere Grafikstufe wechselte, sah Mosaik und Reliefs der Siegessäule bis zum Neuladen in halber Auflösung. Sie werden jetzt beim Wechsel neu gezeichnet
* Behoben: In der Lounge des Luftschiffs ragten Regentropfen durch den Boden, im Schnitt sechs in jedem Bild. Jetzt ist es dort trocken
* Behoben: Stand auf dem Handy gerade ein Hinweis über der großen Karte, ließ sie sich dort nicht mit zwei Fingern vergrößern. Der Hinweis fängt die Finger nicht mehr ab
* Behoben: Auf dem Handy im Querformat lagen die unteren Schilder am linken Rand unter dem Steuerknüppel, zum Beispiel der Name eines Mitspielers. Jetzt stehen die Schilder nebeneinander
* Behoben: Fingen zwei Spieler beim Aktensturm dieselbe Akte gleichzeitig, zählte der Server sie doppelt. Jede Akte zählt jetzt nur einmal und verschwindet bei allen, auch bei denen, die später dazukommen. Braucht den neuen Server

## 0.18.0 – 31. Dezember 2026

* **Audio 2.0:** Oberfläche, Kampf, Musik und Orte klingen komplett neu: Strom, Stahl und tiefe Bässe statt Orchester. Tritte und Schläge unterscheiden sich, leicht und schwer auch, dazu Konter, harte Blocks und Stürze. Jede Figur hat eigene Klänge für ihre Techniken und für den Moment, in dem Du sie wählst
* **Neue Musik:** Fünfzehn neue Stücke mit eigenen Instrumenten. Im Menü läuft die Musik über alle Bildschirme weiter und macht nach einem Ausflug dort weiter, wo sie war
* **Berlin klingt je nach Viertel:** Regierungsviertel, Pariser Platz, Hauptbahnhof, Potsdamer Platz, Friedrichstraße, Alexanderplatz, Kreuzberg, Museumsinsel und Tiergarten haben eine eigene Mischung aus Verkehr, ferner Menge, Industrie, Reklame und Sirenen, mit weichen Übergängen. Auch die Musik öffnet und schließt sich mit dem Viertel. An Gedenkorten bleiben Wind und Regen
* **Ton einstellen:** Eigene Regler für Musik, Oberfläche, Kampf, Spezialeffekte, Umgebung und Stimmen, ein Schalter für stumm, der Deine Regler nicht verstellt, und „Sparsamer Klang“ für schwache Geräte
* Behoben: Zurück mit Escape oder am Controller war stumm, nur der Knopf hatte einen Ton
* **Richtig am Steuer:** In allen zehn Autos und auf Roller, Rad, Motorrad und Schwebebike sitzt Deine Figur jetzt wirklich, mit Händen am Lenkrad und Füßen an den Pedalen. Von innen gibt es Armaturen, Tacho, Schalthebel, Spiegel und freie Sicht. Mitspieler sehen genau dasselbe
* **Führerstände:** In Wassertaxi, Polizeiboot und Straßenbahn sitzt die Figur sichtbar am Steuer, mit Steuerrad, Gashebel, Kompass oder Fahrerpult, Sitzreihen und echten Scheiben. Figur und Boot schaukeln gemeinsam auf dem Wasser. Mitspieler sehen dasselbe
* **Aussteigen bei Mitspielern:** Wer aus einem stehenden Auto oder Boot stieg, wurde bei anderen nach einem Augenblick wieder sitzend gezeigt. Jetzt sieht man die Bewegung bis zum Ende.
* **Handy und Ansichtswechsel:** Schmaler Tacho auf Touch-Geräten; die Kamera startet beim Verlassen der Ich-Ansicht hinter dem Fahrzeug statt mitten darin und steigt über das Dach, wenn dahinter kein Platz ist.
* **Bremshebel, die sich bewegen:** An allen vier Zweirädern folgen sie der Bremse, auch bei Mitspielern.
* **Innenspiegel, der spiegelt:** Alle zehn Autos haben in der Ich-Ansicht einen Spiegel mit echtem Bild der Stadt hinter dem Auto (ab mittlerer Grafik, nur für das eigene Auto, nicht in jedem Bild neu).
* **Lenker in der Ich-Ansicht:** Alle vier Zweiräder haben Griffe, Bremshebel und eine Anzeige, deren Balken mit dem Tempo aufleuchten. Die Figur sitzt in der eigenen Sicht nur so weit aufrecht, wie ihre Arme reichen; andere sehen sie wie bisher.
* **Einstieg in die Straßenbahn:** Steht die Bahn, fährt eine Stufe aus, die Seitentür öffnet sich, und die Figur geht durch die Tür zum Führerstand bis auf den Fahrersitz; hinaus denselben Weg. Mitspieler sehen es. Eine fahrende Bahn wird wie bisher sofort übernommen.
* **An Bord gehen:** Vom Ufer springt die Figur aufs Deck, geht durch eine Schiebetür in die Kabine und setzt sich ans Steuer; beim Aussteigen denselben Weg zurück. Große Figuren bücken sich. Mitspieler sehen dieselbe Bewegung. Ist das Ufer zu weit weg oder zu hoch, geht es wie bisher ohne Weg.
* **Beifahrer:** Steht ein Mitspieler mit dem Auto, stell Dich daneben und drück E: Du steigst durch die rechte Tür ein, fährst mit und steigst mit E wieder aus. Alle sehen es. Ein Platz je Auto, der Rennwagen hat keinen. Auf dem Motorrad und dem Schwebebike sitzt Du hinten auf und hältst Dich fest. Im Boot ist auf den Bänken Platz für zwei, in der Straßenbahn für vierzehn; braucht den neuen Server
* **Ein- und Aussteigen:** Tür auf, rein, Tür zu: Deine Figur geht zur Fahrertür, öffnet sie, duckt sich, setzt sich und zieht die Tür zu. Beim Rennwagen klappt sie nach oben. Auf Motorrad, Rad und Roller schwingt sie das Bein über den Sattel. Aussteigen geht genauso, und Mitspieler sehen alles.
* **Dachpartys:** Auf zehn großen flachen Dächern wird gefeiert: Tanzfläche aus Licht, DJ-Pult mit Lichtwand, Bar, Boxentürme, Lichterketten, Spiegelkugel und Strahler, die man aus der halben Stadt sieht. Gäste tanzen, klatschen, trinken und lachen, für alle Spieler gleich. Am leuchtenden Eingang fährt mit **E** ein Aufzug hinauf und wieder hinunter. Die Musik wird im Spiel berechnet, von der Straße hört man nur den Bass. Zu finden auf Karte, Minikarte und in der Ortsliste für Admins. Gedenkorte, Kirchen und Botschaften bleiben still
* **Fernsehturm und Dom:** Fernsehturm und Dom neu gebaut: Die Kugel spiegelt aus tausend Stahlfacetten, Licht klettert den Schaft hinauf, hinter den Fenstern sitzen Gäste. Der Dom hat eine Fassade aus Sandstein mit Portal und bunten Bogenfenstern, und seine Kuppeln stehen da, wo sie hingehören. Vorher hingen die vier Ecktürme des Doms neben dem Gebäude in der Luft
* **Der Dom im Licht:** Ein geschlossenes Dach aus Kupfer führt jetzt bis zur Kuppel hinauf, wo vorher eine schwarze Fläche lag. Warme Strahler beleuchten Mauern, Gesimse und Kuppeln, und die bunten Fenster leuchten
* Admin: Credits für das eigene Profil, in Berlin unter Admin, Welt und auf der Admin-Seite. Jede Gabe steht im Kassenbuch.
* Behoben: Eine Figur, deren Bewegung einmal nicht berechnet werden konnte, blieb danach für immer stehen und hielt das Bild auf. Sie fängt sich jetzt mit dem nächsten Bild.
* Behoben: Riesige graue Dreiecke flackerten hinter der Stadt, je länger man spielte, desto größer. Es waren leere Plätze der Fahrzeug-Effekte, die als Zettel gezeichnet wurden.
* **Zehn Arenen:** In jedem Viertel steht eine Kampfarena unter freiem Himmel mit eigenem Bühnenbild und eigener Regel: Lichtwände, die zurückwerfen, Heilung durch Treffer, eine Bühne, die schrumpft, fallende Akten, wenig Schwerkraft, Strom im Boden, 40 Sekunden bis zur Abfahrt, ein wandernder Lichtkegel, Böen und schnelle Energie. Je Arena warten fünf immer stärkere Gegner, jeder Sieg bringt eine Medaille. Credits gibt es je Arena einmal am Tag. Karte und Minikarte zeigen alle Arenen, die Navigation führt hin
* **Jedes Auto fahren:** Unter ein Auto stellen, E drücken, einsteigen. Alle zehn Arten fahren sich anders, vom Rennwagen bis zum Linienbus, und bleiben für alle dort stehen, wo Du sie abstellst
* **Neue Fahrphysik:** Gas, Bremse, Rückwärtsgang, Handbremse zum Driften und Turbo mit Umschalt. Dazu Leuchtspuren, Funken, Gischt, fliegende Formulare, Tacho, Dreck, Kratzer, Regentropfen und Aufkleber
* **Echter Lack:** Alle Fahrzeuge spiegeln die Stadt um sie herum: Metallic-Lack mit Klarlack, spiegelnde Scheiben, Tropfen, Fugen und Turbinenräder statt Leuchtscheiben. Das gilt für alle zehn Autoarten, Zweiräder, Schwebebike, Straßenbahn, Hochbahn und Boote. Auf NIEDRIG ist die Spiegelung vereinfacht
* **Fahrzeuge mit Technik:** Federung für Nicken, Neigen und Landen; Gänge mit Schaltpause, Ganganzeige und Motorton; wer in der Kurve hart bremst, hat weniger Halt. Vorderräder lenken, alle Räder rollen und bleiben unten, wenn die Karosserie federt. Hinter den Scheiben ein Innenraum mit Sitzen, Fahrer, Lenkrad und Anzeigen. Gebackene Schatten in Fugen und Radkästen, Licht der Straße von der richtigen Seite, Perlmuttlack. Glühende Bremsen, Dellen nach einem Aufprall, die sich langsam selbst flicken.
* **Berlin wird größer:** Die Stadt reicht jetzt bis zum Alexanderplatz mit Fernsehturm, Rotem Rathaus und Nikolaiviertel und im Süden über den Checkpoint Charlie und den Landwehrkanal bis nach Kreuzberg, zum Halleschen Tor und zum Oranienplatz. Anhalter Bahnhof, Jüdisches Museum und die Kirchen bleiben ruhig. Karte, Minikarte, Verkehr und Flugbahnen sind mitgewachsen
* **Zwölf neue Läden:** Eisdiele, Friseur, Apotheke, Uhren, Haifischbecken, Robotertiere, Lampen, Musik, Pfandhaus, Reisebüro, Fitness und Stempel
* **Aufträge auf der Straße:** Passanten und Roboter bitten um Hilfe: Eilpost auf Zeit, Amtsrallye durch sieben Tore, acht Unterschriften und das Fundbüro, bei dem nur warm oder kalt hilft. Jeder Auftrag bringt 30 Credits
* **Lichtshow auf Stein:** Konzerthaus, Zeughaus, Oper, Museen, Ministerien und viele Steinhäuser tragen große Projektionen: Aktenregen, goldene Risse, Lichtefeu, Uhrwerke und leuchtende Fensterbögen
* **Bürgeramt:** Mit **N** oder dem Knopf 🏛️ Masken, Farben, Muster, Zubehör, Titel und Verbesserungen kaufen und anziehen, auf dem Marktplatz mit anderen handeln und sehen, was die Stadt diese Woche gemeinsam schafft
* **Eigene Aufträge:** Spieler schreiben Aufträge füreinander aus. Die Belohnung wird vorher hinterlegt und erst ausgezahlt, wenn der Server das Ziel bestätigt
* **Arena besitzen:** Eine Arena kostet 800 Credits und gehört Dir sieben Tage sicher, danach bis jemand anders zahlt. Wer bei Dir kämpft, zahlt 10 Credits Eintritt, bis zu 8 davon bekommst Du
* **Credits auf dem Server:** Jede Buchung steht in einem Kassenbuch. Ohne Verbindung geht es im Browser weiter wie bisher
* **Melden und Ausblenden:** Mit **X** einen Spieler in der Nähe melden oder ausblenden
* **Mehrere Berlin:** Ist eine Stadt mit 20 Spielern voll, öffnet sich die nächste
* **Gesten:** Mit **G** oder dem Knopf 👋 winken, lachen, tanzen oder Muskeln zeigen. Wer in der Nähe ist, sieht es. An Gedenkorten geht nur Leises
* **Straßenbahn, Wassertaxis und Polizeiboote:** Am Alexanderplatz fährt eine leuchtende Ringbahn mit zwei Haltestellen, auf der Spree und den Kanälen sind zwölf Wassertaxis und die Entenpolizei unterwegs. Alle Spieler sehen dieselben
* **Neue Fahrzeuge:** Kehrmaschine, Wahlkampfwagen mit Bühne, Lautsprechern und neun Mikrofonen und ein Retro-Kleinwagen mit Gepäck auf dem Dach fahren im Verkehr mit. Am Straßenrand steht ein **Schwebebike**, mit dem man fahren kann. Andere Spieler sehen einen darauf
* **Namen in der Kämpferauswahl:** Auf Windows passen lange Namen und alle Werte wieder ganz ins Bild
* **Hochbahn:** Über Kreuzberg fährt die Linie U0 auf Pfeilern von der Möckernbrücke über das Hallesche Tor und die Prinzenstraße bis über den Stadtrand hinaus. Am gelben Schild einsteigen, mitfahren und an einem Halt aussteigen. Alle Spieler sehen dieselben Züge
* **Neue Töne:** Stadtbrummen, Wind, Regen auf Stein und Laub, Spree und S-Bahn, eigene Motoren mit Vorbeifahrt für jedes Fahrzeug und eine eigene Stimme für jede Figur
* **Ruhe an Gedenkorten:** An der Topographie des Terrors, in der Rosenstraße, am Gedenkort für Peter Fechter und an den Kirchen im neuen Teil leuchtet, wirbt und kämpft niemand
* **Navigation:** Auf der großen Karte einen Ort, einen Gegner, den laufenden Auftrag oder irgendeinen Punkt wählen und die Route starten. Sie folgt den echten Straßen, steht auf Karte und Minikarte, sagt die nächste Abbiegung an, legt Lichtpfeile auf die Straße und rechnet neu, wenn man anders läuft. An Gedenkorten leuchtet nichts
* **Navigation im Fahrzeug:** Wer fährt, folgt den echten Einbahnstraßen aus den Daten der Stadt, bleibt auf der rechten Straßenseite in der Spur des Verkehrs und wendet nur an Kreuzungen. Parkwege und Orte der Stille bleiben denen, die gehen. Beim Ein- und Aussteigen und nach falschem Abbiegen gibt es eine neue Route
* **Berlin im Norden und Westen:** Rund 70 % mehr Stadt: Hauptbahnhof, Charité, Spandauer Vorstadt mit Hackeschen Höfen und Neuer Synagoge, Rosa-Luxemburg-Platz mit Volksbühne, dazu der ganze Tiergarten mit Siegessäule, Schloss Bellevue, Haus der Kulturen der Welt, Botschaftsviertel und Lützowplatz. Alles mit echten Grundrissen und Höhen. An Synagogen, Friedhöfen, Kirchen und Gedenkorten bleibt es ruhig
* **Mausrad:** Drücken gibt in Berlin den Mauszeiger frei, noch einmal drücken fängt ihn wieder ein
* **Admin Center:** In Berlin in Bereiche geteilt, mit Suche nach Orten, Arenen und Geheimnissen und einem Rückweg zum letzten Ort. Die Admin-Seite hat Reiter, eine Suche im Feedback und eine lesbare Statistik
* **Schneller geladen:** Die Weltstücke sind ein gutes Drittel kleiner gepackt
* **Geheimnisse:** Zwanzig versteckte Dinge in allen Vierteln, von der Telefonzelle mit Warteschleife bis zum Kanal, der wieder da ist, wenn man den Stöpsel zieht. Kein Pfeil führt hin. Rätsel, Funde und eine Belohnung für jedes ganze Viertel stehen im Bürgeramt unter Geheimnisse. Wer eins auslöst, zeigt es allen in der Nähe
* **Sechs neue Aufträge:** Dienstwagenrallye durch acht Tore, Driftprüfung, Taxischein mit eigenwilligen Fahrgästen, Beweisfoto, Verdächtige Drohne und Spurensuche mit Rätseln
* **Boote und Straßenbahn fahren:** Am Ufer E drücken, dann legt das nächste Wassertaxi oder Polizeiboot an. Boote antworten langsam, treiben weiter und passen unter jede Brücke; ausgestiegen wird nur am Ufer. Die Straßenbahn fährt man von vorn: Gas, Bremse, Klingel. Alle Spieler sehen, wer fährt, und niemand bekommt dasselbe Fahrzeug zweimal
* **Selbst fliegen:** Schwebewagen und Paketdrohnen hoch über den Straßen kommen auf E herunter, das Luftschiff holt einen im Tiergarten in seinem Lichtstrahl hoch. Steigen mit der Leertaste, sinken mit C, am Controller A und B, auf dem Handy eigene Knöpfe. Jede Art fliegt sich anders, prallt an Häusern ab und bleibt über Gedenkorten weg. Alle Spieler sehen Fahrzeug, Höhe und wer fliegt
* **Spree bis zum Stadtrand:** Die Boote fahren jetzt auch im Westen bis hinter Schloss Bellevue und auf dem Landwehrkanal, und südlich vom Hauptbahnhof fahren Autos
* **Was ist neu:** Ein Klick auf die Version im Hauptmenü zeigt, was die letzten Updates gebracht haben
* **Filme:** Jede der zehn Arenen stellt sich beim ersten Kampf mit einem eigenen kurzen Film vor, der ihre Regel in Aktion zeigt. Der fünfte Sieg und der Kauf einer Arena bekommen einen Triumph mit Konfetti in ihren Farben. Siebzehn berühmte Orte sind auf sieben verschiedene Arten neu gefilmt. Jeder Arenenfilm kommt einmal, jeder Film lässt sich sofort überspringen, und wer reduzierte Bewegung eingestellt hat, sieht ruhige Bilder ohne Blitze
* **Verkehr:** Die Autos der Stadt halten sich jetzt an echte Einbahnstraßen, nur am Großen Stern fahren sie wie bisher. Kein Auto bleibt mehr für immer stehen: Vorher verkeilten sich nach einigen Minuten bis zu fünfzig von ihnen an engen Kreuzungen
* **Echte Natur:** Bäume und Büsche sind neu: acht Baumarten und vier Buscharten mit eigenen Blättern, Kronen, Ästen und Rinde mit Rissen, Astlöchern und Moos. Rasen und Wiesen bestehen in der Nähe aus einzelnen Halmen, die sich beim Durchlaufen teilen. Böen laufen als Welle über Gras, Büsche und Bäume. Hecken stehen an Parkwegen und vor Häusern, Pflanzkübel am Straßenrand. Das Laub folgt dem Monat. Auf NIEDRIG gibt es neue Farben, Blätter und Büsche als Bilder, aber keine Halme. Die Wiesen leuchten nicht mehr türkis

## 0.17.0 – 29. Dezember 2026

* **Der Sieger in 3D:** Vor jedem bewerteten Gebäude schwebt groß das Emoji, das dort gerade vorn liegt, mit einer eigenen Lichtshow in seinen Farben. Überholt ein anderes, wechselt die Figur für alle
* **Rechte Maustaste:** Im Spiel klappt kein Menü des Browsers mehr auf. Nur in Textfeldern bleibt es, zum Einfügen

## 0.16.1 – 29. Dezember 2026

* **Taxi für alle sichtbar:** Ruft jemand ein Cyber-Taxi, sehen alle in der Nähe, wie sich der Roboter verwandelt, wie das Taxi wartet, abhebt und landet und wie wieder ein Roboter daraus wird. Durch ein fremdes Taxi läuft niemand mehr hindurch

## 0.16.0 – 29. Dezember 2026

* **Orte bewerten:** Mit **B** oder dem Knopf 👍💡 gibst du jedem Gebäude und jedem Platz in Berlin eine Reaktion. Der aktuelle Stand schwebt dort für alle sichtbar in der Luft
* **Deine Ideen für Berlin:** Hinterlasse an jedem Ort, was man dort bauen könnte, bis zu fünf offene Ideen. Sie kommen mit dem Ort beim Entwickler an, und du siehst, was daraus wird
* **Kämpfe der anderen:** Prügelt sich jemand auf der Straße oder kämpft gegen einen Gegner oder einen anderen Spieler, sehen es alle in der Nähe, mit Namen und Lebensbalken
* **Zuschauen:** Neben einem fremden Kampf bringt dich **E** mitten ins Publikum. Wer losläuft, schaut nicht mehr zu

## 0.15.0 – 29. Dezember 2026

* **Ein Berlin für alle:** Wer online zusammen durch die Stadt geht, sieht dieselben Passanten an denselben Stellen. Wird jemand umgehauen, fällt er bei allen. Auf schwachen Geräten sind es weniger, aber dieselben
* **Derselbe Verkehr:** Autos, Ampeln, Drohnen, Luftschiff und Feuerwerk laufen bei allen gleich, auch für den, der später dazukommt
* **Fahrzeuge am Straßenrand:** Nimmt sich jemand ein Motorrad, E-Bike oder einen E-Scooter, ist der Platz für alle leer, und wo es abgestellt wird, steht es für alle
* **Roboter, Tauben und Fuchs:** Auch sie sehen alle gemeinsam. Spricht jemand mit einem Roboter, hat er für die anderen gerade keine Zeit
* **Neue Version schneller da:** Ein Update wird jetzt auch in der Lobby geladen, nicht nur im Hauptmenü

## 0.14.1 – 29. Dezember 2026

* **Mitspieler fahren sichtbar:** Wer Motorrad, E-Bike oder E-Scooter fährt, im Cyber-Taxi fliegt oder auf einer Bank sitzt, wird von den anderen auch so gesehen. Im Taxi war man bisher für die anderen bis zur Landung verschwunden
* **Keine Sprünge mehr:** Hakt die Verbindung kurz, fahren und laufen die anderen gleichmäßig weiter
* **Weiter, wo du warst:** Wer Berlin verlässt und wiederkommt, steht an derselben Stelle

## 0.14.0 – 29. Dezember 2026

* **Berlin auf Englisch:** Wer das Spiel auf Englisch stellt, liest jetzt auch in der Stadt Englisch: Ladenschilder, Leuchtwände, Plakate, Imbisse, Automaten, Baustellen, Drohnen und Fahrzeuge, mit eigenen Witzen. Straßennamen, Späti, Currywurst und Döner bleiben, wie sie sind
* **Krassere Läden, Berlin:** Schaufenster haben ein Tor aus Licht, darüber läuft ein LED-Band mit Wellen, Pfeilen, Säulen oder Blöcken, und viele Eingänge haben ein leuchtendes Dach
* **Mehr Licht an den Häusern:** Häuser, die bisher dunkel waren, tragen eines von sechs Lichtkleidern: Rautennetz, Leiterbahnen, atmende Felder, Lichtregen, Pfeile oder Farbschleier. An den Gedenkorten bleibt es ruhig
* **Bildrate anzeigen:** Die Anzeige nennt jetzt auch den Grafikchip, der wirklich arbeitet, und die Zeit des Prozessors je Bild. So siehst du, ob der Browser die richtige Karte benutzt

## 0.13.0 – 29. Dezember 2026

* **Aufsteigen und losfahren, Berlin:** Motorräder, E-Bikes und E-Scooter am Straßenrand kannst du mit E benutzen. Gelenkt wird wie beim Laufen, Rennen gibt Gas. Wo du absteigst, bleiben sie stehen
* **Bänke:** Setz dich hin und ruh dich aus. Deine Energie kommt dabei schneller zurück
* **Essen und Trinken:** Imbissstände verkaufen Currywurst, Döner und Kaffee, Automaten Getränke und Riegel. Das kostet Credits und gibt Energie
* **Orte der Stille:** Dort wird nicht gefahren, du steigst vorher von selbst ab

## 0.12.0 – 29. Dezember 2026

* **Neue Fahrzeuge, Berlin:** Taxi, Auto, Flugauto, Lieferwagen, Limousine, Ordnungsamt und Doppeldecker haben neue, viel feinere Modelle im Cyber-Look: dunkles Metall, Neonlinien, die über die Karosserie laufen, und Turbinen statt Rädern
* **Robotaxi:** Der kleine Helfer verwandelt sich jetzt in ein rundum verglastes Robotaxi und behält dabei seine leuchtenden Augen
* **Am Straßenrand:** Cyber-Motorräder und E-Bikes mit leuchtenden Reifen, dazu neue E-Scooter
* **Behoben:** Wer direkt nach dem Losfliegen im Taxi noch einmal E drückte, hatte wieder die Karte vor sich und das Taxi blieb dahinter stehen

## 0.11.1 – 29. Dezember 2026

* **Schatten, Berlin:** Passanten werfen jetzt echte Mondschatten statt nur eines dunklen Flecks unter den Füßen. Das Mondlicht am Boden ist heller, damit man sie und den eigenen Schatten auch sieht. Gilt ab Grafikstufe „Mittel“
* **Rennen, Berlin:** Wer losrennt, anhält oder umdreht, geht nicht mehr für Sekundenbruchteile dazwischen. Die Füße zucken dabei weniger

## 0.11.0 – 29. Dezember 2026

* **Spielerprofil:** Vor dem Spielen gibst du einen Nickname ein, mehr nicht. Unter ihm wird dein Spielstand im ganzen Spiel gespeichert: Kämpfe, Story, Figur, Stil, Credits, Energie und Berlin. Was du bisher in diesem Browser gespielt hast, kommt mit
* **Passwort später:** Im Hauptmenü unter „Profil“ legst du ein Passwort fest oder änderst es und den Nickname. Mit Passwort kommst du auch auf anderen Geräten an deinen Spielstand
* **Ein Name überall:** In Berlin und in privaten Räumen sehen dich andere unter deinem Nickname
* Ist der Server nicht erreichbar, spielst du trotzdem. Das Profil folgt später

## 0.10.1 – 29. Dezember 2026

* **Menü in Berlin:** Escape, Start und der Pfeil oben links werfen dich nicht mehr aus der Stadt. Sie öffnen die Einstellungen, dort geht es mit „Weiterspielen“ zurück oder mit „Berlin verlassen“ ins Hauptmenü
* **Lobby vor Berlin:** Ist Berlin freigeschaltet, zeigt „Story Mode“ erst deine Figur und deinen Spielstand: besiegte Gegner, Energie, Geheimakten, Orte und Credits. Von dort startest du in die Stadt oder änderst deine Figur
* **Straßenkampf ohne Anfrage:** Mit F, Mausklick, B oder dem Knopf „Schlagen“ schlägst du auf der Straße einfach zu, und jeder weitere Druck setzt eine echte Kombo fort. Alle Kombos deines Stils gehen auch von Hand: J K U I wie im normalen Kampf, geduckt mit Rückwärts, Blocken mit L oder der rechten Maustaste. Am Handy erscheinen dafür fünf Knöpfe. Passanten kontern mit ganzen Kombos ihres eigenen Stils, blocken, taumeln, stürzen und stehen wieder auf. Manche holen Hilfe, andere rennen weg. Ein Sieg bringt 8 Credits und kostet 4 Energie, eine Niederlage kostet 15 Credits. Wer nur harmlos aussah, bringt 40. Am Denkmal und an den stillen Orten wird nicht gekämpft
* **Neue Passanten:** Drache, Bär, Cyborg und die anderen Fantasiefiguren laufen als Passanten durch die Stadt, je nach Grafikstufe bis zu drei zugleich
* **Zehn neue Menschen:** Zu den dreizehn bisherigen Passanten kommen zehn neue Gesichter mit eigener Kleidung
* **Mehr Leben:** Bis zu 40 Prozent mehr Menschen, verschieden groß, manche mit gefärbten Haaren, leuchtenden Streifen oder leuchtenden Sohlen
* **Lichterketten:** Zwischen vielen Laternen hängen bunte Lichterketten, die auch den Boden beleuchten

## 0.10.0 – 29. Dezember 2026

Berlin wächst nach Osten, und die kleinen Roboter helfen dir.

* **Neues Viertel:** Unter den Linden, Friedrichstraße, Gendarmenmarkt und Museumsinsel sind begehbar, mit Tafeln, Filmen und Zeichen auf der Karte. An der Neuen Wache und am Bebelplatz bleibt es still
* **Roboter als Helfer:** Wer einen anspricht, bekommt für Credits einen Tipp (5), eine Führung durch die Stadt (10), den Weg zum nächsten Gegner (10) oder zu einer Geheimakte (20). Der Roboter rollt voraus und wartet auf dich
* **Cyber-Taxi:** Für 40 Credits verwandelt sich der Roboter in ein fliegendes Taxi. Einsteigen, Ziel auf der Karte antippen, losfliegen. Bezahlt wird erst beim Abflug
* **Geheimakten:** Elf Akten liegen in der Stadt versteckt. Jede bringt einmal 30 Credits
* **Energie:** Ein Kampf in Berlin kostet 10, gegen Bosse und Maskierte 25. In 50 Minuten ist sie wieder voll, auch bei geschlossenem Spiel, oder sofort für 30 Credits beim Roboter. Alle Kämpfe im Menü bleiben frei
* **Admin-Center:** Der Haken für Berlin wirkt sofort beim Anklicken

## 0.9.4 – 29. Dezember 2026

* **Handy, Kampf:** Symbole statt Kürzel und eine Farbe je Aufgabe: Schläge blau, Tritte orange, Block, Dash und Sprung grün, Spezial und Ultimate gold. Schläge und Tritte liegen als Raute unter dem Daumen, die starken sind größer. Um das Ultimate füllt sich ein Ring. Kombo-Hinweise und Moveliste zeigen dieselben Symbole
* **Handy, Berlin:** Der Steuerknüppel ist zu sehen und kommt zum Daumen. Rennen, Springen und Perspektive sind runde Tasten, die Taste für einen Kampf erscheint nur, wenn jemand in der Nähe ist. Hochkant brauchen die Anzeigen oben zwei Zeilen statt vier
* **Einstellungen:** Die Extra-Taste zum Springen lässt sich einschalten, das Steuerkreuz nach oben springt auch. Wer die Tasten schon selbst angeordnet hat, behält Anordnung und Sprungtaste

## 0.9.3 – 29. Dezember 2026

* **Hauptmenü:** neues Stück „Machtwechsel“, ein ruhiger elektronischer Puls mit Kameraklicks und Richterhammer im Takt
* **Steuerung in Berlin:** Statt aller Tasten auf einmal steht oben immer nur eine Aufgabe. Wer sie erfüllt, bekommt einen Haken und die nächste, danach kommt sie nie wieder. **H** oder ein Klick unten zeigt alle Tasten
* **Credits:** Jeder Sieg bringt jetzt welche: 10 in den Spielmodi, 30 gegen einen Boss, 25 gegen Politiker in Berlin, 20 gegen andere Spieler. Training und Kämpfe zu zweit an einem Gerät zählen nicht. Der Kontostand steht im Hauptmenü, ausgeben kann man sie noch nicht
* **Admin-Center:** Ein Schalter öffnet Berlin für alle, ohne die zehn Story-Kämpfe, und nimmt das auch wieder zurück

## 0.9.2 – 29. Dezember 2026

Kämpfe gegen andere Spieler mitten in Berlin, neue Musik und Geräusche, ein neuer Lauf.

**Zusammen in Berlin**
* Wer vor einem anderen Spieler steht, kann ihn herausfordern. Nimmt der andere innerhalb von 20 Sekunden an, kämpfen beide sofort auf dem Gehweg, mit ihrer eigenen Figur und ihrem Kampfstil: eine Runde, 99 Sekunden. Niemand muss annehmen, und an den Mahnmalen geht es nicht
* Diese Kämpfe zählen noch für nichts: keine Credits, keine Statistik. Geht jemand mittendrin, ist der Kampf vorbei
* Oben in Berlin und in den Einstellungen lässt sich umschalten: online mit anderen oder offline allein. Offline wird nichts gesendet

**Musik und Geräusche**
* Drei neue Kampfstücke: „Straßenwahlkampf“ für Kämpfe in der Stadt, „Maskenball“ für Bosse und Maskierte und „Krisensitzung“, wenn in Berlin einer der drei Bosse gegenübersteht: tickende Uhr, ferne Sirene, Trommeln
* Unter den Geräuschen der Stadt läuft nachts leise „Nachtlinie“. An den Mahnmalen schweigt sie
* Die bisherigen Stücke haben elektronische Bässe und Trommeln dazubekommen. Schläge, Blocks, Gong und Menü klingen neu

**Bewegung und Licht**
* Neue Laufbewegung mit aufrechtem Körper und richtiger Flugphase
* Mondschatten laufen zum Rand hin weich aus. Vorher wanderte dort bei jedem Schritt eine harte Kante über die Wände

## 0.9.1 – 29. Dezember 2026

Berlin wird lebendiger: Bis zu 20 Spieler sehen einander in der Stadt, und Passanten lassen sich zum Duell fordern.

**Zusammen in Berlin**
* Bis zu 20 Spieler gehen gleichzeitig durch dieselbe Stadt und sehen einander mit Figur, Name und grünem Punkt auf der kleinen Karte. Oben steht, wie viele gerade da sind. Gegeneinander kämpfen kann man dort noch nicht
* Ist der Server nicht erreichbar oder die Stadt voll, geht man wie bisher allein
* Der Name der eigenen Figur ist dort für Fremde zu lesen. Grobe Beleidigungen ersetzt der Server durch „Spieler“, und im Datenschutztext steht, was übertragen wird

**Duelle mit Passanten**
* Wer vor jemandem steht, kann ihn provozieren. Zwei von drei kämpfen, die anderen haben eine Ausrede. Hinter etwa jedem siebten steckt ein maskierter, viel stärkerer Gegner
* Manche kommen von selbst und bitten um ein Duell, selten greift jemand nach einer Warnung an; wer rennt, entkommt. In den Einstellungen lässt sich das abschalten
* Dafür gibt es Credits, Startguthaben 100. Sie liegen nur im eigenen Browser, haben keinen Geldwert, und ausgeben kann man sie noch nicht
* An den Mahnmalen geschieht nichts davon

**Die Stadt**
* Abwechslungsreiche Fassaden mit eigenen Fenstern, Farben und Licht, dazu Wandbilder und Lichttürme
* Hinter den Schaufenstern liegen zwölf richtige Läden mit Tiefe, vom Bäcker, Späti und Buchladen bis zur Spielhalle und zu den Androiden „Berater 2.0“. Am Denkmal bleiben die Fenster still
* Über den Wiesen am Leipziger Platz formt ein Schwarm aus Lichtpunkten nacheinander §, €, JEIN und ein Herz, darunter tanzen Brunnen aus Licht

## 0.9.0 – 29. Dezember 2026

Berlin ist offen: Wer die zehn Kapitel der Story gewonnen hat, geht danach zu Fuß durch die Berliner Mitte und kämpft auf der Straße. Dazu elf erfundene Helden, Karten, Filme und Kampfstile. Noch nicht dabei sind Mitspieler in der Stadt, Duelle mit Passanten und Credits zum Verdienen und Ausgeben.

**Der Weg nach Berlin**
* Nach dem zehnten Kapitel führt der Knopf „Nach Berlin“ in die Stadt. Von da an geht es im Hauptmenü über „Story Mode“ direkt dorthin, die Kapitel stehen unten unter „Kapitel der Story“
* Wer die Story schon in einer früheren Fassung durchgespielt hat, kommt sofort hinein, solange der Spielstand noch im Browser liegt
* Wer zu früh kommt, landet bei der Story und erfährt, was noch fehlt
* Während die Stadt lädt, läuft ein kleiner Film mit drei Bildern aus Berlin und zeigt, wie weit es ist

**Die Stadt**
* Die Berliner Mitte aus amtlichen Vermessungsdaten, bei Nacht im Cyber-Stil: Neon, Lichtwände, schwebende Autos, Regen, ein Bären-Hologramm am Potsdamer Platz und Drohnen am Reichstag und auf festen Routen über den Straßen
* Das Brandenburger Tor, das Sowjetische Ehrenmal, das Kanzleramt, das Zeltdach des Sony Centers und der alte Verkehrsturm haben eigene Modelle
* Auf dem Brandenburger Tor wechseln sechs Lichtbilder, am Reichstag drei ruhigere. Hinter dem Tor steigt etwa alle zwei Minuten ein Feuerwerk auf, und nach einem gewonnenen Straßenkampf gibt es eine eigene Salve
* In HIGH und ULTRA spiegeln die Fenster die wirkliche Umgebung, dunkle Fenster zeigen Zimmer mit Möbeln und Vorhängen. In LOW und MEDIUM ist es ein weicher Verlauf
* Auf dem Pariser Platz und dem Potsdamer Platz zieht jeder Schritt einen Lichtring durch die Fugen des Pflasters
* Der Boden neben den Straßen ist geglättet: keine Baugruben und Erdhaufen, Brücken liegen über dem Wasser, Gehwege schließen an die Häuser an
* Am Holocaust-Mahnmal gibt es kein Neon, keine Werbung, keinen Verkehr und keine Kämpfe, und wer dort steht, sieht weder Lichtschau noch Feuerwerk. Das Stelenfeld ist begehbar. Auch am Sowjetischen Ehrenmal bleiben Neon, Lichtschau und der Klang der Stadt aus
* „Ruhige Darstellung“ gilt auch hier: kein Wetterleuchten, langsamere Lichtwände und Lichtbilder, ein ruhiger Bär, nur ruhiges Feuerwerk und keine Filme in der Stadt

**Leben auf der Straße**
* Passanten gehen allein, zu zweit und in Gruppen, reden, fotografieren, stehen an den Ständen an, weichen aus und sagen im Vorbeigehen kurze Sätze. Bei einem Straßenkampf stellen sie sich als Publikum im Halbkreis auf. An den Gedenkorten gehen nur wenige still vorbei. Die dreizehn Personen stammen aus der freien Microsoft Rocketbox Avatar Library ([ASSET_REGISTER.md](ASSET_REGISTER.md))
* Acht Stände für Currywurst, Döner und Kaffee, mit Dampf, Neonschild und einem Hologramm als Verkäufer
* Tauben, die auffliegen, wenn man näher kommt, Lieferroboter auf dem Gehweg und ein Fuchs im Tiergarten und vor dem Reichstag
* Die Stadt klingt nach dem, was gerade in der Nähe ist: Wind, Regen, Verkehr, Stimmen, die Spree, Stände, Schwebeautos, Sirene, Straßenbahnglocke, Bahnhofsdurchsage und Feuerwerk mit Echo. An den Gedenkorten bleiben nur Wind und Regen

**Straßenkampf**
* Alle fünfzehn Politikerinnen und Politiker stehen in der Stadt und lassen sich herausfordern. Gekämpft wird an Ort und Stelle, eine Runde ohne Zeitlimit
* Die Kampfkamera rückt vor Wänden, Bäumen und Masten näher, statt hineinzugeraten. Nach einer Niederlage liegt „Revanche“ auf der Bestätigungstaste
* Zwei Karten: eine kleine, die sich mit dem Blick dreht, und eine große (Taste M) mit bekannten Orten, Straßennamen und den Gesichtern der Gegner. Wer besiegt ist, trägt einen Haken

**Elf Helden**
* Sechs aus Fantasy und Cyber: die Siegesgöttin Viktoria, die Elfe Nyra, Balduin Bär, die Vampirin Gräfin Nox, der Drache Ignaz Glut und der Cyborg Kai 9
* Fünf aus dem politischen Zirkus: Direktor Drehtür, Fanny Farbenspiel, Marionetta Linientreu, Lutz Luftikus und Pierrot Sprechzettel. Sie sind erfundene Typen des politischen Betriebs und keine wirklichen Personen; ihre Namen, Sprüche und Angriffe sind die Witze
* Jeder hat drei eigene Spezialangriffe und ein Schlusswort. Gewählt wird beim ersten Besuch in Berlin („Wer bist du?“), später über den Knopf „Figur“ (Taste C, am Controller RB / R1) und in der Story unter „Figur bearbeiten“. Die selbst gestaltete Figur bleibt wählbar

**Kampfstile und Kombos**
* Die eigene Figur kämpft mit „Alle Kombos“ oder genau mit dem Können einer der fünfzehn Figuren. Bisher hatte sie drei Kombos
* „Techniken“ beginnt mit den Grundlagen, und lange Listen lassen sich danach filtern, womit eine Kombo beginnt. Im Training führt „Vorführen“ jede Kombo vor
* Der Kombo-Zähler zeigt und speichert jetzt die Kombo der Figur, die trifft

**Filme**
* In Berlin bei der Ankunft, bei der ersten Begegnung, nach einem Straßenkampf (bei einer Revanche mit gleichem Ausgang nicht noch einmal), an bekannten Orten und wenn alle besiegt sind
* In Arcade zu Beginn, vor den letzten drei Gegnern und am Ende, im Turnier zu Beginn und nach dem Sieg, in Survival am Ende. Alle lassen sich überspringen

**Menü und Bedienung**
* Nach „Weiter“ im Pausenmenü konnte das Bild für den Rest des Kampfes schwarz bleiben. Behoben
* Hochkant gehaltene Handys: Das Pausenmenü und „SCHLUSSWORT!“ passen auf den Bildschirm, auf dem Titelbild steht „Tippen“ nur noch einmal
* Hauptmenü: Wer gleich nach der Wahl eines Punkts Esc oder B drückt, bleibt im Menü. Vorher öffnete sich der gewählte Punkt einen Moment später trotzdem
* Am Controller führt auf Wartebildschirmen nur noch B zurück; vorher warf jeder Knopf ins Menü
* Der Story-Editor lässt sich auch mit einem Controller bedienen, solange die eigene Figur gewählt ist; vorher reagierte das Steuerkreuz dort nicht. Lange Namen brechen nicht mehr mitten im Wort um

**Admin, Server und Entwicklung**
* Admin-Cheats für Kampf und offene Welt, etwa Unverwundbarkeit, Zeitlupe, Fliegen und jede Kombo zum Zusehen. Nur für den Admin, nie in Online-Kämpfen; ein so gewonnener Kampf zählt nicht
* „Hinweise und Quellen“ nennt die Urheber der freien Teile an Helden und Passanten und die Herkunft der Stadtdaten
* Server: bessere Fehlerbehandlung, Grenzen für Verbindungen, beschädigte Daten werden aufbewahrt
* Browser-Tests laufen ohne Server und sind Bedingung für die Veröffentlichung, Server-Tests laufen mit, der Build braucht unter Windows eine statt neunzig Sekunden. Die Testfläche der Engine liegt unter `#/berlin/test`

## 0.8.5 – 29. Dezember 2026

Reste, die man beim Spielen merkt: Die Grafikstufe wirkt sofort, auf quer gehaltenen Handys stehen die Werte in der Auswahl, Beine und Requisiten stecken und springen weniger, und acht Figuren sind aus der Nähe sauberer.

**Grafik**
* Wer in der Pause eine andere Grafikstufe wählt, sieht sie, sobald die Einstellungen zu sind. Der Kampf wartet so lange und geht im selben Augenblick weiter. Bisher wechselten Schatten, Spiegelungen und Texturen erst im nächsten Kampf. Lässt sich die neue Stufe nicht laden, bleibt das Bild, wie es war, und ein Hinweis sagt das. Wer die Einstellungen noch einmal öffnet und schließt, versucht es erneut
* Verweigert der Browser nach einem Grafikverlust auch das neue Bild, gibt es jetzt „Kampf verlassen“. Der Hinweis passt auch auf die kleinsten Handys
* Auf dem Ergebnis geht es nach „Bild neu aufbauen“ mit Enter weiter. Vorher tat die Taste nichts, bis man eine Pfeiltaste drückte
* Start am Controller öffnet das Pausenmenü auch, während das Bild neu aufgebaut wird

**Auswahl und Training**
* Auf quer gehaltenen Handys stehen die acht Werte einer Figur unter ihrem Namen. Nur wenn der Bildschirm keine 320 Punkte hoch ist, fehlt der Platz; dann stehen sie über der Liste der Techniken
* Mit sehr großer Schrift behalten die Knöpfe der Auswahl im Hochformat ihre Beschriftung in einer Zeile
* „Training einstellen“ weicht auf kleinen Handys jeder Taste aus, auch wenn man sie verschoben oder für Linkshänder gespiegelt hat

**Bewegung**
* Nach einem Konter lassen Merz, Habeck, Söder und Trump Hammer, Brezel, Schranke und Golfschläger los, bevor der Gegenschlag kommt. Vorher liefen sie bis zu 30 cm tief durch den Verteidiger und lagen ihm teils vor dem Gesicht
* Beim Feger dreht sich die Figur auf dem Ballen eines Fußes. Vorher rutschte der Fuß in kleinen Schritten im Kreis
* Beim Kontern und bei Tritten, die treffen, springt niemand mehr für ein Bild zur Seite
* Ein gefangenes Bein macht dem Fänger Platz, wenn er antwortet. Vorher steckte es bis zu 28 cm in ihm
* Wer mitten im Laufen hochgeschleudert wird, dessen Fuß fliegt jetzt. Vorher sprang er in jedem sechsten Fall um mehr als 30 cm in einem Bild
* Weidel steht beim Gähnen über ihren Füßen, nicht mehr bis zu 7 cm daneben

**Figuren aus der Nähe**
* Weidel: Die hellen Streifen am linken Ärmel und die Zickzacklinien im Stoff sind weg
* Selenskyj: Die hellen, eckigen Linien auf Schulter und Rücken sind weg
* Wagenknecht: Der Spalt an der rechten Achsel ist zu, der Kragen hat keine Zacken mehr
* Lindner: Die dunkle Falte am rechten Ellbogen und die weißen Zacken neben Kragen und Hemd sind weg
* Lauterbach und Gysi: Die Flecken auf dem Hemdkragen sind weg
* Baerbock: Der hautfarbene Streifen am Kragenrand, der graue Fleck neben dem Revers und die Punkte am Hals sind weg
* Söder: Die dunkle, zackige Ecke unter der linken Kragenspitze ist aufgehellt

**Ton**
* Von der Musik bleiben nur die Töne im Speicher, die gebraucht werden. Das spart je Arena 14 bis 20 MB, und im Kampf wird nichts mehr nachgeladen

**Veröffentlichen**
* Eine neue Fassung geht erst online, wenn auch alle Browsertests bestanden sind. Bis 0.8.4 wartete das Veröffentlichen nur auf die schnelleren Prüfungen

## 0.8.4 – 28. Dezember 2026

Die Reste aus `KNOWN_ISSUES.md`, soweit sie sich hier beheben ließen: Kleidung der eigenen Story-Figur, Stellen an den Figuren, die aus der Nähe auffielen, Anhalten und Kontern, verlorene Grafik.

Nachtrag vom 29. Dezember 2026: Unter „Hinweise und Quellen“ steht jetzt das Impressum mit Name, Anschrift und E-Mail statt des Platzhalters.

**Eigene Figur der Story**
* Die Löcher in der Kleidung sind zu. In der Achsel klaffte eine gefaltete Tasche, beim weiblichen Körper bei allen drei Outfits, die Hose drang durch den Jackensaum, und der Schlitz hinten im Jackett stand offen
* Haut, die unter dem Stoff niemand sieht, ist weg und kann nicht mehr durchkommen. Im offenen Hemdkragen reicht sie jetzt bis unter den Stoff; vorher sah man an der Spitze des Ausschnitts ins Dunkle
* Der Ansatz des rechten Ärmels hat beim Anzug die Farbe der Jacke, nicht mehr die der Hose

**Figuren aus der Nähe**
* Bei Merkel, Scholz, Merz, Habeck, Söder, Putin und Trump liefen helle Zickzacklinien durch den Stoff, vor allem an Achsel, Rücken und Ärmel. Sie sind weg
* Merz und Söder: Krawattenknoten, Hemdkante und Halsausschnitt sind sauber gezeichnet, Merz’ Kragenecke ist nicht mehr kantig, und der helle Fleck hinten an Söders Taille ist weg
* Pistorius: Der helle Riss am Revers ist weg, und seine rechte Iris endet von der Seite nicht mehr an einer geraden Kante
* Baerbock: Der Halsausschnitt ist glatter, der Jackenkragen hat hinten die Farbe der Jacke, und die hellen Splitter dort sind verschwunden
* Weidel: Die weiße Spitze an der rechten Taschenklappe ist weg
* Die Augen von acht Figuren sind innen gerundet. Die Iris sieht dadurch auch von der Seite runder aus, am deutlichsten bei Pistorius und Baerbock

**Bewegung**
* Wer aus dem Gehen oder Rennen stehen bleibt, sackt nicht mehr in die Knie. Die Hüfte rollt über den vorderen Fuß aus und sinkt höchstens 3,7 statt 9,3 cm
* Der Konter hält jetzt auch Hammer, Brezel, Schranke und Golfschläger fest. Vorher griff die Hand nicht danach
* Wer aus nächster Nähe mit dem Hammer zuschlägt, greift kürzer am Stiel und steht nur noch bis zu 14 statt 35 cm weiter hinten, als die Kampflogik rechnet

**Grafik**
* Nimmt der Browser der Seite die Grafikkarte weg, wie es Handys tun, wenn eine andere App nach vorn kommt, blieb das Bild im Kampf und in der Auswahl schwarz. Jetzt hält der Kampf an, sagt warum und geht im selben Bild weiter, sobald die Grafik wieder da ist. Kommt sie nach vier Sekunden nicht zurück, stellt ein Knopf das Bild neu her. Online läuft der Kampf dabei weiter

**Auswahl, Story und Training**
* Wer im Browser eine größere Schrift eingestellt hat (bis 200 %), sieht in der Auswahl wieder alle Werte einer Figur oder kann zu ihnen blättern
* Die Pfeiltasten zeigen eine Liste erst bis zum Ende, bevor sie sie verlassen
* Story im Hochformat: Die Kamera verliert die Figuren seltener. Wer im Querformat deutlich im Bild steht, fehlt auf dem Handy höchstens 0,3 Sekunden, vorher waren es bis zu 1,6. Wer dort nur am Rand steht, kann weiter bis zu 1,5 Sekunden fehlen
* Training auf niedrigen, quer gehaltenen Handys: Die geöffnete Leiste liegt nicht mehr auf den Angriffsknöpfen

## 0.8.3 – 28. Dezember 2026

Aufräumen: Die Zählung der Besucher kommt ohne Spur im Browser aus, der Server lässt sich über GitHub ausliefern, und Name und Anschrift müssen nicht in den Quelltext.

**Datenschutz**
* Das Spiel legt für die Zählung nichts mehr im Browser ab. Die Kennung aus 0.7.7 bis 0.8.2 löscht es beim Start, auch wenn gerade nichts gezählt wird
* Wer an einem Tag mehrmals kommt, zählt trotzdem nur einmal. Das erkennt der Server an IP-Adresse und Browserkennung, umgerechnet mit einem zufälligen Schlüssel. Schlüssel und Ergebnis liegen nur im Arbeitsspeicher und verfallen um Mitternacht (UTC). Dafür braucht es den Server 0.3.2; der ältere zählt bis dahin nur noch Besuche
* Aus den gespeicherten Hashes früherer Besucher macht Server 0.3.2 beim ersten Start reine Zahlen und löscht sie
* Im Admin-Bereich steht jetzt „Besucher (je Tag einmal gezählt)“ statt „Eindeutige Besucher“, denn über Tage hinweg wird niemand mehr wiedererkannt. Als Besuch zählt jeder Start des Spiels, auch nach einem Neuladen
* Name und Anschrift für das Impressum kommen beim Bauen aus dem Secret `IMPRESSUM` und bleiben damit aus dem öffentlichen Quelltext heraus. Solange es fehlt, steht dort weiter der Platzhalter

**Auswahl**
* Der Knopf „Auswählen“ ist weg. Er tat dasselbe wie der rote daneben

**Server und Entwicklung**
* Änderungen am Server gehen bei jedem Push von selbst online, sobald der Schlüssel `FLY_API_TOKEN` hinterlegt ist ([DEPLOYMENT.md](DEPLOYMENT.md)). Danach fragt der Ablauf von außen nach, ob wirklich die neue Fassung antwortet. Fehlt der Schlüssel, sagt er das, und der alte Server läuft weiter
* `/health` nennt die Fassung des Servers
* 391 doppelte Dateistücke in `brand/assets` entfernt (19 MB)
* `npm audit` meldet nichts mehr: Der Build nimmt eine neuere Fassung von `glob`

## 0.8.2 – 28. Dezember 2026

Nachlese: Texte und Fenster, die nicht auf den Bildschirm passten, ein Schlusswort-Film, der hängen blieb, und die Funde einer Gegenprüfung von 0.8.0 und 0.8.1.

**Texte und Fenster**
* In der Auswahl ist das Blatt mit Outfits, Techniken und Werten in jedem Fenster im Querformat ganz zu sehen. Vorher war es in fast jedem normalen Fenster unten abgeschnitten, bei 1366 × 650 Punkten bei allen fünfzehn Figuren
* Auf hochkant gehaltenen Handys stehen Outfits und alle acht Werte sofort da, auf Tablets das ganze Blatt. Vorher war auf dem Handy mehr als die Hälfte verdeckt. Den Rest scrollt man, auf sehr kleinen Handys (320 Punkte breit) auch noch einen Teil der Werte
* Die Kacheln bleiben beim Wechseln der Figur an ihrem Platz und stoßen nicht mehr an den Titel
* Hält man das Handy hochkant, ist in der Auswahl auch bei den Größten der ganze Kopf zu sehen. Bei Merz, Söder und Trump lag die Stirn hinter dem Titel
* Auf Macs und auf Rechnern mit Office nimmt das Spiel eine Schrift, die rund ein Viertel breiter ist als die eigene. Namen, Ansagen, Listen und Knöpfe passen jetzt auch damit. Vorher ragte etwa „Endgültiger Kanzler-Konter“ auf beiden Seiten aus dem Bild, auf dem Handy sogar mit der eigenen Schrift
* „Techniken“ und „Einstellungen“ bleiben im Kampf auf dem Bildschirm und lassen sich scrollen. Bei 650 Punkten Höhe war mehr als die Hälfte nicht zu erreichen
* Pause und Fenster passen auf hochkant gehaltene Handys. Die Knöpfe liefen rechts bis zu 60 Punkte aus dem Bild, und in den Einstellungen war die Spalte für den Controller nicht zu erreichen
* Das Logo des Startbildschirms ist auf quer gehaltenen Handys ganz zu sehen. Oben fehlten bis zu 114 Punkte
* Texte und Listen ohne Knöpfe lassen sich auch mit Pfeiltasten und Controller bis zum Ende lesen
* Umlaute behalten in Überschriften und Ansagen ihre Punkte. Aus „Mehrheit für“ wurde oft „Mehrheit fur“
* Im Plan von Wahlkampf, Parteitag und Dauersitzung passen alle Namen in ihre Kästen, und Orte werden nicht mehr abgekürzt. Im Turnierplan fehlten auf Tablets auch bei echten Namen die letzten Buchstaben. Auf sehr kleinen Handys lag das Plakat ein Stück über der Liste
* Die Leiste im Training ist auf Handys zugeklappt, bis man sie braucht, und passt dann neben den Pausenknopf. Der lag auf kleinen Handys auf dem Knopf, der sie einklappt
* Lange Namen schieben im Kampf die Zeichen für gewonnene Runden nicht mehr unter die Uhr
* Im Skill-Labor sind auch auf den kleinsten Handys alle Namen ganz zu lesen
* Die Felder für die Outfits sind auf quer gehaltenen Handys 32 × 24 statt 26 × 18 Punkte groß
* Die Ankündigung im Hauptmenü hat einen dunklen Grund und bleibt vor den Figuren lesbar

**Kampf**
* Wer den Film eines Schlussworts früh überspringt, bekommt das Ende, das er auch sonst gehabt hätte. Vorher blieb bei sechs Schlussworten das Bild stehen oder wurde schwarz, bei den übrigen hing der Verlierer danach in der Luft oder blieb platt gedrückt. Bei „Schwarzfels-Schlag“ und „Ampel-Aus“ stand außerdem der Effekt weiter neben dem Sieger
* Neben dem Ergebnis stehen keine Reste des Siegerfilms mehr
* Der Hinweis auf das Schlusswort kommt nicht mehr mitten in dessen Film, und „Debatte eröffnet!“ geht nicht mehr verloren, wenn man im selben Augenblick Pause macht
* Läuft die Zeit ab, steht da jetzt „Redezeit abgelaufen“. Bisher endete die Runde ohne ein Wort
* Wer in seiner Ruhehaltung jubelt, lässt sie danach nicht mehr los, um sie neu einzunehmen. Verlierer kommen wieder im richtigen Tempo zu sich

**Online**
* Auf dem Gerät des Verlierers lief in seltenen Fällen der Film eines anderen Schlussworts als beim Gewinner
* Während der Kampf auf die andere Person wartet, öffnet auch der Controller das Menü, und ein kurzer Druck in dieser Zeit zählt danach

**Eingaben**
* In der Auswahl wechselt O das Outfit, am Controller Y (△). X (□) zeigt dort die Techniken. Mit Pfeiltasten und Controller war das Outfit im Querformat bei sechs Figuren gar nicht zu erreichen
* Escape und B führen aus der Auswahl auch dann zurück, wenn vorher „Techniken“ offen war
* In Safari ist auch nach einem Mausklick zu sehen, wo die Pfeiltasten stehen. In der Auswahl wechseln sie die Figur wieder, und Enter bestätigt sie
* Tab bleibt in dem Fenster, das offen ist. Vorher wechselte es dahinter die Figur
* Auf quer gehaltenen Handys sitzt der Pausenknopf jetzt oben links, bei einer Anordnung für die linke Hand oben rechts. Im Browser mit seinen Leisten lag er bisher auf „SPEZIAL“, und wer dessen Mitte traf, machte Pause
* Auf schmalen Handys lösen Block, Griff und Dash nicht mehr das Steuerkreuz aus
* Die Touch-Knöpfe lassen sich auch für die linke Hand anordnen und bleiben, wo man sie hinzieht. Bisher verschwand beim Drehen des Handys, was auf der anderen Seite lag, und auf Handys mit Kerbe sprang der Knopf vom Finger weg. Schon gespeicherte Anordnungen werden umgerechnet
* Tippen neben ein Fenster schließt es nur. Auf Handys und Tablets drückte es auch den Knopf darunter, zum Beispiel „Aufstellen“
* Wer die Pause am Controller mit A oder B schließt, tritt danach nicht mehr ungewollt zu
* Drückt man am Controller direkt nach dem Schließen eines Fensters den nächsten Knopf, zählt er immer. Bisher ging er ab und zu verloren
* Gehaltenes Escape schaltet die Pause nicht mehr ständig an und aus
* Aus dem Nachrichtenfeld im Feedback führen die Pfeiltasten weiter zu „Senden“ und zu den Antworten
* Escape beendet beim Anordnen der Touch-Knöpfe nur das Anordnen und verlässt nicht mehr die Einstellungen. Danach geht es mit den Pfeiltasten an derselben Stelle weiter
* Eine Taste direkt nach dem Öffnen der Auswahl geht nicht mehr verloren
* Im Story-Editor lässt sich das Namensfeld mit dem Controller wieder verlassen, und Escape beendet dort nur das Schreiben

**Admin**
* Kommen die Einstellungen nicht an, erscheint kein leeres Formular mehr. Wer das speicherte, überschrieb die echten
* Eine einzelne verlorene Antwort meldet niemanden mehr ab. Ist die Anmeldung wirklich abgelaufen, steht das da, und halb Geschriebenes ist nach dem Anmelden noch da
* Kann der Server nicht schreiben, warnt die Seite, statt „Gespeichert.“ zu melden
* „Speichern“ schickt nur, was geändert wurde. Bisher ging verloren, was inzwischen auf einem anderen Gerät gespeichert worden war
* Halb Getipptes übersteht „Aktualisieren“ und Antworten, die verspätet eintreffen
* Nach dem Abmelden steht das Passwort nicht mehr im Feld

**Server** (wirkt erst nach `fly deploy`, siehe [ADMIN.md](ADMIN.md))
* Die Sperre nach zehn falschen Passwörtern gilt jetzt auch für Anschlüsse mit IPv6. In 0.8.0 stand hier, sie lasse sich nicht mehr umgehen; das stimmte nur für IPv4
* Hashes der Tagesbesucher fallen nach 60 Tagen auch dann weg, wenn die Statistik aus ist
* Nach einem Fehler beim Schreiben versucht er es wieder, statt bis zur nächsten Änderung zu warten

## 0.8.1 – 28. Dezember 2026

* Hals, Hemdkragen und Jacke haben bei allen fünfzehn Figuren glatte Kanten. Aus der Nähe waren sie ausgefranst wie Fell, am deutlichsten bei Söder, Merz, Habeck, Trump und Gysi
* Helle und dunkle Flecken am Hals sind weg, etwa bei Merkel, Merz, Söder und Lauterbach
* Geschlossene Lider sind glatt. Bei jedem Blinzeln und am Boden zeichnete sich bei allen das modellierte Auge samt Pupille darunter ab
* Pistorius’ rechtes Auge ist nicht mehr hohl. Bei jedem Lidschlag sah man durch ein Loch in den Kopf, bei offenem Auge einen grauen Fleck neben der Iris
* Porträts und Gruppenbilder sind neu gerendert

Ursache am Hals: In den Vorlagen ist der Kopf gesenkt, Haut und Kragen liegen eng aufeinander, und genauso eng war dort das Bild auf dem Netz. Schaut die Figur geradeaus, war ein Bildpunkt bis zu 10 mm lang und lag schräg über der Kante. Der Streifen hat jetzt einen eigenen Platz im Bild, jeder Bildpunkt misst 0,6 bis 0,8 mm. Bei den Lidern war es das Hautrelief, das der Shader unter dem Lid nicht abschaltete, bei Pistorius ein Loch in der Vorlage, 3 cm tief. Kleine Reste stehen in [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

## 0.8.0 – 28. Dezember 2026

„Körpersprache“: Hände liegen wirklich am Körper, und jede Figur steht auf ihre eigene Art. Dazu sind die Fehler behoben, die sich zwischen 0.5.4 und 0.7.9 eingeschlichen hatten, vor allem im Online-Modus. Ursachen und Messwerte zu den Bewegungen stehen in [ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md), der Aufbau des Online-Modus in [ONLINE.md](ONLINE.md).

**Hände am eigenen Körper**
* Verschränkte Arme, Merkels Raute, Hände an der Hüfte, vor dem Bauch und auf dem Rücken, eine Hand am anderen Handgelenk, am Jackenknopf oder an der Manschette: Handfläche und Finger liegen am Stoff oder an der anderen Hand an. Vorher waren diese Haltungen für alle gleich gezeichnet, und Hände schwebten bis zu 5 cm davor oder steckten so tief darin
* Jede Haltung ist an der Haut der Figur ausprobiert, die sie zeigt, Finger für Finger und für beide Blickrichtungen
* Die Hände machen jeden Atemzug und jede Drehung des Körpers mit und rutschen nicht mehr über den Stoff
* Auf dem Weg dorthin gehen sie um Bauch und Brust herum. Vorher tauchten sie im Einzug bis zu 12 cm in den Rumpf
* Der Daumen geht beim Schließen der Hand nicht mehr durch die anderen Finger

**Ruhehaltungen**
* Alle fünfzehn Figuren haben einen eigenen Stand. Ein Bein trägt, das andere ist locker, Becken und Schultern stehen gegeneinander. Vorher standen alle gleich da, mit gebeugten Knien und vorgebeugt
* Arme hängen locker am Körper, links und rechts verschieden. Die Oberarme standen vorher 18 bis 45° ab, jetzt 12 bis 23°. Kein Finger steckt mehr in Jacke oder Hose
* Statt fast überall verschränkter Arme gibt es zwei bis drei Ruhehaltungen je Figur, passend zu ihr. Dazu kommen Trumps Ziehharmonika, Gysis erklärende Hand, Habecks Nachdenken und Merz’ Gesprächshand
* Wer lange steht, verlagert das Gewicht, atmet in Brust und Schultern und bewegt Finger und Handgelenke ein wenig, nie im gleichen Takt wie andere
* Der Wechsel von einer Haltung in die nächste ist ruhiger, und im Einzug springt keine Hand mehr
* Wer gewonnen hat, steht nach dem Jubel in der eigenen Haltung, statt ohne Ende weiterzujubeln

**Figuren und Bewegung**
* Habecks Bart zieht sich nicht mehr wie Kaugummi nach unten, wenn er den Kopf hebt, und der braune Fleck an seinem rechten Kiefer hat jetzt Stoppeln. Sein Kinn hing zu einem Teil am Brustkorb, ein Fehler seit 0.2.0. Selenskyjs Kinn hatte ihn in klein
* Kragen und Revers von Merz, Putin, Scholz, Söder, Trump und Weidel haben saubere Kanten statt weißer Zacken und Sprenkel
* An Hals und Hemdkragen von neun Figuren öffneten sich haarfeine dunkle Risse, sobald sich der Kopf bewegte, am deutlichsten bei Söder, Putin und Trump. Sie sind geschlossen
* Unter den Achseln ist die alte Falte zwischen Ärmel und Jacke nicht mehr als ausgefranste dunkle Kante zu sehen, bei allen fünfzehn Figuren
* Lindners Ärmelenden sind geschlossen, helle Linien und Punkte an Putins Hose und Ärmel sind weg
* Merkels Handgelenke sind in Faust und Deckung gerade
* Die Beine von Geworfenen flattern nicht mehr
* Ein gefangener Tritt liegt in der Hand, statt darin zu stecken
* Im Hauptmenü lehnt sich niemand mehr schief mit der Hand über dem Kopf
* Porträts und Gruppenbilder sind mit den neuen Händen und Haltungen neu gerendert
* Wer das Hauptmenü nach wenigen Sekunden verließ, sah danach manchmal eine Figur mit schwarzen Händen. Behoben

**Online**
* Kein Treffer, Spezialangriff oder Schlusswort geht mehr verloren. Schon bei 40 ms Verzögerung fehlten auf einem Gerät drei von vier Ansagen
* Beide warten aufeinander, bis alles geladen ist, und bleiben dann gleichauf. Vorher lief das schnellere Gerät den ganzen Kampf zehn Bilder voraus
* Beide Seiten zeigen dieselbe Ergebnistabelle
* Geht die andere Person während der Siegerszene, bekommt man das eigene Ergebnis trotzdem. „Revanche“ wartet nicht mehr auf jemanden, der fort ist
* Der Zurück-Knopf des Browsers beendet den Kampf für beide, statt die andere Person ohne Ende warten zu lassen
* Wer dem Raum beitritt, sieht die richtigen Tasten, und die Ultimate-Taste leuchtet nach der eigenen Energie
* Verschiedene Spielfassungen werden vor dem Kampf erkannt
* Erfundene Namen gelten auch im Raum, die Seite passt auf Handys im Hochformat

**Server** (wirkt erst nach `fly deploy`, siehe [ADMIN.md](ADMIN.md))
* Ein einzelner Aufruf mit ungültiger Adresse beendet ihn nicht mehr
* Die Sperre nach zehn falschen Passwörtern lässt sich nicht mehr umgehen
* Er kommt mit einem frischen, vollen oder schreibgeschützten Laufwerk zurecht
* Leere „Gefällt mir“ verdrängen keine Nachrichten mehr
* Obergrenzen für Verbindungen, falsche Raumcodes, Besucher- und Figurenlisten

**Bedienung**
* Nach 16 Besuchen im Hauptmenü blieben Auswahl und Kampf weiß. Behoben
* Im Textfeld bewegen Pfeiltasten den Schreibcursor, statt woandershin zu springen
* Wer nach „Fight“ gleich etwas anderes wählt, landet auch dort
* Nach der Zufallstaste R bestätigt Enter die gewürfelte Figur
* In der Auswahl ist auf jedem Bildschirm das ganze Gesicht zu sehen. Vorher lag die Leiste mit dem Namen darüber, auf dem Handy quer über Augen und Mund, und im Hochformat wurden die Kacheln unten dunkel
* In der Auswahl sind lange Namen vollständig zu lesen, das rote Band verdeckt keinen Kopf mehr, und „Techniken“ ist auch auf niedrigen Bildschirmen da
* Auf Handys und Tablets stehen in der Auswahl keine Tastennamen mehr
* Kombo-Hinweise liegen auf dem Handy nicht mehr unter den Knöpfen
* „Hauptmenü“ nach einem Kampf führt ins Hauptmenü, nicht in die Moduswahl
* Ein Geschoss bleibt nach einem K. o. nicht mehr in der Luft hängen
* Eine Richtung am Controller zählt auch dann, wenn sie genau in dem Augenblick kommt, in dem ein neuer Bildschirm erscheint

**Story**
* Die eigene Figur hat drei Kombos, vorher keine
* Sie steht locker da, statt mit gebeugten Knien und Armen auf den Kampf zu warten, auch auf den Vorlagen im Editor
* Die Story lässt sich wieder ohne Verbindung spielen
* Der Editor zeigt auf quer gehaltenen Handys, dass es mehr als Vorlage und Name zu wählen gibt
* Lange Namen bleiben im Bild, zusammengesetzte Zeichen und Emojis bleiben ganz
* Die Frisur „Afro“ ist nicht mehr wählbar, weil ihr Modell voller Löcher ist
* In Kapitel 4 bleibt Söders Kopf beim Lachen im Bild, in Kapitel 5 überstrahlen die Scheinwerfer Weidels Gesicht und Hände nicht mehr

**Datenschutz, Feedback und Admin**
* Der Datenschutztext sagt, was wirklich übertragen und gespeichert wird
* Neu in den Einstellungen: „Alle Daten löschen“. Angekündigt war es schon
* Der Satire-Hinweis bleibt auch bei einer Ankündigung und auf quer gehaltenen Handys stehen
* Admin: Zeiten gelten in der eigenen Ortszeit, Löschen fragt nach, lange Nachrichten bleiben in ihrem Kasten, halb Geschriebenes geht nicht mehr verloren

**Sprache, Start und Bau**
* Englisch: Grundschläge, Grundkombos, Fantasienamen, Aufschriften in der Story und einige Menüzeilen waren noch deutsch
* Vor dem Titelbild lädt das Spiel nur noch halb so viel Programm: 0,7 statt 1,5 MB, ungepackt
* Der Bau dauert Sekunden statt anderthalb Minuten
* Auf GitHub laufen jetzt auch die Servertests bei jedem Stand

Spielstände und Einstellungen aus früheren Fassungen bleiben gültig. 840 Logiktests, 65 Servertests, 49 Browser-Tests.

## 0.7.9 – 28. Dezember 2026

- „Hinweise und Quellen“ steht auch in der Fußzeile auf dem Handy.

## 0.7.8 – 28. Dezember 2026

- „Hinweise und Quellen“ steht am PC wieder in der Fußzeile des Hauptmenüs.

## 0.7.7

- Admin-Statistik: Besuche und eindeutige Besucher jeweils heute / 7 Tage / gesamt. Zufällige anonyme Browser-Kennung, Server speichert nur einen gesalzenen Hash; Datenschutztext DE/EN angepasst.

## 0.7.6

- Hauptmenü: Beschriftungen sitzen jetzt genau mittig in ihren schrägen Platten. Die 3D-Platten wurden während der Einfahr-Animation vermessen und blieben dadurch 26px links von den Texten stehen.

## 0.7.5

- Hauptmenü Handy: Beschriftungen passen wieder in die schrägen Platten (Seitenabstand, etwas kleinere, weiterhin fette Schrift, breitere Spalten für lange Namen).

## 0.7.4

- Hauptmenü auf dem Handy (Querformat): schlankere Menüleiste, größere und fettere Beschriftungen, kleinere Eck-Buttons, ruhigere Fußzeile (nur Feedback und Version, keine Hinweis-Pillen). PC-Ansicht unverändert.

## 0.7.3

- Versteckter Admin-Zugang aus dem Hauptmenü: fünf schnelle Tipper/Klicks auf das Logo oben links öffnen #/admin (ohne sichtbaren Hinweis, Zähler startet nach einer Pause neu; mit Tastatur/Gamepad über den Logo-Fokus und Enter/A).

## 0.7.2

- Admin-Ausbau: anonyme Statistik (Besuche, Kämpfe, Online-Räume, beliebteste Figuren, Tageswerte), Feedback-Status (Neu/In Arbeit/Erledigt) mit Antwort an den Spieler (im Spiel unter „Deine Nachrichten“ sichtbar), Ankündigung mit Zeitplan (ab/bis), Schalter für Feedback/Online/Statistik, Spiel- und Server-Version mit Status, Backup-Export als JSON.
- Datenschutztext um die anonyme Zählung und Feedback-Antworten ergänzt (DE/EN).

## 0.7.1

- Feedback im Spiel (Hinzufügen/Entfernen/Fehler/Like, ohne Konto) und Admin-Bereich unter #/admin: Feedback lesen/löschen, Ankündigung, Wartungshinweis und Feedback-Schalter ändern. Server-Auth über Fly-Secret, Daten persistent auf Fly-Volume (Einrichtung: ADMIN.md).
- Stil aller Bildschirme an Hauptmenü angeglichen (Carbon/Gold/Rot, Vorlage-Schrift).
- Geplant, aber nicht eingerichtet: eine Vorschau unter /preview/ und das Sichern der Testprotokolle auf GitHub.

## 0.7.0

- Story-Charakter-Editor: Beim ersten Story-Einstieg eigene Figur erstellen (weibliche/männliche Vorlage, Gesicht, Frisur und Haarfarbe, Haut, Kleidung und Farben, Name), mit drehbarer 3D-Vorschau und Nahaufnahme. Die Figur wird im Browser gespeichert, erscheint in Story-Zwischenszenen, Kämpfen und HUD und kann jederzeit bearbeitet werden. Kapitel-Fortschritt bleibt unverändert, andere Modi bleiben getrennt. MakeHuman/MPFB-Assets CC0 (siehe ASSET_REGISTER).

## 0.6.22

- Character Select auf kleinen Bildschirmen ohne Namens-Animation (kein Flackern/Überlappen mehr). Die Browser-Tests auf GitHub blieben bis 0.7.9 rot.

## 0.6.21

- Opening-Overlay wieder sichtbar und klickbar: Die Menü-2.0-Regel machte aus dem absoluten Overlay ein relatives Element mit Höhe 0, dadurch fielen die Browser-Tests (Stage, PWA, Story, Mobile) aus. Character Select auf kleinen Bildschirmen entzerrt (Banner über dem Raster statt darüber, keine Namen unter Knöpfen, Outfits sichtbar).

## 0.6.20

- Character Select an Hauptmenü-Stil und Vorlage angeglichen: kleines breites Logo oben links, rotes schräges Titel-Banner oben mittig, 5×3-Porträt-Raster mit Namensplatten, P1-/P2- und BOSS-Markierungen, goldene Auswahlkante, Info-Panel mit Name, Spruch, echten Stat-Balken, Spezialtechniken, Outfit-Farben und Techniken (T), unten Aktionsleiste FIGHT/BACK/RANDOM (R)/SELECT mit Geräte-Hinweisen. Vorlage-Schrift, Carbon/Gold/Rot, keine weiße Animation, zentrierter Text. Alle Modi (Paar, Training, Online-Vorbereitung, Story), Navigation und Sprachen bleiben.

## 0.6.19

- Weiße Glanz-/Sweep-Animation aus der Menüleiste vollständig entfernt (kein weißer Lauf über dem gewählten Punkt, kein Intro-Sweep); rotes Glühen und Auswahlspur bleiben dezent.

## 0.6.18

- Hauptmenü-Schrift an die Meshy-Vorlage angepasst (Arial Narrow/Bahnschrift SemiCondensed, 850, italic, enge Laufweite) und jeder Menütext horizontal und vertikal exakt in seiner Platte zentriert, auch CHARACTER SELECT; Spaltenbreiten wie in der Vorlage.

## 0.6.17

- Hauptmenü repariert: Ein Klick/Tipp auf den gewählten Punkt öffnet den Modus wieder zuverlässig (Maus, Touch, Tastatur, Gamepad). Ursache war ein Event-Listener auf dem alten Menü-Element nach dem Opening; die Aktivierung läuft jetzt direkt, Effekte/Sound können die Navigation nie blockieren, FIGHT-Einschlag spielt weiterhin aus.

## 0.6.16

- Echtes 3D-Menü aus dem Meshy-HUD-Prototyp integriert: extrudierte schräge Platten hinter den Menüpunkten (Three.js des Projekts), Intro-Lauf, Auswahl-Hitzespur, FIGHT-Druckwelle mit Ringen, Flares und Funken plus Einschlag-Sound (WAV). Bestätigung läuft über das Event `kombat:activate` auf die vorhandenen Modi; FIGHT wechselt erst nach dem Einschlag, der Sound startet nur einmal und respektiert Ton-Einstellungen. Ohne WebGL2 bleibt die CSS-Leiste. 01/07-Anzeige entfernt.

## 0.6.15

- Hauptmenü-Leiste nach Meshy-HUD-Prototyp veredelt: Hitze-Spur folgt der Auswahl, 01/07-Anzeige, Einschlag-Ring beim Bestätigen, Intro-Lichtlauf.

## 0.6.14 – 27. Dezember 2026

Hauptmenü-Leiste nahtlos neu aufgebaut: Der gewählte Punkt füllt seine Zelle jetzt vollständig rot aus, ohne schwarze Dreiecke an schrägen Kanten; die goldenen Linien oben und unten laufen gerade und durchgehend über die ganze Leiste, die Trennlinien sind gleichmäßig und der Text sitzt mittig.

## 0.6.13 – 27. Dezember 2026

Hauptmenü: Das Logo ist jetzt ein kleines breites Banner oben links in der Ecke, die ganze Bühne mit allen Politikern bleibt frei sichtbar und niemand wird verdeckt; Ton- und Vollbild-Knöpfe sitzen oben rechts. Die Menüleiste unten ist wie in der Vorlage abgestimmt: dunkle gebürstete Carbon-Textur, goldene Kanten mit Glow, goldene Trennlinien, der gewählte Punkt als rotes Banner mit wanderndem Glanz und leichtem Anheben — lückenlos, ohne Überlauf, auf PC und Handy. Navigation repariert: Links/rechts mit Tastatur oder Controller bleibt jetzt immer in der Menüleiste und springt am Ende auf die andere Seite, statt in „Hinweise und Quellen“ zu rutschen; die Fußzeile erreicht man nur mit Runter, mit Hoch geht es zurück in die Leiste.

## 0.6.12 – 27. Dezember 2026

Hauptmenü 2.0 nach der neu genehmigten Vorlage, einfacher und ohne Tafel: Die lebendige Bühne mit allen animierten Politikern ist jetzt voll sichtbar und wird von nichts verdeckt. Das Logo steht mittig oben, darunter die Politiker als Reihe, und ganz unten eine schmale dunkle Menüleiste mit goldener Linie — alle Punkte in einer Reihe (Fight rot hervorgehoben), darunter klein Fußzeile und Geräte-Hinweise unten rechts. Auswahl wandert mit Maus, Tastatur (links/rechts und oben/unten) und Gamepad mit; Eröffnung, Stimmungswechsel, Sprachen und Knopf-Erklärungen bleiben. Auf dem Handy wird die Leiste kompakt, hochkant zweispaltig.

## 0.6.11 – 27. Dezember 2026

Hauptmenü näher an der Vorlage: Die Tafel links ist jetzt fast schwarz, tiefrot nur noch als Glühen und Kante, die Menübänder dunkler — hellrot ist nur der gewählte Punkt. Die Bühne dahinter ist weiter gefasst: Die Politiker stehen als Gruppe rechts neben der Tafel wie in der Vorlage, keine riesige unscharfe Nahaufnahme mehr; Eröffnung und Stimmungswechsel bleiben. Die Knopf-Erklärungen sehen jetzt aus wie die echten Knöpfe: am Xbox-Controller rund und farbig (A grün, B rot, X blau, Y gelb), an PlayStation rund mit ✕ ○ □ △, am PC eckige Tastenkappen, am Handy schlichte Tipp-Zeichen — überall und auf dem Startbildschirm, mit sofortigem Wechsel beim Gerätewechsel.

## 0.6.10 – 27. Dezember 2026

Hauptmenü jetzt 1:1 nach der genehmigten Vorlage: links eine fast schwarze Tafel mit tiefrotem Verlauf, Glühen und scharfer schräger Kante als eigenes Grafik-Asset, darüber das Logo groß. Die Menüpunkte sind große, fette, kursive weiße Schrift mit goldener Schrägkante auf dunklen schrägen Bändern — ohne TOP-Nummern, ohne Unterzeilen, ohne Kreise. Der gewählte Punkt ist ein breites, hellrotes schräges Banner mit goldenem Pfeil und wandert mit Maus, Tastatur und Gamepad mit. Rechts bleibt die lebendige Bühne mit den animierten Politikern frei. Fußzeile klein unten links in der Tafel, Geräte-Hinweise unten rechts. Auf dem Handy bleibt alles kompakt bedienbar.

## 0.6.9 – 27. Dezember 2026

Knopf-Erklärungen überall, passend zum Gerät: Eine kleine Zeile unten erklärt Navigieren, Auswählen und Zurück (in Fenstern Schließen, in der Pause auch Pause) mit den Tasten des Geräts, das zuletzt benutzt wurde — Tippen/Wischen auf dem Handy, Enter/Esc/Pfeile an der Tastatur, A/B/Stick am Gamepad. Sie steht im Hauptmenü, auf allen Unterseiten (Figuren, Orte, Einstellungen, Online, Story, Training, Hinweise), in Fenstern und im Pausenmenü und wechselt sofort mit, wenn man z. B. vom Controller zur Tastatur wechselt; auch der Startbildschirm nennt die passende Taste. Deutsch und Englisch. Am Spiel und am Online-Modus ändert sich nichts.

## 0.6.8 – 27. Dezember 2026

Hauptmenü neu gestaltet passend zum neuen Logo: Links steht eine dunkle, rot-schwarze schräge Tafel mit dem Logo groß oben und dem Menü darunter — „Fight“ rot-gold hervorgehoben, die übrigen Punkte weiß mit roter Akzentkante. Rechts bleibt die lebendige Bühne mit den animierten Politikern frei sichtbar und wird nicht verdeckt. Auf dem Handy (quer und hochkant) rutschen Logo und Menü kompakt zusammen, die Szene bleibt sichtbar. Eröffnung, Stimmungswechsel beim Darüberfahren, Sprachen (Deutsch/English), Ton-/Vollbild-Knöpfe und Fußzeile mit Version und Hinweisen bleiben unverändert; am Spiel und am Online-Modus ändert sich nichts.

## 0.6.7 – 27. Dezember 2026

Neues Logo und neues App-Symbol, vom Projektinhaber aus je drei Entwürfen ausgewählt: Im Spiel steht jetzt eine goldene Faust, die eine rote Sprechblase mit Parlamentsgebäude sprengt, über dem Schriftzug „POLITICAL KOMBAT“ (Titelbildschirm, Eröffnung und Hauptmenü). Das App-Symbol ist ein goldenes P und rotes K mit gelbem Blitz auf Schwarz — als PWA-Symbol (192/512, maskable), Apple-Touch-Symbol und Favicon. Beide Bilder sind KI-generiert (27.12.2026, siehe ASSET_REGISTER.md); das bisherige Wahlzettel-Kreuz-Logo ist ersetzt. Keine Änderung am Spiel selbst.

## 0.6.6 – 27. Dezember 2026

Rechtlicher Hinweis (Legal Notice) unter „Hinweise und Quellen“ ergänzt, deutsch und englisch: unabhängiges fiktives satirisches Spiel, fiktionalisierte KI-generierte 3D-Darstellungen öffentlicher Personen, alle Kämpfe und Szenarien fiktiv, keine realen Ereignisse und keine zugeschriebenen Aussagen oder Handlungen, keine Verbindung zu oder Unterstützung durch Politiker, Parteien, Institutionen oder Organisationen, keine Verleumdungs-, Bedrohungs- oder Falschdarstellungsabsicht, Kontext politischer Parodie und Satire. In LEGAL.md vermerkt: Der Hinweis verdeutlicht den Kontext, ist aber keine Garantie.

## 0.6.5 – 27. Dezember 2026

Herkunft der Figurenmodelle dokumentiert: Der Projektinhaber hat angegeben, die fünfzehn 3D-Modelle selbst mit KI-Unterstützung erstellt zu haben; Porträts sind Aufnahmen dieser Modelle. Eingetragen in LEGAL.md, ASSET_REGISTER.md und unter „Hinweise und Quellen“. Offen bleibt, welches KI-Werkzeug es war und was dessen Bedingungen erlauben; an den Rechten der dargestellten Personen ändert die eigene Erstellung nichts.

## 0.6.4 – 27. Dezember 2026

Kombo-Hinweise jetzt wirklich kompakt: Statt der breiten Leiste (die auf dem Handy im Querformat oben über den Gesundheitsbalken lag) steht unten in der Mitte zwischen Steuerkreuz und Knöpfen eine einzige kleine Zeile, höchstens 45 % der Bildschirmbreite, die alle vier Sekunden zwischen den Kombos der eigenen Figur wechselt; bei voller Energie zeigt sie das Ultimate als „Bereit“. Aus- und einschalten geht weiter mit dem ×, dem „Kombos“-Knopf und in den Einstellungen („Kombo-Hinweise im Kampf“), die Wahl bleibt gespeichert.

Rechtliche Hinweise ehrlicher und vollständiger: Der Datenschutztext beschreibt jetzt auch den Online-Vermittlungsserver (Name, Figur, Eingaben, IP-Adresse technisch sichtbar, keine Speicherung, kein Tracking), der Satire-Hinweis sagt ausdrücklich, dass niemand das Spiel geprüft oder freigegeben hat und dass es kostenlos ohne Werbung, Käufe und Spenden ist. Neu sind ein Impressum-Abschnitt mit Platzhalter für die Angaben des Projektinhabers samt Kontaktweg für Rechtehinweise und ein Altershinweis. Die Prüfung steht in LEGAL.md; sie ist keine Rechtsberatung.

## 0.6.3 – 26. Dezember 2026

Kombo-Hinweise im Kampf: Eine kleine, durchsichtige Leiste am unteren Rand zeigt während der Runde die Kombos der eigenen Figur mit den Tasten des gerade benutzten Geräts (Tastatur, Touch oder Gamepad) und das Ultimate, das bei voller Energie als „Bereit“ aufleuchtet. Sie fängt keine Eingaben ab, liegt über den Touch-Knöpfen, verschwindet bei Intro, Schlusswort, Pause und Ergebnis und lässt sich mit dem × an der Leiste oder in den Einstellungen („Kombo-Hinweise im Kampf“) aus- und wieder einschalten; die Wahl bleibt gespeichert. Online zeigt sie die eigene Figur, im Duell Person 1.

## 0.6.2 – 26. Dezember 2026

Die installierte Fassung (PWA) fragt jetzt sofort beim Öffnen nach einer neuen Version, statt erst nach einer Stunde — vorher spielte sie nach einem Update weiter die alte Fassung, während der Link im Browser schon die neue zeigte. Gefragt wird auch beim Zurückkommen in die App, beim Fokussieren und wenn das Netz wieder da ist, höchstens einmal pro Minute; übernommen wird die neue Fassung weiterhin nur auf ruhigen Bildschirmen (Titel/Menü), nie mitten im Kampf oder im Online-Raum. Das Worker-Skript wird für die Prüfung immer frisch geladen, nicht aus dem HTTP-Cache.

## 0.6.1 – 26. Dezember 2026

Online-Reparatur: Wer im Intro eine Angriffstaste drückte, um die Einleitung zu überspringen, wurde vom Vermittlungsserver getrennt („Verbindung verloren“), obwohl niemand den Raum verlassen hatte. Die Eingabemaske trägt jetzt auch das Überspringen-Bit (13 statt 12 Bit) auf beiden Seiten. Eingaben, die ankommen, bevor der Kampf auf dem langsameren Gerät geladen ist, werden gepuffert statt verworfen; der Server erlaubt mehr Eingabepakete pro Sekunde (120-Hz-Bildschirme, Aufholstöße) und trennt erst nach zwei verpassten Heartbeats.

## 0.6.0 – 26. Dezember 2026

Online-Debatten im privaten Raum: Eine Person erstellt einen Raum und schickt den sechsstelligen Code oder den Link, beide wählen ihre Figur, die Gastgeberin oder der Gastgeber wählt den Tagungsort, beide drücken „Bereit“ — dann läuft die Debatte auf beiden Geräten gleichzeitig, mit Rollback-Netcode über einen kleinen Vermittlungsserver (Ordner `server/`, gedacht für Fly.io). Feste Regeln: zwei Rundensiege, 99 Sekunden, Schlussworte an; Pause gibt es online nicht, Revanche nur, wenn beide zustimmen. Der Server zählt keine Ergebnisse und speichert nichts; ohne eingetragene Serveradresse (`VITE_ONLINE_URL`) sagt der Online-Bildschirm ehrlich, dass noch keiner eingetragen ist.

722 Logiktests im Spiel (darunter neue für Server-Nachrichten und Verbindung) und 52 Tests des Vermittlungsservers.

## 0.5.4 – 26. Dezember 2026

Das Spiel spricht jetzt auch Englisch. In den Einstellungen steht oben „Sprache / Language“ mit Deutsch und English; Deutsch bleibt die Voreinstellung, bestehende Einstellungen und Spielstände bleiben gültig.

Übersetzt sind Menüs, Modi, alle fünfzehn Figuren mit Titeln, Sprüchen, Beschreibungen, Spezialangriffen, Kombos und Schlussworten, die Arenen, alle Einstellungen, Kampfansagen und Einblendungen, Pause, Ergebnis, Training, Technikliste, Online-Bildschirm, Abspann und die ganze Geschichte „Das verschwundene Rednerpult“ („The Missing Lectern“, alle zehn Kapitel) samt Ansage. Auch die Beschriftungen in den 3D-Szenen wechseln mit, ab dem nächsten Kampf. Eigennamen und der Schriftzug „DEM DEUTSCHEN VOLKE“ bleiben, wie sie sind.

712 Logiktests, darunter neue Tests, dass jeder übersetzbare Text eine englische Fassung hat und alte Einstellungen ohne Sprache auf Deutsch zurückfallen.

## 0.5.3 – 25. Dezember 2026

Nachbesserung: Fünf unabhängige Prüfer haben 0.5.2 noch einmal durchgesehen, dazu kamen eigene Messungen. Das wurde gefunden, und das ist behoben.

**Jacken und Schultern**
* Jacken spannen sich unter gehobenen Armen nicht mehr wie ein Flügel zwischen Ärmel und Taille. Das Armloch sitzt bei allen fünfzehn Figuren höher, die Schultern sind neu gebunden
* Reste der alten Manschetten an den Ärmelenden sind übermalt: helle Stellen bei sieben Figuren, schwarz gefüllte Löcher bei Selenskyj, Wagenknecht und Baerbock
* Alle fünfzehn Porträts und beide Titelbilder zeigen die neuen Jacken und Hände. Bei Merz, Söder, Lindner, Trump und Selenskyj war ein Ellbogen abgeschnitten, und Trumps Zeigefinger verdeckte im Titelbild Mund und Kinn

**Hände und Griffe**
* Die Lichtgestalten, die bei sieben Spezialangriffen zurückbleiben, haben Hände. In 0.5.2 endeten ihre Ärmel leer
* Hammer, Windrad, Schranke, Golfschläger und Eishockeyschläger haben Griffe, die in eine Hand passen, und die Finger schließen sich darum. Die zweite Hand folgt der ersten am Schaft. Der Maßkrug bleibt aufrecht, bis daraus getrunken wird
* Bei Würfen fassen die Hände Ärmel, Unterarm und Revers mit der Handfläche statt mit dem Handgelenk. Beim Händedruck liegt Handfläche auf Handfläche. Zum Wegstoßen liegt die offene Hand flach auf der Brust statt im Sakko
* Beim Konter trifft der Schlag auf die Handfläche, dann schließen sich die Finger
* Lindner trägt wieder seine Armbanduhr: dunkles Lederband, Stahlgehäuse, zwei Zeiger. Sie sitzt am Handgelenk unter der Manschette und macht jede Handbewegung mit. In 0.5.2 fehlte sie
* Im lockeren Stand springt die rechte Hand nicht mehr um die Hüfte. Vorher blieb sie dort hängen und schnellte im Schnitt alle sechs Sekunden herum. Nur bei Merkel kommt das noch vor
* Verschränkte Arme und Merkels Raute gehen beim Stehen nicht mehr auf und zu. Trumps rechter Ellbogen schwankte dabei um 47 Grad, jetzt um 22. Lindners verschränkte Arme zittern im Menü nicht mehr
* Putin, Merkel und Pistorius klopfen sich den Ärmel ab, ohne dass die Hand dabei durch den Körper springt
* Fingernägel haben auch aus mittlerer Entfernung keine dunklen Flecken mehr. Schatten, die ein Finger auf die Hand wirft, haben kein helles Loch mehr
* Die Haut auf dem Handrücken glänzt matt. Vorher zogen sich helle, nass wirkende Streifen darüber

**Bewegung**
* Wer mitten im Gehen oder Rennen getroffen wird oder daraus tritt, dessen Beine springen nicht mehr. Ein Fuß versetzte sich dabei von einem Bild zum nächsten um bis zu 87 cm. Jetzt sind es höchstens 49, meistens unter 30
* Beim Anhalten aus dem Rennen zuckt der Unterschenkel noch höchstens 10 statt 21 cm weit, und das gut ein Drittel seltener
* Nach einem Sprungtritt landet kein Arm mehr hinter dem Rücken
* Ein Hochgeschleuderter steckt nicht mehr für ein Bild mit dem Fuß im Bauch des Angreifers
* Bei ruhigen Gesten springt der Ellbogen kaum noch hin und her: in 6 statt 55 von 184 gemessenen Fällen weiter als 5 cm

Spielstände und Einstellungen aus früheren Fassungen bleiben gültig. 705 Logiktests, 35 Browser-Tests.

## 0.5.2 – 25. Dezember 2026

Zwischenversion für das, was am meisten gestört hat: Gehen, Schultern, Hände, Schläge und Kampfhaltung. Hände, die den eigenen Körper wirklich berühren, und eine eigene Ruhehaltung je Figur folgen mit 0.6.0. Ursachen und Messwerte stehen in [ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md).

**Gehen und Laufen**
* Alle fünfzehn Figuren gehen im Kampf nach der Aufnahme eines echten Menschen, vorwärts und rückwärts. Vorher war der Gang gerechnet: gut vier Trippelschritte pro Sekunde auf ständig gebeugten Knien. Das sah nach Huhn aus
* Gerannt wird nach drei Aufnahmen statt einer: schwer, schnell oder auf Absätzen
* Die Schritte sind so lang, wie es zu den Beinen passt: im Kampf zwei bis drei pro Sekunde, beim Rennen rund drei. Das Tempo über den Boden ist gleich geblieben, damit auch das Spielgefühl
* In jedem Schritt streckt sich das Bein, auf dem die Figur steht, einmal fast ganz. Vorher ließ die Beinrechnung das nie zu
* Jede Figur hat einen eigenen Gang für Menü, Auswahl, Einzug und Story. Baerbock, Weidel und Wagenknecht gehen auf Absätzen auch so, im Kampf mit kürzeren Schritten
* Wer losgeht, beginnt mit dem Bild, das zur jetzigen Stellung der Beine passt. Wer anhält, setzt den Fuß gleich dort ab, wo er stehen bleibt. Vorher kamen nach dem Anhalten noch drei bis fünf kleine Schritte
* Schritte beim Gehen klingen leiser als bisher

**Schultern und Ärmel**
* Alle fünfzehn Modelle hängen neu an ihrem Skelett, jetzt mit herabhängenden Armen als Ausgangslage. Vorher war es die gelieferte Kampfhaltung. Sobald ein Arm herunterhing, knickte die Schulter ein und sah gebrochen aus. Es fehlte kein Knochen, die Haut hing falsch daran
* Bei elf Figuren waren Ärmel und Jacke an mindestens einer Seite bis zu 25 cm unter der Schulter ein einziges Stück Stoff. Sie sind jetzt unter der Achsel getrennt und haben innen neuen Stoff
* Das Schultergelenk sitzt dort, wo das Modell seine Schulter hat. Vorher lag es bis zu gut 3 cm daneben
* Neue Ärmelenden mit Saum und Futter, bei elf Figuren mit Hemdmanschette, bei Selenskyj mit Strickbündchen. Vorher waren sie aus der Nähe ausgefranst und verschmiert
* Der helle Riss in Merz' linkem Ärmel ist übermalt. Er war schon im gelieferten Modell

**Hände**
* Alle fünfzehn Figuren haben neue Hände: fünf einzelne Finger mit Knöcheln, Nägeln und Falten, in Größe, Breite, Hautton und Alter passend zur Figur. Vorher waren sie zu klein, mit zu langer Handfläche und zu kurzen Fingern
* Jeder Finger bewegt sich für sich, und der Daumen legt sich den anderen gegenüber. Vorher krümmten sich alle gemeinsam
* Eigene Formen für locker, lose geschlossen, Faust, Zeigen, flach, gespreizt, Griff und Fingerspitzen. Beim Schließen beginnt der kleine Finger, der Daumen kommt zuletzt. Kein Finger geht dabei durch einen anderen
* Merkels Raute und die verschränkten Arme sind für die neuen Hände neu gezeichnet: Bei der Raute treffen sich die Fingerspitzen, sobald sie steht (im langen Stehen gehen sie noch auseinander), bei den Armen liegt eine Hand auf dem Arm und die andere hält den Ellbogen

**Kampfhaltung und Schläge**
* Alle fünfzehn Kampfhaltungen sind neu eingestellt: Ellbogen unten, Hände vor Brust oder Bauch, bei vielen auch die Hüfte höher und die Füße enger. Vorher standen die Ellbogen bei einigen fast auf Schulterhöhe
* Gerade Schläge, Haken, Ellbogenschlag und Rundtritt sind neu gezeichnet. Der Oberkörper dreht sich nur so weit, wie es ein Mensch kann, und der Arm schlägt vor der Schulter statt hinter ihr. Vorher war die Brust bis zu 122° verdreht
* Die Deckungshand bleibt beim Schlagen vor der Brust. Vorher zog sie den Oberarm quer vor den Körper
* Wer getroffen wird, schleudert sich die Hand nicht mehr durchs eigene Gesicht

**Stürze**
* Jacken und lange Haare breiten sich auf dem Boden aus, wenn jemand liegt. Vorher hingen sie bis zu 6 cm darin
* Beim Zusammenbrechen schwingt der Ellbogen nicht mehr durch den Boden

**Hintergrund**
* Hintergrundleute haben Hände mit fünf Fingern und eigene Haltungen: Sie verschränken die Arme, klatschen, ballen die Fäuste, filmen, fotografieren und schreiben mit. Vorher hatten sie Klötze als Hände, und in den hinteren Reihen fehlten sie ganz

**Noch offen**
* Verschränkte Arme und Hände an der Hüfte sind noch nicht für jede Figur einzeln angepasst: Mal bleibt ein Spalt, mal drückt die Hand in den Stoff
* Die Ruhehaltungen der Figuren sind noch fast gleich
* Unter waagerecht gehobenen Armen spannt sich die Jacke wie ein Flügel zwischen Ärmel und Taille. Bei Baerbock, Pistorius und Gysi ist das neu, bei Merz, Merkel und Söder riss der Stoff dort vorher
* Lindner trägt zurzeit keine Armbanduhr

Spielstände und Einstellungen aus früheren Fassungen bleiben gültig. 702 Logiktests, 35 Browser-Tests.

## 0.5.1 – 25. Dezember 2026

**Hauptmenü und Filmszenen ruckeln nicht mehr**
* Die Szene läuft in gleichmäßigem Takt: jedes, jedes zweite oder jedes dritte Bild des Bildschirms, je nachdem, was das Gerät schafft. Vorher wechselte der Abstand von Bild zu Bild
* Klänge kommen fertig aus Dateien. Vorher berechnete jedes Gerät sie selbst, mitten in der Szene
* Detailstufen und Körpermaße der Figuren stehen fertig in den Figurendateien. Vorher stand das Bild für jede weitere Figur bis zu 0,7 Sekunden still
* Unter der 3D-Szene bewegte sich das gemalte Menübild unsichtbar weiter. Handys mussten es in voller Bildschirmgröße für jedes Bild mit zusammensetzen
* Beim ersten Besuch kommt zuerst, was zu sehen ist: Bühne und Figuren laden gleichzeitig statt nacheinander, die übrigen Klänge und die Kopie für den Offline-Start danach
* Texturen werden neben der Szene verkleinert und einzeln an die Grafik übergeben. Während der Eröffnung kommen keine weiteren Figuren dazu
* Die Gelenkrechnung braucht rund 40 % weniger Zeit bei genau gleichem Ergebnis
* Zeigt ein Handy zum Stromsparen nur 30 Bilder pro Sekunde, bleibt alles, wie es ist. Vorher hielt das Spiel das Gerät für überlastet, senkte die Auflösung, schickte Figuren weg und schaltete die Szene nach knapp einer Minute ganz ab
* Fällt ein einzelnes Bild durch einen Fehler aus, geht die Szene weiter

**Neue Fassungen kommen vollständig an**
* Nach einem Update konnten alte Dateien im Speicher des Geräts bleiben: alte Porträts von Baerbock bis Lauterbach in der Auswahl und alte Bewegungsdaten. Mit denen blieb das lebendige Menü nach einigen Sekunden stehen. Jede Datei hat jetzt eine eigene Adresse, die sich mit ihrem Inhalt ändert, und wird vor dem Speichern geprüft
* Geräte mit einer solchen Mischung reparieren sich beim nächsten Öffnen von selbst
* Auf dem Titelbild und im Hauptmenü wechselt das Spiel ohne Nachfrage auf eine neue Fassung, nie in Auswahl, Kampf oder Szene

Spielstände und Einstellungen aus früheren Fassungen bleiben gültig. 669 Logiktests, 35 Browser-Tests.

## 0.5.0 – 25. Dezember 2026

**Story in 3D**
* Alle zehn Kapitel laufen vor und nach dem Kampf als 3D-Szenen, zusammen rund siebeneinhalb Minuten: mit den Figuren des Spiels, gut vierzig eigenen Requisiten, Kamerafahrten, Wetter und Untertiteln
* Weiter, Pause und Überspringen sind jederzeit möglich. In einem verdeckten Tab hält die Szene an
* Es erzählt nur eine Stimme aus dem Off, auf Wunsch über die Sprachausgabe des Geräts. Die dargestellten Personen sagen nichts
* Im Hochformat rückt die Kamera selbst nach. Bei ruhiger Darstellung, Datensparmodus oder ohne Grafikchip bleibt die Textfassung
* Nach einer Szene und bei einer Revanche beginnt der Kampf mit einem kurzen Gegenüberstehen statt mit dem ganzen Einzug

**Bewegung**
* Arme und Füße zittern nicht mehr von Bild zu Bild, die Hüfte sinkt und steigt fließend. Ursachen und Messwerte stehen in [ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md)
* Wer nach vorn ausweicht, taucht vorn oder hinten am Gegner vorbei. Vorher lief die Figur mitten durch ihn hindurch, und danach sprangen beide von einem Bild zum nächsten bis zu 40 cm auseinander
* Schläge ziehen nicht mehr hinter jemandem her, der gerade ausweicht. Sie gehen ins Leere
* Hämmer treffen mit dem Kopf statt mit dem Stiel und schlagen danach auf den Boden. Eine Deckung hält sie auf
* Requisiten verschwinden nicht mehr von einem Bild zum nächsten aus der Hand
* Im lockeren Stand hängen die Arme neben dem Körper, statt seitlich abzustehen oder vor dem Bauch zu schweben, und die Daumen zeigen nach vorn. Wer den Oberkörper dreht, nimmt die Arme mit. Das gilt im Menü, beim Einzug, in den Story-Szenen und nach dem Kampf

**Ton**
* Schritte sind zu hören: auf trockenem Stein, nassem Stein und Hallenboden, lauter und tiefer bei schweren Figuren

**Bild**
* Treffer der großen Effekte blenden nicht mehr. Gesichter und Berührung bleiben zu sehen
* Der Schild des Kanzlerblocks geht mit dem Körper mit
* Fehlende Oberflächenrichtungen in allen fünfzehn Modellen werden beim Laden ergänzt. Vorher konnten am Mund einzelne schwarze Bildpunkte entstehen

**Kleine Handys**
* In der Auswahl verdeckt der rote Knopf den Namen des Gegners nicht mehr, im Hochformat sind Techniken und Outfits immer zu sehen
* Das Hauptmenü passt auch dann ganz ins Bild, wenn der Browser seine Leisten behält. Die Kapitelliste zeigt die Sonderregeln vollständig

**Controller**
* Der erste Knopfdruck startet das Spiel. Vorher war ein zweiter nötig
* Menüs, Auswahl und Ort zeigen immer, wo man steht, auch wenn vorher die Maus benutzt wurde
* Nach der eigenen Figur springt die Markierung zum vorgeschlagenen Gegner. Das gilt auch für die Tastatur
* Der Knopf, der das Finale überspringt, startet nicht gleich die Revanche
* In den Einstellungen lassen sich jetzt auch A und B neu belegen. Vorher brach A die Belegung ab, und B verließ die Seite
* Beim Neubelegen geht auch ein sehr schneller Druck auf einem langsamen Gerät nicht mehr verloren

**Leistung**
* Der Grafikspeicher wird zwischen den Kämpfen ganz wieder frei. Vorher blieben je Runde rund 5 MB liegen; nach langem Spielen hätte ein Handy die Seite neu laden können

**Entwicklung**
* Die Bewegungsprüfung misst jetzt auch Zittern und Sprünge der Hüfte und spielt drei weitere Lagen: vorn vorbei, hinten vorbei und unter einem Schlag hindurch
* 642 Logiktests, 33 Browser-Tests, darunter vier mit nachgebildetem Controller

Spielstände und Einstellungen aus früheren Fassungen bleiben gültig.

## 0.4.0 – 25. Dezember 2026

Ursachen der steifen Bewegung, Messwerte vorher und nachher und offene Punkte stehen in [ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md).

**Figuren**
* Baerbock, Wagenknecht, Pistorius, Gysi, Lauterbach und Lindner aus den neu gelieferten 3D-Modellen. Damit beruhen alle fünfzehn Figuren auf gelieferten Modellen
* Bei Lindner lag nur die Form vor, die Farben sind selbst gemalt

**Körper und Schläge**
* Schultergürtel, Brust und Hüfte bewegen sich einzeln. Ein Schlag beginnt im Standbein und läuft über Hüfte, Rumpf und Schulter in die Faust
* Alle Grundschläge und Tritte neu gezeichnet, mit Ausholen, Kontakt, Nachschwung und Rückkehr
* Eigene Grundhaltung und eigene Schritte im Stand für jede Figur
* Schwere Kopftreffer werfen den Körper jetzt weiter zurück als leichte. Vorher war es umgekehrt

**Miteinander statt nebeneinander**
* Fünf Würfe, bei denen beide Körper ineinandergreifen, verteilt nach Figur. Der Wurf dauert dafür länger
* Deckung geht zum Schlag und gibt sichtbar nach, Arme und Beine bleiben außerhalb des Gegners
* Seitlicher Ausweichschritt mit Ausweichen + hoch oder runter

**Effekte**
* Alle 16 Skills und Ultimates des gelieferten Effektlabors V5 in Echtzeit-3D, an Hände, Körper und echte Treffer gebunden
* Jede Figur hat ein Ultimate: voller Energiebalken und E, Num 9, rechter Stick oder Block + Spezial
* Skill-Labor im Training: alle 16 Moves mit jeder Figur, Phasen, Zeitlupe, Kontaktbild und Reglern

**Inszenierung**
* Lebendiges Hauptmenü: Figuren, Kamera, Wetter und Publikum in Echtzeit, jeder Menüpunkt hat eine eigene Szene
* Kampfeinstieg in vier Teilen: Ort, Auftritt beider Figuren, Blickduell, Kampfbeginn. Eigener Weg, Gang und Effekt je Figur
* Nach der letzten Runde zeigt die Kamera Gewinner, Verlierer und beide, mit fünf verschiedenen Reaktionen der Verlierer
* In der Auswahl treten Figuren aus dem Dunkel und bestätigen die Wahl mit einer Geste
* Kampfkamera mit Gewicht, eigenen Einstellungen für Würfe, Ultimates und den letzten Schlag; niemand verlässt das Bild, auch nicht im Hochformat

**Bild und Leistung**
* Detailstufen für Figuren, Tiefenunschärfe ab HOCH
* Debug-Ansicht „Kräfte“: Tempo, Schwerpunkt, Bodenkontakt und Wucht des letzten Treffers

**Geändert**
* Pistorius' Spezialangriff „Sondervermögen“ heißt „Eilbeschaffung“, weil das Ultimate den Namen trägt. Scholz' Kombo „Respekt-Rente“ heißt „Ampelkrise“, Lindners „Aktienrente“ heißt „Zweitstimme“
* Spielstärke neu abgestimmt: alle Figuren gewinnen 48 bis 52 % ihrer Kämpfe
* Neue Einstellung „Lebendiges Menü“

**Entwicklung**
* `npm run record` filmt feste Kampfsituationen immer gleich, `npm run check:motion` misst jetzt auch, wie weit zwei Körper ineinander eindringen
* 606 Logiktests, 25 Browser-Tests

Spielstände und Einstellungen aus früheren Fassungen bleiben gültig.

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
