# Veröffentlichung

Das Spiel selbst besteht nur aus statischen Dateien, `npm run build` schreibt sie nach `dist/`. Online-Räume, Feedback und Admin-Bereich brauchen zusätzlich den kleinen Server aus `server/`, siehe unten; ohne ihn läuft alles andere weiter. Alle Pfade sind relativ, deshalb läuft das Spiel auf einer eigenen Domain genauso wie in einem Unterordner. Nötig ist HTTPS, sonst funktionieren Installation und Offline-Start nicht.

## GitHub Pages

`.github/workflows/deploy.yml` prüft jeden Stand (Regeln, Logiktests, Server-Tests, Bewegungsprüfung, Build, Browser-Tests) und veröffentlicht den Branch `main` erst, wenn alles bestanden ist. Bis 0.8.4 wartete er nicht auf die langsameren Browser-Tests. Seit 0.8.5 gehören sie dazu, weil mehrere Personen und Werkzeuge an dem Spiel arbeiten: Eine Fassung, in der ein Bildschirm kaputt ist, geht nicht online. Von einem Push bis zur neuen Fassung vergehen deshalb rund zwölf statt vier Minuten.

Eingerichtet seit dem 24. Dezember 2026, seit dem 27. Dezember unter der eigenen Adresse <https://pk.pixelmine.online/>. Die frühere Adresse <https://kosmonaut4s.github.io/political-kombat/> leitet dorthin weiter.

Für den Browser ist die neue Adresse eine andere Seite:

* Spielstände und Einstellungen von der alten Adresse wandern nicht mit.
* Wer das Spiel vorher installiert hat, behält die alte Fassung. Eine App aktualisiert sich nicht über eine Weiterleitung. Abhilfe: alte App löschen, neue Adresse öffnen und von dort neu installieren.

Zieht das Spiel noch einmal um, gehören `og:url` und `og:image` in `index.html` und `ALLOWED_ORIGINS` am Server angepasst.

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

## Server für Online, Feedback und Admin

Er läuft getrennt vom Spiel bei Fly.io (`political-kombat-online`). Ausgeliefert wird er vom Ablauf „Server prüfen und ausliefern“ (`.github/workflows/server.yml`): bei jedem Push auf `main`, der etwas in `server/` ändert, oder von Hand unter Actions → „Server prüfen und ausliefern“ → „Run workflow“. Er führt erst die Tests aus, liefert dann aus und fragt zum Schluss von außen nach, ob die neue Fassung antwortet.

Dafür braucht er einmalig einen Schlüssel. Ohne ihn meldet er „Server nicht aktualisiert“, und die alte Fassung läuft weiter.

1. Schlüssel anlegen, der nur diese eine App ausliefern darf und nach einem Jahr abläuft: `fly tokens create deploy --app political-kombat-online --expiry 8760h`
2. Die ganze Ausgabe kopieren, auch „FlyV1“ und das Leerzeichen am Anfang.
3. Auf GitHub im Projekt: Settings → Secrets and variables → Actions → „New repository secret“, Name `FLY_API_TOKEN`, Ausgabe einfügen. Der Schlüssel gehört nur dorthin, nicht in den Quelltext und nicht in einen Chat.
4. Den Ablauf einmal starten (Actions → „Server prüfen und ausliefern“ → „Run workflow“).

Von Hand geht es weiterhin: `cd server`, dann `fly deploy --app political-kombat-online`. Welche Fassung läuft, zeigt <https://political-kombat-online.fly.dev/health>; steht dort keine `version`, ist es eine vor 0.3.2. Einrichtung: [ONLINE.md](ONLINE.md) und [ADMIN.md](ADMIN.md), Aufbau: [server/README.md](server/README.md).

Spiel und Server müssen nicht gleichzeitig wechseln. Welche Fassungen miteinander spielen können, entscheidet ein Fingerabdruck der Kampfregeln, den beide Geräte melden.

## Impressum

Name, Anschrift und E-Mail hat der Projektinhaber am 29. Dezember 2026 für die öffentliche Seite angegeben. Sie liegen in `.github/impressum.b64`, eine Angabe je Zeile, und kommen beim Bauen auf GitHub ins Spiel. Dort stehen sie unter „Hinweise und Quellen“, die E-Mail-Adresse zum Anklicken.

Die Datei ist kodiert (Base64), nicht verschlüsselt. Eine Suche nach Name oder Adresse soll nicht in dieses Projekt führen, geheim sind die Angaben dadurch nicht. Kopien des Projekts und Builds auf dem eigenen Rechner bekommen sie nicht, damit dort niemand Falsches als verantwortlich genannt wird; sie zeigen einen Platzhalter.

Ändert sich etwas, ist ein Secret der bessere Weg, denn aus der Geschichte eines öffentlichen Projekts bekommt man nichts wieder heraus. Es hat Vorrang vor der Datei:

1. Auf GitHub: Settings → Secrets and variables → Actions → „New repository secret“, Name `IMPRESSUM`.
2. Als Wert je Zeile eine Angabe: Name, Straße, Postleitzahl und Ort, E-Mail.
3. Die Seite neu ausliefern: Actions → „Prüfen und veröffentlichen“ → „Run workflow“.

Wer selbst baut, setzt dafür die Umgebungsvariable `VITE_IMPRINT`.

## Aktualisierung bei Spielern

Der Service Worker speichert pro Build genau eine Fassung des Programms und löscht die alte. Auf dem Titelbild und im Hauptmenü wechselt das Spiel von selbst auf eine neue Fassung, sobald sie vollständig geladen ist. In Auswahl, Kampf und Szenen wartet es damit. Die laufende Fassung steht unten im Hauptmenü.

Jede Datei trägt eine Prüfsumme ihres Inhalts im Namen (`merkel.1a2b3c4d.glb`), auch Bilder, Modelle, Bewegungen und Klänge. Eine geänderte Datei hat dadurch immer eine neue Adresse, eine unveränderte bleibt gespeichert. Bis 0.5.0 stand die Prüfsumme nur hinter einem Fragezeichen oder fehlte. GitHub beachtet diesen Teil der Adresse nicht und lieferte bis zu zehn Minuten nach einer Veröffentlichung alte Dateien aus, die der Service Worker dann dauerhaft behielt. Er prüft jetzt außerdem den Inhalt jeder Datei des Programms, bevor er sie speichert.

Einstellungen und Spielstände bleiben erhalten; ältere oder beschädigte Einträge werden beim Laden geprüft und bei Bedarf durch Standardwerte ersetzt.

## Zurück zu einer älteren Fassung

Den gewünschten Stand auf `main` wiederherstellen (`git revert`) und pushen. Der Ablauf veröffentlicht ihn wie jede andere Fassung.

Veröffentlichte Fassungen tragen seit 0.8.5 eine Markierung (`v0.8.5`). `git diff v0.8.5` zeigt, was sich seitdem geändert hat, und `git restore --source v0.8.5 -- <Datei>` holt einzelne Dateien aus ihr zurück.

## Vor einer öffentlichen Bekanntmachung

Der Abschnitt „Rechtliches“ in [KNOWN_ISSUES.md](KNOWN_ISSUES.md) ist offen. Ein Testlink im kleinen Kreis ist etwas anderes als ein beworbenes oder verkauftes Spiel.
