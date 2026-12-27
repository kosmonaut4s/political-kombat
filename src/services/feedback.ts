import { onlineUrl } from '@/game/net/OnlineClient';

export interface GameConfig { announcement: string; feedbackEnabled: boolean; maintenance: string }
export interface FeedbackItem { id: string; category: string; text: string; lang: string; version: string; at: string }

const httpBase = () => onlineUrl().replace(/^ws/, 'http');
async function call(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${httpBase()}${path}`, { ...init, headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) } });
}
export async function fetchConfig(): Promise<GameConfig | null> {
  try { const r = await call('/config'); return r.ok ? await r.json() as GameConfig : null; } catch { return null; }
}
export async function sendFeedback(category: string, text: string, lang: string): Promise<boolean> {
  try {
    const r = await call('/feedback', { method: 'POST', body: JSON.stringify({ category, text, lang, version: __APP_VERSION__, website: '' }) });
    return r.ok;
  } catch { return false; }
}
export async function adminLogin(password: string): Promise<string | null> {
  try {
    const r = await call('/admin/login', { method: 'POST', body: JSON.stringify({ password }) });
    if (!r.ok) return null;
    return (await r.json() as { token: string }).token;
  } catch { return null; }
}
const auth = (token: string) => ({ authorization: `Bearer ${token}` });
export async function adminFeedback(token: string): Promise<FeedbackItem[] | null> {
  try { const r = await call('/admin/feedback', { headers: auth(token) }); return r.ok ? (await r.json() as { items: FeedbackItem[] }).items : null; } catch { return null; }
}
export async function adminDelete(token: string, id: string): Promise<boolean> {
  try { return (await call(`/admin/feedback/${encodeURIComponent(id)}`, { method: 'DELETE', headers: auth(token) })).ok; } catch { return false; }
}
export async function adminConfig(token: string, config: GameConfig): Promise<boolean> {
  try { return (await call('/admin/config', { method: 'PUT', headers: auth(token), body: JSON.stringify(config) })).ok; } catch { return false; }
}
