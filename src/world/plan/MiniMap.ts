import { type Atlas, OUTSIDE, type Pen, type Sheet, work } from './Atlas';
import { face } from './faces';
import type { Kind } from '../guide/fests';
import { ARROW, FEST_ICONS, type Layer, LOCK } from './marks';
import type { Sign } from '../guide/ladder';
import { FLIGHTS, inRoom, ROOMS, STAIR } from '../under/area';
import { CAR, type Train } from '../under/trains';
import { LINES } from '../under/net';
import { type Route, trace } from './route';
import { atRim } from './sight';
import type { Lit } from './walked';

/** Metres from the middle to the rim, how far somebody gets before the next picture is painted, and how much of the city it shows to every side. */
const SEES = 120, LEASH = 50, HALF = SEES + LEASH + 40;
/** Milliseconds between two pictures, and those one of them may take for the next tile. */
const EVERY = 32, SHARE = 2;
const NORTH = '#ffd76a', TURN = Math.PI * 2;
/** The edge of a sign and its picture. */
const INK: Readonly<Partial<Record<Layer, readonly [string, string]>>> = { still: ['#8b8d96', '#b4b6bd'], arenas: ['#ffb02e', '#ffd76a'], roofs: ['#22cdf5', '#ffe3f3'], stations: ['#4f8dff', '#ffe3f3'], tasks: ['#5dffa9', '#c9ffe2'], files: ['#ffd76a', '#ffd76a'], secrets: ['#b98cff', '#e6d6ff'], places: ['#ff4fae', '#ffe3f3'] };
/** Whatever is too far away is shown at the rim: famous places, and the nearest arena. */
const FAR: readonly Layer[] = ['places', 'still', 'arenas'];

/** The round map in the corner. It turns with the view and only shifts a picture that was painted before. */
export class MiniMap {
  private readonly c: Pen;
  private signs: { x: number; z: number; layer: Layer; locked: boolean; path: Path2D }[] = [];
  private readonly paths = new Map<string, Path2D>();
  private readonly arrow = new Path2D(ARROW);
  private readonly fests = { pig: new Path2D(FEST_ICONS.pig), files: new Path2D(FEST_ICONS.files), bear: new Path2D(FEST_ICONS.bear) };
  private r = 0;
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

  /** `side` is that of the canvas in CSS pixels. */
  resize(side: number) {
    this.r = side / 2; this.ratio = Math.min(devicePixelRatio, 3);
    this.canvas.width = this.canvas.height = Math.round(side * this.ratio);
    this.tile = this.job = null; this.last = -Infinity;
  }

  /** `heading` is where the body looks, `yaw` where the eyes do; `people` are the opponents, `beaten` those who have lost already, `fellows` everybody else who plays, `robots` whoever helps, `goal` where one of them leads to, `fest` where something happens for everybody, and `way` the route somebody follows. */
  draw(x: number, z: number, heading: number, yaw: number, time: number, people: readonly { id: string; x: number; z: number }[], beaten: readonly string[], fellows: readonly { x: number; z: number }[] = [], robots: readonly { x: number; z: number; there: boolean }[] = [], goal: { x: number; z: number } | null = null, fest: { x: number; z: number; kind: Kind } | null = null, way: { route: Route | null; at: number } | null = null) {
    if (this.ratio !== Math.min(devicePixelRatio, 3)) this.resize(this.r * 2);
    const { c, r, ratio } = this, rim = r - 11;
    if (time - this.last < EVERY || rim <= 0) return;
    this.last = time;
    const zoom = rim / SEES, aim = this.job?.sheet ?? this.tile;
    if (!aim || Math.max(Math.abs(x - aim.x), Math.abs(z - aim.z)) > LEASH) {
      const sheet: Sheet = { canvas: document.createElement('canvas'), x, z, zoom, w: 2 * HALF * zoom, h: 2 * HALF * zoom };
      this.job = { sheet, steps: this.atlas.paint(sheet, ratio) };
    }
    if (this.job && work(this.job.steps, SHARE)) { if (this.tile) this.tile.canvas.width = 0; this.tile = this.job.sheet; this.job = null; }

    const turn = yaw + Math.PI, sin = Math.sin(turn), cos = Math.cos(turn), disc = (px: number, py: number, s: number) => { c.beginPath(); c.arc(px, py, s, 0, TURN); };
    c.setTransform(ratio, 0, 0, ratio, r * ratio, r * ratio); c.clearRect(-r, -r, 2 * r, 2 * r);
    c.save(); disc(0, 0, rim); c.fillStyle = OUTSIDE; c.fill(); c.clip(); c.rotate(turn);
    const { tile } = this;
    if (this.deep) this.lines(x, z, zoom); else if (tile) c.drawImage(tile.canvas, (tile.x - x) * zoom - tile.w / 2, (tile.z - z) * zoom - tile.h / 2, tile.w, tile.h);
    if (!this.deep) for (const l of this.lit) c.drawImage(l.canvas, (l.x - x) * zoom, (l.z - z) * zoom, l.w * zoom, l.h * zoom);
    if (way?.route && !this.deep) { c.scale(zoom, zoom); c.translate(-x, -z); trace(c, way.route, 0.8 / zoom, way.at); }
    c.restore();

    const view = c.createRadialGradient(0, 0, 0, 0, 0, rim * 0.72);
    view.addColorStop(0, 'rgb(190 240 255 / 0.42)'); view.addColorStop(1, 'rgb(190 240 255 / 0)');
    c.fillStyle = view; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, rim, -Math.PI / 2 - 0.52, -Math.PI / 2 + 0.52); c.fill();
    const edge = c.createRadialGradient(0, 0, rim * 0.72, 0, 0, rim);
    edge.addColorStop(0, 'rgb(7 5 15 / 0)'); edge.addColorStop(1, 'rgb(7 5 15 / 0.72)');
    c.fillStyle = edge; disc(0, 0, rim); c.fill();

    // the rim, with a stroke for every quarter of a right angle
    c.lineWidth = 5; c.strokeStyle = 'rgb(7 5 15 / 0.85)'; disc(0, 0, rim + 2); c.stroke();
    c.lineWidth = 1.5; c.strokeStyle = '#22cdf5'; disc(0, 0, rim); c.stroke();
    c.lineWidth = 1; c.strokeStyle = 'rgb(255 62 165 / 0.75)'; disc(0, 0, rim + 4); c.stroke();
    for (let i = 1; i < 16; i++) { const a = turn - Math.PI / 2 + (i * TURN) / 16, u = Math.cos(a), v = Math.sin(a), long = i % 4 ? 3 : 6; c.strokeStyle = i % 4 ? 'rgb(34 205 245 / 0.6)' : NORTH; c.beginPath(); c.moveTo(u * (rim - long), v * (rim - long)); c.lineTo(u * rim, v * rim); c.stroke(); }

    const big = Math.max(0.62, Math.min(0.8, r / 125));
    // of the arenas out of sight only the nearest one is shown at the rim
    const away = (m: { x: number; z: number }) => Math.hypot(m.x - x, m.z - z), ring = this.signs.filter((m) => m.layer === 'arenas' && !m.locked).sort((a, b) => away(a) - away(b))[0];
    if (!this.deep) for (const m of this.signs) {
      const dx = (m.x - x) * zoom, dz = (m.z - z) * zoom, at = atRim(dx * cos - dz * sin, dx * sin + dz * cos, rim - 13), s = (at.far ? 0.82 : 1) * big;
      if (at.far && (m.locked || !FAR.includes(m.layer) || (m.layer === 'arenas' && m !== ring))) continue;
      const [edge, ink] = m.locked ? ['#6f6a8c', '#a9a4c4'] : INK[m.layer]!;
      c.save(); c.translate(at.x, at.y); c.globalAlpha = at.far ? 0.6 : 1;
      c.fillStyle = 'rgb(10 6 24 / 0.88)'; disc(0, 0, 12.5 * s); c.fill();
      c.lineWidth = 1.2; c.strokeStyle = edge; c.stroke();
      c.scale(s * 0.68, s * 0.68); c.translate(-12, -12); c.fillStyle = ink; c.fill(m.path);
      c.restore();
    }

    // of those who are further away only the next one to beat is shown, at the rim: fifteen faces there would hide everything
    const near = people.map((p) => ({ id: p.id, dx: (p.x - x) * zoom, dz: (p.z - z) * zoom, d: Math.hypot(p.x - x, p.z - z) * zoom })).sort((a, b) => b.d - a.d), reach = rim - 13, far = near.filter((p) => p.d > reach), next = far.findLast((p) => !beaten.includes(p.id)) ?? far.at(-1);
    if (!this.deep) for (const p of near) {
      if (p.d > reach && p !== next) continue;
      const at = atRim(p.dx * cos - p.dz * sin, p.dx * sin + p.dz * cos, reach), s = (at.far ? 12 : 14) * big;
      c.globalAlpha = at.far ? 0.85 : 1; c.drawImage(face(p.id, beaten.includes(p.id)), at.x - s, at.y - s, 2 * s, 2 * s);
    }
    c.globalAlpha = 1;
    for (const p of fellows) {
      const dx = (p.x - x) * zoom, dz = (p.z - z) * zoom, at = atRim(dx * cos - dz * sin, dx * sin + dz * cos, reach);
      c.fillStyle = '#5dffa9'; c.lineWidth = 2; c.strokeStyle = '#0b0818'; disc(at.x, at.y, at.far ? 3.5 : 5); c.fill(); c.stroke();
    }

    if (!this.deep) for (const p of robots) {
      const dx = (p.x - x) * zoom, dz = (p.z - z) * zoom; if (!p.there || Math.hypot(dx, dz) > reach) continue;
      c.fillStyle = '#7df3ff'; c.lineWidth = 2; c.strokeStyle = '#0b0818'; c.beginPath(); c.rect(dx * cos - dz * sin - 4, dx * sin + dz * cos - 4, 8, 8); c.fill(); c.stroke();
    }
    if (fest && !this.deep) {
      const dx = (fest.x - x) * zoom, dz = (fest.z - z) * zoom, at = atRim(dx * cos - dz * sin, dx * sin + dz * cos, reach), s = (at.far ? 11 : 13) * big;
      c.fillStyle = '#2a1602'; c.lineWidth = 2; c.strokeStyle = '#ffb640'; disc(at.x, at.y, s + Math.sin(time / 160) * 1.2); c.fill(); c.stroke();
      c.save(); c.translate(at.x, at.y); c.scale(s / 15, s / 15); c.translate(-12, -12.5); c.fillStyle = '#ffb640'; c.fill(this.fests[fest.kind], 'evenodd'); c.restore();
    }
    if (goal) {
      const dx = (goal.x - x) * zoom, dz = (goal.z - z) * zoom, at = atRim(dx * cos - dz * sin, dx * sin + dz * cos, reach);
      c.lineWidth = 3; c.strokeStyle = NORTH; disc(at.x, at.y, 9 + Math.sin(time / 180) * 2); c.stroke(); c.fillStyle = NORTH; disc(at.x, at.y, 3.5); c.fill();
    }

    const nx = sin * (rim + 2), ny = -cos * (rim + 2);
    c.fillStyle = '#0b0818'; disc(nx, ny, 8); c.fill(); c.lineWidth = 1.2; c.strokeStyle = NORTH; c.stroke();
    c.fillStyle = NORTH; c.font = "800 11px 'Barlow Condensed', 'Arial Narrow', sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', nx, ny + 0.8);

    c.save(); c.rotate(yaw - heading); c.scale(big, big); c.translate(-12, -13.5);
    c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = '#0b0818'; c.stroke(this.arrow); c.fillStyle = NORTH; c.fill(this.arrow);
    c.restore();
  }

  /** Halls, tunnels and the stairs up, in metres around the middle. */
  private lines(x: number, z: number, zoom: number) {
    const { c } = this; c.save(); c.scale(zoom, zoom); c.translate(-x, -z); c.fillStyle = '#0a0918'; c.fillRect(x - HALF, z - HALF, 2 * HALF, 2 * HALF); c.lineCap = 'butt';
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
