import type { Trade } from './workers';

/** What the robots that work are called, the stamp each of them gives, and what it says first. Offices and figures are made up. */
export const CREW: Readonly<Record<Trade, { name: string; office: string; stamp: string; hello: string }>> = {
  sweep: { name: 'Kehrroboter', office: 'Amt für Glanz', stamp: 'Glanz', hello: 'Ich mache den Boden so sauber, dass sich jeder Politiker darin sehen kann. Nicht jeder möchte das.' },
  lamp: { name: 'Lampenputzer', office: 'Lichtamt', stamp: 'Licht', hello: 'Ich putze die Laternen. Oben wird es heller. Ob es auch unten ankommt, prüft eine Kommission.' },
  vote: { name: 'Wahlhelfer', office: 'Amt für Mehrheiten', stamp: 'Wahl', hello: 'Die Urne ist offen, die Frage ist neu, das Ergebnis steht schon fest. Möchtest Du trotzdem?' },
  office: { name: 'Bürgeramt auf Rädern', office: 'Bürgeramt', stamp: 'Amt', hello: 'Guten Tag. Ohne Nummer darf ich Dich nicht begrüßen. Zieh bitte eine.' },
  demo: { name: 'Demo-Roboter', office: 'Büro für spontane Demos', stamp: 'Demo', hello: 'Ich demonstriere beruflich. Such Dir einen Spruch aus, ich trage ihn mit voller Überzeugung.' },
};
/** What was lying in the street. */
export const LOST: readonly string[] = [
  'Ein Wahlversprechen. Kaum benutzt, noch in der Folie.',
  'Ein Rettungsschirm. Lässt sich öffnen, aber nur für Banken.',
  'Ein Stück Kompromiss. Beide Seiten sagen, es gehört der anderen.',
  'Ein roter Faden. Er passt zu keiner Rede aus diesem Jahr.',
  'Zwei Gesprächsfäden, völlig verknotet. Vermutlich Koalition.',
  'Eine rote Linie. Jemand hat sie schon dreimal verschoben.',
  'Ein Haushaltsloch. Ich habe drum herum gekehrt.',
  'Ein Rückgrat, Größe S. Im Fundbüro liegen noch viele.',
  'Eine Digitalstrategie. Auf Papier, doppelt gelocht.',
  'Ein Sommerloch, mitten im Winter. Die Zeitungen wollen es zurück.',
];
/** What it says about light. */
export const SHINES: readonly string[] = [
  'Licht an! Die Rechnung geht an eine Behörde, die es noch nicht gibt.',
  'Früher brauchte man dafür drei Leute und einen Antrag. Heute nur noch den Antrag.',
  'Jetzt leuchtet der ganze Platz. Bitte nicht dem Rechnungshof sagen.',
  'So hell war es hier zuletzt, als jemand versehentlich die Wahrheit gesagt hat.',
  'Erleuchtung auf Knopfdruck. Im Plenarsaal hat der Knopf leider nicht funktioniert.',
];
/** What is put to the vote: the question, and the two answers. */
export const POLLS: readonly (readonly [ask: string, yes: string, no: string])[] = [
  ['Soll der Montag abgeschafft werden?', 'Ja, sofort', 'Erst nach dem Wochenende'],
  ['Sollen Sitzungen verboten werden, in denen Sitzungen geplant werden?', 'Ja, unbedingt', 'Das klären wir in einer Sitzung'],
  ['Soll das Faxgerät Weltkulturerbe werden?', 'Ja, per Fax', 'Nein, es ist noch im Dienst'],
  ['Brauchen Politiker eine Gebrauchsanweisung?', 'Ja, mit Bildern', 'Es gibt eine, niemand liest sie'],
  ['Soll der Flughafen noch einmal eröffnet werden, weil es so schön lange gedauert hat?', 'Ja, in 14 Jahren', 'Einmal reicht'],
  ['Wer soll das alles bezahlen?', 'Die anderen', 'Die Zukunft'],
  ['Soll jede Rede nach drei Minuten automatisch enden?', 'Nach zwei', 'Nach dem ersten Satz'],
  ['Zählt Enthaltung als Sport?', 'Ja, Ausdauer', 'Ich enthalte mich'],
];
export const COUNTED: readonly string[] = ['Das ist die höchste Wahlbeteiligung seit der Erfindung des Kopierers.', 'Beide Seiten erklären sich zum Sieger. Die Koalition verhandelt schon.', 'Nachgezählt wird nicht, sonst stimmt es am Ende noch.', 'Die Umfragen hatten etwas anderes gesagt. Das sagen sie jetzt auch.'];
/** What can be applied for, and what comes of it. */
export const FORMS: readonly (readonly [form: string, granted: string])[] = [
  ['Antrag auf einen Antrag', 'Genehmigt. Der Antrag darf jetzt beantragt werden. Zieh dafür bitte eine neue Nummer.'],
  ['Ausweis für eine eigene Meinung', 'Genehmigt. Gültig werktags von 9 bis 12 Uhr. Mittwochs hast Du keine.'],
  ['Erlaubnis zum Warten', 'Genehmigt. Rückwirkend. Du hast alles richtig gemacht.'],
];
/** What the small robots carry about. */
export const PARCELS: readonly string[] = [
  'Ein Rückgrat, zur Ansicht. Geht erfahrungsgemäß zurück an den Absender.',
  'Eine Steuersenkung. Auf dem Paket steht: Nicht vor der Wahl öffnen.',
  'Dreißig Kugelschreiber mit Gesicht. Das Gesicht ist seit Sonntag nicht mehr im Amt.',
  'Ein Koalitionsvertrag. Zerbrechlich, steht drauf, auf allen sechs Seiten.',
  'Eine Brandmauer zum Selberbauen. Die Anleitung fehlt.',
  'Warme Luft, zwei Kilo. Eilig, für eine Talkshow.',
  'Ein Maulkorb, unbenutzt. Empfänger verweigert lautstark die Annahme.',
  'Ein kalter Döner. Der ist echt, bitte nicht anfassen.',
];
/** Whoever has all five stamps. */
export const DONE = 'Alle fünf Stempel! Genehmigt. Du bist jetzt Bürger erster Klasse auf Probe. Die Probezeit endet, sobald jemand das Ende genehmigt.';
export const WORKER_TEXTS: readonly string[] = [...Object.values(CREW).flatMap((c) => Object.values(c)), ...LOST, ...SHINES, ...POLLS.flat(), ...COUNTED, ...FORMS.flat(), ...PARCELS, DONE];

/** What is found once with each of them: a stamp on the routing slip. Kept with the other finds. */
export const TRADE_LIST = Object.keys(CREW) as Trade[];
export const stampOf = (trade: Trade): string => `stempel-${trade}`;
/** The slip has been handed in. */
export const SLIP = 'laufzettel';
export const STAMPED: readonly { id: string }[] = [...TRADE_LIST.map((t) => ({ id: stampOf(t) })), { id: SLIP }];
/** Somebody waits for so many milliseconds until their number comes up, one before them each time; and then it stays up for so long. */
export const WAIT = 15_000, TURN = 90_000, EACH = 3000;
