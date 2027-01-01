import { Overflight, type Sign } from './Overflight';

/** The address of a font file, and the characters it is for. */
export type Letters = readonly [file: string, range: string];
/** What the page tells the map: to begin with the flight of that number, to give everything back until the next one, how far loading is, or one of the things that Overflight can do. */
export type Told = ['start', OffscreenCanvas, { x: number; z: number }, readonly Sign[], boolean, Readonly<Record<string, string>>, readonly Letters[], number] | ['rest'] | ['share', number] | [Does, ...unknown[]];
export type Does = 'resize' | 'drag' | 'pinch' | 'zoom' | 'fly' | 'tap' | 'drive' | 'land';
/** And what it hears of the flight of that number: how much is shown, in hundredths, the place the camera goes to, that it has landed, or that nothing works here. */
export type Heard = [number, 'shown', number] | [number, 'sign', Sign] | [number, 'gone'] | [number, 'fails'];

const here = self as unknown as { onmessage: ((e: MessageEvent<Told>) => void) | null; postMessage(m: Heard): void; fonts?: FontFaceSet };
let f: Overflight | null = null, raf = 0;
here.onmessage = ({ data: [what, ...args] }) => {
  if (what === 'share') { if (f) f.share = Math.max(f.share, args[0] as number); return; }
  if (what === 'rest') { cancelAnimationFrame(raf); f?.dispose(); f = null; return; }
  if (what !== 'start') { (f as unknown as Record<string, (...a: unknown[]) => void> | null)?.[what](...args); return; }
  const [canvas, at, signs, calm, urls, letters, id] = args as [OffscreenCanvas, { x: number; z: number }, Sign[], boolean, Record<string, string>, Letters[], number]; let shown = -1;
  try {
    for (const [file, unicodeRange] of letters) new FontFace('Barlow Condensed', `url(${file})`, { weight: '600', unicodeRange }).load().then((face) => here.fonts?.add(face), () => undefined);
    const map = f = new Overflight(canvas, at, signs, calm, urls);
    map.onSign = (s) => here.postMessage([id, 'sign', s]); map.onGone = () => here.postMessage([id, 'gone']);
    map.onFrame = () => { const n = Math.round(map.shown * 100); if (n !== shown) here.postMessage([id, 'shown', shown = n]); };
    const loop = () => { raf = requestAnimationFrame(loop); map.frame(performance.now()); }; loop();
  } catch { here.postMessage([id, 'fails']); }
};
