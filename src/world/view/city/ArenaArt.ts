import type { CanvasTexture } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { ARENAS } from '../../city/arenas';
import type { Rgb } from './LifeShape';

const TAU = Math.PI * 2, WIDE = 1024, HIGH = 568, NAME = 200, SIDE = WIDE / 3;
type C = CanvasRenderingContext2D;
/** What the third board says, one for each arena. */
export const NOTICES: Readonly<Record<string, string>> = {
  plenum: 'Redezeit: null Sekunden', kolonnade: 'Fertigstellung: demnächst', sparpaket: 'Alles muss raus', aktenregen: 'Bitte hinten anstellen', schwebezeit: 'Entscheidung folgt',
  umspannwerk: 'Nicht anfassen', 'gleis-null': 'Heute pünktlich', rampenlicht: 'Kein Applaus vor Schluss', gegenwind: 'Antrag weggeweht', ladepark: 'Noch 3 %',
};
const css = (c: Rgb, k = 1) => `rgb(${c.map((v) => Math.round(Math.min(1, v * k + (k > 1 ? 0.15 : 0)) * 255)).join(' ')})`;
const line = (c: C, ...p: number[]) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
const shape = (c: C, ...p: number[]) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); };
const disc = (c: C, x: number, y: number, r: number, a = 0, b = TAU) => { c.beginPath(); c.arc(x, y, r, a, b); };

/** What each arena is about, in a square of 200, drawn with the first colour as line and the second as filling. */
const PICTURES: Readonly<Record<string, (c: C) => void>> = {
  // the bell of the chair
  plenum(c) { c.beginPath(); c.moveTo(45, 140); c.bezierCurveTo(70, 120, 55, 60, 100, 55); c.bezierCurveTo(145, 60, 130, 120, 155, 140); c.closePath(); c.fill(); c.stroke(); disc(c, 100, 152, 11); c.fill(); c.stroke(); line(c, 100, 55, 100, 28); disc(c, 100, 24, 8); c.stroke(); for (const s of [-1, 1]) for (const r of [66, 82]) { disc(c, 100, 95, r, s < 0 ? 2.75 : -0.4, s < 0 ? 3.55 : 0.4); c.stroke(); } },
  // a column with a plus
  kolonnade(c) { c.fillRect(38, 150, 90, 16); c.strokeRect(38, 150, 90, 16); c.fillRect(38, 40, 90, 16); c.strokeRect(38, 40, 90, 16); for (const x of [52, 74, 96]) c.strokeRect(x, 58, 16, 90); c.lineWidth = 12; line(c, 156, 62, 156, 110); line(c, 132, 86, 180, 86); },
  // scissors and what is left of a coin
  sparpaket(c) { disc(c, 130, 100, 46, 0.5, 5.8); c.lineTo(130, 100); c.closePath(); c.fill(); c.stroke(); c.font = '800 46px sans-serif'; c.save(); c.fillStyle = '#1a0606'; c.fillText('€', 116, 118); c.restore(); line(c, 24, 60, 118, 120); line(c, 24, 140, 118, 80); disc(c, 30, 46, 15); c.stroke(); disc(c, 30, 154, 15); c.stroke(); },
  // folders that fall on somebody
  aktenregen(c) { for (const [x, y, a] of [[60, 34, -0.3], [128, 52, 0.25], [86, 84, 0.1]]) { c.save(); c.translate(x, y); c.rotate(a); c.fillRect(-34, -16, 68, 34); c.strokeRect(-34, -16, 68, 34); c.fillRect(-34, -25, 28, 10); c.strokeRect(-34, -25, 28, 10); c.restore(); } disc(c, 92, 132, 12); c.stroke(); line(c, 92, 146, 92, 172); line(c, 60, 128, 92, 154, 124, 128); line(c, 74, 192, 92, 172, 110, 192); },
  // a planet with a chair on its ring
  schwebezeit(c) { disc(c, 100, 108, 38); c.fill(); c.stroke(); c.beginPath(); c.ellipse(100, 108, 78, 22, -0.3, 0, TAU); c.stroke(); line(c, 118, 26, 118, 62, 150, 62, 150, 80); line(c, 118, 62, 118, 80); for (const [x, y] of [[36, 40], [170, 130], [58, 170], [30, 120]]) { line(c, x - 7, y, x + 7, y); line(c, x, y - 7, x, y + 7); } },
  // high voltage
  umspannwerk(c) { c.lineJoin = 'round'; c.beginPath(); c.moveTo(100, 22); c.lineTo(184, 170); c.lineTo(16, 170); c.closePath(); c.stroke(); shape(c, 112, 60, 74, 118, 98, 118, 84, 158, 128, 102, 104, 102); },
  // the clock of a station
  'gleis-null'(c) { disc(c, 100, 100, 74); c.fill(); c.stroke(); c.save(); c.strokeStyle = '#10131c'; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; c.lineWidth = i % 3 ? 4 : 9; line(c, 100 + Math.sin(a) * 54, 100 - Math.cos(a) * 54, 100 + Math.sin(a) * 66, 100 - Math.cos(a) * 66); } c.lineWidth = 9; line(c, 100, 100, 100, 52); line(c, 100, 100, 70, 84); c.strokeStyle = '#e01020'; c.lineWidth = 5; line(c, 88, 120, 126, 54); c.restore(); },
  // the two masks
  rampenlicht(c) { for (const [x, y, s] of [[70, 78, 1], [130, 122, -1]]) { c.save(); c.translate(x, y); c.beginPath(); c.moveTo(-44, -38); c.quadraticCurveTo(0, -52, 44, -38); c.quadraticCurveTo(46, 30, 0, 52); c.quadraticCurveTo(-46, 30, -44, -38); c.fill(); c.stroke(); c.fillStyle = '#17060a'; for (const e of [-18, 18]) { c.beginPath(); c.ellipse(e, -12, 10, 5, 0, 0, TAU); c.fill(); } disc(c, 0, s > 0 ? 8 : 34, 20, s > 0 ? 0.2 : Math.PI + 0.3, s > 0 ? Math.PI - 0.2 : TAU - 0.3); c.strokeStyle = '#17060a'; c.stroke(); c.restore(); } },
  // a wind turbine
  gegenwind(c) { shape(c, 96, 84, 104, 84, 110, 186, 90, 186); for (let i = 0; i < 3; i++) { c.save(); c.translate(100, 80); c.rotate(0.35 + (i / 3) * TAU); c.beginPath(); c.moveTo(-3, 0); c.quadraticCurveTo(16, -26, 2, -70); c.quadraticCurveTo(-4, -30, -3, 0); c.fill(); c.stroke(); c.restore(); } disc(c, 100, 80, 8); c.fill(); c.stroke(); for (const y of [118, 138, 158]) { c.beginPath(); c.moveTo(14, y); c.bezierCurveTo(34, y - 14, 50, y + 14, 76, y); c.stroke(); } },
  // a battery with a plug
  ladepark(c) { c.strokeRect(50, 48, 76, 124); c.fillRect(74, 32, 28, 14); c.strokeRect(74, 32, 28, 14); for (let i = 0; i < 3; i++) c.fillRect(60, 138 - i * 30, 56, 22); shape(c, 156, 40, 134, 92, 150, 92, 140, 136, 176, 78, 158, 78, 170, 40); },
};
function fit(c: C, text: string, wide: number, most: number, font: string) { let s = most; do c.font = `${font.replace('#', String(s))}`; while (c.measureText(text).width > wide && (s -= 2) > 14); return s; }
/** Short lines in the middle of a square. */
function lines(c: C, text: string, size: number, x: number, y: number, wide: number) {
  c.font = `800 ${size}px 'Barlow Condensed', 'Arial Narrow', sans-serif`; const all: string[] = [];
  for (const w of text.split(' ')) { const last = all.at(-1); if (last !== undefined && c.measureText(`${last} ${w}`).width < wide) all[all.length - 1] = `${last} ${w}`; else all.push(w); }
  all.forEach((l, i) => c.fillText(l, x, y + (i - (all.length - 1) / 2) * size * 1.02, wide));
}

/** Everything one can read in an arena on one sheet: above the name, below it what it is about, the rule and the notice. */
export function arenaArt(d: Disposer, i: number, [a, b]: readonly [Rgb, Rgb]): CanvasTexture {
  const { id, title, ruleName } = ARENAS[i];
  return canvasTexture(d, WIDE, HIGH, (c) => {
    c.fillStyle = '#05060b'; c.fillRect(0, 0, WIDE, HIGH); c.textAlign = 'center'; c.textBaseline = 'middle';
    const name = tr(title).toUpperCase(); c.save(); c.shadowColor = css(a); c.shadowBlur = 34; c.fillStyle = css(a, 1.5); fit(c, name, WIDE - 90, 150, "800 #px 'Barlow Condensed', 'Arial Narrow', sans-serif"); for (let k = 0; k < 2; k++) c.fillText(name, WIDE / 2, NAME / 2 + 6); c.shadowBlur = 0; c.fillStyle = '#ffffff'; c.globalAlpha = 0.55; c.fillText(name, WIDE / 2, NAME / 2 + 6); c.restore();
    const top = HIGH - HIGH * 0.62, tall = HIGH * 0.62;
    for (const k of [0, 1, 2]) {
      const x = k * SIDE, hue = k === 1 ? b : a, g = c.createLinearGradient(0, top, 0, HIGH); g.addColorStop(0, css(hue, 0.3)); g.addColorStop(1, css(hue, 0.07)); c.fillStyle = g; c.fillRect(x, top, SIDE, tall); c.strokeStyle = css(hue); c.lineWidth = 8; c.strokeRect(x + 10, top + 10, SIDE - 20, tall - 20);
    }
    c.save(); c.translate(34, top + 40); c.scale((SIDE - 68) / 200, (tall - 80) / 200); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.lineWidth = 7; c.lineCap = 'round'; c.strokeStyle = '#ffffff'; c.fillStyle = css(a); c.shadowColor = css(a); c.shadowBlur = 14; PICTURES[id](c); c.restore();
    c.fillStyle = '#ffffff'; c.font = "800 34px 'Barlow Condensed', 'Arial Narrow', sans-serif"; c.fillText('ARENA', SIDE * 1.5, top + 58); c.fillStyle = css(b, 1.3); lines(c, tr(ruleName).toUpperCase(), 62, SIDE * 1.5, top + tall / 2 + 18, SIDE - 50);
    c.fillStyle = '#fff3d6'; lines(c, tr(NOTICES[id]).toUpperCase(), 58, SIDE * 2.5, top + tall / 2, SIDE - 56);
  });
}
