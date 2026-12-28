import { NoToneMapping, type Object3D, PCFShadowMap, type PerspectiveCamera, SRGBColorSpace, type Scene, type Texture, WebGLRenderer } from 'three';
import { setTextureLimits } from '@/game/engine/assets';
import { defaultPost, type PostParams, PostPipeline } from './PostPipeline';
import { shared } from './shared';
import { detectQuality, isSoftware, lowerQuality, PROFILES, type QualityId, type QualityProfile, type QualitySetting } from './quality';

export interface FrameStats { fps: number; scale: number; quality: QualityId; triangles: number; calls: number }

/**
 * Owns the single WebGL context of the app. All screens (menu, selection, fight) draw through it, so
 * switching screens never recreates the context.
 */
export class GameRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGLRenderer;
  readonly post: PostPipeline;
  quality: QualityProfile;
  setting: QualitySetting = 'AUTO';
  /** called after the active profile changed; scenes rebuild what depends on it */
  onQuality: ((q: QualityProfile) => void) | null = null;
  onLost: ((lost: boolean) => void) | null = null;
  /** The canvas has a new size and is empty; whoever shows a still picture has to draw it again. */
  onResize: (() => void) | null = null;
  private width = 1;
  /** the processor paints; far too slow for anything that nobody has asked for */
  readonly software: boolean;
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
  private stats: FrameStats = { fps: 60, scale: 1, quality: 'LOW', triangles: 0, calls: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.gl = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false, alpha: false });
    this.gl.toneMapping = NoToneMapping;
    this.gl.outputColorSpace = SRGBColorSpace;
    this.gl.shadowMap.type = PCFShadowMap;
    this.gl.info.autoReset = false;
    this.post = new PostPipeline(this.gl);
    this.quality = PROFILES[detectQuality(this.gl)];
    this.software = isSoftware(this.gl);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.onLost?.(true); });
    canvas.addEventListener('webglcontextrestored', () => { this.resize(true); this.onLost?.(false); });
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);
    }
    this.apply(this.quality.id);
  }

  setQuality(s: QualitySetting) {
    this.setting = s;
    this.dynamic = 1; this.before = 0;
    this.apply(s === 'AUTO' ? detectQuality(this.gl) : s);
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
    this.stats.fps = 1000 / avg;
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
    this.stats.quality = this.quality.id;
    return this.stats;
  }

  /**
   * Compiles what a scene needs before its first picture, lit by the lights of `target`. Unlike the function of three.js it always comes back:
   * when the graphics chip lets go of its memory in between, the programs it waits for are never ready.
   */
  prepare(scene: Object3D, camera: PerspectiveCamera, target?: Scene): Promise<void> {
    const waiting = this.gl.compile(scene, camera, target), { properties } = this.gl;
    return new Promise((done) => {
      const look = () => {
        for (const m of waiting) { const p = (properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram; if (!p || p.isReady()) waiting.delete(m); }
        if (waiting.size && !this.gl.getContext().isContextLost()) setTimeout(look, 10); else done();
      };
      look();
    });
  }

  /**
   * Hands pictures over to the graphics chip before they are needed, one at a time: each of them keeps the processor busy for a while, and a figure
   * has three. Whatever is moving in the meantime gets its turn in between.
   */
  async upload(textures: Iterable<Texture>) { for (const t of textures) { await new Promise((r) => setTimeout(r, 20)); if (t.image) this.gl.initTexture(t); } }

  beginFrame() { this.gl.info.reset(); }

  render(scene: Scene, camera: PerspectiveCamera, post: PostParams = defaultPost(), time = 0) {
    this.post.render(scene, camera, post, time, this.aspect);
    this.stats.triangles = this.gl.info.render.triangles;
    this.stats.calls = this.gl.info.render.calls;
  }

  dispose() {
    this.resizeObserver?.disconnect();
    this.post.dispose();
    this.gl.dispose();
  }
}
