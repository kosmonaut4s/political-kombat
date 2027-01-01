import latin from '@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2?url';
import baltic from '@fontsource/barlow-condensed/files/barlow-condensed-latin-ext-600-normal.woff2?url';
import cyrillic from '@/assets/fonts/sofia-sans-condensed-cyrillic-600-normal.woff2?url';
import { getLanguage, type Language } from '@/i18n';
import { assetUrl } from '@/services/assetUrl';
import type { Does, Heard, Letters, Told } from './flight.worker';
import { Overflight, PHOTOS, type Sign } from './Overflight';

/** The letters of the names, as in index.css, which the helper does not see: each file with what it is for. */
const MORE: Partial<Record<Language, Letters>> = { lt: [baltic, 'U+0100-024F'], ru: [cyrillic, 'U+0400-045F'] };
const letters = (): Letters[] => { const more = MORE[getLanguage()]; return [[latin, 'U+0000-00FF, U+2000-206F'] as const, ...(more ? [more] : [])].map(([file, range]) => [new URL(file, document.baseURI).href, range]); };

export type Flight = Pick<Overflight, Does> & { share(whole: number): void; dispose(): void };
/** The helper of the last flight, asleep: to end it would hold the page up until the graphics chip has done all it has been given, a tenth of a second in the first moment of the game. */
let asleep: Worker | null = null, flights = 0;
interface Hears { /** in hundredths */ shown(n: number): void; sign(s: Sign): void; gone(): void }

/**
 * The map of the loading screen in `box`. It is drawn by a helper beside the page: whatever keeps the page busy while Berlin is built, the map goes on moving. Where a browser cannot do that the
 * page draws it by itself.
 */
export function takeOff(box: HTMLElement, at: { x: number; z: number }, signs: readonly Sign[], calm: boolean, hears: Hears): Flight {
  const urls = Object.fromEntries(PHOTOS.map((p) => [p, assetUrl(`assets/ui/berlin/${p}.webp`)])), sheet = () => { const c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true'); box.prepend(c); return c; };
  const here = (): Flight => {
    const canvas = sheet(), f = new Overflight(canvas, at, signs, calm, urls); let raf = 0, last = -1; f.onSign = hears.sign; f.onGone = hears.gone; f.onFrame = () => { const n = Math.round(f.shown * 100); if (n !== last) hears.shown(last = n); };
    const loop = (time: number) => { raf = requestAnimationFrame(loop); f.frame(time); }; raf = requestAnimationFrame(loop);
    const all = Object.fromEntries(DOES.map((k) => [k, (...a: unknown[]) => (f[k] as (...a: unknown[]) => void)(...a)])) as unknown as Pick<Overflight, Does>;
    return { ...all, share: (n) => { f.share = Math.max(f.share, n); }, dispose: () => { cancelAnimationFrame(raf); f.dispose(); canvas.remove(); } };
  };
  if (typeof OffscreenCanvas === 'undefined' || !HTMLCanvasElement.prototype.transferControlToOffscreen) return here();
  const canvas = sheet(), id = ++flights, helper = asleep ?? new Worker(new URL('./flight.worker.ts', import.meta.url), { type: 'module' }), far = canvas.transferControlToOffscreen(), said: Told[] = []; let own: Flight | null = null; asleep = null;
  // it does not start here: the page takes over, with all that has been said so far
  const fails = () => { if (own) return; helper.terminate(); canvas.remove(); own = here(); for (const [what, ...args] of said) (own as unknown as Record<string, (...a: unknown[]) => void>)[what](...args); };
  const tell = (m: Told) => { if (own) { (own as unknown as Record<string, (...a: unknown[]) => void>)[m[0]](...m.slice(1)); return; } if (m[0] === 'share' || m[0] === 'resize' || m[0] === 'drive' || m[0] === 'land') said.push(m); helper.postMessage(m); };
  helper.onerror = fails; helper.onmessage = ({ data: [of, what, arg] }: MessageEvent<Heard>) => { if (of !== id) return; if (what === 'shown') hears.shown(arg as number); else if (what === 'sign') hears.sign(arg as Sign); else if (what === 'gone') hears.gone(); else fails(); };
  helper.postMessage(['start', far, at, signs, calm, urls, letters(), id] satisfies Told, [far]);
  const all = Object.fromEntries(DOES.map((k) => [k, (...a: unknown[]) => tell([k, ...a])])) as unknown as Pick<Overflight, Does>;
  return { ...all, share: (n) => tell(['share', n]), dispose: () => { canvas.remove(); if (own) { own.dispose(); return; } helper.postMessage(['rest'] satisfies Told); helper.onerror = helper.onmessage = null; if (asleep) helper.terminate(); else asleep = helper; } };
}
const DOES: readonly Does[] = ['resize', 'drag', 'pinch', 'zoom', 'fly', 'tap', 'drive', 'land'];
