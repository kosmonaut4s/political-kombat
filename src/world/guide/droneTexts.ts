/** What the drones bring and say. Offices, figures and promises are made up. */
export const GIFT_IDS = ['crown', 'shredder', 'pig', 'typer', 'vane', 'chair', 'stamp', 'roll', 'duck', 'cone', 'folder', 'bulb'] as const;
export type GiftId = (typeof GIFT_IDS)[number];
/** The presents of an election: what is promised, and what it is. The name stands in light over it. */
export const GIFTS: Readonly<Record<GiftId, { name: string; text: string }>> = {
  crown: { name: 'MACHT AUF ZEIT', text: 'Eine Krone, nur geliehen. Rückgabe nach der Wahl, spätestens nach der übernächsten.' },
  shredder: { name: 'VOLLE TRANSPARENZ', text: 'Alle Unterlagen liegen offen. In Streifen, jeder zwei Millimeter breit.' },
  pig: { name: 'DER SPARHAUSHALT', text: 'Ein Sparschwein, innen hohl. Im Ministerium für Leere Kassen nennt man das Spielraum.' },
  typer: { name: 'DIGITALPAKT', text: 'Modernste Technik für jede Behörde. Läuft ohne Strom, ohne Netz und ohne Ergebnis.' },
  vane: { name: 'KLARE HALTUNG', text: 'Zeigt immer entschlossen dorthin, wo der Wind herkommt. Dreht sich leise.' },
  chair: { name: 'NEUE KÖPFE', text: 'Der Stuhl bleibt derselbe. Das Polster hat sich an vier Regierungen gewöhnt.' },
  stamp: { name: 'BÜROKRATIEABBAU', text: 'Ein Stempel, der bestätigt, dass ein Stempel weniger gebraucht wird. In dreifacher Ausführung.' },
  roll: { name: 'KOALITIONSVERTRAG', text: 'Dreilagig, 180 Blatt, reißfest bis zur ersten Krise.' },
  duck: { name: 'KRISENBERATER', text: 'Hört zu, nickt und geht niemals unter. Mehr haben die anderen auch nicht gemacht.' },
  cone: { name: 'INVESTITIONEN', text: 'Die Baustelle kommt sofort. Die Bauarbeiter kommen in der nächsten Wahlperiode.' },
  folder: { name: 'LÜCKENLOSE AUFKLÄRUNG', text: '412 Seiten, davon 411 geschwärzt. Auf der letzten steht: Bitte wenden.' },
  bulb: { name: 'DIE IDEE', text: 'Eine echte Idee, unbenutzt. Ein Ausschuss prüft seit sieben Jahren, ob man sie einschalten darf.' },
};
/** A drone with a parcel, in a square of 24. */
export const DRONE_ICON = 'M1.500 4.500h8v1.700h-8z M14.500 4.500h8v1.700h-8z M4.700 6.200h1.700v2.300h11.200V6.200h1.700v4.300H16v2.700H8v-2.700H4.700z M7.500 14.800h3.700v6.700H7.500z M12.800 14.800h3.700v6.700h-3.700z';
/** What stands on the desk and over the pad. */
export const PORT = 'DROHNENPORT';
export const SCREENS: readonly (readonly [string, string])[] = [[PORT, 'BITTE BERÜHREN'], ['IM ANFLUG', 'WAHLGESCHENK'], ['GELIEFERT', 'BITTE ÖFFNEN'], ['FÜR ALLE', 'NUR FÜR DICH'], ['ZURÜCK AN', 'DIE PARTEI'], ['PRESSE KOMMT', 'BITTE LÄCHELN'], ['AUF SENDUNG', 'KANAL NULL'], ['KANAL NULL', 'JETZT LIVE'], ['LICHTBILD', 'KOPF HOCH']];
/** The page of the desk for each thing that goes on, and the one with what stands over a picture that is on the air. */
export const PAGE = { free: 0, comes: 1, waits: 2, open: 3, back: 4, press: 5, air: 6, sign: 7, light: 8 } as const;
/** What the swarm draws over the square, in the order of DRONE_FIGURES. The name stands below it. */
export const LIGHT_PICTURES: readonly { name: string; text: string }[] = [
  { name: 'DIE REFORM LÄUFT', text: 'Sie läuft seit zwölf Jahren. Das Rad wurde zweimal geölt, vom Fleck kam niemand.' },
  { name: 'TURBO FÜRS LAND', text: 'Der Turbo ist gezündet. Laut ist er schon, schnell wird er nach der Ausschreibung.' },
  { name: 'DAS VERSPRECHEN', text: 'Vor der Wahl wird es größer und größer. Danach hört man es noch genau einmal.' },
  { name: 'FESTE ÜBERZEUGUNG', text: 'Fest verschraubt und frei drehbar. Die Richtung kommt täglich per Umfrage.' },
  { name: 'RÜCKTRITT JEDERZEIT', text: 'Er würde ja gehen, aber der Sessel lässt ihn nicht. Den Klebstoff hat er selbst bestellt.' },
  { name: 'DER OFFENE DIALOG', text: 'Beide reden, niemand hört zu. Die Sendung dauert vier Stunden und wird wiederholt.' },
];
/** What was written on the roofs, line by line, and what the drone says to it. One for each port. Whoever reads it has found it. */
export const ROOF_NOTES: Readonly<Record<string, { lines: readonly [string, string]; text: string }>> = {
  tor: { lines: ['WIR SIND', 'AUCH RATLOS'], text: 'Vom Kabinett aufs Dach gemalt, damit es wenigstens irgendwo ehrlich dasteht.' },
  reichstag: { lines: ['ES GIBT', 'KEINEN PLAN B'], text: 'Der Satz sollte beruhigen. Deshalb steht er nur auf dem Dach.' },
  kanzler: { lines: ['PLAN A', 'AUCH NICHT'], text: 'Nachtrag zum Dach am Reichstag. Bearbeitungszeit: vier Jahre.' },
  hbf: { lines: ['VERSPÄTUNG', 'WAR PÜNKTLICH'], text: 'Das einzige Ziel, das in diesem Jahr auf die Minute erreicht wurde.' },
  potsdamer: { lines: ['FLÄCHE FÜR', 'AUSREDEN'], text: 'Bitte nur volle Paletten abladen. Leere Ausreden nimmt der Ausschuss.' },
  checkpoint: { lines: ['BITTE NICHT', 'HOCHSCHAUEN'], text: 'Hat funktioniert. Das Dach kostet seit sechs Jahren Miete, und niemand hat gefragt.' },
  rathaus: { lines: ['DIESES DACH', 'IST BEANTRAGT'], text: 'Gebaut ist es schon. Die Genehmigung kommt, sobald es wieder abgerissen wird.' },
  alex: { lines: ['FREIES NETZ', 'AB 2049'], text: 'Kostenlos, flächendeckend und fast sicher. Bis dahin hilft lautes Rufen.' },
  buehne: { lines: ['BEIFALL', 'HIER LAGERN'], text: 'Die Rede kommt erst nächste Woche. Der Beifall wurde vorsorglich geliefert.' },
  halle: { lines: ['AKTEN TROCKNEN', 'NICHT LESEN'], text: 'Nach dem Wasserschaden im Archiv. Die Tinte ist weg, das Aktenzeichen blieb.' },
  oranien: { lines: ['SOLAR FOLGT', 'BEI SONNE'], text: 'Die Förderung ist bewilligt. Nur das Wetter hat seinen Antrag nicht unterschrieben.' },
  nolle: { lines: ['ENDLAGER FÜR', 'WAHLPLAKATE'], text: 'Sicher verwahrt für zehntausend Jahre oder bis zur nächsten Wahl.' },
};
export const noteOf = (port: string): string => `notiz-${port}`;
export const NOTES: readonly { id: string }[] = Object.keys(ROOF_NOTES).map((id) => ({ id: noteOf(id) }));
export const SCOUT_TEXTS = { rises: 'Die Kameradrohne startet …', find: 'Flieg zur Lichtsäule und halte das Dach in die Bildmitte', free: 'Dieses Dach kennst Du. Der Rundflug geht aufs Ministerium.', weak: 'Funkloch voraus. Das halbe Land kennt dieses Gefühl.' } as const;
export const LIGHT_TEXTS = { pick: 'Was soll über dem Platz leuchten? Genehmigt ist alles, gelesen hat es keiner.', comes: 'Der Schwarm steigt auf. Kopf hoch, das ist ausnahmsweise wörtlich gemeint.' } as const;
/** What one can say to the press, and what it makes of that. */
export const STATEMENTS: readonly (readonly [says: string, headline: string])[] = [
  ['Dazu sage ich nichts.', 'AUSFÜHRLICHES STATEMENT: NICHTS'], ['Das war so nie geplant.', 'ALLES LÄUFT EXAKT NACH PLAN'],
  ['Ich übernehme die volle Verantwortung.', 'VERANTWORTUNG GEFUNDEN, FINDER UNBEKANNT'], ['Am Ende entscheiden die Bürger.', 'BÜRGER ÜBERRASCHT: WIR? SEIT WANN?'],
];
/** What runs under the picture while two fight in the street, and when it is over. Who has won is for both of them to say. */
export const FIGHT_LINES: readonly string[] = ['ZWEI MEINUNGEN, VIER FÄUSTE', 'DER FAKTENCHECK FOLGT NACH DEM K. O.', 'BEIDE SEITEN SEHEN SICH VORN', 'ES WIRD GERUNGEN, AUCH UM WORTE', 'ABSTIMMUNG PER HANDZEICHEN LÄUFT', 'REDEZEIT WIRD DIESMAL NICHT BEGRENZT'], OVER_LINES: readonly string[] = ['BEIDE SPRECHEN VON EINEM ERFOLG', 'VERLIERER FORDERT NEUAUSZÄHLUNG'];
/** All of them in the order in which they stand on the sheet. */
export const HEADLINES: readonly string[] = [...STATEMENTS.map(([, h]) => h), ...FIGHT_LINES, ...OVER_LINES];
export const PRESS_TEXTS = { comes: 'Kanal Null ist unterwegs. Haare richten, Haltung suchen.', asks: 'Kanal Null ist live. Ein kurzes Statement, bitte!', made: 'Kanal Null macht daraus:', back: 'Keine Antwort ist auch eine Antwort. Kanal Null sendet drei Sondersendungen dazu.' } as const;
export const PARCEL_TEXTS = {
  hello: 'Hier landen die Wahlgeschenke. Sie sind kostenlos. Bezahlt hast Du sie schon.',
  comes: ['Dein Wahlgeschenk ist unterwegs. Diesmal kommt es wirklich, das ist neu.', 'Die Drohne fliegt los. Sie hält sich an ihr Versprechen, sie ist ja keine Politikerin.', 'Lieferung vor der Wahl garantiert. Umtausch danach ausgeschlossen.', 'Gleich da. Bitte nicht winken, sonst fragt sie nach Deiner Stimme.'],
  busy: 'Hier wird gerade geliefert. Bitte warten, Du kennst das.',
  lies: 'Da ist es. Mach es auf, bevor es jemand gegenfinanzieren will.',
  back: 'Niemand hat das Paket geöffnet. Es geht zurück an die Partei.',
  all: 'Alle zwölf Wahlgeschenke! Mehr ist nicht versprochen worden. Ab jetzt kommt für Dich die goldene Drohne.',
} as const;
/** Each present is found once. Kept with the other finds. */
export const giftOf = (id: GiftId): string => `geschenk-${id}`;
export const GIVEN: readonly { id: string }[] = GIFT_IDS.map((id) => ({ id: giftOf(id) }));
/** One that somebody does not have yet, in an order of their own; any of them once they have all. `n` counts on. */
export function nextGift(found: readonly string[], n: number): number { const left = GIFT_IDS.map((_, i) => i).filter((i) => !found.includes(giftOf(GIFT_IDS[i]))), all = left.length ? left : GIFT_IDS.map((_, i) => i); return all[(n * 7) % all.length]; }
export const DRONE_TEXTS: readonly string[] = [...Object.values(GIFTS).flatMap((g) => [g.name, g.text]), ...new Set(SCREENS.flat()), ...Object.values(PARCEL_TEXTS).flat(), ...STATEMENTS.map(([s]) => s), ...HEADLINES, ...Object.values(PRESS_TEXTS), ...LIGHT_PICTURES.flatMap((l) => [l.name, l.text]), ...Object.values(LIGHT_TEXTS), ...Object.values(ROOF_NOTES).flatMap((n) => [...n.lines, n.text]), ...Object.values(SCOUT_TEXTS)];
