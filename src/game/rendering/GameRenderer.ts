import { NoToneMapping, type Object3D, PCFShadowMap, type PerspectiveCamera, SRGBColorSpace, type Scene, type Texture, WebGLRenderer } from 'three';
import { setTextureLimits } from '@/game/engine/assets';
import { bakeAgain, current, forgetBaked } from './baked';
import { defaultPost, type PostParams, PostPipeline } from './PostPipeline';
import { shared } from './shared';
import { detectQuality, chipOf, isSoftware, lowerQuality, PROFILES, type QualityId, type QualityProfile, type QualitySetting } from './quality';

export interface FrameStats { fps: number; scale: number; quality: QualityId; triangles: number; calls: number; /** milliseconds the processor works on a picture */ work: number; /** the graphics chip */ chip: string }

/**
 * Owns the single WebGL context of the app. All screens (menu, selection, fight) draw through it, so
 * switching screens never recreates the context. Browsers may take it away at any time, phones do so when
 * another app comes to the front; the scenes stay, and what they need is sent to the chip once more.
 */
export class GameRenderer {
  canvas!: HTMLCanvasElement;
  gl!: WebGLRenderer;
  post!: PostPipeline;
  /** The graphics chip has taken the picture away: nothing can be drawn until it gives it back, or until `revive`. */
  lost = false;
  /** Everybody who wants to know when that happens and when it is over; `onLost` belongs to whoever draws at the moment. */
  readonly watchers = new Set<(lost: boolean) => void>();
  quality: QualityProfile;
  setting: QualitySetting = 'AUTO';
  /** how often the level was chosen by hand; what AUTO does on its own does not count */
  chosen = 0;
  /** called after the active profile changed; scenes rebuild what depends on it */
  onQuality: ((q: QualityProfile) => void) | null = null;
  onLost: ((lost: boolean) => void) | null = null;
  /** The canvas has a new size and is empty; whoever shows a still picture has to draw it again. */
  onResize: (() => void) | null = null;
  private width = 1;
  /** the processor paints; far too slow for anything that nobody has asked for */
  software: boolean;
  /** height of the picture in CSS pixels */
  height = 1;
  private dynamic = 1;
  private frameTimes: number[] = [];
  private work: number[] = [];
  private last = 0;
  private goodFor = 0;
  private cooldown = 0;
  /** milliseconds between two pictures before the resolution was lowered; 0 = it has not been, -1 = that was of no use */
  private before = 0;
  private resizeObserver: ResizeObserver | null = null;
  private stats: FrameStats = { fps: 60, scale: 1, quality: 'LOW', triangles: 0, calls: 0, work: 0, chip: '' };

  constructor(canvas: HTMLCanvasElement) {
    this.begin(canvas);
    this.quality = PROFILES[detectQuality(this.gl)];
    this.software = isSoftware(this.gl);
    this.apply(this.quality.id);
  }

  private ears: AbortController | null = null;
  /** Throws where there is no graphics chip to be had; then everything is as it was before. */
  private begin(canvas: HTMLCanvasElement) {
    const gl = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false, alpha: false, /* 24 bits only tell 3 cm apart at 170 m; this way round every distance has room for its own */ reversedDepthBuffer: true });
    this.canvas = canvas; this.gl = gl;
    gl.toneMapping = NoToneMapping;
    gl.outputColorSpace = SRGBColorSpace;
    gl.shadowMap.type = PCFShadowMap;
    gl.info.autoReset = false;
    this.post = new PostPipeline(gl);
    this.ears?.abort(); const { signal } = this.ears = new AbortController();
    // without preventDefault the browser never gives the picture back
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lose(); }, { signal });
    canvas.addEventListener('webglcontextrestored', () => this.recover(), { signal });
    this.resizeObserver?.disconnect();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);
    }
  }

  private tell() { this.onLost?.(this.lost); for (const w of [...this.watchers]) w(this.lost); }
  private lose() {
    if (this.lost) return;
    this.lost = true;
    // let go of now, while that costs nothing: afterwards these things belong to a chip that is not there any more
    forgetBaked(); this.post.dispose();
    this.tell();
  }
  /** The chip is back and empty. Models, pictures and shaders go there again when they are drawn next. */
  private recover() {
    this.lost = false;
    this.frameTimes = []; this.work = []; this.cooldown = 1; this.last = 0;
    this.software = isSoftware(this.gl); this.stats.chip = '';
    bakeAgain(this.gl);
    // a browser that has given up on the chip lets the processor paint
    if (this.setting === 'AUTO' && this.software && this.quality.id !== 'LOW') this.apply('LOW'); else this.apply(this.quality.id);
    this.tell();
  }
  /** Goes on with another canvas, which has to be on the page already, where the browser does not give the picture back. Whatever has been drawn so far can be drawn there as well. */
  revive(canvas: HTMLCanvasElement) {
    const { gl } = this;
    this.lose(); this.begin(canvas);
    gl.dispose();
    this.recover();
  }

  setQuality(s: QualitySetting) {
    this.setting = s; this.chosen++;
    this.dynamic = 1; this.before = 0;
    this.apply(s !== 'AUTO' ? s : this.lost ? this.quality.id : detectQuality(this.gl));
  }

  private apply(id: QualityId) {
    const changed = this.quality.id !== id;
    this.quality = PROFILES[id];
    this.gl.shadowMap.enabled = this.quality.shadow > 0;
    setTextureLimits(Math.min(this.quality.texture, this.gl.capabilities.maxTextureSize), Math.min(this.quality.anisotropy, this.gl.capabilities.getMaxAnisotropy()));
    shared.uMsaa.value = this.quality.msaa ? 1 : 0;
    this.frameTimes = [];
    this.resize(true);
    if (changed) this.onQuality?.(this.quality);
  }

  get aspect(): number { return this.width / this.height; }

  resize(force = false) {
    if (this.lost) return;
    const w = Math.max(2, this.canvas.clientWidth), h = Math.max(2, this.canvas.clientHeight);
    if (!force && w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    const q = this.quality;
    const ratio = Math.min(window.devicePixelRatio || 1, q.pixelRatio, Math.sqrt(q.maxPixels / (w * h))) * this.dynamic;
    this.gl.setPixelRatio(ratio);
    this.gl.setSize(w, h, false);
    this.post.resize(Math.max(2, Math.floor(w * ratio)), Math.max(2, Math.floor(h * ratio)), q);
    this.stats.scale = ratio;
    this.onResize?.();
  }

  /** Share of the full resolution. */
  get scale(): number { return this.dynamic; }
  set scale(v: number) { if (v !== this.dynamic) { this.dynamic = v; this.resize(true); } }
  /**
   * A crowded scene that is only decoration finds its own resolution, see Pace. The function that comes back restores the one the fights had: what
   * the menu could not afford says nothing about two fighters. The same goes for the quality and for what the monitor has learned, unless somebody
   * has chosen another setting in the meantime.
   */
  lend(): () => void {
    const { dynamic, before, goodFor, quality, setting } = this;
    return () => {
      if (this.setting === setting) { if (this.quality !== quality) this.apply(quality.id); this.before = before; this.goodFor = goodFor; }
      this.frameTimes = []; this.work = []; this.cooldown = 0; this.scale = dynamic;
    };
  }

  /** Feeds the frame-rate monitor of the fight and the selection. Call once per displayed frame; `work` is how long the processor was busy with the last one. */
  tick(now: number, work = 0) {
    const dt = now - this.last;
    this.last = now;
    if (dt <= 0 || dt > 400) return;
    this.frameTimes.push(dt); this.work.push(work);
    if (this.frameTimes.length < 40) return;
    const mid = (l: number[]) => l.sort((a, b) => a - b).slice(4, 36).reduce((a, b) => a + b, 0) / 32, avg = mid(this.frameTimes), busy = mid(this.work);
    this.frameTimes = []; this.work = [];
    this.stats.fps = 1000 / avg; this.stats.work = busy;
    if (this.cooldown > 0) { this.cooldown--; return; }
    const q = this.quality;
    if (avg > 1000 / 50) {
      this.goodFor = 0;
      // Two steps down and not one picture more: it is not the number of pixels. Either the device shows no more pictures, to save its battery, or the processor is behind.
      if (this.before > 0 && this.dynamic < 0.75 && avg > this.before * 0.93) { this.before = -1; this.scale = 1; this.cooldown = 1; return; }
      if (this.before >= 0 && this.dynamic > q.minScale + 0.01) { this.before ||= avg; this.scale = Math.max(q.minScale, this.dynamic - (avg > 28 ? 0.2 : 0.1)); this.cooldown = 1; }
      else if (this.setting === 'AUTO' && avg > 1000 / 42 && q.id !== 'LOW' && (this.before >= 0 || busy > avg * 0.5)) { this.dynamic = 0.85; this.before = 0; this.cooldown = 4; this.apply(lowerQuality(q.id)); }
    } else if (avg < 1000 / 57 && this.dynamic < 1) {
      if (++this.goodFor > 8) { this.goodFor = 0; this.scale = Math.min(1, this.dynamic + 0.1); this.cooldown = 6; }
    }
  }

  frameStats(): FrameStats {
    this.stats.quality = this.quality.id; this.stats.chip ||= chipOf(this.gl);
    return this.stats;
  }

  /**
   * Compiles what a scene needs before its first picture, lit by the lights of `target`. Unlike the function of three.js it always comes back:
   * when the graphics chip lets go of its memory in between, the programs it waits for are never ready. `rush`: nobody sees a halt, so it takes no rests.
   */
  async prepare(scene: Object3D, camera: PerspectiveCamera, target?: Scene, rush = false): Promise<void> {
    const waiting = this.gl.compile(scene, camera, target), { properties } = this.gl;
    // even a program that is ready keeps the graphics chip busy when it is used for the first time, some for 70 ms: a figure has ten of them, and all in one picture were a halt that everybody saw
    for (let rest = 0; waiting.size && !this.gl.getContext().isContextLost();) {
      if (rest) await new Promise((yes) => setTimeout(yes, rest)); await this.idle(); rest = 10;
      for (const m of waiting) {
        // hair and lashes, which one sees through and from both sides, have a program for each side
        const all = [...((properties.get(m) as { programs?: Map<string, { isReady(): boolean; getUniforms(): unknown }> }).programs?.values() ?? [])]; if (all.some((p) => !p.isReady())) continue;
        const from = performance.now(); if (all.some((p) => { p.getUniforms(); return performance.now() - from > 4; })) { rest = rush ? 1 : 40; break; }
        waiting.delete(m);
      }
    }
  }
  /** Once the chip has done what it has been given so far. Whoever asks it something before that waits for it, and the whole page with them. */
  private async idle(): Promise<void> {
    const gl = this.gl.getContext() as WebGL2RenderingContext, mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!mark) return; gl.flush();
    while (!gl.isContextLost() && gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED) await new Promise((yes) => setTimeout(yes, 4));
    gl.deleteSync(mark);
  }

  /**
   * Hands pictures over to the graphics chip before they are needed, one at a time: each of them keeps the processor busy for a while, and a figure
   * has three. Whatever is moving in the meantime gets its turn in between.
   */
  async upload(textures: Iterable<Texture>) {
    const { properties } = this.gl; for (const t of textures) { if (!t.image || (properties.get(t) as { __version?: number }).__version === t.version) continue; await new Promise((r) => setTimeout(r, 20)); await this.idle(); if (t.image) this.gl.initTexture(t); }
  }

  beginFrame(scene?: Scene) { this.gl.info.reset(); if (scene) scene.environment = current(scene.environment); }

  render(scene: Scene, camera: PerspectiveCamera, post: PostParams = defaultPost(), time = 0) {
    if (this.lost) return;
    this.post.render(scene, camera, post, time, this.aspect);
    this.stats.triangles = this.gl.info.render.triangles;
    this.stats.calls = this.gl.info.render.calls;
  }

  dispose() {
    this.ears?.abort();
    this.resizeObserver?.disconnect();
    this.post.dispose();
    this.gl.dispose();
  }
}
