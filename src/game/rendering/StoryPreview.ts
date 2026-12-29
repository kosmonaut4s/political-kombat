import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, SRGBColorSpace, TextureLoader, Vector3, type Texture } from 'three';
import { buildFighterDef } from '@/game/characters/derive';
import type { CharacterConfig } from '@/game/characters/types';
import { Performer } from '@/game/cinematic/Performer';
import { pruneModels } from '@/game/engine/assets';
import { assetUrl } from '@/services/assetUrl';
import { FighterView } from './FighterView';
import type { GameRenderer } from './GameRenderer';
import { defaultPost } from './PostPipeline';

/** The editor borrows the same render surface and animated body as the story. */
export class StoryPreview {
  private scene = new Scene();
  private cam = new PerspectiveCamera(29, 1, 0.08, 60);
  private key = new DirectionalLight('#fff2e1', 3.0);
  private fill = new DirectionalLight('#a9c5ff', 1.0);
  private rim = new DirectionalLight('#e5b5a6', 2.1);
  private wall: Texture | null = null;
  private who: Performer | null = null;
  private request = 0;
  private gone = false;
  private raf = 0;
  private then = 0;
  private time = 0;
  private angle = -0.18;
  private close = false;
  private post = { ...defaultPost(), vignette: 0.38, exposure: 0.94, bloom: 0.08, grain: 0, contrast: 1.0 };
  private aim = new Vector3();
  private giveBack: () => void;

  constructor(private gr: GameRenderer, private viewport: HTMLElement, private calm: boolean, wall = 'assets/story/plenum.webp') {
    this.giveBack = gr.lend();
    if (gr.software) gr.scale = 0.72;
    this.scene.background = new Color('#172333');
    this.key.position.set(-3, 5, 5);
    this.fill.position.set(4, 2, 4);
    this.rim.position.set(1, 3, -3);
    this.scene.add(this.key, this.fill, this.rim, new HemisphereLight('#d0def8', '#857063', 1.6));
    new TextureLoader().load(assetUrl(wall), (t) => {
      if (this.gone) { t.dispose(); return; }
      t.colorSpace = SRGBColorSpace; this.wall = t; this.scene.background = t;
      this.draw();
    }, undefined, () => { /* solid-color backdrop is always available */ });
    this.raf = requestAnimationFrame(this.loop);
  }

  async dress(config: CharacterConfig): Promise<void> {
    const id = ++this.request;
    const fighter = await FighterView.load(config, buildFighterDef(config), 0, 0, this.gr.quality);
    if (this.gone || id !== this.request) { fighter.dispose(); return; }
    this.who?.dispose();
    this.who = new Performer(fighter, 0).addTo(this.scene).place(0, 0, this.angle);
    this.who.settle('stand');
    this.who.face = { smile: 0.18 };
    pruneModels([config.model]);
    this.draw();
  }
  rotate(dx: number) { this.angle = (this.angle + dx * 0.012) % (Math.PI * 2); this.draw(); }
  zoom(close: boolean) { this.close = close; this.draw(); }
  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    if (document.hidden || now - this.then < (this.gr.software ? 42 : 15)) return;
    const dt = Math.min(0.06, (now - this.then) / 1000); this.then = now;
    if (!this.calm) this.time += dt;
    this.draw(false, this.calm ? 0 : dt);
  };

  private draw(portrait = false, dt = 0) {
    const { gr, who, cam, wall } = this, host = gr.canvas.getBoundingClientRect(), r = this.viewport.getBoundingClientRect();
    if (!host.width || !host.height || !r.width || !r.height) return;
    if (wall) {
      const img = wall.image as HTMLImageElement;
      const a = host.width / host.height, b = img.width / img.height;
      wall.repeat.set(Math.min(1, a / b), Math.min(1, b / a));
      wall.offset.set((1 - wall.repeat.x) * 0.5, (1 - wall.repeat.y) * 0.5);
    }
    const h = who?.view.height ?? 1.78, close = this.close || portrait;
    const size = close ? h * 0.42 : h * 1.15, area = portrait ? host.height * 0.88 : r.height;
    const dist = size * host.height / area / (2 * Math.tan(cam.fov * Math.PI / 360));
    const y = h * (close ? 0.83 : 0.49);
    cam.position.set(0, y + (close ? 0.02 : 0.13), Math.max(0.8, dist)); this.aim.set(0, y, 0); cam.lookAt(this.aim);
    cam.setViewOffset(host.width, host.height, portrait ? 0 : host.left + host.width / 2 - (r.left + r.width / 2), portrait ? 0 : host.top + host.height / 2 - (r.top + r.height / 2), host.width, host.height);
    if (who) { who.heading = portrait ? 0.08 : this.angle; who.update(dt, this.time, [who]); }
    gr.beginFrame(this.scene); gr.render(this.scene, cam, this.post, this.time);
  }

  portrait(): string {
    if (!this.who) return '';
    this.draw(true);
    const src = this.gr.canvas, c = document.createElement('canvas');
    c.width = 192; c.height = 240;
    try {
      const height = Math.min(src.height * 0.9, src.width / 0.8), width = height * 0.8;
      c.getContext('2d')?.drawImage(src, (src.width - width) / 2, (src.height - height) / 2, width, height, 0, 0, c.width, c.height);
      return c.toDataURL('image/webp', 0.86);
    } finally { this.draw(); }
  }

  dispose() {
    this.gone = true; cancelAnimationFrame(this.raf);
    this.who?.dispose(); this.who = null;
    this.wall?.dispose(); this.scene.clear();
    this.giveBack();
  }
}
