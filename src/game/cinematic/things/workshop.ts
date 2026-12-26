import { type Material, Mesh, type MeshStandardMaterial, type MeshStandardMaterialParameters, type Object3D, Group, PlaneGeometry, type Texture } from 'three';
import { Builder, canvasTexture, Disposer, plain, surface } from '@/game/arenas/kit';
import type { QualityProfile } from '@/game/rendering/quality';
import type { Theatre } from '../Theatre';
import { tr } from '@/i18n';

/** Something made for a scene. Its origin stands on the ground, its front looks towards +z, and it is as large as the real thing. */
export interface Thing {
  object: Object3D;
  /** called for every picture in which it is shown; `t` is the time of the stage */
  update?(t: number, dt: number, stage: Theatre): void;
  /** how far has got what can be moved about it: a drawer, a tarpaulin, a tick on a list. 0..1 unless it says otherwise */
  set?(k: number): void;
}
export type ThingMaker = (w: Workshop) => Thing;

const METAL: Readonly<Record<string, MeshStandardMaterialParameters>> = {
  steel: { color: '#aab2bd', metalness: 0.9, roughness: 0.34 }, chrome: { color: '#d4dae2', metalness: 1, roughness: 0.14 }, iron: { color: '#3b4048', metalness: 0.7, roughness: 0.5 },
  gold: { color: '#ffc648', metalness: 0.94, roughness: 0.24, emissive: '#5b3a06', emissiveIntensity: 0.5 }, brass: { color: '#d9a94e', metalness: 0.94, roughness: 0.32, emissive: '#3a2505', emissiveIntensity: 0.4 },
  dark: { color: '#14161a', roughness: 0.6 }, rubber: { color: '#17181a', roughness: 0.9 }, white: { color: '#d3d1ca', roughness: 0.55 }, paper: { color: '#cbc6b8', roughness: 0.86 }, grey: { color: '#9aa1ab', roughness: 0.5 },
  red: { color: '#b3141d', roughness: 0.42 }, blue: { color: '#2f6fb5', roughness: 0.45 }, green: { color: '#35523b', roughness: 0.75 }, yellow: { color: '#f2c21a', roughness: 0.45 }, orange: { color: '#d9701c', roughness: 0.5 },
  velvet: { color: '#7a1626', roughness: 0.9 }, linen: { color: '#c4bfb2', roughness: 0.95 }, board: { color: '#a37a4c', roughness: 0.92 }, walnut: { color: '#4b2d1c', roughness: 0.52 }, slate: { color: '#23272e', roughness: 0.72 },
};
export type Paint = 'oak' | 'pine' | 'steel' | 'chrome' | 'iron' | 'gold' | 'brass' | 'dark' | 'rubber' | 'white' | 'paper' | 'grey' | 'red' | 'blue' | 'green' | 'yellow' | 'orange' | 'velvet' | 'linen' | 'board' | 'walnut' | 'slate';
export type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

/** Light wood with its grain, for everything that has been knocked together. */
const planks: Draw = (c, w, h) => {
  c.fillStyle = '#c0935a'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 74; i++) { const y = ((i * 0.618) % 1) * h, k = Math.sin(i * 12.9); c.strokeStyle = k > 0 ? `rgba(112,68,30,${0.1 + k * 0.2})` : `rgba(236,196,136,${0.1 - k * 0.16})`; c.lineWidth = 1 + (i % 3); c.beginPath(); for (let x = 0; x <= w; x += 16) c.lineTo(x, y + Math.sin((x / w) * Math.PI * 2 + i) * 2.4); c.stroke(); }
  for (const [x, y] of [[0.3, 0.36], [0.78, 0.8]]) for (let r = 4; r > 0; r--) { c.fillStyle = `rgba(92,50,20,${0.34 - r * 0.05})`; c.beginPath(); c.ellipse(x * w, y * h, r * 4.4, r * 2.4, 0, 0, 7); c.fill(); }
};

/** Where the things of one scene are made. All of them share their materials, and all of it is gone when the scene is over. */
export class Workshop {
  readonly d = new Disposer();
  readonly q: QualityProfile;
  /** the noise the arenas use as well */
  noise!: Texture;
  private oak!: MeshStandardMaterial;
  private pine!: MeshStandardMaterial;
  private paints = new Map<string, MeshStandardMaterial>();

  static async open(q: QualityProfile): Promise<Workshop> {
    const w = new Workshop(q);
    // what is printed on the things is drawn once: the letters have to be there by then
    const letters = typeof document === 'undefined' || !document.fonts ? [] : ['600', 'italic 700'].map((s) => document.fonts.load(`${s} 20px "Barlow Condensed"`).catch(() => undefined));
    [w.oak, w.noise] = await Promise.all([surface(w.d, 'wood', { tile: 1.5, normal: q.detail, color: '#f2c79a', roughness: 0.46 }), w.d.env('noise', { srgb: false }), ...letters]) as [MeshStandardMaterial, Texture];
    w.pine = plain(w.d, { map: canvasTexture(w.d, 256, 256, planks, true), roughness: 0.62 }); w.pine.userData.tile = 0.8;
    return w;
  }
  private constructor(q: QualityProfile) { this.q = q; }

  paint(name: Paint): MeshStandardMaterial {
    if (name === 'oak') return this.oak;
    if (name === 'pine') return this.pine;
    let m = this.paints.get(name);
    if (!m) this.paints.set(name, (m = plain(this.d, METAL[name])));
    return m;
  }
  /** Several parts as one object, one mesh for each material. */
  build(f: (b: Builder, m: (name: Paint) => MeshStandardMaterial) => void, shadow = true): Group {
    const g = new Group(), b = new Builder(this.d);
    f(b, (n) => this.paint(n)); b.build(g, { cast: shadow, receive: true });
    return g;
  }
  picture(w: number, h: number, draw: Draw): Texture { return canvasTexture(this.d, w, h, draw); }
  /** A printed sheet, `w` by `h` metres, that looks to +z. `px` are the dots of its longer side. */
  sheet(w: number, h: number, px: number, draw: Draw, o: MeshStandardMaterialParameters & { back?: boolean } = {}): Mesh {
    const { back, ...rest } = o, k = px / Math.max(w, h), map = this.picture(Math.round(w * k), Math.round(h * k), draw);
    const m = new Mesh(this.d.add(new PlaneGeometry(w, h)), plain(this.d, { map, color: '#cdc9bf', roughness: 0.82, side: back ? 2 : 0, ...rest }));
    m.receiveShadow = true;
    return m;
  }
  mesh(g: ConstructorParameters<typeof Mesh>[0], m: Material, shadow = true): Mesh { const x = new Mesh(this.d.add(g!), m); x.castShadow = shadow; x.receiveShadow = true; return x; }
  dispose() { this.d.dispose(); }
}

/** Puts something somewhere: position, then rotation in radians. */
export function set<T extends Object3D>(o: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; }
export const all = (...o: Object3D[]): Group => { const g = new Group(); g.add(...o); return g; };

// ------------------------------------------------------------------ lettering
const SANS = '"Barlow Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
export interface Type { size: number; color?: string; weight?: number; align?: CanvasTextAlign; /** no wider than this */ max?: number; font?: string }
/** One printed line; `y` is the middle of its capitals. */
export function print(c: CanvasRenderingContext2D, raw: string, x: number, y: number, o: Type) { const text = tr(raw);
  c.font = `${o.weight ?? 700} ${o.size}px ${o.font ?? SANS}`; c.fillStyle = o.color ?? '#1a1a1c'; c.textAlign = o.align ?? 'center'; c.textBaseline = 'alphabetic';
  c.fillText(text, x, y + o.size * 0.35, o.max);
}
/** The same with a felt pen: no letter stands quite like the one before, whatever fonts there are on the device. */
export function scrawl(c: CanvasRenderingContext2D, raw: string, x: number, y: number, size: number, color: string, tilt = -0.03, max = Infinity) { const text = tr(raw);
  c.save(); c.translate(x, y); c.rotate(tilt); c.font = `italic 700 ${size}px "Segoe Print", "Bradley Hand", "Chalkboard SE", "Comic Sans MS", ${SANS}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  const wide = c.measureText(text).width * 1.04; c.scale(Math.min(1, max / wide), 1); let at = -wide / 2, n = text.length * 7;
  for (const ch of text) {
    n = (n * 1103515245 + 12345) % 2147483648; const r = n / 2147483648 - 0.5;
    c.save(); c.translate(at, size * 0.34 + r * size * 0.1); c.rotate(r * 0.16); c.scale(1, 1 + r * 0.14); c.fillStyle = c.strokeStyle = color; c.lineWidth = size * 0.045; c.lineJoin = 'round'; c.fillText(ch, 0, 0); c.strokeText(ch, 0, 0); c.restore();
    at += c.measureText(ch).width * 1.04;
  }
  c.restore();
}
/** Paper that has been about for a while. */
export const old = (c: CanvasRenderingContext2D, w: number, h: number, color = '#efe9da') => {
  c.fillStyle = color; c.fillRect(0, 0, w, h);
  const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75); g.addColorStop(0, 'rgba(120,90,40,0)'); g.addColorStop(1, 'rgba(120,90,40,.2)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
};
