# Berlin lebt wieder: das Aufbau-System

Stand: 30.12.2026, Zweig `berlin-0.19-leben`. Erstes Stück: **Alexanderplatz**. Weitere Viertel erst nach Abnahme.

## 1. Bestandsaufnahme

| Bereich | Was da ist | Was das Aufbau-System davon nutzt |
|---|---|---|
| Engine | Three.js 0.188 mit WebGL2, eigene Shader. **Eine eigene WebGL1-Engine, wie im Auftrag genannt, gibt es in diesem Projekt nicht** (kein Treffer im ganzen Quelltext). | Es bleibt bei der vorhandenen Engine. Keine neue Engine, kein neues Paket. |
| Karte | Echte Geodaten, Stücke von 250 m, Sicht 180 bis 520 m (`stream/Chunks`, `CityView`) | Unverändert. Kein Haus und keine Straße wird verschoben. |
| Licht | Eine gemeinsame Lichtkarte des Bodens (`GlowMap`). Straße, Gras, Bäume, Menschen und Fahrzeuge lesen sie. | Wird für ein Viertel gedimmt. Damit wird alles zugleich dunkel oder hell. |
| Häuser | Ein Material für alle Häuser, Fenster entstehen im Shader | Fenster, Läden und Putz bekommen den Stand des Viertels |
| Pflanzen | Einzelne Blätter und Halme (0.18.0) | Kahl, trocken und grün sind Stufen derselben Bäume und Wiesen |
| Menschen, Verkehr | `Crowd` rund um den Spieler, `Traffic` für alle gleich | Weniger oder mehr davon je nach Stand, langsam ein- und ausgeblendet |
| Fortschritt | `once` (jeder Fund einmal), Aufträge, Missionen mit geprüftem Ort, Arenen | Zählen zusätzlich als Beitrag |
| Rückmeldungen | Taste B: Emojis, bis zu 5 Ideen, Postfach des Admins | Bewertungen und umgesetzte Ideen zählen als Beitrag |
| Speicher | SQLite auf dem Server, Buchungen in Transaktionen | Vier neue Tabellen in derselben Datei |

## 2. Entwurf

**Sieben Bereiche** je Viertel, jeder von 0 bis 100 %: Strom und Licht, Häuser und Läden, Bäume und Wiesen, Menschen, Bahn und Verkehr, Plätze und Technik, Klang und Stimmung.

**Vier Stufen** aus dem Durchschnitt: *Die tote Stadt* (ab 0 %), *Das Erwachen* (ab 15 %), *Neues Leben* (ab 50 %), *Berlin lebt* (ab 90 %).

**Der Grund ist ein Witz, kein Krieg:** Dem Alexanderplatz wurde der Strom abgestellt, weil auf dem Antrag eine Unterschrift fehlt. Seitdem ist niemand zuständig. Man sieht Leerstand, Staub, Laub, Absperrungen und Formulare, keine Trümmer eines Kriegs.

**Was zählt** (alles prüft oder begrenzt der Server):

| Beitrag | Punkte | Grenze |
|---|---|---|
| Reparatur an einem von 14 Orten im Viertel | 4 | jeder Ort einmal je Woche und Spieler, der Server prüft den Standort |
| Kuriosität im Viertel gefunden | 5 | einmal für immer |
| Mission im Viertel geschafft | 4 | sechs am Tag, zählt, wenn sie vor Ort ausgezahlt wird |
| Auftrag im Viertel erledigt | 2 | drei am Tag |
| Arena im Viertel gewonnen | 2 | zwei am Tag |
| Ort im Viertel bewertet | 1 | je Ort einmal, drei am Tag |
| Eigene Idee, die der Admin auf „fertig“ stellt | 10 | je Idee einmal, zählt nicht zur Tagesgrenze |

Je Spieler und Tag höchstens 24 Punkte. Dieselbe Sache kann nie zweimal zählen (Schlüssel in der Datenbank). Ein Bereich braucht 100 Punkte. Rückschritte gibt es nicht. Eine Reparatur zählt für ihren Bereich, alles andere für den Bereich mit den wenigsten Punkten.

**Verwandlung:** Jede Reparatur weckt ihre Umgebung: 48 m beim ersten Mal, 8 m mehr bei jedem weiteren, höchstens 90 m. Das Licht läuft mit 3,5 m in der Sekunde los, jedes Ding braucht danach bis zu 9 Sekunden. Das passiert vor den Augen aller, die dort sind, ohne Film, und bleibt so. Alles andere, was zählt, hebt den Stand des ganzen Viertels als sanfte Welle von der Weltzeituhr aus.

**Orte der Stille** (Gedenkorte, Kirchen) bleiben außen vor. Dort wird nichts dunkler, lauter oder bunter.

## 3. Datenmodell

```
deed          wer hat was getan, mit Punkten und Zeit    jede Sache je Spieler nur einmal
revival       (district, cat, points)                    der Stand jedes Bereichs
revival_spot  (district, spot, n)                       wie oft eine Stelle repariert wurde
revival_stage (district, stage, at)                      wann eine Stufe erreicht wurde
```

`what` benennt die Sache eindeutig, zum Beispiel `spot:kasten:2026-W53`, `egg:uhr`, `mission:<id>`. Wird ein Konto gelöscht, bleiben die Punkte ohne Namen stehen. `GET /life` liefert den Stand (auch ohne Anmeldung), `POST /life/do` meldet eine Reparatur, `PUT /admin/life` setzt den Stand. Alle in der Stadt hören eine Änderung sofort (Nachricht `revival`).

Auf dem Gerät gibt es **eine kleine Textur über die ganze Stadt** (12,5 m je Punkt). Rot ist Strom, Grün sind Häuser, Blau ist Natur, Alpha sind Plätze. Sie reicht für beliebig viele Viertel und kostet immer gleich viel.

## 4. Leistung

* Ein Zugriff auf eine kleine Textur je Häuserpixel, sonst nur je Eckpunkt.
* Die Lichtkarte wird nur während einer Verwandlung neu geschrieben, höchstens achtmal in der Sekunde und je Bild nur ein Stück.
* Müll, Gerüste, Beete und Uhr sind selbst gebaute Formen in wenigen Zeichenaufrufen und nur im Umkreis des Viertels geladen.
* Im dunklen Viertel sind weniger Menschen und Fahrzeuge unterwegs, es ist dort also eher schneller als vorher.
* Messwerte stehen unten unter „Geprüft“.

## 5. Schritte

1. **Alexanderplatz** (dieser Zweig): Server, alle sieben Bereiche, Weltzeituhr, Reparaturen, Film, Karte, Vorschau für den Admin.
2. Abnahme durch den Betreiber. Danach Punkte und Tempo nachstellen.
3. Die übrigen Viertel (je eines pro Arena), jedes mit eigenem Wahrzeichen und eigenen Reparaturen.
4. Freigeschaltete Aktivitäten je Stufe: Markt, Straßenmusik, Feste.
5. Innenräume und U-Bahnhöfe, sobald das unterirdische Berlin steht.

## 6. Risiken

* **Ein lebendiger Platz wird dunkel.** Wer den Alexanderplatz heute kennt, findet ihn nach dem Hochladen verlassen vor. Das ist gewollt, sollte aber mit einem Film erklärt werden.
* **Zu langsam oder zu schnell.** Bei wenigen Spielern dauert ein Viertel länger. Allein sind es bei voller Tagesgrenze etwa 30 Tage, zu fünft etwa eine Woche.
* **Mehrere Konten.** Wer viele Konten anlegt, kann schneller vorankommen. Die Tagesgrenze bremst, verhindert es aber nicht ganz.
* **Ohne Server** ist das Viertel fertig aufgebaut: Niemand soll wegen einer schlechten Leitung im Dunkeln stehen.
* **Alte Fassungen des Spiels** kennen das System nicht und zeigen den Platz wie bisher. Es bricht nichts.

## 7. Geprüft

Gemessen am 30.12.2026 auf einer RTX 2070 SUPER, 1920 × 1080, Blick über den Platz, Bildrate nicht begrenzt:

| Stufe | HOCH, Zeit je Bild | NIEDRIG, Zeit je Bild |
|---|---|---|
| Berlin lebt | 4,1 ms | 1,8 ms |
| Die tote Stadt | 3,6 ms | 1,8 ms |
| während der Verwandlung | 3,6 bis 5,4 ms | 1,9 bis 2,3 ms |

Beim Laden eines Stücks der Stadt kostet die Lichtkarte einmalig 12 bis 18 ms. Nicht gemessen: Handys und schwächere Grafikkarten.
