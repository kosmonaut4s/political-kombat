import { CanvasTexture, Group, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';
import type { Ground } from '../core/Ground';
import { calm } from '../fight/passerby';
import type { Extra } from '../WorldSession';

/** What everybody together says of a place: faces and how often each was given. */
export interface Mooded { place: string; x: number; z: number; faces: readonly (readonly [face: string, n: number])[] }
/** Metres within which it can be read, how many at most, metres above the ground, height of the sign, and seconds between two looks at who is near. */
const SEES = 70, MOST = 14, OVER = 3.1, HIGH = 0.62, LOOK = 0.4;
export const wordsOf = (m: Mooded): string => [...m.faces].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([face, n]) => `${face} ${n > 999 ? `${Math.floor(n / 1000)}k` : n}`).join('  ');

function plate(text: string): Sprite {
  const el = document.createElement('canvas'), c = el.getContext('2d')!, font = "700 60px 'Barlow Condensed', 'Arial Narrow', 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";
  c.font = font; el.width = Math.ceil(c.measureText(text).width) + 56; el.height = 100; // which forgets the font again
  Object.assign(c, { font, textAlign: 'center', textBaseline: 'middle', fillStyle: 'rgba(10,11,18,0.78)', strokeStyle: '#ff3fa4', lineWidth: 4 });
  c.beginPath(); c.roundRect(4, 4, el.width - 8, el.height - 8, 46); c.fill(); c.stroke(); c.fillStyle = '#dfe4f2'; c.fillText(text, el.width / 2, 54);
  const map = new CanvasTexture(el), s = new Sprite(new SpriteMaterial({ map, depthWrite: false, fog: false, transparent: true }));
  map.colorSpace = SRGBColorSpace; s.scale.set((HIGH * el.width) / el.height, HIGH, 1); return s;
}

/** The reactions float where they were given, for everybody. Nothing of it where it is silent. */
export class Moods implements Extra {
  /** a layer of the city, so that it does not look for new figures in here */
  readonly group = new Group();
  private all: Mooded[] = [];
  private readonly shown = new Map<string, { sprite: Sprite; text: string; y: number }>();
  private look = 0; private time = 0;
  constructor(private readonly ground: Ground) { this.group.userData.layer = true; }
  set(all: readonly Mooded[]) { this.all = all.filter((m) => wordsOf(m) && !calm(m.x, m.z)); this.look = 0; }
  update(dt: number, x: number, z: number) {
    this.time += dt;
    if ((this.look -= dt) <= 0) {
      this.look = LOOK;
      const far = (m: Mooded) => Math.hypot(m.x - x, m.z - z), near = new Map(this.all.filter((m) => far(m) < SEES).sort((a, b) => far(a) - far(b)).slice(0, MOST).map((m) => [m.place, m]));
      for (const [key, s] of this.shown) { const m = near.get(key); if (!m || wordsOf(m) !== s.text || m.x !== s.sprite.position.x || m.z !== s.sprite.position.z) this.drop(key); }
      for (const [key, m] of near) {
        const y = this.shown.has(key) ? null : this.ground.height(m.x, m.z); if (y === null) continue;
        const text = wordsOf(m), sprite = plate(text); sprite.position.set(m.x, y + OVER, m.z); this.group.add(sprite); this.shown.set(key, { sprite, text, y });
      }
    }
    for (const s of this.shown.values()) s.sprite.position.y = s.y + OVER + Math.sin(this.time * 1.4 + s.sprite.position.x) * 0.08;
  }
  private drop(key: string) { const { sprite } = this.shown.get(key)!; sprite.removeFromParent(); sprite.material.map!.dispose(); sprite.material.dispose(); this.shown.delete(key); }
  dispose() { for (const key of [...this.shown.keys()]) this.drop(key); this.group.removeFromParent(); }
}
