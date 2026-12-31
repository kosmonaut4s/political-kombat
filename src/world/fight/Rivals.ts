import { CanvasTexture, Group, type Object3D, PerspectiveCamera, Scene, Sprite, SpriteMaterial, SRGBColorSpace, WebGLRenderTarget } from 'three';
import { identityTransform } from '@/game/animation/Body';
import { buildFighterDef } from '@/game/characters/derive';
import { getCharacter, hudName } from '@/game/characters/roster';
import { createFighter } from '@/game/combat/sim';
import type { FighterState } from '@/game/combat/types';
import { pruneModels } from '@/game/engine/assets';
import { FighterView } from '@/game/rendering/FighterView';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { tr } from '@/i18n';
import { useSettings } from '@/store/settings';
import type { Ground } from '../core/Ground';
import { type Rival, RIVALS, turnover } from './rivalList';
import { nearMemorial } from './spot';

/** Metres within which somebody turns to the player, within which their name can be read, and from which on every third picture of them is enough. */
const AWARE = 12, NAMED = 30, COARSE = 25;
/** Radians a second; seconds on the knees after a defeat, and between two looks at who is near; seconds until a figure that did not arrive is asked for again. */
const TURN = 2.4, DOWN = 6, LOOK = 0.25, AGAIN = 20;
/** Height of a name in metres, at the largest distance. */
export const SIGN = 1.3;
const round = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** A name as a neon sign. Its size is that at the largest distance; nearer it is drawn smaller. */
export function sign(text: string, color: string, below?: string): Sprite {
  const el = document.createElement('canvas'), c = el.getContext('2d')!, font = "italic 800 88px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  Object.assign(c, { font, letterSpacing: '5px' }); const wide = c.measureText(text).width, small = font.replace('88px', '46px'); c.font = small; el.width = Math.ceil(Math.max(wide, below ? c.measureText(below).width : 0)) + 72; el.height = below ? 200 : 144; // which forgets all of it again
  Object.assign(c, { font, letterSpacing: '5px', textAlign: 'center', textBaseline: 'middle', lineJoin: 'round', shadowColor: color, shadowBlur: 30, strokeStyle: '#0a0b12', lineWidth: 16, fillStyle: '#eef2ff' });
  // the glow lies around a dark edge: without it the bloom makes one bright spot of all letters
  for (let i = 0; i < 3; i++) c.strokeText(text, el.width / 2, 76);
  c.shadowBlur = 0; c.fillText(text, el.width / 2, 76);
  if (below) { c.font = small; c.lineWidth = 12; c.fillStyle = '#ffd76a'; c.strokeText(below, el.width / 2, 162); c.fillText(below, el.width / 2, 162); }
  const map = new CanvasTexture(el), s = new Sprite(new SpriteMaterial({ map, depthWrite: false, fog: false, transparent: true }));
  map.colorSpace = SRGBColorSpace; s.center.set(0.5, 0); s.userData.wide = el.width / el.height; s.userData.high = el.height / 144;
  return s;
}

/** Has the graphics chip get everything ready for a figure that the city has already put its light on. */
export async function warm(gr: GameRenderer, lift: Object3D): Promise<void> {
  let top = lift;
  while (top.parent) top = top.parent;
  // the world is not drawn straight onto the screen, and other colours need other programs
  const target = new WebGLRenderTarget(1, 1), old = gr.gl.getRenderTarget();
  gr.gl.setRenderTarget(target);
  const ready = gr.prepare(lift, new PerspectiveCamera(), top instanceof Scene ? top : undefined);
  gr.gl.setRenderTarget(old); target.dispose();
  await ready;
}

/** A figure that stands somewhere. `Walker` is for one that goes: the body is left believing that its floor is at height 0 here as well, and lifted afterwards. */
class Figure {
  private readonly lift = new Group();
  private readonly name: Sprite;
  private readonly state: FighterState;
  private readonly xf = identityTransform();
  private clip = 'stand';
  private from = 0;
  private heading: number;
  private y = 0;
  /** seconds since the body has moved; none at all for one that has only just come */
  private owed: number | null = null;
  private pictures = 0;
  /** can be drawn without everything having to wait for the graphics chip */
  awake = false;

  constructor(readonly view: FighterView, root: Object3D, heading: number) {
    this.state = createFighter(view.def, 0); this.state.x = 0; this.heading = heading;
    this.name = sign(hudName(view.cfg, useSettings.getState().game.fictional, tr), view.cfg.accent);
    view.addTo(this.lift); this.visible = false; root.add(this.lift, this.name);
  }
  set visible(on: boolean) { this.lift.visible = this.name.visible = on; }

  /** To be called in every picture until it is awake. The city puts its light on a figure with the first one, and only then it is known what the graphics chip has to get ready. */
  wake(gr: GameRenderer) {
    if (++this.pictures !== 2) return;
    void warm(gr, this.lift).then(() => { this.awake = true; });
  }

  /** `d`: metres to the player, who is at x and z. */
  update(dt: number, time: number, at: Rival, ground: Ground, x: number, z: number, d: number, down: boolean, skip: boolean) {
    const { view: v, xf, state: f, lift, name } = this, near = d < AWARE, high = v.height + 0.2, k = Math.max(0.3, Math.min(1, (d + 3) / NAMED));
    this.y = ground.height(at.x, at.z) ?? this.y;
    this.visible = true; name.visible = d < NAMED && !down;
    name.position.set(at.x, this.y + high, at.z); name.scale.set(SIGN * k * (name.userData.wide as number), SIGN * k, 1);
    const passed = (this.owed ?? 0) + dt;
    if (skip && this.owed !== null) { this.owed = passed; return; }
    this.owed = 0;
    // whoever has just lost is on the knees already when the world is seen again
    if (down !== (this.clip === 'kneel')) { this.clip = down ? 'kneel' : 'stand'; this.from = down ? time - 1 : time; }
    if (!down) { const turn = round((near ? Math.atan2(x - at.x, z - at.z) : at.heading) - this.heading), most = TURN * passed; this.heading = round(this.heading + Math.max(-most, Math.min(most, turn))); }
    const eyes = near && !down ? { x, z } : { x: at.x + Math.sin(this.heading) * 4, z: at.z + Math.cos(this.heading) * 4 };
    lift.position.y = 0; lift.matrixWorld.identity();
    xf.x = at.x; xf.z = at.z; xf.yaw = round(this.heading - (v.direction * Math.PI) / 2);
    v.update({
      prev: f, cur: f, alpha: 1, df: passed * 60, dt: passed, time, freeze: 0, target: { ...eyes, eye: down ? 0.4 : v.eye }, look: 0.35,
      scene: { clip: this.clip, frame: (time - this.from) * 60 }, transform: xf, face: down ? { pain: 0.4 } : near ? { angry: 0.35 } : { angry: 0.1 },
    });
    lift.position.y = this.y;
  }

  dispose() {
    const { material } = this.name;
    this.name.removeFromParent(); material.map!.dispose(); material.dispose(); this.view.dispose(); this.lift.removeFromParent();
  }
}

interface Entry { readonly home: Rival; now: Rival; figure: Figure | null; /** arrived, but not in the picture yet */ ready: FighterView | null; /** on its way */ loading: boolean; hidden: boolean; /** until when they are on their knees, and until when nobody asks for them */ down: number; rest: number; d: number }
const there = (e: Entry): boolean => !!e.figure || !!e.ready || e.loading;

/** The opponents in the city: figures are fetched when the player comes near and given back when he goes. Nobody runs into them. */
export class Rivals {
  private readonly all: Entry[];
  private time = 0;
  private look = 0;
  private picture = 0;
  private busy = false;
  private gone = false;

  constructor(private readonly gr: GameRenderer, private readonly root: Object3D, private readonly ground: Ground, list: readonly Rival[] = RIVALS) {
    this.all = list.map((r) => ({ home: r, now: r, figure: null, ready: null, loading: false, hidden: false, down: 0, rest: 0, d: Infinity }));
  }

  private get most(): number { return this.gr.quality.id === 'LOW' ? 2 : 3; }
  private find(id: string): Entry | undefined { return this.all.find((e) => e.home.id === id); }

  update(dt: number, x: number, z: number) {
    this.time += dt; this.picture++;
    for (const e of this.all) e.d = Math.hypot(e.now.x - x, e.now.z - z);
    if ((this.look -= dt) <= 0) { this.look = LOOK; this.change(); }
    for (const [i, e] of this.all.entries()) {
      if (!e.figure || e.hidden) continue;
      if (e.figure.awake) e.figure.update(dt, this.time, e.now, this.ground, x, z, e.d, this.time < e.down, e.d > COARSE && (this.picture + i) % 3 > 0); else e.figure.wake(this.gr);
    }
  }

  /** One figure comes or goes, never two at once: the picture of the city looks for new ones only when their number is another. */
  private change() {
    const come = this.all.find((e) => e.ready);
    if (come) { come.figure = new Figure(come.ready!, this.root, come.now.heading); come.ready = null; return; }
    const { fetch, drop } = turnover(this.all.filter((e) => !e.hidden && (there(e) || this.time >= e.rest)).map((e) => ({ id: e.home.id, d: e.d, there: there(e) })), this.most);
    if (drop) this.drop(this.find(drop)!); else if (fetch && !this.busy) void this.fetch(this.find(fetch)!);
  }
  private async fetch(e: Entry) {
    const { gr } = this, c = getCharacter(e.home.id);
    this.busy = e.loading = true;
    let v: FighterView | null = null;
    try {
      v = await FighterView.load(c, buildFighterDef(c), 0, 1, gr.quality);
      if (!this.gone && e.loading) await gr.upload(v.model.textures);
    } catch { e.rest = this.time + AGAIN; }
    if (v && !this.gone && e.loading) e.ready = v; else v?.dispose();
    this.busy = e.loading = false;
  }
  private drop(e: Entry) {
    e.figure?.dispose(); e.ready?.dispose(); e.figure = e.ready = null; e.loading = false; e.now = e.home; e.down = 0;
    pruneModels([]);
  }

  /** Whether somebody who can be seen from here is still on the way. */
  get waits(): boolean { return this.busy || this.all.some((e) => !!e.ready || (!!e.figure && !e.figure.awake && !e.hidden)); }
  /** Where everybody is at the moment, for the map. */
  get places(): Rival[] { return this.all.map((e) => e.now); }
  /** Whoever can be challenged within reach; the nearest one. The same object as long as they stay where they are. */
  nearest(x: number, z: number, reach: number): Rival | null {
    let best: Rival | null = null, least = reach;
    for (const e of this.all) {
      if (!e.figure?.awake || e.hidden || this.time < e.down) continue;
      const d = Math.hypot(e.now.x - x, e.now.z - z);
      if (d < least) { best = e.now; least = d; }
    }
    return best;
  }
  /** Out of the picture, for instance while they fight in it. */
  hide(id: string) { const e = this.find(id); if (!e) return; e.hidden = true; if (e.figure) e.figure.visible = false; }
  /** Everybody out of the picture, while something is played in it. They are back with the next one of the world, except for whoever is hidden. */
  onAway: (() => void) | null = null;
  away() { this.onAway?.(); for (const e of this.all) if (e.figure) e.figure.visible = false; }
  /** Back again, somewhere else if wanted, and on their knees for a while if they have lost. */
  show(id: string, at?: { x: number; z: number; heading: number }, down = false) {
    const e = this.find(id);
    if (!e) return;
    e.hidden = false; e.down = down ? this.time + DOWN : 0;
    if (at) e.now = { ...e.home, x: at.x, z: at.z, heading: at.heading };
  }
  /** Has a fighter come here, wherever they are. Nothing happens near the memorial. */
  call(fighterId: string, x: number, z: number, heading: number) {
    const e = this.find(fighterId), others = this.all.filter((o) => o !== e && there(o));
    if (!e || nearMemorial(x, z)) return;
    this.show(fighterId, { x, z, heading });
    e.d = e.rest = this.look = 0;
    // whoever is called gets the place of the one who is furthest away
    if (!there(e) && others.length >= this.most) this.drop(others.reduce((a, b) => (b.d > a.d ? b : a)));
  }
  /** Everybody goes back to where they belong. */
  clear() { for (const e of this.all) { e.now = e.home; e.down = 0; } }

  dispose() { if (this.gone) return; this.gone = true; for (const e of this.all) this.drop(e); }
}
