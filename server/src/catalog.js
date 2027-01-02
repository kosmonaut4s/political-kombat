// Everything about the economy that is a number or a name and not a rule: prices, rewards, limits, the things in the shop, and where it stays quiet.

export const START = 100, /** most that is taken over from the browser */ TAKE_OVER = 2000;
/** Credits the claims nobody can check may bring on one day, all kinds together. */
export const DAY_CAP = 1000;
/** `win`, `loss`: as in CREDITS of src/store/wallet.ts. `gap`: seconds since the last win of any kind. `day`: wins a day. */
export const FIGHTS = {
  fight: { win: 10, loss: 0, gap: 20, day: 60 }, boss: { win: 30, loss: 0, gap: 40, day: 15 }, rival: { win: 25, loss: 0, gap: 30, day: 25 }, player: { win: 20, loss: 0, gap: 30, day: 25 },
  provoked: { win: 25, loss: 15, gap: 20, day: 20 }, offered: { win: 25, loss: 15, gap: 20, day: 20 }, attacked: { win: 35, loss: 10, gap: 20, day: 15 }, arena: { win: 40, loss: 15, gap: 30, day: 10 }, masked: { win: 120, loss: 45, gap: 40, day: 4 },
  street: { win: 8, loss: 15, gap: 5, day: 40 }, /** `each`: seconds between two of them */ fest: { win: 40, loss: 0, gap: 0, day: 12, each: 300 }, tough: { win: 40, loss: 15, gap: 10, day: 10 }, file: { win: 30, loss: 0, gap: 5, day: 40 }, /** the story of the light, src/world/guide/tale.ts */ tale: { win: 60, loss: 0, gap: 5, day: 5 }, set: { win: 100, loss: 0, gap: 5, day: 5 },
};
/** The odd things of src/world/guide/eggs.ts: district, x, z, and the seconds of the show. */
export const EGGS = {
  telefon: ['nord', -557.5, -512.5, 9.5], nummer: ['nord', 90, -755, 9.5], vorhang: ['nord', 2229, -818.5, 10], tuer: ['nord', 1700, -605, 10], gully: ['mitte', 280, 297.5, 9.5],
  statue: ['mitte', -550, -107.5, 8], ausrede: ['mitte', 690, 35, 10], wahl: ['mitte', 155, 840, 9.5], ente: ['mitte', 1270, 65, 9], briefe: ['mitte', -227.5, 977.5, 9.5],
  uhr: ['ost', 2307.5, -345, 9], huetchen: ['ost', 1987.5, 32.5, 10], ableger: ['ost', 2037.5, -112.5, 10], schranke: ['sued', 846, 2322.5, 9], stoepsel: ['sued', 2405, 1915, 10.5],
  funkloch: ['sued', 287.5, 2175, 11], zwerge: ['west', -695, 392.5, 9.5], pfand: ['west', -1945, 447.5, 10], feder: ['west', -1542.5, 85, 10], disco: ['west', -1410, 2145, 11],
};
/** The golden piggy bank of src/world/guide/fests.ts: seconds of the clock, metres, and the squares with x, z and how far they reach. */
export const FEST = { every: 448, begins: 75, lasts: 180, after: 9, gap: 1.5, beside: 14, /** seconds from one file to the next, and how long each is there, in the air and on the ground */ sheet: { every: 1.1, stays: 17.5 }, /** whether it rains files in this one, or is a vote, as `kindOf` there says */ files: (n) => n % 5 === 1, votes: (n) => n % 5 === 3, /** seconds a law holds */ holds: 600, goal: (people) => 4 + 6 * Math.max(1, Math.min(8, people)) };
export const SQUARES = [[-332, 34, 53], [-51, 996, 41], [1428, 281, 44], [2334, -214, 53], [-558, -332, 47], [802, 2336, 46], [2430, 1962, 48], [-1676, 2003, 36], [-1300, 502, 50]];
/** The door that has won, as `resultOf` in src/world/guide/vote.ts: yes, no or abstention. */
export const resultOf = ([yes, no, none]) => (none > yes && none > no ? 2 : yes > no ? 0 : 1);
/** The show at a moment in milliseconds: its number, when it has begun, and where; null when there is none. */
export function festOn(now) {
  const n = Math.floor(now / 1000 / FEST.every), began = (n * FEST.every + FEST.begins) * 1000, [x, z, r] = SQUARES[(n * 4) % SQUARES.length];
  return now >= began && now < began + (FEST.lasts + FEST.after) * 1000 ? { n, began, x, z, r } : null;
}
/** The secret files of src/world/guide/guide.ts, and the odd things: each of them once. */
export const FILES = ['tor', 'reichstag', 'kanzleramt', 'spree', 'tiergarten', 'sony', 'leipziger', 'linden', 'friedrichstrasse', 'gendarmenmarkt', 'museumsinsel', /* the club below the U6 */ 'abstellgleis', ...Object.keys(EGGS)];
/** What there is only once for each player, and what it can be: a find, and the reward for all odd things of a district, and the end of the story. */
export const ONCE = { file: FILES, set: [...new Set(Object.values(EGGS).map(([set]) => `satz-${set}`)), /* everything repaired there, as DISTRICTS in src/world/city/life.ts */ 'licht-alexanderplatz', 'licht-potsdamer', 'licht-regierung'], tale: ['licht', /* all briefcases of the lobby */ 'lobby'] };
/** What the robots ask for, as PRICE in src/world/guide/guide.ts, and what food in the street costs, as FOOD in src/world/play/food.ts. */
export const PRICES = { tip: 5, tour: 10, rival: 10, file: 20, energy: 30, taxi: 40, vending: 5, stall: 10, /* the rocket, as `price` and FUEL in src/world/rocket/plan.ts */ 'rocket-steuerung': 120, 'rocket-kapsel': 250, 'rocket-fuel': 40 };
export const JOBS = ['parcel', 'race', 'sign', 'lost', 'rally', 'drift', 'taxi', 'photo', 'drone', 'clues', 'deal', 'speech', 'hours'], JOB = { pay: 30, least: 10_000, most: 15 * 60_000, day: 20 };

export const TOP_LEVEL = 50;
/** 100 points for level 2, 400 for level 3, 900 for level 4 and so on. */
export const levelOf = (xp) => Math.min(TOP_LEVEL, 1 + Math.floor(Math.sqrt(xp / 100)));
export const xpFor = (level) => 100 * (level - 1) ** 2;
/** From here on somebody can sell things and publish missions. */
export const TRADE_LEVEL = 2;
/** Deals (things sold, missions paid) between the same two profiles on one day. */
export const PAIR_DAY = 3;

export const WORN = ['skin', 'colour', 'pattern', 'accessory', 'emote', 'title'];
const thing = (id, kind, name, price, level, trade, effect) => Object.freeze({ id, kind, name, price, level, trade, ...(effect && { effect }) });
/** Only looks and convenience: nothing here changes a fight. `effect` is what the game makes of an upgrade. */
export const ITEMS = [
  thing('skin-aktenwolf', 'skin', 'Aktenwolf', 600, 3, true), thing('skin-amtsschimmel', 'skin', 'Amtsschimmel', 900, 5, true), thing('skin-stempelritter', 'skin', 'Stempelritter', 1200, 7, true), thing('skin-neonbaer', 'skin', 'Neonbär vom Dienst', 1800, 10, true),
  thing('farbe-beamtenbeige', 'colour', 'Beamtenbeige', 80, 1, true), thing('farbe-haushaltsloch', 'colour', 'Haushaltslochschwarz', 150, 1, true), thing('farbe-ampelstoerung', 'colour', 'Ampelstörung', 250, 3, true), thing('farbe-spreegruen', 'colour', 'Spreegrün, ungefiltert', 120, 1, true),
  thing('muster-karo', 'pattern', 'Kleinkariert', 100, 1, true), thing('muster-durchschlag', 'pattern', 'Dreifacher Durchschlag', 220, 2, true), thing('muster-funkloch', 'pattern', 'Funklochmuster', 300, 3, true), thing('muster-baustelle', 'pattern', 'Ewige Baustelle', 400, 4, true),
  thing('zubehoer-aktenkoffer', 'accessory', 'Aktenkoffer ohne Inhalt', 200, 1, true), thing('zubehoer-warnweste', 'accessory', 'Warnweste der Zuständigkeit', 260, 2, true), thing('zubehoer-aluhut', 'accessory', 'Hut gegen Durchzug', 350, 3, true), thing('zubehoer-faxgeraet', 'accessory', 'Tragbares Faxgerät', 500, 4, true), thing('zubehoer-pfandkrone', 'accessory', 'Krone aus Pfandflaschen', 1500, 9, true),
  thing('emote-schulterzucken', 'emote', 'Nicht zuständig', 90, 1, true), thing('emote-stempeln', 'emote', 'Abgestempelt', 160, 2, true), thing('emote-warteschlange', 'emote', 'Nummer ziehen', 210, 2, true), thing('emote-jubel', 'emote', 'Antrag genehmigt', 320, 4, true), thing('emote-nickerchen', 'emote', 'Sitzungsschlaf', 280, 3, true),
  thing('titel-sachbearbeiter', 'title', 'Sachbearbeitung für alles', 100, 2, false), thing('titel-ausschuss', 'title', 'Vorsitz im Ausschussausschuss', 500, 5, false), thing('titel-vertagt', 'title', 'Meister der Vertagung', 800, 8, false), thing('titel-legende', 'title', 'Legende des Bürgeramts', 2500, 15, false),
  thing('plus-akku', 'upgrade', 'Großer Akku', 700, 3, false, { energy: 25 }), thing('plus-taxi', 'upgrade', 'Taxi ohne Umleitung', 800, 4, false, { taxi: 25 }), thing('plus-idee', 'upgrade', 'Sechster Zettel im Ideenkasten', 400, 2, false, { ideas: 1 }),
];
export const itemOf = (id) => ITEMS.find((i) => i.id === id);

export const OFFER = { days: 7, each: 10, all: 20_000, page: 20 };
export const priceRange = (item) => [Math.max(2, Math.ceil(item.price / 5)), item.price * 2];
/** 5 %, at least 1. In whole numbers, so that nothing is lost or made by rounding. */
export const feeOf = (price) => Math.max(1, Math.floor(price / 20));

/** An arena belongs to whoever pays `price` for `days`; in the last `early` days, or later, the owner may pay again. Of every `fee` the owner gets `share`: from the same visitor `each` times a day, and at most `cap` a day. */
export const ARENA = { price: 800, days: 7, early: 2, fee: 10, share: 8, each: 3, cap: 240 };
/** The same as in src/world/city/arenas.ts. The name is German, the client translates it. */
export const ARENAS = [
  { id: 'plenum', name: 'Plenum im Freien' }, { id: 'kolonnade', name: 'Kolonnade der Zuschüsse' }, { id: 'sparpaket', name: 'Das Sparpaket' }, { id: 'aktenregen', name: 'Aktenregen' },
  { id: 'schwebezeit', name: 'Schwebezeit' }, { id: 'umspannwerk', name: 'Umspannwerk 36' }, { id: 'gleis-null', name: 'Gleis 0' }, { id: 'rampenlicht', name: 'Rampenlicht' },
  { id: 'gegenwind', name: 'Gegenwind' }, { id: 'ladepark', name: 'Ladepark Energiewende' },
];

/** Copied from MEMORIAL (src/world/city/format.ts), WAR_MEMORIAL, WAR_PLAN.quiet and STILL (src/world/city/places.ts): memorials and churches. */
const MEMORIAL = { x0: -200, z0: 485, x1: 70, z1: 645, r: 60 };
const STILL = [
  [-473.4, 252.4, 70], [1132, 152, 44], [1020, 300, 30], [893, 533, 38], [911, 718, 38], [1082, 386, 34], [1261, 375, 36], [1505, 26, 75], [331, 1386, 140], [1234, 1309, 30], [1668, -275, 34],
  [1931, -130, 50], [1942, 286, 42], [2315, 270, 36], [2293, 114, 38], [56, 1545, 30], [1070, 1721, 26], [1836, 1677, 34], [2424, 1657, 32], [2460, 1402, 30],
];
/** Whether a mission may lead here; `BESIDE`: whoever does one stands up to so many metres away from its place. */
const BESIDE = 15;
export const calm = (x, z) => Math.hypot(Math.max(MEMORIAL.x0 - x, 0, x - MEMORIAL.x1), Math.max(MEMORIAL.z0 - z, 0, z - MEMORIAL.z1)) < MEMORIAL.r + BESIDE || STILL.some(([sx, sz, r]) => Math.hypot(x - sx, z - sz) < r + BESIDE);

const DAY = 86_400_000;
export const dayStart = (ms) => ms - (ms % DAY);
/** The week by ISO 8601 (UTC): it belongs to the year its Thursday lies in. */
export function weekOf(ms) {
  const from = dayStart(ms) - ((new Date(ms).getUTCDay() + 6) % 7) * DAY, thursday = new Date(from + 3 * DAY), year = thursday.getUTCFullYear();
  const n = 1 + Math.floor((thursday - Date.UTC(year, 0, 1)) / (7 * DAY));
  return { id: `${year}-W${String(n).padStart(2, '0')}`, n: Math.round(from / (7 * DAY)), from, until: from + 7 * DAY };
}
/** What everybody works on together, one after the other. A job counts `job`, a paid mission `mission`. */
export const CHALLENGES = [
  { id: 'botendienst', name: 'Berlin liefert, notfalls zu Fuß', goal: 60, job: 1, mission: 0 },
  { id: 'auftragslage', name: 'Die Auftragslage verbessern', goal: 15, job: 0, mission: 1 },
  { id: 'alle-zusammen', name: 'Große Koalition der Fleißigen', goal: 90, job: 1, mission: 3 },
];
export const EVENT = { /** points somebody needs of their own */ least: 3, pay: 100, top: 20, mission: 3 };
