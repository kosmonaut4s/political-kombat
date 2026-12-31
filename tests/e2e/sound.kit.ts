import type { Page } from '@playwright/test';

/** What `audio` tells about itself with ?debug in the address. */
export interface Report { ready: boolean; voices: number; takes: number; notes: number; music: string | null; bar: number; ambience: string | null; lean: boolean; volumes: Record<string, number | boolean> }
interface Hidden { report: Report; play(id: string, o?: unknown): unknown; signature(id: string, part: string, o?: unknown): unknown; mixer: { master: GainNode; ways: Record<string, GainNode> } }
type Win = { __audio: Hidden; __played: string[] };

export const sound = (page: Page) => page.evaluate(() => (window as unknown as Win).__audio.report);
/** What the sliders have done to the mixer itself. */
export const levels = (page: Page) => page.evaluate(() => { const { master, ways } = (window as unknown as Win).__audio.mixer; return { master: master.gain.value, ...Object.fromEntries(Object.entries(ways).map(([k, g]) => [k, g.gain.value])) } as Record<string, number>; });
/** From now on writes down every sound that is asked for. */
export const note = (page: Page) => page.evaluate(() => {
  const w = window as unknown as Win, a = w.__audio, play = a.play.bind(a), signature = a.signature.bind(a); w.__played = [];
  a.play = (id, o) => { w.__played.push(id); return play(id, o); };
  a.signature = (id, part, o) => { w.__played.push(`${id}:${part}`); return signature(id, part, o); };
});
export const played = (page: Page) => page.evaluate(() => (window as unknown as Win).__played.splice(0));

/** Fails nothing by itself: the sound files that were asked for, and those of them that did not come. */
export function files(page: Page) {
  const asked = new Set<string>(), missing: string[] = [];
  page.on('response', (r) => { const name = /audio\/([\w-]+)\.(?:\w+\.)?mp3/.exec(r.url()); if (!name) return; asked.add(name[1]); if (!r.ok() && r.status() !== 304) missing.push(r.url()); });
  page.on('requestfailed', (r) => { if (/\.mp3/.test(r.url()) && !/ABORTED/.test(r.failure()?.errorText ?? '')) missing.push(r.url()); });
  return { asked, missing };
}
/** Counts the nodes of the sound card that are alive, after the rubbish has been taken out. */
export async function nodes(page: Page) {
  const cdp = await page.context().newCDPSession(page), alive = new Set<string>(); let live = '';
  // the small offline contexts that cut and decode are not what is heard
  cdp.on('WebAudio.contextCreated', ({ context }) => { if (context.contextType === 'realtime') live = context.contextId; });
  cdp.on('WebAudio.audioNodeCreated', ({ node }) => { if (node.contextId === live) alive.add(node.nodeId); });
  cdp.on('WebAudio.audioNodeWillBeDestroyed', ({ nodeId }) => alive.delete(nodeId));
  await cdp.send('WebAudio.enable'); await cdp.send('HeapProfiler.enable');
  return async () => { for (let i = 0; i < 3; i++) { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(250); } return alive.size; };
}
