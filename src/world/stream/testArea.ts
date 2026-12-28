import { CELLS, CHUNK, type Chunk, type Solid, type Thing } from '../core/chunk';

/**
 * An invented place to try the engine on. It is not Berlin: hills, walls, steps, a gate and narrow alleys, three by three chunks. Everything about
 * it is calculated, there is no file.
 */
export const TEST_START = { x: 125, z: 150, heading: Math.PI };
const EDGE = 1;

const ease = (v: number) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };
/** Flat where things stand, hills around it, and in the east one that is too steep to climb. */
export function testHeight(x: number, z: number): number {
  const away = ease((Math.hypot(x - CHUNK / 2, z - CHUNK / 2) - 95) / 60);
  return away * (3 + 3 * Math.sin(x / 31) * Math.cos(z / 37)) + 22 * ease((x - 330) / 14) * ease((90 - Math.abs(z - 125)) / 30);
}

const box = (x: number, z: number, w: number, d: number, top: number, base = 0, kind = 0): Solid => ({ ring: [x - w / 2, z - d / 2, x + w / 2, z - d / 2, x + w / 2, z + d / 2, x - w / 2, z + d / 2], base, top, kind });
/** Where houses stand on a hill they reach down to its lowest place. */
const DEEP = -8;

function middle(): { solids: Solid[]; things: Thing[] } {
  const solids: Solid[] = [
    // a gate: four pillars and a beam to walk below
    ...[-6, -2, 2, 6].map((x) => box(125 + x, 100, 1.2, 4, 6, 0, 1)), box(125, 100, 14.4, 4.4, 8, 6, 1),
    // stairs up to a platform with a wall at its back
    ...Array.from({ length: 6 }, (_, i) => box(160, 120 - i * 0.6, 5, 0.6, 0.3 * (i + 1), 0, 2)), box(160, 112.7, 5, 8, 1.8, 0, 2), box(160, 108.4, 5, 0.6, 4.4, 0, 1),
    // boxes to jump on, each a little higher
    box(100, 130, 2, 2, 0.35, 0, 2), box(97, 130, 2, 2, 0.9, 0, 2), box(94, 130, 2, 2, 1.7, 0, 2), box(90.4, 130, 2, 2, 2.4, 0, 2),
    // two alleys: one that is wide enough, one that is not
    box(140, 180, 12, 16, 9), box(147.7, 180, 2, 16, 9), box(149.2, 180, 0.6, 16, 9),
    // a yard that is open on one side only
    { ring: [80, 170, 110, 170, 110, 195, 80, 195, 80, 190, 105, 190, 105, 175, 80, 175], base: 0, top: 12, kind: 0 },
    // a wall at an angle, and a low bridge
    { ring: [176, 150, 192, 162, 191.4, 162.8, 175.4, 150.8], base: 0, top: 3, kind: 1 }, box(185, 135, 8, 3, 2.6, 2.1, 1),
  ];
  const signs: [string, number, number, string, string][] = [
    ['start', 128, 142, 'Testfläche', 'Hier entsteht die World Engine. Diese Umgebung ist erfunden, Berlin folgt in einem späteren Schritt.'],
    ['stairs', 156, 123, 'Treppe', 'Stufen bis 40 Zentimeter gehen ohne Sprung.'],
    ['boxes', 102, 133, 'Kisten', 'Mit der Sprungtaste kommst du von einer zur nächsten.'],
    ['alley', 144, 191, 'Gassen', 'Durch die linke passt du durch, durch die rechte nicht. Die Kamera bleibt vor der Wand.'],
  ];
  for (const [, x, z] of signs) solids.push(box(x, z, 0.5, 0.14, 1.35, 0, 3));
  return { solids, things: signs.map(([id, x, z, title, text]) => ({ id: `test-${id}`, x, y: 0, z, title, text })) };
}

/** Rows of houses, so that there is something to load and to forget. */
function houses(cx: number, cz: number): Solid[] {
  const out: Solid[] = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
    const n = Math.abs(Math.sin((cx * 7 + i) * 12.9898 + (cz * 7 + j) * 78.233) * 43758.5453) % 1, x = 30 + i * 47, z = 30 + j * 47;
    if (cx === 1 && cz === 0) continue; // the steep hill
    out.push(box(x, z, 16 + n * 12, 28 - n * 10, 9 + Math.floor(n * 5) * 3.2, DEEP));
  }
  return out;
}

export function testChunk(cx: number, cz: number): Promise<Chunk | null> {
  if (Math.abs(cx) > EDGE || Math.abs(cz) > EDGE) return Promise.resolve(null);
  const n = CELLS + 1, heights = new Float32Array(n * n), side = CHUNK / CELLS;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = testHeight(cx * CHUNK + i * side, cz * CHUNK + j * side);
  return Promise.resolve({ cx, cz, heights, ...(cx || cz ? { solids: houses(cx, cz), things: [] } : middle()) });
}
