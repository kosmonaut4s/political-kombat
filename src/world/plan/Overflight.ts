import { approach, limit, type Sight, type Size, toScreen, toWorld, zoomAt } from './sight';

/**
 * The picture of the whole city that tools/luftbild makes from the game itself: seen from far away, from above and a little from the south, so that one sees the lights on the walls. It is
 * lean: a metre to the south is only so much of a metre in it. In pieces of STEP metres, NX beside and NY below each other.
 */
export const PHOTO = { x0: -2250, z0: -1250, step: 500, nx: 10, ny: 6, lean: Math.sin((52 * Math.PI) / 180) } as const;
const { x0, z0, step, nx, ny, lean } = PHOTO, /** the city in the picture, which is a little larger */ AREA = { x0, z0: z0 * lean, x1: 2500, z1: 2500 * lean };
/** The pictures by name: the whole of it, and every piece. */
export const PHOTOS: readonly string[] = ['all', ...Array.from({ length: nx * ny }, (_, i) => `${i % nx}_${Math.floor(i / nx)}`)];

/** Something with a name on it. `big`: seen from far away as well. `calm`: a place of silence. */
export interface Sign { id: string; x: number; z: number; title: string; big?: boolean; calm?: boolean }
type Surface = HTMLCanvasElement | OffscreenCanvas;
interface Piece { img: ImageBitmap | null; since: number }
interface Ripple { x: number; z: number; since: number }
interface Car { line: readonly number[]; long: number; at: number; speed: number; hue: string }

/** Pixels for a metre: from when on the fine pieces are fetched, how near one comes, and where one lands. */
const FINE = 0.5, NEAREST = 2.4, LANDS = 7;
/** Milliseconds: a piece comes in, a touch has spread, the descent at the end. */
const COMES = 350, SPREADS = 900, FALLS = 1100;
/** Metres a touch lights up, how many of them stay, and the size of a point of the dark. */
const TOUCH = 330, TOUCHES = 24, GRAIN = 8;
/** The places the camera flies over by itself, with the pixels for a metre there and the seconds on the way to it. */
export const TOUR: readonly (readonly [id: string, zoom: number, seconds: number])[] = [['gate', 0.95, 7], ['reichstag', 1.1, 7], ['hauptbahnhof', 1, 7], ['museumsinsel', 1, 9], ['fernsehturm', 0.85, 8], ['alexanderplatz', 1.2, 7], ['gendarmenmarkt', 1.2, 9], ['potsdamer', 1, 9], ['siegessaeule', 1.1, 10]];
/** Metres the light has come once so much is loaded, in a city whose furthest corner is `far` away: at the end it is everywhere. */
export const lightAt = (share: number, far: number): number => 90 + far * 1.35 * share ** 1.6;
const smooth = (k: number) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };

/** Unpacked beside whoever asks. */
const picture = async (url: string): Promise<ImageBitmap> => { const r = await fetch(url, { priority: 'low' }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return createImageBitmap(await r.blob()); };

/** The city from above while it is loading. It works on a page and in a helper beside it, see flight.ts: it is dark, and the light spreads from the place where one is going to stand, as far as loading is. One can move it, come closer, and light it up with a touch. */
export class Overflight {
  now: Sight; size: Size = { w: 1, h: 1 };
  /** how far loading is, and what of it is shown: the light never jumps */
  share = 0; shown = 0;
  /** after every picture */
  onFrame: () => void = () => undefined; onGone: () => void = () => undefined; /** the camera goes to a place, by itself or because of a touch */ onSign: (sign: Sign) => void = () => undefined;
  private goal: Sight; private free = false; private leg = 0; private legs = 0; private from: Sight; private last = 0; private ratio = 1; private lands: { since: number; from: Sight } | null = null;
  private readonly c: OffscreenCanvasRenderingContext2D; private readonly dark: Surface; private readonly d: OffscreenCanvasRenderingContext2D;
  private all: ImageBitmap | null = null; private gone = false; private readonly pieces = new Map<string, Piece>(); private busy = 0; private readonly ripples: Ripple[] = []; private cars: Car[] = [];
  private readonly home: { x: number; z: number }; private readonly far: number; private readonly ranked: readonly Sign[];

  /** `at`: where one is going to stand. `calm`: nothing moves by itself. `urls`: where PHOTOS are. */
  constructor(private readonly canvas: Surface, at: { x: number; z: number }, private readonly signs: readonly Sign[], private readonly calm: boolean, private readonly urls: Readonly<Record<string, string>>) {
    this.ranked = [...signs].sort((a, b) => Number(!!b.big) - Number(!!a.big));
    this.dark = typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
    this.c = canvas.getContext('2d', { alpha: false }) as OffscreenCanvasRenderingContext2D; this.d = this.dark.getContext('2d') as OffscreenCanvasRenderingContext2D;
    picture(urls.all).then((b) => { if (this.gone) b.close(); else this.all = b; }, () => undefined);
    this.home = { x: at.x, z: at.z * lean }; this.now = this.goal = this.from = { ...this.home, zoom: 0.42 };
    this.far = Math.max(...[AREA.x0, AREA.x1].flatMap((x) => [AREA.z0, AREA.z1].map((z) => Math.hypot(x - at.x, z / lean - at.z))));
  }
  resize(w: number, h: number, ratio: number) { this.size = { w, h }; this.ratio = Math.min(ratio, 2); this.canvas.width = Math.round(w * this.ratio); this.canvas.height = Math.round(h * this.ratio); this.dark.width = Math.ceil(w / GRAIN); this.dark.height = Math.ceil(h / GRAIN); this.now = this.from = this.held(this.now); this.goal = this.held(this.goal); }
  private held(s: Sight): Sight { return limit(s, this.size, AREA, NEAREST); }

  /** The lines of the streets, on which cars go from now on. */
  drive(streets: Readonly<Record<string, readonly number[][]>>) {
    if (this.calm) return; const lines = Object.values(streets).flat().map((line) => { let long = 0; for (let i = 2; i < line.length; i += 2) long += Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]); return { line, long }; }).filter((l) => l.long > 260).sort((a, b) => b.long - a.long).slice(0, 150);
    this.cars = lines.flatMap(({ line, long }, k) => Array.from({ length: Math.min(9, Math.ceil(long / 160)) }, (_, i) => ({ line, long, at: ((i + ((k * 0.618) % 1)) * 160) % long, speed: (i + k) % 2 ? 17 + (i % 3) * 3 : -15 - (i % 4) * 2, hue: (i + k) % 2 ? '#ffe9b0' : '#ff4d5e' })));
  }

  drag(dx: number, dy: number) { this.free = true; this.now = this.goal = this.held({ ...this.now, x: this.now.x - dx / this.now.zoom, z: this.now.z - dy / this.now.zoom }); }
  pinch(factor: number, px = this.size.w / 2, py = this.size.h / 2) { this.free = true; this.now = this.goal = zoomAt(this.now, this.size, AREA, factor, px, py, NEAREST); }
  zoom(factor: number, px = this.size.w / 2, py = this.size.h / 2) { this.free = true; const wanted = this.held({ ...this.goal, zoom: this.goal.zoom * factor }); this.goal = zoomAt(this.now, this.size, AREA, wanted.zoom / this.now.zoom, px, py, NEAREST); }
  fly(x: number, z: number, zoom = Math.max(1.3, this.now.zoom)) { this.free = true; this.goal = this.held({ x, z: z * lean, zoom }); if (this.calm) this.now = this.goal; }
  /** The city gets light where it is touched, and with a place under it the camera goes there. */
  tap(px: number, py: number) {
    const hit = this.laid.find((l) => px >= l.x0 && px <= l.x1 && py >= l.y0 && py <= l.y1)?.sign, [x, z] = hit ? [hit.x, hit.z * lean] : toWorld(this.now, this.size, px, py);
    this.ripples.push({ x, z, since: performance.now() }); if (this.ripples.length > TOUCHES) this.ripples.shift(); if (hit) { this.fly(hit.x, hit.z); this.onSign(hit); }
  }
  /** All is there: down to the place where one stands. */
  land() { if (this.lands) return; this.share = this.shown = 1; this.lands = { since: performance.now(), from: this.now }; }

  /** Once for every picture on the screen. */
  frame(time: number) {
    const dt = Math.min(0.05, (time - this.last) / 1000), { c, size, ratio } = this, { w, h } = size; this.last = time;
    // before the page has laid it out, and once it is put away, there is nothing to draw on
    if (w === 1 || !this.dark.width || !this.dark.height) return;
    this.shown += (this.share - this.shown) * (1 - Math.exp(-dt * 2.5)); this.steer(time, dt);
    const { now } = this, at = (x: number, z: number) => toScreen(now, size, x, z), k = now.zoom;
    c.setTransform(ratio, 0, 0, ratio, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillStyle = '#04050f'; c.fillRect(0, 0, w, h);
    if (this.all) { const [x, y] = at(AREA.x0, AREA.z0); c.drawImage(this.all, x, y, nx * step * k, ny * step * k); }
    if (k > FINE) this.fine(time, at, k);
    this.traffic(dt, at, k); this.night(time, at, k); this.front(time, at, k); if (!this.lands) this.label(time, at, k); this.onFrame();
    if (this.lands && time - this.lands.since > FALLS) this.onGone();
  }
  private steer(time: number, dt: number) {
    const { lands, home } = this;
    if (lands) { const t = Math.max(0, Math.min(1, (time - lands.since) / FALLS)); if (!this.calm) this.now = approach(lands.from, { ...home, zoom: LANDS }, t * t * (3 - 2 * t)); return; }
    if (this.free || this.calm) { const { now, goal } = this; if (now !== goal) this.now = Math.abs(Math.log(goal.zoom / now.zoom)) < 0.002 && Math.hypot(goal.x - now.x, goal.z - now.z) * goal.zoom < 0.4 ? goal : approach(now, goal, 1 - Math.exp(-dt * 9)); return; }
    // by itself it flies from one place to the next, the first one being where somebody is going to stand
    const [id, zoom, seconds] = this.leg ? TOUR[(this.leg - 1) % TOUR.length] : ['', 0.8, 4], to = this.signs.find((s) => s.id === id), x = to?.x ?? home.x, z = to ? to.z * lean : home.z; if (!this.legs && to) this.onSign(to); this.legs += dt / seconds;
    this.now = this.held(approach(this.from, { x, z, zoom: Math.max(zoom, this.held({ x, z, zoom: 0.01 }).zoom * 1.2) }, smooth(this.legs))); if (this.legs >= 1) { this.legs = 0; this.leg++; this.from = this.now; }
  }
  /** The fine pieces that are seen, a few at a time, the ones in the middle first. */
  private fine(time: number, at: (x: number, z: number) => [number, number], k: number) {
    const { c, size: { w, h }, pieces } = this, wants: { d: number; ix: number; iy: number }[] = [];
    for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
      const x = AREA.x0 + ix * step, z = AREA.z0 + iy * step, [sx, sy] = at(x, z), s = step * k; if (sx > w || sy > h || sx + s < 0 || sy + s < 0) continue;
      const p = pieces.get(`${ix}_${iy}`); if (!p) { wants.push({ d: Math.hypot(sx + s / 2 - w / 2, sy + s / 2 - h / 2), ix, iy }); continue; } if (!p.img) continue;
      // a seam between two pieces is seen as soon as they do not lie on whole points
      c.globalAlpha = Math.min(1, (time - p.since) / COMES); const l = Math.round(sx), t = Math.round(sy); c.drawImage(p.img, l, t, Math.round(sx + s) - l, Math.round(sy + s) - t);
    }
    c.globalAlpha = 1; wants.sort((a, b) => a.d - b.d);
    for (const { ix, iy } of wants) { if (this.busy >= 2) break; const name = `${ix}_${iy}`, p: Piece = { img: null, since: 0 }; pieces.set(name, p); this.busy++; picture(this.urls[name]).then((b) => { if (this.gone) b.close(); else { p.img = b; p.since = performance.now(); } }, () => undefined).finally(() => { this.busy--; }); }
  }
  private traffic(dt: number, at: (x: number, z: number) => [number, number], k: number) {
    const { c, size: { w, h } } = this, s = Math.max(1.4, Math.min(3.4, k * 2.4)); c.globalCompositeOperation = 'lighter';
    for (const car of this.cars) {
      car.at = (car.at + car.speed * dt + car.long) % car.long; let rest = car.at; const { line } = car;
      for (let i = 2; i < line.length; i += 2) { const dx = line[i] - line[i - 2], dz = line[i + 1] - line[i - 1], l = Math.hypot(dx, dz); if (rest > l) { rest -= l; continue; } const [x, y] = at(line[i - 2] + (dx * rest) / l, (line[i - 1] + (dz * rest) / l) * lean); if (x > 0 && y > 0 && x < w && y < h) { c.fillStyle = car.hue; c.fillRect(x - s / 2, y - s / 2, s, s); } break; }
    }
    c.globalCompositeOperation = 'source-over';
  }
  /** What is not loaded yet lies in the dark. */
  private night(time: number, at: (x: number, z: number) => [number, number], k: number) {
    const { d, dark, c, size: { w, h }, home } = this, g = GRAIN, hole = (x: number, z: number, r: number, soft: number, strong: number) => {
      const [sx, sy] = at(x, z); if (r * k < 1) return; d.setTransform(1 / g, 0, 0, lean / g, sx / g, sy / g); const f = d.createRadialGradient(0, 0, r * k * (1 - soft), 0, 0, r * k); f.addColorStop(0, `rgb(0 0 0 / ${strong})`); f.addColorStop(1, 'rgb(0 0 0 / 0)'); d.fillStyle = f; d.fillRect(-r * k, -r * k, 2 * r * k, 2 * r * k);
    };
    d.setTransform(1, 0, 0, 1, 0, 0); d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, dark.width, dark.height); d.fillStyle = 'rgb(4 6 20 / 0.84)'; d.fillRect(0, 0, dark.width, dark.height); d.globalCompositeOperation = 'destination-out';
    hole(home.x, home.z, this.radius, 0.3, 1); for (const r of this.ripples) hole(r.x, r.z, TOUCH * smooth((time - r.since) / SPREADS), 0.45, 0.92);
    c.imageSmoothingEnabled = true; c.drawImage(dark, 0, 0, w, h);
  }
  private get radius(): number { return lightAt(this.shown, this.far); }
  /** The edge of the light, and every touch, as rings that run over the ground. */
  private front(time: number, at: (x: number, z: number) => [number, number], k: number) {
    const { c, home } = this, ring = (x: number, z: number, r: number, hue: string, strong: number, wide: number) => { const [sx, sy] = at(x, z); c.beginPath(); c.ellipse(sx, sy, r * k, r * k * lean, 0, 0, Math.PI * 2); c.strokeStyle = hue; for (const [l, a] of [[wide * 9, 0.07], [wide * 3.5, 0.16], [wide, 0.8]]) { c.lineWidth = l; c.globalAlpha = a * strong; c.stroke(); } };
    c.globalCompositeOperation = 'lighter'; if (this.shown < 0.985) ring(home.x, home.z, this.radius * 0.86, '#39d5ff', 0.55 + 0.2 * Math.sin(time / 260), 1.6);
    for (const r of this.ripples) { const t = Math.max(0, time - r.since) / SPREADS; if (t < 1.4) ring(r.x, r.z, TOUCH * t, '#ff5fd2', 1 - t / 1.4, 2); }
    const beat = this.calm ? 0.4 : (time / 1500) % 1; ring(home.x, home.z, 6 + 46 * beat, '#ffc94a', 1 - beat, 2.2); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  private laid: { sign: Sign; x0: number; y0: number; x1: number; y1: number }[] = [];
  /** The names, the great ones first; none lies on another, nor behind the title and the bar. */
  private label(time: number, at: (x: number, z: number) => [number, number], k: number) {
    const { c, size: { w, h }, home } = this, taken: { x0: number; y0: number; x1: number; y1: number }[] = []; this.laid = []; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const [mx, my] = at(home.x, home.z), sign = 9 + Math.sin(time / 300) * (this.calm ? 0 : 1); taken.push({ x0: mx - 14, x1: mx + 14, y0: my - 40, y1: my + 14 });
    // whoever stands there: a needle with a light on it
    c.strokeStyle = '#ffc94a'; c.lineWidth = 2; c.beginPath(); c.moveTo(mx, my); c.lineTo(mx, my - 26); c.stroke(); c.fillStyle = '#ffc94a'; c.beginPath(); c.arc(mx, my - 26 - sign * 0.5, sign * 0.72, 0, Math.PI * 2); c.fill(); c.fillStyle = '#1a1206'; c.beginPath(); c.arc(mx, my - 26 - sign * 0.5, 2.6, 0, Math.PI * 2); c.fill();
    c.font = "700 15px 'Barlow Condensed', 'Arial Narrow', sans-serif"; c.textAlign = 'left';
    for (const s of this.ranked) {
      if (!s.big && k < 0.85) continue; const [x, y] = at(s.x, s.z * lean); if (x < -80 || y < 72 || x > w || y > h - (w < 500 ? 190 : 118)) continue; const name = s.title.toUpperCase(), wide = c.measureText(name).width, box = { x0: x - 10, x1: x + 16 + wide, y0: y - 12, y1: y + 12 };
      if (taken.some((b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0)) continue; taken.push(box); this.laid.push({ sign: s, ...box });
      c.fillStyle = s.calm ? '#b9c2d6' : '#39d5ff'; c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.fillRect(-4.5, -4.5, 9, 9); c.fillStyle = '#04050f'; c.fillRect(-1.8, -1.8, 3.6, 3.6); c.restore();
      c.strokeStyle = 'rgb(4 5 15 / 0.85)'; c.lineWidth = 4; c.strokeText(name, x + 12, y + 1); c.fillStyle = '#f4efe2'; c.fillText(name, x + 12, y + 1);
    }
  }
  dispose() { this.gone = true; this.canvas.width = this.dark.width = 0; for (const p of [{ img: this.all }, ...this.pieces.values()]) p.img?.close(); this.all = null; this.pieces.clear(); this.onFrame = this.onGone = this.onSign = () => undefined; }
}
