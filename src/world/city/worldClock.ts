/**
 * The Weltzeituhr on Alexanderplatz as it stands there, and what the light above it does at which time. All in metres around its middle; 0 is the ground there. x goes east, z south.
 * tools/worldclock reads the lists of this file, so they are written like JSON.
 */
export const CLOCK_Y = 2.67;
/** Radius of the column, of the drum from its middle to the middle of a field, and heights: underside at the column and at the rim, top of the lower band, of the ring with the hours, of the drum. */
export const DRUM = { column: 0.6, r: 3.1, hub: 2.74, low: 2.9, gap: 3.86, band: 4.62, top: 5.62 } as const;
/** Middle and radius of the ball of wire with the planets, and of the earth made of light. */
export const WIRE = { y: 7.78, r: 2.52 } as const, GLOBE = { y: 18.4, r: 7 } as const;
/** The fields from Greenwich eastwards, one for each hour, with the names cut into the upper and the lower band. They have stood there since 1997, whatever has been decided about some of the hours since. */
export const FIELDS = [
  [["REYKJAVIK", "DUBLIN", "LONDON", "LISSABON", "MADEIRA", "BISSAU"], ["CASABLANCA", "CONAKRY", "DAKAR", "BAMAKO", "ACCRA"]],
  [["AMSTERDAM", "BERLIN", "BRÜSSEL", "BUDAPEST", "MADRID", "PARIS", "PRAG", "STOCKHOLM", "WARSCHAU"], ["OSLO", "KOPENHAGEN", "WIEN", "BERN", "PRESSBURG", "BELGRAD", "ROM", "TUNIS", "KINSHASA"]],
  [["HELSINKI", "RIGA", "TALLINN", "WILNA", "MINSK", "KIEW", "BUKAREST", "SOFIA", "NIKOSIA"], ["ANKARA", "ISTANBUL", "ATHEN", "TEL AVIV", "JERUSALEM", "BEIRUT", "DAMASKUS", "KAIRO", "KAPSTADT"]],
  [["MURMANSK", "ST.PETERSBURG", "MOSKAU"], ["TEHERAN +30'", "BAGDAD", "ADEN", "SANAA", "ADDIS ABEBA", "MOGADISCHU", "DARESSALAM", "ANTANANARIVO", "KUWAIT"]],
  [["NISCHNIJ", "NOWGOROD", "", "WOLGOGRAD", "BAKU", "TIFLIS", "ERIWAN"], ["KABUL +30'", "MAURITIUS"]],
  [["JEKATERINBURG", "ASCHGABAT", "BISCHKEK", "DUSCHANBE"], ["NEU DELHI +30'", "KARATSCHI", "COLOMBO +30'"]],
  [["OMSK", "ALMATY", "TASCHKENT", "NOWOSIBIRSK"], ["RANGUN +30'", "DHAKA"]],
  [["KRASNOJARSK"], ["HANOI", "BANGKOK", "PHNOM PENH", "JAKARTA"]],
  [["IRKUTSK", "", "ULAN BATOR"], ["PEKING", "SHANGHAI", "MANILA", "PERTH", "HONGKONG", "KUALA LUMPUR", "SINGAPUR"]],
  [["JAKUTSK"], ["PJÖNGJANG", "TOKIO", "SEOUL"]],
  [["CHABAROWSK", "WLADIWOSTOK"], ["SYDNEY", "CANBERRA", "MELBOURNE"]],
  [["MAGADAN"], ["SALOMONEN", "NEUKALEDONIEN"]],
  [["KAMTSCHATKA"], ["FIDSCHI", "WELLINGTON"]],
  [["ALEUTEN"], ["SAMOA"]],
  [["HONOLULU"], ["TAHITI"]],
  [["ANCHORAGE"], []],
  [["VANCOUVER", "SEATTLE", "SAN FRANCISCO", "LOS ANGELES"], []],
  [["EDMONTON", "CALGARY", "DENVER"], []],
  [["WINNIPEG", "CHICAGO", "HOUSTON", "NEW ORLEANS"], ["MEXIKO-STADT", "GUATEMALA", "MANAGUA", "SAN JOSE"]],
  [["MONTREAL", "OTTAWA", "BOSTON", "NEW YORK", "WASHINGTON"], ["HAVANNA", "PANAMA", "BOGOTA", "QUITO", "LIMA"]],
  [["HALIFAX"], ["CARACAS", "LA PAZ", "ASUNCION", "SANTIAGO.CHILE"]],
  [["WESTGRÖNLAND"], ["BRASILIA", "RIO DE JANEIRO", "SAO PAULO", "MONTEVIDEO", "BUENOS AIRES"]],
  [["OSTGRÖNLAND"], []],
  [["AZOREN"], ["KAP VERDE"]]
] as const;
/** Where field `k` looks: the angle from east over south, as Math.atan2( z, x ). The next one stands to the right for whoever looks at it from outside, and Berlin looks to the south-south-east. */
export const fieldAt = (k: number): number => (5.5 - k) * Math.PI / 12;

/** The cities on the earth of light: name, latitude, longitude, and by whose clocks they live. */
export const CITIES = [
  ["LONDON", 51.5, -0.1, "Europe/London"], ["BERLIN", 52.5, 13.4, "Europe/Berlin"], ["ATHEN", 38, 23.7, "Europe/Athens"], ["MOSKAU", 55.75, 37.6, "Europe/Moscow"], ["DUBAI", 25.2, 55.3, "Asia/Dubai"], ["TASCHKENT", 41.3, 69.2, "Asia/Tashkent"],
  ["DHAKA", 23.8, 90.4, "Asia/Dhaka"], ["BANGKOK", 13.75, 100.5, "Asia/Bangkok"], ["PEKING", 39.9, 116.4, "Asia/Shanghai"], ["TOKIO", 35.7, 139.7, "Asia/Tokyo"], ["BRISBANE", -27.5, 153, "Australia/Brisbane"], ["SYDNEY", -33.9, 151.2, "Australia/Sydney"],
  ["FIDSCHI", -18.1, 178.4, "Pacific/Fiji"], ["SAMOA", -14.3, -170.7, "Pacific/Pago_Pago"], ["HONOLULU", 21.3, -157.9, "Pacific/Honolulu"], ["ANCHORAGE", 61.2, -149.9, "America/Anchorage"], ["LOS ANGELES", 34, -118.2, "America/Los_Angeles"],
  ["DENVER", 39.7, -105, "America/Denver"], ["CHICAGO", 41.9, -87.6, "America/Chicago"], ["NEW YORK", 40.7, -74, "America/New_York"], ["CARACAS", 10.5, -66.9, "America/Caracas"], ["RIO DE JANEIRO", -22.9, -43.2, "America/Sao_Paulo"], ["NUUK", 64.2, -51.7, "America/Nuuk"], ["AZOREN", 37.7, -25.7, "Atlantic/Azores"],
  ["PARIS", 48.9, 2.35, "Europe/Paris"], ["ROM", 41.9, 12.5, "Europe/Rome"], ["KAIRO", 30, 31.2, "Africa/Cairo"], ["NAIROBI", -1.3, 36.8, "Africa/Nairobi"], ["KAPSTADT", -33.9, 18.4, "Africa/Johannesburg"], ["LAGOS", 6.5, 3.4, "Africa/Lagos"], ["AGRA", 27.2, 78, "Asia/Kolkata"], ["SINGAPUR", 1.35, 103.8, "Asia/Singapore"], ["AUCKLAND", -36.8, 174.8, "Pacific/Auckland"]
] as const;
export type CityName = (typeof CITIES)[number][0];
/** So many of them, one for each hour of the day as it is in winter, run around the earth on the band. */
export const ON_BAND = 24;
/** What the light can turn into: the city, and what it is famous for. All of it was built by people who have been dead for more than seventy years. tools/worldclock/figures.py makes them in this order. */
export const SIGHTS = [
  ["PARIS", "EIFFELTURM"], ["KAIRO", "PYRAMIDEN"], ["PEKING", "HIMMELSTEMPEL"], ["BERLIN", "BRANDENBURGER TOR"], ["NEW YORK", "EMPIRE STATE BUILDING"], ["AGRA", "TAJ MAHAL"], ["LONDON", "BIG BEN"],
  ["ROM", "KOLOSSEUM"], ["TOKIO", "PAGODE VON ASAKUSA"], ["MOSKAU", "BASILIUS-KATHEDRALE"], ["SYDNEY", "HAFENBRÜCKE"], ["ATHEN", "PARTHENON"], ["RIO DE JANEIRO", "ZUCKERHUT"]
] as const satisfies readonly (readonly [CityName, string])[];

const clocks = new Map<string, Intl.DateTimeFormat>();
/** What people there read on their clocks: hours with their fraction, day, month and year. */
export function local(now: number, zone: string): { hour: number; day: number; month: number; year: number } {
  let f = clocks.get(zone); if (!f) clocks.set(zone, f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }));
  const got: Record<string, number> = {}; for (const { type, value } of f.formatToParts(now * 1000)) got[type] = Number(value);
  return { hour: got.hour + got.minute / 60 + (now % 60) / 3600, day: got.day, month: got.month, year: got.year };
}
export const clockText = (now: number, zone: string): string => { const { hour } = local(now, zone), m = Math.floor(hour * 60 + 1e-6); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
/** How far the ring with the hours has to be turned so that every field shows its hour; the 24 is made looking east. It follows the clocks of Berlin, summer or winter, as the one on the square does. */
export const ringTurn = (now: number): number => { const berlin = 1, hour = local(now, 'Europe/Berlin').hour; return fieldAt(berlin) + (hour * Math.PI) / 12; };
/** Where the sun stands above the earth: latitude and longitude in radians. */
export function sun(now: number): [number, number] {
  const day = now / 86400, year = (day - 10957.5) / 365.2422, b = 2 * Math.PI * (year - 80 / 365), early = (9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)) / 1440; // a sundial is up to a quarter of an hour ahead or behind
  return [-0.4091 * Math.cos(2 * Math.PI * (year + 0.0277)), Math.PI - 2 * Math.PI * ((day % 1) + early)];
}

/** Seconds from one great show to the next; it begins `EARLY` before the full five minutes, with the last ten counted down. */
export const CYCLE = 300, EARLY = 13, COUNT = 10, BUILD = 7, STAYS = 44, HOME = 7;
export type Stage = 'earth' | 'gather' | 'count' | 'burst' | 'sight' | 'home';
export interface Moment {
  stage: Stage; /** seconds since this stage began */ t: number; /** seconds since the last full minute */ minute: number; /** what is counted down */ digit: number;
  /** what the light becomes in this show: one of SIGHTS, or words */ sight: number; words: string; /** the city whose show it is */ city: CityName; /** a new year has begun there */ year: number;
}
type Plan = Pick<Moment, 'sight' | 'words' | 'city' | 'year'> & { readonly turn: number };
let plan: Plan | null = null;
/** Whose turn it is in a show; the calendars of the whole world are asked only once for each. */
function planned(turn: number): Plan {
  if (plan?.turn === turn) return plan;
  const at = turn * CYCLE, berlin = local(at, 'Europe/Berlin'), i = ((turn % SIGHTS.length) + SIGHTS.length) % SIGHTS.length;
  // on the full hour it is the turn of the city where a new day begins; the first hour of a year belongs to Berlin
  const mid = at % 3600 === 0 ? CITIES.slice(0, ON_BAND).find(([, , , zone]) => local(at, zone).hour < 0.01) : undefined, there = mid && local(at, mid[3]);
  const year = berlin.month === 1 && berlin.day === 1 && berlin.hour < 1 ? { city: 'BERLIN' as const, year: berlin.year } : mid && there?.month === 1 && there.day === 1 ? { city: mid[0], year: there.year } : null, own = mid ? SIGHTS.findIndex(([c]) => c === mid[0]) : i;
  return plan = { turn, ...(year ? { ...year, sight: -1, words: String(year.year) } : { city: mid?.[0] ?? SIGHTS[i][0], year: 0, sight: own, words: own < 0 ? mid![0] : '' }) };
}
/** What the light does at this time. It depends on nothing but the time, so everybody sees the same. */
export function moment(now: number): Moment {
  const turn = Math.floor((now + EARLY) / CYCLE), t = now - turn * CYCLE, { sight, words, city, year } = planned(turn);
  const stage: Stage = t < -COUNT ? 'gather' : t < 0 ? 'count' : t < BUILD ? 'burst' : t < STAYS ? 'sight' : t < STAYS + HOME ? 'home' : 'earth', from = { gather: -EARLY, count: -COUNT, burst: 0, sight: BUILD, home: STAYS, earth: STAYS + HOME }[stage];
  return { stage, t: t - from, minute: ((now % 60) + 60) % 60, digit: stage === 'count' ? Math.ceil(-t) : 0, sight, words, city, year };
}
