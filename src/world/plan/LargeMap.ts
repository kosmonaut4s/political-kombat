import { type Atlas, FONT, OUTSIDE, type Pen, type Sheet, work } from './Atlas';
import { MAPPED, MARKS } from './marks';
import { type Block, type Kind, type Label, type Name, place } from './names';
import { type Route, trace } from './route';
import { approach, limit, type Sight, type Size, zoomAt } from './sight';

/** Pixels for a metre when the map opens. */
const START = 1.15;
/** Milliseconds without another zoom before the exact picture is painted, and those it may take of every picture on the screen. */
const REST = 90, SHARE = 7;
/** Real pixels a sheet may have, and how much wider than the screen it is, so that the map can be moved a while without a new one. */
const PIXELS = 16e6, WIDER = 1.4;
const INK: Readonly<Record<Kind, string>> = { street: '#cfeaff', square: '#ffd3ee', park: '#6fe3b4' };

/** The large map: where one looks, and its picture. Moving and zooming shows the last picture shifted and stretched; the exact one follows when it is done. */
export class LargeMap {
  size: Size = { w: 1, h: 1 };
  now: Sight;
  private goal: Sight;
  /** called after everything that has moved the picture */
  onMove: () => void = () => undefined;
  /** a way that is drawn over the streets, and how much of it has been walked */
  private way: { route: Route; at: number } | null = null;
  private readonly c: Pen;
  private ratio = 1;
  private sheet: Sheet | null = null;
  private job: { steps: Iterator<void>; sheet: Sheet } | null = null;
  private spare: HTMLCanvasElement | null = null;
  private labels: { zoom: number; list: Label[] } = { zoom: 0, list: [] };
  private readonly reach = new Map<string, number[]>();
  /** the zoom of the last picture on the screen, and since when it has been that */
  private shown = 0;
  private zoomed = -Infinity;
  private density = 1;
  private last = 0;
  private stale = true;

  private readonly names: Name[];
  /** the places with their names, of which a long one has three lines, and the arrow of the player */
  private readonly blocks: Block[] = MAPPED.map((m) => ({ x: m.x, z: m.z, left: 62, right: 62, up: 24, down: m.title.length > 25 ? 80 : 50 }));

  /** Opens around the player, who is at `x`, `z`; `others` says what else no name may lie on at a zoom. */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly atlas: Atlas, x: number, z: number, private readonly calm: boolean, private readonly others: (zoom: number) => readonly Block[]) {
    // a place has its name beside its sign
    this.names = atlas.names.filter((n) => !MARKS.some((m) => m.title === n.text));
    this.blocks.push({ x, z, left: 18, right: 18, up: 18, down: 18 });
    this.c = canvas.getContext('2d', { alpha: false })!;
    this.goal = this.now = { x, z, zoom: START };
  }

  resize(w: number, h: number) {
    const first = this.size.w === 1;
    this.size = { w, h }; this.density = devicePixelRatio;
    this.ratio = Math.min(devicePixelRatio, 3, Math.sqrt(PIXELS / (w * h)) / 1.1);
    this.canvas.width = Math.round(w * this.ratio); this.canvas.height = Math.round(h * this.ratio);
    this.goal = limit(this.goal, this.size, this.atlas.area);
    this.now = first && !this.calm ? { ...this.goal, zoom: this.goal.zoom * 0.5 } : this.goal;
    this.job = null; this.sheet = null; this.stale = true;
  }

  lead(route: Route | null, at = 0) { this.way = route && { route, at }; this.stale = true; }

  /** Follows a finger or the mouse, in pixels. */
  drag(dx: number, dy: number) { const { zoom } = this.now; this.set({ x: this.now.x - dx / zoom, z: this.now.z - dy / zoom, zoom }); }
  /** Two fingers or a trigger: at once, and what lies under this point stays there. */
  pinch(factor: number, px = this.size.w / 2, py = this.size.h / 2) { this.set(zoomAt(this.now, this.size, this.atlas.area, factor, px, py)); }
  private set(s: Sight) { this.now = this.goal = limit(s, this.size, this.atlas.area); this.stale = true; }
  /** One step of the wheel or a button: glides there. Without a point it stays where the map is on its way to. */
  zoom(factor: number, px?: number, py = 0) {
    const { goal, now, size, atlas } = this, wanted = limit({ ...goal, zoom: goal.zoom * factor }, size, atlas.area);
    this.go(px === undefined ? wanted : zoomAt(now, size, atlas.area, wanted.zoom / now.zoom, px, py));
  }
  fly(x: number, z: number, zoom = this.goal.zoom) { this.go(limit({ x, z, zoom }, this.size, this.atlas.area)); }
  private go(s: Sight) { this.goal = s; if (this.calm) { this.now = s; this.stale = true; } }

  /** Once for every picture on the screen. */
  frame(time: number) {
    const dt = Math.min(0.05, (time - this.last) / 1000), { size } = this;
    this.last = time;
    // nobody has said yet how large it is
    if (size.w === 1) return;
    // the window has gone to another screen
    if (devicePixelRatio !== this.density) this.resize(size.w, size.h);
    const { now, goal } = this;
    if (now !== goal) {
      const near = Math.abs(Math.log(goal.zoom / now.zoom)) < 0.002 && Math.hypot(goal.x - now.x, goal.z - now.z) * goal.zoom < 0.4;
      this.now = near ? goal : approach(now, goal, 1 - Math.exp(-dt * 11)); this.stale = true;
    }
    if (this.now.zoom !== this.shown) { this.shown = this.now.zoom; this.zoomed = time; }
    if (time - this.zoomed >= REST && this.lacks(this.job?.sheet ?? this.sheet)) this.begin();
    if (this.job && work(this.job.steps, SHARE)) { this.spare = this.sheet?.canvas ?? null; this.sheet = this.job.sheet; this.job = null; this.stale = true; }
    if (!this.stale) return;
    this.stale = false;
    const { c } = this;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = OUTSIDE; c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.show(this.atlas.rough); if (this.sheet) this.show(this.sheet);
    if (this.way) { const { x, z, zoom } = this.now, k = zoom * this.ratio; c.setTransform(k, 0, 0, k, (size.w / 2 - x * zoom) * this.ratio, (size.h / 2 - z * zoom) * this.ratio); trace(c, this.way.route, 1 / zoom, this.way.at); }
    this.onMove();
  }

  private show(s: Sheet) {
    const { now, size, ratio } = this, k = now.zoom / s.zoom, x = (size.w / 2 + (s.x - now.x) * now.zoom - s.w * k / 2) * ratio, y = (size.h / 2 + (s.z - now.z) * now.zoom - s.h * k / 2) * ratio;
    // a picture that is as large as it was painted lies exactly on the pixels
    if (k === 1) this.c.drawImage(s.canvas, Math.round(x), Math.round(y)); else this.c.drawImage(s.canvas, x, y, s.w * k * ratio, s.h * k * ratio);
  }
  /** Is the picture of another zoom, or does the view come near its edge? */
  private lacks(s: Sheet | null): boolean {
    const { now, size } = this;
    return !s || s.zoom !== now.zoom || Math.abs(now.x - s.x) * now.zoom > (s.w - size.w) * 0.42 || Math.abs(now.z - s.z) * now.zoom > (s.h - size.h) * 0.42;
  }
  private begin() {
    const { now, size: { w, h }, ratio } = this, wide = Math.min(WIDER, Math.sqrt(PIXELS / (w * h)) / ratio), even = (v: number) => Math.round(v * wide * ratio) / ratio;
    const canvas = this.job?.sheet.canvas ?? this.spare ?? document.createElement('canvas'), sheet: Sheet = { canvas, ...now, w: even(w), h: even(h) };
    this.spare = null; this.job = { sheet, steps: this.paint(sheet) };
  }

  private *paint(s: Sheet): Generator<void> {
    yield* this.atlas.paint(s, this.ratio);
    if (this.labels.zoom !== s.zoom) this.labels = { zoom: s.zoom, list: yield* place(this.names, this.atlas.area, s.zoom, (n) => this.measure(n), [...this.blocks, ...this.others(s.zoom)]) };
    const c = s.canvas.getContext('2d')!, r = this.ratio;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const { text, kind, size, at } of this.labels.list) {
      const points = [...text].flatMap((ch, i) => { const x = ((at[i * 3] - s.x) * s.zoom + s.w / 2) * r, y = ((at[i * 3 + 1] - s.z) * s.zoom + s.h / 2) * r, a = at[i * 3 + 2]; return x < -40 || y < -40 || x > s.canvas.width + 40 || y > s.canvas.height + 40 ? [] : [{ ch, x, y, u: Math.cos(a) * r, v: Math.sin(a) * r }]; });
      if (!points.length) continue;
      c.font = FONT[kind === 'street' ? 'street' : 'square'].replace('100px', `${size}px`); c.fillStyle = INK[kind];
      c.strokeStyle = 'rgb(9 5 22 / 0.85)'; c.lineWidth = size * 0.3;
      for (const p of points) { c.setTransform(p.u, p.v, -p.v, p.u, p.x, p.y); c.strokeText(p.ch, 0, size * 0.04); }
      for (const p of points) { c.setTransform(p.u, p.v, -p.v, p.u, p.x, p.y); c.fillText(p.ch, 0, size * 0.04); }
      yield;
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  /** How far into the name each of its letters reaches, for letters of size 1. */
  private measure({ text, kind }: Name): number[] {
    let r = this.reach.get(text);
    if (!r) { this.c.font = FONT[kind === 'street' ? 'street' : 'square']; const airy = kind === 'street' ? 0.035 : 0.09; this.reach.set(text, r = [...text].map((_, i) => this.c.measureText(text.slice(0, i + 1)).width / 100 + airy * (i + 1))); }
    return r;
  }

  dispose() { for (const c of [this.canvas, this.spare, this.sheet?.canvas, this.job?.sheet.canvas]) if (c) c.width = 0; this.job = this.sheet = null; }
}
