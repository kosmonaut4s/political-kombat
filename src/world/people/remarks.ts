/** What people in the street say in passing, at most 48 letters. Berlin, politics and habits; nobody real is quoted. The German text is the key of the translation. */
export const REMARKS: readonly string[] = [
  'Das Taxi kommt gleich. Seit 2019.',
  'Bürgeramt? Nächster freier Termin: 2047.',
  'Die S-Bahn fährt heute planmäßig nicht.',
  'Der BER ist fertig. Mein Koffer noch nicht.',
  'Schuldenbremse? Bei mir klemmt die auch.',
  'Gegen Regen hilft nur ein Antrag.',
  'Digitalisierung? Mein Fax steht auch im Regen.',
  'Die Koalition hält. Die Frage ist nur, was.',
  'Neuwahl? Mein Plakat hängt noch vom letzten Mal.',
  'Drei Zimmer, Küche, Warteliste.',
  'Der Ausschuss tagt. Nachts tagt er auch.',
  'Es gibt einen Plan. Er liegt im Entwurf vor.',
  'Das ist kein Loch. Das ist Tradition.',
  'Fliegende Autos. Aber die U8 hat Verspätung.',
  'Ich warte auf den Bus. Und auf Reformen.',
  'Die Zukunft hatte ich mir trockener vorgestellt.',
  'Hologramme gehen. Der Drucker im Amt nicht.',
  'Mein Kiez ist jetzt ein Geschäftsmodell.',
  'Erst war hier Freifläche. Jetzt ist es Rendite.',
  'Ich steh nicht an. Ich steh hier nur so.',
  'Der Radweg hört da vorne auf. Einfach so.',
  'Berliner Luft. Jetzt mit Nachkommastellen.',
  'Zurückbleiben, bitte! Das war die Rentenreform.',
  'Ist das Kunst, oder kann das der Senat?',
  'Eine Arbeitsgruppe prüft gerade den Regen.',
  'Das Formular gibt es nur online. Also gar nicht.',
  'Ich hab gewählt. Umtausch ausgeschlossen.',
  'Eine Drohne! Bestimmt mein Paket vom März.',
  'Der Späti ist die letzte stabile Institution.',
  'Hier war mal ein Funkloch. Schön war das.',
  'Die Ampel? Welche denn?',
  'Sondervermögen müsste man heißen.',
  'Talkshow heute? Ich schlaf auch so ein.',
  'Zuständig ist immer das andere Fenster.',
  'Tempo dreißig. Auch bei den Entscheidungen.',
  'Das Klima wandelt sich. Der Fahrplan nicht.',
  'Wir müssen reden. Steht im Koalitionsvertrag.',
  'Bürokratieabbau? Dafür fehlt das Formular.',
  'Ich bin nicht zu spät. Ich bin Deutsche Bahn.',
  'Der Haushalt hat ein Loch. Ich hab zwei.',
  'Aussitzen kann ich auch. Im Stehen sogar.',
  'Heute alles neu. Außer der Brücke.',
];
/** What somebody says whom the player has run into. */
export const BUMPED: readonly string[] = [
  'Vorsicht! Hier gilt rechts vor links.',
  'Drängeln ist Ländersache.',
  'Nur kein Stress. Ist ja kein Wahlkampf.',
  'Das klärt jetzt der Vermittlungsausschuss.',
  'Abstand! Den hab ich mir mühsam angewöhnt.',
  'Dit war mein Fuß, wa.',
  'Ich stand hier zuerst. Mit Nummer.',
  'Einspruch!',
];

/** What people call out to a player whom they like, and to one whom they have had enough of, see guide/poll.ts. */
export const LIKED: readonly string[] = ['Sie würde ich sogar zweimal wählen!', 'Da! Jemand, der was macht!', 'Weiter so! Endlich ohne Ironie.', 'Ein Foto! Meine Mutter glaubt mir das nie!', 'Sie haben meine Stimme. Und mein Pfand.', 'Endlich mal jemand ohne Arbeitskreis!', 'Moin! Im Fernsehen sind Sie kleiner.'];
export const DISLIKED: readonly string[] = ['Nee. Nicht schon wieder!', 'Ich kenne Sie. Leider.', 'Dafür hab ich nicht gewählt!', 'Schnell weg, sonst will wer meine Stimme.', 'Auf der anderen Seite ist es schöner.', 'Sie? Trauen sich noch raus?', 'Ich nehme meine Stimme zurück!'];

/** What people say below the city, on the platforms and in the trains. */
export const BELOW: readonly string[] = [
  'Der Zug ist pünktlich. Ich bin misstrauisch.', 'Mein Koffer hat mehr Beinfreiheit als ich.', 'Hier unten hat der Koalitionsvertrag noch Empfang. Ich nicht.', 'Ich steige aus. Aus der Debatte, nicht aus dem Zug.',
  'Bitte alle umsteigen. Sagt der Kanzler auch immer.', 'Oben regnet es Akten. Unten nur Verspätung.', 'Psst. Ruheabteil. Seit 1902.', 'Diese Strecke wurde vor meiner Geburt geplant. Von meinem Opa.',
  'Ich fahre im Kreis. Wie der Ausschuss.', 'Rechts stehen, links gehen. Endlich mal klare Politik.', 'Der Aufzug kommt. In der nächsten Legislatur.', 'Mein Ticket kostet mehr als das Ziel wert ist.',
  'Nächster Halt: Feierabend.', 'Haben Sie auch ein Abo auf Baustellen?', 'Der Automat trommelt besser, als er je gedruckt hat.', 'In der Friedrichstraße brummt ein Automat. Im Takt. Auf der Rückseite.',
];

/** What somebody shouts who has been hit in the street and hits back, and what they still say on the ground. */
export const FURIOUS: readonly string[] = ['Das gibt eine Dienstaufsichtsbeschwerde!', 'Na warte! Ohne Tagesordnung!', 'Jetzt ist die Debatte eröffnet!', 'Dit haste nich umsonst jemacht!', 'Ich beantrage: Backpfeife!'];
export const BEATEN: readonly string[] = ['Ich enthalte mich.', 'Vertagt. Ich liege gut hier.', 'Antrag angenommen. Aua.', 'Der Klügere legt sich hin.', 'Das zahlt doch keine Kasse.'];

/** What passers-by say when the player provokes them (an excuse, or yes), when they ask for a duel and are not heard, when they attack and miss, and where there is no room. */
export const QUIPS: readonly string[] = ['Keine Zeit, mein Bus kommt.', 'Ich diskutiere nur schriftlich.', 'Dafür bin ich nicht zuständig.', 'Heute nicht, ich habe Rücken.', 'Nur mit Termin. Nächstes Jahr.', 'Da müsste ich erst einen Antrag stellen.', 'Ich bin im Feierabend.', 'Schönes Kostüm. Tschüss!', 'Mein Anwalt meldet sich. Vielleicht.', 'Streiten? Mit vollen Einkaufstüten?', 'Sie verwechseln mich. Hoffe ich.', 'Ich zähle bis drei und gehe. Drei.'];
export const TAKES: readonly string[] = ['Das klären wir. Nach Geschäftsordnung.', 'Sie wollen Streit? Antrag angenommen.', 'Na gut. Aber ohne Redezeitbegrenzung.', 'Endlich hört mir mal jemand zu!', 'Ich war Kreismeister im Zwischenrufen.', 'Moment, ich stelle nur die Tasche ab.', 'Das sage ich jetzt auch mal mit Fäusten.', 'Darauf warte ich seit der letzten Wahl.'];
export const OFFERS: readonly string[] = ['Sie da! Lust auf ein kleines Duell?', 'Ich fordere Sie heraus. Ganz höflich.', 'Zeit für eine Debatte mit Fäusten?', 'Mein Horoskop sagt: Heute gewinne ich.', 'Sie sehen aus, als könnten Sie verlieren.', 'Kurze Abstimmung: Sie gegen mich?', 'Ich brauche Bewegung. Sie auch?', 'Wetten, ich halte länger durch als Sie?'];
/** Somebody wants something done. */
export const ASKS: readonly string[] = ['Haben Sie Zeit? Es ist dringend. Glaube ich.', 'Sie sehen zuständig aus. Einen Moment!', 'Können Sie mir helfen? Das Amt kann es nicht.', 'Ich hätte da einen kleinen Auftrag für Sie.'];
/** And somebody does it. */
export const THANKS: readonly string[] = ['Danke! Eine Quittung gibt es leider nicht.', 'Sie sind schneller als jede Behörde!', 'Großartig. Ich warte hier. Vielleicht.'];
export const LEFT: readonly string[] = ['Dann eben nicht.', 'Schade. Schönen Abend noch!', 'Ich notiere: vertagt.', 'Auch gut. Ich habe Zeit.'];
export const WARNS: readonly string[] = ['He! Das war mein Parkplatz!', 'Sie haben vorgedrängelt! Ich habe es gesehen!', 'Sie! Sie schulden mir noch eine Antwort!', 'Stehen bleiben! Bürgersprechstunde!', 'Sie haben meinen Brief nie beantwortet!', 'Sie waren das mit dem Rednerpult!', 'Jetzt reicht es! Ich stelle einen Eilantrag!', 'Sie haben mich im Bus nicht gegrüßt!'];
export const MISSED: readonly string[] = ['Sie laufen aber schnell!', 'Das hat ein Nachspiel. Schriftlich!', 'Puh. Ich nehme den Bus.', 'Wir sehen uns im Ausschuss!'];
export const NO_ROOM: readonly string[] = ['Nicht hier. Zu eng.'];
/** The line for the player when somebody is about to attack. */
export const ALARM_TEXT = 'Achtung, Angriff! Renn weg oder stell Dich.';
