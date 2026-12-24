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
  const sw = navigator.serviceWorker;
  const update = registerSW({
    async onNeedRefresh() {
      // on a slow device the very first worker waits for a moment too, although there is no older one to replace
      const reg = await sw.getRegistration();
      if (!reg?.waiting || !reg.active) return;
      // the plugin does not reload pages that were opened before there was any worker
      ready = () => { sw.addEventListener('controllerchange', () => location.reload(), { once: true }); void update(true); };
      for (const l of listeners) l(ready);
    },
    onRegisteredSW(_url, reg) { if (reg) setInterval(() => { if (navigator.onLine) void reg.update().catch(() => undefined); }, 60 * 60 * 1000); },
  });
}
