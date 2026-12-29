# Bewegung, Körperphysik und Effekte

Wie aus einem Zustand der Simulation ein Bild wird, welche Fehler die Versionen 0.2.0 bis 0.5.1 hatten, was sie verursacht hat und was offen ist. Quelle: `src/game/animation`, `src/game/characters/cloth.ts`, `src/game/effects/skills`.

## Reihenfolge eines Bildes

Animation und Physik ziehen nicht gegeneinander, weil genau eine Stelle Knochen schreibt: `PoseRig.apply`. Alles davor verändert nur die Pose (68 Zahlen) oder die Ziele von Händen und Füßen.

| Schritt | Baustein | Aufgabe |
| --- | --- | --- |
| 1 | `combat/sim.ts` | Ort, Treffer, Rückstoß und Schaden, 60 Schritte pro Sekunde. Einzige Quelle für die Bewegung über den Boden |
| 2 | `Animator` | wählt Aufnahme oder gezeichneten Clip, legt den Kontakt genau auf das Bild, in dem die Trefferzone aktiv wird |
| 3 | `reflex.ts` | Trefferreaktion: Hüfte, Lende, Brust und Kopf als Kette von Massen an gedämpften Federn. Der Stoß greift an der Trefferstelle an und läuft durch die Kette |
| 4 | `inertia.ts` | Übergang: Der Unterschied zur letzten Pose klingt samt Geschwindigkeit ab, statt umzuschalten |
| 5 | `Body`, `aim.ts`, `catch.ts`, `throws.ts`, `tool.ts` | führt Faust oder Fuß zum Körper des Gegners, fängt Schläge beim Konter, verbindet beide Körper im Wurf, bringt die Deckung an den Schlag, führt Requisiten mit beiden Händen, hält Arme, Beine und Köpfe außerhalb des Gegners |
| 6 | `footing.ts` | verankert stehende Füße auf dem Boden, setzt Schritte, wenn der Körper sich entfernt, und meldet der Gangart, wo der Fuß wirklich steht |
| 7 | `slack.ts` | Hände und Füße hängen wie Massen an Federn: straff in der Deckung, locker nach einem Treffer, fast frei im Fall |
| 8 | `legs.ts`, `arms.ts`, `fingers.ts` | Zwei-Knochen-IK mit Beugerichtung für Knie und Ellbogen, beweglicher Schultergürtel, Gelenkgrenzen, Selbstkollision, jeder Finger einzeln |
| 9 | `cloth.ts` | Jackensaum und lange Haare als Massen an Federn, nach außen frei, nach innen gebremst; bei Liegenden breiten sie sich auf dem Boden aus |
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

Der erste Versuch holte die Arme nur seitlich heran und ließ sie dafür vorn stehen. Aufgefallen ist das erst auf Bildern vom Einzug. Die Werte stammen aus 0.5.0, vor den neuen Schultern und Händen. Seit 0.8.0 hat jede Figur einen eigenen Stand mit eigenen Winkeln, siehe „Ruhehaltungen“.

### Kontrollierter Sturz

Es gibt bewusst keine frei fallende Gliederpuppe. Stürze folgen aufgenommenen Bewegungen, Hände und Füße schwingen dabei als Massen nach, der Rumpf liegt auf dem Boden statt darin. Weil jede Masse an einer Feder zur Pose hängt und jede Gelenkgrenze weiter gilt, kann sich keine Figur verformen oder auseinanderfallen.

### Requisiten

Hammer, Schläger, Schranke und Brezel haben eine eigene Bahn (`tool.ts`), die Hände folgen ihr. Bei einem Hammer zählt der Kopf und nicht der Stiel: Zehn Punkte seines Kopfes werden gegen den Körper des Gegners und gegen den Boden gemessen. Stößt er an, hält seine Bahn dort an, bis der Weg wieder frei ist.

* **Treffer:** Die Schlagfläche liegt im Bild des Treffers am Gegner an. Danach schlägt der Kopf auf den Boden, mit Staub, dumpfem Ton und einem kleinen Stoß der Kamera.
* **Deckung:** Sie hält den Hammer auf und wirft ihn zurück.
* **Zu dicht dran:** Wer den Hammer schwingt, fasst ihn bis zu 14 cm näher am Kopf und wird bis zu 14 cm weiter hinten gezeichnet. Reichweite und Treffer der Simulation bleiben gleich.
* **Konter:** Die erhobene Hand sucht auf der Bahn der Requisite die Stelle, an der sie sie aufhalten kann (`Tool.offer`): die Schlagfläche eines Hammers, sonst eine Stelle am Schaft, bei der das Ende dem Verteidiger nicht vor dem Gesicht steht. Beide halten die Requisite während der Trefferpause fest, und wer zugeschlagen hat, folgt mit beiden Händen (`carry`, `yield`). Danach öffnet sich die Hand sofort: Die Requisite geht zu dem zurück, der sie geschwungen hat, und ist nach fünf Bildern verschwunden (`GONE`), bevor der Gegenschlag nach vorn kommt. Bis 0.8.4 hing sie an den sinkenden Händen und lief bis zu 30 cm tief durch den Verteidiger.
* **Am Ende** schrumpft die Requisite in der Hand, statt von einem Bild zum nächsten zu verschwinden.

### Griffe

Seit die Hände einzelne Finger haben, sieht man, ob sie etwas wirklich halten. In 0.5.2 saßen Requisiten schief in der Faust, und beim Wurf lag das Handgelenk am Gegner statt der Handfläche. Dafür hat jede Hand jetzt einen Auftrag (`Arms.grasp`, gesetzt in `Body.ts`):

* **Umfassen:** Unterarm und Handgelenk drehen sich, bis der Schaft vom kleinen Finger zum Zeigefinger durch die Faust läuft. Hammer, Windrad, Schranke, Golfschläger und Eishockeyschläger sind an der Griffstelle so dünn, dass sich eine Faust darum schließt. Der Griff des Hammers war vorher gut 11 cm dick, jetzt sind es knapp 4.
* **Zweite Hand am Schaft** (`Arms.join`): Sie sucht ihren Platz neben der ersten, nachdem deren Arm fertig berechnet ist. Das gilt auch, wenn ein Schlag aufgehalten wird. Ist der Arm zu kurz, rutscht sie am Schaft entlang, und erst danach kommt ihr die erste Hand entgegen.
* **Zwischen beiden Händen:** Die Brezel ist zu dick für eine Faust. Eine Hand schiebt von hinten, die andere liegt vorn daran.
* **Aufrecht halten:** Maßkrug und Windrad zeigen nach oben, egal, wie der Arm steht. Der Krug kippt erst, wenn jemand zum Trinken den Kopf zurücklegt.
* **Auflegen:** Beim Wegstoßen liegt die offene Hand flach auf der Brust und das Handgelenk knickt nach hinten, beim Händedruck liegt Handfläche auf Handfläche.
* **Festhalten im Wurf** (`HOLDS` in `throws.ts`): am Ärmel unterhalb des Ellbogens, am Revers, an der Taille oder am Rücken. Beim Schleudern halten die Hände die Unterarme die ganze Runde.

### Schritte

`cinematic/Steps.ts` hört auf die gezeichneten Füße. Ein Schritt klingt in dem Bild, in dem der Fuß wirklich aufsetzt, und um so lauter, je schneller er herunterkommt. Wer steht, ist still. Es gibt drei Böden: trockener Stein, nasser Stein und der polierte Boden der Hallen. Schwere Körper klingen lauter und tiefer, hohe Absätze heller; beides wird am Modell der Figur gemessen. Gehen ist leiser als Rennen, seit 0.5.2 deutlicher als vorher. Das gilt im Kampf, beim Einzug, in der Auswahl, im Menü und in der Story.

## Gehen und Laufen

Bis 0.5.1 sahen alle Figuren beim Gehen aus wie ein Huhn. Dafür gab es mehrere Ursachen:

| Ursache | Änderung |
| --- | --- |
| Der Gang im Kampf war gerechnet statt aufgenommen: 4,2 kurze Schritte pro Sekunde, beide Knie immer gebeugt, der Körper geduckt | Gang nach einer Aufnahme. Die Deckung bleibt oben und schwingt zu einem Fünftel mit den Schritten mit |
| Auch die Aufnahmen liefen auf krummen Knien: Das Skelett, mit dem sie geliefert werden, hat zu lange Beine für seine Hüfthöhe. Das Knie des Standbeins war im Median meist 25 bis 37° gebeugt (Spanne 13 bis 42°), bei Menschen sind es 10 bis 20°. Ein Fuß stand bis zu 4 cm höher als der andere | `tools/motion/gait.mjs` rechnet die Beine jeder Gangart neu, siehe unten |
| Die Beinrechnung ließ nie ein gestrecktes Bein zu | in jedem Schritt darf das Standbein einen Moment lang fast gerade sein (`STRIDE` in `legs.ts`) |
| Beim Losgehen blieb der stehende Fuß hinter der Aufnahme zurück und zog die Hüfte bis zu 11,6 cm herunter | der Gang beginnt mit dem passenden Bild und wartet auf den Fuß, siehe „Losgehen und Anhalten“ |
| Nach dem Anhalten folgten noch drei bis fünf kleine Schritte | ein Fuß in der Luft wird gleich dort abgesetzt, wo er stehen soll |
| Im Kampf gingen und rannten alle auf dieselbe Art, auch auf Absätzen. Für Menü und Szenen teilten sich fünfzehn Figuren sechs Gangarten | eine Gangart je Figur, im Kampf eigene für Absätze |

### Von der Aufnahme zur Gangart

`gait.mjs` behält aus einer Aufnahme Rumpf, Arme, Takt und die Hälfte davon, wie der Fuß schwingt. Die Beine kommen aus Kniewinkeln eines gesunden Gangs (`WALK`, `RUN`):

* Die Hüfthöhe folgt aus dem Knie des Standbeins.
* Ein stehender Fuß geht genau so schnell nach hinten, wie der Körper nach vorn kommt. In der Gangart selbst rutscht er deshalb nicht.
* Ein Fuß in der Luft hängt an seinem Unterschenkel.
* Linker und rechter Schritt werden einander angeglichen.

Welche Aufnahme zu welcher Gangart gehört, steht in `tools/motion/clips.json` unter `cycle`, mit `tidy` für Weg, Standzeit, Armschwung und Absatzhöhe. Umgerechnet wird mit `MOCAP_DIR=<Ordner> node tools/motion/convert.mjs --only <name>`.

| Gangart | Aufnahme | Wer | Schritte je Sekunde | Schrittlänge | Tempo |
| --- | --- | --- | --- | --- | --- |
| Kampf, `advance` | 07_12 | alle in flachen Schuhen | 2,3 | 85 cm | 2,0 m/s |
| Kampf, `advanceHeels` | 07_12 | Weidel, Baerbock, Wagenknecht | 2,3 | 75 cm | 1,7 m/s |
| Rennen, `run` | 09_01 | Merkel, Scholz, Söder, Trump | 2,7 | 165 cm | 4,5 m/s |
| Rennen, `dash` | 16_46 | die übrigen in flachen Schuhen | 2,9 | 165 cm | 4,8 m/s |
| Rennen, `sprint` | 16_45 | Weidel, Baerbock, Wagenknecht | 2,9 | 155 cm | 4,5 m/s |
| `amble` | 91_29 | Merkel | 1,6 | 55 cm | 0,9 m/s |
| `level` | 12_01 | Scholz | 1,6 | 59 cm | 0,9 m/s |
| `stride` | 16_58 | Merz | 1,8 | 69 cm | 1,3 m/s |
| `easy` | 142_04 | Habeck | 1,6 | 66 cm | 1,0 m/s |
| `broad` | 137_42 | Söder | 1,1 | 58 cm | 0,6 m/s |
| `cool` | 16_47 | Weidel | 1,8 | 69 cm | 1,3 m/s |
| `lively` | 142_08 | Baerbock | 1,9 | 76 cm | 1,4 m/s |
| `smart` | 39_05 | Lindner | 1,9 | 78 cm | 1,5 m/s |
| `brisk` | 08_03 | Pistorius | 2,0 | 77 cm | 1,5 m/s |
| `poised` | 69_05 | Wagenknecht | 1,5 | 69 cm | 1,0 m/s |
| `stroll` | 49_01 | Gysi | 1,5 | 58 cm | 0,9 m/s |
| `musing` | 82_11 | Lauterbach | 1,6 | 57 cm | 0,9 m/s |
| `driven` | 08_10 | Selenskyj | 2,1 | 81 cm | 1,7 m/s |
| `calm` | 82_09 | Putin | 1,5 | 56 cm | 0,8 m/s |
| `swagger` | 132_44 | Trump | 1,4 | 63 cm | 0,9 m/s |

Die Werte gelten für einen Körper von 1,75 m. Wer im Menü und in Szenen etwas schneller oder langsamer geht als aufgenommen, hat in `cinematic/manners.ts` einen eigenen Wert (`pace`), zum Beispiel Söder 1,25.

### Im Kampf

`locomotion.ts` passt die Gangart an Figur und Tempo an. Das Tempo über den Boden gibt weiter die Simulation vor, es hat sich nicht geändert.

* Schritte wachsen mit der Beinlänge.
* Wer langsamer ist, macht kürzere **und** weniger Schritte, zu gleichen Teilen.
* Rückwärts sind es dieselben Schritte in umgekehrter Reihenfolge, 14 % kürzer. So gehen auch Menschen rückwärts.
* Im Kampf hebt und senkt sich die Hüfte nur zu 60 % so stark wie in der Aufnahme.
* Dicht am Gegner stehen die Füße enger, und die Hände bleiben näher am Körper.

Daraus ergibt sich, gerechnet für alle fünfzehn Figuren:

| | 0.5.1 | 0.5.2 |
| --- | --- | --- |
| vorwärts | 4,2 Schritte je Sekunde | 2,3 bis 3,2, je 81 bis 99 cm lang |
| rückwärts | nicht gezählt | 2,4 bis 3,0, je 66 bis 77 cm lang |
| rennen | rund 4 | 2,7 bis 3,6, je 155 bis 182 cm lang |

Am fertigen Bild gemessen:

| | 0.5.1 | 0.5.2 |
| --- | --- | --- |
| geradestes Knie des Standbeins beim Gehen | nie gestreckt | 6 bis 17° gebeugt |
| Fuß rutscht beim Gehen, Zehen beim Abdrücken | 1,1 cm je Bild | 1,2 cm je Bild |
| Schritte nach dem Anhalten | 3 bis 5 | meist 2, höchstens 4 |
| Hüfte sinkt beim Losgehen und Gehen zu tief | bis 11,6 cm | bis 3,4 cm |
| Hüfte sinkt beim Anhalten zu tief | nicht gemessen | bis 9,3 cm, nach 0.8.3 noch bis 3,7 cm (855 Stopps aller Figuren) |

### Losgehen und Anhalten

Eine Aufnahme weiß nicht, wie die Figur gerade steht. Vier Dinge verbinden beides:

1. **Losgehen:** `stride` sucht unter 48 Bildern der Gangart das, dessen Beine den jetzigen am ähnlichsten sind. Ein stehender Fuß zählt dabei am meisten.
2. **Mitgehen:** Die ersten Schritte nach dem Stehen sind kürzer als die der Aufnahme, und ein stehender Fuß wird nicht verschoben. `footing.ts` meldet deshalb, wie weit der stehende Fuß hinter dem der Aufnahme liegt (`lag`). `keepUp` lässt die Gangart so lange schneller oder langsamer laufen, bis beide übereinstimmen.
3. **Anhalten:** Ist beim Anhalten ein Fuß in der Luft, geht er sofort dorthin herunter, wo er in der Kampfhaltung stehen soll. Danach steht die Figur. Auf diesem letzten Weg zieht die Hüfte nicht an ihm, auch wenn das Bein kurz zu kurz ist: Sonst ginge der Fuß ein Bild lang zurück und im nächsten wieder vor.
4. **Ausrollen:** Der Kampf hält in einem Bild an, ein Körper nicht. Der vordere Fuß steht dann oft weit voraus und muss warten, bis der andere fast unten ist. Früher ging die Hüfte in dieser Zeit zu ihm hinunter. Jetzt behält sie etwas Schwung (`reflex.halt`) und schiebt sich über den stehenden Fuß (`legs.ahead`, `over` in `PoseRig.ts`), das Bein darf dabei so gestreckt sein wie im Gehen (`halts` in `footing.ts`). Sobald beide Füße stehen, geht sie weich zurück. Die Stelle der Figur im Kampf ändert sich nicht.

Das gilt nur, wenn jemand wirklich stehen bleibt. Wer aus dem Gehen oder Rennen zuschlägt, zutritt oder von den Füßen gerissen wird, nimmt seine Beine mit dem übrigen Körper in die neue Bewegung mit (`inertia.plant` in `Animator.ts`, `falls` in `footing.ts`). In 0.5.2 galt das Absetzen auch dann, und ein Fuß oder Knie sprang in einem einzigen Bild an seinen neuen Platz.

Beim Gehen und Rennen sagt die Gangart selbst, wann ein Fuß steht. In allen anderen Bewegungen entscheidet das weiter `footing.ts`. Fehlt die Datei mit den Aufnahmen, wird die Kampfhaltung über den Boden geschoben, und die Füße kommen mit kleinen Schritten nach.

## Schultern und Ärmel

Wenn die Arme herunterhingen, sahen die Schultern gebrochen aus: eine Kerbe über dem Gelenk, daneben eine Ecke. Es lag nahe, dass Knochen fehlen. Das war nicht so: Je Schulter gibt es seit Langem zwei Hilfsknochen, einen auf halbem Weg der Drehung (`shoulder_h`) und einen, der die Drehung um die eigene Achse verteilt (`upperarm_t`). Die Haut hing falsch daran.

| Ursache | Änderung |
| --- | --- |
| Alle Modelle waren in der gelieferten Kampfhaltung an das Skelett gebunden: Oberarme 16 bis 47° vom Körper weg, Ellbogen bis zu 143° gebeugt. Hing der Arm herunter, musste sich der Stoff auf einer viel zu kurzen Strecke verformen | Die Ausgangslage sind jetzt hängende Arme: Oberarme 10 bis 16° neben der Senkrechten, Ellbogen 21° gebeugt |
| Gebeugt modellierte Ärmel wurden beim Strecken zu Kugeln | der Stoff ist in der neuen Ausgangslage entspannt |
| Bei elf Figuren waren Ärmel und Jacke an mindestens einer Seite zusammengewachsen, stellenweise bis 25 cm unter das Schultergelenk. Der Arm zog die Jacke mit | bis 8,5 cm unter das Gelenk getrennt, mit neuem Stoff für die Innenseite des Ärmels und die Seite der Jacke. In 0.5.2 waren es rund 12 cm: Der Stoff dazwischen hing unter jedem gehobenen Arm wie ein Flügel |
| Das Schultergelenk lag bis zu gut 3 cm neben der Schulter des Modells, am weitesten bei Wagenknecht und Baerbock | Gelenk versetzt |
| Wie stark welcher Knochen am Stoff zieht, kam aus einem allgemeinen Verfahren (Wärmeausbreitung über die Oberfläche), das nichts von Stoff weiß | Die Anteile sind an einen elastischen Stoff angepasst, der für zwölf Richtungen des Arms durchgerechnet wurde: von hängend über Deckung, Haken und verschränkt bis hoch erhoben |

Die Werkzeuge dafür liegen in `tools/characters/sculpt` (`relax.py`, `armpit.py`, `binding.py`), die [README dort](tools/characters/sculpt/README.md) beschreibt den Ablauf.

**Schultergürtel.** Er folgt wie bisher dem Arm (`GIRDLE` in `arms.ts`): nach vorn bei einem gestreckten Arm bis 27°, nach hinten bei einem Arm hinter dem Körper bis 16°, nach oben unter einem erhobenen Arm bis 30°. Die andere Schulter geht zu 30 % dagegen. Dazu kommt, was die Pose selbst verlangt (`lsUp`, `lsFw`, `rsUp`, `rsFw`). Mehr als 34° nach vorn, 22° nach hinten, 38° nach oben und 8° nach unten geht es nie.

**Wie weit der Oberarm geht.** Nach hinten reicht er 35° hinter die Schulter, quer vor die Brust 50°. Hängt er, geht es nach hinten bis 70° und quer bis 70° (`RANGE` in `arms.ts`). Liegt eine Hand so, dass der Oberarm darüber hinaus müsste, wählt die Armrechnung einen anderen Winkel für den Ellbogen. Dieser Bereich zählt dabei deutlich mehr als die gezeichnete Richtung des Ellbogens, aber weniger als die Regel, dass der Arm nicht im Körper stecken darf.

**Wie schnell der Ellbogen herumkommt.** Führt der kürzeste Weg um den Körper plötzlich auf der anderen Seite entlang, schwingt der Ellbogen dorthin, statt zu springen: im Kampf mit höchstens 34 rad/s, in Gesten, im Stehen und in Story-Szenen mit höchstens 12 (`SWING` in `arms.ts`). Mit dem Tempo aus dem Kampf reichte ein einziges Bild, um ihn in einer ruhigen Geste gut 10 cm zur Seite und im nächsten wieder zurückzuwerfen.

Bei Schlägen half das allein nicht, denn die Fehler steckten in den Posen:

| Ursache | Änderung |
| --- | --- |
| Die Brust drehte sich beim Schlag bis zu 122° über die Linie zum Gegner hinaus. Der schlagende Arm stand dadurch bis zu 120° hinter der Schulter | Hüfte, Bauch und Brust drehen sich zusammen nur so weit, wie es ein Mensch kann |
| Die Hand der Deckung blieb am Platz, während sich die Brust drehte. Ihr Oberarm lag dann 52 bis 86° quer vor der Brust | Sie geht mit der Brust mit |
| Die Richtung des Ellbogens war an der ganzen Figur gedacht, gelesen wird sie an der gedrehten Brust | neu eingestellt für Gerade, Haken, Ellbogenschlag und Rundtritt |

Über alle Figuren und 14 Kampfsituationen gerechnet ist die Summe der Ausschläge über diesen Bereich hinaus um 72 % kleiner als vorher. Der Rest kommt vor allem aus dem Sprungtritt, dem Konter und dem Verschwinden vor einem Spezialangriff.

## Hände und Finger

| Ursache | Änderung |
| --- | --- |
| Die Hände waren zu klein: 9,0 bis 10,4 % der Körpergröße | 10,2 bis 10,7 %, je Figur festgelegt |
| Die Handfläche war zu lang und die Finger zu kurz: Das Grundgelenk des Mittelfingers lag 114 mm vom Handgelenk entfernt | 91 mm bei einer Hand von gut 20 cm, also 45 % |
| Ein einziger Wert krümmte alle Finger gemeinsam. Es gab kein Spreizen, und der Daumen lag nie gegenüber | 22 Winkel je Hand |
| Handgelenke bogen sich nur in eine Richtung und ohne Grenze | zwei Richtungen mit Grenzen: 76° zur Handfläche, 72° zurück, 20° zum Daumen, 34° zum kleinen Finger |

Wie die Hände an die Figuren kommen, steht in [CHARACTER_SYSTEM.md](CHARACTER_SYSTEM.md).

### Was eine Pose über die Hände sagt

Eine Pose hat 68 Zahlen, bis 0.5.1 waren es 49. Dazugekommen sind je Hand fünf Werte und neun dafür, wie die Hände am eigenen Körper liegen:

| Wert | Bedeutung |
| --- | --- |
| `lFist`, `rFist` (wie bisher) | 0 offen, 0,3 locker, 0,75 lose geschlossen, 1 feste Faust, 2 Zeigefinger |
| `lSide`, `rSide` | Handgelenk zum Daumen hin oder davon weg, in Grad |
| `lOpen`, `rOpen` | flach gestreckt, 0 bis 1 |
| `lFan`, `rFan` | gespreizt |
| `lPinch`, `rPinch` | Daumen und Zeigefinger halten etwas Kleines |
| `lGrip`, `rGrip` | die Hand umfasst einen Griff |
| `tFold`, `tRaute`, `tClasp`, `tWrist`, `tHips`, `tHip`, `tWaist`, `tBack`, `tCuff` | wie weit eine der neun Haltungen gilt, in denen Hände am eigenen Körper liegen: 0 bis 1, unter 0 gespiegelt. Siehe „Hände am eigenen Körper“ |

### Von der Handform zum Finger

`fingers.ts` kennt acht Formen: locker, lose geschlossen, Faust, Zeigen, flach, gespreizt, Griff und Fingerspitzen. Jede besteht aus 22 Winkeln: je Finger Spreizung und drei Gelenke, beim Daumen fünf Werte, dazu die Wölbung der Handfläche. `graspOf` mischt sie nach der Pose. Dazu kommt, was echte Hände tun:

* **Eigenes Tempo je Finger:** Beim Schließen beginnt der kleine Finger, der Daumen legt sich zuletzt darüber. Beim Öffnen geht er zuerst.
* **Sehnen:** Biegt sich das Handgelenk zurück, krümmen sich lockere Finger etwas, nach unten strecken sie sich. Wer mit dem Handballen schiebt, streckt die Finger.
* **Nie ganz still:** Lockere Finger bewegen sich um rund 2° von selbst und bleiben hinter einer geschwungenen Hand zurück.
* **Links und rechts ungleich:** Kleine Unterschiede je Figur, die beim Schließen verschwinden.
* **Kein Finger im anderen:** Der Daumen weicht aus, wenn der Zeigefinger im Weg ist (`makeWay`).

Damit Gelenke beim Beugen voll bleiben, hat jede Hand 13 zusätzliche Hilfsknochen: an Unterarm, Handgelenk, Handfläche und an den Fingergelenken. Sie entstehen erst im Spiel und stehen nicht in den Figurendateien.

`tests/unit/hands.test.ts` prüft die Proportionen an allen fünfzehn Figuren. Mit Scholz und Weidel wechselt der Test zwischen elf Stellungen der Hand, langsam und schnell, und misst an der Haut, wie tief ein Finger im anderen steckt: höchstens 2,8 mm, beim Daumen auf dem Zeigefinger 3 mm. So viel gibt auch echte Haut nach.

Für die Selbstkollision zählt jetzt die Form der Hand. Eine Faust endet, wo sie am dicksten ist, eine flache Hand an den Fingerspitzen. Vorher galt für beide dieselbe Kugel.

## Hände am eigenen Körper

Verschränkte Arme, Raute, Hände an der Hüfte: Solche Haltungen kann man nicht zeichnen. Eine Pose misst vom Hals aus, und jede Figur ist anders gebaut. Was bei der einen aufliegt, schwebt bei der anderen oder steckt in der Jacke. Deshalb probiert ein Werkzeug an der echten Haut jeder Figur aus, wie Arm und Finger liegen müssen, und schreibt das Ergebnis auf.

| Ursache | Änderung |
| --- | --- |
| Eine gezeichnete Haltung für alle Figuren: Mal blieb zwischen Hand und Stoff ein Spalt von 5 cm, mal steckte die Hand 5 cm darin | eigene Zahlen je Figur in `touch.json`, für beide Blickrichtungen getrennt, weil keine Jacke links und rechts gleich ist |
| Die Hände hingen am Hals. Sobald sich Brust oder Hüfte bewegten, rutschten sie über den Stoff, und die Raute ging auf | Das Handgelenk hängt am Rumpf wie ein Punkt seiner Haut und macht jeden Atemzug und jeden Gewichtswechsel mit |
| Die Finger standen in einer der acht Handformen, egal, worauf sie lagen | 22 Winkel je Hand, einzeln an das angepasst, was die Finger berühren |
| Die Selbstkollision schob anliegende Arme wieder weg | Ein Arm, der aufliegt, wird nicht mehr verschoben, der andere weicht ihm aus |

Neun Haltungen gibt es. Welche davon eine Figur zeigt, ergibt sich aus `MANNERS`, ihrem Auftritt und den Story-Szenen:

| Haltung | Was die Hände tun | Wer sie zeigt |
| --- | --- | --- |
| `fold` | verschränkte Arme: eine Hand auf dem anderen Oberarm, die andere unter dem Arm an den Rippen | Söder, Weidel, Lindner, Wagenknecht, Lauterbach, Selenskyj, Putin |
| `raute` | Fingerspitzen und Daumen aneinander | Merkel |
| `clasp` | Hände locker vor dem Bauch ineinandergelegt | Merkel, Gysi, Selenskyj |
| `wrist` | eine Hand hält das andere Handgelenk | Scholz, Weidel, Lauterbach, Putin |
| `hips` | beide Hände an der Hüfte, nicht ganz gleich | Merz, Söder, Weidel, Lindner |
| `hip` | eine Hand an der Hüfte | Baerbock |
| `waist` | eine Hand am Jackenknopf | Merz |
| `back` | Hände auf dem Rücken | Pistorius |
| `cuff` | Daumen und Zeigefinger richten die Manschette | Lindner |

In der Pose steht nur, **wie weit** eine Haltung gilt, von 0 bis 1 (`tFold`, `tRaute` und so weiter), unter 0 gespiegelt. `Touch.read` rechnet daraus in jedem Bild Handgelenk, Handdrehung, Ellbogen, Schulter und alle Finger aus. Auf dem Weg dorthin mischt sich beides, deshalb gibt es keinen Sprung.

**Der Weg dorthin.** Zwischen „liegt auf“ und „liegt nicht auf“ wurde eine Hand zuerst geradlinig überblendet und tauchte dabei im Einzug bis zu 12 cm in den Rumpf. Jetzt führt dieselbe Prüfung, die freie Arme aus dem Körper hält, sie um Bauch und Brust herum (`reach` in `arms.ts`); kurz vor dem Ziel zählt sie immer weniger. Beim Verschränken nimmt der untere Arm zuerst seinen Platz ein, der obere weicht nach vorn aus. In allen fünfzehn Auftritten steckt keine Hand mehr als 4 cm im Rumpf.

**Werkzeug:** `npm run assets:touch` bewegt die Figur mit demselben Code wie das Spiel und misst an ihrer Haut. Es legt den Arm zuerst grob hin, sucht dann von mehreren Stellen aus die beste Lage, danach Finger für Finger, und lässt zum Schluss beide Arme sich aneinander gewöhnen. Ohne Angabe rechnet es nur, was wirklich vorkommt (23 Haltungen), mit `--all` alle neun für jede Figur. Nach jeder Änderung am Netz einer Figur muss es noch einmal laufen, sonst meldet sich `tests/unit/touch.test.ts`: Zwischen Finger und Stoff dürfen höchstens 4 mm Luft sein, und keine Hand darf tiefer als 3 mm eindrücken, beim Atmen und Drehen 5 mm.

## Ruhehaltungen

| Ursache | Änderung |
| --- | --- |
| Alle fünfzehn standen gleich da: beide Beine gleich belastet, Knie gebeugt, Oberkörper vorgebeugt | eigener Stand je Figur (`stands.ts`): ein Bein trägt und ist fast gestreckt, das andere ist locker, das Becken kippt, die Schultern gleichen es aus |
| Die Oberarme standen 18 bis 45° vom Körper ab | 12 bis 23°, an der Haut jeder Figur eingemessen, links und rechts verschieden |
| Beim Atmen hoben sich die Hüften, und beide Knie knickten mit | Der Atem sitzt in Rippen und Schultern |
| Wer lange stand, wiederholte eine kurze Schleife | Das Gewicht wandert von Zeit zu Zeit aufs andere Bein, die Arme kommen etwas später nach, Finger und Handgelenke bewegen sich wenig und nie gleich |
| Fast alle verschränkten im Menü die Arme | zwei bis drei Ruhehaltungen je Figur in `MANNERS`, dazu vier Gesten im Gespräch (`gestures.ts`): Trumps Ziehharmonika, Gysis erklärende Hand, Habecks Nachdenken, eine Gesprächshand für Merz |
| Der Gewinner jubelte hinter dem Ergebnis ohne Ende | Nach gut drei Sekunden steht er in seiner eigenen Haltung und zeigt den Jubel später noch einmal |

Szenen sind weiter auf **einem** gemeinsamen Stand gezeichnet (`STAND`). `stands()` trägt sie auf den Stand der Figur über: Was eine Szene am Rumpf ändert, kommt zu deren eigener Haltung hinzu, und Hände oder Füße, die eine Szene in Ruhe lässt, bleiben dort, wo die Figur sie hat. Eine neue Szene muss deshalb nur einmal gezeichnet werden.

In eine Ruhehaltung geht niemand hastig: Der Weg dorthin läuft mit 70 % des Tempos, und der Übergang zwischen zwei Ruhehaltungen klingt fünfmal so langsam aus wie nach einem Treffer. `tests/unit/stands.test.ts` prüft, dass sich alle fünfzehn Stände unterscheiden, die Winkel stimmen und in 38 Sekunden Stehen keine Hand ruckt.

## Kampfhaltungen

Bei mehreren Figuren standen die Ellbogen in der Deckung weit ab, bei Söder zeigte der Oberarm 66 bis 70° vom Körper weg, bei Wagenknecht 57°, bei Habeck 49°. Lindners hinterer Arm schwebte hinter dem Körper. Alle fünfzehn Haltungen in `stances.ts` sind deshalb neu eingestellt:

* Ellbogen zeigen nach unten, Hände stehen vor Brust oder Bauch.
* Bei neun Figuren liegt die Hüfte 1,5 bis 3,5 cm höher, bei fünf stehen die Füße enger.
* Merkel hält ihre Raute vor dem Bauch, Söder ballt die Fäuste, Trumps Unterarme sind eingedreht, Wagenknechts hintere Hand steht vorn statt an der Hüfte.

Drei Angriffe, bei denen offene Hände nach vorn schieben (der Handballenschlag und die Ultimates „Tor der Einheit“ und „Koalitionsbruch“), führen die Hände jetzt tiefer, damit auch kein einzelnes Bild wie ein verbotener Gruß aussieht.

## Warum Arme und Füße in 0.4.0 zitterten

In 0.4.0 sprangen einzelne Gelenke für ein Bild zur Seite und wieder zurück, vor allem im Treffer, beim Wurf und beim Aufrappeln. Außerdem sackte die Hüfte für einzelne Bilder ab, sobald ein Fuß aufsetzte. Die Ursachen:

| Ursache | Änderung |
| --- | --- |
| Steckt ein Arm oder Bein im Gegner, wird das Bild ein zweites Mal gerechnet. Der zweite Durchgang begann beim Ergebnis des ersten | er beginnt dort, wo die Glieder vor dem Bild waren |
| Zwei gleich gute Wege um einen Körper oder den anderen Arm, und jedes Bild war ein anderer der kürzere | wiederholtes Umkehren wird gedämpft, eine einzelne Wende bleibt frei |
| Die Zehen richteten sich danach, wie der Fuß im Bild davor stand | sie richten sich nach dem jetzigen Stand |
| Die zweite Hand am Hammer wich dem ersten Arm aus und ließ den Stiel los | sie bleibt am Stiel |
| Die Hüfte folgte jedem aufsetzenden Fuß sofort | sie kommt mit dem Fuß herunter: höchstens 2,4 m/s abwärts und 1,2 m/s aufwärts (bis 0.5.1: 1,5) |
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
| Beide Kämpfer standen auf derselben Linie mit demselben Bein vorn und drangen ineinander ein | bis zu 31 cm (Aufwärtshaken) | Gliedmaßen weichen dem anderen Körper auf ganzer Länge aus, siehe „Zwei Körper“ | Schläge, Tritte, Blocks und Konter höchstens 15 cm, Würfe bis 28 cm (Körper an Körper, von außen nicht zu sehen) |
| Tritte ohne Gegenbewegung | Rumpf lehnt beim Roundhouse 10° zurück | Standbein dreht mit, der Rumpf lehnt sich gegen das Bein | 43° |
| Ein Wurf für alle, der Gegner schwebte | Sprung von 21 bis 30 cm beim Zugreifen und Loslassen | fünf Partnerbewegungen mit Griff, Anheben und Wurfbahn | kein Sprung |
| Beine nie gestreckt, auch im Stand | Kniebeuge mindestens 30° | eigene Grenze für aufrechte Szenen | Szenen stehen aufrecht |

Mehrere Schreiber auf denselben Knochen, der erste Verdacht, gab es nicht. Es war immer schon nur `PoseRig.apply`. Gegeneinander gearbeitet haben Clip und Trefferfedern in der Pose davor.

Die Situationen lassen sich jederzeit neu filmen: `npm run record -- <ordner>`.

### Bewegungen außerhalb des Kampfes

Menü, Einstieg, Finale und Auswahl benutzen dieselben Körper, dieselbe IK und dieselben Aufnahmen. Dazu kamen 14 Aufnahmen: sechs Gangarten (schlendern, ausschreiten, wiegen, lässig, beschwingt, schwer; seit 0.5.2 durch eine je Figur ersetzt) und acht Gesten (reden, argumentieren, warten, umsehen, lockern, winken, Schulterzucken, gähnen). Sieben Aufnahmen aus dem Boxen entfielen, weil die Grundschläge jetzt gezeichnet sind. Welche Figur wie geht, steht, grüßt und verliert, steht in `cinematic/manners.ts`. Für die Story-Szenen gibt es drei Haltungen mehr: etwas tragen, etwas prüfen und sitzen.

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

1. Bewegung in `clips.ts` oder `tools/motion/clips.json` eintragen, Ziel des Schlags in `aim.ts`, Effekt in `figures.ts` und im Feld `look`. Eine Gangart braucht zusätzlich `tidy`, siehe „Von der Aufnahme zur Gangart“.
2. `npm run check:motion -- <figur>` misst nur diese Figur, ohne Auswahl alle.
3. `npm test` prüft Effekte, Kontakt, Hände und die Armhaltungen.
4. Wie Hände und Haltung aus der Nähe aussehen, zeigt `tools/hands.html` im Entwicklungsserver. Die Seite bleibt leer, bis man in der Konsole einen Auftrag gibt, zum Beispiel `document.body.append(Object.assign(new Image(), { src: (await hands({ ids: ['merz'], clips: ['stand'], w: 250, h: 250, views: [{ at: 'hand_l', yaw: 20, dist: 0.95 }] })).url }))`. Alle Angaben stehen oben in `tools/hands.ts`.

## Rechenzeit

Bewegung, IK, Physik und Kollision **beider** Figuren kosten auf dem Entwicklungsrechner zusammen im Mittel 0,29 ms je Bild (0.3.0: 0,23 ms), in 99 von 100 Bildern unter 0,78 ms. Deshalb gibt es dafür keine abgespeckte Stufe: Auch bei fünffacher Rechenzeit auf einem Handy blieben rund 1,5 ms von 16,7. Auf echten Handys ist das nicht gemessen. Die Werte stammen aus 0.5.0. Seitdem rechnet 0.5.1 die Gelenke rund 40 % schneller, und 0.5.2 bewegt dafür jeden Finger einzeln. Neu gemessen ist die Summe nicht.

## Offen

* **Kleidung** wird mit dem Körper verformt. Saum und lange Haare schwingen nach, eine vollständige Stoffsimulation gibt es nicht.
* **Einzelne Bilder:** Achselfalten werden gestaucht, Füße gleiten in schnellen Angriffen und Stürzen einige Zentimeter je Bild (Werte in [TESTING.md](TESTING.md)). In Bewegung fällt es kaum auf, im Standbild schon.
* **Haken:** Nach einem Treffer bleibt der Oberkörper 22 Bilder verdreht, davon 10 in der Trefferpause. Das gehört zu einem schweren Schlag und ist absichtlich so.
* **Gerade Schläge:** Die Schulter schiebt weniger weit vor als bei Haken und Aufwärtshaken.
* **Echte Geräte:** Bildrate und Wärme auf Android und iPhone sind nicht gemessen.
