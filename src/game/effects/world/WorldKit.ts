import {
  BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, CustomBlending, CylinderGeometry, DynamicDrawUsage, Euler, Float32BufferAttribute, Group, OctahedronGeometry, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Points, Quaternion, ShaderMaterial,
  SphereGeometry, type Texture, TorusGeometry, Vector3,
} from 'three';
import { markActor } from '@/game/rendering/PlanarReflection';
import type { QualityProfile } from '@/game/rendering/quality';
import type { Fx } from '../Fx';
import { FLOOR, type Kit, type P3, Sheets } from '../skills/kit';
import { rng } from '../skills/noise';
import { UnityGate } from './gate';
import { WORLD_QUALITY, type WorldMoveId, type WorldQuality, type WorldStyle } from './moves';
import * as print from './prints';
import { Book, Urn } from './props';
import { AURA, BARRIER, BEAM, CURL, MOTE_FRAG, MOTE_VERT, SPIKE, THING, WAVE } from './shaders';
import { feather, helix, leaflet, pane } from './shapes';

export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
export const ease = (v: number): number => 1 - (1 - clamp(v)) ** 3;
/** strength of a light on the figures up to which it is taken as it is */
const BRIGHT = 4;
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Angle and five numbers from 0 to 1 per small part, so that a part is the same one in every picture. */
export type Dice = readonly [number, number, number, number, number, number];
const thrown = new Map<number, readonly Dice[]>();
export function dice(seed: number): readonly Dice[] {
  let d = thrown.get(seed);
  if (!d) { const r = rng(seed); d = Array.from({ length: 365 }, () => [r() * TAU, r(), r(), r(), r(), r()] as const); thrown.set(seed, d); }
  return d;
}

/** One picture of a sequence, as its painter gets to see it. */
export interface Moment {
  /** how far preparation or contact have got, 0..1; while it fades away it goes on from where the contact was */
  p: number;
  /** seconds since it began */
  t: number;
  /** still being prepared, or fading away without having met anybody */
  start: boolean;
  /** 1, going to 0 at the end */
  fade: number;
  size: number;
  /** 1, or less when the player asked for less movement */
  motion: number;
  dice: readonly Dice[];
  style: WorldStyle | undefined;
  /** leading and other hand, chest of the one who does it and of the opponent, all read from the skeleton */
  hand: Vector3; off: Vector3; source: Vector3; target: Vector3;
  /** horizontal direction from one to the other */
  aim: Vector3;
  /** where it met */
  at: Vector3;
  /** middle between the two on the ground, and how far apart they stood. Large props stand there, and they stay when the opponent flies off. */
  mid: Vector3; gap: number;
}
export type Painter = (k: WorldKit, m: Moment) => void;

/** Colour as it was written in the lab. */
export const paint = (css: string): Color => new Color(css);

type Prop = 'block' | 'beam' | 'ball' | 'feather' | 'doc' | 'ballot' | 'disc' | 'solid' | 'glint' | 'dot' | 'board' | 'coin' | 'note' | 'slip' | 'mist' | 'crystal' | 'dome' | 'arc';
type Built = Prop | 'gate' | 'book' | 'urn';
/** Which things a move takes out of the box. They are only made for the fighters who are there. */
const NEEDS: Record<WorldMoveId, readonly Built[]> = {
  kanzlerblock: [], gruenerWirbel: [], schwarzfelsSchlag: [], kanzlerKonter: [],
  aktenlawine: ['doc'], schuldenbremse: ['disc', 'block', 'beam'], ampelkrise: ['block', 'ball', 'beam'], zweitstimme: ['ballot', 'block'],
  torDerEinheit: ['gate', 'block', 'beam'], bundesadler: ['feather', 'ball', 'beam'],
  misstrauensvotum: ['board', 'dot', 'solid', 'glint', 'crystal', 'mist'], bundestagsbeben: ['solid', 'glint', 'dot', 'mist', 'crystal'], sondervermoegen: ['coin', 'note', 'glint', 'mist', 'arc', 'dot'],
  koalitionsbruch: ['crystal', 'glint', 'mist', 'dot', 'arc', 'solid'], neuwahlen: ['urn', 'slip', 'mist', 'glint', 'dot', 'arc', 'solid'], artikelEins: ['book', 'dome', 'mist', 'glint', 'arc', 'dot', 'solid'],
};

/** Things whose print depends on whose attack it is. */
const PRINTED = new Set<Prop>(['board', 'coin', 'note']);

const X = new Vector3(1, 0, 0), e0 = new Euler(), q0 = new Quaternion(), q1 = new Quaternion(), v0 = new Vector3(), v1 = new Vector3();

/** Sparks, smoke and dots of all sequences in one call. */
class Motes {
  readonly points: Points;
  private n = 0;
  private geo = new BufferGeometry();
  private high = { value: 720 };
  private lists: BufferAttribute[];
  private cap: number;
  constructor(cap: number) {
    this.cap = cap;
    this.lists = ([['position', 3], ['aColor', 3], ['aStyle', 3], ['aSize', 1]] as const).map(([k, w]) => { const a = new BufferAttribute(new Float32Array(cap * w), w).setUsage(DynamicDrawUsage) as BufferAttribute; this.geo.setAttribute(k, a); return a; });
    this.points = new Points(this.geo, new ShaderMaterial({ uniforms: { uHigh: this.high }, vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true }));
    this.points.frustumCulled = false; this.points.renderOrder = 28; this.points.visible = false;
    // the size of a point is measured in pixels of the picture that is being drawn, and the mirror image on the ground is a smaller one
    this.points.onBeforeRender = (r) => { this.high.value = r.getRenderTarget()?.height ?? r.domElement.height; (this.points.material as ShaderMaterial).uniformsNeedUpdate = true; };
  }
  add(x: number, y: number, z: number, c: Color, size: number, a: number, turn: number, style: number) {
    if (this.n >= this.cap || a < 0.01) return;
    const [p, k, s, w] = this.lists, i = this.n++;
    p.setXYZ(i, x, y, z); k.setXYZ(i, c.r, c.g, c.b); s.setXYZ(i, a, turn, style); w.setX(i, size);
  }
  get count(): number { return this.n; }
  begin() { this.n = 0; }
  finish() {
    this.points.visible = this.n > 0; this.geo.setDrawRange(0, this.n);
    if (this.n) for (const a of this.lists) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
  dispose() { this.geo.dispose(); (this.points.material as ShaderMaterial).dispose(); }
}

/** Triangle whose base stands on the origin and whose tip fades to nothing. */
function spike(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([0, 1, 0, 0, -1, 0, 1, 0, 0], 3)); g.setAttribute('uv', new Float32BufferAttribute([0, 1, 0, 0, 1, 0.5], 2)); g.setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2]);
  return g;
}

const levelOf = (q: QualityProfile): WorldQuality => (q.id === 'LOW' ? 'low' : q.id === 'MEDIUM' ? 'medium' : 'high');

/**
 * Drawing kit for the effects of the lab. The lab kept a fixed mesh for every ring and every seat; here everything is drawn anew for
 * each picture and collected into one draw call per shape, so that both fighters can have effects at the same time without getting in
 * each other's way. Strokes have the names, sizes and curves of the lab, which makes the painters comparable line by line.
 */
export class WorldKit {
  readonly group = new Group();
  level!: WorldQuality;
  /** share of the small parts, and number of large layers */
  density = 1;
  layers = 4;
  /** strength of the light on the figures */
  light = 1;
  readonly kit: Kit;
  private fx: Fx;
  private plane = new PlaneGeometry(2, 2);
  private waves = new Sheets(this.plane, 40, WAVE, 26);
  private auras = new Sheets(this.plane, 20, AURA, 29);
  private curls = new Sheets(helix(), 10, CURL, 25);
  private panes = new Sheets(pane(), 4, BARRIER, 28);
  private spikes = new Sheets(spike(), 420, SPIKE, 27);
  private motes!: Motes;
  private always = [this.waves, this.auras, this.curls, this.panes, this.spikes];
  private box = new Map<Prop, Sheets>();
  /** the same things with other prints on them */
  private printed = new Map<WorldStyle, Map<Prop, Sheets>>();
  private things: Sheets[] = [];
  /** variant of the prints that is being drawn */
  style: WorldStyle | undefined;
  private gates: UnityGate[] = []; private books: Book[] = []; private urns: Urn[] = [];
  private maps = new Map<string, Texture>();
  private sharp = 0;
  private stones = 0;
  /** what has been made ready so far */
  private ready: [id: WorldMoveId, style?: WorldStyle][] = [];

  constructor(kit: Kit, fx: Fx, q: QualityProfile) {
    this.kit = kit; this.fx = fx;
    this.group.add(...this.always.map((s) => s.mesh));
    this.adapt(q);
  }
  /** Draws as this quality level wants it, with prints of its size. Which effects are running and how far they are is kept elsewhere. */
  adapt(q: QualityProfile) {
    const made = this.ready;
    this.level = levelOf(q); this.sharp = q.id === 'LOW' ? 0.5 : q.id === 'MEDIUM' ? 0.75 : 1; this.use();
    this.motes?.points.removeFromParent(); this.motes?.dispose();
    this.motes = new Motes(q.id === 'LOW' ? 500 : 1400); this.group.add(this.motes.points);
    this.clear(); this.ready = [];
    for (const [id, style] of made) this.prepare(id, style);
    markActor(this.group);
  }

  /** Makes the things a move needs, once per fighter who has it. Drawing pictures and building shapes takes a moment, so it happens while the fight loads. */
  prepare(id: WorldMoveId, style?: WorldStyle) {
    this.ready.push([id, style]);
    for (const k of NEEDS[id]) {
      if (k === 'gate') this.keep(this.gates, new UnityGate(style));
      else if (k === 'book') this.keep(this.books, new Book(this.sharp));
      else if (k === 'urn') this.keep(this.urns, new Urn(this.sharp));
      else this.thing(k, style);
    }
    markActor(this.group);
  }
  /** Draws with this level of the lab, a share of its small parts and of its light. Without arguments as in a fight on this device. */
  use(level: WorldQuality = this.level, share = 1, light = 1) { this.density = WORLD_QUALITY[level].density * share; this.layers = WORLD_QUALITY[level].layers; this.light = light; }
  private keep<T extends { group: Group }>(list: T[], t: T) { list.push(t); this.group.add(t.group); }
  private map(key: string, make: () => Texture): Texture { let t = this.maps.get(key); if (!t) { t = make(); this.maps.set(key, t); } return t; }
  private thing(k: Prop, style?: WorldStyle) {
    const own = style && PRINTED.has(k) ? style : undefined, key = `${k}${own ?? ''}`;
    let box = this.box; if (own) { box = this.printed.get(own) ?? new Map(); this.printed.set(own, box); }
    if (box.has(k)) return;
    const s = this.sharp, lit = { write: true }, cube = () => new BoxGeometry(1, 1, 1);
    const made: Record<Prop, () => Sheets> = {
      block: () => new Sheets(cube(), 200, THING, 20, lit),
      beam: () => new Sheets(cube(), 384, BEAM, 24),
      ball: () => new Sheets(new SphereGeometry(1, 16, 10), 36, THING, 21, lit),
      feather: () => new Sheets(feather(), 100, THING, 19, lit),
      doc: () => new Sheets(leaflet(), 132, THING, 18, { ...lit, map: this.map('doc', () => print.paper(false, s)) }),
      ballot: () => new Sheets(new PlaneGeometry(0.75, 1), 2, THING, 17, { map: this.map('ballot', () => print.paper(true, s)) }),
      disc: () => new Sheets(new CircleGeometry(1, 64), 2, THING, 17, { map: this.map('disc', () => print.disc(s)) }),
      solid: () => new Sheets(cube(), 980, THING, 20, lit),
      glint: () => new Sheets(cube(), 940, BEAM, 24),
      dot: () => new Sheets(new SphereGeometry(1, 12, 8), 280, THING, 21, lit),
      board: () => new Sheets(new PlaneGeometry(1, 1), 2, THING, 17, { write: true, map: this.map(key, () => print.board(style === 'landslide', s)) }),
      coin: () => new Sheets(new CylinderGeometry(1, 1, 0.17, 20).rotateX(Math.PI / 2), 200, THING, 19, { ...lit, map: this.map(key, () => print.minted(style === 'deal' ? '★' : '€', s)) }),
      note: () => new Sheets(new PlaneGeometry(1, 0.5), 172, THING, 19, { ...lit, map: this.map(key, () => print.money(style === 'deal' ? 'BESTER DEAL' : 'SONDERVERMÖGEN', style === 'deal', s)) }),
      slip: () => new Sheets(new PlaneGeometry(0.75, 1), 188, THING, 19, { ...lit, map: this.map('slip', () => print.slip(s)) }),
      mist: () => new Sheets(new PlaneGeometry(1, 1), 72, BEAM, 23, { map: this.map('mist', () => print.pillar()) }),
      crystal: () => new Sheets(new OctahedronGeometry(1), 312, THING, 20, lit),
      dome: () => new Sheets(new SphereGeometry(1, 48, 18, 0, TAU, 0, Math.PI / 2), 2, BEAM, 22, { map: this.map('dome', () => print.comb(s)) }),
      arc: () => new Sheets(new TorusGeometry(1, 0.009, 5, 72, Math.PI), 28, BEAM, 24),
    };
    const sheets = made[k](); box.set(k, sheets); this.things.push(sheets); this.group.add(sheets.mesh);
  }

  begin() {
    for (const s of this.always) s.begin();
    for (const s of this.things) s.begin();
    for (const g of this.gates) g.hide(); for (const g of this.books) g.hide(); for (const g of this.urns) g.hide();
    this.motes.begin(); this.stones = 0;
  }
  finish() { for (const s of this.always) s.finish(); for (const s of this.things) s.finish(); this.motes.finish(); }

  // ---------------------------------------------------------------- light
  private how(way: 'ground' | 'camera' | number): Quaternion { return way === 'ground' ? FLOOR : way === 'camera' ? this.kit.face : q0.setFromEuler(e0.set(0, way, 0)); }
  /** Shock ring, seen at 0.7 of `r`. `way`: flat on the ground, facing the camera, or turned about the vertical axis by an angle. */
  ring(p: P3, r: number, c: Color, a: number, t: number, way: 'ground' | 'camera' | number = 'ground') { if (r > 0) this.waves.draw(p, this.how(way), r, r, 1, c, clamp(a, 0, 1.5), t, 0); }
  aura(p: P3, r: number, c: Color, a: number, t: number, way: 'ground' | 'camera' = 'camera') { if (r > 0) this.auras.draw(p, this.how(way), r, r, 1, c, clamp(a, 0, 1.5), t, 0); }
  curl(p: P3, sx: number, sy: number, rx: number, ry: number, rz: number, c: Color, a: number, t: number) { this.curls.draw(p, q0.setFromEuler(e0.set(rx, ry, rz)), sx, sy, sx, c, clamp(a, 0, 1.5), t, 0); }
  barrier(p: P3, sx: number, sy: number, yaw: number, lean: number, c: Color, a: number, t: number) { this.panes.draw(p, q0.setFromEuler(e0.set(0, yaw, lean)), sx, sy, 1, c, clamp(a, 0, 1.5), t, 0); }
  /** `style`: 0 streak, 1 smoke, 2 dot. */
  mote(x: number, y: number, z: number, c: Color, size: number, a: number, turn = 0, style = 0) { this.motes.add(x, y, z, c, size, a, turn, style); }
  /** Thin triangle of light. */
  ray(x: number, y: number, z: number, dx: number, dy: number, dz: number, wide: number, c: Color, a: number) {
    const k = wide / (Math.hypot(dx, dy) + 0.0001);
    if (a >= 0.02) this.spikes.span(x, y, z, dx, dy, dz, dy * k, -dx * k, 0, c, a);
  }
  /** Dark, burning trail. */
  trail(from: P3, to: P3, wide: number, bend: number, c: Color, a: number) {
    if (a < 0.01) return;
    this.kit.open('dark', c);
    for (let i = 0; i < 18; i++) { const u = i / 17, k = Math.sin(u * Math.PI); this.kit.point(mix(from.x, to.x, u), mix(from.y, to.y, u) + k * bend, mix(from.z, to.z, u), wide * (0.12 + 0.88 * k), a); }
    this.kit.close();
  }
  /**
   * Light on the figures. It stands a good way in front of them, otherwise whatever is next to it burns out to white, and above a certain strength
   * it grows more and more slowly: a hit has to light up the faces of both, but what they do with them must still be visible.
   */
  lamp(p: P3, c: Color, power: number) { const k = power * 0.9 * this.light; if (k > 0.045) this.fx.lamp(c, p.x, p.y, p.z + 0.95, k > BRIGHT ? BRIGHT * (1 + Math.log(k / BRIGHT)) : k); }

  // ---------------------------------------------------------------- things
  rock(x: number, y: number, z: number, size: number, turn: number, glow: Color, heat: number) { this.kit.rock(v0.set(x, y, z), size, turn, glow, heat, this.stones++); }
  leaf(x: number, y: number, z: number, size: number, turn: number, c: Color) { this.kit.leaf(v0.set(x, y, z), size, turn, c, this.stones++); }
  /** A thing with sizes along its axes, turned about x, y and z. `glow` is how brightly it shines, `shade` how much its faces differ. */
  item(k: Prop, x: number, y: number, z: number, w: number, h: number, d: number, ax: number, ay: number, az: number, c: Color, a: number, glow = 1.25, shade = 1) { this.of(k)?.draw(v0.set(x, y, z), q0.setFromEuler(e0.set(ax, ay, az)), w, h, d, c, a, glow, shade); }
  place(k: Prop, x: number, y: number, z: number, q: Quaternion, w: number, h: number, d: number, c: Color, a: number, glow = 1.25, shade = 1) { this.of(k)?.draw(v0.set(x, y, z), q, w, h, d, c, a, glow, shade); }
  private of(k: Prop): Sheets | undefined { return (this.style && this.printed.get(this.style)?.get(k)) ?? this.box.get(k); }
  /** Rod from one point to another. */
  rod(k: Prop, x: number, y: number, z: number, xx: number, yy: number, zz: number, wide: number, c: Color, a: number, glow = 1.9, shade = 0.18, high = wide) {
    const l = v1.set(xx - x, yy - y, zz - z).length(); if (l < 0.0001) return;
    this.of(k)?.draw(v0.set((x + xx) / 2, (y + yy) / 2, (z + zz) / 2), q1.setFromUnitVectors(X, v1.multiplyScalar(1 / l)), l, high, wide, c, a, glow, shade);
  }
  gate(x: number, z: number, scale: number, progress: number, alpha: number, t: number, style?: WorldStyle) { (this.gates.find((g) => !g.shown && g.style === style) ?? this.gates.find((g) => !g.shown))?.show(x, z, scale, progress, alpha, t); }
  book(p: P3, scale: number, open: number, alpha: number, t: number) { this.books.find((g) => !g.shown)?.show(p, scale, open, alpha, t); }
  urn(p: P3, scale: number, open: number, alpha: number, t: number) { this.urns.find((g) => !g.shown)?.show(p, scale, open, alpha, t); }

  // ---------------------------------------------------------------- strokes that many moves share
  /** Sparks and spikes that fly off a point. `sign`: into one direction only. */
  burst(m: Moment, at: P3, p: number, o: { count: number; col: Color; hot: Color; rad?: number; drag?: number; gravity?: number; sign?: number; dust?: boolean }) {
    const { rad = 2, drag = 2, gravity = 1.3, sign = 0, dust = false, col, hot } = o, { size: s, motion } = m, n = Math.min(m.dice.length, Math.round(o.count * this.density));
    // all of them start at one point: while they still lie on top of each other each one gives less light, or they hide the blow behind a white ball
    const apart = dust ? 1 : Math.min(1, 0.22 + p * 4);
    for (let i = 0; i < n; i++) {
      const [a0, k, j, l, q, b] = m.dice[i], life = 0.31 + q * 0.69; if (p > life) continue;
      const a = sign ? (sign > 0 ? 0 : Math.PI) + (k - 0.5) * 2.2 : a0, d = rad * (0.23 + j * 0.77) * s * (0.07 + (1 - (1 - p) ** drag) * motion), lift = (p * 2.8 * l + (0.045 + k * 0.1) - gravity * p * p) * s * motion;
      const alpha = (1 - p / life) ** 1.6 * (dust ? 0.45 : apart) * m.fade;
      this.mote(at.x + Math.cos(a) * d, Math.max(0.06, at.y + lift), at.z + Math.sin(a) * d * 0.67, b > 0.57 ? hot : col, (0.11 + (dust ? 0.41 : 0.22) * l) * s, alpha, Math.sin(a) * 1.15 + a * 0.58, dust ? 1 : 0);
      if (!dust && i % 3 === 0) { const rr = d * 0.63, len = s * (0.15 + q * 0.68) * (1 - p), cx = Math.cos(a), cy = Math.sin(a), cz = (l - 0.5) * 0.75; this.ray(at.x + cx * rr, at.y + cy * rr * 0.89, at.z + cz * rr, cx * len, cy * len, cz * len, (0.005 + 0.015 * k) * s, b > 0.5 ? hot : col, alpha * 0.83); }
    }
  }
  /** Motes that circle round a point. */
  orbit(m: Moment, at: P3, n: number, r: number, h: number, c: Color, hot: Color, spin = 3.5, style = 0) {
    const s = m.size;
    for (let i = 0, all = Math.round(n * this.density); i < all; i++) {
      const [a, k, j, l, q, b] = m.dice[i], turn = a + m.t * spin * m.motion + l * m.p * 1.5, rr = r * (0.28 + k * 0.72) * s;
      this.mote(at.x + rr * Math.cos(turn), at.y + (j - 0.5) * h * s, at.z + rr * Math.sin(turn), q > 0.65 ? hot : c, (0.08 + b * 0.18) * s, (0.25 + l * 0.69) * Math.min(1, m.p * 3 + 0.2) * m.fade, turn + 0.75, style);
    }
  }
  /** Prints that have to be sent to the graphics card before they are needed. */
  get textures(): Iterable<Texture> { return this.maps.values(); }
  /** Numbers for the display of the skill lab. */
  get stats(): { motes: number } { return { motes: this.motes.count }; }

  /** Takes the things and their prints away. */
  private clear() {
    for (const s of this.things) { s.mesh.removeFromParent(); s.dispose(); }
    for (const g of [...this.gates, ...this.books, ...this.urns]) { g.group.removeFromParent(); g.dispose(); }
    for (const t of this.maps.values()) t.dispose();
    this.things = []; this.gates = []; this.books = []; this.urns = []; this.box.clear(); this.printed.clear(); this.maps.clear();
  }
  dispose() {
    this.group.removeFromParent(); this.clear();
    for (const s of this.always) s.dispose();
    this.motes.dispose(); this.plane.dispose();
  }
}
