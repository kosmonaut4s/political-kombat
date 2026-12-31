/**
 * "Da steppt der Bär": what the third of the things that happen in the city for everybody is made of. A bear dances on its cassette player in the middle of a square and shows one move after
 * the other. Whoever makes the same gesture while it does so has helped. Which move is on follows from the clock alone, as everything in fests.ts.
 */
import { EMOTES, type Emote } from '../actor/wear';
import { CAST, type Clip, MOVES } from '../people/cast';
import { guestsOf, type RoofGuest } from '../people/roofGuests';
import type { Fest, FestPlace } from './fests';

/** Seconds it goes on with one move, metres from it in which one takes part, beats of the music in a minute, and how high it stands. */
export const STEP = 8, NEAR = 17, BEAT = 120, PLAYER = { wide: 2.8, deep: 0.98, high: 1.7 } as const;
/** Where it stands on each square, and how many sixteenths of a turn from south to east it looks: level ground, nothing beside it and nothing above. */
const STAGES: Readonly<Record<string, readonly [x: number, z: number, turn: number]>> = {
  republik: [-332, 34, 6], leipziger: [-51, 996, 4], schloss: [1427, 281, 6], alex: [2335, -214, 3], spreebogen: [-557, -331, 2], 'hallesches-tor': [802, 2336, 3], oranienplatz: [2430, 1962, 5], nollendorf: [-1676, 2003, 4], tiergarten: [-1300, 502, 7],
};
export const stageOf = ({ id }: FestPlace): { x: number; z: number; yaw: number } => { const [x, z, k] = STAGES[id]; return { x, z, yaw: (k * Math.PI) / 8 }; };

const dice = (a: number, b: number) => { const v = Math.sin(a * 269.5 + b * 183.3) * 43758.5453; return v - Math.floor(v); };
/** Which of the EMOTES each of its rounds is, never the same twice running. */
export function callsOf(n: number, rounds: number): number[] {
  const out: number[] = []; for (let i = 0; i < rounds; i++) out.push(i ? (out[i - 1] + 1 + Math.floor(dice(n % 9973, i) * (EMOTES.length - 1))) % EMOTES.length : Math.floor(dice(n % 9973, 0) * EMOTES.length)); return out;
}
/** The move that is on `t` seconds after it has begun: which round, how long already, what it is and what it was before. */
export function callAt({ n }: Pick<Fest, 'n'>, t: number): { round: number; into: number; which: number; was: number; move: Emote } {
  const round = Math.max(0, Math.floor(t / STEP)), all = callsOf(n, round + 1); return { round, into: Math.max(0, t) - round * STEP, which: all[round], was: all[Math.max(0, round - 1)], move: EMOTES[all[round]] };
}

/** What the people around it do at each of its moves. */
const ALONG: Readonly<Record<string, Clip>> = { wave: 'cheer', laugh: 'laugh', salsa: 'dance', strong: 'clap' };
/** Those who come to see it, in half a ring in front of it. `free`: the height of the ground where somebody can stand. */
export function bearGuests(place: FestPlace, most: number, kinds: number, free: (x: number, z: number) => number | null): RoofGuest[] {
  const { x, z, yaw } = stageOf(place), like = guestsOf({ id: place.id, title: '', line: '', x, y: 0, z, turn: 0, foot: { x, z } }, Infinity, kinds), out: RoofGuest[] = [];
  for (let i = 0; out.length < most && i < 90; i++) {
    const r = 4 + 1.15 * Math.floor(i / 9) + dice(i, 7) * 0.5, a = yaw + ((i * 5) % 9 - 4 + (Math.floor(i / 9) % 2 ? 0.5 : 0) + (dice(i, 3) - 0.5) * 0.4) * 0.42, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, y = free(px, pz); if (y === null) continue;
    const base = like[i % like.length]; out.push({ ...base, avatar: (base.avatar + i) % kinds, own: (base.own + 0.37 * i) % 1, x: px, px, y, z: pz, pz, heading: Math.atan2(x - px, z - pz) + (dice(i, 5) - 0.5) * 0.5 });
  }
  return out;
}
/** They do as it does, each a little later than the other; before it begins they wait, and at the end they cheer or go to sleep on their feet. */
export function join(guests: readonly RoofGuest[], fest: Pick<Fest, 'n'>, t: number, won: number | null, last: number, x: number, y: number, z: number): void {
  const what = (at: number, own: number): Clip => (at < 0 ? (own < 0.4 ? 'talk' : own < 0.7 ? 'look' : 'photo') : won !== null && at > won ? (own < 0.7 ? 'cheer' : 'clap') : at > last ? (own < 0.5 ? 'laugh' : 'photo') : own > 0.88 ? 'photo' : ALONG[callAt(fest, at).move.clip]);
  for (const p of guests) {
    const late = 0.5 + p.own * 0.9, at = t - late, step = Math.floor(at / STEP) * STEP, begun = won !== null && at > won ? won : at > last ? last : at < 0 ? -1e3 : step, long = (c: Clip) => MOVES[CAST[p.avatar].sex][c].seconds, into = at - begun;
    p.clip = what(at, p.own); p.from = what(begun - 0.01, p.own); p.at = (into + p.off) % long(p.clip); p.fromAt = (into + p.off + STEP) % long(p.from); p.mix = p.clip === p.from ? 0 : Math.max(0, 1 - into / 0.4);
    const dx = p.px - x, dz = p.pz - z, d = Math.hypot(dx, dz), push = Math.abs(y - p.y) < 2 && d < 0.7 ? 0.7 - d : 0; p.x = p.px + (d > 0.01 ? dx / d : 1) * push; p.z = p.pz + (d > 0.01 ? dz / d : 0) * push;
  }
}
