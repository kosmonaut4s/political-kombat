/*
 * Part of the service worker, beside what Workbox generates: how a new version replaces an old one on the device.
 *
 * Pages from version 0.5.1 on change over by themselves as soon as nothing is being played, so a new worker waits until they ask for it. Older ones
 * only offered a button in the menu; whoever overlooked it kept the old game for good. Their pages get no choice: the new version takes over at once.
 */
/* global self, caches, clients, setTimeout, MessageChannel */
/** Empty caches that only say something by being there: from now on pages change over by themselves; an older version is just being replaced. */
const MODERN = 'pk-changes-over', LEGACY = 'pk-was-old';
const knows = (page, patience) => new Promise((done) => {
  const line = new MessageChannel();
  line.port1.onmessage = () => done(true);
  setTimeout(() => done(false), patience);
  page.postMessage('pk:who', [line.port2]);
});

self.addEventListener('install', (e) => e.waitUntil((async () => {
  // the first worker on a device replaces nothing: the page that has brought it is just as new
  if (!self.registration.active || await caches.has(MODERN)) return;
  await caches.open(LEGACY);
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  await caches.open(MODERN);
  // Up to version 0.5.0 models and textures lay here under addresses that did not guarantee their content.
  await caches.delete('pk-game-assets');
  await clients.claim();
  if (!(await caches.delete(LEGACY))) return;
  // only a page that was loaded past the old worker knows the question; it is new already
  const open = await clients.matchAll({ type: 'window', includeUncontrolled: true }), answers = await Promise.all(open.map((p) => knows(p, 800)));
  // Not waited for: a page can only load once this event is over. Without its part behind the "#", or the browser would only scroll to it.
  open.forEach((p, i) => { if (!answers[i]) p.navigate?.(p.url.split('#')[0]).catch(() => undefined); });
})()));
