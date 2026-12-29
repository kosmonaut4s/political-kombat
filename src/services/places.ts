import { serverUrl } from './profile';

/** What can be said about a place, in the order of the buttons. */
export const MOODS = [['like', '👍', 'Gefällt mir'], ['dislike', '👎', 'Gefällt mir nicht'], ['love', '❤️', 'Liebe ich'], ['laugh', '😂', 'Zum Lachen'], ['fire', '🔥', 'Krass'], ['wow', '😮', 'Erstaunlich']] as const;
export type Mood = (typeof MOODS)[number][0];
export type Votes = Partial<Record<Mood, number>>;
export const MAX_IDEAS = 5;
export type IdeaStatus = 'new' | 'doing' | 'done';
export interface Idea { id: string; text: string; name: string; x: number; z: number; heading: number; at: number; status: IdeaStatus; reply: string; /** only the admin is told */ nick?: string }
export interface Opinion { votes?: Votes; mine?: Mood | null; ideas: Idea[] }
export interface Inbox { ideas: Idea[]; places: { place: string; name: string; x: number; z: number; n: number; votes: Votes }[] }
/** `token`: the login has ended. `away`: no answer, or not one of a server that knows this. */
export type PlaceError = 'token' | 'five' | 'rate' | 'away';

async function ask<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, token: string, body?: unknown): Promise<T | PlaceError> {
  try {
    const r = await fetch(`${serverUrl()}${path}`, { method, signal: AbortSignal.timeout(10_000), headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    if (r.ok) return await r.json() as T;
    return r.status === 401 ? 'token' : r.status === 409 ? 'five' : r.status === 429 ? 'rate' : 'away';
  } catch { return 'away'; }
}
interface At { place: string; name: string; x: number; z: number }
export const readPlace = (token: string, place: string) => ask<Opinion>('GET', `/places?place=${encodeURIComponent(place)}`, token);
/** The reactions to every place, for everybody. */
export const readMoods = async (): Promise<{ place: string; x: number; z: number; votes: Votes }[] | null> => { const r = await ask<{ places: { place: string; x: number; z: number; votes: Votes }[] }>('GET', '/places/all', ''); return typeof r === 'string' || !Array.isArray(r.places) ? null : r.places; };
export const votePlace = (token: string, at: At, mood: Mood | null) => ask<Opinion>('PUT', '/places/vote', token, { ...at, mood });
export const sendIdea = (token: string, idea: At & { heading: number; text: string }) => ask<Opinion>('POST', '/places/idea', token, idea);
export const dropIdea = (token: string, id: string) => ask<Opinion>('DELETE', `/places/idea/${encodeURIComponent(id)}`, token);
/** An answer without the lists is none: the page of the admin must not fall over because of it. */
export const readInbox = async (admin: string): Promise<Inbox | PlaceError> => { const r = await ask<Inbox>('GET', '/admin/places', admin); return typeof r === 'string' || (Array.isArray(r.ideas) && Array.isArray(r.places)) ? r : 'away'; };
export const answerIdea = (admin: string, id: string, patch: { status?: IdeaStatus; reply?: string }) => ask<object>('PUT', `/admin/places/${encodeURIComponent(id)}`, admin, patch);
export const deleteIdea = (admin: string, id: string) => ask<object>('DELETE', `/admin/places/${encodeURIComponent(id)}`, admin);
