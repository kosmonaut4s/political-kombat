import { CanvasTexture, SRGBColorSpace } from 'three';
import { LINES, STATIONS } from '../under/net';
import { SIGN } from './UnderShape';

/** All names, white on dark, with a bar in the colour of each line that stops there. */
function names(): CanvasTexture {
  const c = document.createElement('canvas'), W = 2048, H = 1024; c.width = W; c.height = H; const g = c.getContext('2d')!, h = H / SIGN.rows; g.fillStyle = '#0a1230'; g.fillRect(0, 0, W, H); g.textBaseline = 'middle'; g.textAlign = 'center';
  STATIONS.forEach(({ id, name }, i) => {
    const x = i >= SIGN.rows ? W / 2 : 0, y = (i % SIGN.rows) * h, lines = LINES.filter((l) => (l.stops as readonly string[]).includes(id));
    lines.forEach(({ colour, id: line }, k) => { g.fillStyle = colour; g.fillRect(x + 18 + k * 112, y + h * 0.2, 100, h * 0.6); g.fillStyle = '#fff'; g.font = `800 ${h * 0.42}px system-ui, sans-serif`; g.fillText(line, x + 68 + k * 112, y + h * 0.52); });
    const from = x + 30 + lines.length * 112, room = x + W / 2 - 24 - from; g.fillStyle = '#fff'; g.font = `700 ${h * 0.56}px system-ui, sans-serif`; g.fillText(name, from + room / 2, y + h * 0.53, room);
    g.fillStyle = lines[0].colour; g.fillRect(x, y + h - 5, W / 2, 5);
  });
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}
let made: CanvasTexture | null = null;
/** The picture with all names. There is one for the stations and the entrances in the street, and it stays. */
export const signs = (): CanvasTexture => (made ??= names());
