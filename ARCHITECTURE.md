# Architektur

## Grundsatz

Das Spiel besteht aus drei Schichten, die nur in eine Richtung voneinander wissen:

```
Eingaben ──► Simulation ──► Darstellung und Ton
(Tastatur,    (reine Logik,   (Three.js, HUD, WebAudio)
 Gamepad,      60 Schritte/s,
 Touch, KI)    kein Browser)
```

Die **Simulation** (`src/game/combat`) ist eine reine Funktion `step(state, inputs, env)`. Sie kennt weder Uhrzeit noch Zufall noch Browser. Gleiche Eingaben ergeben immer denselben Kampf. Darauf bauen Tests, Balance-Messung, Turnier-Ergebnisse und ein späterer Rollback-Netcode auf.

## Ordner

| Ordner | Inhalt |
| --- | --- |
| `src/app` | Start, Routen, PWA, Menünavigation mit Tastatur und Gamepad |
| `src/screens` | eine Datei je Bildschirm |
| `src/components` | HUD, Touch-Steuerung, Bedienelemente |
| `src/store` | Zustand-Speicher: Einstellungen, Fortschritt, laufender Modus |
| `src/services` | Speicher mit Prüfung, Asset-Adressen, Ansage |
| `src/game/combat` | Simulation: Zustände, Angriffe, Treffer, Runden |
| `src/game/characters` | Figurendaten, Modell, Materialien |
| `src/game/animation` | aufgenommene und gezeichnete Bewegungen, Übergänge, Trefferreaktionen, IK, Selbstkollision, Bodenkontakt |
| `src/game/arenas` | sechs Arenen, je ein eigenes nachgeladenes Modul |
| `src/game/rendering` | Renderer, Bildkette, Spiegelung, Qualitätsstufen, Finisher-Regie |
| `src/game/effects` | Partikel, Requisiten, in `skills` die Effekte aller Angriffe |
| `src/game/camera` | Kampfkamera |
| `src/game/audio` | Synthesizer, Musik, Effekte, Mischpult |
| `src/game/input` | Tasten, Gamepads, Touch zu einer Bitmaske je Person |
| `src/game/ai` | Computergegner (erzeugt nur Eingaben, kennt keine Sonderrechte) |
| `src/game/modes` | Arcade, Turnier, Survival, Story |
| `src/game/net` | Rollback-Kern und Nachrichtenformat, noch ohne Verbindung |
| `src/game/core` | `FightSession` verbindet alles zu einem Kampf |
| `tools` | Erzeugung von Figuren, Bewegungen, Texturen, Bildern; Balance-Messung, Bewegungsprüfung |

## Ein Bild des Kampfes

1. `FightSession` sammelt die vergangene Zeit und führt so viele Simulationsschritte zu je 1/60 s aus, wie hineinpassen.
2. Jeder Schritt bekommt zwei Bitmasken: Mensch, KI, Trainingspartner oder später ein Netzwerkgegner.
3. Die Simulation meldet Ereignisse (`hit`, `block`, `special` …). Kamera, Effekte, HUD und Ton reagieren nur darauf.
4. Gezeichnet wird zwischen den letzten beiden Zuständen interpoliert, deshalb läuft das Bild auch bei 120 Hz glatt und bei 30 FPS mit gleicher Spielgeschwindigkeit.

### Vom Zustand zur Pose

```
Zustand der  ─► Animator ─────► Body ──────────► PoseRig ───────► 53 Knochen ─► Kleidung,
Simulation      Aufnahme/Clip,  Ziel des Schlags, Füße am Boden,                 Effekte
                Trefferreaktion, Auffangen,       IK, Grenzen,
                Übergang        Requisite         Selbstkollision
```

Alle Bewegungen liegen im selben Format vor: Ziele für Hände und Füße, Winkel für Rumpf und Kopf. Dadurch passen Aufnahme und Zeichnung zusammen und jede Bewegung passt auf jede Körpergröße. Die Animation liest den Zustand nur und verändert ihn nie. Knochen schreibt allein `PoseRig.apply`; Kleidung und Effekte lesen danach die fertigen Knochen. Einzelheiten stehen in [ANIMATION_SYSTEM.md](ANIMATION_SYSTEM.md).

Nach einem Schlusswort spielt die Regie (`rendering/FinisherDirector.ts`) ihre letzte Szene weiter, bis das Ergebnis erscheint.

React zeichnet im Kampf nichts neu. Das HUD schreibt direkt in vorbereitete DOM-Elemente.

## Darstellung

* Ein Canvas für die ganze App. Three.js wird erst geladen, wenn ein Bildschirm es braucht; die Menüs kommen ohne aus.
* WebGL 2, HDR-Zwischenbild mit MSAA → Bloom → eine Abschlussstufe (Farbkorrektur, Vignette, Unschärfe bei schweren Treffern, Körnung).
* Spiegelnde Böden über eine zweite, kleinere Kamera (`PlanarReflection`).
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
| Server mit Fastify und PostgreSQL | nur Vorbereitung im Client | Der Prototyp soll ohne Server laufen. Ein leerer Server wäre eine Attrappe. |

## Vorbereitung für Online

`src/game/net/Rollback.ts` sagt die Eingaben der Gegenseite voraus, spult bei falscher Vorhersage zurück und rechnet neu. `protocol.ts` prüft jede Nachricht Feld für Feld. Beides ist mit simulierter Verzögerung und Paketverlust getestet (`tests/unit/net.test.ts`) und in keinem Menü als Spielmodus verfügbar.

Für einen echten Online-Modus fehlen: Vermittlungsserver (WebSocket oder WebRTC), Anmeldung, Begrenzung der Anfragen, Nachrechnen des Kampfes auf dem Server, Datenbank.

## Sicherheit

* Es gibt keinen Server, keine Konten, keine Schlüssel und keine Übertragung persönlicher Daten. Gespeichert wird nur lokal im Browser: Einstellungen und Spielfortschritt.
* Gelesene Speicherwerte gelten als fremde Eingabe und werden vollständig geprüft (`src/services/storage.ts`).
* Es wird kein HTML aus Daten zusammengesetzt.
