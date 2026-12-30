/**
 * The elevated railway of Kreuzberg: over the bank of the canal and the strip in the middle of Gitschiner and Skalitzer Straße. The official data only have its
 * station houses. Its height leaves room for every car that floats over the streets below. In the west it ends in the hall of Möckernbrücke, in the east beyond the border.
 * x, z and the height of the rails.
 */
const WAY: readonly (readonly [number, number, number])[] = [
  [186, 2216, 9.4], [216, 2216, 9.4], [262, 2217.5, 9.4], [314, 2223, 9.5], [360, 2236, 10.2], [398, 2250.5, 10.7], [467, 2275.5, 10.9], [537, 2308.5, 11.1], [621, 2345, 11.5], [712, 2370.5, 11.5], [760, 2377, 11.6], [809, 2379.5, 11.6], [870, 2373, 11.6], [968, 2360.5, 11.5], [1040, 2351, 11.4], [1104, 2342, 11.2], [1170, 2332, 10.8],
  [1247, 2327, 10.3], [1401, 2326.8, 10], [1590, 2329, 10], [1813, 2333.5, 10], [1950, 2331.4, 10], [2020, 2328.5, 10], [2100, 2324.5, 10], [2150, 2322, 10], [2205, 2319, 10], [2250, 2320.5, 10], [2300, 2326, 10], [2350, 2329.6, 10], [2380, 2326.5, 10], [2420, 2317.5, 10], [2460, 2308.7, 10], [2499, 2301, 10], [2780, 2236, 10],
];
/** Metres: between two places at which the line is known, from its middle to each track, and half the width of what lies on the pillars. */
const STEP = 2; export const TRACK = 1.75, DECK = 3.4;

const line = ((): Float64Array => {
  const far = [0]; for (let i = 1; i < WAY.length; i++) far.push(far[i - 1] + Math.hypot(WAY[i][0] - WAY[i - 1][0], WAY[i][1] - WAY[i - 1][1]));
  const n = Math.floor(far.at(-1)! / STEP) + 1; let p = new Float64Array(n * 3);
  for (let i = 0, k = 0; i < n; i++) { while (k + 2 < WAY.length && far[k + 1] < i * STEP) k++; const t = (i * STEP - far[k]) / (far[k + 1] - far[k]); for (let c = 0; c < 3; c++) p[i * 3 + c] = WAY[k][c] + (WAY[k + 1][c] - WAY[k][c]) * t; }
  // trains do not turn on the spot
  for (let r = 0; r < 40; r++) { const q = p.slice(); for (let i = 3; i < p.length - 3; i++) q[i] = (p[i - 3] + 2 * p[i] + p[i + 3]) / 4; p = q; }
  return p;
})();
export const LONG = (line.length / 3 - 1) * STEP;
export interface Rail { x: number; y: number; z: number; /** where it goes to, a quarter turn looks to +x */ yaw: number }
/** The middle of the line after `u` metres from the west, `side` metres to the right of it. */
export function railAt(u: number, side = 0, o: Rail = { x: 0, y: 0, z: 0, yaw: 0 }): Rail {
  const v = Math.max(0, Math.min(LONG - 0.001, u)) / STEP, i = Math.floor(v), t = v - i, a = Math.max(0, i - 1) * 3, b = Math.min(line.length / 3 - 1, i + 2) * 3, dx = line[b] - line[a], dz = line[b + 1] - line[a + 1], l = Math.hypot(dx, dz), of = (c: number) => line[i * 3 + c] + (line[i * 3 + 3 + c] - line[i * 3 + c]) * t;
  o.x = of(0) - (dz / l) * side; o.z = of(1) + (dx / l) * side; o.y = of(2); o.yaw = Math.atan2(dx, dz); return o;
}
/** How far along the line the place nearest to somebody is, and how far away that is. */
export function railNear(x: number, z: number): { u: number; away: number } {
  let u = 0, away = Infinity; for (let i = 0; i < line.length; i += 3) { const d = Math.hypot(line[i] - x, line[i + 1] - z); if (d < away) { away = d; u = (i / 3) * STEP; } } return { u, away };
}

/** Its pillars: metres along the line and to the right of it, one after the other. Found by tests/unit/hochbahn.test.ts with FEET=1: never on a road, in the water or in front of a door. */
const FOOT = [85, 0, 107, 0, 129, 0, 151, 0, 173, 0, 195, 0, 217, 0, 239, 0, 261, 0, 282, 0.5, 304, 0.5, 326, 0, 348, 0, 370, 0, 392, 0, 414, 0, 436, 0, 455, 0, 477, 0, 499, 0, 521, 0, 543, 0, 565, 0, 587, 0, 609, 0, 631, 0, 666, -3, 688, 0, 710, 0, 732, 0, 754, 0, 776, 0, 798, 0, 820, 0, 842, 0, 864, 0, 886, 0, 908, 0, 930, 0, 948, 0, 970, 0, 992, 0, 1014, 0, 1036, 0, 1058, 0, 1080, 0, 1102, 0, 1124, 0, 1146, 0, 1168, 0, 1190, 0, 1212, 0, 1234, 0, 1256, 0.5, 1278, 0.5, 1299, 0, 1321, 0.5, 1343, 0, 1365, 0.5, 1387, 0, 1409, 0, 1427, 0, 1449, 0, 1471, 0, 1493, 0, 1515, 0, 1537, 0, 1559, 0, 1581, 0, 1603, 0, 1625, 0, 1647, 0, 1669, 0, 1691, 0, 1713, 0, 1735, 0, 1757, 0, 1779, 0, 1801, 0, 1823, 0, 1845, 0.5, 1867, 0.5, 1889, 0, 1911, 0, 1933, 0, 1955, 0, 1977, 0, 1999, 0, 2021, 0, 2043, 0, 2066, -3, 2088, 0, 2110, 0, 2132, 0, 2154, 0, 2176, 1, 2198, 0, 2220, 0, 2242, 0, 2264, 0, 2286, 0, 2308, 0, 2330, 0, 2350, 0, 2370, 0, 2390, 0, 2410, 0, 2430, 0, 2450, 0, 2470, 0, 2490, 0, 2510, 0, 2530, 0, 2550, 0, 2570, 0, 2590, 0, 2610, 0, 2630, 0];
export const PILLARS: readonly (readonly [number, number])[] = Array.from({ length: FOOT.length / 2 }, (_, i) => [FOOT[i * 2], FOOT[i * 2 + 1]] as const);
/** Half the width of a pillar where people walk. */
export const PILLAR = 0.55;

/** The mouth of the hall of Möckernbrücke, metres along the line. */
export const HALL = railNear(243.9, 2217).u;
/** Where one gets on: the middle of the platforms, `u` metres along the line, and the sign in the street below. The first is inside its hall. */
export const STATIONS = [{ id: 'moeckernbruecke', name: 'MÖCKERNBRÜCKE', u: railNear(214.5, 2216).u, door: { x: 262, y: 0.47, z: 2208.5 } }, { id: 'hallesches-tor', name: 'HALLESCHES TOR', u: railNear(808, 2379.5).u, door: { x: 818.8, y: 2.72, z: 2357.7 } }, { id: 'prinzenstrasse', name: 'PRINZENSTRASSE', u: railNear(1806, 2333.4).u, door: { x: 1806, y: 0.9, z: 2318 } }] as const;
/** Half the length of a platform; how many cars a train has, and how long each of them is. */
export const PLATFORM = 27, CARS = 4, CAR = 12.8;
/** Trains on the line, seconds in which each of them is back where it was (a whole part of the 3584 s of the time of the city), and at a platform. */
export const TRAINS = 4, ROUND = 512; const REST = 15, FAST = 17, PULL = 1;

const stops = [...STATIONS.map((s) => s.u), LONG - (CARS * CAR) / 2 - 4];
/** Seconds between two places at which it stands still, and how far it is after `t` of them. */
const needs = (d: number) => (d > FAST ** 2 / PULL ? d / FAST + FAST / PULL : 2 * Math.sqrt(d / PULL));
function gone(d: number, t: number): [number, number] {
  const all = needs(d), up = Math.min(FAST / PULL, all / 2); if (t < up) return [(PULL * t * t) / 2, PULL * t]; if (t > all - up) { const r = all - t; return [d - (PULL * r * r) / 2, PULL * r]; }
  return [(PULL * up * up) / 2 + (t - up) * FAST, FAST];
}
const legs = stops.slice(1).map((s, i) => s - stops[i]), way = legs.reduce((s, d) => s + needs(d), 0) + REST * (legs.length - 1);
/** Seconds that it stays at each end. */
export const TURN = ROUND / 2 - way;
export interface Train { /** its middle, metres along the line */ u: number; speed: number; /** 1 to the east on the right track, -1 back to the west on the other */ dir: 1 | -1; /** the station at whose platform it stands, or -1 */ at: number }
/** Where a train is follows from the time of the city alone, so everybody sees the same one. */
export function trainAt(time: number, k: number, o: Train = { u: 0, speed: 0, dir: 1, at: -1 }): Train {
  let t = (((time + (k * ROUND) / TRAINS) % ROUND) + ROUND) % ROUND; const back = t >= ROUND / 2; if (back) t -= ROUND / 2;
  const n = legs.length; o.dir = back ? -1 : 1; o.speed = 0;
  for (let i = 0; i <= n; i++) {
    const here = back ? n - i : i, wait = i ? REST : TURN;
    if (i === n || t < wait) { o.u = stops[here]; o.at = here < STATIONS.length ? here : -1; return o; }
    t -= wait; const d = legs[back ? here - 1 : here], all = needs(d); if (t < all) { const [far, v] = gone(d, t); o.u = stops[here] + far * o.dir; o.speed = v; o.at = -1; return o; } t -= all;
  }
  return o;
}
/** The trains within earshot of somebody, for the ear. */
export function trainsNear(time: number, x: number, z: number): { x: number; y: number; z: number; speed: number }[] {
  const out = []; for (let k = 0; k < TRAINS; k++) { const t = trainAt(time, k), { x: a, y, z: b } = railAt(t.u, t.dir * TRACK); if (Math.hypot(a - x, b - z) < 120) out.push({ x: a, y: y + 1, z: b, speed: t.speed }); } return out;
}
