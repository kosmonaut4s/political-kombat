import { create } from 'zustand';
import { audio, type SfxId } from '@/game/audio/AudioManager';
import type { Room } from '@/game/cinematic/CameraDirector';
import type { MenuStage, Mood } from '@/game/cinematic/MenuStage';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { readJson, writeJson } from '@/services/storage';
import { useSettings } from '@/store/settings';
import { exposeMenu } from './debug';
import { getRenderer, showStage } from './stage';

/**
 * The living scene behind the menus. There is one stage for all of them: a screen says that it wants it and what it is about, and as the next
 * screen does the same a moment later, the picture goes on without a break. Below the stage lies the painted key art. It is what everybody sees
 * until the stage is ready, and for good where there is none: without WebGL, without a graphics chip, on a saved connection, or switched off.
 */
interface LiveMenu {
  /** the stage is in the picture */
  live: boolean;
  /** figure that presents itself at the moment */
  featured: string | null;
  /** the opening is running; `title` from the moment on in which the name of the game belongs into the picture */
  opening: 'running' | 'title' | null;
}
export const useLiveMenu = create<LiveMenu>()(() => ({ live: false, featured: null, opening: null }));

const SEEN = 'political-kombat/opening/1', AWAY = 45_000, SLEEPY = 75_000;

class CinematicManager {
  private stage: MenuStage | null = null;
  private gr: GameRenderer | null = null;
  private wanted = false;
  private loading = false;
  /** this device has no stage: asked once, not again */
  private broken = false;
  private mood: Mood = 'home';
  private room: Room = { x0: 0, y0: 0, x1: 1, y1: 1 };
  private raf = 0;
  private last = 0;
  private closing = 0;
  private stirred = 0;
  private slow = 0;
  private giveBack: (() => void) | null = null;
  private opened = false;

  /** May something be staged here? Asked before anything is loaded; that a device cannot do it only shows once the renderer runs. */
  get allowed(): boolean {
    const { liveMenu } = useSettings.getState().graphics, net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    return liveMenu === 'ON' || (liveMenu === 'AUTO' && !net?.saveData && !this.broken);
  }
  /** Whoever wants to stage something with this renderer: is it up to it? */
  suits(gr: GameRenderer): boolean { if (useSettings.getState().graphics.liveMenu !== 'AUTO' || !gr.software) return true; this.broken = true; return false; }

  /** A screen wants the stage. The function that comes back says that it does not any more. */
  enter(): () => void {
    this.wanted = true;
    clearTimeout(this.closing);
    if (this.stage) this.run(); else void this.load();
    // the next screen follows in the same moment; only when there is none the stage rests
    return () => { this.wanted = false; clearTimeout(this.closing); this.closing = window.setTimeout(() => this.rest(), 60); };
  }
  set(m: Mood) { this.mood = m; this.stage?.set(m); }
  setRoom(r: Room) { this.room = r; if (this.stage && !useLiveMenu.getState().opening) this.stage.room = r; }

  /** Another view takes the canvas over. The stage is kept for a while: most of the time the way leads back to the menu. */
  rest() {
    clearTimeout(this.closing);
    this.wanted = false;
    if (this.raf) {
      cancelAnimationFrame(this.raf); this.raf = 0;
      removeEventListener('pointermove', this.move); for (const t of STIRS) removeEventListener(t, this.stir);
      if (this.gr) this.gr.onQuality = this.gr.onLost = null;
      this.giveBack?.(); this.giveBack = null;
      showStage(false); useLiveMenu.setState({ live: false, featured: null, opening: null }); exposeMenu(null);
    }
    if (this.stage) { if (this.gr!.quality.id === 'LOW') this.close(); else this.closing = window.setTimeout(() => this.close(), AWAY); }
  }
  /** A fight needs the memory. */
  close() { this.wanted = false; if (this.raf) this.rest(); clearTimeout(this.closing); this.stage?.dispose(); this.stage = null; }

  private async load() {
    const g = useSettings.getState().graphics;
    if (this.loading || this.broken || !this.allowed) return;
    this.loading = true;
    try {
      // first the menu itself, then what stands behind it
      await new Promise((r) => setTimeout(r, 120));
      const [gr, { MenuStage }] = await Promise.all([getRenderer(), import('@/game/cinematic/MenuStage')]);
      if (!this.suits(gr)) return;
      if (!this.wanted) return;
      const level = gr.quality.id, stage = await MenuStage.open(gr, { calm: g.reducedMotion, sound: (id, gain = 1, pan = 0, rate = 1) => audio.play(id, { gain: gain * this.loudness(id), pan, rate }), mood: this.mood });
      if (!this.wanted || gr.quality.id !== level) { stage.dispose(); return; }
      this.gr = gr; this.stage = stage;
      stage.onFeatured = (featured) => useLiveMenu.setState({ featured });
      this.run();
      void stage.fill();
    } catch (e) { this.broken = true; console.warn('Die Menübühne konnte nicht aufgebaut werden, das Standbild bleibt.', e); } finally {
      this.loading = false;
      if (this.wanted && !this.stage && !this.broken) void this.load();
    }
  }

  /** Blows in the background are only heard where they are what the menu is about; whoever walks past is always heard a little. */
  private loudness(id: SfxId): number { return useLiveMenu.getState().opening ? 0.9 : id.startsWith('step') ? 0.5 : this.mood === 'fight' ? 0.45 : this.mood === 'training' ? 0.3 : 0.1; }

  private run() {
    const { stage, gr } = this;
    if (!stage || !gr || this.raf) return;
    gr.onQuality = () => { this.close(); this.wanted = true; void this.load(); };
    gr.onResize = null;
    // a graphics chip that lets go of the picture (a phone does that in the background) gives it back a moment later; until then the painted one is there
    gr.onLost = (lost) => { showStage(!lost, true); useLiveMenu.setState({ live: !lost }); };
    this.giveBack = gr.lend(); gr.resize(true);
    stage.room = this.room; stage.set(this.mood, true);
    this.last = this.stirred = performance.now(); this.slow = 0;
    addEventListener('pointermove', this.move, { passive: true }); for (const t of STIRS) addEventListener(t, this.stir, { passive: true });
    stage.update(0); stage.draw();
    showStage(true, true); useLiveMenu.setState({ live: true });
    this.raf = requestAnimationFrame(this.frame);
    exposeMenu({ stage, step: (seconds) => { cancelAnimationFrame(this.raf); for (let i = 0; i < seconds * 60; i++) stage.update(1 / 60); stage.draw(); } });
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const past = now - this.last, stage = this.stage!, gr = this.gr!, sleepy = now - this.stirred > SLEEPY && !useLiveMenu.getState().opening;
    // nobody watches a menu for a minute: half the pictures are enough then, and on fast screens every second one
    if (past < (sleepy ? 31 : 10)) return;
    this.last = now;
    stage.update(Math.min(0.05, past / 1000)); stage.draw();
    // whoever has switched the stage on by hand keeps it, however slow it is
    if (!sleepy) gr.tick(now, () => { if (!stage.spare() && ++this.slow > 3 && useSettings.getState().graphics.liveMenu === 'AUTO') { this.broken = true; this.close(); } });
  };

  private stir = () => { this.stirred = performance.now(); };
  private move = (e: PointerEvent) => { this.stir(); if (e.pointerType === 'mouse') this.stage?.point((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); };

  // ---------------------------------------------------------------- opening
  /** Begins the opening if the stage is ready and it has not been shown since the page was loaded. */
  open(): boolean {
    const { stage } = this;
    if (this.opened || !stage || !this.raf || useSettings.getState().graphics.reducedMotion) { this.opened = true; return false; }
    this.opened = true;
    useLiveMenu.setState({ opening: 'running' });
    stage.room = { x0: 0, y0: 0, x1: 1, y1: 1 };
    stage.opening({ short: readJson(SEEN) === true, title: () => useLiveMenu.setState({ opening: 'title' }), done: () => { useLiveMenu.setState({ opening: null }); stage.room = this.room; writeJson(SEEN, true); } });
    return true;
  }
  skip() { this.stage?.timeline?.skip(); }
}
const STIRS = ['pointerdown', 'keydown'] as const;

export const cinematics = new CinematicManager();
