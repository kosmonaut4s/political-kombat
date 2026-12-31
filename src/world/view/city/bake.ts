import type { DataArrayTexture, DataTexture } from 'three';
import type { Work } from './bakes';

type Points = Uint8Array<ArrayBuffer>;
/** undefined: not asked for yet; null: this browser has none, or it does not start */
let helper: Worker | null | undefined, asked = 0, open = 0, rest: ReturnType<typeof setTimeout> | undefined;
const waits = new Map<number, (px: Points | null) => void>();
/** Whether a picture is still being worked out. */
export const baking = (): boolean => open > 0;

function ask(name: Work, n: number): Promise<Points> {
  const here = async () => (await import('./bakes')).WORKS[name](n);
  if (helper === undefined) {
    const none = () => { helper = null; for (const does of waits.values()) does(null); waits.clear(); };
    try { helper = new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' }); helper.onerror = none; helper.onmessage = ({ data: [id, px] }: MessageEvent<[number, Points | null]>) => { waits.get(id)?.(px); waits.delete(id); }; } catch { none(); }
  }
  if (!helper) return here();
  const id = asked++, to = helper; return new Promise<Points | null>((yes) => { waits.set(id, yes); to.postMessage([id, name, n]); }).then((px) => px ?? here());
}

/** Fills a picture that is still empty. It is worked out beside the page, which it would keep busy for up to half a second; until it has come, whatever has it is black. */
export function later<T extends DataTexture | DataArrayTexture>(t: T, name: Work, n = 0): T {
  let gone = false; t.addEventListener('dispose', () => { gone = true; });
  // without a version the chip is not given anything
  (t as { version: number }).version = 0; open++; clearTimeout(rest);
  ask(name, n).then((px) => { if (gone) return; t.image.data = px; t.needsUpdate = true; }, (e: unknown) => console.error(`Bild ${name}`, e)).finally(() => {
    // what it has worked with stays with it as long as it is there, and nobody asks again before the graphics level changes
    if (!--open) rest = setTimeout(() => { helper?.terminate(); helper &&= undefined; }, 10_000);
  });
  return t;
}
