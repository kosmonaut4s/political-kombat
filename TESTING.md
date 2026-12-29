# Tests

| Ebene | Befehl | Inhalt |
| --- | --- | --- |
| Typen | `npm run typecheck` | TypeScript im strengen Modus für App, Tests und Werkzeuge |
| Regeln | `npm run lint` | ESLint mit React-Hooks-Regeln |
| Logik | `npm test` | 888 Tests: Kampfregeln, Kombos, Ultimates, Runden, Schlusswort, Boss-Regel, KI, Modi, Figurendaten, Speicherprüfung, gemeinsam benutzte Bilder, Rollback, Rechenausdrücke in Shadern |
| Online | `npm test` | Teil der Logiktests (`net.test.ts`, `duel.test.ts`, `online.test.ts`): zwei Rechner spielen ganze Kämpfe über ein nachgebildetes Netz mit Verzögerung, Verlust und spätem Laden. Jedes Ereignis kommt auf beiden Seiten genau einmal an, beide zählen dasselbe, niemand läuft davon |
| Server | `cd server && npm test` | 70 Tests: Räume, Prüfung jeder Nachricht, Grenzen, Anmeldung und ihre Sperre, Feedback, Zählung, Schreiben auf ein volles oder gesperrtes Laufwerk, ungültige Adressen |
| Sprache | `npm test` | Teil der Logiktests (`i18n.test.ts`, `signs.test.ts`): kein deutscher Rest in Technikliste, Fantasienamen und Aufschriften der englischen Fassung |
| Start | `npm test` | Teil der Logiktests (`entry.test.ts`): kein fester Weg von der Startdatei zur 3D-Bibliothek |
| Kleidung der Story-Figur | `npm test` | Teil der Logiktests (`storyClothes.test.ts`), rechnet mit den echten GLB-Dateien, beide Körper, alle Kleidungsstücke: keine Tasche in der Achsel, keine Hose vor dem Jackensaum beim Gehen, keine Haut vor dem Ärmel, und im offenen Kragen fehlt keine |
| Partner | `npm test` | Teil der Logiktests: Würfe halten den Gegner mit den Händen, Deckung trifft auf Schlag, Seitenschritt, Übergänge ohne Sprung |
| Kamera | `npm test` | Teil der Logiktests: beide Kämpfer bleiben in jeder Lage im Bild, auch im Hochformat und über den Touch-Knöpfen |
| Inszenierung | `npm test` | Teil der Logiktests: Gangarten, Wege ohne Zusammenstoß, Kamerafahrten, Kampfeinstieg, Finale und Figurenvorstellung; Überspringen führt zum selben Endzustand |
| Story | `npm test` | Teil der Logiktests: zu jedem Absatz gibt es eine Szene, die Untertitel sagen jedes Wort; jede Szene endet gleich, ob angesehen, geblättert oder übersprungen; die Kamera steckt nie im Boden oder in einem Kopf; wer im Querformat deutlich im Bild steht, ist im Hochformat nie länger als 0,45 Sekunden daraus verschwunden |
| Schritte | `npm test` | Teil der Logiktests: ein Klang je Aufsetzen, Stille im Stand, lauter und tiefer bei schweren Körpern |
| Skill-Labor | `npm test` | Teil der Logiktests: alle 16 Moves des Effektlabors mit Phasen, Trefferpause und echten Trefferzonen |
| Haut und Bindung | `npm test` | Teil der Logiktests (`rig.test.ts`), rechnet mit den echten GLB-Dateien: Jedes Kinn bleibt am Kopf, und Netzpunkte, die an derselben Stelle liegen, hängen an denselben Knochen. So kann kein Riss aufgehen |
| Armhaltung | `npm test` | Teil der Logiktests, rechnet mit den echten GLB-Dateien: Aufnahmen vollständig und ohne Sprung am Schleifenende, keine Pose wie ein verbotener Gruß (24 Blickrichtungen) |
| Hände | `npm test` | Teil der Logiktests (`hands.test.ts`), misst an der echten Haut: natürliche Proportionen an allen fünfzehn Figuren; elf Stellungen der Hand und alle Wechsel dazwischen, langsam und schnell, ohne dass ein Finger mehr als 3 mm im anderen steckt; nie ganz still, nie ganz gleich |
| Hände am Körper | `npm test` | Teil der Logiktests (`touch.test.ts`), misst an der echten Haut: Jede Figur kann jede Haltung, die sie im Spiel zeigt, nach links und nach rechts gewandt. Zwischen Hand und Körper bleiben höchstens 4 mm Luft, keine Hand drückt tiefer als 3 mm ein, beim Atmen, Drehen und Verlagern des Gewichts 5 mm |
| Ruhehaltungen | `npm test` | Teil der Logiktests (`stands.test.ts`): Alle fünfzehn Stände sind verschieden, ein Bein trägt, die Arme hängen, links und rechts sind nicht gleich; in 38 Sekunden Stehen steht niemand ganz still und keine Hand ruckt; sprechende Hände bleiben vor dem Bauch und berühren nichts |
| Hintergrundleute | `npm test` | Teil der Logiktests (`people.test.ts`): Hände in der richtigen Größe mit einzelnen Fingern, Arme, die ihre Länge behalten, nie ein einzelner gestreckter erhobener Arm, keine Hand im eigenen Körper |
| Kontakt | `npm test` | Teil der Logiktests: Jeder Treffer der Simulation berührt im Bild den Körper des Gegners, der Konter hält Faust oder Fuß fest, Baerbock landet auf den Schultern, Hämmer treffen mit dem Kopf, schlagen auf den Boden und werden von einer Deckung aufgehalten |
| Effekte | `npm test` | Teil der Logiktests: Alle Effekte hängen an den Knochen, wandern mit der Figur, enden bei Unterbrechung und sind auch in LOW zu sehen; Ablauf der gelieferten Effekte |
| Bewegung | `npm run check:motion` | misst alle Bewegungen aller Figuren auf der sichtbaren Haut und vergleicht mit Grenzwerten, siehe unten. Dauer rund zwei Minuten |
| Bildfolgen | `npm run record -- <ordner>` | filmt 14 feste Kampfsituationen immer mit denselben Eingaben, um zwei Fassungen nebeneinander zu legen |
| Browser | `npm run build && npm run test:e2e` | 78 Tests am Produktions-Build in Chromium: Titel und lebendiges Menü, ruhiges Menü bei reduzierter Bewegung, Tastatur, nachgebildeter Controller vom Titel bis zur Revanche, in der Story und beim Belegen der Knöpfe, Auswahl, Kampfeinstieg und Finale samt Überspringen, Kampf, Pause, Training mit Debug-Ansicht, Skill-Labor, Arcade, Story mit Szenen und als Text, Bosskampf, Touch mit mehreren Fingern, Auswahl auf kleinen Handys, Auswahl ohne wachsenden Grafikspeicher, Offline-Start, selbsttätiger Wechsel auf eine neue Fassung im Menü, Ablösung einer Fassung bis 0.5.0 ohne Antippen, kein Neuladen, solange gewählt oder gespielt wird oder die Seite zu beschäftigt zum Antworten ist, Editor der Story-Figur, Auswahl ohne Maus (Outfit, Techniken, Escape, Tab), Texteingabe und Antworten auf Feedback mit Pfeiltasten, Verlassen des Menüs während „Fight“, Besuche zählen ohne Spur im Browser, „Alle Daten löschen“, Admin-Seite, auch wenn der Server ausfällt oder nicht schreiben kann, und eine Grafikkarte, die der Browser wegnimmt: Kampf und Auswahl gehen danach dort weiter, wo sie waren, mit demselben Bild und ohne mehr Speicher zu belegen. Ebenso eine Grafikstufe, die mitten im Kampf gewechselt wird oder sich nicht laden lässt. Dazu, ob alles auf den Bildschirm passt: das Blatt der Auswahl in vielen Fenstergrößen, auch hochkant und mit einer Schrift bis 200 %, Namen, Ansagen, Schlussworte und Turnierplan mit einer breiteren Schrift, Umlautpunkte in Überschriften, Fenster samt Scrollen mit Rad, Tasten und Controller, Logo, Pause und Touch-Knöpfe auf schmalen Handys, die Leiste im Training, lange Namen neben der Uhr und im Skill-Labor, Köpfe unter dem Titel der Auswahl. Die Anfragen des Menüs an den Server beantwortet dabei der Test |
| Balance | `npm run balance -- 40 0.7` | Siegquoten aller Paarungen, mit `boss` am Ende die Boss-Regel |

Die breitere Schrift ist die eigene des Spiels, für den Test auf 128 % gedehnt und als „Arial Narrow“ angemeldet. So breit ist Arial Narrow auf Macs und auf Rechnern mit Office, und die Überschriften nehmen sie, wo es sie gibt. Im Spiel misst `src/app/letters.ts` beim Start, wie breit die Schrift des Geräts wirklich ist.

Die Browser-Tests rechnen die Grafik auf dem Prozessor (SwiftShader). Sie prüfen Abläufe, nicht die Bildrate. 0.8.2 wurde mit zwei Fassungen geprüft: mit Chrome 159 und mit Chrome 153, das Playwright lädt und das auch auf GitHub läuft. Dort werden die Buchstaben auf ganze Bildpunkte gerundet, Texte sind deshalb mal etwas breiter, mal etwas schmaler. Mit `?debug` in der Adresse sind der laufende Kampf unter `window.__fight`, das Menü unter `window.__menu` und die Auswahl unter `window.__preview` erreichbar; nur so können die Tests eine Partie schnell zu Ende spielen. Das betrifft nur das eigene Gerät. Wer online so eingreift, bringt den eigenen Kampf durcheinander; eine Rangliste, die darunter leiden könnte, gibt es nicht.

## Bewegungsprüfung

`npm run check:motion` rechnet ohne Browser. Seit 0.8.0 misst er jede Bewegung in dem Tempo, in dem das Spiel sie zeigt, und Niederlagen nur bei den Figuren, die sie zeigen. Jede der fünfzehn Figuren spielt alle Clips einzeln und in Kämpfen gegen einen anderen, darunter Stehen, Gehen, Rennen, Springen, Ducken, Ausweichen, Seitenschritt, Blocken, alle Schläge, Tritte, Würfe, Spezialangriffe und Ultimates, Treffer, Stürze und Aufstehen. Dazu kommen Auftritt, K. o. durch leichten und schweren Treffer mit Siegerpose und jedes Schlusswort. Gemessen wird auf dem Netz, das auch gezeichnet wird. Liegt ein Wert über seiner Grenze, nennt der Befehl Figur, Bewegung und Bild und endet mit einem Fehler. GitHub führt ihn bei jedem Stand aus.

| Nr. | Situation | Messung | schlechtester Wert / Grenze |
| --- | --- | --- | --- |
| 1 | Arm durchdringt den Torso | Unterarm im Rumpf | 4,4 / 4,5 cm |
| | | Oberarm im Rumpf (Achselfalte) | 8,2 / 8,5 cm |
| | | dasselbe, wenn die Deckung den Schlag stoppt | 5,8 / 10 cm |
| 2 | Hand verschwindet im Körper | Hand im Rumpf, Kopf, Arm, Bein | 4,5 / 5,5 · 4,1 / 5 · 4,1 / 5 · 3,5 / 6,5 cm |
| | | Hand in der anderen Hand | 2,4 / 3 cm |
| | | verdeckter Teil der Hand | 24 / 25 %, im anderen Arm 27 / 35 % |
| 3 | Beine durchdringen sich | Unterschenkel, Fuß, Oberschenkel | 4,8 / 6,5 · 4,3 / 5,5 · 5,9 / 8 cm |
| 4 | Fuß sinkt in den Boden | Sohle, liegender Körper | 2,3 / 3 · 5,8 / 6,5 cm |
| 5 | Knie bewegen sich unnatürlich | Beugung, Abweichung von der Fußrichtung | 148 / 149° · 75 / 88° |
| 6 | Füße gleiten | Stehen, Ducken, Blocken, Springen | 0,4 / 1 cm je Bild |
| | | Gehen (Zehen beim Abdrücken) | 1,2 / 1,6 cm je Bild |
| | | Stehen dicht am Gegner, Ausweichen | 5,7 / 6 cm je Bild |
| | | Umdrehen nach dem Vorbeitauchen | 7,1 / 8 cm je Bild |
| | | Fußfeger, Drehung auf dem Ballen | 1,9 / 5 cm je Bild |
| | | Angriff, Rennen, Treffer, Sturz | 7,2 / 9,5 cm je Bild |
| | | beide Füße über dem Boden, ohne zu springen | 7,6 / 8 cm |
| 7 | Körperteile springen beim Wechsel | ohne Treffer, Angriff, Treffer und Sturz | 30,9 / 36 · 58,5 / 75 · 38,8 / 46 cm je Bild |
| | | Auftritt und Siegerpose | 21,6 / 30 cm je Bild |
| | | hin und wieder zurück (Zittern): Angriff, sonst | 8,2 / 12 · 8,1 / 10 cm |
| | | Hüfte: Absprung und Sturz, sonst | 23,1 / 25 · 14,7 / 16 cm je Bild |
| 8 | Kämpfer dringen ineinander ein | Schlag, Tritt, Block, Konter | 11,5 / 15 cm |
| | | Spezialangriff, Landung auf den Schultern | 16,1 / 20 cm |
| | | Vorbeitauchen am Gegner | 12,8 / 18 cm |
| | | Wurf (Körper an Körper) | 27,7 / 30 cm |
| 9 | Effekte lösen sich von den Figuren | `tests/unit/skills.test.ts` | 119 Tests |
| 10 | Treffer passen nicht zur Trefferzone | `tests/unit/contact.test.ts` | 30 Tests |
| 11 | Gleichgewicht beim Rückstoß | Schwerpunkt neben den Füßen | 15,1 / 23 cm |
| | | Zeit bis zum Ausfallschritt, auf einem Bein | 24 / 36 · 13 / 20 Bilder |
| | | dasselbe benommen vor einem Schlusswort | 54 / 60 · 45 / 52 Bilder |

Version 0.3.0 hatte zehn Situationen; „Kämpfer dringen ineinander ein“ kam in 0.4.0 dazu. Einige Grenzen sind seitdem höher, weil Schläge weiter ausholen und Körper sich berühren: Oberarm an der Deckung 10 statt 8,5 cm, Hand im Kopf 5 statt 4, liegender Körper 6,5 statt 6, benommener Ausfallschritt 60 statt 52 Bilder. In 0.5.0 kamen die beiden Messungen für Zittern und Hüfte dazu; die Grenze für den Unterschenkel stieg von 6 auf 6,5 cm, weil die Hüfte jetzt langsamer sinkt. Das Vorbeitauchen am Gegner hat eigene Grenzen, weil Berührung dabei dazugehört. „Auf einem Bein“ zählt jetzt jeden Fuß einzeln, vorher galten auch mehrere Schritte nacheinander als einer; die Grenze sank deshalb von 38 auf 20 Bilder. In 0.5.2 blieben alle Grenzen, wie sie waren. Beim liegenden Körper zählen Jackenschöße und lange Haare aber nicht mehr mit, weil der Shader sie auf den Boden legt (`uGround` in `cloth.ts`). Der Wert ist deshalb nicht mit den 6,3 cm aus 0.5.1 vergleichbar, und das Ausbreiten selbst misst die Prüfung nicht. Auch in 0.8.0 ist keine Grenze gestiegen.

Alle Grenzen stehen in `tests/unit/limits.ts`. Sie liegen knapp über dem heutigen schlechtesten Wert, an der Achselfalte und dort, wo ein Unterarm am Bein vorbeigeht, nur ein bis zwei Millimeter. Sie verhindern also Rückschritte und sind kein Beweis dafür, dass jede Bewegung schön aussieht.

Dass die Prüfung anschlägt, wurde mit absichtlich eingebauten Fehlern getestet: ohne Fußverankerung, ohne Beintrennung, ohne Rumpfmaß, ohne Bodenhöhe, ohne Übergang, mit freien Knien und ohne Ausfallschritt. Jedes Mal meldete sie die passende Situation. Dasselbe gilt für die Effekt-Tests mit fünf eingebauten Fehlern.

## Von Hand geprüft

Für 0.8.5, Figuren und Bewegungen jeweils neben dem Stand davor:

* Kragen, Hals, Achseln und Ärmel der acht geänderten Figuren aus der Nähe, von vorn, von den Seiten und von hinten, im Stand und in der Kampfhaltung. Ein dunkler Strich auf Lindners Kragen, der dabei neu hinzugekommen war, ist wieder weg
* Grafikstufe in der Pause gewechselt: hin und zurück, viermal schnell hintereinander, mit langsamen und mit fehlenden Dateien, mit nachgebildetem Controller, beim Neustart und beim Verlassen, und mit einer Grafikkarte, die währenddessen verloren geht. Danach stimmen Helligkeit, Schatten und Spiegelung mit einem Bild ohne Störung überein
* Konter gegen beide Hämmer, Brezel, Schranke und Golfschläger, gegen sieben Gegner, auf vier Entfernungen und von beiden Seiten, gemessen und als Bildfolgen; dazu gefangene Tritte, Fußfeger und 660 Treffer aus dem Laufen
* Auswahl in neun Handy- und Tabletgrößen mit 100 und 200 % Schriftgröße; der eingeklappte Knopf „Training einstellen“ in zehn Größen mit sechs Anordnungen der Touch-Knöpfe
* Musik: ein Ablauf vom Menü über alle sechs Arenen bis zum Ergebnis ohne Browser nachgerechnet, auch mit abgebrochenen Downloads. Es fehlt kein Ton, und nach jedem Kampf liegt wieder gleich viel im Speicher. Angehört hat das niemand

Für 0.8.4, die Figuren jeweils mit derselben Kamera neben dem Stand davor:

* die sieben Figuren mit den Zickzacklinien von vorn, von hinten, von der Seite und an der Taille; die Köpfe aller fünfzehn
* Krawattenknoten und Kragen von Merz und Söder aus vier Richtungen im Stand und in der Kampfhaltung, Revers von Pistorius, Hals und Kragen von Baerbock aus sechs Richtungen, Weidels Taschenklappe
* die Story-Figur mit beiden Körpern im Gehen und in der Kampfhaltung: Achsel, Jackensaum, Ärmel, Kragen, Knöchel
* Anhalten: 855 Stopps aller fünfzehn Figuren aus Gehen, Rennen und schnellem Hin und Her gemessen, einer als Bildfolge angesehen
* alle zwanzig Story-Szenen hochkant gemessen: höchstens 0,30 Sekunden ist jemand aus dem Bild, im Format 3:4 höchstens 0,37. Das gilt für alle, die im Querformat deutlich zu sehen sind
* Auswahl mit 100 bis 200 % Schriftgröße in vier Größen, mit Tasten und Mausrad. Wischen auf einem echten Bildschirm ist nicht geprüft
* Impressum mit den Angaben des Projektinhabers am Bildschirm, hochkant und quer, deutsch und englisch. Eine fremde Kopie des Projekts baut weiter den Platzhalter ein

Für 0.8.3:

* Auswahl mit drei statt vier Knöpfen in fünf Größen, vom kleinen Handy quer und hochkant bis 1366 × 768
* Impressum mit erfundenen Angaben und mit dem Platzhalter, am Bildschirm und hochkant. Ohne die Angaben steht auch nichts davon im Build
* Statistik im Admin-Bereich mit einem nachgebildeten Server
* die Nachfrage nach dem Ausliefern (`server/smoke.mjs`) an einem Server dieser Fassung, am noch laufenden älteren und an einer Adresse ohne Server: Sie meldet das Richtige und schlägt in den beiden letzten Fällen fehl
* der Build mit den neueren Paketen neben dem mit den alten: alle Dateien gleich bis auf die Reihenfolge einer Liste in `sw.js`

Das Ausliefern des Servers über GitHub selbst ist ungeprüft, dafür fehlt der Schlüssel ([DEPLOYMENT.md](DEPLOYMENT.md)).

Für 0.8.2:

* Auswahl gegen Computer, im Wahlkampf und als Kandidatenliste in 59 Größen von 568 × 320 bis 3440 × 1300 und in 17 Hochformaten von 320 × 568 bis 1080 × 1920, auf Deutsch und Englisch, mit echten und erfundenen Namen, mit der Schrift des Spiels und mit einer so breiten wie Arial Narrow. Ein Programm sucht dabei abgeschnittene, verdeckte und überlappende Texte, dazu ausgewählte Bilder mit den Augen. Gekürzt wird nur noch bei 900 × 481 ein langer erfundener Name mit der breiten Schrift
* alle übrigen Seiten, Ansagen, Pause, Techniken, Training, Skill-Labor und Ergebnis auf dieselbe Weise in fünf bis acht Größen; im Turnierplan jeder Name an jeder Stelle in zwölf Größen, die Namen neben der Uhr in sechzehn
* Köpfe aller fünfzehn Figuren unter dem Titel der Auswahl, hochkant in sieben Größen vom kleinen Handy bis zum Tablet, allein und zu zweit
* Touch-Knöpfe, Pausenknopf und Trainingsleiste in zwölf Handygrößen, auch mit den Leisten des Browsers und mit nachgebildeter Kerbe; jeder Knopf mit nachgebildeten Berührungen
* Auswahl und Fenster mit Pfeiltasten, Tab und Escape in WebKitGTK 2.52.6 (dieselbe Technik wie Safari) und in Firefox 162. Kein echtes Safari, kein echtes iPhone
* Filme der Schlussworte, früh übersprungen: je Art eines auf Bildern vorher und nachher

Für 0.8.1, auf Bildern aus dem Spiel selbst:

* Hals und Kragen aller fünfzehn Figuren groß aus sechs Richtungen, jeweils neben dem Stand davor
* alle fünfzehn Gesichter mit halb und ganz geschlossenen Augen vorher und nachher, außerdem mit offenen: Da sind vierzehn auf den Bildpunkt gleich geblieben, bei Pistorius ist nur der graue Fleck neben der Iris weg
* die Lider auf LOW, MEDIUM und ULTRA an Pistorius, Weidel und Merkel
* alle fünfzehn Porträts und beide Gruppenbilder

Für 0.8.0, auf Bildern aus dem Spiel selbst:

* alle fünfzehn Figuren in jeder ihrer Ruhehaltungen: von vorn, schräg, von der Seite und in voller Größe, dazu beide Hände aus der Nähe
* Einzug, Sieg und Niederlage aller fünfzehn Figuren mit der Kamera des Spiels
* alle zwanzig Story-Szenen mit der eigenen Figur, je zwölf Bilder. Zwei Fehler dabei gefunden und behoben: Bildausschnitt in Kapitel 4, Scheinwerfer in Kapitel 5
* ein Story-Kampf mit den drei Kombos der eigenen Figur und einem Namen von 22 Zeichen bis zur Ergebnistafel
* die eigene Figur im lockeren Stand mit mehreren Körpern und aus mehreren Richtungen, dazu die Vorlagen im Editor
* alle fünfzehn Porträts, beide Gruppenbilder, Habecks Kinn und Hals aus sechs Richtungen vorher und nachher, die Kragen von Lindner, Merkel, Merz, Putin, Scholz, Söder, Trump und Weidel
* Hauptmenü am Bildschirm und auf dem Handy quer; Auswahl in acht Größen von 360×640 bis 1920×1080, dazu in WebKitGTK 2.52 (drei Größen) und Firefox 162 (eine Größe); Editor, Einstellungen, Admin, Impressum, Feedback und Online am Bildschirm sowie auf dem Handy quer und hochkant

Für 0.5.3, auf Bildern aus dem Spiel selbst:

* Jacken aller fünfzehn Figuren mit waagerecht gehobenen Armen, von vorn und von hinten
* Hände an Hammer, Windrad, Schranke, Schlägern, Brezel und Maßkrug, in allen fünf Würfen und beim Konter
* Lindners Armbanduhr aus mehreren Richtungen
* alle fünfzehn Porträts und beide Titelbilder, dazu alle dreißig Ärmelenden

Für 0.5.2, auf Bildern aus dem Spiel selbst:

* Schultern und Kampfhaltungen aller fünfzehn Figuren, dazu Hände und Haltung im Stand als Bogen mit allen Figuren (`tools/hands.html`)
* Ärmelenden aller fünfzehn Figuren aus der Nähe
* Gang und Lauf: alle fünfzehn Gangarten für Menü, Auswahl und Story von der Seite und von vorn, dazu Gehen vorwärts und rückwärts und Rennen im Kampf bei Merz, Baerbock und Söder
* letzter Durchgang vor der Veröffentlichung: alle fünfzehn Figuren von vorn, von beiden Seiten schräg, von der Seite und von hinten, jeweils in Kampfhaltung, im lockeren Stand und mit verschränkten Armen, dazu beide Hände aus der Nähe und die neuen Porträts
* waagerecht gehobene Arme bei neun Figuren, bei sechs davon neben derselben Haltung in 0.5.1
* Merkels Spezialangriff mit der neuen Raute

Vor 0.5.2:

Bildschirmaufnahmen in Chromium: alle Menüs bei 1280×720, 844×390 (Handy quer), 667×331 (kleines iPhone quer), 390×844 (Handy hoch) und 1180×820 (Tablet), alle sechs Arenen, alle Spezialangriffe und die fünf Arten von Schlussworten.

Für 0.2.0 dazu: alle fünfzehn Figuren von allen Seiten, alle Aufnahmen, Auftritte und Siegerszenen, Wutausbruch der Bosse, die Übergänge nach einem Schlusswort.

Für 0.4.0 dazu: die 14 festen Situationen vorher und nachher, alle Würfe mit allen Figuren, die 16 Moves des Effektlabors neben dem Original und mit jeder Figur von beiden Seiten, Ultimates in allen Arenen und Qualitätsstufen, Kampfeinstieg aller fünfzehn Figuren in allen Arenen, Finale nach jeder Art von Schlusswort, Hauptmenü mit allen Menüpunkten, Auswahl, jeweils am Bildschirm, am Handy quer und hochkant.

Für 0.5.0 dazu: alle fünfzehn Figuren im lockeren Stand und ihre Hände aus der Nähe, alle zwanzig Story-Szenen quer und hochkant, Hammerangriffe auf vier Entfernungen mit und ohne Deckung, Kampfeinstieg, Auswahl, Ultimate und Finale mit „Ruhiger Darstellung“, alle Menüseiten bei 640×300, 667×375, 360×640 und 320×568 (ein Skript sucht Texte unter Knöpfen und außerhalb des Bildes, Auffälliges wurde angesehen).

Die 14 festen Situationen wurden für 0.5.0 noch einmal vollständig gefilmt und durchgesehen. Dazu lief ein Dauertest: alle Bewegungen dreimal hintereinander in einem einzigen Kampf, je Figur 20.490 Bilder, rund 22.000 Messwerte. Von Runde zu Runde wird nichts schlechter. Der erste Durchgang fand zwei Fehler, die die Bewegungsprüfung bis dahin nicht kannte: Wer nach vorn auswich, lief durch den Gegner hindurch, und danach sprangen beide auseinander. Beides ist behoben und gehört jetzt zur Bewegungsprüfung. Im zweiten Durchgang lagen noch 15 Messwerte über einer Grenze, die meisten knapp. Am weitesten: Weidels Bein steckte bei „Marktwirtschaft“ dicht am Gegner einmal 24 statt höchstens 20 cm in ihm, Gysis Hand sprang einmal 85 statt höchstens 75 cm weit. Das Skript dafür liegt nicht im Projekt.

Für 0.3.0 dazu: alle Spezialangriffe, Kombo-Enden und Schlussworte als Bildfolgen neben ihrer Vorlage, die vier gelieferten Effekte mit Treffer und Gegenwehr, Kontakt aller Grundangriffe bei großen und kleinen Gegnern, Aufstehen, Rückstoß, Sturz und Landung in allen sechs Arten von Schlussworten, Titel und Hauptmenü in sechs Fenstergrößen, Debug-Ansicht auf Desktop und Handy.

Die öffentliche Testfassung 0.8.2 wurde in Chromium unter ihrer echten Adresse geprüft: ein Kampf mit Tastatur, einer per Touch, einer mit nachgebildetem Controller samt Revanche, eine Story-Szene, die eigene Figur und die Tastenbelegung mit dem Controller, der Grafikspeicher der Auswahl, Installationsdaten, Menü und Kampf ohne Verbindung. Dazu ein ganzer Online-Kampf zwischen zwei Browserseiten über den echten Server, am Ende mit gleicher Ergebnistabelle auf beiden.

Außerdem in WebKitGTK 2.52 (gleiche Browserfamilie wie Safari, aber nicht Safari selbst) und Firefox 162:

* 0.2.0, jeweils in MEDIUM und HIGH: Menü, Auswahl, Laufen, Treffer, Spezialangriff, Pause, keine Fehlermeldungen
* 0.3.0, WebKitGTK in MEDIUM und Firefox in HIGH: alle 45 Spezialangriffe und zwei Schlussworte je Figur, keine ungültigen Bildpunkte, keine Fehlermeldungen. Nach dem letzten Umbau der Stürze noch einmal als Stichprobe mit je zwei Figuren
* 0.5.0, WebKitGTK in MEDIUM und Firefox in HIGH: alle 45 Spezialangriffe, 15 Ultimates und 31 Schlussworte, keine ungültigen Bildpunkte, keine Fehlermeldungen. Dazu in jedem der beiden Browser die ersten 27 Sekunden von acht Story-Szenen, zusammen 13 der 20 Szenen
* 0.5.2 als Stichprobe mit den neuen Händen und Schultern: WebKitGTK in MEDIUM mit Selenskyj, Baerbock, Merkel und Lindner, Firefox in HIGH mit Putin, Weidel, Söder und Wagenknecht, je drei Spezialangriffe und zwei Schlussworte. Keine ungültigen Bildpunkte, keine Meldungen

Solche Durchläufe haben schon drei Fehler gezeigt, die in Chromium nicht auffielen: grelle Linien (behoben in 0.1.1), einen Hinweis auf eine neue Fassung beim ersten Besuch (behoben in 0.2.0) und einzelne schwarze Bildpunkte am Mund, weil allen fünfzehn Modellen an wenigen Eckpunkten die Oberflächenrichtung fehlte (in 0.5.0 beim Laden ergänzt, seit 0.5.1 in den Dateien selbst).

Ungültige Bildpunkte zählt `window.invalidPixels()` in `tools/arena.html`, in `tools/fight.html` der Schalter `check`. Menü, Story-Szenen und Requisiten zeigt `tools/menu.html` Bild für Bild. SwiftShader zeigt solche Fehler nicht, Mesa schon.

## Ruckeln im Menü und in Szenen

Gemessen wurden die ersten 14 Sekunden nach dem Antippen des Titels, also Eröffnung und Beginn des Menüs, in Bildgröße eines quer gehaltenen Handys (844×390) mit viermal langsamerem Prozessor. Die Grafik rechnet dabei ein Prozessor statt eines Grafikchips. Die Werte sagen deshalb, wie viel das Spiel selbst rechnet und wie lange es das Bild dabei aufhält, nicht wie schnell ein bestimmtes Handy ist.

| Messung | LOW, 0.5.0 | LOW, 0.5.1 | MEDIUM, 0.5.0 | MEDIUM, 0.5.1 |
|---|---|---|---|---|
| Bilder in 14 Sekunden | 373 | 528 | 410 | 606 |
| Rechenzeit je Bild | 18,5 ms | 12,5 ms | 17,0 ms | 12,6 ms |
| Arbeit zwischen den Bildern, die das nächste aufhält | 3,2 s | 0,28 s | 2,5 s | 0,27 s |
| längste Unterbrechung | 681 ms | 79 ms | 435 ms | 67 ms |

Den Takt selbst prüft `tests/unit/pace.test.ts` an rund 480 nachgebildeten Geräten: Bildschirme mit 30 bis 144 Hz, langsame Grafik, langsamer Prozessor, einzelne Aussetzer. Im Browser wurde zusätzlich die Bildfolge auf 30, 60, 90 und 120 Hz begrenzt. Bei 30 bis 90 Hz blieben alle acht Figuren und die volle Auflösung stehen.

Alle 463 Klänge wurden in Chromium mit frisch berechneten verglichen, je 67 in Firefox 162 und WebKitGTK 2.52: Sie setzen in Chromium und WebKit auf die Abtastung genau gleich ein.

Der allererste Besuch, bei dem noch nichts auf dem Gerät liegt, wurde über eine gedrosselte Leitung gemessen, ohne die Komprimierung, die GitHub zusätzlich anwendet: vom Öffnen der Seite bis zum lebendigen Menü vergehen 18,6 Sekunden bei 5 Mbit/s, 9,6 bei 12 Mbit/s und 5,4 bei 40 Mbit/s. In 0.5.0 waren es 18,0, 9,1 und 5,7 Sekunden, dort allerdings ohne Klangdateien. Bis dahin steht das gemalte Menübild.

## Zeichenaufwand

Dreiecke und Zeichenaufrufe je Bild, gemessen mit `tools/fight.html` und `tools/menu.html` in Bildgröße eines quer gehaltenen Handys (915×412 Punkte, MEDIUM mit 1,5-facher Auflösung). Das sagt, was ein Gerät zeichnen muss, nicht wie schnell es das schafft. Die Werte stammen aus 0.5.0. Die neuen Hände und die Hände der Hintergrundleute sind darin noch nicht enthalten. Seit 0.8.1 haben die drei gröberen Detailstufen der Körper im Schnitt 3, 8 und 17 % mehr Dreiecke, weil der Streifen am Hals eigene Ränder im Bild hat; die feinste ist praktisch gleich geblieben.

| Szene | MEDIUM | LOW |
|---|---|---|
| Kampf, alle sechs Arenen | 59.000 bis 168.000 Dreiecke, 39 bis 78 Aufrufe | 46.000 bis 130.000 Dreiecke, 28 bis 64 Aufrufe |
| Hauptmenü mit dreizehn Figuren | 272.000 Dreiecke, 121 Aufrufe | 94.000 Dreiecke, 75 Aufrufe |

Am großen Bildschirm (1920×1080, HIGH) sind es im Kampf rund 212.000 Dreiecke, im Hauptmenü je nach Einstellung der Kamera 246.000 bis 495.000.

## Grafikspeicher

Gezählt werden alle Texturen, Netze und Bildpuffer, die das Spiel anlegt und wieder freigibt. Was der Treiber zusätzlich verbraucht, ist nicht dabei. Höchste Werte, gemessen in 0.5.0, also vor den neuen Händen:

| Szene | LOW, 915×412 | MEDIUM, 915×412 bei 1,5-facher Auflösung | HIGH, 1920×1080 |
|---|---|---|---|
| Kampf mit Ultimate, alle sechs Arenen | 76 MB | 138 MB | 332 MB |
| Hauptmenü mit dreizehn Figuren | 68 MB | 157 MB | 405 MB |

Wer lange spielt, darf nicht immer mehr Speicher brauchen, sonst lädt ein Handy die Seite mitten im Kampf neu. Deshalb wurde derselbe Ablauf aus Auswahl, Kampf und Menü mehrmals hintereinander gemessen (LOW, 667×331 bei 0,6-facher Auflösung, Menü ohne 3D; hier zählt der Zuwachs, nicht die Höhe):

| Grafikspeicher im Kampf | 1. Runde | 2. | 3. | 4. | 5. |
|---|---|---|---|---|---|
| vorher | 48 MB | 54 MB | 59 MB | 64 MB | 70 MB |
| jetzt | 44 MB | 44 MB | 44 MB | 45 MB | 45 MB |

Zwei Dinge blieben liegen: die Umgebungsspiegelung der Auswahl (4 MB je Besuch) und die Netze der Modelle, die aus dem Zwischenspeicher fielen (1,3 MB je Figur). Beides wird jetzt freigegeben. Ebenso geprüft, je drei Durchgänge ohne Zuwachs: lebendiges Hauptmenü, alle zwanzig Story-Szenen, alle fünfzehn Ultimates und dreißig der 31 Schlussworte. Der Arbeitsspeicher der Seite wuchs in fünf Runden von 17 auf 19 MB, dazu kommen gleichbleibend rund 80 MB Daten, vor allem Ton.

## Nicht geprüft

* echte Geräte: Android, iPhone, iPad
* Safari auf iPhone, iPad und Mac
* Bildrate auf echten Grafikkarten
* echte Gamepads (in den Browser-Tests läuft ein nachgebildeter Controller nach Web-Standard mit)
* Klang mit den eigenen Ohren; gemessen wurden Lautstärke, Übersteuerung und Aussetzer
* die Schrift Bahnschrift, die Windows für Überschriften liefert
* Hände, Schultern und Gang neben Aufnahmen echter Menschen; beurteilt wurden sie nach üblichen Körpermaßen und nach Augenmaß

## Prüfliste für echte Geräte

1. Seite öffnen, Titel antippen, Ton hörbar?
2. Einzeldebatte starten. Unter Einstellungen → Grafik „Bildrate anzeigen“ einschalten und den Wert notieren.
3. Gleichzeitig laufen und schlagen. Verschiebt oder vergrößert sich die Seite?
4. Während des Kampfes die App wechseln und zurückkehren. Der Kampf muss pausiert sein.
5. Zum Startbildschirm hinzufügen, von dort starten, danach im Flugmodus noch einmal.
