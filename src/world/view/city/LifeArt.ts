import { tr } from '@/i18n';
import type { CanvasTexture } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import type { Stall } from '../../city/stalls';

/** What is written and drawn on a stall: its neon, the line below it, the menu on the wall and the board on the pavement. `tube` are the colours of the neon. */
interface Trade { name: string; line: string; tube: readonly [string, string]; icon: readonly string[]; menu: readonly (readonly [string, string])[]; board: readonly (readonly [text: string, high: number])[] }
export const TRADES: Record<Stall['kind'], Trade> = {
  wurst: {
    name: 'CURRYWURST', line: 'OHNE GEGENFINANZIERUNG', tube: ['#ff2440', '#ffb020'], icon: ['M3 9c0 9 10 13 17 8 3-2 1-6-2-5-5 2-9 0-9-5C9 3 3 4 3 9z', 'M7 13l2-2 M11 16l1-3 M16 17l-1-3', 'M14 9l7-7 M17 9l5-5 M13 6l5-5'],
    menu: [['MIT DARM', '3,90'], ['OHNE PLAN', '3,90'], ['SCHARF FORMULIERT', '4,20'], ['POMMES', '2,80']], board: [['HEUTE:', 40], ['WURST', 86], ['MORGEN:', 40], ['ARBEITSKREIS', 52], ['WURST', 52]],
  },
  doener: {
    name: 'DÖNER', line: 'MIT ALLES, OHNE KOALITION', tube: ['#ff7a12', '#37ff8a'], icon: ['M5 4h14l-2 4 1 3-3 7h-6l-3-7 1-3z', 'M7 8h10 M7 11.500h10 M8 15h8', 'M12 1v3 M12 18v5 M8 23h8'],
    menu: [['MIT ALLES', '7,50'], ['MIT VORBEHALT', '7,50'], ['ZWIEBELN', 'vertagt'], ['PREISBREMSE', '+2,00']], board: [['SCHARF?', 78], ['WIRD GEPRÜFT.', 48], ['ANTWORT IN', 38], ['6–8', 86], ['WOCHEN', 48]],
  },
  kaffee: {
    name: 'KAFFEE', line: 'SCHWARZ WIE DIE NULL', tube: ['#ffc46a', '#23d8ff'], icon: ['M4 10h13v5c0 4-2 6-6.500 6S4 19 4 15z', 'M17 12h4v5h-4.500', 'M8 7c-1.500-2 1.500-3 0-5.500 M13 7c-1.500-2 1.500-3 0-5.500'],
    menu: [['FILTER', '2,50'], ['KLEINE ANFRAGE', '1,90'], ['GROSSE ANFRAGE', '3,90'], ['AUSSITZEN', 'gratis']], board: [['WARTEZEIT:', 44], ['1 KAFFEE', 72], ['ODER', 36], ['1 LEGIS-', 66], ['LATUR', 66]],
  },
};
export const ORDER = ['wurst', 'doener', 'kaffee'] as const satisfies readonly Stall['kind'][];
/** What is written on the little robots. */
const PARCEL = ['BIN GLEICH DA', 'seit Montag'] as const;

/** The picture is 2048 by 1024: on the left three names, three lines and the robots, on the right three menus and three boards. In parts of the picture: from the left, from below, wide, high; the next kind lies lower, a board to the right. */
export const CELLS = { name: [0, 1 - 200 / 1024, 0.5, 200 / 1024], line: [0, 1 - 680 / 1024, 0.5, 80 / 1024], parcel: [0, 0, 0.25, 164 / 1024], menu: [0.5, 1 - 170 / 1024, 0.5, 170 / 1024], board: [0.5, 0, 1 / 6, 0.5] } as const;
const NARROW = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';

export function drawTrades(d: Disposer, size: number): CanvasTexture {
  return canvasTexture(d, size, size / 2, (c, w) => {
    c.scale(w / 2048, w / 2048); c.fillStyle = '#020205'; c.fillRect(0, 0, 2048, 1024); c.textBaseline = 'middle'; c.lineJoin = c.lineCap = 'round';
    /** Puts a text into the middle of a place, never wider than `most`. */
    const write = (text: string, x: number, y: number, most: number, draw: 'fillText' | 'strokeText' = 'fillText') => { text = tr(text); const k = Math.min(1, most / c.measureText(text).width); c.save(); c.translate(x, y); c.scale(k, 1); c.textAlign = 'center'; c[draw](text, 0, 0); c.restore(); };
    /** A tube: a wide glow, the coloured glass and the bright gas in it. */
    const tube = (color: string, wide: number, draw: () => void) => { for (const [k, ink, blur] of [[1.5, color, 26], [1, color, 10], [0.36, '#fff3e6', 0]] as const) { c.lineWidth = wide * k; c.strokeStyle = ink; c.shadowColor = color; c.shadowBlur = (blur * w) / 2048; draw(); } c.shadowBlur = 0; };
    ORDER.forEach((kind, i) => {
      const { name, line, tube: [one, two], icon, menu, board } = TRADES[kind];
      // the neon: a picture and the name in a frame
      c.save(); c.translate(0, i * 200); c.beginPath(); c.rect(0, 0, 1024, 200); c.clip();
      const g = c.createLinearGradient(0, 0, 0, 200); g.addColorStop(0, '#0b0712'); g.addColorStop(1, '#170a10'); c.fillStyle = g; c.fillRect(0, 0, 1024, 200);
      tube(two, 6, () => { c.beginPath(); c.roundRect(14, 14, 996, 172, 34); c.stroke(); });
      icon.forEach((path, k) => { const p = new Path2D(path); tube(k === 1 ? two : k ? '#ff9a3c' : one, 1.5, () => { c.save(); c.translate(48, 28); c.scale(6, 6); c.stroke(p); c.restore(); }); });
      c.font = `800 150px ${NARROW}`; c.letterSpacing = '10px'; c.fillStyle = one; c.globalAlpha = 0.28; write(name, 610, 106, 740); c.globalAlpha = 1; tube(one, 7, () => write(name, 610, 106, 740, 'strokeText')); c.letterSpacing = '0px'; c.restore();
      // the line below it, in lamps
      c.save(); c.translate(0, 600 + i * 80); c.fillStyle = '#0a0503'; c.fillRect(0, 0, 1024, 80); c.font = `700 62px ${NARROW}`; c.letterSpacing = '5px'; c.fillStyle = '#ffb648'; c.shadowColor = '#ff7a10'; c.shadowBlur = (9 * w) / 2048; write(line, 512, 44, 980); c.shadowBlur = 0; c.letterSpacing = '0px'; c.restore();
      // the menu: four dark panes with light written on them
      c.save(); c.translate(1024, i * 170); c.fillStyle = '#04050a'; c.fillRect(0, 0, 1024, 170);
      menu.forEach(([what, price], k) => { const x = k * 256; c.fillStyle = k % 2 ? '#0b1020' : '#0d0a1a'; c.fillRect(x + 6, 8, 244, 154); c.fillStyle = one; c.fillRect(x + 6, 8, 244, 44); c.fillStyle = '#fff8ea'; c.font = `700 34px ${NARROW}`; write(what, x + 128, 32, 226); c.fillStyle = two; c.font = `800 86px ${NARROW}`; write(price, x + 128, 110, 220); });
      c.restore();
      // the board: a panel of light in a frame of iron
      c.save(); c.translate(1024 + (i * 1024) / 3, 512); c.beginPath(); c.rect(0, 0, 1024 / 3, 512); c.clip(); c.fillStyle = '#14161c'; c.fillRect(0, 0, 342, 512); c.fillStyle = '#05070d'; c.fillRect(16, 16, 309, 480);
      let y = 62; const all = board.reduce((s, [, high]) => s + high, 0), gap = (400 - all) / (board.length - 1);
      board.forEach(([text, high], k) => { y += high / 2; c.font = `700 ${high * 1.16}px ${NARROW}`; c.fillStyle = k % 2 ? two : '#f4f1e6'; write(text, 170, y, 280); y += high / 2 + gap; });
      c.globalAlpha = 0.05; c.fillStyle = '#fff'; for (let k = 0; k < 90; k++) c.fillRect((k * 79) % 300 + 18, (k * 131) % 470 + 18, 26, 2); c.restore();
    });
    c.save(); c.translate(0, 860); c.fillStyle = '#eef2f6'; c.fillRect(0, 0, 512, 164); c.fillStyle = '#ff5a1e'; c.fillRect(0, 118, 512, 46); c.fillStyle = '#10131c'; c.font = `800 92px ${NARROW}`; write(PARCEL[0], 256, 64, 470); c.fillStyle = '#fff'; c.font = `700 40px ${NARROW}`; write(PARCEL[1], 256, 143, 470); c.restore();
  });
}
