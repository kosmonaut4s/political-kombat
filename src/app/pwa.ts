import { registerSW } from 'virtual:pwa-register';
import { isEmbedded } from './platform';

let ready: (() => void) | null = null;
const listeners = new Set<(apply: () => void) => void>();
export function onUpdateReady(fn: (apply: () => void) => void): () => void {
  listeners.add(fn);
  if (ready) fn(ready);
  return () => listeners.delete(fn);
}

/** Registers the service worker of the production build. Embedded pages must not install one. */
export function startPwa() {
  if (!import.meta.env.PROD || isEmbedded() || !('serviceWorker' in navigator)) return;
  const update = registerSW({ onNeedRefresh() { ready = () => void update(true); for (const l of listeners) l(ready); }, onRegisteredSW(_url, reg) { if (reg) setInterval(() => { if (navigator.onLine) void reg.update().catch(() => undefined); }, 60 * 60 * 1000); } });
}
