import type { ArenaId } from '@/game/arenas/types';

/**
 * Message format for a future online mode. Nothing in the game opens a connection yet, this file only
 * fixes what may travel over one. Every message is checked field by field, because whatever arrives
 * from the network is untrusted. A server has to run the same checks and must simulate the match
 * itself before it counts a result.
 */
export const PROTOCOL = 1;
/** inputs repeated in each packet, so that single lost packets do no harm */
export const REDUNDANCY = 12;
const MAX_FRAME = 60 * 60 * 30, INPUT_BITS = 0x0fff;

export type NetMessage =
  | { t: 'hello'; protocol: number; build: string; fighter: string; outfit: number }
  | { t: 'start'; seed: number; arena: ArenaId; side: 0 | 1 }
  | { t: 'input'; from: number; masks: number[]; ack: number }
  | { t: 'check'; frame: number; hash: number };

const int = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const word = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max && /^[\w.-]+$/.test(v);

/** Returns a clean copy of the message, or null if anything about it is wrong. */
export function parseMessage(raw: string, known: { fighters: readonly string[]; arenas: readonly string[] }): NetMessage | null {
  if (raw.length > 512) return null;
  let m: Record<string, unknown>;
  try { const v: unknown = JSON.parse(raw); if (!v || typeof v !== 'object' || Array.isArray(v)) return null; m = v as Record<string, unknown>; } catch { return null; }
  switch (m.t) {
    case 'hello': return int(m.protocol, 0, 9999) && word(m.build, 24) && word(m.fighter, 24) && known.fighters.includes(m.fighter) && int(m.outfit, 0, 7) ? { t: 'hello', protocol: m.protocol, build: m.build, fighter: m.fighter, outfit: m.outfit } : null;
    case 'start': return int(m.seed, 0, 0xffffffff) && word(m.arena, 24) && known.arenas.includes(m.arena) && int(m.side, 0, 1) ? { t: 'start', seed: m.seed, arena: m.arena as ArenaId, side: m.side as 0 | 1 } : null;
    case 'input': {
      const { from, masks, ack } = m;
      if (!int(from, 0, MAX_FRAME) || !int(ack, -1, MAX_FRAME) || !Array.isArray(masks) || masks.length < 1 || masks.length > REDUNDANCY) return null;
      return masks.every((v) => int(v, 0, INPUT_BITS)) ? { t: 'input', from, masks: [...masks] as number[], ack } : null;
    }
    case 'check': return int(m.frame, 0, MAX_FRAME) && int(m.hash, 0, 0xffffffff) ? { t: 'check', frame: m.frame, hash: m.hash } : null;
    default: return null;
  }
}
