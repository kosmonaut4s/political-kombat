import { onlineUrl } from '@/game/net/OnlineClient';

export interface GameConfig {
  announcement: string; announcementFrom: string; announcementUntil: string;
  feedbackEnabled: boolean; maintenance: string; onlineEnabled: boolean; statsEnabled: boolean;
}
export const DEFAULT_CONFIG: GameConfig = { announcement: '', announcementFrom: '', announcementUntil: '', feedbackEnabled: true, maintenance: '', onlineEnabled: true, statsEnabled: true };
export type FeedbackStatus = 'new' | 'doing' | 'done';
export interface FeedbackItem { id: string; category: string; text: string; lang: string; version: string; at: string; status?: FeedbackStatus; reply?: string; replyAt?: string }
export interface GameStats {
  visits: number; fights: number; onlineRooms: number; fighters: Record<string, number>;
  days: Record<string, { visits: number; fights: number; onlineRooms: number; uniqueVisitors?: number }>;
  likes?: number; visitsToday?: number; visits7d?: number; uniqueVisitors?: number; uniqueToday?: number; unique7d?: number;
}
export interface AdminStatus {
  ok: boolean; serverVersion: string; uptimeSeconds: number; rooms: number; feedback: number; feedbackNew: number; now: string;
  /** Where the server keeps its file. `memory`: it has no folder for it and forgets everything with the next restart. `failed`: the last attempt to write went wrong, a restart brings back what was written before. */
  storage?: 'disk' | 'memory' | 'failed';
}

const httpBase = () => onlineUrl().replace(/^ws/, 'http');
async function call(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${httpBase()}${path}`, { ...init, headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) } });
}
export async function fetchConfig(): Promise<GameConfig | null> {
  try { const r = await call('/config'); return r.ok ? { ...DEFAULT_CONFIG, ...(await r.json() as Partial<GameConfig>) } : null; } catch { return null; }
}
const VISITOR = 'pk-visitor';
/** Random anonymous token so the server can count unique visitors (it stores only a salted hash). */
function visitorToken(): string {
  try {
    let v = localStorage.getItem(VISITOR) ?? '';
    if (!/^[A-Za-z0-9-]{16,64}$/.test(v)) {
      v = typeof crypto.randomUUID === 'function' ? crypto.randomUUID()
        : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(VISITOR, v);
    }
    return v;
  } catch { return ''; }
}
/** Privacy-friendly counters; a visit carries the anonymous token, nothing else identifying. */
export function sendStat(event: 'visit' | 'fight', fighter = ''): void {
  try {
    const visitor = event === 'visit' ? visitorToken() : '';
    void fetch(`${httpBase()}/stats`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event, fighter, visitor }), keepalive: true }).catch(() => undefined);
  } catch { /* statistics never block the game */ }
}
const RECEIPTS = 'pk-feedback-receipts';
export function feedbackReceipts(): string[] {
  try { const v = JSON.parse(localStorage.getItem(RECEIPTS) ?? '[]') as unknown; return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; }
}
export async function sendFeedback(category: string, text: string, lang: string): Promise<boolean> {
  try {
    const r = await call('/feedback', { method: 'POST', body: JSON.stringify({ category, text, lang, version: __APP_VERSION__, website: '' }) });
    if (!r.ok) return false;
    const { id } = await r.json() as { id?: string };
    if (id) { try { localStorage.setItem(RECEIPTS, JSON.stringify([id, ...feedbackReceipts()].slice(0, 20))); } catch { /* receipt is a bonus */ } }
    return true;
  } catch { return false; }
}
export async function myFeedback(): Promise<FeedbackItem[]> {
  const out: FeedbackItem[] = [];
  for (const id of feedbackReceipts()) {
    try { const r = await call(`/feedback/${encodeURIComponent(id)}`); if (r.ok) out.push(await r.json() as FeedbackItem); } catch { /* offline */ }
  }
  return out;
}
export async function adminLogin(password: string): Promise<string | null> {
  try {
    const r = await call('/admin/login', { method: 'POST', body: JSON.stringify({ password }) });
    if (!r.ok) return null;
    return (await r.json() as { token: string }).token;
  } catch { return null; }
}
const auth = (token: string) => ({ authorization: `Bearer ${token}` });
/** null: the login has ended. undefined: the server did not answer, or not properly; that says nothing about the login. */
export async function adminFeedback(token: string): Promise<FeedbackItem[] | null | undefined> {
  try { const r = await call('/admin/feedback', { headers: auth(token) }); return r.ok ? (await r.json() as { items: FeedbackItem[] }).items : r.status === 401 ? null : undefined; } catch { return undefined; }
}
export async function adminDelete(token: string, id: string): Promise<boolean> {
  try { return (await call(`/admin/feedback/${encodeURIComponent(id)}`, { method: 'DELETE', headers: auth(token) })).ok; } catch { return false; }
}
export async function adminUpdateFeedback(token: string, id: string, patch: { status?: FeedbackStatus; reply?: string }): Promise<boolean> {
  try { return (await call(`/admin/feedback/${encodeURIComponent(id)}`, { method: 'PUT', headers: auth(token), body: JSON.stringify(patch) })).ok; } catch { return false; }
}
export async function adminFullConfig(token: string): Promise<GameConfig | null> {
  try { const r = await call('/admin/config', { headers: auth(token) }); return r.ok ? { ...DEFAULT_CONFIG, ...(await r.json() as { config: Partial<GameConfig> }).config } : null; } catch { return null; }
}
/** Only the fields that are to change; the server leaves the others alone. */
export async function adminConfig(token: string, change: Partial<GameConfig>): Promise<boolean> {
  try { return (await call('/admin/config', { method: 'PUT', headers: auth(token), body: JSON.stringify(change) })).ok; } catch { return false; }
}
export async function adminStats(token: string): Promise<GameStats | null> {
  try { const r = await call('/admin/stats', { headers: auth(token) }); return r.ok ? (await r.json() as { stats: GameStats }).stats : null; } catch { return null; }
}
export async function adminStatus(token: string): Promise<AdminStatus | null> {
  try { const r = await call('/admin/status', { headers: auth(token) }); return r.ok ? await r.json() as AdminStatus : null; } catch { return null; }
}
export async function adminExport(token: string): Promise<boolean> {
  try {
    const r = await call('/admin/export', { headers: auth(token) });
    if (!r.ok) return false;
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement('a'); a.href = url; a.download = 'political-kombat-backup.json'; a.click();
    URL.revokeObjectURL(url);
    return true;
  } catch { return false; }
}
