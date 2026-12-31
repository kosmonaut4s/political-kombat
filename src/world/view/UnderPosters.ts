import { CanvasTexture, SRGBColorSpace } from 'three';
import { tr } from '@/i18n';

/** Points: four posters in a row, three rows, and below them two rows of words, four in each. tools/under/platform.py counts them the same way. */
const W = 2048, H = 1280, WIDE = W / 4, HIGH = 1024 / 3, WORD = 128;
export const POSTERS = 12;
/** Where the poster `k` lies in the picture: left, right, lower and upper edge. */
export const posterAt = (k: number): readonly [number, number, number, number] => [(k % 4) / 4 + 0.001, ((k % 4) + 1) / 4 - 0.001, 0.2 + ((2 - Math.floor(k / 4)) * 0.8) / 3 + 0.001, 0.2 + ((3 - Math.floor(k / 4)) * 0.8) / 3 - 0.001];

type Paint = (g: CanvasRenderingContext2D, colour: string, w: number, h: number) => void;
const rays: Paint = (g, c, w, h) => { g.fillStyle = c; for (let i = 0; i < 18; i += 2) { g.beginPath(); g.moveTo(w * 0.72, h * 0.52); for (const e of [i, i + 1]) g.lineTo(w * 0.72 + Math.cos((e * Math.PI) / 9) * w, h * 0.52 + Math.sin((e * Math.PI) / 9) * w); g.fill(); } };
const rings: Paint = (g, c, w, h) => { g.strokeStyle = c; for (let r = 24; r < w; r += 34) { g.lineWidth = 5 + r * 0.02; g.beginPath(); g.arc(w * 0.76, h * 0.5, r, 0, 7); g.stroke(); } };
const bars: Paint = (g, c, w, h) => { g.fillStyle = c; for (let x = -h; x < w; x += 62) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.lineTo(x + h + 26, 0); g.lineTo(x + 26, h); g.fill(); } };
const waves: Paint = (g, c, w, h) => { g.strokeStyle = c; g.lineWidth = 7; for (let y = 20; y < h + 40; y += 30) { g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * 0.026 + y * 0.05) * 13); g.stroke(); } };
const dots: Paint = (g, c, w, h) => { g.fillStyle = c; for (let y = 0; y < h + 20; y += 22) for (let x = (y / 22) % 2 ? 11 : 0; x < w; x += 22) { g.beginPath(); g.arc(x, y, 1 + (9 * x) / w, 0, 7); g.fill(); } };
const net: Paint = (g, c, w, h) => { g.strokeStyle = c; g.lineWidth = 2.5; for (let i = -9; i <= 9; i++) { g.beginPath(); g.moveTo(w / 2 + i * 14, h * 0.4); g.lineTo(w / 2 + i * 120, h); g.stroke(); } for (let y = 0; y < 9; y++) { const v = h * 0.4 + h * 0.6 * (y / 8) ** 2; g.beginPath(); g.moveTo(0, v); g.lineTo(w, v); g.stroke(); } };

/** Drawings around a middle of 0, about 100 high. */
const DRAWN = {
  shut: 'M-34-46h68v92h-68zM-26-38v76h52v-76zM12-4a5 5 0 1 0 .1 0zM-52 50h104v7h-104z',
  queue: 'M-44-14a11 11 0 1 0 .1 0zM-56 12h24v38h-24zM-10-26a11 11 0 1 0 .1 0zM-22 0h24v50h-24zM26-38a11 11 0 1 0 .1 0zM14-12h24v62h-24z',
  fax: 'M-30-50h60v34h-60zM-50-12h100v46h-100zM-40-2h28v24h-28zM0 0h9v7h-9zM15 0h9v7h-9zM30 0h9v7h-9zM0 13h9v7h-9zM15 13h9v7h-9zM30 13h9v7h-9zM-34 38h68v12h-68z',
  paper: 'M-34-50h48l20 20v80h-68zM14-50v20h20zM-22-14h44v7h-44zM-22 2h44v7h-44zM-22 18h28v7h-28z',
  arrow: 'M-52 30l34-36 20 18 32-38-14-12h34v34l-12-11-40 48-20-18-26 27z',
  hole: 'M-54 10a54 26 0 1 0 108 0a54 26 0 1 0-108 0zM-40 12a40 17 0 1 1 80 0a40 14 0 1 1-80 0zM-6-52h12v30h14l-20 24-20-24h14z',
  house: 'M0-50l54 46h-14v54h-26v-32h-28v32h-26v-54h-14z',
  boat: 'M-54 12h108l-18 30h-72zM-4-48h8v56h-8zM10-44l36 46h-36zM-10-32v34h-28zM-60 48h120v7h-120z',
  coin: 'M0-50a50 50 0 1 0 .1 0zM0-38a38 38 0 1 1-.1 0zM-7-24h14v17h17v14h-17v17h-14v-17h-17v-14h17z',
  clock: 'M0-50a50 50 0 1 0 .1 0zM0-39a39 39 0 1 1-.1 0zM-5-28h10v26l18 13-6 8-22-16z',
  bottle: 'M-10-54h20v26q18 8 18 30v52h-56v-52q0-22 18-30zM-18 8v26h36v-26z',
  bulb: 'M0-54a36 36 0 0 1 20 65v13h-40v-13a36 36 0 0 1 20-65zM-17 29h34v8h-34zM-12 42h24v8h-24z',
} as const;
/** Large words, small words, what is drawn, the ground, and three colours: from, to, and that of the drawing. */
const ALL: readonly (readonly [string, string, keyof typeof DRAWN, Paint, string, string, string])[] = [
  ['WEGEN ERÖFFNUNG|GESCHLOSSEN', 'Wir danken für Ihr Verständnis seit 2006', 'shut', bars, '#3a0b3f', '#d6246e', '#ffd34d'],
  ['SCHLANGESTEHEN|JETZT ALS ABO', 'Der erste Monat dauert drei', 'queue', dots, '#042a4b', '#0aa6c9', '#ffffff'],
  ['DAS NEUE FAX|KANN JETZT FARBE', 'Verwaltung, wie wir sie kennen', 'fax', net, '#1b0f4d', '#6b35e8', '#58ffd2'],
  ['FORMULAR 7B SUCHT|FORMULAR 7A', 'Zwecks gemeinsamer Ablage', 'paper', waves, '#5b0a22', '#f0573b', '#fff3d6'],
  ['DER AUFSCHWUNG|HAT VERSPÄTUNG', 'Bitte nicht drängeln', 'arrow', rays, '#083a2c', '#12b574', '#f6ff7a'],
  ['HAUSHALTSLOCH|MIT AUSSICHT', 'Besichtigung täglich, Boden folgt', 'hole', rings, '#0b1238', '#2c56e0', '#ffb02e'],
  ['MIETFREI|WOHNEN', 'Ab 2087. Jetzt schon anstellen', 'house', rays, '#43210a', '#f08a1c', '#fff7e0'],
  ['ZURÜCKRUDERN|FÜR ANFÄNGER', 'Volkshochschule, immer nach der Wahl', 'boat', waves, '#03324a', '#17a7d8', '#ffffff'],
  ['SPAREN|KOSTET EXTRA', 'Fragen Sie Ihren Haushaltsausschuss', 'coin', bars, '#26300a', '#9fbf16', '#1a1f04'],
  ['MUSEUM DER|VERSPÄTUNG', 'Eröffnung: später', 'clock', rings, '#34083f', '#b02ee0', '#7df3ff'],
  ['KLARTEXT', 'Die Limo ohne jede Aussage', 'bottle', dots, '#0c3b16', '#38c64c', '#eaffd0'],
  ['LICHT AN,|BERLIN!', 'Jede Reparatur zählt', 'bulb', rays, '#101a4a', '#3a3fd0', '#ffe45c'],
];
/** The words on the machines and the kiosk: what they say, how many times as wide as high they are there, their ground and their colour. */
const WORDS: readonly (readonly [string, number, string, string])[] = [
  ['KAFFEE', 3.2, '#2a1206', '#ffcf8a'], ['ZEITUNG', 3.2, '#07203a', '#a9e4ff'], ['DURST?', 5.9, '#04203f', '#5fe3ff'], ['HUNGER?', 5.9, '#3d0a2b', '#ff8ad0'],
  ['SPÄTI UNTEN', 7.3, '#2b0838', '#ffe26a'], ['WÄHLEN|1 – 30', 1.25, '#02180f', '#4dffb0'], ['KAFFEE · LIMO · BREZEL|ALLES 10 CREDITS', 2.6, '#120b1e', '#ffd9a0'], ['KEIN RÜCKGELD|NUR MUSIK', 2.55, '#1c0b04', '#ffce6b'],
];
const FONT = '"Barlow Condensed", "Arial Narrow", "Roboto Condensed", Arial, sans-serif';
/** Lines of text one below the other, each as large as fits. */
function lines(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, most = h, tight = 0.96) {
  const all = text.split('|'), row = h / all.length; g.textBaseline = 'middle'; g.textAlign = 'left';
  all.forEach((l, i) => { g.font = `800 100px ${FONT}`; const size = Math.min(most, row * tight, (w / g.measureText(l).width) * 100); g.font = `800 ${size}px ${FONT}`; g.fillText(l, x, y + row * (i + 0.5)); });
}
function paint(): CanvasTexture {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  ALL.forEach(([big, small, drawn, ground, from, to, own], k) => {
    g.save(); g.translate((k % 4) * WIDE, Math.floor(k / 4) * HIGH); g.beginPath(); g.rect(0, 0, WIDE, HIGH); g.clip(); const f = g.createLinearGradient(0, HIGH, WIDE, 0); f.addColorStop(0, from); f.addColorStop(1, to); g.fillStyle = f; g.fillRect(0, 0, WIDE, HIGH);
    g.globalAlpha = 0.2; ground(g, own, WIDE, HIGH); g.globalAlpha = 1; g.save(); g.translate(WIDE * 0.79, HIGH * 0.63); g.scale(1.65, 1.65); g.fillStyle = own; g.shadowColor = own; g.shadowBlur = 22; g.fill(new Path2D(DRAWN[drawn]), 'evenodd'); g.restore();
    g.fillStyle = '#fff'; g.shadowColor = 'rgb(0 0 0 / 0.55)'; g.shadowBlur = 10; lines(g, tr(big), 24, 18, WIDE - 48, HIGH * 0.52, 92); g.shadowBlur = 0; g.fillStyle = own; g.fillRect(24, HIGH * 0.62, 64, 6); g.fillStyle = '#fff';
    // the small words in as many lines as they need beside the drawing
    const words = tr(small).split(' '), rows = ['']; g.font = `600 30px ${FONT}`; for (const w of words) { const next = `${rows[rows.length - 1]} ${w}`.trim(); if (g.measureText(next).width > WIDE * 0.52) rows.push(w); else rows[rows.length - 1] = next; } g.textBaseline = 'middle'; rows.forEach((r, i) => g.fillText(r, 24, HIGH * 0.72 + i * 31)); g.restore();
  });
  WORDS.forEach(([text, shape, ground, own], k) => {
    // drawn as wide as it is on the wall, and pressed into its place
    const w = WORD * shape; g.save(); g.translate((k % 4) * WIDE, 1024 + Math.floor(k / 4) * WORD); g.beginPath(); g.rect(0, 0, WIDE, WORD); g.clip(); g.scale(WIDE / w, 1); g.fillStyle = ground; g.fillRect(0, 0, w, WORD); g.fillStyle = own; g.shadowColor = own; g.shadowBlur = 12;
    const all = tr(text).split('|'), row = (WORD - 16) / all.length; g.textAlign = 'center'; g.textBaseline = 'middle'; all.forEach((l, i) => { g.font = `800 100px ${FONT}`; const size = Math.min(row * 0.98, ((w - 24) / Math.max(1, g.measureText(l).width)) * 100); g.font = `800 ${size}px ${FONT}`; g.fillText(l, w / 2, 8 + row * (i + 0.53)); }); g.restore();
  });
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}
let made: CanvasTexture | null = null, word = '';
/** all that is written there, for the test of the translation */
export const WRITTEN: readonly string[] = [...ALL.flatMap(([big, small]) => [big, small]), ...WORDS.map(([text]) => text).filter(Boolean)];
/** What hangs on the walls of the stations and is written on what stands there. There is one picture for all of them, and it stays until somebody chooses the other language. */
export const posters = (): CanvasTexture => { const now = tr(ALL[1][0]); if (made && now !== word) { made.dispose(); made = null; } word = now; return (made ??= paint()); };
