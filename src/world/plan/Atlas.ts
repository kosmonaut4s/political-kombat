import { KIND } from '../city/format';
import type { Plan } from '../city/source';
import { type Name, readNames } from './names';

export type Pen = CanvasRenderingContext2D;
/** What lies between these edges, in metres. */
export interface Box { x0: number; z0: number; x1: number; z1: number }
interface Patch extends Box { path: Path2D }
/** A picture of a part of the city: its middle in metres, CSS pixels for a metre and its size in CSS pixels. */
export interface Sheet { canvas: HTMLCanvasElement; x: number; z: number; zoom: number; w: number; h: number }

/** Houses up to so many metres, and the colours of their roofs: the higher, the brighter. */
const HIGH = [5, 11, 18, 26, 45, 999], ROOF = ['#2a1b4e', '#38215f', '#4a2978', '#623594', '#8d46b4', '#d25fcf'];
/** Metres along one side of a square whose houses are kept together, and what is not kept in squares at all because it is little. */
const CELL = 250, WHOLE = new Set(['green', 'water', 'road']);
/** Pixels for a metre in the picture of everything, which is there while the exact one is being painted. */
const ROUGH = 0.62;
export const OUTSIDE = '#07050f';
export const FONT = { street: "600 100px 'Barlow Condensed', 'Arial Narrow', sans-serif", square: "italic 800 100px 'Barlow Condensed', 'Arial Narrow', sans-serif" } as const;

/** Works on for so many milliseconds; true once all of it is done. */
export function work(job: Iterator<void, unknown>, ms: number): boolean { const end = performance.now() + ms; do if (job.next().done) return true; while (performance.now() < end); return false; }
/** Letters and lines drawn small and often, as a texture for a surface. */
function weave(side: number, colour: string, draw: (c: Pen) => void): HTMLCanvasElement { const t = document.createElement('canvas'); t.width = t.height = side; const c = t.getContext('2d')!; c.strokeStyle = c.fillStyle = colour; draw(c); return t; }

/**
 * The city as outlines that a canvas can paint. Both maps paint with it, each into pictures of their own. Nothing here is done at once: making the
 * outlines and painting them come in small pieces, so that somebody who walks at the same time notices nothing.
 */
export class Atlas {
  readonly area: Box;
  readonly streets: Plan['streets']; readonly rules: Plan['rules'];
  readonly names: Name[];
  /** all of it, small */
  readonly rough: Sheet;
  private readonly layers = new Map<string, Map<string, Patch>>();
  private readonly lanes = new Path2D();
  private readonly waves = weave(9, 'rgb(90 190 255 / 0.2)', (c) => { c.beginPath(); c.moveTo(0, 2.5); c.lineTo(5, 2.5); c.moveTo(4.5, 7); c.lineTo(9, 7); c.stroke(); });
  private readonly leaves = weave(12, 'rgb(60 235 170 / 0.17)', (c) => { c.fillRect(2, 2, 1.6, 1.6); c.fillRect(8, 8, 1.6, 1.6); });

  private constructor(plan: Plan) {
    const { x0, z0, x1, z1 } = this.area = plan.area;
    this.streets = plan.streets; this.rules = plan.rules; this.names = readNames(plan.streets, plan.area);
    this.rough = { canvas: document.createElement('canvas'), x: (x0 + x1) / 2, z: (z0 + z1) / 2, zoom: ROUGH, w: (x1 - x0) * ROUGH, h: (z1 - z0) * ROUGH };
  }
  /** Null when nobody waits for it any more. */
  static async open(plan: Plan, wanted: () => boolean): Promise<Atlas | null> {
    const a = new Atlas(plan), job = a.prepare(plan);
    // a font that does not come is replaced by one of the device
    await Promise.all(Object.values(FONT).map((f) => document.fonts.load(f))).catch(() => undefined);
    while (wanted()) { if (work(job, 5)) return a; await new Promise((r) => { setTimeout(r, 0); }); }
    a.dispose(); return null;
  }
  dispose() { this.rough.canvas.width = 0; this.layers.clear(); }

  private *prepare({ parts, streets, a: { pts, rings, shapes, high, kinds } }: Plan): Generator<void> {
    for (const [part, [from, to]] of Object.entries(parts)) for (let s = from; s < to; s++) {
      let ring = s ? shapes[s - 1] : 0, i = ring ? rings[ring - 1] : 0;
      const k = s - parts.house[0], layer = part !== 'house' ? part : kinds[k] === KIND.memorial ? 'calm' : `house${HIGH.findIndex((h) => high[k] <= h)}`, key = WHOLE.has(part) ? '' : `${Math.floor(pts[2 * i] / 10 / CELL)},${Math.floor(pts[2 * i + 1] / 10 / CELL)}`;
      let l = this.layers.get(layer); if (!l) this.layers.set(layer, l = new Map());
      let p = l.get(key); if (!p) l.set(key, p = { path: new Path2D(), x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity });
      for (; ring < shapes[s]; ring++) {
        for (const first = i; i < rings[ring]; i++) {
          const x = pts[2 * i] / 10, z = pts[2 * i + 1] / 10;
          if (i === first) p.path.moveTo(x, z); else p.path.lineTo(x, z);
          p.x0 = Math.min(p.x0, x); p.x1 = Math.max(p.x1, x); p.z0 = Math.min(p.z0, z); p.z1 = Math.max(p.z1, z);
        }
        p.path.closePath();
      }
      yield;
    }
    for (const l of Object.values(streets).flat()) { this.lanes.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) this.lanes.lineTo(l[i], l[i + 1]); }
    yield* this.paint(this.rough, 1);
  }

  /** Paints what a sheet shows, with so many real pixels for one of CSS. */
  *paint({ canvas, x, z, zoom, w, h }: Sheet, ratio: number): Generator<void> {
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    const c = canvas.getContext('2d', { alpha: false })!, px = 1 / zoom, to: Box = { x0: x - w / 2 / zoom, z0: z - h / 2 / zoom, x1: x + w / 2 / zoom, z1: z + h / 2 / zoom }, { area } = this, k = Math.max(0.6, Math.min(1.5, 0.5 + zoom * 0.45));
    const patches = (layer: string) => [...(this.layers.get(layer)?.values() ?? [])].filter((p) => p.x0 < to.x1 && p.x1 > to.x0 && p.z0 < to.z1 && p.z1 > to.z0);
    const fill = function* (layer: string, style: string | CanvasPattern) { c.fillStyle = style; for (const p of patches(layer)) { c.fill(p.path); yield; } };
    const line = function* (layer: string, style: string, wide: number) { c.strokeStyle = style; c.lineWidth = wide * k * px; for (const p of patches(layer)) { c.stroke(p.path); yield; } };
    const texture = (t: HTMLCanvasElement) => { const p = c.createPattern(t, 'repeat')!; p.setTransform(new DOMMatrix().scale(px / ratio * Math.max(1, Math.round(ratio)))); return p; };
    const grid = (step: number, style: string) => { c.beginPath(); for (let v = Math.ceil(to.x0 / step) * step; v < to.x1; v += step) { c.moveTo(v, to.z0); c.lineTo(v, to.z1); } for (let v = Math.ceil(to.z0 / step) * step; v < to.z1; v += step) { c.moveTo(to.x0, v); c.lineTo(to.x1, v); } c.strokeStyle = style; c.lineWidth = px; c.stroke(); };
    c.setTransform(zoom * ratio, 0, 0, zoom * ratio, (w / 2 - x * zoom) * ratio, (h / 2 - z * zoom) * ratio); c.lineJoin = 'round';
    c.fillStyle = OUTSIDE; c.fillRect(to.x0, to.z0, to.x1 - to.x0, to.z1 - to.z0);
    grid(50, 'rgb(120 90 255 / 0.05)');
    c.save(); c.beginPath(); c.rect(area.x0, area.z0, area.x1 - area.x0, area.z1 - area.z0); c.clip();
    c.fillStyle = '#120b26'; c.fillRect(area.x0, area.z0, area.x1 - area.x0, area.z1 - area.z0);
    if (zoom > 0.7) grid(25, 'rgb(130 100 255 / 0.05)');
    grid(100, 'rgb(130 100 255 / 0.11)'); yield;
    yield* line('green', '#1c6a5a', 1.4); yield* fill('green', '#0b2427'); yield* fill('green', texture(this.leaves));
    yield* line('water', 'rgb(40 150 255 / 0.2)', 9); yield* line('water', '#2f9dff', 2.4); yield* fill('water', '#0a2f66'); yield* fill('water', texture(this.waves));
    yield* fill('walk', '#1f1840'); if (zoom > 1.6) yield* line('walk', 'rgb(140 120 230 / 0.22)', 0.8);
    yield* line('road', 'rgb(25 211 255 / 0.1)', 11); yield* line('road', 'rgb(25 211 255 / 0.2)', 6); yield* line('road', '#22cdf5', 2.5); yield* fill('road', '#1a1840');
    if (zoom > 1.1) { c.strokeStyle = 'rgb(120 225 255 / 0.3)'; c.lineWidth = 0.35; c.setLineDash([4, 5]); c.stroke(this.lanes); c.setLineDash([]); yield; }
    // the shadow of a house is as long as the house is high
    c.fillStyle = 'rgb(3 1 10 / 0.5)';
    for (const [i, h] of [3, 6, 10, 14, 22, 42].entries()) { c.save(); c.translate(h * 0.45, h * 0.45); for (const p of patches(`house${i}`)) { c.fill(p.path); yield; } c.restore(); }
    for (const i of ROOF.keys()) yield* line(`house${i}`, 'rgb(255 62 165 / 0.13)', 7);
    for (const i of ROOF.keys()) yield* line(`house${i}`, '#e23b9c', 2);
    for (const [i, roof] of ROOF.entries()) { yield* fill(`house${i}`, roof); if (zoom > 0.9) yield* line(`house${i}`, 'rgb(255 170 240 / 0.14)', 0.8); }
    // the memorial has neither neon nor glow; close by one sees its blocks
    yield* fill('calm', '#50525b'); if (zoom > 1.4) yield* line('calm', '#7b7d86', 0.8);
    c.restore();
    c.strokeStyle = 'rgb(255 62 165 / 0.5)'; c.lineWidth = 1.5 * px; c.strokeRect(area.x0, area.z0, area.x1 - area.x0, area.z1 - area.z0);
  }
}
