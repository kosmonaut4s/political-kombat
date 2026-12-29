import { BLOWS } from './blows';
import { CAST, CLIPS, type Clip, MOVES } from './cast';

/** Somebody in the street as the other players hear of them. `own` is the number that tells everybody apart; `turn` counts how often they have changed hands. */
export interface Told {
  own: number; turn: number; avatar: number; /** one of HEROES, or -1 */ guise: number; /** has time for a player */ free: boolean;
  x: number; z: number; heading: number; clip: Clip; at: number; speed: number; umbrella: boolean; tilt: boolean;
}
/** Different people: `own` has as many digits as fit into a message. */
export const OWNS = 2 ** 24;
/** Bytes for each of them, how many fit into a message (the server takes 1024 bytes), and metres from the player that can be said. */
const EACH = 15, AT_ONCE = 44, REACH = 127;
const ALL: readonly Clip[] = [...CLIPS, ...(Object.keys(BLOWS) as (keyof typeof BLOWS)[])], TURN = Math.PI * 2;
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/** As few letters as possible, in as many messages as it takes. */
export function pack(list: readonly Told[], x: number, z: number): string[] {
  const near = list.filter((p) => Math.abs(p.x - x) < REACH && Math.abs(p.z - z) < REACH), out: string[] = [];
  for (let from = 0; from < near.length; from += AT_ONCE) {
    const part = near.slice(from, from + AT_ONCE), a = new Uint8Array(part.length * EACH), v = new DataView(a.buffer);
    part.forEach((p, i) => {
      const o = i * EACH, own = Math.round(p.own * OWNS);
      v.setUint16(o, own >> 8); a[o + 2] = own & 255; a[o + 3] = p.turn; a[o + 4] = p.avatar | (p.free ? 128 : 0); a[o + 5] = p.guise + 1;
      v.setInt16(o + 6, Math.round((p.x - x) * 256)); v.setInt16(o + 8, Math.round((p.z - z) * 256));
      a[o + 10] = Math.round((p.heading / TURN) * 256) & 255; a[o + 11] = ALL.indexOf(p.clip) | (p.umbrella ? 64 : 0) | (p.tilt ? 128 : 0);
      a[o + 12] = byte((p.at / MOVES[CAST[p.avatar].sex][p.clip].seconds) * 255); a[o + 13] = byte(p.speed * 40);
    });
    out.push(btoa(String.fromCharCode(...a)));
  }
  return out;
}

/** Nothing that comes from the network is believed: whoever cannot be is left out. */
export function unpack(text: string, x: number, z: number): Told[] {
  let raw: string; try { raw = atob(text); } catch { return []; }
  const a = Uint8Array.from(raw, (c) => c.charCodeAt(0)), v = new DataView(a.buffer), out: Told[] = [];
  for (let o = 0; o + EACH <= a.length && out.length < AT_ONCE; o += EACH) {
    const avatar = a[o + 4] & 127, clip = ALL[a[o + 11] & 63]; if (!CAST[avatar] || !clip) continue;
    out.push({
      own: (v.getUint16(o) * 256 + a[o + 2]) / OWNS, turn: a[o + 3], avatar, guise: a[o + 5] - 1, free: a[o + 4] > 127, x: x + v.getInt16(o + 6) / 256, z: z + v.getInt16(o + 8) / 256,
      heading: Math.atan2(Math.sin((a[o + 10] / 256) * TURN), Math.cos((a[o + 10] / 256) * TURN)), clip, at: (a[o + 12] / 255) * MOVES[CAST[avatar].sex][clip].seconds, speed: a[o + 13] / 40, umbrella: !!(a[o + 11] & 64), tilt: a[o + 11] > 127,
    });
  }
  return out;
}
/** Two players say that somebody is theirs: it is the one who has taken them last, and otherwise the one who came to the city first. */
export const wins = (turn: number, who: number, other: number, whose: number): boolean => { const d = ((turn - other) << 24) >> 24; return d > 0 || (d === 0 && who < whose); };
