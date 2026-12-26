import { cinematics } from './liveMenu';
import { isEmbedded } from './platform';
import { throttledCheck } from './updateCheck';

/*
 * How a new version gets onto a device that already has one. The service worker keeps a complete copy of the game, so an old version stays whole
 * until the new one is complete; `src/worker/takeover.js` is the other half of the conversation.
 */
let ready: (() => void) | null = null;
const listeners = new Set<(apply: () => void) => void>();
export function onUpdateReady(fn: (apply: () => void) => void): () => void {
  listeners.add(fn);
  if (ready) fn(ready);
  return () => listeners.delete(fn);
}
function offer(apply: () => void) { ready = apply; for (const l of listeners) l(apply); }

const LAST = 'political-kombat/reloaded', HOUR = 3_600_000;
/** Loads the page anew, but never over and over again: whatever goes wrong, the second attempt within a minute is left to the player. */
export function reloadOnce(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(LAST) ?? 0) < 60_000) return false;
    sessionStorage.setItem(LAST, String(Date.now()));
  } catch { return false; }
  location.reload();
  return true;
}

/** Registers the service worker of the production build. Embedded pages must not install one. */
export function startPwa() {
  // a page that has been open since before an update may ask for a part of the game that is not on the server any more
  addEventListener('vite:preloadError', (e) => { if (navigator.onLine && reloadOnce()) e.preventDefault(); });
  if (!import.meta.env.PROD || isEmbedded() || !('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker, returning = !!sw.controller;
  let applying = false;
  sw.addEventListener('message', (e) => { if (e.data === 'pk:who') e.ports[0]?.postMessage('me'); });
  sw.startMessages();
  // the first worker of all takes over a page that is just as new; every later one brings another version, maybe at the wish of another tab
  sw.addEventListener('controllerchange', () => { if (applying) location.reload(); else if (returning) offer(() => { reloadOnce(); }); });

  const register = async () => {
    // updateViaCache 'none': the worker script itself is always fetched fresh,
    // so an update check can never be answered by an HTTP-cached old script
    const reg = await sw.register('./sw.js', { scope: './', updateViaCache: 'none' });
    const look = () => { if (reg.waiting && sw.controller) offer(() => { applying = true; reg.waiting?.postMessage({ type: 'SKIP_WAITING' }); }); };
    reg.addEventListener('updatefound', () => { const next = reg.installing; next?.addEventListener('statechange', () => { if (next.state === 'installed') look(); }); });
    look();
    // Ask at once, not in an hour: an installed copy that is opened after an
    // update must find it on this open, not keep playing the old version.
    // The throttle keeps opening/focusing/returning from asking in a stream;
    // applying what is found still waits for a calm screen (UpdateNotice).
    const check = throttledCheck(() => { void reg.update().catch(() => undefined); });
    const again = () => { if (navigator.onLine && !document.hidden) check(); };
    again();
    setInterval(again, HOUR);
    // a game that is kept open on a phone is hardly ever loaded anew, only looked at again
    document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); });
    addEventListener('focus', again);
    addEventListener('online', again);
  };
  // On the first visit the copy for later waits until the living menu is there: both come over the same line, and only one of them is looked at.
  const first = async () => { for (let i = 0; i < 60 && (i < 3 || cinematics.busy); i++) await new Promise((r) => setTimeout(r, 400)); };
  void (returning ? register() : first().then(register)).catch((e) => console.warn('Der Offline-Speicher ist nicht verfügbar, das Spiel läuft ohne ihn.', e));
}
