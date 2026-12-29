# Feedback & Admin — Einrichtung (einmalig, durch den Projektinhaber)

Spiel: Feedback im Hauptmenü-Footer, Admin unter `https://pk.pixelmine.online/#/admin`
oder versteckt aus dem Hauptmenü: fünfmal schnell auf das Logo oben links tippen/klicken.
Server: bestehende Fly-App `political-kombat-online` (Relay), neue Endpunkte
`/feedback`, `/config`, `/admin/*`. Daten liegen persistent auf einem Fly-Volume.

## Einmalig zu tun (Passwort nie in Chat/Code)
1. Volume anlegen (Frankfurt, wie die App):
   `fly volumes create pk_data --region fra --size 1 --app political-kombat-online`
2. Admin-Passwort als Fly-Secret setzen (eigenes, starkes Passwort wählen):
   `fly secrets set ADMIN_PASSWORD="DEIN_PASSWORT" --app political-kombat-online`
   Empfohlen zusätzlich: `fly secrets set ADMIN_SECRET="<zufälliger langer Text>" --app political-kombat-online`
   Ohne `ADMIN_SECRET` funktioniert alles, die Anmeldung gilt dann aber nur bis zum nächsten Neustart des Servers.
3. Server ausliefern: über GitHub oder von Hand, beides steht in [DEPLOYMENT.md](DEPLOYMENT.md).
4. Prüfen: `curl https://political-kombat-online.fly.dev/config`
   und im Spiel `#/admin` anmelden, Test-Feedback senden, im Admin sehen.

Ohne Schritt 1–3 bleibt Feedback/Admin inaktiv (Spiel läuft normal weiter,
Feedback-Senden zeigt einen Fehler, Admin-Login meldet „nicht eingerichtet“).
Backup: `fly ssh console --app political-kombat-online -C "cat /data/feedback.json"`.
Ist diese Datei beschädigt, beginnt der Server leer und legt sie als `/data/feedback.json.damaged-<Zeit>` daneben. Der Grund steht in `fly logs`.

## Admin-Ausbau (0.7.2)
Statistik (anonyme Summen), Feedback-Status und Antworten, Ankündigungs-Zeitplan,
Schalter (Feedback/Online/Statistik), Server-Status und Backup-Export im Admin.

## Server 0.3.2 (Spielversion 0.8.3)
Der Server geht getrennt vom Spiel online ([DEPLOYMENT.md](DEPLOYMENT.md)). Bis dahin läuft
die alte Fassung weiter; das neue Spiel versteht beide. Neu in 0.3.2:
- Besucher werden ohne Kennung im Browser gezählt, jeder einmal am Tag. Woran der Server sie erkennt, liegt nur
  im Arbeitsspeicher und verfällt um Mitternacht (UTC). Die gespeicherten Hashes früherer Besucher werden beim
  ersten Start zu reinen Zahlen und dann gelöscht. „Insgesamt“ ist seitdem die Summe der Tage.
- Der ältere Server zählt mit dem neuen Spiel nur Besuche, bei „Besucher“ bleibt es bis zur Auslieferung bei 0.
- `/health` nennt die Fassung. So lässt sich von außen sehen, welche läuft.

Schon in 0.3.1 behoben:
- Ein einzelner Aufruf mit einer ungültigen Adresse (`//`, `/feedback/%`) beendete den Server und damit alle Online-Kämpfe.
- Die Sperre nach zehn falschen Passwörtern ließ sich mit einer erfundenen Absenderadresse umgehen, bei IPv6 auch
  ohne Trick: Ein Anschluss hat dort Milliarden Adressen. Gezählt wird jetzt je Anschluss (/64).
- Auf einem frischen Volume durfte der Server nicht schreiben und brach bei der ersten Zählung ab.
- War das Volume voll, ging Neues still verloren. Jetzt warnt `#/admin`, und der Server versucht es alle fünf
  Minuten und beim Herunterfahren noch einmal.
- Die Zahlen einzelner Tage fallen nach 60 Tagen weg, auch wenn die Statistik aus ist und niemand kommt.
- Tausend leere „Gefällt mir“ löschten alle echten Nachrichten. Sie werden jetzt nur gezählt.
- Zwei Spielfassungen mit verschiedenen Kampfregeln ließen sich verbinden.

Nach der Auslieferung meldet `#/admin` „Server 0.3.2“. Alle Anmeldungen sind danach einmal beendet, wenn
`ADMIN_SECRET` nicht gesetzt ist. Nachrichten und Zähler bleiben erhalten. Zeiten der Ankündigung
gelten ab Spielversion 0.8.0 in der eigenen Ortszeit; vorher eingetragene bitte einmal nachsehen.
