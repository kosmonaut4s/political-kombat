import { getCharacter } from '@/game/characters/roster';
import { portraitUrl } from '@/services/media';

/** Pixels of a face with its ring, half of it, and the width of the ring. */
const SIDE = 96, HALF = SIDE / 2, RING = 8;
const made = new Map<string, HTMLCanvasElement>();

/** Middle of a head: the portraits stand on nothing, so the uppermost part of what can be seen is the head, wherever it is. */
function head(img: ImageBitmap): { x: number; y: number; r: number } {
  const w = 80, h = Math.round((w * img.height) / img.width), c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
  c.drawImage(img, 0, 0, w, h);
  const { data } = c.getImageData(0, 0, w, h), top = data.findIndex((v, i) => i % 4 === 3 && v > 128) >> 2, from = Math.max(0, Math.floor(top / w)), k = img.width / w;
  let sum = 0, n = 0;
  for (let y = from; y < Math.min(h, from + 9); y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 128) { sum += x; n++; }
  return { x: (n ? sum / n : w / 2) * k, y: (from + 13.5) * k, r: 16 * k };
}

/** The face of an opponent in a red ring, for both maps; whoever is beaten is dark, with a green ring and a tick. Until the portrait is there, and where it does not come, it is a point in the colour of the fighter. */
export function face(id: string, beaten = false): HTMLCanvasElement {
  const key = beaten ? `${id} beaten` : id, old = made.get(key);
  if (old) return old;
  const el = document.createElement('canvas'), c = el.getContext('2d')!;
  el.width = el.height = SIDE; made.set(key, el);
  const paint = (inside?: () => void) => {
    c.save(); c.beginPath(); c.arc(HALF, HALF, HALF - RING / 2, 0, Math.PI * 2); c.fillStyle = getCharacter(id).accent; c.fill(); c.clip(); inside?.();
    if (beaten) { c.fillStyle = 'rgb(11 7 24 / 0.62)'; c.fillRect(0, 0, SIDE, SIDE); }
    c.restore();
    c.lineWidth = RING; c.strokeStyle = beaten ? '#3ddc84' : '#ff3b30'; c.beginPath(); c.arc(HALF, HALF, HALF - RING / 2, 0, Math.PI * 2); c.stroke();
    // not everybody can tell red from green
    if (beaten) { c.lineWidth = 11; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(29, 50); c.lineTo(43, 64); c.lineTo(68, 35); c.stroke(); }
  };
  paint();
  // unpacked beside the pictures: on a map there are fifteen of them at once
  void fetch(portraitUrl(id)).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((img) => { const { x, y, r } = head(img); paint(() => c.drawImage(img, x - r, y - r, 2 * r, 2 * r, 0, 0, SIDE, SIDE)); img.close(); }, () => undefined);
  return el;
}
