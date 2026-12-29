import { onlineUrl } from '@/game/net/OnlineClient';

export interface ServerProfile { nick: string; password: boolean; rev: number; save: unknown; token?: string }
/** `away`: the server did not answer, or not like one that knows profiles. That says nothing about the player. */
export type ProfileError = 'taken' | 'nick' | 'login' | 'token' | 'old' | 'password' | 'rate' | 'no-password' | 'away';
export type Answer<T> = { ok: true; value: T } | { ok: false; error: ProfileError; value?: ServerProfile };

/** While the game is developed, a phone in the same network asks the computer it has the page from, never the server of the players. */
export const serverUrl = () => (import.meta.env.DEV ? `http://${location.hostname}:8080` : onlineUrl().replace(/^ws/, 'http'));
const KNOWN: readonly string[] = ['taken', 'nick', 'login', 'token', 'old', 'password', 'rate', 'no-password'];

export async function askProfile<T = ServerProfile>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path = '', token: string | null = null, body?: unknown, keepalive = false): Promise<Answer<T>> {
  try {
    const r = await fetch(`${serverUrl()}/profile${path}`, { method, keepalive, signal: AbortSignal.timeout(10_000), headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const v = await r.json() as { ok?: boolean; error?: string };
    if (r.ok && v.ok) return { ok: true, value: v as T };
    return { ok: false, error: KNOWN.includes(v.error ?? '') ? v.error as ProfileError : 'away', ...(v.error === 'rev' ? { value: v as unknown as ServerProfile } : {}) };
  } catch { return { ok: false, error: 'away' }; }
}
