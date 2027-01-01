/**
 * What happens in the city for everybody at the same time, every few minutes on one of the squares. In turn a golden piggy bank breaks loose, runs around it, and coins
 * fly whenever somebody touches it; or a huge briefcase bursts above it, and secret files rain down for everybody to catch; or a bear lands there with its cassette player and shows
 * moves that everybody has to make as well (bear.ts); or three doors stand there, and everybody votes on a law by running through one of them (vote.ts); or a hole opens that gold has to be thrown into (hole.ts). When there are enough everybody who has helped is paid. When
 * and where, every step and every file come from the clock alone, so that all see the same without a word being sent; only who has touched it goes over the server.
 */
import type { Gate, Votes } from './vote';

/** Seconds from one to the next (eight of them in an hour of the city), how long before it begins it is announced, after how many of its own seconds it begins, how long it runs, and how long one still sees it afterwards. */
export const EVERY = 448, SOON = 60, BEGINS = 75, LASTS = 180, AFTER = 9;
/** Metres from its middle in which somebody can touch it: on foot, and on wheels. Seconds until the same person may again. Metres beside the square from which the server believes it. */
export const REACH = { foot: 2.7, wheels: 4.2 } as const, GAP = 1.8, BESIDE = 14;
/** How often it has to be touched: a first few times, and more for everybody who joins in. */
export const goalOf = (people: number): number => 4 + 6 * Math.max(1, Math.min(8, people));

/** `way`: x and z of a round over the square, some six metres apart, where nothing stands and nobody drives; far from the places of silence. */
export interface FestPlace { readonly id: string; readonly name: string; readonly x: number; readonly z: number; readonly r: number; readonly way: readonly number[] }
export const PLACES: readonly FestPlace[] = [
  { id: 'republik', name: 'Platz der Republik', x: -332, z: 34, r: 53, way: [-331.9, 78.9, -326.6, 76.5, -321.9, 73.2, -317.5, 69.5, -313, 66, -308.5, 62, -304, 58, -300, 53.5, -296, 49, -292.4, 44.6, -289.1, 39.5, -286.5, 34, -284.9, 28.4, -284.7, 22.6, -286.1, 17.1, -288.8, 11.9, -292.6, 7.4, -297, 3.3, -301.9, 0, -307, -3, -312.5, -5.5, -318, -8, -323.5, -10, -329.2, -11.8, -335.1, -13.1, -340.9, -13.3, -346.4, -12.1, -351.5, -9.5, -355.9, -5.4, -359, -0.5, -361.5, 5, -363.5, 11, -365, 16.5, -366.5, 22.5, -367.5, 28, -368.3, 33.5, -368.8, 39.6, -369.1, 46.6, -369.8, 53.1, -370.3, 59.3, -370.4, 64.8, -368.9, 69.8, -365.7, 74, -361, 77.3, -355.7, 79.5, -349.6, 80.6, -343.5, 80.7, -337.6, 80.3] },
  { id: 'leipziger', name: 'Leipziger Platz', x: -51, z: 996, r: 41, way: [-47.8, 1020.6, -41.5, 1018.2, -35.3, 1016.5, -29.7, 1014.6, -24.7, 1011.4, -20.5, 1007.2, -17, 1001.5, -14.5, 994.8, -13, 988, -12.9, 981.9, -14.6, 977.6, -19.2, 975.6, -25.1, 975, -31.9, 975.3, -38, 976, -44, 976, -50, 976, -55.5, 976.5, -61.5, 977, -67.8, 977, -74.2, 977.2, -80.1, 978.4, -84.6, 981, -86.2, 985.4, -86.1, 991.1, -85.5, 997.5, -84.3, 1003.4, -82.1, 1008.3, -78.7, 1012.6, -74.4, 1016.7, -69.4, 1020.3, -64, 1023.1, -58.9, 1023.8, -53.6, 1022.8] },
  { id: 'schloss', name: 'Schloßplatz', x: 1428, z: 281, r: 44, way: [1429.9, 323.4, 1435.8, 322.3, 1441, 319.5, 1445.6, 315.5, 1449.6, 310.7, 1452.5, 305.5, 1454.4, 299.8, 1455.3, 294, 1455.3, 287.9, 1454.5, 282, 1453.2, 276.2, 1451, 270.5, 1448, 265, 1445, 259.5, 1441.5, 254.5, 1437.7, 250, 1433.6, 245.8, 1428.5, 242.4, 1422.8, 240.2, 1416.8, 239.7, 1410.9, 241.2, 1406.3, 245.2, 1403.1, 250.7, 1402.8, 256.5, 1405.6, 261.4, 1409.4, 264.4, 1411.6, 267.6, 1412, 273, 1411, 279.4, 1409.4, 286.6, 1408.5, 293.4, 1408.1, 299.5, 1409.1, 305.5, 1411, 311.1, 1414.2, 316.1, 1418.7, 320.3, 1424.1, 322.8] },
  { id: 'alex', name: 'Alexanderplatz', x: 2334, z: -214, r: 53, way: [2334, -181, 2340, -182.5, 2345.5, -184.5, 2351, -187, 2356.5, -190, 2361.9, -193, 2366.7, -196.4, 2370.9, -200.5, 2374.5, -205.5, 2377.2, -211, 2378.7, -216.8, 2378.9, -222.6, 2377.4, -228.2, 2374.6, -233.3, 2370.7, -237.7, 2366, -241.5, 2360.7, -244.6, 2355, -247, 2349.5, -249, 2343.5, -251, 2338, -252.5, 2332.4, -254.1, 2326.9, -255.2, 2321.1, -255.1, 2315.6, -253.5, 2311, -249.9, 2307.9, -245.1, 2306.8, -239.7, 2307.5, -234.2, 2309.2, -228.7, 2311.4, -223.2, 2313.6, -217.2, 2315.6, -211.3, 2315.8, -206.5, 2314.1, -202.2, 2311.2, -198.1, 2307.2, -193.4, 2302.7, -188.3, 2297.7, -183.2, 2295.1, -178.8, 2297.4, -175.8, 2302.7, -175.1, 2309.4, -175.5, 2316.2, -176.4, 2322.5, -178, 2328.5, -179.5] },
  { id: 'spreebogen', name: 'Spreebogenpark', x: -558, z: -332, r: 47, way: [-566, -299, -560.5, -300.5, -554.5, -302.5, -549, -304.5, -543.5, -306.5, -538, -309, -532.5, -311.5, -527.6, -314.5, -523.6, -318.1, -520.1, -322.6, -517.5, -328.3, -515.8, -334.4, -515.1, -339.6, -515.9, -344.1, -517.5, -348.3, -520, -351.8, -523.9, -355, -528.8, -357.7, -534.1, -359.9, -539.6, -361.8, -544.7, -364.3, -550.3, -367.3, -557, -370.5, -564.5, -371.9, -572.6, -371.1, -579.2, -367.8, -580.2, -360.9, -581.3, -354.5, -583.6, -349.3, -586.8, -345.1, -589.9, -340.7, -592.6, -335.9, -595.2, -330.6, -597, -324.7, -598.3, -318.3, -598.5, -312, -597.1, -306.4, -593.9, -301.8, -589.6, -298.7, -584.2, -297.3, -578.2, -297.1, -572, -297.8] },
  { id: 'hallesches-tor', name: 'Hallesches Tor', x: 802, z: 2336, r: 46, way: [798.5, 2353.5, 804.5, 2353.5, 810.5, 2353, 816.1, 2352.3, 821.4, 2351.2, 827, 2348.9, 833, 2345.4, 838.7, 2341.2, 843.8, 2337.3, 847.1, 2333.6, 846.9, 2330.3, 843.2, 2327.9, 837.1, 2326.3, 830, 2325, 823, 2324, 817, 2323, 811, 2322, 805, 2320.5, 799.5, 2319, 793.3, 2317.4, 786.9, 2316.2, 780.6, 2316.3, 774.6, 2317.5, 769.7, 2320.1, 766, 2324, 763.2, 2329.2, 761.6, 2335.1, 761.6, 2341, 764.3, 2346.5, 768.9, 2350.5, 774.3, 2353, 780.2, 2353.8, 786.3, 2353.9, 792.5, 2353.5] },
  { id: 'oranienplatz', name: 'Oranienplatz', x: 2430, z: 1962, r: 48, way: [2424.6, 2007.5, 2425.9, 2008.5, 2428.2, 2007.2, 2431.7, 2004.4, 2435.9, 1999.9, 2440, 1995, 2444, 1991, 2448, 1987, 2452, 1983, 2455.9, 1978.9, 2459.3, 1974.2, 2462.5, 1969.1, 2465, 1963.4, 2466.6, 1957.5, 2467.1, 1951.5, 2466, 1946.5, 2462.5, 1942.6, 2457.4, 1939.4, 2452, 1936.5, 2446.5, 1933.5, 2441.5, 1930.5, 2436.5, 1927.5, 2431.2, 1925, 2425.9, 1922.3, 2420.2, 1920.2, 2414.4, 1919.3, 2409, 1919.6, 2404.6, 1921.7, 2401.2, 1925.9, 2398.3, 1931.4, 2395.5, 1937.1, 2393.8, 1942.9, 2393.3, 1948.1, 2395.6, 1952.5, 2399.9, 1955.9, 2404.9, 1959.2, 2409.7, 1962.7, 2414, 1967, 2417.7, 1971.8, 2420.4, 1977.4, 2422.2, 1983.3, 2423.2, 1989.5, 2423.8, 1995.5, 2424.2, 2000.6, 2424.3, 2004.7] },
  { id: 'nollendorf', name: 'Nollendorfplatz', x: -1676, z: 2003, r: 36, way: [-1681, 2031, -1675.5, 2032.5, -1669.5, 2032, -1663.5, 2030, -1657.9, 2027, -1652.5, 2023.3, -1648.2, 2019, -1645.4, 2013.9, -1644.7, 2008.5, -1646.4, 2003.5, -1650.2, 1999.3, -1655.1, 1996.2, -1661, 1993.8, -1666.5, 1991.4, -1671.6, 1988, -1675.7, 1983.2, -1679.9, 1978.1, -1684.5, 1974.1, -1689.5, 1972.1, -1693.8, 1972.6, -1697.1, 1975.8, -1699.1, 1981.3, -1700, 1987.7, -1699.5, 1994, -1698.5, 2000, -1697, 2006, -1695, 2012, -1692.6, 2017.5, -1689.5, 2022.6, -1685.7, 2027.3] },
  { id: 'tiergarten', name: 'Tiergarten', x: -1300, z: 502, r: 50, way: [-1300.8, 547, -1295.1, 544.8, -1289.8, 542.1, -1285.1, 539.1, -1280.7, 535.5, -1276, 531, -1271.5, 526.5, -1267.2, 521.8, -1263.7, 517.1, -1260.5, 512.5, -1257.7, 507.2, -1255.5, 501.5, -1254.5, 495.5, -1255, 489.5, -1257, 484, -1260.3, 479.1, -1264.4, 474.8, -1269.5, 471.2, -1275, 468, -1280.5, 465.2, -1285.5, 463, -1291, 461, -1297, 459, -1302.9, 457.4, -1308.7, 456.8, -1314.5, 457.2, -1320.1, 459.2, -1324.5, 463.1, -1328, 468, -1330.8, 473.5, -1333, 479, -1334.5, 484.5, -1336, 490.5, -1337, 496.5, -1338, 502.5, -1338.5, 508.5, -1339, 514.5, -1338.8, 520.7, -1337.9, 526.6, -1336, 532, -1333, 537, -1328.8, 541.5, -1323.9, 545.1, -1318.5, 547.5, -1312.7, 548.6, -1306.8, 548.4] },
];
export const KINDS = ['pig', 'files', 'bear', 'vote', 'hole'] as const;
export type Kind = (typeof KINDS)[number];
/** One after the other. There are five of them and nine squares, so each of them comes to each square. */
export const kindOf = (n: number): Kind => KINDS[((n % KINDS.length) + KINDS.length) % KINDS.length];
/** What is said about each: its name on the map, how it is announced, what to do, that some are there already, and how it ends. */
export const FEST_TEXTS: Record<Kind, { name: string; news: string; go: string; more: string; full: string; gone: string; bar: string; won: string; lost: string; start: string }> = {
  pig: {
    name: 'Sparschwein-Jagd', news: 'Ein goldenes Sparschwein ist ausgebrochen: {place}! Fangt es zusammen. Wer hilft, bekommt Credits.', go: 'Fang das Sparschwein!', more: 'Mach es voll!', full: 'Geschafft, voll!', gone: 'Ins Haushaltsloch gesprungen', bar: 'So voll ist es',
    won: 'Voll! Das Sparschwein platzt vor Glück.', lost: 'Weg ist es. Das Sparschwein ist ins Haushaltsloch gesprungen, mit allem Geld. Nächstes Mal!', start: 'Sparschwein jetzt loslassen',
  },
  files: {
    name: 'Aktensturm', news: 'Ein riesiger Aktenkoffer schwebt über der Stadt und platzt gleich: {place}! Fangt die Geheimakten zusammen. Wer hilft, bekommt Credits.', go: 'Fang die Geheimakten!', more: 'Weiter, noch mehr Akten!', full: 'Alles erledigt!', gone: 'Leider verjährt', bar: 'So viele Akten sind gefangen',
    won: 'Erledigt! Alle Akten haben ihren Stempel.', lost: 'Leider verjährt. Die Akten sind im Archiv verschwunden, und niemand weiß, wo das Archiv ist. Nächstes Mal!', start: 'Aktensturm jetzt starten',
  },
  bear: {
    name: 'Da steppt der Bär', news: 'Da steppt der Bär: {place}! Er zeigt Bewegungen vor. Mach sie mit Deinen Gesten nach. Wer hilft, bekommt Credits.', go: 'Tanz mit dem Bären!', more: 'Weiter, er kommt in Fahrt!', full: 'Der Bär tobt!', gone: 'Der Bär ist eingeschlafen', bar: 'So sehr leuchtet der Bär',
    won: 'Der Bär leuchtet bis in die Ohren! Ganz Berlin hat mitgetanzt.', lost: 'Der Bär ist eingeschlafen. Zu wenig Stimmung auf dem Platz, sagt sein Manager. Nächstes Mal!', start: 'Bär jetzt steppen lassen',
  },
  vote: {
    name: 'Der große Hammelsprung', news: 'Hammelsprung: {place}! Hol Dir in der Lobby eine Meinung und lauf damit durch eine der drei Türen. Das Ergebnis gilt in ganz Berlin. Wer abstimmt, bekommt Credits.', go: 'Stimm ab!', more: 'Noch nicht beschlussfähig!', full: 'Beschlossen!', gone: 'Nicht beschlussfähig, vertagt', bar: 'So viele Stimmen sind da',
    won: 'Das Haus ist beschlussfähig.', lost: 'Nicht beschlussfähig. Die Abstimmung ist auf unbestimmte Zeit vertagt, also auf Dienstag.', start: 'Hammelsprung jetzt starten',
  },
  hole: {
    name: 'Das Haushaltsloch', news: 'Im Haushalt ist ein Loch: {place}! Sammle die Goldbarren auf und wirf sie hinein. Komm nicht zu nah ran. Wer hilft, bekommt Credits.', go: 'Stopf das Haushaltsloch!', more: 'Mehr Gold, es schrumpft!', full: 'Haushalt ausgeglichen!', gone: 'Ins nächste Jahr übertragen', bar: 'So weit ist das Loch gestopft',
    won: 'Gestopft! Der Haushalt ist ausgeglichen, mindestens bis morgen früh.', lost: 'Nicht gestopft. Das Haushaltsloch wird ins nächste Jahr übertragen, wie immer. Nächstes Mal!', start: 'Haushaltsloch jetzt öffnen',
  },
};
/** Four squares on, so that it is never near the last one. */
export const placeOf = (n: number): FestPlace => PLACES[(((n * 4) % PLACES.length) + PLACES.length) % PLACES.length];

export type Phase = 'soon' | 'on' | 'after';
export interface Fest { /** the number of the show, the same for everybody */ n: number; place: FestPlace; /** seconds since it has begun, less than 0 before */ t: number; phase: Phase }
/** What is on at a second of the server, or what comes next: then `phase` is null. */
export function festAt(now: number): Omit<Fest, 'phase'> & { phase: Phase | null } {
  const n = Math.floor(now / EVERY), t = now - n * EVERY - BEGINS;
  if (t >= LASTS + AFTER) return { n: n + 1, place: placeOf(n + 1), t: t - EVERY, phase: null };
  return { n, place: placeOf(n), t, phase: t < -SOON ? null : t < 0 ? 'soon' : t < LASTS ? 'on' : 'after' };
}

/** How it runs: it gallops, trots, stands and looks around, and again. Seconds of one such turn, and metres a second at every moment of it. */
const TURN = 16, FAST = 5.7, SLOW = 3;
const soft = (t: number, from: number, to: number) => { const k = Math.min(1, Math.max(0, (t - from) / (to - from))); return k * k * (3 - 2 * k); };
const pace = (t: number) => FAST * soft(t, 0, 0.8) * (1 - soft(t, 8.4, 9.2)) + SLOW * soft(t, 8.4, 9.2) * (1 - soft(t, 12, 12.8));
/** Metres it has made after every twentieth of a second of a turn. */
const MADE = (() => { const out = [0]; for (let i = 0; i < TURN * 20; i++) out.push(out[i] + pace((i + 0.5) / 20) / 20); return out; })(), ROUND = MADE[TURN * 20];
const made = (t: number) => { const u = Math.max(0, t), k = Math.floor(u / TURN), at = (u - k * TURN) * 20, i = Math.min(TURN * 20 - 1, Math.floor(at)); return k * ROUND + MADE[i] + (MADE[i + 1] - MADE[i]) * (at - i); };

/** A round with a place for every metre: softly through the points of the way. */
export interface Track { long: number; at(s: number): { x: number; z: number } }
const tracks = new Map<string, Track>(), FINE = 6;
export function trackOf({ id, way }: FestPlace): Track {
  const known = tracks.get(id); if (known) return known;
  const n = way.length / 2, xs: number[] = [], zs: number[] = [], far = [0], p = (i: number, k: 0 | 1) => way[(((i + n) % n) * 2) + k];
  for (let i = 0; i < n; i++) for (let j = 0; j < FINE; j++) {
    const u = j / FINE, bend = (k: 0 | 1) => { const [a, b, c, d] = [p(i - 1, k), p(i, k), p(i + 1, k), p(i + 2, k)]; return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3); };
    xs.push(bend(0)); zs.push(bend(1));
  }
  for (let i = 0; i < xs.length; i++) { const q = (i + 1) % xs.length; far.push(far[i] + Math.hypot(xs[q] - xs[i], zs[q] - zs[i])); }
  const long = far[xs.length];
  const track: Track = { long, at(s) {
    const d = ((s % long) + long) % long; let a = 0, b = xs.length; while (b - a > 1) { const m = (a + b) >> 1; if (far[m] <= d) a = m; else b = m; }
    const k = (d - far[a]) / (far[a + 1] - far[a]), q = (a + 1) % xs.length; return { x: xs[a] + (xs[q] - xs[a]) * k, z: zs[a] + (zs[q] - zs[a]) * k };
  } };
  tracks.set(id, track); return track;
}
/** Where it is `t` seconds after it has begun, where it looks to, how fast it is, and how far it has come: its legs go by that. */
export function runAt({ n, place }: Pick<Fest, 'n' | 'place'>, t: number): { x: number; z: number; yaw: number; speed: number; made: number } {
  // it does not always begin at the same corner
  const track = trackOf(place), u = Math.min(LASTS, Math.max(0, t)), s = made(u), from = (n * 0.37 % 1) * track.long, at = track.at(from + s), a = track.at(from + s - 0.8), b = track.at(from + s + 0.8);
  return { ...at, yaw: Math.atan2(b.x - a.x, b.z - a.z), speed: t < 0 || t > LASTS ? 0 : pace(u % TURN), made: s };
}

/** The rain of files: seconds from one to the next, how long it falls and how long it lies there; metres above the ground where the case hangs, and in which one is caught, on foot and on wheels. */
export const SHEET = { every: 1.1, falls: 7.5, lies: 10, high: 30 } as const, CATCH = { foot: 2.2, wheels: 3.6 } as const;
/** How many there are: the last one has just come down when it is over. */
export const SHEETS = Math.floor((LASTS - SHEET.falls) / SHEET.every);
const dice = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Where file `i` is `t` seconds after it has begun: `x` and `z`, metres above the place where it comes down (`to`), how it is turned, and how much of its time on the ground is left. Null when it is not there. */
export function sheetAt({ n, place }: Pick<Fest, 'n' | 'place'>, i: number, t: number): { x: number; y: number; z: number; to: { x: number; z: number }; turn: [number, number, number]; left: number } | null {
  const age = t - i * SHEET.every; if (i < 0 || i >= SHEETS || age < 0 || age > SHEET.falls + SHEET.lies) return null;
  // it lands on the round that the piggy bank runs, where nothing stands
  const track = trackOf(place), own = n * 7 + i, s = dice(own, 1) * track.long, a = track.at(s), b = track.at(s + 0.5), off = dice(own, 2) - 0.5, len = Math.hypot(b.x - a.x, b.z - a.z) || 1, to = { x: a.x - ((b.z - a.z) / len) * off, z: a.z + ((b.x - a.x) / len) * off };
  const u = Math.min(1, age / SHEET.falls), out = soft(u, 0, 0.7), air = 1 - soft(u, 0.86, 1), w = dice(own, 3) * 6.283 + age * 1.9, sway = 2.2 * air * soft(u, 0.1, 0.4);
  return { x: place.x + (to.x - place.x) * out + Math.cos(w * 0.7) * sway, y: SHEET.high * (1 - u) + 0.06 + 0.5 * air * Math.sin(w * 1.4), z: place.z + (to.z - place.z) * out + Math.sin(w) * sway, to, turn: [Math.sin(w) * 0.85 * air, w * 0.35 * air + dice(own, 4) * 6.283, Math.cos(w * 1.1) * 0.7 * air], left: Math.min(1, (SHEET.falls + SHEET.lies - age) / SHEET.lies) };
}

/** How a show stands: how often it was touched, how often it has to be, and after how many seconds it was full. */
export interface Hunt { n: number; sum: number; goal: number; won: number | null; /** how many have gone through each of the doors */ votes?: Votes }
/** Counts for whoever plays without the server; the server does the same (server/src/city.js). */
export class Tally {
  private last = -Infinity;
  readonly hunt: Hunt;
  constructor(n: number) { this.hunt = { n, sum: 0, goal: goalOf(1), won: null }; }
  /** `t`: seconds since it has begun. False when it does not count. */
  hit(t: number, gate?: Gate): boolean {
    const { hunt } = this; if (hunt.won !== null || t < 0 || t > LASTS || t - this.last < GAP) return false;
    this.last = t; if (gate !== undefined) { hunt.votes = [...(hunt.votes ?? [0, 0, 0])] as Votes; hunt.votes[gate]++; } if (++hunt.sum >= hunt.goal) hunt.won = t; return true;
  }
}
