# Political Kombat – Story-Editor

**Basis:** Hauptspiel `kosmonaut4s/political-kombat`, Version `0.6.19`, Commit `9353b168c41708bd823628df9742aca10705c87a`. Ausschließlich lokale Änderung. Keine Änderungen am Live-Spiel oder am GitHub-Repository.

## Lokal spielen

1. Das Änderungspaket in den **Spielordner** auf Basis des angegebenen Commits entpacken, sodass `src/`, `public/`, `tests/` und `tools/` zusammengeführt werden. Bei einem neueren Stand die Textänderungen prüfen und zusammenführen, nicht blind überschreiben.
2. In diesem Ordner mit Node.js 22 oder neuer und npm installieren und starten:

   ```sh
   npm ci
   npm run dev -- --host 127.0.0.1
   ```

3. Die von Vite ausgegebene lokale Adresse im Browser öffnen. Im Hauptmenü **Story Mode → Deine Figur → Story starten** wählen. Die Direktadresse endet mit `/#/story`. Für die 3D-Vorschau und den Kampf ist WebGL 2 erforderlich.

`npm run build` erzeugt den Produktionsbuild in `dist/`. Mit `npm run preview -- --host 127.0.0.1` lokal prüfen. `index.html` nicht per Doppelklick öffnen: Das Projekt verwendet Vite und muss über HTTP geladen werden.

## Was sich im Spiel ändert

- Der erste Story-Einstieg führt zum 3D-Editor. Zwei fiktive erwachsene Körpervorlagen, je drei Gesichtsvorlagen, fünf separate Haarmodelle plus rasierter Kopf, drei Kleidungsmodelle, Farbpaletten und ein frei wählbarer Name. Ziehen oder Pfeiltasten-Schaltflächen drehen das Modell; **Nahaufnahme** zeigt das Gesicht.
- Nach **Story starten** führt der Story-Einstieg direkt zu den Kapiteln. **Figur bearbeiten** öffnet den Editor erneut. Die Figur erscheint in den vorhandenen Zwischenszenen und Kämpfen und erhält ein beim Bearbeiten gerendertes HUD-Porträt.
- Der Charakter wird automatisch im Browserprofil unter `political-kombat/story-avatar/1` gespeichert; `political-kombat/progress/1` bleibt unverändert. Fortschritt und Figur sind an den Browser und die Origin gebunden. Ein lokaler Server hat keinen Zugriff auf Spielstände der öffentlichen Website.
- Der bestehende Kader, die Gegner der Kapitel und alle anderen Modi bleiben getrennt. Kein eigener Avatar im Onlineroster.

## Für Claude oder weitere Integration

Gib das ZIP und dieses Dokument weiter. Aufgabe: „Dieses Story-Editor-Änderungspaket auf die genannte Basis anwenden, lokale Build-/Tests ausführen und meine bestehenden Anpassungen an anderen Modi erhalten. Nichts veröffentlichen.“

- `src/screens/StoryEditor.tsx` und `src/styles/story-editor.css`: Editor und Navigation; Route `/story/figur`.
- `src/game/characters/storyAvatar.ts`, `src/store/storyAvatar.ts`: Presets, Eingabevalidierung, lokales Profil, Konfigurationsadapter.
- `src/game/rendering/StoryPreview.ts`, `src/game/characters/CharacterModel.ts`: gemeinsame Bühne und Auswahl der gewichteten Teile. `public/assets/story/` und die neuen Texturen werden beim Build normal gehasht. Nur die jeweils benutzte Gesichts-GLB wird angefordert.
- `src/screens/StoryScreen.tsx`, `src/store/run.ts`: Avatar nur für Story-Szenen und Story-Kämpfe, nicht `p1` der normalen Auswahl.
- Asset-Quellen stehen in `ASSET_REGISTER.md` und `tools/characters/story/README.md`.

### Prüfungen

- `npm run typecheck`, `npm test`, `npm run build`. Unter Windows erwarten zwei bestehende Report-Hooks einen `/dev/null`-Ersatz; vor `npm test` in PowerShell setzen: `$env:SLIDES="$env:TEMP/pk-slides.txt"; $env:STORY_NOTES="$env:TEMP/pk-story-notes.txt"`.
- Browsertest mit installiertem Playwright-Browser: `npm run test:e2e -- --project=desktop story-avatar.spec.ts story.spec.ts`. Tests verwenden getrennte Browserprofile.
