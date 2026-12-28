# Rechtliche Prüfung (Audit, 27. Dezember 2026)

> **Keine Rechtsberatung.** Diese Übersicht wurde ohne Anwalt erstellt und kann nicht
> feststellen, dass das Spiel „legal“ ist. Sie listet, was geprüft wurde, was in
> Ordnung scheint, welche Risiken bleiben und was der Projektinhaber entscheiden muss.
> Positionierung des Projekts: **kostenlos, nur zum Spaß, keine Monetarisierung**
> (keine Werbung, keine Käufe, keine Spenden) — das senkt das Risiko deutlich,
> beseitigt es aber nicht.

## In Ordnung / bereits vorhanden

- **Satire-Hinweis** auf dem Titelbildschirm, im Hauptmenü und unter
  „Hinweise und Quellen“ (`/impressum`): fiktive politische Satire, Figuren als
  Karikaturen, keine Zitate, keine echten Stimmen, keine Verbindung zu Parteien,
  Ämtern oder dargestellten Personen, keine Freigabe/Unterstützung durch sie.
- **Erfundene Namen** als Schalter in den Einstellungen (Standard: echte Namen).
- **Keine Monetarisierung**: kein Shop, keine Werbung, keine Spenden, keine
  Analysedienste Dritter, keine Konten (im Code geprüft). Eine eigene Zählung
  der Besuche gibt es seit 0.7.2, siehe „Entscheidungen“.
- **Darstellungsgrenzen** (siehe KNOWN_ISSUES.md): Slapstick ohne Blut, kein Krieg,
  keine Uniformen/Waffen, keine erfundenen Zitate, nichts Herabwürdigendes;
  Bundesadler/Sternenkreis bewusst nicht übernommen; keine Parteilogos im Code
  gefunden (nur eigenes „PK TV“-Zeichen, Flaggen als Dekoration).
- **Musik/SFX**: selbst erzeugt, keine Aufnahmen fremder Stimmen (ASSET_REGISTER.md).
- **Schrift/Software**: Barlow (SIL OFL 1.1), three.js/React/Router/Zustand/
  Tailwind/Workbox (MIT), Lizenztexte werden mit ausgeliefert.
- **Hände**: CC0 (Godot XR Tools). **Bewegungen**: CMU-Mocap, laut README frei
  nutzbar; gewünschter Quellenhinweis steht im Spiel.
- **Herkunft der 3D-Modelle**: Der Projektinhaber hat am 27. Dezember 2026 angegeben,
  die fünfzehn Figurenmodelle selbst mit KI-Unterstützung erstellt zu haben;
  Porträts sind Screenshots dieser Modelle (ASSET_REGISTER.md). Welches KI-Werkzeug
  und dessen Nutzungsbedingungen (v. a. kommerzielle Nutzung) sind nicht dokumentiert.
- **Online-Server**: speichert keine Namen, Eingaben oder Ergebnisse von Kämpfen und
  schreibt keine IP-Adressen ins eigene Log. Dauerhaft gespeichert werden seit 0.7.1
  Feedback-Nachrichten (bis sie gelöscht werden), Zähler und gesalzene Hashes der
  Besucherkennung (je Tag 60 Tage, für die Gesamtzahl ohne Frist).

## In 0.6.4 verbessert

- Datenschutztext korrigiert: Er behauptete „überträgt keine Daten“ — seit dem
  Online-Modus stimmt das nicht mehr. Jetzt ehrlich beschrieben: lokaler Speicher
  (Einstellungen, Spielstände, Online-Name), Vermittlungsserver Fly.io Frankfurt
  (Name, Figur, Arena, Eingaben, IP-Adresse technisch sichtbar), mögliche
  Zugriffsprotokolle von GitHub Pages und Fly.io. Das dort genannte „kein Tracking“
  gilt seit der Besucherzählung (0.7.2, 0.7.7) nicht mehr uneingeschränkt.
- Satire-Text ergänzt: Karikaturen, keine Prüfung/Freigabe/Unterstützung,
  kostenlos, keine Werbung/Käufe/Spenden.
- Neuer Abschnitt „Impressum und Kontakt“ mit **Platzhalter** (siehe unten) und
  Hinweisweg für Rechteinhaber (Prüfung/Entfernung bei begründeten Hinweisen).
- Altershinweis ergänzt: Slapstick ohne Blut, keine amtliche USK/IARC-Freigabe.

## In 0.6.6 ergänzt

- **Legal Notice** (DE/EN) unter „Hinweise und Quellen“: unabhängiges,
  fiktives satirisches Spiel; Figuren als fiktionalisierte, KI-generierte
  3D-Darstellungen öffentlicher Personen; alle Kämpfe/Szenarien fiktiv; keine
  realen Ereignisse, kein angedeutetes tatsächliches Verhalten, keine
  zugeschriebenen fiktiven Aussagen/Handlungen; keine Verbindung zu
  Politikern, Parteien, Institutionen oder Organisationen und keine
  Unterstützung/Sponsoring durch sie; keine Absicht zu verleumden, zu bedrohen
  oder falsch darzustellen; Kontext politischer Parodie und Satire.
  Der Hinweis **verdeutlicht den satirischen Kontext, ist aber keine Garantie**
  und ersetzt keine anwaltliche Prüfung (siehe Risiken unten).

## In 0.8.0 berichtigt

- Der Datenschutztext nannte den Server nur für Online-Kämpfe. Tatsächlich fragt ihn
  schon das Hauptmenü ab und zählt den Besuch. Jetzt steht dort, was wann übertragen,
  was gespeichert und wann es gelöscht wird.
- „Alle Daten löschen“ in den Einstellungen war angekündigt, aber nicht vorhanden.
- Der rechtliche Hinweis nimmt die eigene Figur der Story aus: Sie zeigt niemanden.
- Einschlagklang, Vorlage der Menüleiste, Logo und App-Symbol stehen jetzt mit ihrer
  offenen Herkunft in ASSET_REGISTER.md.

## Risiken, die bleiben

1. **Persönlichkeits-/Bildnisrecht** (§§ 22, 23 KUG, Art. 1/2 GG) und
   **Namensrecht** (§ 12 BGB): erkennbare lebende Personen mit echten Namen.
   Politische Satire ist weit geschützt, aber jeder Fall wird einzeln abgewogen;
   § 51a UrhG (Parodie/Karikatur) regelt Urheberrechte an Werken und gibt für
   sich **kein** Recht an Gesichtern oder Identität. Ein Disclaimer allein
   schützt nicht. Nicht-kommerziell + Karikatur + keine Herabwürdigung hilft.
2. **Ausländisches Recht** für Trump, Putin, Selenskyj (z. B. US Right of
   Publicity — vor allem bei kommerzieller Nutzung relevant; aktuell keine).
3. **KI-Werkzeug der Modelle undokumentiert**: Die Modelle stammen nach Angabe
   des Projektinhabers (27. Dezember 2026) von ihm selbst, erstellt mit
   KI-Unterstützung; Porträts sind Screenshots dieser Modelle. Nicht dokumentiert
   ist, welches Werkzeug es war und ob dessen Bedingungen die Nutzung (vor allem
   eine spätere kommerzielle) erlauben. Das Persönlichkeits-/Bildnisrecht der
   dargestellten Personen (Punkt 1) ändert die eigene Erstellung nicht.
4. **Marke „Political Kombat“** klingt an „Mortal Kombat“ (Warner Bros.) an;
   keine Markenprüfung erfolgt. Gestaltung/Symbol sind eigenständig.
5. **Plattformregeln** (App-Stores, CrazyGames u. ä.) sind oft strenger als das
   Gesetz; eine Entfernung nach Beschwerde ist wahrscheinlicher als ein Prozess.
6. **Impressum**: DDG § 5 verlangt Anbieterkennzeichnung für
   „geschäftsmäßige“ Telemedien; ob ein rein privates, kostenloses Projekt
   darunter fällt, ist Auslegungssache — sobald das Angebot öffentlich und
   dauerhaft ist, ist ein Impressum der sichere Weg. Es fehlt noch (Platzhalter).
7. **Altersfreigabe**: Für Stores/kommerzielle Angebote wäre USK/IARC nötig;
   für die eigene Website gibt es keine Pflicht, aber den Hinweis (jetzt da).

## Entscheidungen / Aufgaben des Projektinhabers

- [ ] **Besucherkennung**: Für „eindeutige Besucher“ legt das Spiel eine zufällige
      Kennung im Browser ab (`pk-visitor`). Zum Spielen ist sie nicht nötig. Für so
      etwas verlangt § 25 TDDDG in der Regel eine Einwilligung, und die holt das Spiel
      nicht ein. Sofort und ohne neue Fassung hilft der Schalter „Statistik“ im
      Admin-Bereich: Ist er aus, legt das Spiel bei neuen Besuchen keine Kennung mehr
      an und zählt nichts. Auf Dauer bleibt die Wahl, die Kennung wegzulassen und nur
      Besuche zu zählen oder vorher zu fragen.
- [ ] **Impressum ausfüllen**: Name, ladungsfähige Anschrift und E-Mail in
      `src/screens/CreditsScreen.tsx` (Platzhalter) eintragen — oder bewusst
      darauf verzichten und das Risiko tragen. Keine privaten Daten wurden
      ohne Rückfrage veröffentlicht.
- [x] **Herkunft der 3D-Modelle**: Projektinhaber, selbst erstellt mit
      KI-Unterstützung (Angabe vom 27. Dezember 2026), in ASSET_REGISTER.md
      eingetragen. Offen bleibt nur: welches KI-Werkzeug, dessen Bedingungen.
- [ ] Optional: **erfundene Namen als Standard** einschalten (senkt Namensrecht-
      Risiko, ändert aber den Charakter des Spiels) — aktuell nur Schalter.
- [ ] Vor jeder **Monetarisierung** (Werbung, Käufe, Spenden, Stores, Merch):
      anwaltliche Prüfung (Medienrecht) und ggf. Figuren/Namen anpassen.
- [ ] Bei einer **Beschwerde/Abmahnung**: nicht ignorieren, Inhalt ggf. schnell
      entfernen und Rat einholen.
