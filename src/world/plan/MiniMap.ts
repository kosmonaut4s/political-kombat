import { type Atlas, OUTSIDE, type Pen, type Sheet, work } from './Atlas';
import { face } from './faces';
import type { Kind } from '../guide/fests';
import { metres, north } from '@/i18n';
import { ARROW, FEST_ICONS, type Layer, LOCK } from './marks';
import type { Sign } from '../guide/ladder';
import { FLIGHTS, inRoom, ROOMS, STAIR } from '../under/area';
import { CAR, type Train } from '../under/trains';
import { LINES } from '../under/net';
import { type Route, trace } from './route';
import { atRim, type Rim } from './sight';
import type { Lit } from './walked';

/** How far somebody gets before the next picture is painted, in metres. */
const LEASH = 50;
/** In pixels: the room around the map for its frame, how much of two corners is cut off, and how far the signs at the rim stay away from it. Whoever plays stands below the middle by this share of the height, because what lies ahead matters more. */
const FRAME = 6, CUT = 16, SIGN = 13, AHEAD = 0.17;
/** Milliseconds between two pictures, and those one of them may take for the next tile. */
const EVERY = 32, SHARE = 2;
const NORTH = '#ffd76a', TURN = Math.PI * 2, NET = 50, FONT = "'Barlow Condensed', 'Arial Narrow', sans-serif";
/** The edge of a sign and its picture. */
const INK: Readonly<Partial<Record<Layer, readonly [string, string]>>> = { still: ['#8b8d96', '#b4b6bd'], arenas: ['#ffb02e', '#ffd76a'], roofs: ['#22cdf5', '#ffe3f3'], stations: ['#4f8dff', '#ffe3f3'], tasks: ['#5dffa9', '#c9ffe2'], files: ['#ffd76a', '#ffd76a'], secrets: ['#b98cff', '#e6d6ff'], places: ['#ff4fae', '#ffe3f3'] };
/** Whatever is too far away is shown at the rim: famous places, and the nearest arena. */
const FAR: readonly Layer[] = ['places', 'still', 'arenas'];

/** The wide map in the corner. It turns with the view and only shifts a picture that was painted before. */
export class MiniMap {
  private readonly c: Pen;
  private signs: { x: number; z: number; layer: Layer; locked: boolean; path: Path2D }[] = [];
  private readonly paths = new Map<string, Path2D>();
  private readonly arrow = new Path2D(ARROW);
  private readonly fests = { pig: new Path2D(FEST_ICONS.pig), files: new Path2D(FEST_ICONS.files), bear: new Path2D(FEST_ICONS.bear), vote: new Path2D(FEST_ICONS.vote), hole: new Path2D(FEST_ICONS.hole) };
  private w = 0;
  private h = 0;
  /** pixels for a metre, and metres from whoever plays to the corner of the map that is furthest away */
  private zoom = 1;
  private sees = 0;
  private ratio = 0;
  private tile: Sheet | null = null;
  private job: { steps: Iterator<void>; sheet: Sheet } | null = null;
  private last = -Infinity;
  /** somebody is below the city: the lines are shown instead of its streets */
  deep = false;
  /** where somebody has brought the light by walking there */
  lit: readonly Lit[] = [];
  /** the trains around the player, while they are down there */
  trains: (() => readonly Train[]) | null = null;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly atlas: Atlas) { this.c = canvas.getContext('2d')!; }

  /** What stands on it from now on. */
  dress(signs: readonly Sign[]) {
    const path = (icon: string) => { let p = this.paths.get(icon); if (!p) this.paths.set(icon, p = new Path2D(icon)); return p; };
    this.signs = signs.map(({ mark: { x, z, layer, icon }, lock }) => ({ x, z, layer, locked: lock !== undefined, path: path(lock === undefined ? icon : LOCK) }));
  }

  /** The size of the canvas in CSS pixels. */
  resize(w: number, h: number) {
    this.w = w; this.h = h; this.ratio = Math.min(devicePixelRatio, 3);
    this.canvas.width = Math.round(w * this.ratio); this.canvas.height = Math.round(h * this.ratio);
    // on a phone the streets do not become thinner than this: it sees less far there
    this.zoom = Math.max(0.42, Math.sqrt(w * h) / 330); this.sees = Math.hypot(w / 2, h * (0.5 + AHEAD)) / this.zoom;
    this.tile = this.job = null; this.last = -Infinity;
  }

  /** `heading` is where the body looks, `yaw` where the eyes do; `people` are the opponents, `beaten` those who have lost already, `fellows` everybody else who plays, `robots` whoever helps, `goal` where one of them leads to, `fest` where something happens for everybody, and `way` the route somebody follows. */
  draw(x: number, z: number, heading: number, yaw: number, time: number, people: readonly { id: string; x: number; z: number }[], beaten: readonly string[], fellows: readonly { x: number; z: number }[] = [], robots: readonly { x: number; z: number; there: boolean }[] = [], goal: { x: number; z: number } | null = null, fest: { x: number; z: number; kind: Kind } | null = null, way: { route: Route | null; at: number } | null = null) {
    if (this.ratio !== Math.min(devicePixelRatio, 3)) this.resize(this.w, this.h);
    const { c, w, h, ratio, zoom } = this, half = this.sees + LEASH + 10;
    if (time - this.last < EVERY || h <= 4 * FRAME) return;
    this.last = time;
    const aim = this.job?.sheet ?? this.tile;
    if (!aim || Math.max(Math.abs(x - aim.x), Math.abs(z - aim.z)) > LEASH) {
      const sheet: Sheet = { canvas: document.createElement('canvas'), x, z, zoom, w: 2 * half * zoom, h: 2 * half * zoom };
      this.job = { sheet, steps: this.atlas.paint(sheet, ratio) };
    }
    if (this.job && work(this.job.steps, SHARE)) { if (this.tile) this.tile.canvas.width = 0; this.tile = this.job.sheet; this.job = null; }

    const turn = yaw + Math.PI, sin = Math.sin(turn), cos = Math.cos(turn), disc = (px: number, py: number, s: number) => { c.beginPath(); c.arc(px, py, s, 0, TURN); };
    // everything is measured from whoever plays: to both sides, up and down to the frame, and a little less for what stands at it
    const side = w / 2 - FRAME, mid = h * (0.5 + AHEAD), up = mid - FRAME, down = h - mid - FRAME, rim: Rim = { side: side - SIGN, up: up - SIGN, down: down - SIGN };
    const frame = (o: number) => { const a = side + o, t = up + o, b = down + o, k = CUT + o * 0.41; c.beginPath(); c.moveTo(-a + k, -t); c.lineTo(a, -t); c.lineTo(a, b - k); c.lineTo(a - k, b); c.lineTo(-a, b); c.lineTo(-a, -t + k); c.closePath(); };
    c.setTransform(ratio, 0, 0, ratio, (w / 2) * ratio, mid * ratio); c.clearRect(-w / 2, -mid, w, h);
    c.save(); frame(0); c.fillStyle = OUTSIDE; c.fill(); c.clip(); c.save(); c.rotate(turn);
    const { tile } = this;
    if (this.deep) this.lines(x, z, zoom, half); else if (tile) c.drawImage(tile.canvas, (tile.x - x) * zoom - tile.w / 2, (tile.z - z) * zoom - tile.h / 2, tile.w, tile.h);
    if (!this.deep) for (const l of this.lit) c.drawImage(l.canvas, (l.x - x) * zoom, (l.z - z) * zoom, l.w * zoom, l.h * zoom);
    if (way?.route && !this.deep) { c.scale(zoom, zoom); c.translate(-x, -z); trace(c, way.route, 0.8 / zoom, way.at); }
    // a net with a mesh of fifty metres lies on the city and turns with it
    c.beginPath(); for (let i = -Math.ceil(this.sees / NET); i <= Math.ceil(this.sees / NET); i++) { const u = (i * NET - (x % NET)) * zoom, v = (i * NET - (z % NET)) * zoom, l = this.sees * zoom + NET; c.moveTo(u, -l); c.lineTo(u, l); c.moveTo(-l, v); c.lineTo(l, v); }
    c.lineWidth = 1; c.strokeStyle = 'rgb(120 220 255 / 0.1)'; c.stroke(); c.restore();

    // what the eyes see, rings that tell how far it is, and darkness towards the edges
    const view = c.createRadialGradient(0, 0, 0, 0, 0, up);
    view.addColorStop(0, 'rgb(150 235 255 / 0.4)'); view.addColorStop(1, 'rgb(150 235 255 / 0.02)');
    c.fillStyle = view; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, up, -Math.PI / 2 - 0.56, -Math.PI / 2 + 0.56); c.fill();
    c.strokeStyle = 'rgb(150 235 255 / 0.16)'; for (const m of [50, 100]) { disc(0, 0, m * zoom); c.stroke(); }
    const edge = c.createRadialGradient(0, -h * AHEAD, h * 0.42, 0, -h * AHEAD, w * 0.56);
    edge.addColorStop(0, 'rgb(7 5 15 / 0)'); edge.addColorStop(1, 'rgb(7 5 15 / 0.78)');
    c.fillStyle = edge; c.fillRect(-side, -up, 2 * side, up + down); c.restore();

    // the frame: a dark seam, a tube of light, and two corners in the other colour
    frame(2); c.lineWidth = 5; c.strokeStyle = 'rgb(7 5 15 / 0.88)'; c.stroke();
    frame(0); c.lineWidth = 6; c.strokeStyle = 'rgb(34 205 245 / 0.16)'; c.stroke(); c.lineWidth = 1.5; c.strokeStyle = '#22cdf5'; c.stroke();
    const arm = Math.min(34, h * 0.24), out = 3.5, s0 = side + out, k0 = CUT + 1.4;
    c.lineWidth = 2; c.strokeStyle = '#ff3ea5'; c.beginPath(); c.moveTo(-s0, -up - out + k0 + arm); c.lineTo(-s0, -up - out + k0); c.lineTo(-s0 + k0, -up - out); c.lineTo(-s0 + k0 + arm, -up - out);
    c.moveTo(s0, down + out - k0 - arm); c.lineTo(s0, down + out - k0); c.lineTo(s0 - k0, down + out); c.lineTo(s0 - k0 - arm, down + out); c.stroke();
    // east, south and west are strokes on the frame
    c.strokeStyle = NORTH; for (let i = 1; i < 4; i++) { const a = turn - Math.PI / 2 + (i * TURN) / 4, at = atRim(Math.cos(a) * 1e4, Math.sin(a) * 1e4, { side, up, down }), b = atRim(at.x * 2, at.y * 2, { side: side - 6, up: up - 6, down: down - 6 }); c.beginPath(); c.moveTo(at.x, at.y); c.lineTo(b.x, b.y); c.stroke(); }

    const big = Math.max(0.62, Math.min(0.8, h / 250));
    // of the arenas out of sight only the nearest one is shown at the rim
    const away = (m: { x: number; z: number }) => Math.hypot(m.x - x, m.z - z), ring = this.signs.filter((m) => m.layer === 'arenas' && !m.locked).sort((a, b) => away(a) - away(b))[0];
    if (!this.deep) for (const m of this.signs) {
      const dx = (m.x - x) * zoom, dz = (m.z - z) * zoom, at = atRim(dx * cos - dz * sin, dx * sin + dz * cos, rim), s = (at.far ? 0.82 : 1) * big;
      if (at.far && (m.locked || !FAR.includes(m.layer) || (m.layer === 'arenas' && m !== ring))) continue;
      const [edge, ink] = m.locked ? ['#6f6a8c', '#a9a4c4'] : INK[m.layer]!;
      c.save(); c.translate(at.x, at.y); c.globalAlpha = at.far ? 0.6 : 1;
      c.fillStyle = 'rgb(10 6 24 / 0.88)'; disc(0, 0, 12.5 * s); c.fill();
      c.lineWidth = 1.2; c.strokeStyle = edge; c.stroke();
      c.scale(s * 0.68, s * 0.68); c.translate(-12, -12); c.fillStyle = ink; c.fill(m.path);
      c.restore();
    }

    // of those who are further away only the next one to beat is shown, at the rim: fifteen faces there would hide everything
    const near = people.map((p) => { const dx = (p.x - x) * zoom, dz = (p.z - z) * zoom; return { id: p.id, d: Math.hypot(dx, dz), at: atRim(dx * cos - dz * sin, dx * sin + dz * cos, rim) }; }).sort((a, b) => b.d - a.d), far = near.filter((p) => p.at.far), next = far.findLast((p) => !beaten.includes(p.id)) ?? far.at(-1);
    if (!this.deep) for (const p of near) {
      if (p.at.far && p !== next) continue;
      const { at } = p, s = (at.far ? 12 : 14) * big;
      c.globalAlpha = at.far ? 0.85 : 1; c.drawImage(face(p.id, beaten.includes(p.id)), at.x - s, at.y - s, 2 * s, 2 * s);
    }
    c.globalAlpha = 1;
    for (const p of fellows) {
      const dx = (p.x - x) * zoom, dz = (p.z - z) * zoom, at = atRim(dx * cos - dz * sin, dx * sin + dz * cos, rim);
      c.fillStyle = '#5dffa9'; c.lineWidth = 2; c.strokeStyle = '#0b0818'; disc(at.x, at.y, at.far ? 3.5 : 5); c.fill(); c.stroke();
    }

    if (!this.deep) for (const p of robots) {
      const dx = (p.x - x) * zoom, dz = (p.z - z) * zoom, at = atRim(dx * cos - dz * sin, dx * sin + dz * cos, rim); if (!p.there || at.far) continue;
      c.fillStyle = '#7df3ff'; c.lineWidth = 2; c.strokeStyle = '#0b0818'; c.beginPath(); c.rect(at.x - 4, at.y - 4, 8, 8); c.fill(); c.stroke();
    }
    if (fest && !this.deep) {
      const dx = (fest.x - x) * zoom, dz = (fest.z - z) * zoom, at = atRim(dx * cos - dz * sin, dx * sin + dz * cos, rim), s = (at.far ? 11 : 13) * big;
      c.fillStyle = '#2a1602'; c.lineWidth = 2; c.strokeStyle = '#ffb640'; disc(at.x, at.y, s + Math.sin(time / 160) * 1.2); c.fill(); c.stroke();
      c.save(); c.translate(at.x, at.y); c.scale(s / 15, s / 15); c.translate(-12, -12.5); c.fillStyle = '#ffb640'; c.fill(this.fests[fest.kind], 'evenodd'); c.restore();
    }
    if (goal) {
      const dx = (goal.x - x) * zoom, dz = (goal.z - z) * zoom, at = atRim(dx * cos - dz * sin, dx * sin + dz * cos, rim);
      c.lineWidth = 3; c.strokeStyle = NORTH; disc(at.x, at.y, 9 + Math.sin(time / 180) * 2); c.stroke(); c.fillStyle = NORTH; disc(at.x, at.y, 3.5); c.fill();
      // and how far it is, in the free corner
      const says = metres(Math.hypot(goal.x - x, goal.z - z));
      c.font = `700 ${h < 110 ? 11 : 14}px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = 'rgb(7 5 15 / 0.9)'; c.strokeText(says, -side + 7, down - 7); c.fillText(says, -side + 7, down - 7);
    }

    const { x: nx, y: ny } = atRim(sin * 1e4, -cos * 1e4, { side: side - 1, up: up - 1, down: down - 1 });
    c.fillStyle = '#0b0818'; c.beginPath(); c.moveTo(nx, ny - 10); c.lineTo(nx + 10, ny); c.lineTo(nx, ny + 10); c.lineTo(nx - 10, ny); c.closePath(); c.fill(); c.lineWidth = 1.2; c.strokeStyle = NORTH; c.stroke();
    c.fillStyle = NORTH; c.font = `800 11px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(north(), nx, ny + 0.8);

    c.save(); c.rotate(yaw - heading); c.scale(big, big); c.translate(-12, -13.5);
    c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = '#0b0818'; c.stroke(this.arrow); c.fillStyle = NORTH; c.fill(this.arrow);
    c.restore();
  }

  /** Halls, tunnels and the stairs up, in metres around the middle. */
  private lines(x: number, z: number, zoom: number, half: number) {
    const { c } = this; c.save(); c.scale(zoom, zoom); c.translate(-x, -z); c.fillStyle = '#0a0918'; c.fillRect(x - half, z - half, 2 * half, 2 * half); c.lineCap = 'butt';
    for (const hall of [false, true]) for (const r of ROOMS) {
      if (!!r.id !== hall) continue; const colour = LINES.find((l) => l.id === r.line)!.colour; c.beginPath(); c.moveTo(...inRoom(r, -r.long, 0)); c.lineTo(...inRoom(r, r.long, 0));
      c.globalAlpha = hall ? 0.95 : 0.55; c.lineWidth = r.wide * (hall ? 2.6 : 1.5); c.strokeStyle = colour; c.stroke(); if (hall) { c.lineWidth = r.wide * 2; c.strokeStyle = '#17132e'; c.stroke(); }
    }
    c.globalAlpha = 1; c.fillStyle = '#fff'; for (const { hall, s } of FLIGHTS) { const [px, pz] = inRoom(hall, s * (STAIR.from + 4), 0); c.beginPath(); c.arc(px, pz, 4.5, 0, TURN); c.fill(); }
    c.strokeStyle = '#ffc21a'; c.lineWidth = 5; for (const t of this.trains?.() ?? []) for (const o of t.cars) { const s = Math.sin(o.yaw) * CAR.long, k = Math.cos(o.yaw) * CAR.long; c.beginPath(); c.moveTo(o.x - s, o.z - k); c.lineTo(o.x + s, o.z + k); c.stroke(); }
    c.restore();
  }

  dispose() { for (const s of [this.tile, this.job?.sheet]) if (s) s.canvas.width = 0; this.tile = this.job = null; this.canvas.width = 0; }
}
