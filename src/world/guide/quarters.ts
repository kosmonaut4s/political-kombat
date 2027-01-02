import { ARENAS } from '../city/arenas';

/**
 * "Hochrechnung der Viertel": whatever somebody does in the city is a vote for the district it happens in. Every full hour the lights of the whole city take on the colour of the district with the
 * most votes, and at six in the evening all of them have won, as on every election night. The server counts for everybody (server/src/tally.js); without it only the own votes count.
 */
type Rgb = readonly [r: number, g: number, b: number];
export interface Quarter { /** what stands below its bar */ short: string; name: string; /** the name of its colour */ hue: string; rgb: Rgb }
const LOOKS: readonly (readonly [short: string, hue: string, rgb: Rgb])[] = [
  ['Regierung', 'Blau', [0.16, 0.34, 1]], ['Linden', 'Gold', [1, 0.66, 0.16]], ['Potsdamer', 'Rot', [1, 0.1, 0.1]], ['Friedrich', 'Orange', [1, 0.38, 0.04]], ['Alex', 'Violett', [0.56, 0.2, 1]],
  ['Kreuzberg', 'Limette', [0.72, 1, 0.08]], ['Hbf', 'Türkis', [0.06, 0.8, 1]], ['Hackesche', 'Pink', [1, 0.1, 0.56]], ['Tiergarten', 'Mint', [0.16, 1, 0.62]], ['Nollendorf', 'Grün', [0.16, 1, 0.14]],
];
/** One for each arena, in the same order, which is also that of the server. */
export const QUARTERS: readonly Quarter[] = LOOKS.map(([short, hue, rgb], i) => ({ short, hue, rgb, name: ARENAS[i].district }));
/** The district a place belongs to: that of the nearest arena. */
export function quarterAt(x: number, z: number): number { let best = 0, least = Infinity; ARENAS.forEach((a, i) => { const d = Math.hypot(a.x - x, a.z - z); if (d < least) { least = d; best = i; } }); return best; }

/** `hour`: hours since 1970; `votes`: what was cast in it so far, `last`: in the hour before it. */
export interface Tally { hour: number; votes: readonly number[]; last: readonly number[] }
const none = (): number[] => QUARTERS.map(() => 0);
export const hourOf = (seconds: number): number => Math.floor(seconds / 3600);
/** The same votes, seen from a later hour. */
export const turned = (t: Tally | null, hour: number): Tally => (!t || hour > t.hour + 1 ? { hour, votes: none(), last: none() } : hour === t.hour + 1 ? { hour, votes: none(), last: t.votes } : t);
/** One vote more. */
export const cast = (t: Tally, i: number): Tally => ({ ...t, votes: t.votes.map((n, k) => (k === i ? n + 1 : n)) });

const CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' });
/** What the clocks of Berlin say at the beginning of that hour. */
export const berlin = (hour: number): number => Number(CLOCK.format(hour * 3_600_000));
/** At that hour everybody has won. */
export const ELECTION = 18;
/** Who has decided the colour: one of them, `all` on election night, or nobody, when nobody has voted. With as many votes as somebody else whoever stands higher on the list has won: that is what places on a list are for. */
export type Result = number | 'all' | null;
export const resultOf = ({ hour, last }: Tally): Result => { if (berlin(hour) === ELECTION) return 'all'; const most = Math.max(...last); return most ? last.indexOf(most) : null; };
/** How the districts stand, best first. */
export const ranked = (votes: readonly number[]): number[] => votes.map((_, i) => i).sort((a, b) => votes[b] - votes[a] || a - b);
/** Of a hundred, rounded; with all together that is seldom a hundred. */
export const shares = (votes: readonly number[]): number[] => { const all = votes.reduce((a, b) => a + b, 0); return votes.map((n) => (all ? Math.round((n / all) * 100) : 0)); };
/** Seconds each colour is there while all have won. */
export const EACH = 7;
/** The colour of the lights at that second, and how much of it there is. */
export function toneOf(r: Result, seconds: number): { rgb: Rgb; much: number } {
  if (r === null) return { rgb: [0, 0, 0], much: 0 }; if (r !== 'all') return { rgb: QUARTERS[r].rgb, much: 1 };
  const at = seconds / EACH, i = Math.floor(at), k = Math.min(1, (at - i) * 3), a = QUARTERS[(i + QUARTERS.length - 1) % QUARTERS.length].rgb, b = QUARTERS[i % QUARTERS.length].rgb;
  return { rgb: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], much: 1 };
}
/** What the anchor says below the bars, one after the other. */
export const LINES: readonly string[] = [
  'Alle sehen sich als Sieger.', 'Das Ergebnis steht fest, bis zum nächsten.', 'Jede Tat zählt als Stimme.', 'Die Wahlbeteiligung bist Du.', 'Rundungsfehler bitte selbst behalten.', 'Gleichstand gewinnt, wer weiter oben steht.',
];
export const COUNT_TEXTS = {
  title: 'Hochrechnung {n} Uhr', now: 'Zwischenstand', next: 'Nächste Hochrechnung in {n} Min.', none: 'Die Nichtwähler liegen vorn.', all: 'Alle haben gewonnen!', allMore: 'Es ist {n} Uhr. Auch wer null Stimmen hat, spricht von einem klaren Auftrag.',
  won: '{name} liegt vorn.', glows: 'Berlin leuchtet jetzt in {hue}.', plain: 'Das Licht bleibt, wie es ist. Das war der Wunsch der Mehrheit, die nicht da war.', vote: 'Stimme für {name}', rank: 'Platz {n} von {all}',
} as const;
