/**
 * The revolving door on Pariser Platz: whoever has watched over something goes in on one side and comes out on the other as somebody who advises on just that. It never stands still, and where
 * its wings are follows from the time alone, so everybody in the city sees the same door and the same people in it. Needs nothing of the picture: the names of the titles are read everywhere.
 */
const TAU = Math.PI * 2, QUARTER = Math.PI / 2;
/** Its middle; its front, where one goes in as somebody who watches, looks to the Gate and the government. Metres from there to the inside of the glass and to the edge of its step; how far each opening reaches to both sides; the height of its floor, of its wings and of its roof. */
export const DOOR = { x: -20, z: 279.5, turn: -QUARTER, r: 3.5, out: 3.96, half: (43 * Math.PI) / 180, step: 0.046, high: 5.18, roof: 6.8 } as const;
/** Seconds of one turn, and what it turns in one second. */
export const ROUND = 12, SPEED = TAU / ROUND;
/** Where the first of its four wings is, as an angle from the front to the side of the square. */
export const wingAt = (time: number): number => ((time % ROUND) / ROUND) * TAU;

const C = Math.cos(DOOR.turn), S = Math.sin(DOOR.turn);
export const toWorld = (u: number, v: number): [x: number, z: number] => [DOOR.x + u * C + v * S, DOOR.z - u * S + v * C];
export const toLocal = (x: number, z: number): [u: number, v: number] => { const a = x - DOOR.x, b = z - DOOR.z; return [a * C - b * S, a * S + b * C]; };
const mod = (v: number, n: number) => ((v % n) + n) % n, clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), ease = (k: number) => { const v = clamp(k, 0, 1); return v * v * (3 - 2 * v); };

// ------------------------------------------------------------------ the titles
/** What somebody watches over, and then advises on. */
export const AREAS = ['Schlaglöcher', 'Funklöcher', 'Warteschlangen', 'Drohnenverkehr', 'Pfandautomaten', 'Ampelphasen', 'Parkscheine', 'Glasfaser, demnächst', 'Kaffeeküchen', 'Drehtüren'] as const;
/** In which office somebody comes out: 0 watches, 1 advises. */
export type Side = 0 | 1;
export const SIDES = ['Aufsicht', 'Beratung'] as const;
export interface Post { side: Side; area: number }
/** As it travels with the look of a player (actor/wear.ts). */
export const idOf = ({ side, area }: Post): string => `tuer-${side}-${area}`;
export const postOf = (id: string): Post | null => { const m = /^tuer-([01])-(\d)$/.exec(id); return m && { side: Number(m[1]) as Side, area: Number(m[2]) }; };

// ------------------------------------------------------------------ the player in it
/** Metres that somebody keeps from a wing, from the middle and from the glass. */
const ARM = 0.46, CORE = 0.98, EDGE = 0.42;
/** Where somebody in the door is pushed to, `wing` as of wingAt, or null where nothing touches them. They never get through a wing, neither backwards nor by running. */
export function pushed(u: number, v: number, wing: number): [u: number, v: number] | null {
  const r = Math.hypot(u, v); if (r > DOOR.r) return null; const a = Math.atan2(u, v), side = mod(a + Math.PI / 2, Math.PI) - Math.PI / 2, far = Math.max(CORE, Math.abs(side) < DOOR.half - 0.12 ? r : Math.min(r, DOOR.r - EDGE));
  const from = wing + Math.floor((a - wing) / QUARTER) * QUARTER, least = Math.asin(ARM / far), b = from + clamp(a - from, least, QUARTER - least); return Math.abs(b - a) < 1e-6 && Math.abs(far - r) < 1e-6 ? null : [far * Math.sin(b), far * Math.cos(b)];
}
/** The way of the player through it. */
export class Passage {
  /** the side they have come in on, or null outside */ from: Side | null = null; post: Post | null = null; private next = 0;
  constructor(first = 0) { this.next = first % AREAS.length; }
  /** `in`: they have just gone in; `new`: out on the other side, with a new title; `same`: out again where they came from. */
  update(u: number, v: number): 'in' | 'new' | 'same' | null {
    const r = Math.hypot(u, v), side: Side = v > 0 ? 0 : 1;
    if (this.from === null) { if (r > DOOR.r - 0.15) return null; this.from = side; if (side === 0 || !this.post) { this.post = { side, area: this.next }; this.next = (this.next + 1) % AREAS.length; } return 'in'; }
    if (r < DOOR.r + 0.12) return null; const came = this.from; this.from = null; if (side === came) return 'same'; this.post = { side, area: this.post!.area }; return 'new';
  }
  /** Seconds until the opening on the other side: that is how long one has to wait between two such offices. */
  left(u: number, v: number): number { return this.from === null ? 0 : mod((this.from ? 0 : Math.PI) - 0.3 - Math.atan2(u, v), TAU) / SPEED; }
}

// ------------------------------------------------------------------ everybody else in it
/** Quarter turns that somebody needs until they are where they were, and those with which each of them begins: nobody meets anybody in the same quarter of the door. */
const TURNS = 16, FIRST = [0, 15, 8, 7, 4, 11] as const, HALF = (TURNS / 2) * (ROUND / 4);
export const WALKERS = FIRST.length;
/** Metres from the middle in the door, where they step in and out, and how far from the middle of the opening that is. */
const IN = 2.1, OUT = 3.75, STEPS = 0.36, PACE = 1.12;
export interface Walker { /** place and direction in metres around the door */ u: number; v: number; face: number; /** on their feet, or doing what they came out for */ walks: boolean; /** null in the door: there nobody is anything */ post: Post | null }
type Point = readonly [number, number];
/** The way outside from one step to the other, of the one with that number: out, a little chat, and in again. */
const loops = FIRST.map((_, i) => {
  const k = (i * 0.618) % 1, [a, b]: Point[] = [[-OUT * Math.sin(STEPS), -OUT * Math.cos(STEPS)], [OUT * Math.sin(STEPS), -OUT * Math.cos(STEPS)]], deep = 7.3 + 1.7 * k, aside = (k - 0.5) * 2.2, p: Point[] = [[a[0] * 0.72, a[1] + 1.2], a, [-1.7 + aside * 0.2, -5.4], [-1.25 + aside, -deep + 0.5], [aside, -deep], [1.25 + aside, -deep + 0.6], [1.7 + aside * 0.2, -5.4], b, [b[0] * 0.72, b[1] + 1.2]];
  // a smooth line through all of these points, and how far it is along it
  const way: [number, number, number][] = []; let long = 0, mid = 0;
  for (let n = 1; n < p.length - 2; n++) for (let s = 0; s < 12; s++) {
    const t = s / 12, at = (c: 0 | 1) => { const [q, w, e, r] = [p[n - 1][c], p[n][c], p[n + 1][c], p[n + 2][c]]; return 0.5 * (2 * w + (e - q) * t + (2 * q - 5 * w + 4 * e - r) * t * t + (3 * w - q - 3 * e + r) * t ** 3); }, x = at(0), y = at(1), was = way.at(-1); if (was) long += Math.hypot(x - was[1], y - was[2]); if (n === 4 && !s) mid = long; way.push([long, x, y]);
  }
  long += Math.hypot(b[0] - way.at(-1)![1], b[1] - way.at(-1)![2]); way.push([long, b[0], b[1]]); return { way, long, mid };
});
function along({ way }: (typeof loops)[number], far: number): Point { let i = 1; while (i < way.length - 1 && way[i][0] < far) i++; const [a, x, y] = way[i - 1], [b, p, q] = way[i], k = clamp((far - a) / (b - a || 1), 0, 1); return [x + (p - x) * k, y + (q - y) * k]; }
/** Where the one with this number is. Outside half of them advise, and after the next half turn they watch again, always over the same; only after that it is something new. */
export function walkerAt(i: number, time: number): Walker {
  const own = time - FIRST[i] * (ROUND / 4), /* it becomes something new while they are in the door */ full = Math.floor((own - 1.5) / (2 * HALF)), t = mod(own, 2 * HALF), back = t >= HALF, area = mod(i * 3 + full, AREAS.length);
  const place = (s: number): { at: Point; walks: boolean; inside: boolean } => {
    // the middle of their quarter of the door, from the moment in which it is at the opening
    const c = SPEED * s - Math.PI / 4; if (c < -STEPS) { const loop = loops[i]; return { at: [-along(loop, loop.long + (c + STEPS) / SPEED * PACE)[0], -along(loop, loop.long + (c + STEPS) / SPEED * PACE)[1]], walks: true, inside: false }; }
    if (c < Math.PI + STEPS) { const r = OUT - (OUT - IN) * ease((c + STEPS) / 0.8) * ease((Math.PI + STEPS - c) / 0.8); return { at: [r * Math.sin(c), r * Math.cos(c)], walks: true, inside: true }; }
    const loop = loops[i], out = s - (Math.PI + STEPS + Math.PI / 4) / SPEED, home = HALF - s + (Math.PI / 4 - STEPS) / SPEED, there = loop.mid / PACE, again = (loop.long - loop.mid) / PACE;
    return out < there ? { at: along(loop, out * PACE), walks: true, inside: false } : home < again ? { at: along(loop, loop.long - home * PACE), walks: true, inside: false } : { at: along(loop, loop.mid), walks: false, inside: false };
  };
  const s = back ? t - HALF : t, flip = back ? -1 : 1, { at: [x, y], walks, inside } = place(s), [p, q] = walks ? place(Math.min(HALF - 1e-3, s + 0.06)).at : [x, y];
  // who has just gone in on this side comes out on the other; before the door they are still what they were
  const side: Side = (SPEED * s - Math.PI / 4 > Math.PI / 2) !== back ? 1 : 0;
  return { u: x * flip, v: y * flip, face: Math.atan2((p - x) * flip, (q - y) * flip), walks, post: inside && Math.hypot(x, y) < DOOR.r ? null : { side, area } };
}
