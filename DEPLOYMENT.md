# Veröffentlichung

Das Spiel besteht nur aus statischen Dateien. `npm run build` schreibt sie nach `dist/`. Alle Pfade sind relativ, deshalb läuft das Spiel auf einer eigenen Domain genauso wie in einem Unterordner. Nötig ist HTTPS, sonst funktionieren Installation und Offline-Start nicht.

## GitHub Pages

`.github/workflows/deploy.yml` prüft jeden Stand (Regeln, Logiktests, Bewegungsprüfung, Build, Browser-Tests) und veröffentlicht den Branch `main`, sobald alles außer den langsameren Browser-Tests bestanden ist.

Eingerichtet seit dem 24. Dezember 2026: <https://kosmonaut4s.github.io/political-kombat/>

Für eine Kopie des Repositorys einmalig nötig: dort unter **Settings → Pages → Build and deployment → Source** den Eintrag **GitHub Actions** wählen. Bei kostenlosen Konten muss das Repository dafür öffentlich sein.

Adresse danach: `https://<konto>.github.io/<repository>/`

## Andere Anbieter

| Anbieter | Build-Befehl | Ordner |
| --- | --- | --- |
| Netlify, Cloudflare Pages, Vercel | `npm run build` | `dist` |
| eigener Webserver | Inhalt von `dist/` kopieren | – |

Empfohlene Zwischenspeicherung:

| Pfad | `Cache-Control` |
| --- | --- |
| `index.html`, `sw.js`, `manifest.webmanifest`, `icons` | `no-cache` |
| `assets` (jeder Name enthält eine Prüfsumme des Inhalts), `takeover.*.js`, `workbox-*.js` | `public, max-age=31536000, immutable` |

GitHub Pages erlaubt keine eigenen Kopfzeilen; dort gilt pauschal eine Zwischenspeicherung von zehn Minuten.

## Aktualisierung bei Spielern

Der Service Worker speichert pro Build genau eine Fassung des Programms und löscht die alte. Auf dem Titelbild und im Hauptmenü wechselt das Spiel von selbst auf eine neue Fassung, sobald sie vollständig geladen ist. In Auswahl, Kampf und Szenen wartet es damit. Die laufende Fassung steht unten im Hauptmenü.

Jede Datei trägt eine Prüfsumme ihres Inhalts im Namen (`merkel.1a2b3c4d.glb`), auch Bilder, Modelle, Bewegungen und Klänge. Eine geänderte Datei hat dadurch immer eine neue Adresse, eine unveränderte bleibt gespeichert. Bis 0.5.0 stand die Prüfsumme nur hinter einem Fragezeichen oder fehlte. GitHub beachtet diesen Teil der Adresse nicht und lieferte bis zu zehn Minuten nach einer Veröffentlichung alte Dateien aus, die der Service Worker dann dauerhaft behielt. Er prüft jetzt außerdem den Inhalt jeder Datei des Programms, bevor er sie speichert.

Einstellungen und Spielstände bleiben erhalten; ältere oder beschädigte Einträge werden beim Laden geprüft und bei Bedarf durch Standardwerte ersetzt.

## Zurück zu einer älteren Fassung

Den gewünschten Stand auf `main` wiederherstellen (`git revert`) und pushen. Der Ablauf veröffentlicht ihn wie jede andere Fassung.

## Vor einer öffentlichen Bekanntmachung

Der Abschnitt „Rechtliches“ in [KNOWN_ISSUES.md](KNOWN_ISSUES.md) ist offen. Ein Testlink im kleinen Kreis ist etwas anderes als ein beworbenes oder verkauftes Spiel.
