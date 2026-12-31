import { create } from 'zustand';
import { asObject } from '@/services/storage';
import { keepPlace, type Left, sanitizePlace } from './place';
import { useScenes } from './scenes';

/** How far something is. Only what was looked at and tried in the running game is VERIFIED. */
export const STATES = { PLANNED: 'Geplant', 'IN DEVELOPMENT': 'Wird gebaut', IMPLEMENTED: 'Eingebaut', 'LOCALLY BUILT': 'Lokal gebaut', TESTED: 'Getestet', VERIFIED: 'Im Spiel geprüft', 'NEEDS FIX': 'Nachbessern', BLOCKED: 'Blockiert' } as const;
export type SiteState = keyof typeof STATES;
export const VERDICTS = { APPROVED: 'Passt', 'NEEDS FIX': 'Nachbessern', REJECTED: 'Abgelehnt' } as const;
export type Verdict = keyof typeof VERDICTS;
/** Something that was changed: what, where it is and how to try it. `path` leads to a page instead of a place in Berlin. */
/** What is worked on as a kind and moves about: it carries a sign, see SiteSigns. */
export type SiteTarget = 'robots' | 'people' | 'cars';
const KINDS: Record<SiteTarget, string> = { robots: '', people: '', cars: '' };
export interface SiteItem { target: SiteTarget | null; id: string; title: string; what: string; test: string; limits: string; state: SiteState; at: string; place: Left | null; path: string; images: string[]; verdict: Verdict | null; words: string }
/** What is being built right now. */
export interface SiteNow { target: SiteTarget | null; title: string; step: string; steps: string[]; done: number; at: string; place: Left | null; path: string }
export interface Site { at: string; now: SiteNow | null; items: SiteItem[]; build: { version: string; commit: string; at: string; files: string[]; points: { commit: string; at: string; text: string }[]; checks: { name: string; result: string; ok: boolean }[] } }

const text = (v: unknown, most = 600) => (typeof v === 'string' ? v.slice(0, most) : ''), list = <T,>(v: unknown, one: (o: Record<string, unknown>, raw: unknown) => T, most = 60): T[] => (Array.isArray(v) ? v.slice(0, most).map((o: unknown) => one(asObject(o), o)) : []);
const oneOf = <T extends string>(v: unknown, all: Record<T, string>): T | null => (typeof v === 'string' && v in all ? v as T : null);

const page = (v: unknown): string => (/^\/[\w/-]*$/.test(text(v)) ? text(v) : '');
/** The file is written by tools/werkstatt.mjs while somebody reads it: whatever is missing in it is empty. */
export function sanitizeSite(raw: unknown): Site {
  const r = asObject(raw), n = asObject(r.now), b = asObject(r.build);
  return {
    at: text(r.at), now: n.title ? { target: oneOf(n.target, KINDS), title: text(n.title), step: text(n.step), steps: list(n.steps, (_, s) => text(s, 120)), done: Math.max(0, Number(n.done) || 0), at: text(n.at), place: sanitizePlace(n.place), path: page(n.path) } : null,
    items: list(r.items, (o) => ({ target: oneOf(o.target, KINDS), id: text(o.id, 60), title: text(o.title), what: text(o.what, 2000), test: text(o.test, 2000), limits: text(o.limits, 2000), state: oneOf(o.state, STATES) ?? 'PLANNED', at: text(o.at), place: sanitizePlace(o.place), path: page(o.path), images: list(o.images, (_, s) => text(s, 80)).filter((s) => /^[\w-]+\.(?:jpg|png)$/.test(s)), verdict: oneOf(o.verdict, VERDICTS), words: text(o.words, 1000) })).filter((i) => i.id && i.title),
    build: { version: text(b.version), commit: text(b.commit), at: text(b.at), files: list(b.files, (_, s) => text(s, 200), 200), points: list(b.points, (o) => ({ commit: text(o.commit), at: text(o.at), text: text(o.text, 200) })), checks: list(b.checks, (o) => ({ name: text(o.name), result: text(o.result), ok: o.ok === true })) },
  };
}

/** Beside the game and not in it: the server for development hands the folder out as it is, a published build knows nothing of it. */
const FOLDER = `${import.meta.env.BASE_URL}werkstatt/`, EVERY = 2000;
export const siteImage = (name: string) => `${FOLDER}bilder/${name}`;
export const useSite = create<{ site: Site | null; /** what went wrong since the page was opened */ errors: string[] }>(() => ({ site: null, errors: [] }));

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
  return s < 60 ? `vor ${s} Sekunden` : s < 3600 ? `vor ${Math.round(s / 60)} Minuten` : s < 86400 ? `vor ${Math.round(s / 3600)} Stunden` : `am ${new Date(at).toLocaleDateString('de-DE')}`;
}
