# Architektur

## Grundsatz

Das Spiel besteht aus drei Schichten, die nur in eine Richtung voneinander wissen:

```
Eingaben ──► Simulation ──► Darstellung und Ton
(Tastatur,    (reine Logik,   (Three.js, HUD, WebAudio)
 Gamepad,      60 Schritte/s,
 Touch, KI)    kein Browser)
```

Die **Simulation** (`src/game/combat`) ist eine reine Funktion `step(state, inputs, env)`. Sie kennt weder Uhrzeit noch Zufall noch Browser. Gleiche Eingaben ergeben immer denselben Kampf. Darauf bauen Tests, Balance-Messung, Turnier-Ergebnisse und der Online-Modus auf. Sie benutzt nur Grundrechenarten, weil Browser bei Funktionen wie `Math.sin` in der letzten Stelle voneinander abweichen dürfen.

## Ordner

| Ordner | Inhalt |
| --- | --- |
| `src/app` | Start, Routen, PWA, Menünavigation mit Tastatur und Gamepad (`menuNav.ts`), Maß der Buchstaben, damit Namen in ihre Kästen passen (`letters.ts`), `liveMenu.ts` für das lebendige Menü |
| `src/screens` | eine Datei je Bildschirm |
| `src/components` | HUD, Touch-Steuerung, Bedienelemente |
| `src/store` | Zustand-Speicher: Einstellungen, Fortschritt, laufender Modus |
| `src/services` | Speicher mit Prüfung, Asset-Adressen, Ansage, Feedback und Zählung, Ortszeit |
| `src/worker` | Übernahme durch eine neue Fassung im Service Worker |
| `src/game/combat` | Simulation: Zustände, Angriffe, Treffer, Runden |
| `src/game/characters` | Figurendaten, Modell, Hände (`hands.ts`), Materialien, Detailstufen (`detail.ts`), Ultimates |
| `src/game/animation` | aufgenommene und gezeichnete Bewegungen, Gang und Lauf (`locomotion.ts`), Übergänge, Trefferreaktionen, IK, Finger (`fingers.ts`), Selbstkollision, Bodenkontakt |
| `src/game/arenas` | sechs Arenen, je ein eigenes nachgeladenes Modul |
| `src/game/rendering` | Renderer, Bildkette, Spiegelung, Qualitätsstufen, Finisher-Regie |
| `src/game/effects` | Partikel, Requisiten, in `skills` die Effekte aller Angriffe, in `world` die 16 Moves des Effektlabors V5 |
| `src/game/cinematic` | Szenen mit Figuren außerhalb des Kampfes: Menü, Figurenvorstellung, Kampfeinstieg, Finale, Story; in `things` die Requisiten der Story |
| `src/game/camera` | Kampfkamera |
| `src/game/audio` | Rezepte aller Klänge, fertige Klangdateien (`Stock.ts`), Musik, Mischpult |
| `src/game/input` | Tasten, Gamepads, Touch zu einer Bitmaske je Person |
| `src/game/ai` | Computergegner (erzeugt nur Eingaben, kennt keine Sonderrechte) |
| `src/game/modes` | Arcade, Turnier, Survival, Story; `scenes.ts` ist das Drehbuch der Story-Szenen |
| `src/game/net` | Online-Kampf: Rollback, bestätigte Ereignisse, Vergleich der Kampfregeln, Nachrichtenformat, Verbindung |
| `src/game/core` | `FightSession` verbindet alles zu einem Kampf, `SkillLab` lässt einzelne Moves in der echten Simulation laufen |
| `server` | kleiner Server für Online-Räume, Feedback und Admin-Bereich, eigenes Paket mit eigenen Tests, siehe [server/README.md](server/README.md) |
| `brand` | Logo, App-Symbol, Einschlagklang, Modelle und Texturen der Story-Figur als Text (Base64); der Build macht daraus wieder gewöhnliche Dateien |
| `tools` | Erzeugung von Figuren, Bewegungen, Texturen, Bildern; Balance-Messung, Bewegungsprüfung |

## Ein Bild des Kampfes

1. `FightSession` sammelt die vergangene Zeit und führt so viele Simulationsschritte zu je 1/60 s aus, wie hineinpassen.
2. Jeder Schritt bekommt zwei Bitmasken: Mensch, KI, Trainingspartner oder die Person am anderen Gerät.
3. Die Simulation meldet Ereignisse (`hit`, `block`, `special` …). Kamera, Effekte, HUD und Ton reagieren nur darauf.
4. Gezeichnet wird zwischen den letzten beiden Zuständen interpoliert, deshalb läuft das Bild auch bei 120 Hz glatt und bei 30 FPS mit gleicher Spielgeschwindigkeit.

### Vom Zustand zur Pose

```
Zustand der  ─► Animator ─────► Body ──────────► PoseRig ───────► 53 Knochen ─► Kleidung,
Simulation      Aufnahme/Clip,  Ziel des Schlags, Füße am Boden,                 Effekte
                Trefferreaktion, Auffangen,       IK, Grenzen,
                Übergang        Requisite         Selbstkollision
```

Alle Bewegungen liegen im selben Format vor, 68 Zahlen je Pose: Ziele für Hände und Füße, Form der Hände, wie weit sie am eigenen Körper anliegen, Winkel für Rumpf und Kopf. Dadurch passen Aufnahme und Zeichnung zusammen und jede Bewegung passt auf jede Körpergröße. Die Animation liest den Zustand nur und verändert ihn nie. Knochen schreibt allein `PoseRig.apply`; Kleidung und Effekte lesen danach die fertigen Knochen. Einzelheiten stehen in [ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md).

Nach einem Schlusswort spielt die Regie (`rendering/FinisherDirector.ts`) ihre letzte Szene weiter, bis das Finale übernimmt.

React zeichnet im Kampf nichts neu. Das HUD schreibt direkt in vorbereitete DOM-Elemente.

## Szenen außerhalb des Kampfes

Menü, Auswahl, Kampfeinstieg, Finale und Story benutzen dieselben Figuren, dieselbe IK, dieselben Arenen und dieselbe Bildkette wie der Kampf. Nichts davon ist ein Video.

| Baustein | Datei | Aufgabe |
| --- | --- | --- |
| Verwaltung | `app/liveMenu.ts` | öffnet und schließt die Bühne, ruhender Tab, Sparmodus, Umschalten je Menüpunkt |
| Takt | `rendering/Reel.ts`, `pace.ts` | zeigt Menü und Story-Szenen in gleichmäßigem Takt, siehe „Gleichmäßiger Takt“ |
| Bühne | `cinematic/Theatre.ts` | Arena, Licht, Effekte, Figuren und Kamera einer Szene |
| Hauptmenü und Begegnungen | `cinematic/MenuStage.ts`, `Bout.ts` | Eröffnung, eine Szene je Menüpunkt, Schlagabtausch aus der echten Simulation |
| Figur auf der Bühne | `cinematic/Performer.ts` | gehen, sich drehen, ausweichen, blicken, Gesten |
| Eigenleben | `cinematic/idle.ts`, `manners.ts` | was jede Figur tut, wenn sie nichts zu tun hat |
| Kamera | `cinematic/CameraDirector.ts` | Einstellungen als Bildausschnitt statt als Standort: passen sich jedem Seitenverhältnis an |
| Umgebung | `cinematic/environment.ts`, `airs.ts` | Wetter, Licht, Publikum, Rauch, Partikel um Figuren |
| Ablauf | `cinematic/Timeline.ts` | Liste von Zeitpunkten, anhaltbar; beim Überspringen kommt derselbe Endzustand heraus |
| Figurenvorstellung | `cinematic/Presentation.ts` in `rendering/PreviewView.ts` | Auftritt und Bestätigung in der Auswahl |
| Kampfeinstieg | `cinematic/Entrance.ts` | Ort, Auftritt beider, Blickduell, Kampfbeginn |
| Finale | `cinematic/Finale.ts` | Gewinner, Verlierer, beide |
| Drehbuch der Story | `modes/scenes.ts` | je Kapitel eine Szene vor und eine nach dem Kampf, als Liste von Absätzen: Kamera, Wege, Gesten, Requisiten, Licht, Klang. Der Text selbst steht in `modes/story.ts` |
| Ablauf der Story-Szenen | `cinematic/Cutscene.ts` | spielt ein Drehbuch Absatz für Absatz; Weiter, Pause und Überspringen führen zum selben Stand der Bühne |
| Untertitel und Erzähler | `cinematic/Dialogue.ts` | teilt den Text in Zeilen, bestimmt ihre Dauer und wartet auf die Sprachausgabe |
| Requisiten | `cinematic/things` | im Programm gezeichnete Gegenstände, die sich öffnen, leuchten oder kippen können |
| Anschluss an die Oberfläche | `hooks/useCutscene.ts`, `components/CutsceneView.tsx` | lädt die Szene, zeigt Untertitel und Knöpfe, entscheidet für die Textfassung, wenn keine Szene möglich ist |
| Schritte | `cinematic/Steps.ts` | meldet jedes Aufsetzen eines Fußes mit Stärke und Boden an den Ton |

Einstieg und Finale laufen in der Kampfszene selbst, nach den Bildern der Simulation. Deshalb gibt es keinen Schnitt zwischen Szene und Kampf. Das lebendige Menü schaltet sich ab bei reduzierter Bewegung, Datensparmodus, Software-Grafik oder in den Einstellungen; dann erscheint das bisherige Menübild. Im Hintergrund-Tab steht es still.

## Gleichmäßiger Takt

Gleichmäßige 30 Bilder pro Sekunde sehen flüssig aus, wechselnde 45 ruckeln. `pace.ts` misst deshalb zuerst, wie oft der Bildschirm überhaupt ein neues Bild zeigt, und hält sich dann an jedes, jedes zweite oder jedes dritte davon. Kommen Bilder zu spät, gibt es der Reihe nach auf: einige Bildpunkte, wenn die Grafik zu langsam ist, den schnellen Takt, wenn es der Prozessor ist, dann Figuren im Hintergrund, zuletzt die Szene. Ein Gerät, das zum Stromsparen nur 30 Bilder zeigt, verliert nichts. Fällt ein einzelnes Bild durch einen Fehler aus, geht die Szene weiter.

Damit während einer Szene nichts anderes den Prozessor belegt, kommt fertig aus Dateien, was sonst jedes Gerät bei jedem Laden selbst rechnen müsste:

| Was | Wo | Erzeugt mit |
| --- | --- | --- |
| Klänge | `assets/audio`, 58 MP3 | `npm run assets:sounds` |
| Detailstufen und Körpermaße der Figuren | in der GLB-Datei der Figur | `npm run assets:figures` |

Fehlt eine Klangdatei, berechnet das Gerät den Klang wie früher selbst. Zwei Tests melden, wenn Rezepte oder Modelle neuer sind als die Dateien.

## Kampfkamera

`camera/FightCamera.ts` führt Standort, Blickpunkt und Öffnung an gedämpften Federn. Sie rechnet mit den gezeichneten Körpern, nicht mit den Positionen der Simulation, deshalb bleibt auch jemand im Bild, der hochgehoben wird. Stöße kommen aus Treffern und klingen ab. `FightView` gibt Einstellungen für Würfe, Ultimates und den letzten Schlag vor; die Kamera fährt dorthin und zurück, ohne zu springen. Im Hochformat rückt das Bild über die Touch-Knöpfe.

## Darstellung

* Ein Canvas für die ganze App. Three.js wird erst geladen, wenn ein Bildschirm es braucht. Titel und Menü erscheinen sofort mit einem Bild, die 3D-Szene blendet darüber ein, sobald sie bereit ist.
* WebGL 2, HDR-Zwischenbild mit MSAA → Tiefenunschärfe (ab HIGH, nur in Szenen) → Bloom → eine Abschlussstufe (Farbkorrektur, Vignette, Unschärfe bei schweren Treffern, Körnung).
* Spiegelnde Böden über eine zweite, kleinere Kamera (`PlanarReflection`).
* Figuren haben Detailstufen nach Größe im Bild. Im Kampf spart das ein Drittel der Dreiecke, im Menü mit dreizehn Figuren rund drei Viertel, ohne sichtbaren Unterschied.
* Three.js gibt Grafikspeicher nur frei, wenn man es ausdrücklich verlangt. `engine/assets.ts` zählt deshalb, wie viele Figuren ein Modell oder eine Textur benutzen, und löscht mit der letzten. Die Bilder der Hände teilen sich alle. Eine Figur meldet sich deshalb genau einmal ab, auch wenn zwei Stellen sie wegschicken (`CharacterModel.dispose`); sonst fehlt einer in der Zählung, und jemand anderes steht mit schwarzen Händen da. Bei einem Renderziel muss das Ziel selbst freigegeben werden, nicht nur seine Textur.
* `GameRenderer.prepare` übersetzt alle Shader vor dem ersten Bild und kommt auch dann zurück, wenn der Grafikkontext beim Laden verloren geht.
* Der Browser darf die Grafik jederzeit wegnehmen; Handys tun das, wenn eine andere App nach vorn kommt. `GameRenderer` meldet das über `watchers`, zeichnet solange nichts und füllt den Grafikspeicher danach neu. Modelle, Bilder und Shader schickt Three.js von selbst noch einmal. Nur das Umgebungslicht entsteht auf der Grafikkarte selbst, deshalb behält `rendering/baked.ts` seine kleinen Lichtszenen und rechnet es neu. Der Kampf hält an und geht im selben Bild weiter, online läuft er weiter. Kommt die Grafik nach vier Sekunden nicht zurück, bietet `components/LostPicture.tsx` einen Knopf an: `reviveStage` in `app/stage.ts` setzt eine neue Leinwand ein, Szene und Spielstand bleiben.
* `rendering/ForceOverlay.ts` und die Skelettansicht zeichnen die Debug-Ansicht.
* `AUTO` schätzt die Stufe anhand von GPU und Gerät, misst danach die Bildrate und senkt erst die Auflösung, dann die Stufe.

| | LOW | MEDIUM | HIGH | ULTRA |
| --- | --- | --- | --- | --- |
| Schatten | Kontaktschatten | 1024 | 2048 | 4096 |
| Kantenglättung | – | 2× | 4× | 4× |
| Spiegelung | – | Figuren | Figuren und Umgebung | Figuren und Umgebung |
| Texturen | 512 | 1024 | 2048 | 2048 |
| Partikel | 35 % | 60 % | 100 % | 140 % |

## Bewusste Abweichungen vom ursprünglichen Plan

| Geplant | Umgesetzt | Grund |
| --- | --- | --- |
| Rapier als Physik | eigene Trefferzonen und Bewegung, Körperphysik mit Federn und Massen in der Darstellung | Der Kampf läuft auf einer Linie mit Rechtecken. Rapier brächte rund 2 MB WebAssembly und Fließkomma-Eigenheiten, die Rollback erschweren. Eine freie Gliederpuppe würde außerdem gegen die Animation arbeiten. |
| React Three Fiber | Three.js direkt | Die Kampfschleife soll unabhängig von React laufen. |
| Umgebungsverdeckung (SSAO) | Kontaktschatten und gebackene Verdunkelung | SSAO kostet auf Handys zu viel und passt nicht zum verwendeten MSAA-Zwischenbild. |
| Server mit Fastify und PostgreSQL | kleiner Vermittler mit `ws`, ohne Datenbank | Den Kampf rechnen beide Geräte selbst, der Server reicht nur Eingaben weiter. Feedback und Zähler passen in eine Datei. |

## Online

Beide Geräte rechnen denselben Kampf. Übertragen werden nur Tastenmasken und Prüfsummen, der Server leitet sie weiter und kennt kein Ergebnis.

```
Tasten hier ──► Rollback ──► Simulation ──► Ledger ──► Bild, Ton, Ergebnis
Tasten dort ──► (Netz)        (geraten, bei Bedarf neu gerechnet)
```

| Baustein | Datei | Aufgabe |
| --- | --- | --- |
| Rollback | `net/Rollback.ts` | rät die Eingaben der Gegenseite, spult bei falschem Raten bis zu zehn Bilder zurück und rechnet neu |
| Gemeinsamer Start | `net/Rollback.ts` | niemand rechnet los, bevor beide geladen haben |
| Tempo | `net/Rollback.ts`, `core/FightSession.ts` | die vorauseilende Seite läuft bis zu 10 % langsamer, bis beide gleich weit sind |
| Ereignisse | `net/Ledger.ts` | meldet jeden Treffer genau einmal, egal wie oft er neu gerechnet wird. K. o., Phasenwechsel und Schlusswort erst, wenn beide Eingaben da sind. Die Statistik zählt nur endgültige Bilder |
| Gleiche Regeln | `net/stamp.ts` | Fingerabdruck von allem, womit die Simulation rechnet; der Server lässt nur gleiche zusammen, das Gegenüber prüft ihn noch einmal |
| Verbindung | `net/transport.ts`, `net/protocol.ts`, `store/online.ts` | Raum, Verbindung, Prüfung jeder Nachricht Feld für Feld |

Getestet ist das mit nachgebildeter Verzögerung, Paketverlust, spätem Laden und verschieden schnellen Bildschirmen (`tests/unit/net.test.ts`, `duel.test.ts`, `online.test.ts`). Es fehlen: Suche nach unbekannten Gegnern, Wiederverbinden nach einem Abbruch, Nachrechnen auf dem Server und damit jede Art von Rangliste.

## Sicherheit

* Es gibt keine Konten. Lokal im Browser liegen Einstellungen, Spielfortschritt, die eigene Story-Figur, der Online-Name, und die Nummern eigener Nachrichten. „Alle Daten löschen“ in den Einstellungen entfernt alles davon.
* Der Server erfährt beim Öffnen des Menüs, dass jemand da ist, beim Kampf die gewählte Figur, online Name, Figur und Eingaben, dazu Nachrichten aus dem Feedback. Was davon wie lange bleibt, steht im Spiel unter „Hinweise und Quellen“ und in [server/README.md](server/README.md).
* Passwörter und Schlüssel liegen nur als Geheimnisse beim Anbieter des Servers, nie im Code oder im Browser. Der Browser des Admins bekommt eine befristete Anmeldung.
* Gelesene Speicherwerte und alle Nachrichten aus dem Netz gelten als fremde Eingabe und werden vollständig geprüft (`src/services/storage.ts`, `net/protocol.ts`, `server/src/validate.js`).
* Es wird kein HTML aus Daten zusammengesetzt.
