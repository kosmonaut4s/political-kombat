import { tr } from '@/i18n';
import { type BufferGeometry, MeshBasicMaterial, PlaneGeometry } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { BOARD, type BOARDS } from '../../city/places';
import { Shape } from './LandmarksShape';

type Board = (typeof BOARDS)[number];
/** At a memorial nothing shines: a dark stele with small plain letters. */
export const isQuiet = (b: Board): boolean => !!b.calm;
const { w: W, d: D, h: H } = BOARD, SCREEN = { w: W * 2 - 0.12, h: 1.36, y: 1.3 };

/** A slim stele with its front to +z, standing on y = 0. */
export function stele(quiet: boolean): BufferGeometry {
  const s = new Shape();
  s.as('roof').slab(W, D * 0.8, -0.5, H);
  if (quiet) return s.done();
  s.slab(W + 0.08, D + 0.1, -0.5, 0.07).slab(W + 0.02, D, H, H + 0.05);
  s.as('line', 0, 1, 1.5); for (const e of [-1, 1]) s.slab(0.012, 0.02, 0.1, H - 0.03, e * W, D * 0.45);
  return s.as('line', 0, 1, 1.2).slab(W - 0.06, 0.012, 0.42, 0.44, 0, D * 0.8).done();
}
export const screen = (): PlaneGeometry => new PlaneGeometry(SCREEN.w, SCREEN.h).translate(0, SCREEN.y, D * 0.8 + 0.006);

/** Writes `text` in lines that are not wider than `wide`; a word that is too long by itself is squeezed. Gives back where the next line would be. */
function lines(c: CanvasRenderingContext2D, text: string, x: number, y: number, wide: number, step: number): number {
  let line = '';
  for (const word of tr(text).split(' ')) { const next = line ? `${line} ${word}` : word; if (line && c.measureText(next).width > wide) { c.fillText(line, x, y, wide); y += step; line = word; } else line = next; }
  c.fillText(line, x, y, wide);
  return y + step;
}

/** What is on the screen. The picture belongs to `d` and goes with it. */
export function screenLook(d: Disposer, b: Board): MeshBasicMaterial {
  const quiet = isQuiet(b), map = canvasTexture(d, 384, Math.round((384 * SCREEN.h) / SCREEN.w), (c, w, h) => {
    c.fillStyle = quiet ? '#17181b' : '#04101c'; c.fillRect(0, 0, w, h); c.textBaseline = 'top';
    if (quiet) {
      c.fillStyle = '#e4e4e0'; c.font = '600 25px Arial, sans-serif'; const y = lines(c, b.title, 34, 60, w - 68, 33);
      c.fillStyle = '#c2c2be'; c.font = '20px Arial, sans-serif'; lines(c, b.text, 34, y + 24, w - 68, 30);
      return;
    }
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a3350'); g.addColorStop(0.45, '#071a30'); g.addColorStop(1, '#1b0b35'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(90,220,255,.13)'; c.lineWidth = 1; for (let i = 0; i < w; i += 24) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); } for (let i = 0; i < h; i += 24) { c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }
    c.fillStyle = '#39d8ff'; c.fillRect(0, 0, w, 50); c.fillStyle = '#04121e'; c.font = '700 21px Arial, sans-serif'; c.fillText(tr('STADTAUSKUNFT BERLIN'), 24, 15);
    c.shadowColor = '#24c8ff'; c.shadowBlur = 14; c.fillStyle = '#eafcff'; c.font = '700 44px Arial Narrow, Arial, sans-serif'; const y = lines(c, b.title, 24, 84, w - 48, 50);
    c.shadowBlur = 0; c.fillStyle = '#ff3fa4'; c.fillRect(24, y + 8, 84, 5);
    c.fillStyle = '#a8e4f5'; c.font = '29px Arial, sans-serif'; lines(c, b.text, 24, y + 40, w - 48, 41);
    c.fillStyle = 'rgba(120,220,255,.75)'; c.font = '17px Arial, sans-serif'; c.fillText(tr('Diese Auskunft ist vorläufig.'), 24, h - 66); c.fillText(tr('Einspruch: Zimmer 4.017, dienstags.'), 24, h - 42);
  });
  const m = d.add(new MeshBasicMaterial({ map })); m.color.setScalar(quiet ? 0.8 : 1.25);
  return m;
}
