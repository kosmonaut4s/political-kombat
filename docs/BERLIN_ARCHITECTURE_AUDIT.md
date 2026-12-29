# Berlin Online World: Architektur-Audit (Phase 0)

Stand: 28.12.2026. Untersucht wurde Version 0.7.9, Commit `4228319`. An Spielfunktionen wurde für dieses Audit nichts geändert.

## Wie dieses Dokument zu lesen ist

Jede wichtige Aussage hat eine dieser Quellen:

- **gemessen**: auf dem Entwickler-PC wirklich ausgeführt, Ergebnis steht in Abschnitt 2.
- **gelesen**: aus dem Code abgeleitet, mit Datei und Zeile.
- **berechnet**: aus Größen und Zählungen hochgerechnet, nicht gemessen.
- **offen**: nicht geklärt.

Ohne Kennzeichnung gilt „gelesen". 227 Einzelbefunde wurden erhoben, die 213 wichtigeren gegen den Code gegengeprüft: 183 bestätigt, 29 im Detail korrigiert (hier schon eingearbeitet), 1 nicht prüfbar. Danach haben drei weitere Prüfungen dieses Dokument mit Code und Auftrag verglichen.

Das Repository ist öffentlich. Für den Online-Server gibt es einen getrennten Bericht an den Betreiber.

---

## 1. Aktuelle Architektur

### 1.1 Überblick

```
Browser
  React 19 (Menüs, HUD-Hülle)          src/screens, src/components, src/app
     │  startet und beendet Ansichten
  Zustand-Stores + localStorage        src/store, src/services
     │  FightConfig
  FightSession  ── step(state, masks)  src/game/core, src/game/combat   (rein, 60 Hz)
     │                 ▲
     │                 └ Rollback      src/game/net
  FightView / Theatre / PreviewView    src/game/rendering, src/game/cinematic
     │
  GameRenderer (1 Haupt-Canvas, WebGL2)  src/game/rendering, src/app/stage.ts

Server (Fly.io, 1 Maschine)            server/src
  WebSocket-Relay für private Kämpfe
  HTTP für Feedback, Statistik, Admin  → eine JSON-Datei auf einem Volume

Hosting des Spiels: GitHub Pages, jeder Push auf main geht live
```

### 1.2 Die 13 untersuchten Bereiche

| # | Bereich | Befund |
|---|---|---|
| 1 | Struktur, Abhängigkeiten | Vite 8, TypeScript 6, React 19, React Router 8 (Hash-Routen), Zustand 5, Tailwind 4, Three.js 0.188. 1.040 Dateien, rund 49.000 Codezeilen. Keine Physik-Bibliothek, kein React Three Fiber. |
| 2 | Three.js, WebGL | Ein `GameRenderer` mit eigener Nachbearbeitung (HDR, MSAA, Bloom, Grading) und vier Qualitätsstufen plus AUTO. WebGL2, kein WebGPU. |
| 3 | TypeScript-Architektur | `src/game` importiert weder React noch Screens. Einziger Store-Zugriff: `roster.ts` liest den Avatar-Store. Dazu kommen kleine Helfer aus `src/services` und `src/i18n.ts`. Der Kampfkern hat gar keine externen Importe. **Seit dem Audit:** `roster.ts` liest auch den Kampfstil, `characters/styles.ts` die Einstellungen und `core/cheats.ts` den Speicher der Admin-Cheats. |
| 4 | React-UI | 16 Routen und eine Auffang-Route, 7 Menüpunkte, Deutsch und Englisch. React ist fast vollständig aus der Bildschleife heraus. **Seit dem Audit:** Mit `/berlin` sind es 17 Routen, die Menüpunkte bleiben 7: nach zehn Kapiteln der Story führt „Story Mode“ nach Berlin. |
| 5 | Fighting Engine | Deterministische Simulation, 2 Figuren auf einer Linie, 60 Hz, 13-Bit-Eingabemasken. |
| 6 | Figuren, GLB | 15 Roster-Figuren (33.000 bis 38.000 Dreiecke, aus der Nähe bis zu 14.432 je Hand zusätzlich, 4 LOD-Stufen für den Körper) und ein Avatar-Editor mit 16.200 Kombinationen (CC0-Material). |
| 7 | Animation, Kollision, Physik | Eigene Posen-Pipeline mit IK. 57 Mocap-Clips. Kollision nur zwischen Kämpfern, keine mit der Umgebung. |
| 8 | Kamera, Steuerung | Kampf- und Filmkamera. Eingabe nur digital. Kein Maus-Umsehen, kein Pointer Lock. |
| 9 | Backend, API | Ein Node-Prozess: Relay plus 14 HTTP-Routen für Feedback, Statistik und Admin. |
| 10 | Datenbank, Speicher | Keine Datenbank. Server: eine JSON-Datei. Client: `localStorage`. |
| 11 | Hosting, Build, Deploy | GitHub Actions baut, prüft und veröffentlicht auf GitHub Pages. Der Server wird von Hand auf Fly.io ausgeliefert. |
| 12 | Multiplayer | Private 1-gegen-1-Räume mit Code und Rollback-Netcode. Keine Konten, keine Welt, kein Wiederverbinden. |
| 13 | Performance | Auf dem Entwickler-PC weit über dem Bedarf (Abschnitt 2.3). Auf Handys und schwächeren PCs nicht gemessen. |

---

## 2. Technischer Zustand (gemessen)

### 2.1 Prüfungen

| Prüfung | Ergebnis |
|---|---|
| ESLint | ohne Meldung |
| TypeScript und Build | erfolgreich |
| Unit-Tests | 745 von 746 bestanden |
| Server-Tests | 54 von 54 bestanden |
| Bewegungsprüfung (`check:motion`) | alle Figuren innerhalb der Grenzen |
| Browser-Tests lokal, mit laufendem Relay | 35 von 40 bestanden |
| Browser-Tests in GitHub Actions | 18 bestanden, 22 fehlgeschlagen, auf `main` seit mindestens sechs Läufen rot |

Der eine fehlgeschlagene Unit-Test (`sounds.test.ts`) ist ein Fehlalarm: Windows checkt die Dateien mit CRLF aus, der Test vergleicht eine Prüfsumme über Quelltext. Mit LF stimmt sie. In GitHub Actions besteht er.

Ein zweites Windows-Problem war bei diesem Lauf umgangen: `story.test.ts` und `cinematic.test.ts` schreiben am Ende nach `/dev/null`. Ohne die Umgebungsvariablen `STORY_NOTES` und `SLIDES` meldet Windows beide Dateien als fehlgeschlagen, obwohl alle 103 Tests darin bestehen (nachgeprüft).

### 2.2 Warum die Browser-Tests rot sind

- **Hauptursache:** Seit der Feedback-Funktion ruft das Spiel beim Start einen Server auf `localhost:8080` auf. In GitHub Actions läuft dort keiner. Der Verbindungsfehler landet in der Browser-Konsole, und die Tests werten jede Fehlermeldung dort als Fehlschlag (`tests/e2e/helpers.ts:18`).
- **Veralteter Test:** `fight.spec.ts` sucht im Hauptmenü `.agenda-row`, die Klasse heißt dort inzwischen `.menu-row`.
- **Echter Darstellungsfehler:** Bei 640×300 liegt „Wagenknecht" in der Figurenauswahl unter „Gysi" (`mobile.spec.ts:50`).
- Ein Test scheitert lokal sehr wahrscheinlich nur an der deutschen Tastatur. Zwei weitere bestehen, wenn sie allein laufen.

Folge: Die Browser-Tests schützen derzeit nichts. Weil das Deployment nicht von ihnen abhängt (`deploy.yml:72-76`), gehen auch kaputte Stände live. Vor dem Umbau muss dieses Netz wieder halten.

### 2.3 Bildrate auf echter Grafikkarte

Gemessen mit RTX 5070 Ti und Ryzen 7 7800X3D bei 1920×1080 in Headless-Chrome, ohne Bildbegrenzung, mit reduzierter Bewegung und ohne Ton:

| Ort | Stufe | Bilder/s | Anmerkung |
|---|---|---|---|
| Brandenburger Tor | ULTRA | 492 | 2 ms im Median, 6 ms im 99. Perzentil, 352.000 Dreiecke |
| Brandenburger Tor | HIGH | 525 | |
| Brandenburger Tor | LOW | 1.236 | bei 60 % Auflösung |
| Regierungsviertel | ULTRA | 582 | |

Das ist ein sehr schneller PC. Die Zahlen zeigen, dass der Renderer Reserven hat. Sie sagen nichts über einen normalen Gaming-PC, ein Handy oder eine ganze Stadt.

### 2.4 Auslieferung

- `dist` hat 58 MB in 260 Dateien. Der Service Worker lädt 74 Dateien (5,8 MB) vorab.
- Beim Start laden rund 480 KB (gzip): eigener Code 187 KB, Three.js 172 KB, React 100 KB, CSS 20 KB. Three.js lädt entgegen der Dokumentation schon beim Start, weil `MenuHud.tsx` es statisch importiert.
- Das Asset-Budget der Tests ist fast ausgeschöpft: 39,08 von 40 MB. Stadtdaten brauchen einen eigenen Ort und ein eigenes Budget.

---

## 3. Bestandsaufnahme

### 3.1 Bereits vorhanden und funktionsfähig

- Kampfspiel mit 15 Figuren, 6 Arenen und den Modi Versus, Duell, Arcade, Survival, Turnier, Story, Training und Online.
- Private Online-Räume mit Einladungscode und Rollback-Netcode.
- Story-Avatar-Editor mit geprüftem, kompaktem Datenformat.
- Renderer, Nachbearbeitung, Qualitätsstufen, automatische Auflösungsanpassung.
- 15 Geh- und 3 Lauf-Zyklen, deren Schritte zur zurückgelegten Strecke passen, plus Fußaufsetzen per IK.
- Figuren, die frei auf einer Ebene laufen und sich ausweichen (`Performer.ts`), im Hauptmenü mit bis zu 15 Figuren.
- Ein echter Kampf innerhalb einer anderen 3D-Szene (`Bout.ts`).
- Bausteine für die Stadt: Laternen, Bäume, Limousine, Fassadentexturen, Instanzierung, Himmel, Speicherfreigabe (`kit.ts`, `kitCity.ts`).
- Installierbare App mit Offline-Modus (ohne die Modelle des Story-Avatars, die kein Cache-Muster erfasst), Feedback, Admin-Seite, Ansagen, Sound.

### 3.2 Teilweise vorhanden

| System | Was da ist | Was fehlt |
|---|---|---|
| Freie Bewegung | `Performer` folgt Wegpunkten | Steuerung durch Spieler, Rennen, Springen, Höhe, Kollision |
| Berlin | Tor, Reichstagsfront, Kanzleramt als Kulissen | begehbare Gebäude, richtige Maße, Straßen, alles andere |
| Kampfstart von außen | `beginOnline()` zeigt das Muster | Ergebnis-Typ, Rückkehrziel, Aufgabe als Ergebnis |
| Avatare | Editor, Prüffunktion | nur einer je Browser, nicht online zeigbar, keine LOD-Stufen |
| Server-Prüfung von Kämpfen | Simulation läuft unverändert in Node | Bündelung für den Server, Eingabe-Protokoll, Replay-Funktion |
| Fernsteuerung | Schalter `onlineEnabled` | wirkt nur auf den Menüknopf, nicht auf Server und Route |
| LOD | nur für Figuren | Gebäude, Bäume, Requisiten, Animationsaufwand |

### 3.3 Noch nicht vorhanden

- World Engine: Chunks, Streaming, Bodenabfrage, Umgebungskollision, Interaktion.
- Geodaten, Projektion, Straßen, Gelände, Gewässer.
- Third- und First-Person-Kamera, Maus-Umsehen, analoge Eingabe.
- Konten, Anmeldung, Profile, Sitzungen.
- Datenbank, Migrationen, geprüfte Sicherung.
- Weltserver: Takt, Positionsprüfung, Sichtbarkeitsbereiche, Shards, Wiederverbindung.
- Mission Builder, Wallet, Ledger, Treuhand, Inventar, Marktplatz.
- Fortschritt, Reputation, Emotes, Ausrüstung.
- Moderation, Melden, Blockieren, Sperren.
- Bewegungsclips für die freie Welt: Sprung, Seitwärtsgehen, Drehen, Treppen, Sitzen, Fahrzeuge. (Der Kampf hat einen prozeduralen Sprung und einen Ausweichschritt.)
- NPC-Navigation, Tageszeit, Verkehr.
- Test- oder Vorschau-Umgebung. Das CHANGELOG nennt `/preview/`, der Workflow enthält sie nicht, die Adresse liefert 404.

### 3.4 Technisch problematisch

| Problem | Beleg | Bedeutung für die Welt |
|---|---|---|
| Sieger wird immer als Seite 0 gewertet | `FightScreen.tsx:100` | Bei PvP bekäme die falsche Person den Sieg. Heute folgenlos. |
| Combo-Zähler im HUD liest die getroffene statt der angreifenden Figur | `HudController.ts:92-101` | Gespeicherte Combo-Rekorde sind unzuverlässig. |
| Boden fest auf y = 0 | `Body.ts:285-288`, `legs.ts:148-164` | Auf Gelände verlieren Figuren den Bodenkontakt. |
| Callbacks des Renderers haben je nur einen Platz | `GameRenderer.ts:20-23` | Welt → Kampf → Welt braucht eine geregelte Übergabe. |
| Kamera 0,08 bis 420 m | `FightCamera.ts:22` | Ferne Fassaden würden flimmern. Die Welt braucht eine eigene Kamera. |
| `MenuHud` öffnet einen zweiten WebGL-Kontext | `MenuHud.tsx:75-78` | Muss vor der Welt sicher beendet sein. |
| Jede Datei in `public/assets` wird beim Build gehasht und im Startpaket gelistet | `vite.config.ts:20-30,85` | Tausende Stadt-Chunks würden den Start aufblähen. |
| Runtime-Cache mit 220 Plätzen, bis zu 166 davon durch heutige Dateien belegt | `vite.config.ts:119-125` | Chunks dort würden Kampfdaten verdrängen. |
| Ein Zurück-Platz, Pfeiltasten in Textfeldern verschieben den Fokus | `menuNav.ts:5-10,68-75` | Anmeldung, Chat und Mission Builder wären schlecht bedienbar. |
| Server speichert alles in einer einzigen JSON-Datei | `server/src/feedback.js` | Für Konten und Geld ungeeignet. |
| Relay vergleicht die Spielversionen nicht | `server/src/rooms.js:27-29` | Alte und neue Version können auseinanderlaufen. |
| Server-Tests laufen nicht in GitHub Actions | `deploy.yml:16-47` | Serverfehler fallen erst live auf. |

### 3.5 Muss erhalten bleiben

- **`src/game/combat/`** vollständig: Reihenfolge in `step()`, Tastenbits, Felder von `MatchState` und `FighterState`, Konstanten, Grundangriffe, abgeleitete Werte, Rng- und KI-Reihenfolge. Rollback, Online-Kämpfe und Balance-Tests hängen daran.
- **`PoseRig` als einzige Stelle, die Knochen schreibt.** Davon leben Kampfqualität und Bewegungsprüfung.
- **`GameRenderer` als einziger Haupt-Renderer** und die Trennung von React und Bildschleife.
- **Feste Zahl an Lichtern** im laufenden Spiel, sonst werden alle Materialien neu übersetzt.
- **Bestehende Räume, Einladungslinks und Protokoll 2.**
- **Asset-Register mit Lizenzpflicht je Datei** und die Prüfung gegen verbotene Gesten. Beides muss auch für neue Inhalte gelten.
- **Alle heutigen Modi, Speicherstände und Menüpunkte.**

### 3.6 Kann verbessert werden

- Browser-Tests reparieren und zum Tor für das Deployment machen.
- Import-Regeln in ESLint, damit die saubere Schichtung nicht nur auf Gewohnheit beruht.
- Eine kleine Übergabe-Regel für das Canvas (übernehmen, abgeben, anhalten, fortsetzen).
- Avatar-Modelle: zusammengefasste Meshes und LOD-Stufen. Heute kosten sie rund 27.500 bis 46.000 Dreiecke und 8 bis 9 Zeichenaufrufe.
- Gestaffelter Animationsaufwand nach Entfernung.
- Veraltete Dokumente (Abschnitt 8).

### 3.7 Sollte ersetzt werden

| Teil | Ersatz | Begründung |
|---|---|---|
| JSON-Datei als Speicher, **für alle neuen Daten** | richtige Datenbank | Keine Transaktionen, keine Historie. Für das Feedback darf sie nach kleinen Korrekturen bleiben. |
| Admin-Anmeldung als Vorlage für Konten | eigenes Kontensystem | Für einen einzelnen Betreiber gedacht, kennt keine Benutzer. |
| Reichstag und Kanzleramt als Weltgebäude | neue Rundum-Modelle auf echtem Grundriss | Heutige Fassaden haben etwa 73 % der Breite beziehungsweise 70 % der Höhe und keine Rückseite. Als Kampfarenen bleiben sie. |
| Digitale Eingabe, **nur für die Welt** | eigene Eingabeklasse | Freie Bewegung braucht analoge Werte und Maus. Der Kampf behält seine. |
| Asset-Tabelle im Startpaket, **nur für Stadtdaten** | eigenes Manifest, zur Laufzeit geladen | siehe 3.4 |

Nichts davon verlangt, eine bestehende Funktion zu entfernen.

---

## 4. Entscheidung: Können Backend und Infrastruktur weiterverwendet werden?

| Teil | Urteil |
|---|---|
| Relay für Kämpfe (`rooms.js`, `validate.js`) | **Ja, behalten und später erweitern.** Private Räume mit Protokoll 2 bleiben unverändert. Duelle zwischen Spielern der Welt brauchen eine zusätzliche Protokollversion (5.6). |
| Node.js und `ws` als Technik | **Ja**, auch für den Weltserver. |
| Fly.io | **Ja**, aber als zweite, getrennte App. |
| Muster: strenge Nachrichtenprüfung, Ratenbegrenzung, Testaufbau | **Ja**, übernehmen. |
| Derselbe Prozess für Relay und Welt | **Nein.** Ein Fehler träfe beide, und jeder Deploy beendet alle Kämpfe. |
| JSON-Speicher und Admin-Anmeldung | **Nein** für Konten, Inventar und Geld. |
| GitHub Pages für das Spiel | **Ja.** |
| GitHub Pages für Stadt-Chunks | **Zunächst ja**, unter den Bedingungen in 5.5. |
| GitHub Pages für Anmeldung | **Eingeschränkt.** Eigene Sicherheits-Header sind dort nicht möglich. Die API sollte unter einer eigenen Subdomain laufen. |

### Empfohlenes Backend

```
pk.pixelmine.online            GitHub Pages: Spiel und Stadt-Chunks
political-kombat-online        bestehendes Relay, private Räume unverändert
<neue App> Weltserver          Node 22, ws, HTTP-API
   ├ Welt-Takt, Positionsprüfung, Sichtbarkeit
   ├ Konten, Profile, Sitzungen
   ├ Missionen, Treuhand, Ledger, Inventar, Marktplatz
   ├ Nachrechnen von Kämpfen, getrennt vom Welt-Takt
   └ Datenbank, nur über ein Modul erreichbar
```

**Datenbank: PostgreSQL oder SQLite?**

| | SQLite auf dem Volume | PostgreSQL |
|---|---|---|
| Betrieb | ein Prozess, kein zweiter Dienst | zweiter Dienst, Zugangsdaten, Migrationen |
| Transaktionen | einfach, weil nur ein Prozess schreibt | vollständig, auch bei mehreren Prozessen |
| Mehrere Shards | nein | ja |
| Ausfallschutz | eine Maschine, eigene Sicherung nötig | je nach Tarif enthalten |

Gefordert sind mehrere Instanzen **und** eine gemeinsame Wirtschaft. Das bedeutet auf Dauer mehrere schreibende Prozesse, also PostgreSQL. **Empfehlung: PostgreSQL von Anfang an**, sobald Konten entstehen (Phase 4). So entfällt der spätere Umzug eines laufenden Geldsystems. Bis dahin, also in den Phasen 1 bis 3, ist keine Datenbank nötig. SQLite bleibt die günstigere Alternative, falls bewusst nur eine Instanz geplant wird.

Colyseus und uWebSockets.js werden nicht empfohlen: Das erste brächte ein zweites Protokoll neben dem vorhandenen, das zweite lohnt sich erst bei weit höheren Spielerzahlen.

---

## 5. Empfohlene Zielarchitektur

### 5.1 Module

```
src/world/                     neu, ohne React und ohne Zustand
  core/      Koordinaten, Bewegung, Kollision             ← ohne Three.js, läuft auch auf dem Server
  stream/    Chunk-Verwaltung, Manifest, Speicherbudget
  view/      WorldView, Gebäude, Gelände, Schatten        ← Three.js
  actor/     Spieler, andere Spieler, NPCs                ← nutzt FighterView und Animation
  camera/    Third Person, First Person
  input/     Tastatur, Maus, Gamepad (analog)
  net/       Weltverbindung, getrennt von onlineClient
  WorldSession.ts              Gegenstück zu FightSession
src/screens/WorldScreen.tsx    dünne React-Hülle, nachgeladene Route /berlin
tools/world/                   Geodaten → Chunks, einmalig von Hand
world-server/                  neue Server-App
shared/                        Protokoll und Regeln für Client und Server
```

Regel, per ESLint erzwungen: `world/core` und `game/combat` kennen weder Three.js noch React noch Stores.

### 5.2 Bild, Bühne, Kamera

- `WorldView` nutzt denselben `GameRenderer` wie der Kampf, abwechselnd. Kein zweiter Kontext, kein Umbau des Renderers. Die Übergabe wird in `src/app/stage.ts` geregelt.
- **Taktgeber:** eine eigene Schleife nach dem Muster von `FightSession`, mit festem Rechenschritt für die Bewegung und `GameRenderer.tick()` für Auflösung und Qualitätsstufe. `Reel`/`Pace` passt nicht: Es ist laut eigenem Kommentar für Szenen gebaut, die niemand spielt, begrenzt 144-Hz-Bildschirme auf 72 Bilder/s, wechselt unter Last auf 30 und kann die Szene ganz abschalten.
- **Third Person:** Der Abstand richtet sich nach Tempo und Platz und verkürzt sich vor Wänden. Nahgrenze etwa 0,3 m.
- **First Person:** Augenhöhe, eigener Kopf ausgeblendet, Arme und Körper des Avatars als Sichtmodell. Nahgrenze etwa 0,05 bis 0,1 m, dafür ein eigener Durchgang für die Hände oder eine genauere Tiefenberechnung. Das wird in Schritt 1 geprüft. Der Mindestabstand zu Wänden ist größer als die Nahgrenze.
- Keine Boden-Spiegelung in der Stadt, weil sie die Szene doppelt zeichnet.
- WebGL2 bleibt. WebGPU hieße, alle angepassten Materialien neu zu schreiben.

### 5.3 Bewegung und Animation

**Vorgeschlagen war `AnimationMixer`. Empfehlung: für nahe Figuren die vorhandene Pipeline.**

| | Vorhandene Posen-Pipeline | AnimationMixer |
|---|---|---|
| Fußaufsetzen, Körpergrößen | gelöst | müsste neu entstehen |
| Vorhandene 57 Clips | direkt nutzbar | müssten umgewandelt werden |
| Kosten je Figur | höher | niedriger |
| Fremde Animationen | über den Konverter in `tools/motion` | leichter |

Der Mixer ist später sinnvoll für ferne Passanten. Beide dürfen nie dieselbe Figur steuern.

Kosten (berechnet aus einem alten Messwert, Version 0.5.0): rund 7 ms Rechenzeit für 50 voll animierte Figuren auf dem Entwickler-PC. Das ist zu viel. Darum drei Stufen: nah voll, mittel mit weniger Aktualisierungen, fern vereinfacht.

### 5.4 Physik

**Vorgeschlagen war Rapier, falls sinnvoll. Empfehlung: in Phase 1 noch nicht.**

Die Testfläche besteht aus senkrechten Wänden und einem Höhenfeld. Dafür genügt eine kleine eigene Kollision (Kreis gegen Grundriss, Höhe aus dem Gelände). Sie läuft ohne Zusatzpaket auch auf dem Server und kann dort Bewegungen prüfen.

Der erste Berliner Ausschnitt enthält zusätzlich die Spree mit mehreren Brücken. Das bedeutet Handarbeit:

- Brückendecks werden als Bodenhöhe eingetragen, weil ein Geländemodell sie üblicherweise nicht enthält.
- Ufer und Wasser sind gesperrt, Wege unter Brücken zunächst auch.
- Durchgänge wie am Brandenburger Tor brauchen eigene Kollisionsflächen, weil ein Grundriss sie nicht zeigt.

Rapier würde diese fehlenden Daten nicht ersetzen. Es kommt, sobald Fahrzeuge, bewegliche Gegenstände oder übereinanderliegende begehbare Ebenen anstehen (Unterführungen, U-Bahn, Dächer). Es kostet etwa 2 MB zusätzlichen Download (Angabe aus `ARCHITECTURE.md`) und würde nur in der Welt geladen. Die Kollision liegt hinter einer Schnittstelle, damit der Wechsel klein bleibt.

### 5.5 Berlin

**Datenquelle.** OpenStreetMap ist möglich. Die amtlichen Berliner Daten passen aber besser:

| Ebene | Quelle | Lizenz |
|---|---|---|
| Gebäude mit Höhe und Dachform | LoD2 Berlin | dl-de/zero-2-0 |
| Gelände | DGM1 | dl-de/zero-2-0 |
| Straßennetz, Kreuzungen, Lage der Brücken | Detailnetz Berlin | dl-de/zero-2-0 |
| Fahrbahnen, Gehwege, Bordsteine | Straßenbefahrung 2014 | dl-de/zero-2-0 |
| Bezirke, Ortsteile | ALKIS | dl-de/zero-2-0 |
| Straßenbäume | Baumkataster | dl-de/zero-2-0 |
| Höhe der Brückendecks | von Hand | eigene Daten |
| Sehenswürdigkeiten (Name, Lage, eigenes Modell) | eigene Liste | eigene Daten |
| Gewässer | offen | offen |

- dl-de/zero-2-0 stellt keine Bedingungen. Eine Nennung ist freiwillig und wird trotzdem empfohlen.
- OpenStreetMap (ODbL) verlangt die Nennung **und** dass abgeleitete Datenbanken wieder offen angeboten werden. Falls es später nötig wird, dann nur in getrennten Dateien.
- Bei OpenStreetMap fehlen in der Innenstadt bei den meisten Gebäuden Höhenangaben.
- Schwachpunkt der amtlichen Daten: Die Straßenbefahrung ist über zehn Jahre alt. Umgebaute Straßen müssen nachgearbeitet werden.

**Koordinaten.** Alle amtlichen Ebenen liegen in EPSG:25833 vor, eine Umrechnung entfällt.

- Ursprung: E 390000, N 5820000. `x = E − 390000`, `z = −(N − 5820000)`, `y = Höhe − feste Konstante`. 1 Einheit = 1 Meter.
- Punkte werden je Chunk lokal gespeichert, der Versatz steht in der Matrix. So bleibt die Genauigkeit in der ganzen Stadt ausreichend.

| Ort | x | z |
|---|---|---|
| Brandenburger Tor | −82 | 301 |
| Reichstag | −185 | 34 |
| Bundeskanzleramt | −654 | −148 |
| Potsdamer Platz (Bahnhof) | −171 | 1063 |
| Alexanderplatz | 2370 | −280 |
| Kottbusser Tor | 2636 | 2285 |

(auf etwa 30 m genau, zweimal unabhängig nachgerechnet)

**Fläche.** Chunks von 250 × 250 m, passend zu den 1-km-Kacheln der Quelldaten.

- **Erster Ausschnitt:** x −1000 bis 500, z −500 bis 1250. Das sind 42 Chunks und 2,6 km² mit Tor, Reichstag, Kanzleramt und Potsdamer Platz.
- **Kernfläche danach:** x −1000 bis 3000, z −1000 bis 3000. Das sind 256 Chunks und 16 km² mit allen sechs Orten, gedeckt von genau 16 Gebäudekacheln.
- Alexanderplatz und Kreuzberg liegen 2,5 bis 4 km vom Regierungsviertel entfernt. Zu Fuß ist das zu weit, dort braucht es Schnellreise oder Verkehr.

Geschätzte Datenmenge der Kernfläche: 8 bis 20 MB (berechnet, unsicher). Vor der Festlegung des Formats wird ein echter dichter Chunk gebaut und gemessen.

**Aufbereitung.** Ein Skript in `tools/world/` lädt die Quelldaten in einen nicht versionierten Ordner, schneidet sie in Chunks und schreibt ein Manifest mit Quelle, Datum und Lizenz. Versioniert werden nur die fertigen Chunks.

**Auslieferung.** Jeder Push ersetzt die ganze Seite auf GitHub Pages. Wer gerade spielt, hätte danach ein altes Manifest. Darum:

- Dateinamen enthalten einen Inhalts-Hash.
- Die Dateien der vorigen Version bleiben mindestens eine Veröffentlichung lang liegen.
- Fehlt ein Chunk, lädt der Client das Manifest neu.
- Eigener Cache mit eigener Obergrenze. Lizenz- und Größenprüfung werden auf diesen Pfad ausgeweitet.

### 5.6 Kampf und Welt

1. Die Welt ruft `beginWorld(fight, encounter, returnTo)` auf, gebaut nach dem Muster von `beginOnline()`.
2. Die Welt hält ihre Bildschleife an und gibt Canvas, Eingabe und Ton ab. Ihren Grafikspeicher gibt sie frei, so wie es die Menübühne heute vor jedem Kampf tut. Position, Manifest und Chunk-Rohdaten bleiben im Arbeitsspeicher. Ob die Stadt auf schnellen PCs geladen bleiben darf, entscheidet eine Messung.
3. Die Weltverbindung bleibt bestehen, die Figur gilt als „im Kampf".
4. Der vorhandene `FightScreen` läuft unter `/live`, in einer Arena am Ursprung. Ablauf und Darstellung des Kampfes bleiben gleich. Angepasst werden nur Rückkehrziel, Ergebnisknöpfe und die Wertung nach eigener Seite.
5. Am Ende entsteht ein `FightResult { winner, wins, hp, rounds, frames, aborted }`.
6. Der Spieler kehrt an seine Position zurück. Die Welt prüft dabei die Qualitätsstufe neu. Ein Neuladen mitten im Kampf führt ebenfalls zurück in die Welt und zählt als Abbruch.

Der Kampf findet damit in einer Arena statt, nicht mitten auf der Straße. Das ist Absicht: `FightView` ist fest an den Ursprung gebunden. `Bout.ts` zeigt, dass Straßenkämpfe später möglich sind.

**Duelle zwischen Spielern.** Protokoll 2 überträgt nur Figur und Outfit, der Client verwirft Figuren außerhalb des Rosters, und das Relay kennt keine Konten. Für Welt-Duelle kommt deshalb eine neue Protokollversion dazu: Avatar-Daten beider Seiten, eine vom Weltserver ausgestellte Eintrittskarte und eine Aufzeichnung der Eingaben. Protokoll 2 läuft daneben weiter.

**Gewertete Kämpfe.** Der Server vergibt die gesamte Kampf-Konfiguration samt Startwert, erhält die Eingaben und rechnet den Kampf nach. Ein Probelauf in Node ergab identische Ergebnisse bei etwa 20 ms Rechenzeit je Kampf (Entwickler-PC, einmal ausgeführt). Dazu gehören vier Bedingungen:

- **Getrennt vom Takt:** Der Welt-Takt hat 50 ms je Schritt. Das Nachrechnen läuft in einem Worker oder eigenen Prozess und wird vorher auf der echten Servermaschine gemessen.
- **Gleiche Kampfversion:** Das Spiel geht mit jedem Push live, der Server wird von Hand ausgeliefert. Client und Server vergleichen eine Prüfsumme über Kampfcode und Figurenwerte. Bei Abweichung gibt es keinen gewerteten Kampf.
- **Grenze des Verfahrens:** Nachrechnen erkennt gefälschte Ergebnisse, aber keine automatisierten Eingaben. Belohnungen brauchen zusätzlich Tageslimits.
- **Bis das steht, bewegt kein Kampfergebnis Geld oder Gegenstände.**

Kosmetik beeinflusst Kampfwerte nicht: Der Avatar hat heute schon feste Werte unabhängig vom Aussehen, und das bleibt so.

### 5.7 Weltserver

- Fester Takt (Vorschlag 20 Hz). Der Server prüft Geschwindigkeit und Kollision, der Client sagt voraus und wird korrigiert.
- Nur Spieler in der Nähe werden übertragen, in einem kompakten Binärformat.
- Sitzung mit Wiederaufnahme: Nach einem Abbruch bleibt die Figur kurz bestehen.
- Beginn mit einer Instanz und etwa 10 Testverbindungen. Erhöhung erst nach Lasttests mit simulierten Spielern.
- Instanzen: Obergrenze je Instanz, automatische Zuteilung, Beitritt zur Instanz eines Freundes. Konten, Missionen und Wirtschaft liegen gemeinsam in der Datenbank.
- Lastkontrolle: Der Server misst seine Taktzeit. Bei Überlast sinkt zuerst die Rate für ferne Spieler, dann nimmt die Instanz niemanden mehr auf.
- Jeder Bereich (Welt, Handel, Missionen) bekommt einen Schalter, der auf dem Server wirkt.

### 5.8 Missionen und Wirtschaft

**Missionen sind Daten, kein Code:** ein Typ, Bausteine aus einer festen Liste, Teilnehmerzahl, Zeitlimit und Belohnung mit festen Grenzen.

- **Zustände:** DRAFT → PUBLISHED (Belohnung liegt in der Treuhand) → ACCEPTED → IN_PROGRESS → COMPLETED → REWARDED, dazu CANCELLED und EXPIRED. Jeder Wechsel geschieht nur auf dem Server.
- **Rückgabe (Vorschlag):** Abbruch vor der ersten Annahme oder Ablauf ohne Erfolg gibt die Belohnung voll zurück. Nach einer Annahme kann der Auftraggeber bis zum Zeitlimit nicht mehr einseitig abbrechen. Bei mehreren Teilnehmern wird je Teilnehmer ein Anteil reserviert.

| Missionstyp | Woran der Server den Erfolg erkennt |
|---|---|
| Kampf | nachgerechnetes Kampfergebnis |
| Suche, Sammeln, Transport | Gegenstände existieren nur auf dem Server, Aufnehmen und Abgeben prüft er über die Position |
| Erkundung | Server-Position im Zielbereich |
| Zeitmission | Server-Uhr |
| NPC-Interaktion | Dialogschritt auf dem Server |
| Wettbewerb | Rangliste aus Server-Ergebnissen |

**Wirtschaft:**

- **Ledger:** ganzzahlige Beträge, nur anfügen, doppelte Buchführung. Treuhand ist ein eigenes Konto. Negative Guthaben verhindert eine Bedingung in der Datenbank.
- **Geldquellen und Abflüsse:** Neue Coins entstehen nur aus einem Systemkonto, durch ein einmaliges Startguthaben und durch NPC-Aufträge mit Tagesobergrenze. Gebühren und NPC-Geschäfte nehmen Coins wieder heraus.
- **Kein Echtgeld:** PK Coins können in der ersten Version weder gekauft noch ausgezahlt werden.
- **Marktplatz:** Gegenstand, Geld und Gebühr wechseln in derselben Transaktion. Gebundene Gegenstände sind auf Datenbankebene gesperrt.
- **Gegen Farming und Selbstaufträge:** Tageslimits, Prüfung wiederkehrender Paare, verzögerte Auszahlung bei Auffälligkeiten, Prüfprotokoll.

### 5.9 Anmeldung und Sicherheit

- **Verfahren (Entscheidung nötig):** Empfohlen sind Passkey oder Anmeldelink per E-Mail, weil dann keine Passwörter gespeichert werden. Alternativen: Passwort oder ein fremder Anmeldedienst.
- Falls Passwörter: nur als gesalzener Hash mit einem dafür gemachten Verfahren (scrypt oder Argon2id).
- Sitzungen sind zufällige, kurzlebige Kennungen, in der Datenbank nur gehasht gespeichert und einzeln widerrufbar.
- **Gegen Replay und Doppelbuchung:** Jeder verändernde Aufruf trägt eine einmalige Vorgangsnummer. Eine Wiederholung liefert das alte Ergebnis und bucht nicht erneut.
- Ratenbegrenzung je Konto und je Verbindung, strenge Feldprüfung wie beim Relay.
- Geheimnisse liegen nur in den Secrets des Hosters, nie im Repository.
- Texte von Spielern werden nie als HTML ausgegeben, vor Veröffentlichung geprüft und können gemeldet werden.

### 5.10 Leistung

- Wiederholte Objekte (Bäume, Laternen) als Instanzen, Gebäude je Chunk zusammengefasst. Three.js blendet Chunks außerhalb des Bildes aus.
- Occlusion Culling zunächst nicht. Sichtweite und LOD kommen zuerst, entschieden wird nach der Messung des ersten dichten Chunks.
- Stadttexturen in einem Format, das im Grafikspeicher komprimiert bleibt (KTX2). Heute liegen Texturen dort unkomprimiert. Die Entscheidung fällt zusammen mit dem Chunk-Format.
- Schatten nur um den Spieler, Sichtweite je Qualitätsstufe.
- Feste Obergrenze für aktive NPCs je Qualitätsstufe und je Instanz.

---

## 6. Risiken

| Risiko | Schwere | Umgang |
|---|---|---|
| **Persönlichkeitsrechte.** Reale Politiker als Figuren sind laut `ASSET_REGISTER.md` rechtlich nicht geklärt. In einer dauerhaften Welt mit Handel wiegt das schwerer. | hoch | Spieler und Passanten nutzen die CC0-Avatare. Politiker nur im bestehenden Kampfspiel, bis anwaltlich geklärt. Nicht als handelbare Ware. |
| **Urheberrecht an moderner Architektur.** Die Panoramafreiheit (§ 59 UrhG) deckt nach BGH-Rechtsprechung keine dreidimensionalen Nachbildungen. Ob das für digitale Modelle gilt, ist offen. Betroffen wären etwa Kanzleramt und Reichstagskuppel. | hoch | Anwaltlich klären. Bis dahin vereinfachte Formen. |
| **Holocaust-Mahnmal** liegt mitten im ersten Ausschnitt. | hoch | Vorschlag: keine Kämpfe, Missionen, Händler oder Fahrzeuge dort, zurückhaltende Darstellung oder gesperrter Bereich. Entscheidung des Auftraggebers. |
| **Rechtliche Grundlage ändert sich.** `LEGAL.md` und die Hinweisseite stützen sich auf „keine Konten, kein Shop". | hoch | Texte, Datenschutz, Löschfunktion und Impressum vor Phase 4 überarbeiten. |
| **Umfang.** Neun Phasen, von denen mehrere für sich schon ein eigenes Produkt wären. | hoch | Jede Phase endet mit einem spielbaren Stand. |
| **Bodenhöhe ändert die Kampffiguren.** Der Eingriff betrifft Dateien, von denen alle Kämpfe leben. | hoch | Zahlenvergleich vor und nach der Änderung, siehe Schritt 1.4. |
| **Leistung der Stadt** ist ungemessen. | mittel | Nach dem ersten Chunk auf einem normalen Gaming-PC messen. |
| **Push auf `main` geht sofort live.** | mittel | Weltentwicklung auf Zweigen, Menüpunkt hinter einem Schalter. |
| **Moderation** von Spielertexten kostet dauerhaft Zeit. | mittel | Vorprüfung, Melden und Sperren stehen vor dem öffentlichen Mission Builder. |
| **Leere Welt** bei wenigen Spielern. | mittel | NPC-Aufträge vor Spieleraufträgen. |
| **Laufende Kosten** für Weltserver und Datenbank. | niedrig | Beginn klein, Preise vor Phase 4 neu prüfen. |

---

## 7. Konkrete Implementierungsreihenfolge

Jeder Schritt ist ein eigener Zweig und endet mit TypeScript-Prüfung, Build, Tests und einer Kontrolle der bestehenden Modi.

### Schritt 0: Sicherheitsnetz (vor Phase 1)

| Aufgabe | Dateien |
|---|---|
| Server-Korrekturen aus dem getrennten Bericht | `server/` |
| LF-Zeilenenden festlegen, `/dev/null` in zwei Tests ersetzen | `.gitattributes` (neu), `story.test.ts`, `cinematic.test.ts` |
| Server-Aufrufe in den Browser-Tests abfangen, Selektor korrigieren | `tests/e2e/helpers.ts`, `tests/e2e/fight.spec.ts` |
| Überlappung bei 640×300 beheben | Figurenauswahl |
| Server-Tests in GitHub Actions, Browser-Tests als Bedingung fürs Deployment | `.github/workflows/deploy.yml` |
| Combo-Zähler berichtigen, Spielversionen im Relay vergleichen | `HudController.ts`, `server/src/rooms.js` |
| Datenschutzaussagen berichtigen, dann die übrigen Dokumente aus Abschnitt 8 | `CreditsScreen.tsx`, `LEGAL.md` und weitere |
| Import-Regeln | `eslint.config.js` |

**Fertig, wenn** GitHub Actions auf einem Zweig vollständig grün ist.

### Schritt 1: World Engine auf einer Testfläche (Phase 1 und 3)

1. Übergabe des Canvas regeln: `src/app/stage.ts`, `GameRenderer.ts`.
2. `src/world/core`: Koordinaten, Bewegung, Schwerkraft, Sprung, Kollision. Mit Unit-Tests, ohne Three.js.
3. `src/world/input` und `src/world/camera`: Maus, Third Person, First Person mit Taste V, Kamera-Kollision.
4. Bodenhöhe für Figuren: `Body.ts`, `legs.ts`, `FighterView.ts`, `Fx.ts`. **Heikel:** Bei Höhe 0 muss das Ergebnis exakt gleich bleiben.
   - **Anders umgesetzt:** Die Figur rechnet weiter auf Höhe 0 und wird danach als Ganzes angehoben (`src/world/actor/Walker.ts`). Am Kampf ändert sich dadurch nichts, die folgenden drei Punkte entfallen. Offen bleibt das Anpassen der Füße an Hänge.
   - Die Grenzwerte der Bewegungsprüfung reichen als Nachweis nicht, sie lassen kleine Verschlechterungen zu. Stattdessen `npm run check:motion -- --json` vor und nach der Änderung sortiert vergleichen. Kein Wert darf abweichen.
   - `FighterView.ts` und `Fx.ts` sind darin nicht enthalten und brauchen einen eigenen Test.
   - Die Bodenhöhe bekommt ein eigenes Feld mit Vorgabe 0. Das vorhandene `transform.y` schaltet schon ab 1 mm das Fußaufsetzen ab.
5. Spielerfigur aus dem Avatar: Beweger aus `Performer.ts` herauslösen, Rennen und Springen ergänzen.
6. Chunk-Verwaltung mit künstlichen Testdaten.
7. Route `/berlin`: `router.tsx`, `WorldScreen.tsx`. Der Menüpunkt kommt erst, wenn es etwas zu sehen gibt.
8. Interaktion: Objekt in der Nähe, Hinweis, Taste.

**Fertig, wenn** man auf der Testfläche gehen, rennen, springen, gegen Wände stoßen und die Perspektive wechseln kann, die Kamera dabei nie in Wände oder Figuren gerät, und Betreten und Verlassen keinen Speicher zurücklässt.

### Schritt 2: Kampf aus der Welt

`run.ts` (Modus `world`, `beginWorld`), `FightSession.ts` (`FightResult`), `FightScreen.tsx` (Rückkehr, Ergebnisknöpfe, Wertung nach eigener Seite, Aufgabe), `roster.ts` (Avatar als Parameter).

**Fertig, wenn** ein NPC auf der Testfläche zum Kampf fordert, man danach am selben Ort steht, die Rückkehrzeit gemessen ist und alle acht bisherigen Modi unverändert laufen.

### Schritt 3: Berlin (Phase 2)

1. Ein dichter Chunk von der Quelle bis ins Bild. Größe und Bildrate messen, dann Chunk- und Texturformat festlegen.
2. `tools/world/`, Manifest, eigener Cache in `vite.config.ts`, Lizenzangaben in `ASSET_REGISTER.md` und `CreditsScreen.tsx`.
3. Gebäude mit prozeduralen Fassaden, Gelände, Straßen, Wasser, Brückendecks.
4. Der erste Ausschnitt mit 42 Chunks.
5. Brandenburger Tor als erstes Rundum-Modell. Heute ist es im Grundriss fast richtig, aber 15 bis 20 % zu hoch.
6. LOD, Schatten um den Spieler, Sichtweite je Qualitätsstufe.
7. Alexanderplatz und Kreuzberg.

**Fertig, wenn** der erste Ausschnitt auf einem normalen Gaming-PC flüssig läuft, mit Messwerten belegt.

### Schritt 4: Multiplayer (Phase 4)

1. Rechtstexte und Löschfunktion. Entscheidung über das Anmeldeverfahren.
2. Testumgebung: eigene Adresse, eigener Weltserver, eigene Datenbank.
3. Textfelder und Zurück-Stapel in `menuNav.ts` reparieren, weil die Anmeldung Textfelder braucht.
4. Neue Server-App mit Datenbank, Migrationen, Konten, Sitzungen und Server-Schaltern. Automatische Sicherung, Wiederherstellung einmal wirklich durchgespielt.
5. Positionen, Animationen und Interaktionen, zunächst mit etwa 10 Testverbindungen.
6. Wiederverbindung, Prüfung der Bewegung, Avatare anderer Spieler mit LOD.
7. Melden und Blockieren.
8. Duelle zwischen Spielern, zunächst ohne Wertung: Herausfordern, Annehmen, neue Protokollversion mit Avataren.
9. Lasttest, danach mehrere Instanzen.

**Fertig, wenn** zwei Personen an verschiedenen Orten sich sehen, miteinander interagieren und nach einem Verbindungsabbruch an derselben Stelle weiterspielen.

### Schritt 5: Ledger (Phase 6, Grundlage)

Wallet, Ledger, Treuhand, Historie, Geldquellen. **Vor** dem Mission Builder, weil dieser eine Belohnung hinterlegen muss.

**Fertig, wenn** ein Test mit vielen gleichzeitigen Buchungen kein negatives Guthaben und keine doppelte Auszahlung erzeugt und die Geldmenge aufgeht.

### Schritt 6: Missionen (Phase 5 und Teil von Phase 9)

1. NPC-Aufträge ohne Kampf (Suchen, Sammeln, Transport, Erkunden) mit denselben Bausteinen. Sie prüfen das System, bevor Spieler es nutzen.
2. Nachrechnen gewerteter Kämpfe auf dem Server, danach NPC-Kampfaufträge mit Belohnung.
3. Moderation (Vorprüfung, Melden von Aufträgen, Sperren) und Betrugsschutz.
4. Mission Builder, zuerst für einen kleinen Testkreis, dann öffentlich.

**Fertig, wenn** ein Testkonto ohne Hilfe einen Auftrag erstellt, ein zweites ihn erfüllt und die Belohnung genau einmal ankommt.

### Schritt 7: Charakterentwicklung und Inventar, dann Marktplatz (Phase 8, dann 7)

1. Inventar auf dem Server, Gegenstände mit den Merkmalen handelbar oder gebunden.
2. Kleidung, Frisuren, Accessoires und Skins auf Basis des Avatar-Editors. Emotes und Animationen über die vorhandene Clip-Pipeline.
3. Fortschritt und Reputation, vom Server aus Missionen und Kämpfen berechnet.
4. Ausrüstung und Upgrades. Vorschlag: Sie wirken nur in der Welt, etwa auf die Tragekapazität, nicht auf Kampfwerte.
5. Marktplatz: Angebot, Preis, Kauf, Gebühr, Beleg. Direkter Handel zwischen zwei Spielern.

**Fertig, wenn** zwei Testkonten einen Gegenstand handeln und ein doppelter Kauf im Test scheitert.

### Schritt 8: Lebendige Stadt (Phase 9)

Passanten mit fester Obergrenze, Geschäfte, Ereignisse, zufällige Begegnungen, Community-Herausforderungen, öffentliche Wettbewerbe, Tageszeit.

**Fertig, wenn** auch ein einzelner Spieler jederzeit Aufträge und Begegnungen findet.

### Abweichungen von der ursprünglichen Reihenfolge

| Ursprünglich | Hier | Grund |
|---|---|---|
| Phase 3 nach Phase 2 | zusammen mit Phase 1 | Ein Controller ist ohne Kamera nicht sinnvoll prüfbar |
| Kampfwechsel in Phase 8 | direkt nach der World Engine | Die Übergabe ist ein großes Risiko für das bestehende Spiel und auf der Testfläche am einfachsten zu prüfen |
| Phase 5 vor Phase 6 | Ledger zuerst | Treuhand braucht das Ledger |
| Phase 7 vor Phase 8 | Inventar zuerst | Handel braucht Gegenstände |
| NPC-Aufträge in Phase 9 | zusammen mit den Missionen | sonst ist die Welt anfangs leer |

---

## 8. Veraltete Dokumentation

Diese Aussagen widersprechen dem Code und werden in Schritt 0 berichtigt. Zuerst die Aussagen zum Datenschutz:

- `CreditsScreen.tsx:24`: Einstellungen, Spielstände und Online-Name ließen sich in den Einstellungen löschen. Der Knopf dort löscht nur den Spielstand.
- `CreditsScreen.tsx:26`: „der Server speichert nichts dauerhaft". Gemeint sind Kampfdaten. Derselbe Server speichert aber Feedback, Statistik und gehashte Besucherkennungen, wie Zeile 25 richtig sagt.
- `LEGAL.md:32`: dieselbe Aussage ohne die Einschränkung.
- `KNOWN_ISSUES.md:14`: Das Spiel übertrage selbst keine Daten. Es sendet Besuche, gestartete Kämpfe und Feedback. Das Impressum ist noch ein Platzhalter.
- `ARCHITECTURE.md:138-144`: kein Server und keine Übertragung persönlicher Daten. Es gibt einen Server, und das Spiel sendet eine zufällige Besucherkennung.

Danach der Rest:

- `PROJECT_STATUS.md`: Version 0.5.4 und „kein Online-Modus". Richtig sind 0.7.9 und private Räume.
- `README.md:55`, `KNOWN_ISSUES.md:72`, `DEVELOPMENT_PLAN.md:22`: ebenfalls „kein Online".
- `ARCHITECTURE.md:110`: ein einziges Canvas, Three.js nur bei Bedarf. Beides stimmt seit `MenuHud` nicht mehr.
- `CHANGELOG.md`: endet bei 0.7.7 und nennt eine Vorschau-Adresse, die es nicht gibt.
- `server/README.md`: falsche Grenzwerte, Speicherung verneint.

## 9. Offene Entscheidungen

1. Geodaten: amtliche Berliner Daten (empfohlen) oder OpenStreetMap?
2. Holocaust-Mahnmal: sperren oder zurückhaltend zeigen?
3. Politiker in der Welt: vorerst weglassen (empfohlen) oder vorher rechtlich klären?
4. `AnimationMixer` und Rapier: erst später und nur wo nötig (empfohlen)?
5. PostgreSQL ab Phase 4 (empfohlen) oder SQLite mit nur einer Instanz?
6. Anmeldung: Passkey oder E-Mail-Link (empfohlen), Passwort oder fremder Dienst? Nötig vor Schritt 4.
7. Dürfen Ausrüstung und Upgrades Kampfwerte ändern? Empfohlen: nein.
8. Alte Fly-App `political-kombat`: Sie liefert noch einen alten Stand aus. Abschalten?

Für die Schritte 0 und 1 wird nur Punkt 4 gebraucht.

## 10. Was nicht geprüft wurde

- Bildrate auf normalen Gaming-PCs, Handys, Safari und Firefox.
- Kosten von 20 bis 50 sichtbaren Figuren.
- Ob Welt und Kampf gleichzeitig in den Grafikspeicher passen.
- Größe echter Berlin-Chunks. Es wurde keine Geodaten-Kachel heruntergeladen. Dass das Geländemodell keine Brückendecks enthält, ist Fachwissen.
- Belastbarkeit des Servers. Es gab keinen Lasttest.
- Gleiche Kampfergebnisse in verschiedenen Browsern. Der Schluss beruht auf den verwendeten Rechenarten.
- Alle Rechtsfragen. Die Angaben hier sind Recherche, keine Rechtsberatung.
