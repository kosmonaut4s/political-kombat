import { tr } from '@/i18n';
import { serverUrl } from './profile';

export interface Wallet { credits: number; /** cannot go to other players */ gift: number; xp: number; level: number; next: number; today?: { earned: number; cap: number }; reputation?: Reputation }
export interface Reputation { n: number; stars: number | null }
export type ItemKind = 'skin' | 'colour' | 'pattern' | 'accessory' | 'emote' | 'title' | 'upgrade';
export interface Item { id: string; kind: ItemKind; name: string; price: number; level: number; trade: boolean; effect?: { energy?: number; taxi?: number; ideas?: number }; least?: number; most?: number }
export interface Thing { item: string; bound: boolean; worn: boolean }
export interface Offer { id: string; item: string; kind?: ItemKind; price: number; at: number; until: number; seller?: string }
export interface Entry { id: number; at: number; amount: number; kind: string; ref: string; xp: number }
export type MissionType = 'explore' | 'collect' | 'transport' | 'search' | 'talk' | 'timed' | 'contest' | 'fight';
export interface Point { x: number; z: number }
export interface Part { state: string; until: number; seen: number[]; began: number | null; time: number | null; denied: boolean }
export interface Mission {
  id: string; type: MissionType; title: string; text: string; by: string | null; reputation: Reputation | null; state: string; slots: number; left: number; reward: number; minutes: number; days: number; until: number;
  points?: Point[]; area?: Point & { r: number }; seconds?: number; wins?: number; winners?: number; note?: string; mine: boolean; part?: Part; people?: { nick: string; state: string; until: number; time: number | null }[];
}
export interface Week { week: string; from: number; until: number; id: string; name: string; goal: number; done: number; mine: number; least: number; pay: number; taken: boolean; board: { nick: string; you: boolean; jobs: number; missions: number; points: number }[] }
/** `open`: whoever pays gets it. */
export interface Arena { id: string; name: string; owner: string | null; until: number | null; open: boolean }
export interface MyArena { id: string; since: number; until: number; /** may be paid again now */ extend: boolean; today: number; total: number; visitsToday: number; visits: number }
export interface ArenaList { price: number; days: number; early: number; fee: number; /** what the owner gets of `fee` */ share: number; each: number; /** most the owner gets on one day */ cap: number; level: number; arenas: Arena[]; mine: MyArena | null }
export type Reason = 'insult' | 'harassment' | 'spam' | 'cheating' | 'other';
export type ReportStatus = 'new' | 'doing' | 'done';
export interface Report { id: string; what: 'player' | 'mission' | 'offer'; target: string; about: string; content: string; reason: Reason; text: string; at: number; status: ReportStatus; note: string; reporter: string | null; same: number }

export interface Refusal { ok: false; /** the word of the server; `away`: no answer, or none of a server that knows this */ error: string; level?: number; wait?: number; least?: number; most?: number; /** finds the server has not heard of */ missing?: string[] }
export type Reply<T> = { ok: true; value: T; wallet?: Wallet } | Refusal;
const AWAY: Refusal = { ok: false, error: 'away' };

export async function ask<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, token: string, body?: unknown): Promise<Reply<T>> {
  try {
    const r = await fetch(`${serverUrl()}${path}`, { method, signal: AbortSignal.timeout(10_000), headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    // a server that is older than all of this has no such page
    const v = await r.json().catch(() => (r.status === 404 ? { error: 'unknown' } : null)) as (Omit<Refusal, 'ok'> & { ok?: boolean }) | null;
    if (r.ok && v?.ok) return { ok: true, value: v as unknown as T, wallet: (v as { wallet?: Wallet }).wallet };
    return v && typeof v.error === 'string' ? { ...v, ok: false } : AWAY;
  } catch { return AWAY; }
}
/** What one action is called, so that it is never done twice. `crypto.randomUUID` is not there on a page without https, which a phone gets while the game is developed. */
export const newKey = (): string => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
/** Milliseconds before the same is sent again when nobody has answered. */
const AGAIN = [400, 1500];
/** An action. When the line fails the same goes again with the same key: the server does it once. */
export async function act<T>(path: string, token: string, body: object, key = newKey(), again: readonly number[] = AGAIN): Promise<Reply<T>> {
  for (let i = 0; ; i++) {
    const r = await ask<T>('POST', path, token, { ...body, key });
    if (r.ok || r.error !== 'away' || i >= again.length) return r;
    await new Promise((yes) => setTimeout(yes, again[i]));
  }
}

/** What the words of the server mean, for people. */
export const WRONG: Readonly<Record<string, string>> = {
  away: 'Der Server antwortet nicht.', token: 'Deine Anmeldung ist abgelaufen. Melde Dich im Profil neu an.', login: 'Anmeldung abgelaufen.', storage: 'Der Server kann gerade nichts speichern.',
  poor: 'Dafür reichen Deine Credits nicht.', gift: 'Dein Startgeld gilt nur im Laden und bei Robotern. An andere Spieler gehen nur selbst verdiente Credits.',
  level: 'Das geht erst ab Stufe {level}.', own: 'Das ist Dein eigenes. Selbstbedienung ist hier nicht vorgesehen.', bound: 'Das ist an Dich gebunden und bleibt bei Dir.',
  item: 'Das gibt es nicht mehr.', offer: 'Zu spät: Das Angebot ist weg.', mission: 'Diesen Auftrag gibt es nicht mehr.', job: 'Dieser Auftrag läuft nicht mehr.', player: 'Diesen Spieler gibt es nicht.', target: 'Das gibt es nicht mehr.', unknown: 'Der Server kennt das noch nicht.',
  owned: 'Das hast Du schon.', again: 'Das hast Du schon erledigt.', many: 'Mehr auf einmal geht nicht. Schließ erst etwas ab.', full: 'Alle Plätze sind vergeben.', state: 'Das geht in diesem Stand nicht mehr.',
  price: 'Der Preis passt nicht: {least} bis {most} Credits sind erlaubt.', changed: 'Der Preis hat sich geändert. Sieh noch einmal hin.', goal: 'Das Ziel ist noch nicht erreicht.', missing: 'Das Amt trägt Deine Funde aus diesem Viertel erst noch ein. Das dauert eine halbe Minute, an vollen Tagen bis morgen. Versuch es dann noch einmal.', 'not-in-city': 'Dafür musst Du online in Berlin unterwegs sein.', late: 'Die Zeit ist um.',
  rate: 'Zu viel auf einmal. Versuch es später noch einmal.', soon: 'Das ging schneller als die Verwaltung. Dafür gab es nichts.', day: 'Für heute ist der Topf leer. Morgen geht es weiter.', pair: 'Mit diesem Spieler ist für heute genug gehandelt.', self: 'Das bist Du selbst.',
  taken: 'Zu spät: Die Arena gehört gerade jemand anderem.', 'one-arena': 'Du hast schon eine Arena. Mehr als eine gibt es nicht.', 'not-yours': 'Diese Arena gehört Dir nicht mehr.', early: 'Verlängern geht in den letzten zwei Tagen.',
  title: 'Der Titel braucht 3 bis 60 Buchstaben, ohne Links und ohne Beleidigungen.', text: 'Der Text darf höchstens 400 Zeichen haben, ohne Links und ohne Beleidigungen.', points: 'Es fehlen Orte, oder es sind zu viele.', apart: 'Zwei Orte liegen zu nah beieinander. 30 Meter müssen es sein.', calm: 'Ein Ort liegt an einem Denkmal oder einer Kirche. Dort bleibt es ruhig.', 'too-fast': 'Der Weg ist zu lang für die Zeit. Gib mehr Zeit oder setz die Orte näher.',
  far: 'Dafür musst Du davorstehen.', whole: 'Hier ist nichts mehr kaputt. Such Dir etwas anderes.', spot: 'Hier gibt es nichts zu reparieren.', light: 'Der Server hat noch nicht alle Reparaturen gesehen.', slots: 'Die Zahl der Plätze passt nicht.', reward: 'Die Belohnung passt nicht.', minutes: 'Die Minuten passen nicht.', days: 'Die Zahl der Tage passt nicht.', winners: 'Es muss weniger Gewinner als Plätze geben.', seconds: 'Das Zeitlimit passt nicht.', wins: 'Die Zahl der Siege passt nicht.',
};
export const wrong = (r: Refusal): string => tr(WRONG[r.error === 'price' && r.least === undefined ? 'changed' : r.error] ?? 'Das hat nicht geklappt.', { level: r.level ?? 0, least: r.least ?? 0, most: r.most ?? 0 });

/** The page of the admin. */
export const readReports = (admin: string) => ask<{ reports: Report[] }>('GET', '/admin/reports', admin);
export const answerReport = (admin: string, id: string, patch: { status?: ReportStatus; note?: string }) => ask<object>('PUT', `/admin/reports/${encodeURIComponent(id)}`, admin, patch);
export const takeDown = (admin: string, what: 'mission' | 'offer' | 'arena', id: string) => ask<object>('DELETE', `/admin/${what}s/${encodeURIComponent(id)}`, admin);
/** Without a login: who owns what is no secret. */
export const readArenas = () => ask<ArenaList>('GET', '/arenas', '');
export const readAccount = (admin: string, nick: string, before?: number) => ask<{ nick: string; account: { balance: number; gift: number; xp: number } | null; list: Entry[]; next: number | null }>('GET', `/admin/ledger?nick=${encodeURIComponent(nick)}${before ? `&before=${before}` : ''}`, admin);
export const giveCredits = (admin: string, nick: string, amount: number, key: string) => ask<{ credits: number }>('PUT', '/admin/credits', admin, { nick, amount, key });
export const checkLedger = (admin: string) => ask<{ wrong: unknown[] }>('GET', '/admin/ledger', admin);
