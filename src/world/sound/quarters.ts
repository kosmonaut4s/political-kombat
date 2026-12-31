/** What a quarter of Berlin sounds like, on top of what really stands there: factors for its traffic and its light, and how much of the rest there is, from 0 to 1. `music` opens the layers of the city's music (Sequencer.ts). */
export interface Mood { traffic: number; light: number; throng: number; factory: number; grid: number; advert: number; siren: number; music: number }
interface Quarter extends Mood { name: string; x: number; z: number; /** metres up to which it is only itself; twice as far away nothing of it is left */ r: number }

const REST: Mood = { traffic: 1, light: 1, throng: 0.12, factory: 0.2, grid: 0.2, advert: 0.25, siren: 1, music: 0.36 };
export const QUARTERS: readonly Quarter[] = [
  { name: 'Regierungsviertel', x: -420, z: -60, r: 260, traffic: 0.7, light: 0.8, throng: 0.08, factory: 0, grid: 0.75, advert: 0, siren: 1.5, music: 0.2 },
  { name: 'Pariser Platz', x: -10, z: 292, r: 110, traffic: 0.55, light: 0.9, throng: 0.75, factory: 0, grid: 0.3, advert: 0.3, siren: 1, music: 0.36 },
  { name: 'Hauptbahnhof', x: -600, z: -570, r: 140, traffic: 1, light: 1, throng: 0.65, factory: 0.6, grid: 0.4, advert: 0.6, siren: 1, music: 0.5 },
  { name: 'Potsdamer Platz', x: -170, z: 1035, r: 180, traffic: 1.1, light: 1.3, throng: 0.6, factory: 0.15, grid: 0.7, advert: 1, siren: 1, music: 0.75 },
  { name: 'Friedrichstraße', x: 660, z: 120, r: 240, traffic: 1.1, light: 1.15, throng: 0.55, factory: 0.1, grid: 0.35, advert: 0.85, siren: 1, music: 0.55 },
  { name: 'Alexanderplatz', x: 2240, z: -250, r: 240, traffic: 1, light: 1.3, throng: 0.95, factory: 0.35, grid: 0.5, advert: 1, siren: 1.3, music: 0.8 },
  { name: 'Kreuzberg', x: 1900, z: 1950, r: 700, traffic: 0.85, light: 1, throng: 0.4, factory: 0.95, grid: 0.25, advert: 0.2, siren: 1.4, music: 0.7 },
  { name: 'Museumsinsel', x: 1366, z: 70, r: 170, traffic: 0.4, light: 0.6, throng: 0.2, factory: 0, grid: 0.1, advert: 0, siren: 0.6, music: 0.12 },
  { name: 'Tiergarten', x: -1250, z: 520, r: 480, traffic: 0.35, light: 0.5, throng: 0, factory: 0, grid: 0, advert: 0, siren: 0.5, music: 0.05 },
];
const KEYS = Object.keys(REST) as (keyof Mood)[];

/** The mood of a place. Quarters flow into each other, and between them the city is only itself. */
export function moodAt(x: number, z: number, out: Mood): Mood {
  let all = 0; for (const k of KEYS) out[k] = 0;
  for (const q of QUARTERS) {
    const t = Math.min(1, Math.max(0, 2 - Math.hypot(q.x - x, q.z - z) / q.r)), w = t * t * (3 - 2 * t); if (!w) continue;
    all += w; for (const k of KEYS) out[k] += w * q[k];
  }
  const rest = Math.max(0, 1 - all), sum = all + rest; for (const k of KEYS) out[k] = (out[k] + rest * REST[k]) / sum;
  return out;
}
/** From one mood to another in about so many seconds, however fast somebody rides. */
export function drift(now: Mood, to: Mood, seconds: number, time: number): void { const k = 1 - Math.exp(-seconds / time); for (const key of KEYS) now[key] += (to[key] - now[key]) * k; }
