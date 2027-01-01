import { assetUrl } from '@/services/assetUrl';

/** The kinds of ground that are photographs of real ones, packed by tools/ground/pack.py. */
export const PHOTOS = ['tar', 'mosaic', 'grit', 'cobble', 'plate'] as const;
export type Photos = Partial<Record<(typeof PHOTOS)[number], Uint8ClampedArray[]>>;

/** Four grey squares each, `N` texels along a side: slope to the east and to the south, brightness, height. Works beside the page as well, which knows its address from `base`. What does not come is left out: then the computed kind stays. */
export async function groundPhotos(N: number, base: string): Promise<Photos> {
  if (typeof OffscreenCanvas === 'undefined') return {};
  const c = new OffscreenCanvas(N, N).getContext('2d', { willReadFrequently: true }); if (!c) return {};
  const all: Photos = {};
  await Promise.all(PHOTOS.map(async (name) => {
    try {
      const r = await fetch(assetUrl(`assets/ground/${name}${N > 512 && name !== 'grit' ? '-fine' : ''}.webp`, base)); if (!r.ok) throw new Error(`${r.status}`);
      const map = await createImageBitmap(await r.blob()), n = map.width / 2;
      all[name] = [[0, 0], [n, 0], [0, n], [n, n]].map(([x, y]) => {
        c.drawImage(map, x, y, n, n, 0, 0, N, N); const { data } = c.getImageData(0, 0, N, N), grey = new Uint8ClampedArray(N * N);
        for (let k = 0; k < grey.length; k++) grey[k] = data[k * 4]; return grey;
      });
      map.close();
    } catch (e) { console.warn(`Boden ${name}`, e); }
  }));
  return all;
}
