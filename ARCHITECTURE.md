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
| `src/app` | Start, Routen, PWA, Menünavigation mit Tastatur und Gamepad (`menuNav.ts`), Maß der Buchstaben, damit Namen in ihre Kästen passen (`letters.ts`), `liveMenu.ts` für das lebendige Menü, `admin.ts` sagt, wem die Admin-Cheats angeboten werden |
| `src/screens` | eine Datei je Bildschirm |
| `src/components` | HUD, Touch-Steuerung, Bedienelemente, Rahmen der Filme; in `world` die Karten der offenen Welt, in `world-fight` Herausforderung, Straßenkampf und Ergebnis, in `world-cinema` ihre Filme, in `heroes` die Wahl der eigenen Figur, in `cheats` und `world-cheats` die Admin-Cheats |
| `src/store` | Zustand-Speicher: Einstellungen, Fortschritt, laufender Modus, eigene Figur (`storyAvatar.ts`), Kampfstil, gesehene Szenen, Admin-Cheats |
| `src/services` | Speicher mit Prüfung, Asset-Adressen, Ansage, Feedback und Zählung, Ortszeit |
| `src/worker` | Übernahme durch eine neue Fassung im Service Worker |
| `src/game/combat` | Simulation: Zustände, Angriffe, Treffer, Runden |
| `src/game/characters` | Figurendaten, Modell, Hände (`hands.ts`), Materialien, Detailstufen (`detail.ts`), Ultimates, Kampfstile der eigenen Figur (`styles.ts`), fertige Helden (`heroes`), Materialien und schwingende Zusatzknochen mitgebrachter Modelle (`own.ts`) |
| `src/game/animation` | aufgenommene und gezeichnete Bewegungen, Gang und Lauf (`locomotion.ts`), Übergänge, Trefferreaktionen, IK, Finger (`fingers.ts`), Selbstkollision, Bodenkontakt |
| `src/game/arenas` | sechs Arenen, je ein eigenes nachgeladenes Modul |
| `src/game/rendering` | Renderer, Bildkette, Spiegelung, Qualitätsstufen, Finisher-Regie |
| `src/game/effects` | Partikel, Requisiten, in `skills` die Effekte aller Angriffe, in `world` die 16 Moves des Effektlabors V5 |
| `src/game/cinematic` | Szenen mit Figuren außerhalb des Kampfes: Menü, Figurenvorstellung, Kampfeinstieg, Finale, Story; in `things` die Requisiten der Story |
| `src/game/camera` | Kampfkamera |
| `src/game/audio` | Rezepte aller Klänge, die der Stadt in `city.ts`, fertige Klangdateien (`Stock.ts`), Musik, Mischpult |
| `src/game/input` | Tasten, Gamepads, Touch zu einer Bitmaske je Person |
| `src/game/ai` | Computergegner (erzeugt nur Eingaben, kennt keine Sonderrechte) |
| `src/game/modes` | Arcade, Turnier, Survival, Story; `scenes.ts` ist das Drehbuch der Story-Szenen, `modeScenes.ts` das der kurzen Filme in den anderen Modi |
| `src/game/net` | Online-Kampf: Rollback, bestätigte Ereignisse, Vergleich der Kampfregeln, Nachrichtenformat, Verbindung |
| `src/game/core` | `FightSession` verbindet alles zu einem Kampf, `SkillLab` lässt einzelne Moves in der echten Simulation laufen, `ComboPlayer` führt Kombos vor, `cheats.ts` lässt die Admin-Cheats auf einen Kampf wirken |
| `src/world` | World Engine der offenen Welt, siehe unten. Der Kampf kennt sie nicht |
| `server` | kleiner Server für Online-Räume, Feedback und Admin-Bereich, eigenes Paket mit eigenen Tests, siehe [server/README.md](server/README.md) |
| `brand` | Logo, App-Symbol, Einschlagklang, Modelle und Texturen der Story-Figur als Text (Base64); der Build macht daraus wieder gewöhnliche Dateien |
| `tools` | Erzeugung von Figuren, Bewegungen, Texturen, Bildern; Weltdaten von Berlin (`world`), Passanten (`people`), fertige Helden (`characters/heroes`); Balance-Messung, Bewegungsprüfung |

## Ein Bild des Kampfes

1. `FightSession` sammelt die vergangene Zeit und führt so viele Simulationsschritte zu je 1/60 s aus, wie hineinpassen.
2. Jeder Schritt bekommt zwei Bitmasken: Mensch, KI, Trainingspartner, die Person am anderen Gerät oder die Vorführung einer Kombo.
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

Menü, Auswahl, Kampfeinstieg, Finale, Story und die kurzen Filme der anderen Modi benutzen dieselben Figuren, dieselbe IK, dieselben Arenen und dieselbe Bildkette wie der Kampf. Nichts davon ist ein Video.

| Baustein | Datei | Aufgabe |
| --- | --- | --- |
| Verwaltung | `app/liveMenu.ts` | öffnet und schließt die Bühne, ruhender Tab, Sparmodus, Umschalten je Menüpunkt |
| Takt | `rendering/Reel.ts`, `pace.ts` | zeigt Menü und Filme in gleichmäßigem Takt, siehe „Gleichmäßiger Takt“ |
| Bühne | `cinematic/Theatre.ts` | Arena, Licht, Effekte, Figuren und Kamera einer Szene. Mit einem `TheatreHost` spielt sie statt in einer Arena in der offenen Welt |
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
| Drehbuch der anderen Modi | `modes/modeScenes.ts` | Filme im selben Format: Beginn, die letzten drei Gegner und Wahlabend in Arcade, Eröffnung und Sieg im Turnier, Ende in Survival. `PlanScreen` zeigt jeden einmal je Durchgang und mit „Ruhiger Darstellung“ keinen |
| Ablauf der Drehbücher | `cinematic/Cutscene.ts` | spielt ein Drehbuch Absatz für Absatz; Weiter, Pause und Überspringen führen zum selben Stand der Bühne |
| Untertitel und Erzähler | `cinematic/Dialogue.ts` | teilt den Text in Zeilen, bestimmt ihre Dauer und wartet auf die Sprachausgabe |
| Requisiten | `cinematic/things` | im Programm gezeichnete Gegenstände, die sich öffnen, leuchten oder kippen können |
| Anschluss an die Oberfläche | `hooks/useCutscene.ts`, `components/FilmFrame.tsx` | lädt die Szene, zeigt Untertitel und Knöpfe. Ist keine Szene möglich, zeigt die Story ihren Text, die anderen Modi gehen gleich weiter |
| Schritte | `cinematic/Steps.ts` | meldet jedes Aufsetzen eines Fußes mit Stärke und Boden an den Ton |

Einstieg und Finale laufen in der Kampfszene selbst, nach den Bildern der Simulation. Deshalb gibt es keinen Schnitt zwischen Szene und Kampf. Das lebendige Menü schaltet sich ab bei reduzierter Bewegung, Datensparmodus, Software-Grafik oder in den Einstellungen; dann erscheint das bisherige Menübild. Im Hintergrund-Tab steht es still.

## Gleichmäßiger Takt

Gleichmäßige 30 Bilder pro Sekunde sehen flüssig aus, wechselnde 45 ruckeln. `pace.ts` misst deshalb zuerst, wie oft der Bildschirm überhaupt ein neues Bild zeigt, und hält sich dann an jedes, jedes zweite oder jedes dritte davon. Kommen Bilder zu spät, gibt es der Reihe nach auf: einige Bildpunkte, wenn die Grafik zu langsam ist, den schnellen Takt, wenn es der Prozessor ist, dann Figuren im Hintergrund, zuletzt die Szene. Ein Gerät, das zum Stromsparen nur 30 Bilder zeigt, verliert nichts. Fällt ein einzelnes Bild durch einen Fehler aus, geht die Szene weiter.

Damit während einer Szene nichts anderes den Prozessor belegt, kommt fertig aus Dateien, was sonst jedes Gerät bei jedem Laden selbst rechnen müsste:

| Was | Wo | Erzeugt mit |
| --- | --- | --- |
| Klänge | `assets/audio`, 126 MP3 | `npm run assets:sounds` |
| Detailstufen und Körpermaße der Figuren | in der GLB-Datei der Figur | `npm run assets:figures` |

Fehlt eine Klangdatei, berechnet das Gerät den Klang wie früher selbst. Zwei Tests melden, wenn Rezepte oder Modelle neuer sind als die Dateien.

## Kampfkamera

`camera/FightCamera.ts` führt Standort, Blickpunkt und Öffnung an gedämpften Federn. Sie rechnet mit den gezeichneten Körpern, nicht mit den Positionen der Simulation, deshalb bleibt auch jemand im Bild, der hochgehoben wird. Stöße kommen aus Treffern und klingen ab. `FightView` gibt Einstellungen für Würfe, Ultimates und den letzten Schlag vor; die Kamera fährt dorthin und zurück, ohne zu springen. Im Hochformat rückt das Bild über die Touch-Knöpfe.

## Kampfstile und Kombos

Der Kampf mitten auf der Straße (`world/fight/Brawl.ts`) läuft ohne die Simulation des Duells, nimmt aber deren Daten: Angriffe, Trefferbilder und Kombos kommen aus `FighterDef`, die Regel für die nächste Taste steht in `world/fight/moves.ts`. Passanten zeigen die Bewegungen aus `blows.bin`. Spezialangriffe, Griffe und Ultimates gibt es dort nicht.

Die eigene Story-Figur kämpft in einem Stil (`characters/styles.ts`). „Alle Kombos“ enthält jede Tastenfolge des Spiels einmal. Jeder andere Stil ist genau das, was eine der fünfzehn Figuren kann: Spezialangriffe, Konter, Kombos und Ultimate. Körper, Werte und Schlusswort bleiben die eigenen. Gewählt wird der Stil vor einem Straßenkampf und im Feld der Admin-Cheats; `store/style.ts` merkt ihn sich auf dem Gerät. Er gilt überall, wo die Story-Figur kämpft, ein laufender Kampf behält seinen.

`core/ComboPlayer.ts` führt eine Kombo vor. Er drückt Knöpfe wie ein Mensch: geht heran und gibt den nächsten Knopf, sobald der Schlag davor getroffen hat. Er liest nur den Zustand des Kampfes, darum bringen ihn Zeitlupe und Trefferpausen nicht aus dem Takt. Beginnt eine Kombo mit einem Konter, braucht er einen Gegner, der zuschlägt. `FightSession.script` gibt ihm die Knöpfe der Person vor dem Gerät und danach wieder her, nie in einem Online-Kampf.

## Eigene Figur und fertige Helden

Die eigene Figur geht durch Berlin, kämpft die Straßenkämpfe und spielt die Story. Sie ist entweder im Editor zusammengestellt (`#/story/figur`) oder einer der fertigen Helden aus `characters/heroes`. Es gibt drei Arten: Fantasy (Viktoria, Nyra, Balduin Bär, Gräfin Nox, Ignaz Glut), Cyber (Kai 9) und seit dem 29.12.2026 den politischen Zirkus, erfundene Typen und keine wirklichen Personen; ihre Regeln und Rollen stehen in [CHARACTER_SYSTEM.md](CHARACTER_SYSTEM.md), „Die Zirkusfiguren“. Für das Spiel ist sie in beiden Fällen dieselbe Figur mit der Kennung `storyhero`: `avatarConfig` in `characters/storyAvatar.ts` macht aus der Wahl eine gewöhnliche `CharacterConfig`.

* **Daten.** Ein Held ist eine Datei in `characters/heroes` mit Name, Beschreibung, Werten (dieselbe Punktzahl wie alle), drei Spezialangriffen, Finisher und Haltung (`types.ts`); `fantasy` und `circus` nennen die Art. `heroConfig` in `index.ts` ergänzt das Modell `assets/heroes/<id>.glb` und `look: { own: true }`. Kombos kommen wie bei der selbst gebauten Figur aus dem Kampfstil.
* **Modell.** Mit `look.own` baut `CharacterModel` keine Materialien, sondern nimmt die des Modells (`ownMaterials` in `own.ts`). Jede Figur bekommt Kopien, damit Treffer- und Kantenlicht ihr eigenes bleiben; die Bilder darin gehören dem Modell und werden geteilt. Knochen mit der Eigenschaft `swing` (Grad um x, y und z, Sekunden, Phase) bewegt `Swing` von selbst: Flügel, Schweife und Ohren schwingen im Stand langsam und umso schneller und weiter, je schneller sich die Figur bewegt.
* **Werkzeuge.** `tools/characters/heroes/base.py <id>` liest `<id>.json` und baut den Körper: einen CC0-Körper von MakeHuman mit Kleidung, Haaren und Zusatzteilen aus Asset-Paketen der MakeHuman-Community, auf dem Skelett des Spiels. Je Held gibt es ein Blender-Skript `<id>.py`, das die rohe GLB-Datei schreibt. `pack.py <roh.glb> public/assets/heroes/<id>.glb` bringt sie in die Form des Spiels und prüft den Vertrag; stimmt etwas nicht, schreibt es nichts. Danach folgt `npm run assets:figures -- <id>`. Die Quellen liegen in einem Arbeitsordner außerhalb des Repositorys, den die Umgebungsvariable `PK_HEROES` oder die Datei `.work` neben den Skripten nennt.
* **Vertrag.** `tests/unit/heroes.test.ts` verlangt von jeder Datei in `public/assets/heroes`: zuerst das Skelett des Spiels, Zusatzknochen mit Namen `x_…`, höchstens neun Teile mit Namen `m_…` und je einem Material, zusammen höchstens 45.000 Dreiecke und 3 MB, keine eigenen Bewegungen, die Gesichtsformen `blink` und `open`, Bilder als WebP mit höchstens 2048 Pixeln Breite, davon höchstens eines breiter als 1024, eine Körpergröße zwischen 1,4 und 2,3 m sowie die Detailstufen und Körpermaße aus `npm run assets:figures`.
* **Stand am 28.12.2026.** Für die sechs Helden aus Fantasy und Cyber liegen Modell (`public/assets/heroes/<id>.glb`) und Porträt (`assets/ui/hero_<id>.webp`) vor. Fertig gemeldet sind bisher Balduin Bär und Viktoria: Den Bären hat sein Bauteam im Studio und in Berlin beim Gehen, Laufen und Stehen angesehen, Viktoria ihres in Berlin auf HIGH an Standbildern vom Stehen, Gehen und Rennen; ein Kampf, die Spezialangriffe, ein Film, niedrige Qualitätsstufen und Telefone sind bei beiden nicht geprüft, beim Bären auch nicht der Blick aus eigenen Augen. Auch Gräfin Nox ist fertig gemeldet, angesehen nur an Standbildern. Zu Nyra, Ignaz Glut und Kai 9 lag bis 23:44 Uhr kein Bericht ihrer Bauteams vor. Vertrag und Bauweg stehen ausführlicher in [CHARACTER_SYSTEM.md](CHARACTER_SYSTEM.md), „Fertige Helden“.
* **Wahl.** `components/heroes/HeroPick.tsx` zeigt alle Helden und die selbst gebaute Figur als Karten, über jeder die Art (Fantasy, Cyber oder Zirkus), dazu Beschreibung, Kampfstil, Spezialangriffe und Werte der gewählten. Bis sieben Karten stehen im Dialog in einer Reihe, acht bis zwölf in zwei Reihen zu sechs; in Fenstern unter 720 Punkten Höhe und auf dem quer gehaltenen Handy stehen sie in vier Spalten neben dem Text, hochkant in vier Spalten darüber, im Story-Editor immer in vier Spalten (`heroes.css`). Für mehr als zwölf Karten ist das nicht eingerichtet. In Berlin fragt `HeroDialog` beim ersten Besuch, wer man ist, und über den Knopf „Figur“ (Taste C, am Controller RB / R1) jederzeit neu. `WorldSession.dress` tauscht die Figur, ohne die Welt neu zu laden; lässt sich die neue nicht laden, bleibt die alte. Im Story-Editor steht dieselbe Auswahl über den Reglern, mit einem Helden entfallen sie.
* **Speicher.** `store/storyAvatar.ts` merkt sich die Wahl im Feld `hero` der Figur und in `chosen`, ob schon gefragt wurde. Die selbst gebaute Figur bleibt daneben erhalten. Wer einen Helden wählt, kämpft zunächst im Stil „Alle Kombos“ mit dessen eigenen Spezialangriffen; ein anderer Stil ersetzt sie wie bei der selbst gebauten Figur.

## Admin-Cheats

Im Kampf: unverwundbar, volle Energie, mehr Schaden, Zeitlupe, Leben auffüllen, Gegner K. o. und sein Verhalten, dazu jede Kombo zum Zusehen. In der offenen Welt: fliegen, Supersprung, Tempo, zu bekannten Orten springen, Gegner herbeirufen, die Story abschließen oder zurücksetzen.

* **Wer:** `app/admin.ts` bietet sie beim Entwickeln immer an, im veröffentlichten Spiel nur nach einer Anmeldung, die der Server bestätigt hat.
* **Wie:** Die Regeln wissen nichts davon. `core/cheats.ts` ändert die Werte der Figuren in dieser einen Sitzung und schreibt zwischen zwei Schritten in den Zustand; `end` stellt alles zurück.
* **Was zählt:** Hat ein Cheat auf einen Kampf gewirkt, zählt der nicht: kein Fortschritt, kein Rekord, keine Statistik. In Arcade, Turnier und Survival gilt das auch für die folgenden Kämpfe desselben Durchgangs.
* **Online:** gibt es sie nicht.
* **Dauer:** Nichts davon wird gespeichert, nach dem Neuladen ist alles aus. Ausnahme sind die beiden Knöpfe zur Story: Sie ändern den gespeicherten Fortschritt.

## Darstellung

* Ein Canvas für Kampf, Menüszene, Filme und offene Welt. Das Hauptmenü zeichnet seine Platten in einem zweiten, kleinen (`MenuHud.tsx`), deshalb wird Three.js schon beim Start geladen. Titel und Menü erscheinen sofort mit einem Bild, die 3D-Szene blendet darüber ein, sobald sie bereit ist.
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
| Server mit Fastify und PostgreSQL | kleiner Vermittler mit `ws`, für Spielerprofile SQLite aus Node | Den Kampf rechnen beide Geräte selbst, der Server reicht nur Eingaben weiter. Feedback und Zähler passen in eine Datei, Profile in eine SQLite-Datei daneben. Spielstände rechnet der Browser: Rangliste oder echte Wirtschaft brauchen vorher eine Prüfung auf dem Server. |

## Online

Beide Geräte rechnen denselben Kampf. Übertragen werden nur Tastenmasken und Prüfsummen, der Server leitet sie weiter und kennt kein Ergebnis. Er vermittelt private Räume mit Code, siehe [ONLINE.md](ONLINE.md). Anmelden kann sich nur der Admin ([ADMIN.md](ADMIN.md)).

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

## World Engine

`#/berlin` zeigt die Berliner Mitte aus amtlichen Daten, 1,5 × 1,75 km zwischen Kanzleramt, Friedrichstadt und Potsdamer Platz, als Cyber-Stadt bei Nacht. Offen ist sie erst nach den zehn Kapiteln der Story (`game/modes/berlinGate.ts`, geprüft im Loader der Route); vorher führt die Adresse zur Kapitelliste, die sagt, warum. Danach führt „Story Mode“ im Hauptmenü dorthin. Die Wartezeit füllt ein kleiner Film aus Standbildern (`components/world/LoadingFilm.tsx`). Beides steht unten unter „Zugang über die Story“ und „Ladefilm“. Alle fünfzehn Figuren stehen darin und lassen sich zum Straßenkampf herausfordern, dazu kommen zwei Karten und kurze Filme. Auf den Gehwegen sind Passanten unterwegs, es gibt Imbissstände, Tauben, Lieferroboter und einen Fuchs, und die Stadt hat ihren eigenen Klang. Wer man dort ist, wählt man beim ersten Besuch, siehe „Eigene Figur und fertige Helden“. `#/berlin/test` zeigt eine erfundene Testfläche aus neun Teilstücken (`stream/testArea.ts`), auf der die Engine geprüft wird, mit einem Übungsgegner, ohne Karten, Filme, Passanten und Klang der Stadt.

| Datei | Aufgabe |
| --- | --- |
| `core/chunk.ts` | Koordinaten und Format eines Teilstücks: 250 × 250 m, Höhenraster mit 5 m, Körper als Grundriss mit Unter- und Oberkante. Einheit Meter, +x Osten, +z Süden, Nullpunkt in ETRS89 / UTM 33N |
| `core/Ground.ts`, `core/mover.ts` | Boden, Wände, Bewegung in Schritten von 1/60 s. Ohne Three.js und ohne Browser, damit ein Server dieselbe Rechnung benutzen kann. ESLint erzwingt das |
| `core/fly.ts` | Fliegen der Admin-Cheats; `standing` sucht für jeden, der versetzt wird, den nächsten freien Platz |
| `core/Trace.ts` | wo das Bild die Figur zwischen zwei Schritten zeigt, auf Treppen gleitend |
| `stream/Chunks.ts` | lädt rund um die Figur nach und vergisst, was weit weg ist |
| `camera/WorldCamera.ts` | Third Person und eigene Augen. Sie tastet ihren Weg ab und bleibt vor Wänden stehen |
| `input/WorldInput.ts` | Tastatur, Maus, Controller, Finger. Eigene Eingabe, weil der Kampf nur Knöpfe kennt |
| `actor/Walker.ts` | setzt eine `FighterView` in die Welt |
| `view/WorldView.ts` | schlichtes Bild der Testfläche |
| `view/city` | Bild von Berlin: `CityView` hält Licht, Dunst und Spiegel, alles andere sind Ebenen, siehe unten |
| `city` | Berlin als Daten: Format (`format.ts`), Umwandlung in Teilstücke (`City.ts`, ohne Browser), Laden samt Stadtplan (`source.ts`), Orte und eigene Bauwerke (`places.ts`), Imbissstände (`stalls.ts`) |
| `plan` | kleine und große Karte: Umrisse (`Atlas.ts`), Bedienung, Straßennamen, bekannte Orte, Gesichter |
| `fight` | wer wo steht (`rivalList.ts`), die Figuren dazu (`Rivals.ts`), Platz für einen Kampf (`spot.ts`), der Kampf in der Stadt (`StreetFight.ts`) |
| `cinema` | Filme in der Stadt: Drehbücher (`meetings.ts`, `results.ts`, `sights.ts`), ihr Verzeichnis (`scenes.ts`), kurze Wörter für ihre Schreibweise (`shots.ts`) und Ablauf (`CityFilm.ts`) |
| `people` | Passanten ohne Bild: wer es ist und was er kann (`cast.ts`), was alle tun (`crowd.ts`), wo man gehen kann (`routes.ts`), was sie im Vorbeigehen sagen (`remarks.ts`) |
| `sound` | Klang der Stadt: `Surroundings.ts` sagt, was an einem Ort zu hören ist, `CitySound.ts` spielt es |
| `WorldSession.ts` | Ablauf je Bild, Auf- und Abbau, Anhalten für Karte, Kampf und Film, Wechsel der Figur (`dress`), Klang der Stadt |

**Figuren auf Bodenhöhe.** Der Körper rechnet mit einem Boden bei Höhe 0. `Walker` lässt ihn dabei und hebt danach die ganze Figur an ihren Platz. Darum musste an Körper, Beinen und Effekten des Kampfs nichts geändert werden. Der Preis: Füße passen sich einem Hang nicht an.

**Berliner Daten.** `node tools/world/build.mjs` holt die Rohdaten vom Geoportal Berlin nach `tools/world/.cache` (rund 120 MB, nicht im Repository) und schreibt daraus `public/assets/world`: 42 Teilstücke, den Horizont (`far`), den Stadtplan (`map`) und das Verzeichnis `manifest.json`, zusammen rund 5,5 MB, gepackt mit gzip. Der Name jeder Datei enthält ihren Hash, darum darf der Browser sie dauerhaft behalten; nur das Verzeichnis fragt er jedes Mal neu ab. Ein Teilstück enthält Höhen, Häuser mit Dachform, Grundrisse als Hindernisse, Straße, Grün und Wasser als Abstandsfelder, das Licht am Boden sowie Bäume, Laternen und Schilder. Der Stadtplan enthält Umrisse von Grün, Wasser, Wegen, Straßen und Häusern und die Straßen mit Namen; Karten und Verkehr benutzen ihn. Alles steht an der vermessenen Stelle, die Höhen sind um 34 m verschoben. Neu bauen muss nur, wer das Werkzeug oder `format.ts` ändert.

**Ebener Boden.** Die Vermessung hat auch Erdhaufen, Baugruben und Bahnhofstreppen erfasst. `tools/world/level.mjs` nimmt sie heraus: Aus den Fahrbahnen, in Parks aus den Wegen, bestimmt es die Höhe der Straße und bringt alles daneben bis auf eine kleine Abweichung auf diese Höhe; Straßen laufen über niedrigen Ufern als Brücken weiter. Unverändert bleiben niedrige Ufer und, als `KEEP` eingetragen, die Tunnelrampe, die Auffahrt des Reichstags, die Terrasse des Sowjetischen Ehrenmals, das Stelenfeld und das Tor. `doorsteps` führt den Boden neben jedem Haus an dessen Fuß heran. `tools/world/memorial.mjs` gibt den Stelen des Mahnmals ihre Höhe: Etwa die Hälfte hat in den Daten keine eigene, sie richten sich nach den gemessenen Nachbarn. Am Rand ist eine Stele höchstens 0,45 m hoch, mit jedem Meter nach innen 0,15 m mehr und nie über 4,7 m. Die Platte, die in den Daten über dem ganzen Feld liegt, lässt `build.mjs` weg, damit der Boden dort sinkt, und das Hotel Adlon bekommt eine Traufe bei 22 m und ein Dach bis 27 m, weil es mit halber Höhe vermessen ist. An diesen Stellen weichen die Weltdaten also von den amtlichen ab. `node tools/world/build.mjs <Ordner>` schreibt einen Probebau in einen anderen Ordner. `tests/unit/cityGround.test.ts` prüft Haufen, Gruben, Türschwellen und Stelen an den Teilstücken; mit `WORLD=<Ordner>` sieht es sich einen Probebau an, mit `LIST=1` nennt es die schlechtesten Stellen.

**Ebenen der Stadt.** Jede Art von Ding im Bild ist eine Ebene:

| Ebene | Dateien in `view/city` | Inhalt |
| --- | --- | --- |
| Himmel | `Sky*` | Wolken, Mond, Wetterleuchten, Regen, Suchlichter, Luftschiff, die übrige Stadt und Wälder in der Ferne; `SkyTraffic.ts` lässt Schwebeautos und Drohnen über den Straßen fliegen, um das Mahnmal herum, und setzt die roten Lampen auf die Türme; ihre Formen stehen in `SkyDrones.ts`: Schwebeauto, Paketdrohne, eine kleine Drohne mit Kamera und eine mit Leuchtbanner |
| Boden | `Streets*` | Fahrbahn, Gehweg, Rasen, Wasser, Pfützen, leuchtende Bordsteine und Zebrastreifen; `StreetsSteps.ts` merkt sich die letzten acht Schritte, auf die der Boden von Pariser und Potsdamer Platz mit Ringen aus Licht antwortet |
| Häuser | `Buildings*` | Häuser mit Dachform, am Horizont einfache Blöcke; `BuildingsMirror.ts` zeigt ab HIGH die echte Umgebung im Glas, siehe „Fenster“ |
| Schilder | `Signs*` | Leuchtschriften, Ausleger, Hologramme |
| Lichtwände | `Media*` | Wände aus Lampen mit laufendem Programm, Laufbänder um Türme |
| Stadtmöbel | `Props*` | Bäume, Laternen, Bänke, Ampeln, Automaten, Baustellen, aus der Nähe genauer; `PropsYards.ts` hängt farbige Lampen in Höfe, in denen die Vermessung keine Laterne und kein Laden ein Schild hat |
| Wahrzeichen | `Landmarks*` | Brandenburger Tor mit Quadriga, Reichstag, Tafeln an bekannten Orten, Fernsehturm, Siegessäule und Dom; in `LandmarksPlain.ts` Sowjetisches Ehrenmal, Front des Kanzleramts und der alte Ampelturm, in `LandmarksTent.ts` das Zeltdach über dem Hof des Sony Centers, in `LandmarksFestival.ts` das Lichterfest, in `LandmarksReichstagDome*.ts` die Glaskuppel des Reichstags (Maße und was im Weg steht: `src/world/city/dome.ts`), in `LandmarksReichstagHouse.ts` das Haus darunter, in `LandmarksReichstagRoof.ts` das Dach, in `LandmarksReichstagLook.ts` ihr Material (Maße: `src/world/city/parliament.ts`, Aufzug: `terrace.ts`) |
| Verkehr | `Cars*` | schwebende Autos über den echten Straßen, die Spuren berechnet `CarsRoads.ts` aus dem Stadtplan; `CarsTraffic.ts` lässt sie Abstand halten, vor Kurven bremsen und an roten Ampeln warten |
| Schau | `Show*` | Bären-Hologramm am Potsdamer Platz, Drohnen am Reichstag, Laser auf Dächern |
| Feuerwerk | `Fireworks*` | eine Schau hinter dem Tor und ein paar Raketen für einen gewonnenen Straßenkampf |
| Straßenleben | `Life*` | Imbissstände, Tauben, Lieferroboter, ein Fuchs |
| Passanten | `People*` | zeichnet, was `people/crowd.ts` vorgibt |
| Luft | `Air*` | Dunst, Staub, Lichtschächte und das Licht auf den Figuren |

Eine neue Ebene ist eine Klasse mit der Schnittstelle `Layer` aus `shared.ts`, eingetragen in der Liste in `CityView`. `Shared` gibt ihr Renderer, Qualitätsstufe, gemeinsame Uniforms, Spiegel und das Licht am Boden. `add` und `remove` melden jedes Teilstück, `update` jedes Bild mit Zeit, Ort und Kamera (`Frame`), `quality` eine neue Stufe; `hidden` nennt, was nicht in den Spiegel gehört, `dispose` gibt alles zurück. Drei Regeln gelten für alle:

* Alles hängt mit Weltkoordinaten in `shared.world`. Eine `Group` braucht dort `userData.layer = true`, sonst hält `CityView` sie für eine Figur.
* Höhen im Shader kommen aus Attributen, nicht aus `modelMatrix`: Beim Zeichnen wird die ganze Welt so weit gesenkt, dass der Boden unter der Figur bei 0 liegt.
* Neon, Werbung und Schau bleiben mindestens 60 m vom Mahnmal weg. Was man von dort aus sehen könnte, wird mit `1 - uCalm` gedämpft.
* Was blitzt, zuckt oder hetzt, richtet sich nach `uStill` aus `shared.ts`, siehe „Ruhige Darstellung“.

**Mahnmal.** Um das Denkmal für die ermordeten Juden Europas gibt es keine Leuchtschilder, keine Werbung, keinen Verkehr, keine Kämpfe und nur ruhiges Licht; seine Tafel ist eine schlichte dunkle Stele. Die Fläche steht als `MEMORIAL` in `city/format.ts`, Werkzeug, Ebenen und Gegner richten sich danach. `uCalm` ist bis 20 m Abstand 1 und ab 90 m 0. Auf den Karten ist der Ort grau, einen Film gibt es dort nicht. Was in den Straßen lebt, bleibt 60 m entfernt (`QUIET` in `Life.ts`), Passanten gehen dort nur vereinzelt und still vorbei, vom Klang der Stadt bleiben Wind und Regen, das Lichterfest am Tor ist für jemanden am Mahnmal aus, und kein Feuerwerk platzt näher als 250 m. Um das Sowjetische Ehrenmal (`WAR_MEMORIAL` und `WAR_PLAN.quiet` in `city/places.ts`) gelten 70 m: kein Straßenleben, keine lauten Passanten, kein Lichterfest, kein Stern des Feuerwerks, nur Wind und Regen.

**Ruhige Darstellung.** `Sky` liest in jedem Bild die Einstellung „Ruhige Darstellung“ und setzt `uStill` (in `shared.ts`) auf 1 oder 0. Die Ebenen richten sich danach: kein Wetterleuchten, das Lichterfest läuft mit 40 % des Tempos, vom Feuerwerk bleiben wenige langsame goldene Weiden, die Drohnen wechseln ihre Figur nicht, der Bär brüllt nicht, und Passanten fotografieren ohne Blitz. Filme zeigt die Stadt mit dieser Einstellung keine. `uCalm` ist etwas anderes: die Nähe zum Mahnmal.

**Schatten.** Die Schatten der Stadt wirft der Mond in `CityView`, auf den Stufen, die eine Schattenkarte vorsehen. Die Karte folgt der Figur nur in ganzen Punkten ihrer selbst, quer zum Licht; mit jedem anderen Schritt schwimmen die Kanten, und Muster wandern über den Boden, während man geht. Passanten haben zusätzlich einen kleinen Schatten unter jedem Fuß (`PeopleLook.ts`), das Straßenleben dunkle Flecken am Boden (`LifeSprites.ts`). LOW hat keine Schattenkarte; dort ist der weiche Fleck unter einem Stand sein einziger Schatten. Das Bauteam hat das ruhige Mitgehen am 28.12.2026 in einem Lauf am Kaffeestand auf HIGH gesehen. Ein Vergleich vorher und nachher an mehreren Orten fehlt, LOW, MEDIUM und ULTRA sind nicht angesehen.

**Fenster.** Ab HIGH zeigt das Glas der Häuser die echte Umgebung. `Surroundings` in `BuildingsMirror.ts` nimmt sie als Würfel aus sechs kleinen Bildern auf, vier Meter über der Kamera: die Häuser, den Himmel und das Licht auf der Straße. Laternen, Schilder und Lichtwände stehen darin als schlichte Lichtflecke an ihrem Ort, weil die echten weglassen, was hinter der Kamera liegt. Gezeichnet wird höchstens eine Seite in jedem zweiten Bild. Einen neuen Würfel gibt es nach fünf Metern oder vier Sekunden, alter und neuer blenden ineinander. `opposite` misst aus den Grundrissen, wie weit die Häuser gegenüber entfernt sind, damit die Spiegelung zur Breite der Straße passt. LOW und MEDIUM bekommen keinen Würfel.

**Lichterfest und Feuerwerk.** `LandmarksFestival.ts` bespielt das Brandenburger Tor mit sechs Bildern, die ineinander übergehen (`program`). Der Shader rechnet sie aus den Koordinaten des Modells, darum liegen sie genau auf der Architektur. Der Reichstag und die Stufe LOW bekommen die drei Bilder, die nur Licht auf Stein sind. `LandmarksSpill.ts` gibt dem Boden vor dem Tor die Farben des laufenden Bildes. `Fireworks.ts` zeigt etwa alle zwei Minuten eine Schau hinter dem Tor und nach einem gewonnenen Straßenkampf einige Raketen (`celebrate`). Der Grafikchip bewegt alle Sterne aus 24 Zahlen je Rakete (`FireworksLook.ts`). `allowed` hält jeden Knall 250 m vom Mahnmal und jeden Stern 70 m vom Sowjetischen Ehrenmal fern, und ab `uCalm` 0,2 ist der Himmel leer.

**Passanten.** `people/cast.ts` nennt die dreiundzwanzig Leute der Stadt, ihre 34 Knochen und ihre achtzehn Bewegungen mit Dauer und Weg. Modelle und Bewegungen liegen in `public/assets/people` und stammen aus der Microsoft Rocketbox Avatar Library (MIT-Lizenz); `tools/people` hat sie umgewandelt, Quelle, Änderungen und Bauschritte stehen in `tools/people/README.md`. `people/crowd.ts` bestimmt, wer um den Spieler herum unterwegs ist und was er tut. Es kennt kein Bild, darum lässt sich eine Stunde davon in einer Sekunde prüfen. `people/routes.ts` rechnet für jedes Quadrat von 25 m einmal aus, wo man gehen kann, und schlägt danach nur noch nach. Die Ebene `People*` zeichnet alle, die gleich aussehen, mit einem Netz und lässt den Grafikchip sie bewegen: `PeopleBake.ts` legt die Bewegungen als Tabelle ab, `PeopleLook.ts` enthält Körper, Schatten am Boden und Schirm. Je Stufe sind es höchstens 12, 24, 44 oder 60 Leute. Wer kommt oder geht, wird über ein Punktraster ein- und ausgeblendet (`thin` in `PeopleLook.ts`). `crowd.ts` hält die Zahl `there` bei allen, die ganz da sind, genau auf 1; solange sie darunter schwankte, zeigten alle Passanten helle Einzelpunkte. Ein Bauteam hat das am 28.12.2026 auf HIGH und LOW nachgemessen, nicht bei Pixelverhältnis 1,25 und nicht an der eigenen Figur oder einem Gegner; ein Unit-Test dafür fehlt. `CityView.stage` hält einen Platz für Kampf oder Film frei; mit `cheer` kommen Zuschauer und stellen sich im Halbkreis hinter die beiden.

**Stände und Straßenleben.** `city/stalls.ts` nennt acht Imbissstände mit Ort, Blickrichtung und Art (Currywurst, Döner, Kaffee): am Pariser Platz, Unter den Linden, am Reichstag, am Potsdamer Platz und im Hof des Sony Centers. `LifeStalls.ts` zeichnet sie, `LifeArt.ts` ihre Schriften. Ihr Licht schreibt `Life` in dasselbe Bodenlicht wie die Laternen (`GlowMap`), darum liegt es auf dem nassen Pflaster und auf denen, die anstehen. Die Stände sind feste Körper, man geht nicht durch sie hindurch: `stallSolids` in `city/places.ts` macht nach den Maßen in `STALL_PLAN` den Wagen mit seiner Theke, die Leuchtschrift darüber, die Deichsel, die Tafel auf dem Gehweg und die beiden Stehtische mit ihrem Mast zu Hindernissen, und `placesIn` gibt sie jedem Teilstück mit, das sie berühren. Das Vordach gehört nicht dazu, darunter steht man an der Theke. Deichsel und Tafel stehen außerdem als niedrige Hindernisse im Teilstück (`low`), damit auch ein Kampf Abstand hält. `people/routes.ts` hält Passanten davon fern. `tests/unit/cityStalls.test.ts` läuft von allen Seiten gegen jeden Stand und sieht nach, ob Platz für Kämpfe, Ankunft, Kartensprünge und Filme bleibt. Im laufenden Spiel ist das Bauteam am 28.12.2026 in drei der acht Stände hineingelaufen; nicht angesehen sind die Kamera um einen Stand, ein Straßenkampf direkt daneben sowie LOW und MEDIUM. Zum Bild der Stadt passen die Stände als Wagen aus dunklen Platten mit Neonröhre und leuchtendem Vordach in der Farbe ihrer Art; hinter der Theke steht ein Verkäufer aus Licht im Kegel eines Projektors. `LifePigeons.ts`, `LifeRobots.ts` und `LifeFox.ts` enthalten jeweils das Verhalten ohne Bild (`Flocks`, `Robots`, `Fox`) und das Netz dazu: Tauben fliegen als Schwarm auf, wenn jemand zu nahe kommt, Lieferroboter rollen über den Gehweg und halten vor dem Spieler, der Fuchs zeigt sich im Park.

**Klang der Stadt.** `WorldSession` legt eine `CitySound` an und gibt ihr den Boden, die Passanten (`view.people.crowd.people`) und die Autos (`view.cars.traffic`). Wie Boden und Bild bekommt sie jedes Teilstück gemeldet, dazu in jedem Bild Ort und Blickrichtung (`update`). Zehnmal in der Sekunde fragt sie `Surroundings`, was dort zu hören ist: Aus den Daten der Teilstücke, den Ständen, den Bahnhöfen und den Passanten ergibt sich, wie laut Neon, Lichtwände, Wasser, Straße, Stand und Menge sind und von welcher Seite sie kommen. `Surroundings` macht selbst keinen Ton, darum kann ein Test durch Berlin gehen und fragen. Darunter liegen Wind, Regen und ferner Verkehr. Ein Auto, das vorbeifährt, ist neben dem Hörer am lautesten und wechselt dabei die Seite; vom nächsten Passanten hört man die Schritte. Mehr als vierzehn Stimmen spielt sie nie zugleich. `Fireworks.onBurst` meldet jeden Knall mit Entfernung und Größe; zu hören ist er später als zu sehen (`burst`). Im Straßenkampf lässt `StreetFightScreen` das Publikum murmeln und rufen (`cheer`). Ruft niemand mehr `update`, etwa bei offener Karte, verklingt alles von selbst. Die sechzehn Klänge sind Rezepte in `game/audio/city.ts` und liegen wie die anderen als MP3 bereit. Auf der Testfläche bleibt `CitySound` stumm, weil dort kein Teilstück Stadtdaten hat; `WorldScreen` schaltet stattdessen den Klang des Platzes ein.

**Karten.** `plan/Atlas.ts` macht aus dem Stadtplan einmal Umrisse, mit denen beide Karten malen. Die kleine zeigt 120 m nach jeder Seite und dreht sich mit dem Blick. Sie verschiebt nur ein fertig gemaltes Bild und läuft im Takt der Welt (`onFrame`). Die große (Taste M) liegt als Dialog darüber: Norden oben, Maßstab, Legende, bekannte Orte als Knöpfe. Solange sie offen ist, steht die Welt still (`hold`). Beide zeigen die Gegner mit ihrem Gesicht, das `faces.ts` aus dem Porträt schneidet, besiegte dunkel mit grünem Haken. Fehlt der Stadtplan, bleibt die Stadt begehbar, nur ohne Karten und Verkehr.

**Gegner.** `rivalList.ts` sagt, wo jede der fünfzehn Figuren steht, wie stark sie ist und warum sie dort ist. `Rivals` lädt eine Figur, sobald der Spieler auf 60 m heran ist, und gibt sie ab 80 m wieder frei. Höchstens drei sind gleichzeitig da, in LOW zwei. Wer den Spieler nah vor sich hat, dreht sich zu ihm.

**Straßenkampf.** Ein normaler Kampf mit der eigenen Figur, also der selbst gebauten oder einem fertigen Helden, eine Runde ohne Zeitlimit. `findSpot` sucht dafür im Umkreis von sechs Metern um die Mitte zwischen beiden den besten freien Platz auf gleichmäßigem, höchstens leicht geneigtem Boden, frei auch zur Kamera hin; am liebsten so, dass der nächste bekannte Ort hinter dem Kampf liegt. Statt einer Arena bekommt `FightSession` einen `FightHost` (in `rendering/FightView.ts`). Der Kampf rechnet weiter um seinen eigenen Ursprung mit dem Boden auf Höhe 0. Nur während ein Bild gezeichnet wird, hängt seine Szene gedreht und geneigt an ihrem Platz in der Welt, danach kommt sie wieder heraus. Licht, Luft und Spiegel sind die der Stadt; Regeln, Kleidung und Effekte merken davon nichts. Shader, die `viewMatrix` direkt benutzen, und die gezeichneten Augen stellt die Funktion `own` in `StreetFight.ts` an die richtige Stelle; mit `characters/own.ts` hat sie nichts zu tun. Steht eine Wand oder ein Baum im Weg, rückt die Kamera näher und sieht weiter. Zu Beginn meldet `openStreetFight` der Stadt eine Bühne (`view.stage` mit `cheer`): Passanten räumen den Platz und stellen sich als Publikum auf, `CitySound.cheer` lässt es murmeln und rufen. Nach einem Sieg ruft `StreetFightScreen` `view.celebrate`, und das Feuerwerk antwortet. Danach stehen beide in der Stadt, wo der Kampf sie gelassen hat.

**Filme in der Stadt.** `openCityFilm` spielt ein Drehbuch im Format der Story auf dem Pflaster und hängt wie der Kampf nur beim Zeichnen in der Welt. Steht eine Wand im Weg, rückt die Kamera näher und nimmt einen weiteren Winkel. `scenes.ts` nennt alle: Ankunft, für jede Figur die erste Begegnung und den Ausgang nach Sieg und Niederlage, vier bekannte Orte und ein Finale, wenn alle fünfzehn besiegt sind. Ankunft, Begegnungen und Finale gibt es je einmal, das merkt sich `store/scenes.ts` auf dem Gerät. `CityFilmView` zeigt einen Film und ruft am Ende genau einmal `onDone`, auch nach dem Überspringen, bei einem Fehler und auf Geräten ohne Szenen.

**Zugang über die Story.** Die Regel steht in `game/modes/berlinGate.ts`: `storyDone` heißt, alle zehn Kapitel sind erledigt, und `berlinOpen` lässt außerdem die Testfläche `#/berlin/test` und Admins durch. Der Loader der Route `/berlin/:place?` in `app/router.tsx` wendet sie an und ersetzt die Adresse sonst durch `#/story?berlin`, sodass „Zurück“ im Browser nicht wieder vor der Sperre landet. Die Kapitelliste (`screens/StoryScreen.tsx`) zeigt bei `?berlin` einen Hinweis; wer noch keine Figur hat, kommt zuerst in den Editor, und der reicht `?berlin` weiter. Für Admins fragt die Sperre `maybeAdmin` aus `app/admin.ts`, also nicht den Server. Das Hauptmenü (`screens/MainMenu.tsx`) entscheidet nur nach dem gespeicherten Fortschritt, nie nach dem Admin: Ist die Story fertig, führt „Story Mode“ nach `/berlin`, und in der Fußzeile steht neben „Feedback“ der Link „Kapitel der Story“. Nach der Schlussszene des zehnten Kapitels, als Film wie als Text, und in der fertigen Kapitelliste steht der Knopf „Nach Berlin“. Ein Sieg, der wegen eines Cheats nicht zählt, öffnet nichts. Die Ankunft in der Stadt ist der vorhandene Film beim ersten Besuch. Im Admin-Feld der Welt (`components/world-cheats/WorldCheats.tsx`) setzen „Story abschließen“ und „Story zurücksetzen“ den Fortschritt auf zehn und auf null; das Zurücksetzen nimmt auch die Ankunft zurück, damit ihr Film wieder läuft.

**Ladefilm.** Solange die Stadt lädt, zeigt `WorldScreen` statt der Wartekarte `components/world/LoadingFilm.tsx`: drei Standbilder aus dem eigenen Spiel (`assets/ui/berlin_*.webp`) zwischen den Balken der Filme, zu jedem eine Zeile des Erzählers, dazu zwei Schritte (`STEPS`), die `WorldScreen` meldet, wenn sie wirklich erledigt sind: erst Grafik und Bauplan, dann Stadt und Figur. Abgehakt wird nur der erste; der zweite bleibt der laufende, bis der Film geht. Bewegung und Überblendung macht der Browser allein mit CSS (`loading.css`), geholt werden nur das laufende und das nächste Bild, und jeder Besuch beginnt mit einem anderen. Der Film bleibt mindestens `LEAST` (zwei Sekunden): `WorldScreen` wartet nach dem Öffnen der Welt den Rest dieser Zeit ab, länger hält er eine fertige Stadt nicht zurück. Beim ersten Besuch bleibt er stehen, bis der Film der Ankunft rollt; liegt die Frage „Wer bist du?“ darüber, sind Zeile und Titel ausgeblendet. Mit „Ruhiger Darstellung“ und bei reduzierter Bewegung des Systems stehen die Bilder still. Eigene Tasten hat der Film nicht, Escape und Zurück führen wie bisher ins Menü. Am Controller verlässt nur B einen Bildschirm, dessen einziges Bedienelement der Zurück-Pfeil ist (`app/menuNav.ts`). Die Testfläche `#/berlin/test` behält die alte Wartekarte und wartet nicht.

**Ein Renderer.** Die Welt leiht sich den gemeinsamen `GameRenderer` mit `lend()` und gibt ihn beim Verlassen zurück. Vor `start()` zeichnet sie nichts, und zwischen `pause()` und `resume()` gehört das Bild dem Kampf oder dem Film.
