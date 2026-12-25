# Bewegung, Körperphysik und Effekte

Wie aus einem Zustand der Simulation ein Bild wird, welche Fehler die Versionen 0.2.0 bis 0.4.0 hatten, was sie verursacht hat und was offen ist. Quelle: `src/game/animation`, `src/game/characters/cloth.ts`, `src/game/effects/skills`.

## Reihenfolge eines Bildes

Animation und Physik ziehen nicht gegeneinander, weil genau eine Stelle Knochen schreibt: `PoseRig.apply`. Alles davor verändert nur die Pose (49 Zahlen) oder die Ziele von Händen und Füßen.

| Schritt | Baustein | Aufgabe |
| --- | --- | --- |
| 1 | `combat/sim.ts` | Ort, Treffer, Rückstoß und Schaden, 60 Schritte pro Sekunde. Einzige Quelle für die Bewegung über den Boden |
| 2 | `Animator` | wählt Aufnahme oder gezeichneten Clip, legt den Kontakt genau auf das Bild, in dem die Trefferzone aktiv wird |
| 3 | `reflex.ts` | Trefferreaktion: Hüfte, Lende, Brust und Kopf als Kette von Massen an gedämpften Federn. Der Stoß greift an der Trefferstelle an und läuft durch die Kette |
| 4 | `inertia.ts` | Übergang: Der Unterschied zur letzten Pose klingt samt Geschwindigkeit ab, statt umzuschalten |
| 5 | `Body`, `aim.ts`, `catch.ts`, `throws.ts`, `tool.ts` | führt Faust oder Fuß zum Körper des Gegners, fängt Schläge beim Konter, verbindet beide Körper im Wurf, bringt die Deckung an den Schlag, führt Requisiten mit beiden Händen, hält Arme, Beine und Köpfe außerhalb des Gegners |
| 6 | `footing.ts` | verankert stehende Füße auf dem Boden, setzt Schritte, wenn der Körper sich entfernt |
| 7 | `slack.ts` | Hände und Füße hängen wie Massen an Federn: straff in der Deckung, locker nach einem Treffer, fast frei im Fall |
| 8 | `legs.ts`, `arms.ts` | Zwei-Knochen-IK mit Beugerichtung für Knie und Ellbogen, beweglicher Schultergürtel, Gelenkgrenzen, Selbstkollision |
| 9 | `cloth.ts` | Jackensaum und lange Haare als Massen an Federn, nach außen frei, nach innen gebremst |
| 10 | `effects/skills` | liest die fertigen Knochen und zeichnet daran |

Während der Trefferpause steht das Bild, nur die Reaktion des Getroffenen läuft bis zu 3,2 Bilder voraus. Dadurch sieht man den Einschlag, bevor die Bewegung weitergeht.

### Zwei Körper

Beide Kämpfer wissen voneinander. Trifft im selben Bild etwas auf den anderen Körper, wird die Pose ein zweites Mal mit dieser Kenntnis gerechnet.

* **Schlag und Block:** Die Deckung geht dem Schlag entgegen, fängt ihn an Unterarm oder Hand und gibt nach. Der Schlag endet dort und läuft nicht durch sie hindurch.
* **Schlag und Ausweichen:** Wer ausweicht, duckt und dreht den Rumpf aus der Bahn. Mit hoch oder runter geht es seitlich vorbei.
* **Vorbeitauchen:** Wer nach vorn ausweicht, kommt auf der anderen Seite des Gegners heraus. Die Simulation lässt ihn dabei durch ihn hindurch, im Bild geht er um ihn herum: Spieler 1 vor ihm, Spieler 2 hinter ihm. Er schaut geradeaus und dreht sich beim Aufstehen um. Der andere macht Platz und folgt ihm nur mit Kopf und Oberkörper, damit seine Füße nicht kreuzen. Ein Schlag, der schon unterwegs ist, folgt ihm nicht.
* **Ineinander geraten:** Stehen danach noch beide am selben Fleck, trennt die Simulation sie in einem einzigen Schritt. Das Bild holt diesen Weg in rund zehn Bildern nach. Solange ein Schlag noch treffen kann, stehen dagegen beide genau dort, wo die Simulation sie hat. Wer überrannt wird, geht also sofort mit dem Ansturm mit.
* **Dicht beieinander:** Unter 1,3 m gehen beide zusammen 26 cm aus der Linie, damit nicht Bein gegen Bein steht. Die Simulation bleibt dabei auf ihrer Linie.
* **Wurf:** Fünf Partnerbewegungen, in denen die Hände den anderen wirklich halten. Der Geworfene folgt den Händen bis zum Loslassen.

Gemessen wurden Durchtauchen und Landungen in 17 Lagen dicht am Gegner, jede Figur gegen zwei andere:

| Messwerte über der Grenze | vorher | jetzt |
| --- | --- | --- |
| Körper tiefer als 15 cm im Gegner | 684, bis 33 cm | 4, bis 17 cm |
| Hüfte springt in einem Bild zu weit | 456, bis 43 cm | keine |
| Hand oder Fuß springt in einem Bild zu weit | 482, bis 103 cm | 19, bis 64 cm |

Die 19 übrigen Sprünge und drei der vier tiefen Stellen gehören zu einer einzigen Lage: Jemand läuft unter einem Sprung hindurch, und der andere landet auf ihm.

| Wurf | Figuren |
| --- | --- |
| Handschlag, der nicht loslässt | Trump, Lindner, Scholz |
| Beinfeger | Merkel, Putin, Weidel, Gysi |
| Schwung im Kreis | Habeck, Baerbock, Selenskyj |
| Ausheben | Söder, Pistorius, Merz |
| Stoß | Wagenknecht, Lauterbach |

### Aufbau eines Angriffs

1. **Ausholen:** Das Gewicht geht auf den hinteren Fuß, Schulter und Hüfte drehen auf.
2. **Ausführung:** Die Hüfte beginnt, dann folgen Rumpf, Schulter und zuletzt Hand oder Fuß.
3. **Kontakt:** Die Faust liegt am Körper des Gegners, das Bild steht je nach Wucht 6 bis 16 Bilder.
4. **Nachschwingen:** Die Bewegung läuft mit ihrer Geschwindigkeit aus.
5. **Rückkehr:** Der Schwung geht in die Deckung über, die Füße setzen dafür Schritte.

### Selbstkollision

`Trunk` misst Bauch, Brust und Kopf jeder Figur am eigenen Netz (16 Richtungen je Querschnitt), `limbs.ts` die Dicke von Armen und Beinen samt Stoff. Der Arm sucht zuerst durch Drehen des Ellbogens einen freien Weg, danach weicht die Hand aus. Zwei Arme gehen umeinander herum, Beine schieben sich auseinander.

### Hängende Arme

Ein Arm, der nur herunterhängt, folgt eigenen Regeln (`HANG` und `LEAN` in `arms.ts`). Vorher standen die Arme im lockeren Stand ab. Sechs Ursachen kamen zusammen:

| Ursache | Änderung |
| --- | --- |
| Das Ziel der Hand lag seitlich neben der Hüfte, also dort, wo Jacken am breitesten sind | es liegt näher am Körper, fast senkrecht unter der Schulter |
| Die Selbstkollision schob das Ziel bei breiten Figuren weiter nach außen | ein hängender Arm liegt an der Jacke an, Ärmel und Stoff geben dabei höchstens rund 3 cm nach |
| Das Ziel richtete sich nur nach der Körpergröße. Für die meisten Arme war es zu weit weg, sie waren ganz durchgestreckt | es richtet sich nach der Länge des eigenen Arms |
| Nur der ganze Arm konnte der Jacke ausweichen, und die Hand drehte sich dabei mit | der Ellbogen weicht aus, die Hand behält ihre Richtung |
| Wer zur Seite sah, drehte die Schultern bis zu 22°, die Ziele der Hände blieben stehen. Ein Arm schwebte dann vor dem Bauch | hängende Arme gehen mit den Schultern mit (`attention.ts`) |
| Hielt die Jacke eine Hand kurz fern, galt der Arm nicht mehr als hängend und kam nicht zurück | ob ein Arm hängt und wie weit er gestreckt ist, entscheidet die Pose und nicht der Ort, an dem die Hand gerade ist |

Gemessen über drei Sekunden im lockeren Stand, Mittel aller fünfzehn Figuren, Handgelenk gegen Schultergelenk:

| | vorher | erster Versuch | jetzt |
| --- | --- | --- | --- |
| Hand weiter außen | 17,0 cm | 8,7 cm | 9,6 cm |
| Hand weiter vorn | 11,6 cm | 20,7 cm | 11,5 cm |
| Ellbogen gebeugt | 9° | 20° | 23° |

Der erste Versuch holte die Arme nur seitlich heran und ließ sie dafür vorn stehen. Aufgefallen ist das erst auf Bildern vom Einzug.

### Kontrollierter Sturz

Es gibt bewusst keine frei fallende Gliederpuppe. Stürze folgen aufgenommenen Bewegungen, Hände und Füße schwingen dabei als Massen nach, der Rumpf liegt auf dem Boden statt darin. Weil jede Masse an einer Feder zur Pose hängt und jede Gelenkgrenze weiter gilt, kann sich keine Figur verformen oder auseinanderfallen.

### Requisiten

Hammer, Schläger, Schranke und Brezel haben eine eigene Bahn (`tool.ts`), die Hände folgen ihr. Bei einem Hammer zählt der Kopf und nicht der Stiel: Zehn Punkte seines Kopfes werden gegen den Körper des Gegners und gegen den Boden gemessen. Stößt er an, hält seine Bahn dort an, bis der Weg wieder frei ist.

* **Treffer:** Die Schlagfläche liegt im Bild des Treffers am Gegner an. Danach schlägt der Kopf auf den Boden, mit Staub, dumpfem Ton und einem kleinen Stoß der Kamera.
* **Deckung:** Sie hält den Hammer auf und wirft ihn zurück.
* **Zu dicht dran:** Wer den Hammer schwingt, wird bis zu 35 cm weiter hinten gezeichnet. Reichweite und Treffer der Simulation bleiben gleich.
* **Am Ende** schrumpft die Requisite in der Hand, statt von einem Bild zum nächsten zu verschwinden.

### Schritte

`cinematic/Steps.ts` hört auf die gezeichneten Füße. Ein Schritt klingt in dem Bild, in dem der Fuß wirklich aufsetzt, und um so lauter, je schneller er herunterkommt. Wer steht, ist still. Es gibt drei Böden: trockener Stein, nasser Stein und der polierte Boden der Hallen. Schwere Körper klingen lauter und tiefer, hohe Absätze heller; beides wird am Modell der Figur gemessen. Das gilt im Kampf, beim Einzug, in der Auswahl, im Menü und in der Story.

## Warum Arme und Füße in 0.4.0 zitterten

In 0.4.0 sprangen einzelne Gelenke für ein Bild zur Seite und wieder zurück, vor allem im Treffer, beim Wurf und beim Aufrappeln. Außerdem sackte die Hüfte für einzelne Bilder ab, sobald ein Fuß aufsetzte. Die Ursachen:

| Ursache | Änderung |
| --- | --- |
| Steckt ein Arm oder Bein im Gegner, wird das Bild ein zweites Mal gerechnet. Der zweite Durchgang begann beim Ergebnis des ersten | er beginnt dort, wo die Glieder vor dem Bild waren |
| Zwei gleich gute Wege um einen Körper oder den anderen Arm, und jedes Bild war ein anderer der kürzere | wiederholtes Umkehren wird gedämpft, eine einzelne Wende bleibt frei |
| Die Zehen richteten sich danach, wie der Fuß im Bild davor stand | sie richten sich nach dem jetzigen Stand |
| Die zweite Hand am Hammer wich dem ersten Arm aus und ließ den Stiel los | sie bleibt am Stiel |
| Die Hüfte folgte jedem aufsetzenden Fuß sofort | sie kommt mit dem Fuß herunter: höchstens 2,4 m/s abwärts und 1,5 m/s aufwärts |
| Weiche Knie aus einem Kampf blieben bis in den nächsten | jeder Kampf beginnt ohne Rest |

Gemessen mit allen fünfzehn Figuren in denselben Kampfsituationen, gegen Lindner oder Scholz. Gezählt sind Stellen, an denen ein Gelenk von einem Bild zum nächsten mindestens 3 cm hin und wieder zurück springt:

| | 0.4.0 | 0.5.0 |
| --- | --- | --- |
| Stellen insgesamt | 263 | 89 |
| davon ab 5 cm | 152 | 31 |
| davon ab 8 cm | 80 | 3 |
| davon ab 12 cm | 43 | 1 |
| Hüfte fällt oder steigt um mehr als 4 cm je Bild | 244, bis 26,7 cm | 91, bis 4,5 cm |

Die eine Stelle über 12 cm ist die Wade eines Geworfenen in dem Bild, in dem der Wurf ihn loslässt.

## Warum die Bewegung in 0.3.0 steif wirkte

Version 0.3.0 war sauber, aber steif: Nichts steckte mehr ineinander, und trotzdem sah es nach abgespielten Posen aus. Vor der ersten Änderung wurden deshalb alle Situationen aus `tools/situations.json` gefilmt und die Körperteile einzeln vermessen. Das waren die Ursachen:

| Ursache | Gemessen in 0.3.0 | Änderung | Gemessen in 0.4.0 |
| --- | --- | --- | --- |
| Der Schultergürtel bewegte sich nicht | Schulter schiebt beim Haken 0 bis 0,1 cm vor | Schlüsselbein und Brust als eigene Gelenke, 49 statt 42 Werte je Pose | 2 bis 4 cm |
| Der Rumpf war ein Block: Hüfte und Brust drehten gleichzeitig, oder die Brust war zuerst da | Haken: Hüfte dreht 51°, Brust 73 bis 77° | Schläge neu gezeichnet und mit eigener Zeitkurve je Körperteil (`kinetics.ts`): Standbein, Hüfte, Rumpf, Schulter, Faust | Hüfte 139°, Brust 237 bis 240° (hin und zurück) |
| Die andere Hand blieb stehen | Haken: Weg der freien Hand 105 bis 117 cm | sie zieht zurück an die Wange und trägt den Schwung mit | 205 bis 225 cm |
| Schwere Kopftreffer warfen weniger zurück als leichte | Haken: Kopf 21 cm, Rückneigung 11°. Jab: 33 cm und 28° | gezeichnete Bewegung und Federn arbeiteten gegeneinander; jetzt trägt der Clip nur noch die Richtung, die Wucht kommt aus der Kette | Haken 49 bis 51 cm und 42 bis 44°. Jab 31 bis 33 cm und 27° |
| Vier gleiche Grundhaltungen, keine Schritte im Stand | fast deckungsgleiche Umrisse | eigene Haltung je Figur, Atem, Gewichtsverlagerung und kleine Schritte im Rhythmus des Temperaments | – |
| Beide Kämpfer standen auf derselben Linie mit demselben Bein vorn und drangen ineinander ein | bis zu 31 cm (Aufwärtshaken) | Gliedmaßen weichen dem anderen Körper auf ganzer Länge aus, siehe „Zwei Körper“ | Schläge, Tritte, Blocks und Konter höchstens 15 cm, Würfe bis 29 cm (Körper an Körper, von außen nicht zu sehen) |
| Tritte ohne Gegenbewegung | Rumpf lehnt beim Roundhouse 10° zurück | Standbein dreht mit, der Rumpf lehnt sich gegen das Bein | 43° |
| Ein Wurf für alle, der Gegner schwebte | Sprung von 21 bis 30 cm beim Zugreifen und Loslassen | fünf Partnerbewegungen mit Griff, Anheben und Wurfbahn | kein Sprung |
| Beine nie gestreckt, auch im Stand | Kniebeuge mindestens 30° | eigene Grenze für aufrechte Szenen | Szenen stehen aufrecht |

Mehrere Schreiber auf denselben Knochen, der erste Verdacht, gab es nicht. Es war immer schon nur `PoseRig.apply`. Gegeneinander gearbeitet haben Clip und Trefferfedern in der Pose davor.

Die Situationen lassen sich jederzeit neu filmen: `npm run record -- <ordner>`.

### Bewegungen außerhalb des Kampfes

Menü, Einstieg, Finale und Auswahl benutzen dieselben Körper, dieselbe IK und dieselben Aufnahmen. Dazu kamen 14 Aufnahmen: sechs Gangarten (schlendern, ausschreiten, wiegen, lässig, beschwingt, schwer) und acht Gesten (reden, argumentieren, warten, umsehen, lockern, winken, Schulterzucken, gähnen). Sieben Aufnahmen aus dem Boxen entfielen, weil die Grundschläge jetzt gezeichnet sind. Welche Figur wie geht, steht, grüßt und verliert, steht in `cinematic/manners.ts`. Für die Story-Szenen gibt es drei Haltungen mehr: etwas tragen, etwas prüfen und sitzen.

## Gefundene Fehler in 0.2.0

Vor der ersten Änderung wurde jede Bewegung aller Figuren an der echten Haut gemessen. Die Fehler hatten diese Ursachen:

| Fehler | Ursache | Änderung |
| --- | --- | --- |
| Hände, Unterarme und Ellbogen in Bauch, Brust, Kopf, Beinen oder im anderen Arm | nur drei Punkte je Arm wurden gegen den Rumpf geprüft; Oberarm, Finger, Beine und der andere Arm gar nicht | Selbstkollision für Ober- und Unterarm, Hand, Finger, Beine und Kinn |
| Deckungsfaust verschwand bis zu 93 % im schlagenden Arm (Haken, Ellbogen) | beide Hände wollten vor dem Kinn an dieselbe Stelle | die Faust liegt an der Wange, der schlagende Arm kehrt davor zurück |
| Füße und liegende Körper bis zu 28 cm im Boden | Beine und Rumpf folgten nur der Pose, der Boden kam nicht vor | Sohle aus dem Netz gemessen und auf den Boden gestellt, der Rumpf liegt darauf |
| Füße rutschten im Stand, beim Gehen, nach Treffern und beim Aufstehen | die Füße wurden mit dem Körper mitgezogen | Füße sind am Ort verankert und setzen Schritte; wer geschoben wird, fängt sich mit Ausfallschritten |
| Knie zeigten bis zu 139° neben den Fuß | die Beugerichtung kam ungeprüft aus Clip oder Aufnahme | Knie bleiben im Scharnierbereich des Fußes und schwenken mit begrenzter Geschwindigkeit |
| Ellbogen und Knie knickten bis zu 164° und 167° | keine Grenze | Anschlag bei 143° und 148°, dort treffen Stoff und Fleisch aufeinander |
| Gliedmaßen sprangen oder stockten beim Wechsel der Bewegung | überblendet wurde nur der Ort, die Geschwindigkeit ging verloren | Übergang mit Trägheit |
| Treffer 10 bis 30 cm vor dem Körper, Sprungtritt 40 cm zu hoch | jede Bewegung hatte eine feste Länge, die Trefferzonen waren länger als Arme und Beine | Zielführung je Angriff, kürzere Trefferzonen, kleiner Schritt nach vorn |
| Beim Konter endete die Faust des Angreifers im Gesicht des Verteidigers | der abgefangene Schlag lief einfach weiter | die Hand fängt den Schlag, hält ihn und zieht ihn zur Seite |
| Baerbocks Sprung landete neben oder über dem Gegner | feste Flugbahn | beide Füße landen auf den Schultern und stoßen sich ab |
| Requisiten (Hammer, Schläger, Schranke) hielten vor dem Gegner an oder gingen an ihm vorbei | sie hingen starr an der Hand | die Requisite hat einen eigenen Weg, die Hände folgen, am Körper des Gegners ist Schluss |
| Im Schlusswort stand der Verlierer beim Aufprall einen Moment lang aufrecht und fiel dann noch einmal | Körperdrehung und Pose passten bei der Landung nicht zusammen | Flug, Aufprall und Rutschen sind eine Bewegung, gedreht wird um die Hüfte |
| Verschränkte Arme und Hochkrempeln: Hand und Unterarm im anderen Arm | die Zielorte ließen keinen Platz für beide Arme | beide Haltungen neu gezeichnet, ein Arm liegt vor dem anderen |
| Zu Beginn einer Runde richtete sich der Verlierer in einem Augenblick vom Boden auf | die neue Runde wurde aus der letzten Pose übergeblendet | Runde und Schlusswort beginnen mit einem Schnitt in der richtigen Pose |
| Putins Siegestanz ohne Gleichgewicht | Fehler in der Aufnahme selbst | neu gezeichneter Tanz, der Schwerpunkt bleibt über den Füßen |

## Messwerte 0.2.0 und 0.3.0

`npm run check:motion` spielt jede Bewegung aller fünfzehn Figuren einzeln und im Kampf ab und misst auf der sichtbaren Haut. Verglichen sind die 2.341 Bewegungen, die es in beiden Fassungen gibt. „Stellen“ zählt Bewegungen einer Figur, bei denen der Wert über der heutigen Grenze lag.

| Messwert | Grenze | 0.2.0 | 0.3.0 |
| --- | --- | --- | --- |
| Unterarm im Rumpf | 4,5 cm | 158 Stellen, bis 12,0 cm | keine, bis 3,7 cm |
| Oberarm im Rumpf (Achselfalte) | 8,5 cm | 78, bis 12,0 cm | keine, bis 7,5 cm |
| Unterarm im Kopf | 5 cm | 25, bis 7,9 cm | keine, bis 3,9 cm |
| Unterarm im anderen Arm | 6 cm | 1, bis 6,1 cm | keine, bis 5,0 cm |
| Unterarm im Bein | 4 cm | 78, bis 8,2 cm | keine, bis 2,6 cm |
| Hand im Rumpf | 5,5 cm | 10, bis 8,1 cm | keine, bis 4,3 cm |
| Hand im Kopf | 4 cm | 21, bis 6,7 cm | keine, bis 3,0 cm |
| Hand im anderen Arm | 4,5 cm | 62, bis 6,4 cm | keine, bis 3,3 cm |
| größter verdeckter Teil einer Hand | 25 bis 35 % | 141, bis 93 % | keine, bis 27 % |
| Unterschenkel oder Fuß im anderen Bein | 5,5 cm | 43, bis 8,7 cm | keine, bis 4,7 cm |
| Oberschenkel im anderen Bein | 8 cm | keine, bis 5,1 cm | keine, bis 6,5 cm |
| Sohle unter dem Boden | 3 cm | 176, bis 15,9 cm | keine, bis 2,3 cm |
| Körper unter dem Boden | 6 cm | 72, bis 27,8 cm | keine, bis 5,3 cm |
| Knie neben der Fußrichtung | 88° | 51, bis 139° | keine, bis 80° |
| Ellbogen gebeugt | 144° | 236, bis 164° | keine, bis 143° |
| Fuß gleitet: Stehen, Gehen, Ducken, Blocken, Springen | 1 cm je Bild | 88, bis 9,2 cm | keine, bis 0,7 cm |
| Fuß gleitet: Angriff, Rennen, Treffer, Sturz | 9 cm je Bild | 170, bis 454 cm | keine, bis 7,2 cm |
| Sprung beim Wechsel, ohne Treffer | 36 cm je Bild | 53, bis 84 cm | keine, bis 30 cm |
| Sprung beim Wechsel, Angriff | 75 cm je Bild | 68, bis 485 cm | keine, bis 65 cm |
| Sprung beim Wechsel, Treffer und Sturz | 46 cm je Bild | keine, bis 32 cm | keine, bis 40 cm |

Zwei Werte sind größer geworden: Oberschenkel dürfen sich in Stürzen etwas mehr berühren, und Getroffene bewegen sich schneller als früher. Beides liegt unter der Grenze.

Auftritte, K. o. und Schlussworte misst die Prüfung erst seit 0.3.0, deshalb gibt es dafür keinen Vergleich mit 0.2.0. Alle liegen innerhalb derselben Grenzen; die schlechtesten Werte samt dieser Szenen stehen in [TESTING.md](TESTING.md).

Eintauchen von wenigen Zentimetern ist gewollt: Stoff und Weichteile geben nach, eine Hand auf dem Bauch läge sonst in der Luft.

## Trefferreaktionen

| Treffer | Reaktion |
| --- | --- |
| Kopf | Kopf fliegt in Schlagrichtung, der Oberkörper folgt später |
| Brust | Rückstoß über die Hüfte, Gewicht geht auf den hinteren Fuß |
| Bauch | Körper klappt nach vorn |
| Bein | Knie gibt nach, Hüfte sackt zur getroffenen Seite |
| schwerer Treffer | längere Trefferpause, weiter Rückstoß, Ausfallschritte |
| Umwerfen und Schlussworte | Sturz mit nachschwingenden Armen und Beinen, Aufsetzen, Hocke, Aufstehen |

Die Wucht kommt aus dem Schaden des Treffers. Ein Jab bewegt den Kopf, ein Haken den ganzen Körper.

## Skill-Effekte

`effects/skills` zeichnet alle Effekte aus wenigen, vorab angelegten Bausteinen (`kit.ts`: Ringe, Schilde, Wirbel, Blitze, Risse, Gestein, Blätter, Flammen). Nichts wird während eines Kampfes neu angelegt, die Zahl der Lampen ändert sich nie. Orte kommen in jedem Bild frisch von den Knochen (`anchors.ts`). Wird ein Angriff unterbrochen, endet sein Effekt mit ihm.

### Das Effektlabor V5 im Spiel

Die 16 Skills und Ultimates des gelieferten Effektlabors liegen in `effects/world`. Kennungen, Namen, Farben, Phasendauern, Trefferpausen und Kamerastöße stehen unverändert in `moves.ts`. Shader, Partikel, Requisiten und Abläufe wurden aus dem Labor nach TypeScript übertragen und Bild für Bild daneben verglichen (neun Zeitpunkte je Move).

| Datei | Inhalt |
| --- | --- |
| `moves.ts` | die 16 Moves mit Zeiten und Gewicht, Qualitätsstufen des Labors |
| `shaders.ts`, `shapes.ts`, `prints.ts` | Shader, Formen und Aufdrucke |
| `props.ts`, `gate.ts` | Grundgesetz, Wahlurne, Tor |
| `classics.ts`, `bund.ts`, `plenum.ts` | die Abläufe der 16 Moves |
| `WorldKit.ts` | zeichnet alle Teile gleicher Form in einem Aufruf |
| `Sequence.ts`, `WorldStage.ts` | Zeitablauf eines Effekts; bis zu sieben gleichzeitig, Abdunkeln und Kamerastoß |

Der Kampf gibt den Takt vor. Die Vorbereitung läuft mit dem Anlauf des Angriffs und sammelt sich an seiner Hand, der Kontakt beginnt mit dem bestätigten Treffer oder Block an der getroffenen Stelle, danach klingt der Effekt aus. Ohne Treffer gibt es keinen Kontakt.

| Move | Wo im Spiel |
| --- | --- |
| Kanzlerblock | Scholz, ducken + Spezial: gepanzerter Schulterstoß hinter dem Schild |
| Grüner Wirbel | Habeck, Spezial (Energiewende): Geschoss mit zwei Treffern |
| Schwarzfels-Schlag | Merz, ducken + Spezial (Wirtschaftshammer) und Schlusswort |
| Kanzler-Konter | Merkel, ducken + Spezial (Der ruhige Konter) |
| Aktenlawine | Gysi, ducken + Spezial (Aktenlage) |
| Schuldenbremse | Lindner, Spezial: rutscht als Geschoss über den Boden |
| Ampelkrise | Scholz, Kombo LP LP HP und Schlusswort Ampel-Aus |
| Zweitstimme | Lindner, Kombo LP LK LP HP |
| acht Ultimates | Ultimate der fünfzehn Figuren, siehe [COMBAT_SYSTEM.md](COMBAT_SYSTEM.md) |

Abweichungen vom Labor und ihr Grund:

* Das Spiel rechnet in hohem Kontrastumfang mit eigener Bildkurve. Alle Farben sind so umgerechnet, dass sie am Ende aussehen wie im Labor.
* Rauschen kommt aus einer Textur statt aus dem Shader. Das spart auf Handys Rechenzeit.
* Alle Teile gleicher Form werden in einem Aufruf gezeichnet, statt je Effekt eigene Objekte und Lampen anzulegen. Lampen teilen sich die ein bis zwei festen Lichter des Kampfes.
* Effekte spiegeln sich mit der Blickrichtung. Große Requisiten bleiben in der Mitte stehen, wenn der Gegner wegfliegt. Die Wahlurne rückt hinter die Kämpfer, wenn sie dicht beieinander stehen.
* Ein unterbrochener Effekt verlischt in 0,16 Sekunden, statt mit einem Schlag zu verschwinden.
* Die Lampen der Treffer sind nach oben begrenzt, und die ersten Bilder eines Funkenstoßes sind gedämpft. Sonst liegt dort, wo alle Teilchen am selben Punkt beginnen, ein weißer Ball über Gesicht und Faust.
* Schild, Ringe und Licht des Kanzlerblocks gehen beim Kontakt mit dem Körper mit, statt stehen zu bleiben.
* Trump, Putin und Selenskyj haben eigene Aufdrucke und Farben, weil sie nicht im Bundestag sitzen.
* Der Adler ist eine freie Lichtfigur und nicht das Wappen.

**Skill-Labor.** Training → „Skill-Labor“ zeigt alle 16 Moves mit jeder Figur: Phasen einzeln oder am Stück, Kontaktbild halten, Zeitlupe, Regler für Tempo, Größe, Partikel und Trefferpause, Laborkamera, Trefferzonen und Skelett. Es ist keine Nachahmung. Der Angriff läuft in der echten Simulation, nur im Takt des Labors. Seine echten Trefferzonen entscheiden, ob er den stehenden, geduckten, springenden oder blockenden Gegner erreicht. Code: `core/SkillLab.ts`, `rendering/LabStage.ts`, `components/SkillLabPanel.tsx`.

**Kosten** auf dem Entwicklungsrechner: 0,03 bis 0,13 ms Prozessorzeit je Bild, 7 bis 34 zusätzliche Zeichenaufrufe. Auf Handys nicht gemessen.

### Übrige Effekte

Die übrigen Spezialangriffe, Kombo-Enden und Schlussworte haben eigene Zeichnungen in Farben und Themen ihrer Figur (`figures.ts`, zugeordnet über `look` in `characters/roster.ts`). Auch gewöhnliche Schläge, der Block und der normale Konter jeder Figur haben kleine eigene Effekte (`looks.ts`).

| Stufe | Effekt-Lagen | Partikel | Effektlabor |
| --- | --- | --- | --- |
| LOW | 2, ohne Bloom | 35 % | 30 %, 2 Lagen |
| MEDIUM | 3 | 60 % | 61 %, 3 Lagen |
| HIGH, ULTRA | 4 | 100 %, 140 % | 100 %, 4 Lagen |

## Debug-Ansicht

Training → „Trefferzonen“, „Skelett“ und „Kräfte“:

* **Trefferzonen:** Körperzonen blau, aktive Trefferzonen rot, Geschosse orange. Es sind dieselben Rechtecke, mit denen die Simulation rechnet.
* **Skelett:** Knochen, Gelenke, Körpervolumen, IK-Ziel und erreichter Ort von Händen und Füßen, Beugerichtung von Knien und Ellbogen, Standflächen, Ziel des Schlags.
* **Kräfte:** Tempo, Weg der letzten Sekunde, Schwerpunkt mit Lot, Kontaktpunkte von Ferse und Ballen, Richtung und Wucht des letzten Treffers.

`tools/studio.html` zeigt im Entwicklungsserver einzelne Bewegungen, `tools/fight.html` Kämpfe Bild für Bild.

## Neue Bewegung oder neuer Effekt

1. Bewegung in `clips.ts` oder `tools/motion/clips.json` eintragen, Ziel des Schlags in `aim.ts`, Effekt in `figures.ts` und im Feld `look`.
2. `npm run check:motion -- <figur>` misst nur diese Figur, ohne Auswahl alle.
3. `npm test` prüft Effekte, Kontakt und die Armhaltungen.

## Rechenzeit

Bewegung, IK, Physik und Kollision **beider** Figuren kosten auf dem Entwicklungsrechner zusammen im Mittel 0,29 ms je Bild (0.3.0: 0,23 ms), in 99 von 100 Bildern unter 0,78 ms. Deshalb gibt es dafür keine abgespeckte Stufe: Auch bei fünffacher Rechenzeit auf einem Handy blieben rund 1,5 ms von 16,7. Auf echten Handys ist das nicht gemessen.

## Offen

* **Kleidung** wird mit dem Körper verformt. Saum und lange Haare schwingen nach, eine vollständige Stoffsimulation gibt es nicht.
* **Einzelne Bilder:** Achselfalten werden gestaucht, Füße gleiten in schnellen Angriffen und Stürzen einige Zentimeter je Bild (Werte in [TESTING.md](TESTING.md)). In Bewegung fällt es kaum auf, im Standbild schon.
* **Haken:** Nach einem Treffer bleibt der Oberkörper 22 Bilder verdreht, davon 10 in der Trefferpause. Das gehört zu einem schweren Schlag und ist absichtlich so.
* **Gerade Schläge:** Die Schulter schiebt weniger weit vor als bei Haken und Aufwärtshaken.
* **Konter gegen Requisiten:** Die Hand fängt Fäuste und Füße. Nach einem Hammer oder Schläger greift sie nicht, der Konter zählt trotzdem.
* **Echte Geräte:** Bildrate und Wärme auf Android und iPhone sind nicht gemessen.
