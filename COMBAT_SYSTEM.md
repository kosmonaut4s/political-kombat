# Kampfsystem

Alle Zeiten sind Bilder bei 60 Schritten pro Sekunde. Quelle: `src/game/combat`.

## Zustände

`IDLE` `WALKING` `RUNNING` `CROUCHING` `JUMPING` `DODGING` `BLOCKING` `ATTACKING` `HITSTUN` `BLOCKSTUN` `LAUNCHED` `KNOCKDOWN` `GETTING_UP` `GRABBED` `DIZZY` `VICTORY` `DEFEAT`

`stateMachine.ts` enthält die Tabelle der erlaubten Übergänge. Jeder Wechsel läuft über `enter()`; ein verbotener Übergang wirft einen Fehler, damit er in den Tests sofort auffällt.

## Normale Angriffe

Trefferstufen: *high* geht über Geduckte hinweg, *low* muss geduckt geblockt werden, *overhead* muss stehend geblockt werden.

| Angriff | Anlauf / aktiv / Erholung | Schaden | Stufe | Reichweite | Schritt |
| --- | --- | --- | --- | --- | --- |
| Jab (LP) | 5 / 3 / 9 | 32 | high | 0,94 m | 0,08 m |
| Cross (LP LP) | 6 / 3 / 11 | 38 | high | 0,98 m | 0,15 m |
| Ellbogen (LP LP LP) | 8 / 3 / 14 | 48 | mid | 0,76 m | 0,31 m |
| Haken (HP) | 12 / 4 / 19 | 85 | mid | 0,96 m | 0,34 m |
| Frontkick (LK) | 8 / 3 / 13 | 46 | mid | 1,08 m | 0,14 m |
| Roundhouse (HK) | 14 / 4 / 21 | 95 | high | 1,12 m | 0,37 m |
| Tiefer Jab (↓LP) | 6 / 3 / 9 | 28 | mid | 0,92 m | – |
| Tiefer Kick (↓LK) | 7 / 3 / 12 | 36 | low | 1,06 m | – |
| Aufwärtshaken (↓HP) | 10 / 5 / 26 | 95, hebt aus | mid | 0,82 m | 0,22 m |
| Feger (↓HK) | 11 / 4 / 23 | 68, wirft um | low | 1,28 m | – |
| Sprungschlag | 6 / bis zur Landung, höchstens 24 | 62 | overhead | 0,76 m | – |
| Sprungtritt | 8 / bis zur Landung, höchstens 22 | 74 | overhead | 0,68 m | – |
| Griff | 7 / 3 / 23, Wurf 44 / 1 / 20 | 120 beim Loslassen | nicht blockbar, 9 Bilder Zeit zum Lösen | 0,62 m | 0,15 m |
| Konter (Block + LP) | 3 / 18 / 17 | 70 Riposte | fängt Schläge und Tritte ab | 1,24 m | 0,42 m |

*Reichweite* misst von der Körpermitte bis zum Ende der Trefferzone. *Schritt* ist der Weg, den die Figur beim Ausholen nach vorn macht; steht der Gegner nah, hält sie vor ihm an.

Der Wert *Angriffstempo* einer Figur verkürzt nur die Erholung. Der Anlauf bleibt für alle gleich, damit sich Reaktionen einüben lassen.

### Treffer passen zum Bild

Die Trefferzonen sind so lang wie Arme und Beine. Weil die Figuren zwischen 1,65 und 1,96 m groß sind, die Rechtecke aber für alle gleich, führt die Darstellung Faust oder Fuß das letzte Stück zum Körper des Gegners (`animation/aim.ts`). Auf das Ergebnis des Kampfes hat das keinen Einfluss. `tests/unit/contact.test.ts` prüft es für alle Größenpaare.

* Körper halten 0,84 m Abstand. Wer durch die Luft geschleudert wird, bekommt 1,12 m, wer beim Konter festgehalten wird, 1,02 m.
* Ein Konter fängt den Schlag mit der Hand und hält ihn für die Dauer der Trefferpause fest, danach folgt die Riposte.
* Sprungangriffe mit Ziel (`leap.onto`, Baerbocks Trampolin) lenken in der Luft zum Gegner, treffen auch Geduckte und federn von ihm ab.

## Ausweichen

* Der Ausweichschritt dauert 26 Bilder. Vom 2. bis zum 17. trifft nichts.
* Mit der Richtung zum Gegner geht er nach vorn, sonst zurück. Aus der Nähe führt er nach vorn am Gegner vorbei auf dessen andere Seite.
* Mit hoch oder runter (gleichzeitig oder bis zu vier Bilder später) geht er zur Seite, an Schlägen und Geschossen vorbei. Beide Kämpfer bleiben für die Simulation auf einer Linie; zur Seite bewegt sich nur das Bild. Der Zeitraum ohne Treffer ist derselbe.

## Eingaben

* Knöpfe werden 9 Bilder lang vorgemerkt. Trefferpausen verbrauchen diese Zeit nicht.
* Ein Tippen, das kürzer als ein Bild dauert, geht nicht verloren.
* Zweimal kurz nach vorn = Rennen.
* Figuren drehen sich im Neutralzustand von selbst zum Gegner.

## Kombos

* Eine Route ist eine Liste von Knöpfen, zum Beispiel `['LP', 'LP', 'HP']`. Sie steht in der Figurendatei und kann mit einem eigenen Schlusstreffer (`ender`) enden.
* Weiter geht es ab zwei Bildern nach dem Kontakt. Leichte Schläge dürfen auch nach einem Fehlschlag fortgesetzt werden.
* Jeder Schlag oder Tritt lässt sich nach Kontakt in einen Spezialangriff abbrechen.
* Schaden sinkt je weiterem Treffer. Wie stark, bestimmt der Wert *Kombo* (`decay`, `minScale`).
* Die Treffer-Lähmung wird mit jedem Treffer kürzer, in der Luft sind höchstens sechs Folgetreffer möglich. Endlose Kombos sind damit ausgeschlossen.
* Trifft ein Schlag den Gegner in dessen eigenem Angriff, gibt es 12 % mehr Schaden und 3 Bilder längere Lähmung.

Für alle gibt es: Eins-Zwei-Drei (LP LP LP), Kurzer Prozess (LP LP HP), Tiefschlag (↓LP ↓LK), Von oben herab (Sprungangriff, HP) und Gegenrede (Konter, Griff).

## Energie

100 Punkte, 30 zu Beginn. Sie steigt durch Zeit, Treffer und Schaden. Spezialangriffe kosten zwischen 16 und 34.

Bausteine für Spezialangriffe (`characters/specials.ts`): Projektil, Abwurf von oben, Sturmangriff, Überkopfschlag, Schwung mit Requisite, Aufwärtsschlag, Drehung, Sprungangriff, Konterhaltung, Verschwinden, Heilung, Verstärkung.

## Ultimates

Jede Figur hat ein Ultimate. Es kostet den ganzen Energiebalken (100) und liegt auf einer eigenen Taste; Block + Spezial löst es ebenfalls aus, auch als Ende einer Kombo.

| Ultimate | Figuren |
| --- | --- |
| Tor der Einheit | Merkel; bei Selenskyj als „Große Bühne“ |
| Bundesadler | Söder, Baerbock |
| Misstrauensvotum | Merz; bei Putin als „Erdrutschsieg“ |
| Bundestagsbeben | Weidel, Gysi |
| Sondervermögen | Pistorius, Lauterbach; bei Trump als „Der ganz große Deal“ |
| Koalitionsbruch | Lindner |
| Neuwahlen | Scholz, Wagenknecht |
| Artikel 1 | Habeck |

* **Vorbereitung:** 67 bis 88 Bilder, so lang wie im Effektlabor. Bis 12 Bilder vor dem Treffer steht der Gegner still. Danach bleibt Zeit zum Blocken oder Ausweichen.
* **Treffer:** vier Schläge mit zusammen 270 Schaden (42, 15, 15 und 28 %). Der erste entscheidet, der letzte wirft um. Geblockt kommen 12 % an, und ein Ultimate allein beendet erst mit dem letzten Schlag eine Runde.
* **Artikel 1** reicht weniger weit und macht 30 % weniger Schaden, schützt aber fünf Sekunden lang.
* Ein Ultimate lässt sich nicht kontern, Panzerung hält es nicht auf, und es bringt keine Energie zurück.

## Runden und Schlusswort

1. Kampfeinstieg (nur vor der ersten Runde, 10 Sekunden, jeder Angriffsknopf überspringt ihn) → Ansage → Kampf → K. o. oder Zeitende. Nach der letzten Runde zeigt die Kamera Gewinner und Verlierer, ebenfalls überspringbar.
2. Wer zwei Runden gewinnt, gewinnt den Kampf. Einstellbar: eine bis drei Runden, 45, 60, 99 Sekunden oder ohne Zeit.
3. Nach dem entscheidenden K. o. bleibt der Gegner 9 Sekunden benommen stehen. Spezialangriff, Richtung + Spezialangriff oder ducken + Spezialangriff startet das jeweilige Schlusswort, die Ultimate-Taste ebenso. Jeder Angriffsknopf überspringt es.
4. Schlussworte sind Slapstick ohne Blut und in den Einstellungen abschaltbar.

## Boss-Regel

Gilt nur für Trump, Putin und Selenskyj und nur, wenn der Computer sie spielt. Wer selbst einen Boss wählt oder gegen eine zweite Person spielt, kämpft zu gleichen Bedingungen.

| Regel | Wert | Konstante |
| --- | --- | --- |
| mehr Lebensenergie | +15 % | `BOSS_HP` |
| Wutausbruch, einmal je Runde | unter 35 % Lebensenergie | `FURY_AT` |
| Dauer der Wut | 5 Sekunden | `FURY_FRAMES` |
| Schaden während der Wut | +10 % | `FURY_ATK` |

Der Ausbruch beendet eine laufende Kombo, füllt die Energie und löst nach 32 Bildern eine flache Druckwelle aus. Man kann sie blocken, überspringen oder vor ihr weglaufen. In der Luft, am Boden und im Griff muss der Boss damit warten.

Wo Bosse vorkommen: die letzten drei Kämpfe im Wahlkampf, jeder fünfte Gegner in der Dauersitzung, die Kapitel acht bis zehn der Story und jeder Einzelkampf, in dem man sie als Gegner wählt.

## Computergegner

`AiController` sieht den Zustand mit einer Verzögerung von 26 (leicht) bis 7 Bildern (schwer) und erzeugt nur Knopfdrücke. Schwächere Stufen blocken seltener, warten länger und spielen kürzere Kombos.

## Balance

`npm run balance -- 40 0.7` lässt alle 105 Paarungen je 40-mal kämpfen. Stand 0.4.0, Mittel aus drei Spielstärken (0,4 / 0,7 / 0,95; 60 Kämpfe je Paarung, zusammen 18.900): alle fünfzehn Figuren zwischen 48 und 52 % Siege. Abgestimmt wurde nur der Schaden der Spezialangriffe, Konter und Kombo-Enden. Einzelne Paarungen fallen deutlich einseitiger aus.

`npm run balance -- 40 0.7 boss` misst die Boss-Regel: Bei gleicher Spielstärke gewinnt der Boss 83 bis 86 % der Kämpfe (1.440 Kämpfe). Das ist Absicht, denn die Spielstärke des Computers liegt in den Modi meist unter der eines geübten Menschen.

Beide Messungen sagen etwas über Computer gegen Computer. Menschen nutzen Tempo und Konter besser, deshalb sind Tests mit echten Personen nötig.
