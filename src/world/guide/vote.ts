/**
 * "Der große Hammelsprung": what the fourth of the things that happen in the city for everybody is made of. When nobody can tell who has won a vote, the Bundestag counts its members at three
 * doors: yes, no, abstention. Here three doors stand on a square, and a law that was made up is on the agenda. Whoever fetches an opinion in the lobby and carries it through a door has voted. Once there
 * is a quorum the result holds in the whole city, for everybody, for some minutes. Which law it is follows from the clock alone, as everything in fests.ts.
 */
import { toStill } from '../city/places';
import { type Fest, type FestPlace, KINDS } from './fests';

/** The three doors, by the number they have in a message of the server. */
export const GATES = ['Ja', 'Nein', 'Enthaltung'] as const;
export type Gate = 0 | 1 | 2;
export type Votes = [yes: number, no: number, none: number];
/** In metres from the middle: where each of the doors stands to the side, how far back, how wide the way through is to each side of it, and how high it is. The lobby is as far on the other side, `r` around the statue. */
export const DOORS = { side: [-5.8, 5.8, 0], back: 7, half: 1.35, high: 5.55 } as const, LOBBY = { ahead: 7, r: 4.2 } as const;
/** Where it stands on each square, and how many eighths of half a turn from south to east the lobby looks from the doors: level ground, an open sky, and behind the doors something worth a look. */
const SPOTS: Readonly<Record<string, readonly [x: number, z: number, turn: number]>> = {
  republik: [-331, 33, 12], leipziger: [-62, 1001, 4], schloss: [1410, 295, 13], alex: [2349, -217, 4], spreebogen: [-569, -333, 0], 'hallesches-tor': [786, 2334, 14], oranienplatz: [2422, 1948, 7], nollendorf: [-1664, 2017, 13], tiergarten: [-1300, 502, 4],
};
export const spotOf = ({ id }: Pick<FestPlace, 'id'>): { x: number; z: number; yaw: number } => { const [x, z, k] = SPOTS[id]; return { x, z, yaw: (k * Math.PI) / 8 }; };
/** A place on the square as seen from its middle: to the side, and towards the lobby. */
export function seenFrom(at: { x: number; z: number; yaw: number }, x: number, z: number): { side: number; ahead: number } { const c = Math.cos(at.yaw), s = Math.sin(at.yaw), dx = x - at.x, dz = z - at.z; return { side: dx * c - dz * s, ahead: dx * s + dz * c }; }
export function placeAt(at: { x: number; z: number; yaw: number }, side: number, ahead: number): { x: number; z: number } { const c = Math.cos(at.yaw), s = Math.sin(at.yaw); return { x: at.x + side * c + ahead * s, z: at.z - side * s + ahead * c }; }
type Seen = ReturnType<typeof seenFrom>;
/** Somebody is where opinions are given out. */
export const inLobby = ({ side, ahead }: Seen): boolean => Math.hypot(side, ahead - LOBBY.ahead) < LOBBY.r;
/** The door somebody has just gone through from the side of the lobby, or null. */
export function gateBetween(was: Seen, now: Seen): Gate | null {
  const a = was.ahead + DOORS.back, b = now.ahead + DOORS.back; if (a <= 0 || b > 0 || a - b > 6) return null;
  const side = was.side + ((now.side - was.side) * a) / (a - b), i = DOORS.side.findIndex((u) => Math.abs(side - u) < DOORS.half); return i < 0 ? null : (i as Gate);
}

/** How a vote ends. Abstentions are not counted, as in the real one, unless there are more of them than of anything else; and who has as many for as against has lost: "Stimmengleichheit verneint die Frage". */
export const resultOf = ([yes, no, none]: Readonly<Votes>): Gate => (none > yes && none > no ? 2 : yes > no ? 0 : 1);
export const RESULTS: readonly string[] = ['Angenommen! Das Gesetz gilt sofort, und zwar überall.', 'Abgelehnt. Alles bleibt, wie es ist. Das können wir am besten.', 'Die Enthaltung hat gewonnen. Das Gesetz gilt jetzt zur Hälfte.'];

/** `ask`: what is voted on; `holds`: what everybody notices while it is in force. */
export interface Law { readonly id: 'leap' | 'pace' | 'merry' | 'sky' | 'shreds'; readonly name: string; readonly ask: string; readonly holds: string }
export const LAWS: readonly Law[] = [
  { id: 'leap', name: 'Bürgerentlastungsgesetz', ask: 'Sollen alle nur noch halb so schwer sein?', holds: 'Alle springen höher.' },
  { id: 'merry', name: 'Gute-Laune-Gesetz', ask: 'Sollen alle auf der Straße tanzen müssen?', holds: 'Auf der Straße wird getanzt.' },
  { id: 'pace', name: 'Planungsbeschleunigungsgesetz', ask: 'Soll alles ein Drittel schneller gehen?', holds: 'Alle laufen schneller. Nur die Planung nicht.' },
  { id: 'sky', name: 'Feuerwerksverlängerungsgesetz', ask: 'Soll Silvester einfach weitergehen?', holds: 'Über Dir ist Feuerwerk.' },
  { id: 'shreds', name: 'Bürokratieabbaugesetz', ask: 'Sollen alle Akten geschreddert werden?', holds: 'Es regnet Akten, in Streifen.' },
];
/** One of each five shows is a vote, and each law has its turn. */
export const lawOf = (n: number): Law => LAWS[((Math.floor(n / KINDS.length) % LAWS.length) + LAWS.length) % LAWS.length];

/** A vote that is over. `at`: the second of the server at which it was. */
export interface Enacted { n: number; gate: Gate; at: number }
/** Seconds it holds. */
export const HOLDS = 600;
/** Seconds the law still holds, 0 when there is none. */
export const leftOf = (e: Enacted | null, now: number): number => (e && e.gate !== 1 && now - e.at < HOLDS && now > e.at - 5 ? Math.min(HOLDS, HOLDS - (now - e.at)) : 0);
/** How much of it holds: all, half or nothing. */
export const powerOf = (e: Enacted | null, now: number): number => (leftOf(e, now) > 0 ? (e!.gate === 0 ? 1 : 0.5) : 0);
/** What the laws do to whoever walks: how many times as fast, and how many times as strong a jump. */
export function gaitOf(e: Enacted | null, now: number): { speed: number; leap: number } { const k = powerOf(e, now), id = k ? lawOf(e!.n).id : null; return { speed: id === 'pace' ? 1 + k / 3 : 1, leap: id === 'leap' ? 1 + 0.5 * k : 1 }; }

/** Metres from the memorials and churches within which nothing bangs and no paper falls, whatever the law says. */
const HUSH = 90;
/** How much of the fireworks and of the rain of paper there is where somebody stands. */
export function showAt(now: { law: Law; power: number } | null, x: number, z: number): { sky: number; shreds: number } { const id = now && toStill(x, z) > HUSH ? now.law.id : null; return { sky: id === 'sky' ? now!.power : 0, shreds: id === 'shreds' ? now!.power : 0 }; }

/** Seconds of a leap of one of the rams, and where it is in the meantime: metres ahead of its door (behind it below 0), metres above the ground, and how far its legs are stretched. */
export const LEAP = 1.7;
export function leapAt(t: number): { ahead: number; up: number; pitch: number; stretch: number; there: number } {
  const u = Math.min(1, Math.max(0, t / LEAP)), air = Math.min(1, Math.max(0, (u - 0.18) / 0.64)), arc = 4 * air * (1 - air), edge = (a: number, b: number) => { const k = Math.min(1, Math.max(0, (u - a) / (b - a))); return k * k * (3 - 2 * k); };
  return { ahead: 6.5 - 13 * u, up: 1.55 * arc, pitch: 0.42 * (1 - 2 * air) * (arc > 0 ? 1 : 0), stretch: Math.sin(Math.PI * air), there: edge(0, 0.14) * (1 - edge(0.84, 1)) };
}
/** The flock that runs through the door that has won: how many, seconds from one to the next. */
export const FLOCK = { many: 18, every: 0.24 } as const;

export type VoteFest = Pick<Fest, 'n' | 'place'>;
