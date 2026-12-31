import { type Atlas, FONT, OUTSIDE, type Pen, type Sheet, work } from './Atlas';
import { lines, numbers, trains } from './rails';
import { type Block, type Kind, type Label, type Name, place } from './names';
import { type Route, trace } from './route';
import { approach, limit, type Sight, type Size, zoomAt } from './sight';

/** Pixels for a metre when the map opens. */
const START = 1.15;
/** Milliseconds without another zoom before the exact picture is painted, and those it may take of every picture on the screen: of one that the city is drawn in as well, few. */
const REST = 90, SHARE = 7, LITTLE = 2;
/** Pixels for a metre from which on the city itself, seen from above, comes no closer; and seconds in which it and its plan fade into each other. */
const NEAREST = 14, FADE = 0.3;
/** Real pixels a sheet may have, and how much wider than the screen it is, so that the map can be moved a while without a new one. */
const PIXELS = 16e6, WIDER = 1.4;
const INK: Readonly<Record<Kind, string>> = { street: '#cfeaff', square: '#ffd3ee', park: '#6fe3b4' };

/** What is painted: the plan with its names, or the names alone. */
type Leaf = Sheet & { plan: boolean; /** with which signs around the names */ dress: number };
/** A sign that lies on the map. A locked one says only from when on it is open. */
export interface Hung { x: number; z: number; title: string; lock?: number }

/**
 * The large map: where one looks, and its picture. Moving and zooming shows the last picture shifted and stretched; the exact one follows when it is done. It has two looks:
 * the plan, or nothing but names and the way over the city itself, which the camera of the world shows from above, exactly where the plan would be.
 */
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
  private sheet: Leaf | null = null;
  private job: { steps: Iterator<void>; sheet: Leaf } | null = null;
  private spare: HTMLCanvasElement | null = null;
  /** the second of the day while the lines of the underground lie on it, with their trains; to be set before `dress` */
  rails: (() => number) | null = null; private day: number | undefined;
  private labels: { zoom: number; list: Label[] } = { zoom: 0, list: [] };
  /** the names of a zoom on their way to `labels` */
  private naming: { zoom: number; steps: Generator<void, Label[]> } | null = null;
  private readonly reach = new Map<string, number[]>();
  /** the zoom of the last picture on the screen, and since when it has been that */
  private shown = 0;
  private zoomed = -Infinity;
  private density = 1;
  private last = 0;
  private stale = true;
  /** how much of the plan is there, which comes and goes softly */
  private fade: number;
  /** The player stays in the middle until somebody moves the map; where they are, and whether they have just wanted to go somewhere. */
  private mine = true; private readonly me: { x: number; z: number }; private went = false;

  private names: Name[] = [];
  /** the places with their names, of which a long one has three lines, and the arrow of the player */
  private blocks: Block[] = [];
  /** what else no name may lie on at a zoom */
  private others: (zoom: number) => readonly Block[] = () => [];
  private dressed = 0;

  /** Opens around the player, who is at `x`, `z`, as a plan or over the city. */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly atlas: Atlas, x: number, z: number, private readonly calm: boolean, private plan = true, zoom = START) {
    this.c = canvas.getContext('2d')!; this.me = { x, z }; this.fade = Number(plan);
    this.goal = this.now = { x, z, zoom };
  }

  /** What lies on it from now on, and whether streets have names. The old picture stays until the new one is done. */
  dress(signs: readonly Hung[], named: boolean, others: (zoom: number) => readonly Block[]) {
    // a place has its name beside its sign
    this.names = named ? this.atlas.names.filter((n) => !signs.some((m) => m.lock === undefined && m.title === n.text)) : [];
    this.blocks = [...signs.map((m) => (m.lock === undefined ? { x: m.x, z: m.z, left: 62, right: 62, up: 24, down: m.title.length > 25 ? 80 : 50 } : { x: m.x, z: m.z, left: 20, right: 20, up: 16, down: 30 })), { ...this.me, left: 18, right: 18, up: 18, down: 18 }];
    this.others = others; this.labels.zoom = 0; this.naming = null; this.dressed++; this.stale = true;
  }

  resize(w: number, h: number) {
    const first = this.size.w === 1;
    this.size = { w, h }; this.density = devicePixelRatio;
    this.ratio = Math.min(devicePixelRatio, 3, Math.sqrt(PIXELS / (w * h)) / 1.1);
    this.canvas.width = Math.round(w * this.ratio); this.canvas.height = Math.round(h * this.ratio);
    this.goal = this.held(this.goal);
    this.now = first && !this.calm && this.plan ? { ...this.goal, zoom: this.goal.zoom * 0.5 } : this.goal;
    this.job = null; this.sheet = null; this.stale = true;
  }

  lead(route: Route | null, at = 0) { if ((route ?? null) === (this.way?.route ?? null) && at === (this.way?.at ?? 0)) return; this.way = route && { route, at }; this.stale = true; }

  /** The plan, or only what is written over the city. The place stays the same. */
  look(plan: boolean) { if (plan === this.plan) return; this.plan = plan; this.went = false; this.job = null; this.spare = null; this.stale = true; this.go(this.held(this.goal)); }
  /** Where the player is now, over the living city. Whoever sets out has themselves in the middle again. */
  follow(x: number, z: number, goes: boolean) {
    const { me, now, goal } = this, dx = x - me.x, dz = z - me.z;
    if (goes && !this.went) this.mine = true; this.went = goes; me.x = x; me.z = z; if (dx || dz) this.stale = true;
    if (this.mine && (dx || dz || goal.x !== x || goal.z !== z)) { this.goal = { x, z, zoom: goal.zoom }; this.now = this.calm ? this.goal : { x: now.x + dx, z: now.z + dz, zoom: now.zoom }; }
  }
  /** Within the city, except for a player who walks at its edge and stays in the middle. */
  private held(s: Sight): Sight { const l = limit(s, this.size, this.atlas.area, this.plan ? undefined : NEAREST); return this.mine && !this.plan ? { ...s, zoom: l.zoom } : l; }
  /** Metres from the middle to the upper edge. */
  get half(): number { return this.size.h / 2 / this.now.zoom; }

  /** Follows a finger or the mouse, in pixels. */
  drag(dx: number, dy: number) { const { zoom } = this.now; this.mine = false; this.set({ x: this.now.x - dx / zoom, z: this.now.z - dy / zoom, zoom }); }
  /** Two fingers or a trigger: at once, and what lies under this point stays there. */
  pinch(factor: number, px?: number, py = 0) { if (px === undefined) this.set({ ...this.now, zoom: this.now.zoom * factor }); else { this.mine = false; this.set(this.at(factor, px, py)); } }
  private at(factor: number, px: number, py: number): Sight { return zoomAt(this.now, this.size, this.atlas.area, factor, px, py, this.plan ? undefined : NEAREST); }
  private set(s: Sight) { this.now = this.goal = this.held(s); this.stale = true; }
  /** One step of the wheel or a button: glides there. Without a point it stays where the map is on its way to, and with somebody who is walking. */
  zoom(factor: number, px?: number, py = 0) {
    const { goal, now } = this, wanted = this.held({ ...goal, zoom: goal.zoom * factor });
    if (px === undefined || this.went) this.go(wanted); else { this.mine = false; this.go(this.at(wanted.zoom / now.zoom, px, py)); }
  }
  fly(x: number, z: number, zoom = this.goal.zoom) { this.mine = false; this.go(this.held({ x, z, zoom })); }
  /** Back to the player. */
  home() { this.mine = true; this.go(this.held({ ...this.me, zoom: this.goal.zoom })); }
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
    if (this.job && work(this.job.steps, this.plan ? SHARE : LITTLE)) { this.spare = this.sheet?.plan === this.plan ? this.sheet.canvas : null; this.sheet = this.job.sheet; this.job = null; this.stale = true; }
    const full = Number(this.plan); if (this.fade !== full) { this.fade = this.calm ? full : Math.max(0, Math.min(1, this.fade + (this.plan ? dt : -dt) / FADE)); this.stale = true; }
    const day = this.rails?.(), moved = this.stale; if (!moved && day === this.day) return;
    this.stale = false; this.day = day;
    const { c, fade, sheet } = this;
    c.setTransform(1, 0, 0, 1, 0, 0); if (fade < 1) c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (fade) { c.globalAlpha = fade; c.fillStyle = OUTSIDE; c.fillRect(0, 0, this.canvas.width, this.canvas.height); this.show(this.atlas.rough); }
    if (sheet) { c.globalAlpha = sheet.plan ? fade : 1 - fade; this.show(sheet); } c.globalAlpha = 1;
    const { x, z, zoom } = this.now, k = zoom * this.ratio; c.setTransform(k, 0, 0, k, (size.w / 2 - x * zoom) * this.ratio, (size.h / 2 - z * zoom) * this.ratio);
    if (day !== undefined) trains(c, 1 / zoom, day); if (this.way) trace(c, this.way.route, 1 / zoom, this.way.at);
    if (moved) this.onMove();
  }

  private show(s: Sheet) {
    const { now, size, ratio } = this, k = now.zoom / s.zoom, x = (size.w / 2 + (s.x - now.x) * now.zoom - s.w * k / 2) * ratio, y = (size.h / 2 + (s.z - now.z) * now.zoom - s.h * k / 2) * ratio;
    // a picture that is as large as it was painted lies exactly on the pixels
    if (k === 1) this.c.drawImage(s.canvas, Math.round(x), Math.round(y)); else this.c.drawImage(s.canvas, x, y, s.w * k * ratio, s.h * k * ratio);
  }
  /** Is the picture of another zoom, or does the view come near its edge? */
  private lacks(s: Leaf | null): boolean {
    const { now, size } = this;
    return !s || s.plan !== this.plan || s.dress !== this.dressed || s.zoom !== now.zoom || Math.abs(now.x - s.x) * now.zoom > (s.w - size.w) * 0.42 || Math.abs(now.z - s.z) * now.zoom > (s.h - size.h) * 0.42;
  }
  private begin() {
    const { now, size: { w, h }, ratio } = this, wide = Math.min(WIDER, Math.sqrt(PIXELS / (w * h)) / ratio), even = (v: number) => Math.round(v * wide * ratio) / ratio;
    const canvas = this.job?.sheet.canvas ?? this.spare ?? document.createElement('canvas'), sheet: Leaf = { canvas, ...now, w: even(w), h: even(h), plan: this.plan, dress: this.dressed };
    this.spare = null; this.job = { sheet, steps: this.paint(sheet) };
  }

  private *paint(s: Leaf): Generator<void> {
    if (s.plan) yield* this.atlas.paint(s, this.ratio); else { s.canvas.width = Math.round(s.w * this.ratio); s.canvas.height = Math.round(s.h * this.ratio); }
    // whoever drags wants the next picture before this one is done, and that goes on with the same names
    if (this.labels.zoom !== s.zoom) {
      if (this.naming?.zoom !== s.zoom) this.naming = { zoom: s.zoom, steps: place(this.names, this.atlas.area, s.zoom, (n) => this.measure(n), [...this.blocks, ...this.others(s.zoom)]) };
      for (;;) { const r = this.naming.steps.next(); if (r.done) { this.labels = { zoom: s.zoom, list: r.value }; this.naming = null; break; } yield; }
    }
    const c = s.canvas.getContext('2d')!, r = this.ratio, k = s.zoom * r, over = (f: (c: Pen, px: number) => void) => { if (!this.rails) return; c.setTransform(k, 0, 0, k, (s.w / 2 - s.x * s.zoom) * r, (s.h / 2 - s.z * s.zoom) * r); f(c, 1 / s.zoom); };
    over(lines);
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
    over(numbers); c.setTransform(1, 0, 0, 1, 0, 0);
  }
  /** How far into the name each of its letters reaches, for letters of size 1. */
  private measure({ text, kind }: Name): number[] {
    let r = this.reach.get(text);
    if (!r) { this.c.font = FONT[kind === 'street' ? 'street' : 'square']; const airy = kind === 'street' ? 0.035 : 0.09; this.reach.set(text, r = [...text].map((_, i) => this.c.measureText(text.slice(0, i + 1)).width / 100 + airy * (i + 1))); }
    return r;
  }

  dispose() { for (const c of [this.canvas, this.spare, this.sheet?.canvas, this.job?.sheet.canvas]) if (c) c.width = 0; this.job = this.sheet = null; }
}
