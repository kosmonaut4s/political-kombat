import type { SfxId } from '@/game/audio/AudioManager';

export type EggSet = 'nord' | 'mitte' | 'ost' | 'sued' | 'west';
/** Something in the street that does more than it looks like, and that nobody is told about. No robot knows it, and the maps only roughly, for whoever has come far (see ladder.ts). */
export interface Egg {
  id: string; set: EggSet;
  /** its middle, and where its front looks to: a quarter turn is +x */ x: number; z: number; turn: number;
  /** half its width and depth, for whoever runs into it; without it one walks over it */ body?: readonly [number, number];
  title: string; /** for the page in the office, as long as it has not been found */ riddle: string; /** what the button says */ act: string; /** said when it has happened */ text: string;
  /** seconds after which it is said, and after which everything is as before */ at: number; long: number;
  /** what is heard now and then by whoever is near: sound, its pitch, how loud */ hint: readonly [SfxId, number, number];
  /** what is heard while it happens: seconds, sound, pitch, how loud */ cues: readonly (readonly [number, SfxId, number, number])[];
}
export const SETS: Readonly<Record<EggSet, string>> = { nord: 'Der Norden', mitte: 'Die Mitte', ost: 'Der Osten', sued: 'Der Süden', west: 'Der Westen' };
export const EGG_SETS = Object.keys(SETS) as EggSet[];
/** What the reward for a whole set is called where found things are kept; the server knows it as well. */
export const prizeOf = (set: EggSet): string => `satz-${set}`;

/** So often in a row, so many seconds apart. */
const beat = (from: number, n: number, gap: number, id: SfxId, rate: number, gain: number): [number, SfxId, number, number][] => Array.from({ length: n }, (_, i) => [from + i * gap, id, rate * (1 + (i % 4) * 0.12), gain]);

export const EGGS: readonly Egg[] = [
  {
    id: 'telefon', set: 'nord', x: -557.5, z: -512.5, turn: 1.96, body: [0.56, 0.56], title: 'Die Warteschleife', act: 'Abheben', at: 5.4, long: 9.5, hint: ['tick', 1.9, 0.5],
    riddle: 'Am großen Bahnhof klingelt etwas, das längst niemand mehr benutzt. Geh ran.', text: 'Du warst Nummer 4.711 in der Leitung. Jetzt bist Du durchgestellt. Leider nur räumlich.',
    cues: [[0, 'uiConfirm', 0.8, 0.6], ...beat(0.9, 12, 0.28, 'tick', 1.2, 0.35), [4.4, 'teleport', 0.8, 0.8], [8.4, 'expire', 1, 0.5]],
  },
  {
    id: 'nummer', set: 'nord', x: 90, z: -755, turn: 1.57, body: [0.28, 0.24], title: 'Nummer ziehen', act: 'Nummer ziehen', at: 5, long: 9.5, hint: ['uiMove', 0.7, 0.45],
    riddle: 'Wo Berlin seine Kranken heilt, wartet ein Zettel auf Dich. Er ist länger, als Du denkst.', text: 'Du hast die 9.000.001. Aufgerufen wird gerade die 12.',
    cues: [[0, 'uiConfirm', 1.2, 0.6], ...beat(0.3, 22, 0.24, 'tick', 0.7, 0.4), [8, 'whoosh', 1.3, 0.5]],
  },
  {
    id: 'vorhang', set: 'nord', x: 2229, z: -818.5, turn: -0.39, body: [1.05, 0.42], title: 'Der letzte Vorhang', act: 'Vorhang auf', at: 6, long: 10, hint: ['stepHall', 0.8, 0.5],
    riddle: 'Vor dem Theater im Nordosten steht ein zweites, viel kleineres. Die Hauptrolle hat ein Stempel.', text: 'Ein Stempel verbeugt sich. Das Stück hieß „Abgelehnt“ und war nach acht Sekunden vorbei. Bester Abend seit Jahren.',
    cues: [[0, 'gong', 1.6, 0.5], [0.5, 'whoosh', 0.7, 0.5], [2.3, 'land', 1.4, 0.6], [3.2, 'land', 1.4, 0.6], [4.1, 'land', 1.1, 0.8], [5, 'cheer', 1.1, 0.6], [8.6, 'whoosh', 0.7, 0.5]],
  },
  {
    id: 'tuer', set: 'nord', x: 1700, z: -605, turn: -0.39, body: [0.72, 0.22], title: 'Tür zur Tür', act: 'Tür öffnen', at: 6, long: 10, hint: ['stepHall', 1.5, 0.6],
    riddle: 'In der Gegend der vielen Höfe steht eine Tür ohne Haus. Wer sie öffnet, muss gleich noch einmal öffnen.', text: 'Hinter der Tür ist eine Tür. Ganz hinten hängt ein Schild: Bitte den Haupteingang benutzen.',
    cues: [[0.2, 'dodge', 0.7, 0.6], [1.6, 'dodge', 0.9, 0.55], [3, 'dodge', 1.15, 0.5], [4.4, 'dodge', 1.4, 0.45], [5.6, 'uiError', 1, 0.5], [8.6, 'land', 1.2, 0.6]],
  },
  {
    id: 'gully', set: 'mitte', x: 280, z: 297.5, turn: 3.14, title: 'Antrag aus der Tiefe', act: 'Deckel anheben', at: 4.5, long: 9.5, hint: ['hitMetal', 1.7, 0.14],
    riddle: 'An der großen Allee klappert ein Deckel im Boden. Darunter liegt etwas, das 1998 eingereicht wurde.', text: 'Ein verlorener Antrag steigt auf. Eingereicht 1998, ab sofort in Bearbeitung.',
    cues: [[0, 'hitMetal', 0.8, 0.35], [0.8, 'heal', 0.7, 0.7], [2.2, 'whoosh', 0.8, 0.5], [6.6, 'teleport', 1.3, 0.5], [8.6, 'hitMetal', 0.7, 0.4]],
  },
  {
    id: 'statue', set: 'mitte', x: -550, z: -107.5, turn: 1.57, body: [0.5, 0.5], title: 'Der Amtsrat', act: 'In die Augen sehen', at: 4.6, long: 8, hint: ['stepStone', 0.5, 0.5],
    riddle: 'Beim Kanzleramt steht einer aus Stein und schaut Dich nie an. Außer, Du schaust weg.', text: '„Ob ich mich bewegt habe? Das müssen Sie schriftlich belegen.“ Dann zieht er den Hut.',
    cues: [[0, 'grab', 0.5, 0.6], [1, 'stepStone', 0.4, 0.9], [2.2, 'whoosh', 0.6, 0.5], [3.6, 'uiConfirm', 0.6, 0.5], [6.6, 'land', 0.8, 0.5]],
  },
  {
    id: 'ausrede', set: 'mitte', x: 690, z: 35, turn: 0, body: [0.42, 0.42], title: 'Der Ausreden-Automat', act: 'Ausrede ziehen', at: 5, long: 10, hint: ['uiMove', 1.6, 0.4],
    riddle: 'Am Bahnhof Friedrichstraße gibt es für jede Verspätung eine Kugel.', text: 'Eine Ausrede nach Maß. Umtausch ausgeschlossen, Haftung sowieso.',
    cues: [[0, 'tick', 0.6, 0.6], [0.4, 'tick', 0.7, 0.6], [0.8, 'tick', 0.8, 0.6], [1.7, 'land', 1.8, 0.5], [2.3, 'stepStone', 1.6, 0.5], [3.4, 'combo', 1.1, 0.6]],
  },
  {
    id: 'wahl', set: 'mitte', x: 155, z: 840, turn: 1.57, body: [0.75, 0.42], title: 'Die Abstimmung', act: 'Abstimmen', at: 5.4, long: 9.5, hint: ['tick', 0.6, 0.5],
    riddle: 'Nahe dem achteckigen Platz darfst Du mitbestimmen. Das Ergebnis steht schon fest.', text: 'Ja 12 Prozent, nein 9 Prozent, vertagt 112 Prozent. Die Beteiligung war historisch.',
    cues: [[0, 'uiConfirm', 1, 0.7], ...beat(0.5, 14, 0.24, 'tick', 0.8, 0.35), [4.3, 'hitShock', 1.2, 0.3], [5, 'combo', 0.9, 0.7]],
  },
  {
    id: 'ente', set: 'mitte', x: 1270, z: 65, turn: 1.96, body: [0.36, 0.36], title: 'Die Dienstente', act: 'Drücken', at: 4.4, long: 9, hint: ['uiBack', 2, 0.35],
    riddle: 'Auf der Insel der Museen sitzt etwas Gelbes auf dem Trockenen. Nicht drücken.', text: 'Die Wasserbehörde hat ihr Budget aufgeblasen. Jetzt ist die Luft wieder raus.',
    cues: [[0, 'uiBack', 1.9, 0.8], [0.6, 'buff', 0.8, 0.6], [1.5, 'buff', 0.9, 0.6], [2.4, 'buff', 1.05, 0.7], [4, 'uiBack', 0.6, 0.9], [4.3, 'expire', 1.5, 0.8], [7.4, 'land', 1.6, 0.5]],
  },
  {
    id: 'briefe', set: 'mitte', x: -227.5, z: 977.5, turn: 1.18, body: [0.36, 0.28], title: 'Zurück an Absender', act: 'Klappe öffnen', at: 4.5, long: 9.5, hint: ['stepStone', 1.9, 0.4],
    riddle: 'Am einst verkehrsreichsten Platz Europas ist ein Kasten satt. Er nimmt nichts mehr, er gibt.', text: 'Alle Briefe kommen zurück. Es fehlt das Porto, sagt der Kasten. Seit 1987.',
    cues: [[0, 'hitMetal', 1.5, 0.2], ...beat(0.5, 16, 0.22, 'whiffLight', 1.1, 0.5), [4.2, 'whoosh', 1, 0.5]],
  },
  {
    id: 'uhr', set: 'ost', x: 2307.5, z: -345, turn: -0.79, body: [0.4, 0.4], title: 'Die Fristenuhr', act: 'Frist verlängern', at: 5, long: 9, hint: ['tick', 0.8, 0.6],
    riddle: 'Wo sich alle verabreden und niemand findet, geht eine kleine Uhr rückwärts.', text: 'Deine Frist wurde verlängert: bis gestern. Herzlichen Glückwunsch.',
    cues: [[0, 'uiStart', 0.7, 0.6], ...beat(0.3, 20, 0.2, 'tick', 1.1, 0.4), [4.4, 'gong', 1.1, 0.6]],
  },
  {
    id: 'huetchen', set: 'ost', x: 1987.5, z: 32.5, turn: 3.14, body: [0.34, 0.34], title: 'Die Wanderbaustelle', act: 'Baustelle wecken', at: 5, long: 10, hint: ['stepStone', 1.3, 0.5],
    riddle: 'Beim roten Rathaus hat die Baustelle Nachwuchs bekommen. Stör sie nicht. Oder doch.', text: 'Die Hütchen tanzen. Fertig wird hier trotzdem nichts.',
    cues: [[0, 'spawn', 1.3, 0.5], ...beat(0.8, 20, 0.4, 'stepStone', 1.5, 0.7), [4.8, 'combo', 1.2, 0.5], [9, 'land', 1.3, 0.5]],
  },
  {
    id: 'ableger', set: 'ost', x: 2037.5, z: -112.5, turn: -0.39, body: [0.42, 0.42], title: 'Der Ableger', act: 'Gießen', at: 5, long: 10, hint: ['stepWet', 1.6, 0.6],
    riddle: 'Im Schatten des höchsten Bauwerks wächst ein zweites im Blumentopf. Es hat Durst.', text: 'Der Ableger wächst. Ohne Baugenehmigung, deshalb schrumpft er gleich wieder.',
    cues: [[0, 'stepWet', 1.1, 0.9], [0.4, 'stepWet', 1.3, 0.9], [0.8, 'stepWet', 1.2, 0.9], [1.4, 'heal', 1.2, 0.7], [2.2, 'buff', 0.8, 0.6], [7.6, 'expire', 0.9, 0.6]],
  },
  {
    id: 'schranke', set: 'sued', x: 846, z: 2322.5, turn: 0.39, body: [0.3, 0.3], title: 'Schranke ohne Straße', act: 'Passierschein zeigen', at: 4, long: 9, hint: ['uiError', 0.8, 0.25],
    riddle: 'Am südlichen Tor, wo die U-Bahn oben fährt, versperrt eine Schranke rein gar nichts.', text: 'Passierschein 27b anerkannt. Du darfst jetzt offiziell außen herum gehen.',
    cues: [[0, 'hitHeavy', 1.3, 0.35], [0.8, 'uiConfirm', 0.8, 0.7], [1.3, 'whoosh', 0.5, 0.5], [2.6, 'combo', 1.1, 0.7], [7.4, 'whoosh', 0.45, 0.4], [8.4, 'land', 0.9, 0.5]],
  },
  {
    id: 'stoepsel', set: 'sued', x: 2405, z: 1915, turn: -1.18, title: 'Der Stöpsel', act: 'Stöpsel ziehen', at: 5, long: 10.5, hint: ['stepWet', 0.6, 0.7],
    riddle: 'Wo in Kreuzberg früher ein Kanal lag, steckt im Boden noch der Stöpsel.', text: 'Der Kanal ist wieder da! Für acht Sekunden. Dann kam die Bauaufsicht.',
    cues: [[0, 'grab', 0.6, 0.7], [0.5, 'uiBack', 0.4, 0.7], [1, 'heal', 0.5, 0.7], ...beat(1.4, 9, 0.7, 'stepWet', 0.6, 0.8), [8, 'expire', 0.6, 0.6], [9.6, 'land', 0.8, 0.5]],
  },
  {
    id: 'funkloch', set: 'sued', x: 287.5, z: 2175, turn: 1.57, title: 'Das Funkloch', act: 'Hineinrufen', at: 6.2, long: 11, hint: ['noEnergy', 1.4, 0.35],
    riddle: 'An der Brücke, an der die Hochbahn endet, endet auch der Empfang. Schau hinein.', text: 'Das Loch hat Deinen letzten Balken gefressen und ein Faxgerät ausgespuckt. Das nennt man Fortschritt.',
    cues: [[0, 'ooh', 0.7, 0.4], [0.6, 'teleport', 0.6, 0.7], [3.4, 'noEnergy', 0.6, 0.6], [4.6, 'hitShock', 0.7, 0.4], [5.6, 'land', 0.8, 0.8], ...beat(6.2, 7, 0.3, 'uiMove', 1.5, 0.4), [9.6, 'whoosh', 0.6, 0.5]],
  },
  {
    id: 'zwerge', set: 'west', x: -695, z: 392.5, turn: 3.14, body: [0.3, 0.3], title: 'Der Gartenausschuss', act: 'Antrag stellen', at: 5, long: 9.5, hint: ['uiMove', 0.5, 0.4],
    riddle: 'Mitten im großen Park tagt jemand, der Dir kaum bis zum Knie reicht.', text: 'Fünf Zwerge, fünf Hände, einstimmig. Worum es ging, steht im Protokoll, und das hat der Dachs.',
    cues: [[0, 'gong', 2, 0.35], ...beat(0.9, 5, 0.55, 'whiffLight', 1.3, 0.5), [4.2, 'combo', 1.3, 0.6], [5.2, 'land', 1.5, 0.4]],
  },
  {
    id: 'pfand', set: 'west', x: -1945, z: 447.5, turn: 1.57, body: [0.46, 0.46], title: 'Die Pfandsäule', act: 'Flasche dazustellen', at: 5, long: 10, hint: ['parry', 1.7, 0.16],
    riddle: 'Am Großen Stern steht eine zweite Säule. Ihr Gold bringt acht Cent das Stück.', text: 'Die kleine Goldene dreht eine Runde. Finanziert aus Pfand, also solider als der Haushalt.',
    cues: [[0, 'parry', 1.6, 0.35], [0.5, 'parry', 1.9, 0.3], [1, 'ultimate', 1.3, 0.35], [2, 'whoosh', 0.9, 0.5], [4, 'whoosh', 1, 0.5], [6, 'whoosh', 1.1, 0.5], [8.4, 'parry', 1.4, 0.35]],
  },
  {
    id: 'feder', set: 'west', x: -1542.5, z: 85, turn: -0.79, body: [0.36, 0.36], title: 'Die Unterschrift', act: 'Unterschreiben lassen', at: 6, long: 10, hint: ['dodge', 1.7, 0.3],
    riddle: 'Nicht weit vom Schloss des höchsten Amtes wartet ein Stift, der größer ist als Du.', text: 'Unterschrieben, und zwar in Luft. Rechtlich bindend, nur nicht auffindbar.',
    cues: [[0, 'whoosh', 0.8, 0.5], [1.2, 'dodge', 1.2, 0.6], [2, 'dodge', 1.4, 0.6], [2.9, 'dodge', 1.1, 0.6], [3.8, 'dodge', 1.5, 0.6], [5.2, 'finisherHit', 1.4, 0.3], [9, 'land', 1.2, 0.5]],
  },
  {
    id: 'disco', set: 'west', x: -1410, z: 2145, turn: -0.39, body: [0.4, 0.38], title: 'Akten in Bewegung', act: 'Schublade öffnen', at: 5.5, long: 11, hint: ['land', 1.7, 0.3],
    riddle: 'Am Nollendorfplatz steht ein Schrank auf der Straße. Nachts hat er Rhythmus.', text: 'Ablage P steht für Party. Der Betriebsrat hat zugestimmt, er tanzt ja mit.',
    cues: [[0, 'buff', 1, 0.6], ...beat(0.8, 18, 0.5, 'land', 1.1, 0.7), ...beat(1.05, 18, 0.5, 'tick', 1.6, 0.4), [2.8, 'combo', 1, 0.5], [4.8, 'combo', 1.2, 0.5], [6.8, 'combo', 0.9, 0.5]],
  },
];

/** Metres from which one can be used: a little further than its body is wide. */
export const EGG_REACH = 2.5;
export const eggAt = (x: number, z: number, reach = EGG_REACH): Egg | null => EGGS.reduce<Egg | null>((a, e) => { const d = Math.hypot(e.x - x, e.z - z); return d < reach && (!a || d < Math.hypot(a.x - x, a.z - z)) ? e : a; }, null);
/** Whether somebody has all of a set. */
export const whole = (found: readonly string[], set: EggSet): boolean => EGGS.every((e) => e.set !== set || found.includes(e.id));
/** What the vending machine for excuses says, one after the other. */
export const EXCUSES: readonly string[] = ['Die Akte war gerade im anderen Haus.', 'Mein Kalender ist noch in Papierform.', 'Ich war im Funkloch, und zwar freiwillig.', 'Das war vor meiner Zeit. Und danach auch.', 'Der Zug war pünktlich, darauf war ich nicht vorbereitet.', 'Das prüft gerade eine Kommission.'];
