import type { ArenaId } from '@/game/arenas/types';

/**
 * Wire format of the private-room online mode. The relay server in `server/` speaks the same
 * protocol and runs the same field-by-field checks; whatever arrives from the network is
 * untrusted on both ends. The server only relays inputs — it never counts a result, so a
 * modified client can at most ruin its own match, not a ranking (there is none yet).
 */
export const PROTOCOL = 2;
/** inputs repeated in each packet, so that single lost packets do no harm */
export const REDUNDANCY = 12;
const MAX_FRAME = 60 * 60 * 30;
/** A `check` for this frame, which no fight ever reaches, carries the fingerprint of the rules (`stamp.ts`); versions that do not know it take no notice. */
export const STAMP_FRAME = MAX_FRAME;
/** 13 input bits: the 12 buttons plus Btn.SKIP (4096), which skips intro/finisher cinematics. */
const INPUT_BITS = 0x1fff;

/** Fixed rules for online fights, so both sides simulate the same match. */
export const ONLINE_RULES = { roundsToWin: 2, time: 99, finishers: true } as const;

export interface RoomPlayer { name: string; fighter: string; outfit: number; ready: boolean; connected: boolean }
export interface StartPlayer { name: string; fighter: string; outfit: number }

export type ClientMessage =
  | { t: 'create'; name: string; fighter: string; outfit: number; build: string; protocol: number }
  | { t: 'join'; code: string; name: string; fighter: string; outfit: number; build: string; protocol: number }
  | { t: 'pick'; fighter: string; outfit: number }
  | { t: 'arena'; arena: ArenaId }
  | { t: 'ready'; ready: boolean }
  | { t: 'input'; from: number; masks: number[]; ack: number }
  | { t: 'check'; frame: number; hash: number }
  | { t: 'rematch'; accept: boolean }
  | { t: 'leave' }
  | { t: 'ping'; at: number };

export type ServerMessage =
  | { t: 'room'; code: string; side: 0 | 1; arena: ArenaId; players: [RoomPlayer | null, RoomPlayer | null] }
  | { t: 'start'; seed: number; arena: ArenaId; side: 0 | 1; players: [StartPlayer, StartPlayer]; rules: typeof ONLINE_RULES }
  | { t: 'input'; from: number; masks: number[]; ack: number }
  | { t: 'check'; frame: number; hash: number }
  | { t: 'rematch'; accept: boolean }
  | { t: 'peer-left' }
  | { t: 'error'; code: string; message: string }
  | { t: 'pong'; at: number };

/** Kept for the rollback tests: the fight-time subset of the protocol. */
export type NetMessage =
  | { t: 'hello'; protocol: number; build: string; fighter: string; outfit: number }
  | { t: 'start'; seed: number; arena: ArenaId; side: 0 | 1 }
  | { t: 'input'; from: number; masks: number[]; ack: number }
  | { t: 'check'; frame: number; hash: number };

const int = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const word = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max && /^[\w.-]+$/.test(v);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null);
/** Display names are shown to the other player: short, printable, no markup. */
const name = (v: unknown): v is string => typeof v === 'string' && v.trim().length >= 1 && v.length <= 20 && !/[<>&]/.test(v) && [...v].every((c) => c >= ' ' && c !== '\u007f');

function inputOf(m: Record<string, unknown>): { from: number; masks: number[]; ack: number } | null {
  const { from, masks, ack } = m;
  if (!int(from, 0, MAX_FRAME) || !int(ack, -1, MAX_FRAME) || !Array.isArray(masks) || masks.length < 1 || masks.length > REDUNDANCY) return null;
  return masks.every((v) => int(v, 0, INPUT_BITS)) ? { from, masks: [...masks] as number[], ack } : null;
}
const checkOf = (m: Record<string, unknown>) => (int(m.frame, 0, MAX_FRAME) && int(m.hash, 0, 0xffffffff) ? { frame: m.frame, hash: m.hash } : null);

/** Returns a clean copy of the message, or null if anything about it is wrong. */
export function parseMessage(raw: string, known: { fighters: readonly string[]; arenas: readonly string[] }): NetMessage | null {
  if (raw.length > 512) return null;
  let m: Record<string, unknown>;
  try { const v: unknown = JSON.parse(raw); const o = obj(v); if (!o) return null; m = o; } catch { return null; }
  switch (m.t) {
    case 'hello': return int(m.protocol, 0, 9999) && word(m.build, 24) && word(m.fighter, 24) && known.fighters.includes(m.fighter) && int(m.outfit, 0, 7) ? { t: 'hello', protocol: m.protocol, build: m.build, fighter: m.fighter, outfit: m.outfit } : null;
    case 'start': return int(m.seed, 0, 0xffffffff) && word(m.arena, 24) && known.arenas.includes(m.arena) && int(m.side, 0, 1) ? { t: 'start', seed: m.seed, arena: m.arena as ArenaId, side: m.side as 0 | 1 } : null;
    case 'input': { const i = inputOf(m); return i ? { t: 'input', ...i } : null; }
    case 'check': { const c = checkOf(m); return c ? { t: 'check', ...c } : null; }
    default: return null;
  }
}

function roomPlayer(v: unknown, known: { fighters: readonly string[] }): RoomPlayer | null {
  if (v === null) return null;
  const m = obj(v);
  if (!m || !name(m.name) || !word(m.fighter, 24) || !known.fighters.includes(m.fighter) || !int(m.outfit, 0, 7) || typeof m.ready !== 'boolean' || typeof m.connected !== 'boolean') return null;
  return { name: m.name, fighter: m.fighter, outfit: m.outfit, ready: m.ready, connected: m.connected };
}
function startPlayer(v: unknown, known: { fighters: readonly string[] }): StartPlayer | null {
  const m = obj(v);
  if (!m || !name(m.name) || !word(m.fighter, 24) || !known.fighters.includes(m.fighter) || !int(m.outfit, 0, 7)) return null;
  return { name: m.name, fighter: m.fighter, outfit: m.outfit };
}

/** Validates a message from the relay server before the client acts on it. */
export function parseServerMessage(raw: string, known: { fighters: readonly string[]; arenas: readonly string[] }): ServerMessage | null {
  if (raw.length > 2048) return null;
  let m: Record<string, unknown>;
  try { const o = obj(JSON.parse(raw) as unknown); if (!o) return null; m = o; } catch { return null; }
  switch (m.t) {
    case 'room': {
      if (!word(m.code, 12) || !int(m.side, 0, 1) || !word(m.arena, 24) || !known.arenas.includes(m.arena) || !Array.isArray(m.players) || m.players.length !== 2) return null;
      const raw = m.players as unknown[];
      const players = raw.map((p) => (p === null ? null : roomPlayer(p, known)));
      if (players.some((p, i) => p === null && raw[i] !== null)) return null;
      return { t: 'room', code: m.code, side: m.side as 0 | 1, arena: m.arena as ArenaId, players: players as [RoomPlayer | null, RoomPlayer | null] };
    }
    case 'start': {
      if (!int(m.seed, 0, 0xffffffff) || !word(m.arena, 24) || !known.arenas.includes(m.arena) || !int(m.side, 0, 1) || !Array.isArray(m.players) || m.players.length !== 2) return null;
      const players = (m.players as unknown[]).map((p) => startPlayer(p, known));
      if (players.some((p) => p === null)) return null;
      const r = obj(m.rules);
      if (!r || r.roundsToWin !== ONLINE_RULES.roundsToWin || r.time !== ONLINE_RULES.time || r.finishers !== ONLINE_RULES.finishers) return null;
      return { t: 'start', seed: m.seed, arena: m.arena as ArenaId, side: m.side as 0 | 1, players: players as [StartPlayer, StartPlayer], rules: ONLINE_RULES };
    }
    case 'input': { const i = inputOf(m); return i ? { t: 'input', ...i } : null; }
    case 'check': { const c = checkOf(m); return c ? { t: 'check', ...c } : null; }
    case 'rematch': return typeof m.accept === 'boolean' ? { t: 'rematch', accept: m.accept } : null;
    case 'peer-left': return { t: 'peer-left' };
    case 'error': return word(m.code, 32) && typeof m.message === 'string' && m.message.length <= 200 ? { t: 'error', code: m.code, message: m.message } : null;
    case 'pong': return typeof m.at === 'number' && Number.isFinite(m.at) ? { t: 'pong', at: m.at } : null;
    default: return null;
  }
}
