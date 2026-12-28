# Feedback & Admin — Einrichtung (einmalig, nur Papa)

Spiel: Feedback im Hauptmenü-Footer, Admin unter `https://pk.pixelmine.online/#/admin`
oder versteckt aus dem Hauptmenü: fünfmal schnell auf das Logo oben links tippen/klicken.
Server: bestehende Fly-App `political-kombat-online` (Relay), neue Endpunkte
`/feedback`, `/config`, `/admin/*`. Daten liegen persistent auf einem Fly-Volume.

## Was Papa einmalig tun muss (Passwort nie in Chat/Code)
1. Volume anlegen (Frankfurt, wie die App):
   `fly volumes create pk_data --region fra --size 1 --app political-kombat-online`
2. Admin-Passwort als Fly-Secret setzen (eigenes, starkes Passwort wählen):
   `fly secrets set ADMIN_PASSWORD="DEIN_PASSWORT" --app political-kombat-online`
   Empfohlen zusätzlich: `fly secrets set ADMIN_SECRET="<zufälliger langer Text>" --app political-kombat-online`
   Ohne `ADMIN_SECRET` funktioniert alles, die Anmeldung gilt dann aber nur bis zum nächsten Neustart des Servers.
3. Server deployen: im Ordner `server/` ausführen: `fly deploy --app political-kombat-online`
4. Prüfen: `curl https://political-kombat-online.fly.dev/config`
   und im Spiel `#/admin` anmelden, Test-Feedback senden, im Admin sehen.

Ohne Schritt 1–3 bleibt Feedback/Admin inaktiv (Spiel läuft normal weiter,
Feedback-Senden zeigt einen Fehler, Admin-Login meldet „nicht eingerichtet“).
Backup: `fly ssh console --app political-kombat-online -C "cat /data/feedback.json"`.
Ist diese Datei beschädigt, beginnt der Server leer und legt sie als `/data/feedback.json.damaged-<Zeit>` daneben. Der Grund steht in `fly logs`.

## Admin-Ausbau (0.7.2)
Statistik (anonyme Summen), Feedback-Status und Antworten, Ankündigungs-Zeitplan,
Schalter (Feedback/Online/Statistik), Server-Status und Backup-Export im Admin.
Server neu deployen: im Ordner `server/` `fly deploy --app political-kombat-online`.
