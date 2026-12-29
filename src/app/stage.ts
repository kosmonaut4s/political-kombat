import { create } from 'zustand';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { useSettings } from '@/store/settings';

/**
 * The app has exactly one canvas and one WebGL context. Three.js is only downloaded when a screen asks
 * for the renderer, so the main menu starts immediately.
 */
let canvas: HTMLCanvasElement | null = null;
let pending: Promise<GameRenderer> | null = null;
let active: GameRenderer | null = null;

/** What has become of the picture: `lost` while the graphics chip has taken it away, `late` when it has not come back by itself, `refused` when a new canvas was of no use either. */
export const useStage = create<{ lost: boolean; late: boolean; refused: boolean }>()(() => ({ lost: false, late: false, refused: false }));
/** Milliseconds after which nobody has to go on waiting. The browser usually gives the picture back within one second. */
const PATIENCE = 4000;
let patience = 0;
function watchStage(lost: boolean) {
  clearTimeout(patience);
  // browsers paint a canvas that has lost its picture white; what lies below it is dark. It keeps its size, so nothing is measured anew
  if (canvas) canvas.style.clipPath = lost ? 'inset(50%)' : '';
  useStage.setState({ lost, late: false, refused: false });
  // in the background a browser gives nothing back, the time only counts while somebody is looking
  const wait = () => { patience = window.setTimeout(() => { if (document.hidden) wait(); else useStage.setState({ late: true }); }, PATIENCE); };
  if (lost) wait();
}
/** Puts a new canvas in the place of the one that has lost its picture. Everything that was on it goes on where it was. */
export function reviveStage() {
  if (!canvas || !active) return;
  const old = canvas, fresh = old.cloneNode() as HTMLCanvasElement;
  old.replaceWith(fresh); canvas = fresh;
  try { active.revive(fresh); } catch (e) { console.warn('Die Grafik lässt sich nicht neu starten.', e); fresh.replaceWith(old); canvas = old; useStage.setState({ refused: true }); }
}

export function mountStage(el: HTMLCanvasElement) { canvas = el; }
export const currentRenderer = (): GameRenderer | null => active;

export class NoWebGlError extends Error {
  constructor(cause: unknown) { super('Dieser Browser stellt kein WebGL 2 bereit. Aktualisiere den Browser oder schalte die Hardwarebeschleunigung ein.', { cause }); }
}

export function getRenderer(): Promise<GameRenderer> {
  pending ??= (async () => {
    const { GameRenderer } = await import('@/game/rendering/GameRenderer');
    if (!canvas) throw new Error('Zeichenfläche fehlt');
    let gr: GameRenderer;
    try { gr = new GameRenderer(canvas); } catch (e) { throw new NoWebGlError(e); }
    gr.setQuality(useSettings.getState().graphics.quality);
    let quality = gr.setting;
    useSettings.subscribe((s) => { if (s.graphics.quality !== quality) { quality = s.graphics.quality; gr.setQuality(quality); } });
    active = gr;
    gr.watchers.add(watchStage);
    return gr;
  })();
  pending.catch(() => { pending = null; });
  return pending;
}

/** Shows or hides the canvas behind the interface; `soft` lets it appear slowly over what lies below. */
export function showStage(on: boolean, soft = false) {
  if (!canvas) return;
  const s = canvas.style;
  s.transition = 'none'; s.visibility = on ? 'visible' : 'hidden';
  if (!soft) { s.opacity = '1'; return; }
  s.opacity = '0';
  void canvas.offsetWidth; // the change only runs from a state that has been on the screen
  s.transition = 'opacity 0.9s ease-out'; s.opacity = '1';
}
