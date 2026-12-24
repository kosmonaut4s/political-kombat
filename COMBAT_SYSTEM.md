# Kampfsystem

Alle Zeiten sind Bilder bei 60 Schritten pro Sekunde. Quelle: `src/game/combat`.

## Zustände

`IDLE` `WALKING` `RUNNING` `CROUCHING` `JUMPING` `DODGING` `BLOCKING` `ATTACKING` `HITSTUN` `BLOCKSTUN` `LAUNCHED` `KNOCKDOWN` `GETTING_UP` `GRABBED` `DIZZY` `VICTORY` `DEFEAT`

`stateMachine.ts` enthält die Tabelle der erlaubten Übergänge. Jeder Wechsel läuft über `enter()`; ein verbotener Übergang wirft einen Fehler, damit er in den Tests sofort auffällt.

## Normale Angriffe

Trefferstufen: *high* geht über Geduckte hinweg, *low* muss geduckt geblockt werden, *overhead* muss stehend geblockt werden.

| Angriff | Anlauf / aktiv / Erholung | Schaden | Stufe |
| --- | --- | --- | --- |
| Jab (LP) | 5 / 3 / 9 | 32 | high |
| Cross (LP LP) | 6 / 3 / 11 | 38 | high |
| Ellbogen (LP LP LP) | 8 / 3 / 14 | 48 | mid |
| Haken (HP) | 12 / 4 / 19 | 85 | mid |
| Frontkick (LK) | 8 / 3 / 13 | 46 | mid |
| Roundhouse (HK) | 14 / 4 / 21 | 95 | high |
| Tiefer Jab (↓LP) | 6 / 3 / 9 | 28 | mid |
| Tiefer Kick (↓LK) | 7 / 3 / 12 | 36 | low |
| Aufwärtshaken (↓HP) | 10 / 5 / 26 | 95, hebt aus | mid |
| Feger (↓HK) | 11 / 4 / 23 | 68, wirft um | low |
| Sprungschlag | 6 / 14 | 62 | overhead |
| Sprungtritt | 8 / 14 | 74 | overhead |
| Griff | 7 / 3 / 23 | 120 beim Wurf | nicht blockbar, 9 Bilder Zeit zum Lösen |
| Konter (Block + LP) | 3 / 18 / 17 | 70 Riposte | fängt Schläge und Tritte ab |

Der Wert *Angriffstempo* einer Figur verkürzt nur die Erholung. Der Anlauf bleibt für alle gleich, damit sich Reaktionen einüben lassen.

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

## Runden und Schlusswort

1. Auftritt (überspringbar) → Ansage → Kampf → K. o. oder Zeitende.
2. Wer zwei Runden gewinnt, gewinnt den Kampf. Einstellbar: eine bis drei Runden, 45, 60, 99 Sekunden oder ohne Zeit.
3. Nach dem entscheidenden K. o. bleibt der Gegner 9 Sekunden benommen stehen. Spezialangriff, Richtung + Spezialangriff oder ducken + Spezialangriff startet das jeweilige Schlusswort. Jeder Angriffsknopf überspringt es.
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

`npm run balance -- 40 0.7` lässt alle 105 Paarungen je 40-mal kämpfen. Stand 0.2.0, Mittel aus drei Spielstärken (0,4 / 0,7 / 0,95; zusammen 12.600 Kämpfe): alle fünfzehn Figuren zwischen 46 und 55 % Siege, Runden 34 bis 39 Sekunden. Einzelne Paarungen fallen deutlich einseitiger aus.

`npm run balance -- 20 0.7 boss` misst die Boss-Regel: Bei gleicher Spielstärke gewinnt der Boss rund 85 bis 90 % der Kämpfe. Das ist Absicht, denn die Spielstärke des Computers liegt in den Modi meist unter der eines geübten Menschen.

Beide Messungen sagen etwas über Computer gegen Computer. Menschen nutzen Tempo und Konter besser, deshalb sind Tests mit echten Personen nötig.
