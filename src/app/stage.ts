import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { useSettings } from '@/store/settings';

/**
 * The app has exactly one canvas and one WebGL context. Three.js is only downloaded when a screen asks
 * for the renderer, so the main menu starts immediately.
 */
let canvas: HTMLCanvasElement | null = null;
let pending: Promise<GameRenderer> | null = null;
let active: GameRenderer | null = null;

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
