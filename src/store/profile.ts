import { create } from 'zustand';
import { type Answer, askProfile, type ProfileError, type ServerProfile } from '@/services/profile';
import { asBool, asNumber, asObject, readJson, writeJson } from '@/services/storage';
import { useOnline } from './online';
import { asProblem, mergeSaves, putSave, readSave, takeSave, watchSave } from './saveGame';
import { useWallet } from './wallet';

export const PROFILE_KEY = 'political-kombat/profile/1';
/** Who plays here. Without a `token` the server does not know the name yet: it was not to be reached, and is asked again later. */
interface Kept {
  nick: string; token: string | null; password: boolean;
  /** the version of the save this browser has seen last, and whether it has gone on since */ rev: number; dirty: boolean;
  /** the name belongs to somebody else, or this browser has been signed out */ problem: 'taken' | 'login' | null;
}
type Outcome = ProfileError | null;
interface Store extends Kept {
  /** the last try did not get through */ away: boolean;
  /** A new player, with everything that has been played in this browser before. */
  register(nick: string): Promise<Outcome>;
  login(nick: string, password: string): Promise<Outcome>;
  rename(nick: string): Promise<Outcome>;
  setPassword(password: string, old: string): Promise<Outcome>;
  /** This browser then belongs to nobody. `away`: something would be lost, so nothing has happened. */
  logout(): Promise<Outcome>;
  remove(): Promise<Outcome>;
  sync(leaving?: boolean): Promise<void>;
}
/** The same rule as on the server, to say so before asking. */
export const nickFits = (nick: string): boolean => /^[\p{Script=Latin}\d][\p{Script=Latin}\d ._-]{1,14}[\p{Script=Latin}\d]$/u.test(nick.normalize('NFKC').trim());
export const PASSWORD_LEAST = 8;
export const sanitizeKept = (raw: unknown): Kept => {
  const r = asObject(raw), nick = typeof r.nick === 'string' && nickFits(r.nick) ? r.nick.trim() : '';
  return { nick, token: nick && typeof r.token === 'string' && /^[\w-]{3,100}$/.test(r.token) ? r.token : null, password: asBool(r.password, false), rev: Math.floor(asNumber(r.rev, 0, 0, Number.MAX_SAFE_INTEGER)), dirty: asBool(r.dirty, false), problem: nick ? asProblem(r.problem) : null };
};
const NOBODY: Kept = { nick: '', token: null, password: false, rev: 0, dirty: false, problem: null };

/** What comes from the server does not have to go back there. */
let quiet = false, running: Promise<void> | null = null, timer = 0;
const put = (save: Parameters<typeof putSave>[0]) => { quiet = true; try { putSave(save); } finally { quiet = false; } };

export const useProfile = create<Store>()((set, get) => {
  const enter = (p: ServerProfile, dirty = false) => set({ nick: p.nick, token: p.token ?? get().token, password: p.password, rev: p.rev, dirty, problem: null, away: false });
  const turn = async (leaving: boolean): Promise<void> => {
    const { nick, token, problem } = get();
    if (!nick || problem || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    if (!token) {
      set({ dirty: false });
      const r = await askProfile('POST', '', null, { nick, save: takeSave() });
      if (r.ok) enter(r.value, get().dirty); else set({ dirty: true, away: r.error === 'away', problem: r.error === 'taken' || r.error === 'nick' ? 'taken' : null });
      return;
    }
    let r: Answer<ServerProfile>;
    if (!get().dirty) r = await askProfile('GET', '', token);
    else {
      set({ dirty: false });
      const p = await askProfile<{ rev: number }>('PUT', '/save', token, { save: takeSave(), rev: get().rev }, leaving);
      if (get().token !== token) return;
      if (p.ok) { set({ rev: p.value.rev, away: false }); return; }
      set({ dirty: true });
      if (!p.value) r = p as Answer<ServerProfile>;
      else {
        // played on another device meanwhile: both ways together, on top of the newer one
        put(mergeSaves(takeSave(), readSave(p.value.save))); set({ rev: p.value.rev, dirty: false });
        const again = await askProfile<{ rev: number }>('PUT', '/save', token, { save: takeSave(), rev: p.value.rev }, leaving);
        if (again.ok) set({ rev: again.value.rev, away: false }); else set({ dirty: true });
        return;
      }
    }
    // signed out or in as somebody else while it was asked
    if (get().token !== token) return;
    if (!r.ok) { set(r.error === 'token' ? { token: null, problem: 'login' } : { away: true }); return; }
    if (r.value.rev > get().rev) { const news = readSave(r.value.save); put(get().dirty ? mergeSaves(takeSave(), news) : news); }
    enter(r.value, get().dirty);
  };
  const sync = (leaving = false): Promise<void> => (running ??= turn(leaving).finally(() => { running = null; }));
  /** Whoever goes leaves nothing of theirs to the next one at this device. */
  const empty = () => { useWallet.setState({ server: false }); put(readSave(null)); set({ ...NOBODY, away: false }); useOnline.getState().setName(''); };
  const call = <T,>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) => askProfile<T>(method, path, get().token, body);
  return {
    ...sanitizeKept(readJson(PROFILE_KEY)), away: false, sync,
    register: async (nick) => {
      await running;
      const r = await askProfile('POST', '', null, { nick: nick.trim(), save: takeSave() });
      if (r.ok) { enter(r.value); return null; }
      if (r.error !== 'away') return r.error;
      // nobody has to wait for a server to play
      set({ ...NOBODY, nick: nick.trim(), dirty: true, away: true }); return null;
    },
    login: async (nick, password) => {
      await running;
      const r = await askProfile('POST', '/login', null, { nick: nick.trim(), password });
      if (!r.ok) return r.error;
      const theirs = readSave(r.value.save), { nick: before, token, problem } = get(), mine = takeSave();
      // what was played here belongs to them as well, unless it is known to be somebody else's
      const own = !before || (!token && (problem !== 'login' || before.toLowerCase() === r.value.nick.toLowerCase()));
      const next = own ? mergeSaves(theirs, mine) : theirs;
      put(next); enter(r.value, JSON.stringify(next) !== JSON.stringify(theirs)); void sync(); return null;
    },
    rename: async (nick) => {
      if (!get().token) { set({ nick: nick.trim(), problem: null }); await sync(); return get().problem === 'taken' ? 'taken' : null; }
      const r = await call<{ nick: string }>('PUT', '/nick', { nick: nick.trim() });
      if (!r.ok) return r.error;
      set({ nick: r.value.nick }); return null;
    },
    setPassword: async (password, old) => {
      if (!get().token) await sync();
      if (!get().token) return 'away';
      const r = await call('PUT', '/password', { password, old });
      if (!r.ok) return r.error;
      set({ password: true }); return null;
    },
    logout: async () => {
      await sync(); if (get().dirty) await sync();
      if (get().dirty || !get().token) return 'away';
      const r = await call('POST', '/logout');
      if (!r.ok) return r.error;
      empty(); return null;
    },
    remove: async () => {
      if (get().token) { const r = await call('DELETE', ''); if (!r.ok && r.error !== 'token') return r.error; }
      empty(); return null;
    },
  };
});
useProfile.subscribe(({ nick, token, password, rev, dirty, problem }, before) => {
  writeJson(PROFILE_KEY, { nick, token, password, rev, dirty, problem });
  // one name everywhere, also in private rooms
  if (nick && nick !== before.nick) useOnline.getState().setName(nick);
});

/** Keeps browser and server together from now on; for the start of the program. */
export function startProfile(): void {
  const { sync } = useProfile.getState(), soon = (ms: number) => { clearTimeout(timer); timer = window.setTimeout(() => void sync(), ms); };
  watchSave(() => { if (quiet || !useProfile.getState().nick) return; if (!useProfile.getState().dirty) useProfile.setState({ dirty: true }); soon(3000); });
  void sync();
  addEventListener('online', () => soon(500));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' ? useProfile.getState().dirty : useProfile.getState().token) void sync(document.visibilityState === 'hidden'); });
  setInterval(() => { if (useProfile.getState().dirty) void sync(); }, 60_000);
}
