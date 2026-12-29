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
- **Berlin zu mehreren** (seit 0.9.1): Der Server gibt Name, Aussehen und Ort der Figur an alle weiter, die
  gleichzeitig in der Stadt sind, und speichert nichts davon. Bei einem Kampf gibt er die Eingaben an die andere
  Person weiter (seit 0.9.2). Der Datenschutztext im Spiel nennt es, und Berlin lässt sich offline spielen.
- **Online-Server**: speichert keine Namen, Eingaben oder Ergebnisse von Kämpfen und
  schreibt keine IP-Adressen ins eigene Log. Dauerhaft gespeichert werden seit 0.7.1
  Feedback-Nachrichten (bis sie gelöscht werden), Admin-Einstellungen und Zähler, nach
  Tagen geordnet 60 Tage lang. Hashes einzelner Besucher gibt es ab Server 0.3.2 nicht mehr.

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

## In 0.8.3 geändert

- **Besucherzählung ohne Kennung im Browser.** Bis 0.8.2 legte das Spiel eine zufällige
  Kennung ab. Zum Spielen war sie nicht nötig, und dafür verlangt § 25 TDDDG in der Regel
  eine Einwilligung. Jetzt speichert es für die Zählung nichts mehr und löscht die alte
  Kennung beim Start. Der Server bildet aus IP-Adresse und Browserkennung (User-Agent), die
  jede Anfrage ohnehin mitbringt, mit einem zufälligen Tagesschlüssel einen Prüfwert.
  Schlüssel und Prüfwerte liegen nur im Arbeitsspeicher und verfallen um Mitternacht (UTC),
  bei einem Neustart sofort. Gespeichert wird nur die Zahl.
- Dass es so ohne Einwilligung geht, ist vertretbar, aber **nicht gesichert und nicht
  anwaltlich geprüft**. Dafür spricht die [Bundesbeauftragte für den
  Datenschutz](https://www.bfdi.bund.de/DE/Fachthemen/Inhalte/Telemedien/Matomo.html): Wer nur
  auswertet, was beim Abruf ohnehin beim Server ankommt, fällt nach ihrer Darstellung nicht
  unter das TDDDG. Strenger ist der [Europäische
  Datenschutzausschuss](https://www.edpb.europa.eu/system/files/2024-10/edpb_guidelines_202302_technical_scope_art_53_eprivacydirective_v2_en_0.pdf)
  (Leitlinien 2/2023, Abs. 43 und 55): Auch IP-Adresse und User-Agent können darunterfallen.
  Für die kurze Verarbeitung der IP-Adresse kommt das berechtigte Interesse infrage (Art. 6
  Abs. 1 Buchst. f DSGVO). Wer ganz sichergehen will, schaltet „Statistik“ im Admin-Bereich
  aus.
- **Impressum** kommt beim Bauen dazu, aus einem Secret oder seit dem 29. Dezember 2026 aus
  einer eigenen Datei, siehe DEPLOYMENT.md, „Impressum“.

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
6. **Impressum**: § 18 Abs. 1 MStV verlangt Name und Anschrift von allen Angeboten,
   die nicht nur persönlichen oder familiären Zwecken dienen, und das trifft eine
   öffentliche Seite. § 5 DDG verlangt für geschäftsmäßige Dienste auch die
   E-Mail-Adresse. Ein Postfach reicht nach dem Leitfaden der Medienanstalten nicht. Name, Anschrift und
   E-Mail stehen seit dem 29. Dezember 2026 im Spiel. Ändern sie sich, muss das Impressum mit.
7. **Altersfreigabe**: Für Stores/kommerzielle Angebote wäre USK/IARC nötig;
   für die eigene Website gibt es keine Pflicht, aber den Hinweis (jetzt da).

## Entscheidungen / Aufgaben des Projektinhabers

- [x] **Besucherkennung**: entfällt seit 0.8.3, siehe „In 0.8.3 geändert“. Die alten
      Hashes auf dem Server verschwinden erst, wenn dort Fassung 0.3.2 läuft.
- [ ] **Server 0.3.2 ausliefern**: einmal den Schlüssel hinterlegen, siehe
      DEPLOYMENT.md, „Server für Online, Feedback und Admin“.
- [x] **Impressum ausfüllen**: Der Projektinhaber hat Name, Anschrift und E-Mail am
      29. Dezember 2026 angegeben und der Veröffentlichung im Projekt zugestimmt.
- [x] **Herkunft der 3D-Modelle**: Projektinhaber, selbst erstellt mit
      KI-Unterstützung (Angabe vom 27. Dezember 2026), in ASSET_REGISTER.md
      eingetragen. Offen bleibt nur: welches KI-Werkzeug, dessen Bedingungen.
- [ ] Optional: **erfundene Namen als Standard** einschalten (senkt Namensrecht-
      Risiko, ändert aber den Charakter des Spiels) — aktuell nur Schalter.
- [ ] Vor jeder **Monetarisierung** (Werbung, Käufe, Spenden, Stores, Merch):
      anwaltliche Prüfung (Medienrecht) und ggf. Figuren/Namen anpassen.
- [ ] Bei einer **Beschwerde/Abmahnung**: nicht ignorieren, Inhalt ggf. schnell
      entfernen und Rat einholen.
