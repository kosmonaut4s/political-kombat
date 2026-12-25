import type { GameRenderer } from './GameRenderer';
import { Pace, type Relief } from './pace';

export interface Scene {
  update(dt: number): void;
  draw(): void;
  spare(): boolean;
  /** The device cannot show it: because it is far too slow, or because something in it is `broken`. */
  giveUp(broken: boolean): void;
  /** Milliseconds between two pictures that are enough at the moment, as nobody is watching closely; 0 = no such limit. */
  rest?(now: number): number;
  /** Called after every picture. */
  shown?(): void;
}

/** What a device was found to manage, by what is shown and at which quality level. It is still true when the next film of the kind begins. */
const known = new Map<string, Pace>();
export function paceFor(kind: string, gr: GameRenderer): Pace {
  const key = `${kind}|${gr.quality.id}`;
  let p = known.get(key);
  if (!p) known.set(key, p = new Pace());
  p.forgive();
  return p;
}

/** Shows a scene picture after picture at an even pace. The living menu and the films of the story run on it; a fight has a loop of its own. */
export class Reel {
  private raf = 0;
  private wanted = 0;
  private broken = 0;
  private readonly gr: GameRenderer;
  private readonly pace: Pace;
  private readonly scene: Scene;
  private readonly relief: Relief;

  constructor(gr: GameRenderer, pace: Pace, scene: Scene) {
    this.gr = gr; this.pace = pace; this.scene = scene;
    // a canvas that changes its size is empty, so it only does so right before it is painted again
    this.relief = { least: gr.quality.minScale, resize: (s) => { this.wanted = s; }, spare: () => scene.spare(), giveUp: () => scene.giveUp(false) };
    gr.scale = pace.scale;
  }

  get running(): boolean { return this.raf !== 0; }
  start() { cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.frame); }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const { scene, pace } = this, past = pace.due(now, scene.rest?.(now));
    if (!past) return;
    const from = performance.now();
    if (this.wanted) { this.gr.scale = this.wanted; this.wanted = 0; }
    // After a long pause the film goes on where it was. Something that fails once is missing from it, but it does not stop it.
    try { scene.update(Math.min(0.05, past / 1000)); this.broken = 0; } catch (e) { if (!this.broken++) console.warn('Ein Bild der Szene ist ausgefallen.', e); if (this.broken > 90) { this.stop(); scene.giveUp(true); return; } }
    scene.draw(); scene.shown?.();
    // the scene may have been closed by what happened in it
    if (this.raf) pace.done(performance.now() - from, this.relief);
  };
}
