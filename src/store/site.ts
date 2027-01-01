import { create } from 'zustand';
import { asObject } from '@/services/storage';
import { keepPlace, type Left, sanitizePlace } from './place';
import { useScenes } from './scenes';

/** How far something is. Only what was looked at and tried in the running game is VERIFIED. OPEN is a wish nobody has looked at yet. */
export const STATES = { OPEN: 'Neu von Dir', PLANNED: 'Geplant', 'IN DEVELOPMENT': 'Wird gebaut', IMPLEMENTED: 'Eingebaut', 'LOCALLY BUILT': 'Lokal gebaut', TESTED: 'Getestet', VERIFIED: 'Im Spiel geprüft', 'NEEDS FIX': 'Nachbessern', BLOCKED: 'Blockiert' } as const;
export type SiteState = keyof typeof STATES;
export const VERDICTS = { APPROVED: 'Passt', 'NEEDS FIX': 'Nachbessern', REJECTED: 'Abgelehnt' } as const;
export type Verdict = keyof typeof VERDICTS;
/** The way of each thing through the board. Where it stands follows from its state, from what the player said and from whether the game contains it, so nobody has to keep it up by hand. */
export const STAGES = {
  open: { name: 'Offen', says: 'Deine Wünsche und Fehler, daran baut noch niemand.' }, plan: { name: 'Geplant', says: 'Steht auf der Liste, kommt später.' }, build: { name: 'Wird gebaut', says: 'Daran wird gerade gearbeitet.' },
  wait: { name: 'Fertig, noch nicht im Spiel', says: 'Gebaut und von Claude geprüft. Wird der Reihe nach ins Testspiel eingebaut.' }, test: { name: 'Jetzt testen', says: 'Im Testspiel und von Claude geprüft. Jetzt bist Du dran.' }, done: { name: 'Von Dir getestet', says: 'Hast Du mit „Passt“ abgenommen.' },
} as const;
export type Stage = keyof typeof STAGES;
export function stageOf({ state, verdict, inGame }: Pick<SiteItem, 'state' | 'verdict' | 'inGame'>): Stage {
  if (verdict === 'APPROVED') return 'done';
  if (state === 'OPEN' || state === 'NEEDS FIX' || state === 'BLOCKED') return 'open';
  return state === 'PLANNED' ? 'plan' : state === 'IN DEVELOPMENT' || state === 'IMPLEMENTED' || state === 'LOCALLY BUILT' ? 'build' : inGame ? 'test' : 'wait';
}
/** One line of what was said about a thing: by the player, with the place and the picture it was said at, or the answer to it. */
export interface Said { at: string; verdict: Verdict | 'FIRST' | 'WISH' | 'NOTE' | null; words: string; reply: string; place: Left | null; image: string; about: string }
/** Something that was changed: what, where it is and how to try it. `path` leads to a page instead of a place in Berlin. */
/** What is worked on as a kind and moves about: it carries a sign, see SiteSigns. */
export type SiteTarget = 'robots' | 'people' | 'cars';
const KINDS: Record<SiteTarget, string> = { robots: '', people: '', cars: '' };
export interface SiteItem { target: SiteTarget | null; id: string; title: string; what: string; test: string; limits: string; state: SiteState; at: string; place: Left | null; path: string; images: string[]; verdict: Verdict | null; words: string; area: string; /** the game contains it */ inGame: boolean; /** its place in the queue until then */ turn: number; /** the player wants it before the others */ first: boolean; talk: Said[] }
/** What is being built right now. */
export interface SiteNow { target: SiteTarget | null; title: string; step: string; steps: string[]; done: number; at: string; place: Left | null; path: string }
export interface Site { at: string; now: SiteNow | null; items: SiteItem[]; build: { version: string; commit: string; at: string; files: string[]; points: { commit: string; at: string; text: string }[]; checks: { name: string; result: string; ok: boolean }[] } }

const text = (v: unknown, most = 600) => (typeof v === 'string' ? v.slice(0, most) : ''), list = <T,>(v: unknown, one: (o: Record<string, unknown>, raw: unknown) => T, most = 400): T[] => (Array.isArray(v) ? v.slice(0, most).map((o: unknown) => one(asObject(o), o)) : []);
const oneOf = <T extends string>(v: unknown, all: Record<T, string>): T | null => (typeof v === 'string' && v in all ? v as T : null);

const SAID = { ...VERDICTS, FIRST: '', WISH: '', NOTE: '' }, picture = (v: unknown): string => (/^[\w-]+\.(?:jpg|png)$/.test(text(v, 80)) ? text(v, 80) : '');
const page = (v: unknown): string => (/^\/[\w/-]*$/.test(text(v)) ? text(v) : '');
/** The file is written by tools/werkstatt.mjs while somebody reads it: whatever is missing in it is empty. */
export function sanitizeSite(raw: unknown): Site {
  const r = asObject(raw), n = asObject(r.now), b = asObject(r.build);
  return {
    at: text(r.at), now: n.title ? { target: oneOf(n.target, KINDS), title: text(n.title), step: text(n.step), steps: list(n.steps, (_, s) => text(s, 120)), done: Math.max(0, Number(n.done) || 0), at: text(n.at), place: sanitizePlace(n.place), path: page(n.path) } : null,
    items: list(r.items, (o) => ({ target: oneOf(o.target, KINDS), id: text(o.id, 60), title: text(o.title), what: text(o.what, 2000), test: text(o.test, 2000), limits: text(o.limits, 2000), state: oneOf(o.state, STATES) ?? 'PLANNED', at: text(o.at), place: sanitizePlace(o.place), path: page(o.path), images: list(o.images, (_, s) => picture(s)).filter(Boolean), verdict: oneOf(o.verdict, VERDICTS), words: text(o.words, 5000), area: text(o.area, 40) || 'Sonstiges', inGame: o.inGame !== false, turn: Number(o.turn) || 99, first: o.first === true,
      talk: list(o.talk, (s) => ({ at: text(s.at), verdict: oneOf(s.verdict, SAID), words: text(s.words, 5000), reply: text(s.reply, 2000), place: sanitizePlace(s.place), image: picture(s.image), about: text(s.about, 1200) })) })).filter((i) => i.id && i.title),
    build: { version: text(b.version), commit: text(b.commit), at: text(b.at), files: list(b.files, (_, s) => text(s, 200), 200), points: list(b.points, (o) => ({ commit: text(o.commit), at: text(o.at), text: text(o.text, 200) })), checks: list(b.checks, (o) => ({ name: text(o.name), result: text(o.result), ok: o.ok === true })) },
  };
}

/** Beside the game and not in it: the server for development hands the folder out as it is, a published build knows nothing of it. */
const FOLDER = `${import.meta.env.BASE_URL}werkstatt/`, EVERY = 2000;
export const siteImage = (name: string) => `${FOLDER}bilder/${name}`;
const ROUND = 'pk-testrunde', kept = (): string[] => { try { return list(JSON.parse(sessionStorage.getItem(ROUND) ?? '[]'), (_, s) => text(s, 60)).filter(Boolean); } catch { return []; } };
export const useSite = create<{ site: Site | null; /** what went wrong since the page was opened */ errors: string[]; /** what is still to be tried in this round, the next one first; it outlives a page that loads anew */ round: string[]; /** what one saw when the board was opened in Berlin */ spot: Spot | null }>(() => ({ site: null, errors: [], round: kept(), spot: null }));
export function setRound(round: string[]) { useSite.setState({ round }); try { sessionStorage.setItem(ROUND, JSON.stringify(round)); } catch { /* then it ends with the page */ } }

/** Where somebody stands while they say something, and what they see. */
export interface Spot { place: Left | null; about: string; image: string }
/** What the player says. It arrives at once and without the game server, which takes ten messages an hour. */
export async function answer(ids: string[], verdict: Verdict | 'FIRST' | 'WISH' | 'NOTE', words = '', spot: Spot | null = null): Promise<boolean> {
  const { errors } = useSite.getState(), about = [spot?.about, ...(verdict === 'APPROVED' ? [] : errors.slice(0, 3).map((e) => `Fehler: ${e}`))].filter(Boolean).join('\n');
  try { const r = await fetch(`${FOLDER}antwort`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids, verdict, words, about, place: spot?.place, image: spot?.image }) }); if (r.ok) await look(); return r.ok; } catch { return false; }
}

/** Berlin begins there the next time. As a kept place and not as part of the address: when the page loads anew by itself, one still stands where one has walked to since. */
export function beginAt(place: Left) { keepPlace(place); useScenes.getState().mark({ arrived: true }); }
/** The page where one sees what is being built at the moment. When that is a place in Berlin, Berlin begins there. */
export async function toSite(): Promise<string> { await look(); const now = useSite.getState().site?.now; if (now?.place) { beginAt(now.place); return '/berlin'; } return now?.path || '/baustelle'; }

let users = 0, timer = 0, seen = '';
async function look() {
  try {
    const r = await fetch(`${FOLDER}stand.json`, { cache: 'no-store' }), body = r.ok ? await r.text() : '';
    // for an address it does not know the server sends the page of the game
    if (body.startsWith('{') && body !== seen) { seen = body; useSite.setState({ site: sanitizeSite(JSON.parse(body)) }); }
  } catch { /* half written, or the server is just starting: the next look is near */ }
}
const wrong = (e: ErrorEvent | PromiseRejectionEvent) => { const what = 'message' in e ? e.message : String((e as PromiseRejectionEvent).reason); useSite.setState((s) => ({ errors: [what.slice(0, 300), ...s.errors].slice(0, 20) })); };
/** Looks at the board every two seconds for as long as somebody shows it. */
export function watchSite(): () => void {
  if (!users++) { void look(); timer = window.setInterval(() => void look(), EVERY); addEventListener('error', wrong); addEventListener('unhandledrejection', wrong); }
  return () => { if (!--users) { clearInterval(timer); removeEventListener('error', wrong); removeEventListener('unhandledrejection', wrong); } };
}
/** How long ago, in words. */
export function ago(at: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(at)) / 1000)); if (!Number.isFinite(s)) return '';
  const many = (n: number, one: string) => `vor ${n} ${one}${n === 1 ? '' : 'n'}`;
  return s < 60 ? many(s, 'Sekunde') : s < 3600 ? many(Math.round(s / 60), 'Minute') : s < 86400 ? many(Math.round(s / 3600), 'Stunde') : `am ${new Date(at).toLocaleDateString('de-DE')}`;
}
