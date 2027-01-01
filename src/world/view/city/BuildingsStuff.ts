import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, type Texture } from 'three';
import { readSheet } from '../../../game/engine/assets';
import { assetUrl } from '../../../services/assetUrl';
import { STUFF } from './BuildingsRecipe';
import type { Shared } from './shared';

/** Stands for the surfaces until they have come: a picture that says by its alpha that it is none. */
export const noStuff = (): DataArrayTexture => { const t = new DataArrayTexture(new Uint8Array(4), 1, 1, 1); t.needsUpdate = true; return t; };
/** Done once the surfaces that were asked for last are on the walls, or could not be fetched. */
export const stuffCame = (): Promise<void> => coming;
let coming = Promise.resolve();
/** Whoever waits for the surfaces waits for this as well. */
export const alsoComing = (p: Promise<void>) => { coming = Promise.all([coming, p]).then(() => undefined); };
/** The surfaces as sharp as the level wants them; the ones that are there stay until the new ones have come. */
export function sharpenStuff(s: Shared, at: { value: DataArrayTexture }) {
  const n = s.q.id === 'LOW' || s.q.id === 'MEDIUM' ? 384 : 768, old = at.value, had = old.userData.size as number | undefined; if ((had ?? 0) >= n) return;
  let gone = false; old.addEventListener('dispose', () => { gone = true; }); old.userData.size = n;
  alsoComing(readSheet(assetUrl(`assets/houses/walls${n < 768 ? '-s' : ''}.webp`), false).then(async (sheet: Texture) => {
    const t = new DataArrayTexture(null, n, n, Object.keys(STUFF).length);
    // the chip cuts the strip into its fields by itself; whoever asks for the picture later gets what readSheet has kept of it
    t.image = { width: n, height: n, depth: Object.keys(STUFF).length, get data() { return sheet.image as never; } }; t.onUpdate = () => { t.onUpdate = null; sheet.onUpdate?.(sheet); };
    t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, s.q.anisotropy); t.userData.size = n; t.needsUpdate = true;
    if (!gone) await s.gr.upload([t]);
    if (gone || old.userData.size !== n) t.dispose(); else { at.value = t; old.dispose(); }
  }).catch(() => { old.userData.size = had; console.warn('Die Oberflächen der Häuser ließen sich nicht laden.'); }));
}
