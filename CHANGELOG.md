# Änderungen

## Unveröffentlicht

- Der Kombo-Zähler zeigt und speichert jetzt die Kombo der Figur, die trifft.
- Figurenauswahl auf kleinen Bildschirmen: Lange Namen passen wieder in ihre Kacheln.
- Online: Zwei verschiedene Spielversionen können keinen Raum mehr teilen, das Spiel sagt es vorher.
- Server 0.3.0: bessere Fehlerbehandlung, Grenzen für Verbindungen, beschädigte Daten werden aufbewahrt.
- Datenschutztext berichtigt: was sich wo löschen lässt und was der Server speichert.
- Offene Welt, Vorstufe der Berlin Online World: Die Berliner Mitte aus amtlichen Vermessungsdaten ist begehbar, bei Nacht im Cyber-Stil: Neon, Lichtwände, schwebende Autos, Regen, ein Bären-Hologramm am Potsdamer Platz und Drohnen am Reichstag. Die Stadt öffnet sich mit dem zehnten Kapitel der Story: Nach der Schlussszene geht es mit „Nach Berlin“ hinein, danach führt „Story Mode“ im Hauptmenü direkt dorthin, und die Kapitel bleiben über „Kapitel der Story“ in der Fußzeile des Menüs erreichbar. Wer die Adresse vorher öffnet, landet bei den Kapiteln und liest dort, warum. Beim Laden läuft ein kleiner Film: drei Bilder der Stadt aus dem Spiel, zu jedem eine Zeile des Erzählers und eine Anzeige, was schon geladen ist; mit „Ruhiger Darstellung“ stehen die Bilder still. Die Adresse ist `#/berlin`. Am Holocaust-Mahnmal gibt es kein Neon, keine Werbung, keinen Verkehr und keine Kämpfe; auch am Sowjetischen Ehrenmal bleiben Neon, Lichtschau und der Klang der Stadt aus. Noch ohne Mitspieler. Die Testfläche der Engine liegt unter `#/berlin/test`.
- Passanten: Durch Berlin gehen Leute, allein, zu zweit und in Gruppen. Sie bleiben stehen und reden, fotografieren das Brandenburger Tor, den Reichstag, das Kanzleramt und den alten Verkehrsturm, stehen an den Ständen an, weichen aus und sagen im Vorbeigehen kurze Sätze. Manche tragen leuchtende Regenschirme, andere schauen aufs Telefon. Bei einem Straßenkampf stellen sie sich als Publikum im Halbkreis auf. An den Gedenkorten gehen nur wenige still vorbei. Die dreizehn Personen stammen aus der freien Microsoft Rocketbox Avatar Library (siehe ASSET_REGISTER.md).
- Stände und Straßenleben: Acht Stände für Currywurst, Döner und Kaffee stehen am Pariser Platz, Unter den Linden, am Reichstag, am Potsdamer Platz und am Sony Center, als dunkle Wagen mit Neonröhre und Neonschild, einer Markise mit Leuchtstreifen, Preistafel, Dampf und einem Hologramm als Verkäufer. Wagen, Tische und Aufsteller sind fest; unter der Markise steht man am Tresen. Dazu Tauben, die auffliegen, wenn man näher kommt, Lieferroboter auf dem Gehweg und ein Fuchs im Tiergarten und vor dem Reichstag.
- Klang der Stadt: Berlin hat eigene Geräusche, die sich nach der Umgebung richten: Wind, Regen auf Stein und auf Laub, ferner Verkehr, Stimmen, die Spree, Neon, das Brutzeln der Stände, vorbeiziehende Schwebeautos, Sirene, Straßenbahnglocke, Bahnhofsdurchsage, Tauben und das Feuerwerk mit Verzögerung und Echo. Beim Straßenkampf raunt und ruft das Publikum. An den Gedenkorten bleiben nur Wind und Regen.
- Lichterfest und Feuerwerk: Auf dem Brandenburger Tor wechseln sechs Lichtbilder, am Reichstag drei ruhigere. Hinter dem Tor steigt etwa alle zwei Minuten ein Feuerwerk auf, mit fünf Arten von Feuerwerkskörpern, und nach einem gewonnenen Straßenkampf gibt es eine eigene Salve. Wer am Holocaust-Mahnmal steht, sieht weder Lichtschau noch Feuerwerk.
- Licht unter den Füßen: Auf dem Pariser Platz und dem Potsdamer Platz zieht jeder Schritt einen Lichtring durch die Fugen des Pflasters, größer beim Rennen und nach einem Sprung.
- Ebener Boden: Die Geländedaten sind neben den Straßen geglättet. Die elf Meter tiefe Grube an der Behrenstraße, die Erdhaufen am Pariser Platz, Unter den Linden und am Spreeufer und die Löcher am Potsdamer Platz sind weg, zwei Brücken liegen nicht mehr im Flussbett, Gehwege schließen an die Häuser an und das Hotel Adlon hat seine Höhe. Das Stelenfeld des Holocaust-Mahnmals ist begehbar: Der Boden senkt sich, die Stelen beginnen am Rand niedrig und werden nach innen höher.
- Fenster spiegeln die Stadt: In HIGH und ULTRA zeigt das Glas die wirkliche Umgebung statt einer gemalten Skyline, mit den erleuchteten Fenstern gegenüber, dem Himmel und dem Licht der Straße. Dunkle Fenster sind Zimmer mit Decke, Möbeln und Vorhängen. LOW und MEDIUM zeigen einen weichen Verlauf vom Himmel zum Straßenlicht.
- Läden: Hinter den Schaufenstern liegen zwölf richtige Läden mit Tiefe, vom Bäcker, Späti und Buchladen bis zur Spielhalle und zu den Androiden „Berater 2.0“. Am Denkmal bleiben die Fenster still wie bisher.
- Leipziger Platz: Über den beiden Wiesen formt ein Schwarm aus Lichtpunkten nacheinander §, €, JEIN und ein Herz, darunter tanzen Brunnen aus Licht auf leuchtenden Ringen.
- Passanten zum Anfassen: Wer vor jemandem steht, kann ihn provozieren. Zwei von drei kämpfen, die anderen haben eine Ausrede. Manche kommen von selbst und bitten um ein Duell, selten greift jemand nach einer Warnung an; wer rennt, entkommt. Hinter etwa jedem siebten Provozierten steckt ein maskierter, viel stärkerer Gegner. Dafür gibt es Credits (Start 100), die nur im eigenen Browser liegen und keinen Geldwert haben. An den Mahnmalen geschieht nichts davon, und in den Einstellungen lässt sich abschalten, dass Fremde von selbst kommen.
- Berlin zu mehreren, erste Stufe, vorerst nur auf dem eigenen Rechner und im eigenen Netz: Bis zu 20 Spieler sehen einander in der Stadt, jeder mit seiner Figur, seinem Namen und einem grünen Punkt auf der kleinen Karte.
- Drohnen über der Stadt: Auf festen Routen fliegen Paketdrohnen, kleine Kameradrohnen und Drohnen mit einem Leuchtband.
- Bekannte Orte nachgebessert: Das Sowjetische Ehrenmal, die Ostseite des Kanzleramts, das Zeltdach des Sony Centers und der alte Verkehrsturm am Potsdamer Platz haben eigene Modelle, dunkle Höfe haben Lampen.
- „Ruhige Darstellung“ gilt jetzt auch in Berlin: kein Wetterleuchten, langsamere Lichtwände und Lichtbilder, ein ruhiger Bär, nur ruhiges Feuerwerk und keine Filme in der Stadt.
- Straßenkampf: Alle fünfzehn Figuren stehen in der Stadt und lassen sich herausfordern. Gekämpft wird mit der eigenen Figur oder einem der neuen Helden an Ort und Stelle, eine Runde ohne Zeitlimit.
- Sechs neue Helden für Berlin und die Story, statt der selbst gestalteten Figur: die Siegesgöttin Viktoria, die Elfe Nyra, Balduin Bär, die Vampirin Gräfin Nox, der Drache Ignaz Glut und der Cyborg Kai 9, jeder mit drei eigenen Spezialangriffen und einem Schlusswort. Gewählt wird beim ersten Besuch in Berlin („Wer bist du?“), später über den Knopf „Figur“ (Taste C, am Controller RB / R1) und in der Story unter „Figur bearbeiten“. Die selbst gestaltete Figur bleibt wählbar.
- Der politische Zirkus: eine dritte Art von Helden neben Fantasy und Cyber, in der Auswahl mit „Zirkus“ überschrieben. Die Zirkusleute sind erfundene Typen des politischen Betriebs und keine wirklichen Personen; ihre Namen, Sprüche und Angriffe sind die Witze. Gewählt werden sie wie die anderen Helden, in Berlin und in der Story.
- Auswahl der Helden: Sie fasst jetzt bis zu zwölf Karten, im Dialog in zwei Reihen zu sechs, in niedrigen Fenstern und auf dem Handy in vier Spalten. Lange Namen stehen zweizeilig auf der Karte; im Story-Editor wird ein langer Name kleiner geschrieben, statt mitten im Wort umzubrechen. Der Story-Editor lässt sich jetzt auch mit einem Controller bedienen, solange die eigene Figur gewählt ist; vorher reagierte das Steuerkreuz dort nicht.
- Karten für Berlin: eine kleine, die sich mit dem Blick dreht, und eine große (Taste M) mit bekannten Orten, Straßennamen und den Gesichtern der Gegner. Wer besiegt ist, trägt einen Haken.
- Kampfstile für die eigene Figur: „Alle Kombos“ oder genau das Können einer der fünfzehn Figuren. Bisher hatte sie keine eigenen Kombos. Lange Listen unter „Techniken“ lassen sich danach filtern, womit eine Kombo beginnt, und im Training führt „Vorführen“ jede Kombo vor.
- Kurze Filme: in Berlin bei der Ankunft, bei der ersten Begegnung, nach einem Straßenkampf (bei einer Revanche mit gleichem Ausgang nicht noch einmal), an bekannten Orten und wenn alle besiegt sind; dazu in Arcade (Beginn, letzte drei Gegner, Ende), im Turnier (Beginn, Sieg) und in Survival (Ende). Alle lassen sich überspringen.
- Admin-Cheats für Kampf und offene Welt, etwa Unverwundbarkeit, Zeitlupe, Fliegen und jede Kombo zum Zusehen. Nur für den Admin, nie in Online-Kämpfen; ein so gewonnener Kampf zählt nicht. In der offenen Welt kann der Admin die Story abschließen und zurücksetzen, um Sperre und Freigabe von Berlin auszuprobieren.
- Controller: Ein Bildschirm, der nur den Zurück-Pfeil anbietet, wird nur noch mit B verlassen. Vorher warf dort jeder Knopf zurück ins Menü.
- Straßenkampf, Kombos, Cheats und Karten nach einer Prüfung nachgebessert: Blitz, Unschärfe und das Grau beim K.o. wirken auch auf der Straße. Die Kampfkamera rückt vor Wänden, Bäumen und Masten näher, statt hineinzugeraten. „Techniken“ beginnt mit den Grundlagen. Nach einer Niederlage liegt „Revanche“ auf der Bestätigungstaste. In Berlin steht, wie man geht und sich umsieht und wie viele Gegner besiegt sind. Auf der großen Karte rücken Namen von den Gesichtern der Gegner ab. Wer das Fliegen in einem Haus beendet, steht auf dessen Dach.
- Nach „Weiter“ im Pausenmenü konnte das Bild für den Rest des Kampfes schwarz bleiben. Behoben.
- Hochkant gehaltene Handys: Das Pausenmenü und „SCHLUSSWORT!“ passen auf den Bildschirm, auf dem Titelbild steht „Tippen“ nur noch einmal.
- Hauptmenü: Wer gleich nach der Wahl eines Punkts Esc oder B drückt, bleibt im Menü. Vorher öffnete sich der gewählte Punkt einen Moment später trotzdem.
- Entwicklung: Browser-Tests laufen ohne Server und sind Bedingung für die Veröffentlichung, Server-Tests laufen mit, der Build braucht unter Windows eine statt neunzig Sekunden.

## 0.7.9

- Hinweise und Quellen auch in der Handy-Fußzeile.

## 0.7.8

- Hinweise und Quellen am PC wieder in der Fußzeile.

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
- Preview unter /preview/ (noindex) aus dem preview-Branch, Hauptspiel bleibt stabil. (Inzwischen nicht mehr vorhanden.)
- Stil aller Bildschirme an Hauptmenü angeglichen (Carbon/Gold/Rot, Vorlage-Schrift).
- CI: Browser-Shard-Logs und Artefakte bei Fehlern sichern.

## 0.7.0

- Story-Charakter-Editor: Beim ersten Story-Einstieg eigene Figur erstellen (weibliche/männliche Vorlage, Gesicht, Frisur und Haarfarbe, Haut, Kleidung und Farben, Name), mit drehbarer 3D-Vorschau und Nahaufnahme. Die Figur wird im Browser gespeichert, erscheint in Story-Zwischenszenen, Kämpfen und HUD und kann jederzeit bearbeitet werden. Kapitel-Fortschritt bleibt unverändert, andere Modi bleiben getrennt. MakeHuman/MPFB-Assets CC0 (siehe ASSET_REGISTER).

## 0.6.22

- Character Select auf kleinen Bildschirmen ohne Namens-Animation (kein Flackern/Überlappen mehr in den Browser-Tests).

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
