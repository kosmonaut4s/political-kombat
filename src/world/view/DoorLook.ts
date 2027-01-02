import { CylinderGeometry, Mesh, Sprite, SpriteMaterial } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { AREAS, type Post, type Side, SIDES } from '../guide/door';
import { whole } from './city/LifeShape';
import { write } from './EggKit';
import { type Board, boardOf, groundLook, INKS, neon, strip } from './VoteLook';

/** The light of whoever watches, and of whoever advises. */
export const COLOURS: Readonly<Record<Side, string>> = [INKS[0], INKS[2]];

/** A title over a head: the office in its colour, and below it what it is about. It always looks at the camera. */
export interface Label { sprite: Sprite; put(head: string, text: string, ink: string): void; post(p: Post): void }
const DOTS = { w: 1024, h: 232 } as const;
export function labelOf(d: Disposer): Label {
  let now = ''; const map = canvasTexture(d, DOTS.w, DOTS.h, () => {}), sprite = new Sprite(d.add(new SpriteMaterial({ map, depthWrite: false, fog: false, transparent: true }))); sprite.center.set(0.5, 0); sprite.visible = false; sprite.renderOrder = 5;
  const put = (head: string, text: string, ink: string) => {
    const key = `${ink}|${head}|${text}`; if (key === now) return; now = key; const c = (map.image as HTMLCanvasElement).getContext('2d')!, { w, h } = DOTS; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = '#0a0b12';
    // a dark edge around the letters: without it the bloom makes one bright spot of all of them
    for (const [line, y, size, thick, fill] of [[head.toUpperCase(), 50, 62, 12, ink], [text, 146, 104, 17, '#d9dfee']] as const) { c.font = `italic 800 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`; c.lineWidth = thick; c.shadowColor = ink; c.shadowBlur = 22; c.strokeText(line, w / 2, y, w - 70); c.shadowBlur = 0; c.strokeText(line, w / 2, y, w - 70); c.fillStyle = fill; c.fillText(line, w / 2, y, w - 70); }
    map.needsUpdate = true;
  };
  return { sprite, put, post: ({ side, area }) => put(tr(SIDES[side]), tr(AREAS[area]), COLOURS[side]) };
}
/** `high`: metres from the top of it to its foot, which stands on that place. */
export function stand({ sprite }: Label, x: number, y: number, z: number, high: number): void { sprite.position.set(x, y, z); sprite.scale.set((high * DOTS.w) / DOTS.h, high, 1); }

/** The writing that runs around the door above its glass: over every opening what one is there, and on both sides what it costs. `state`: that of the sides. */
export function bandOf(d: Disposer, time: { value: number }, low: boolean, r: number, high: number): Board {
  const long = Math.PI * 2 * r, board = boardOf(d, time, long, high, low ? 2048 : 4096, (c, w, h, state) => {
    for (const [side, at] of [[0, 3 / 8], [1, 7 / 8]] as const) neon(c, tr(SIDES[side]).toUpperCase(), w * at, h * 0.54, h * 0.8, w * 0.19, COLOURS[side], 900);
    for (const at of [1 / 8, 5 / 8]) write(c, state, w * at, h * 0.54, h * 0.5, w * 0.2, '#dff6ff', 700);
  }, 60);
  // its seam lies between two of the writings
  board.mesh.geometry = d.add(new CylinderGeometry(r, r, high, 120, 1, true, (-3 * Math.PI) / 4)); return board;
}

/** The light on the ground: a carpet in the colour of every side, and a ring of words. `floor`: how high the ground is, seen from the middle of the door. */
export function carpetOf(d: Disposer, time: { value: number }, floor: (u: number, v: number) => number): { mesh: Mesh; power: ReturnType<typeof groundLook>['power'] } {
  const round = groundLook(d, time, `${tr('Drehtür').toUpperCase()}  ·  ${tr('BITTE ZÜGIG DIE SEITE WECHSELN')}  ·`, 3, 3), circle = Array.from({ length: 97 }, (_, k) => { const a = (k / 96) * Math.PI * 2; return [Math.sin(a) * 4.72, Math.cos(a) * 4.72] as const; }), lift = (u: number, v: number) => floor(u, v) + 0.03;
  const way = (from: number, to: number, hue: number) => strip(Array.from({ length: 25 }, (_, k) => [0, from + ((to - from) * k) / 24] as const), 2.7, hue, lift), mesh = new Mesh(d.add(whole([way(12, 5.1, 0), way(-5.1, -12, 2), strip(circle, 0.62, 3, lift, true)])), round.look);
  mesh.renderOrder = 2; return { mesh, power: round.power };
}
