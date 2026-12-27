import { Color, CylinderGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { Btn } from '@/game/combat/types';
import { loadMotion } from '@/game/animation/motion';
import { getCharacter } from '@/game/characters/roster';
import { handFiles } from '@/game/characters/hands';
import { sculptPictures } from '@/game/characters/sculpt';
import { fetchAhead } from '@/game/engine/assets';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import type { QualityId, QualityProfile } from '@/game/rendering/quality';
import { Bout, type BoutOptions, type Sound } from './Bout';
import type { Framing, Room } from './CameraDirector';
import { beams, type BeamSet } from '@/game/arenas/kitCity';
import { Disposer } from '@/game/arenas/kit';
import { CALM, type Weather } from './environment';
import type { Performer, Spot } from './Performer';
import { Theatre } from './Theatre';
import { type Cue, Timeline } from './Timeline';

/** What the menu is about at the moment; the stage shows something that belongs to it. */
export type Mood = 'title' | 'home' | 'fight' | 'story' | 'training' | 'fighters' | 'arenas' | 'quiet';

interface Home { x: number; z: number; heading: number; side: 0 | 1; /** quality level from which on they take part */ from: QualityId }
/** Where everybody belongs. The one in the middle is the figure the menu is built around, with the two others at his sides. */
const HOMES: Readonly<Record<string, Home>> = {
  trump: { x: 0, z: 1.2, heading: 0, side: 0, from: 'LOW' },
  putin: { x: -1.2, z: 0.35, heading: 0.2, side: 0, from: 'LOW' },
  zelensky: { x: 1.28, z: 0.4, heading: -0.2, side: 1, from: 'LOW' },
  merkel: { x: -2.25, z: -0.85, heading: 0.4, side: 0, from: 'MEDIUM' },
  soeder: { x: 2.02, z: 0.05, heading: -0.3, side: 1, from: 'MEDIUM' },
  habeck: { x: 0.25, z: -3.5, heading: Math.PI / 2, side: 0, from: 'LOW' },
  lindner: { x: 1.8, z: -3.5, heading: -Math.PI / 2, side: 1, from: 'LOW' },
  pistorius: { x: 8.1, z: -2.1, heading: 2.5, side: 1, from: 'MEDIUM' },
  scholz: { x: -0.72, z: -1.5, heading: 0.1, side: 0, from: 'HIGH' },
  merz: { x: -1.62, z: -2.3, heading: 0.25, side: 1, from: 'HIGH' },
  weidel: { x: -6.6, z: -1.5, heading: Math.PI / 2, side: 0, from: 'HIGH' },
  baerbock: { x: -4.5, z: -1.5, heading: -Math.PI / 2, side: 1, from: 'HIGH' },
  gysi: { x: 9.4, z: -4.6, heading: -Math.PI / 2, side: 0, from: 'HIGH' },
  lauterbach: { x: -9.6, z: -4.9, heading: Math.PI / 2, side: 1, from: 'ULTRA' },
  wagenknecht: { x: -1.6, z: -5.6, heading: 0.5, side: 0, from: 'ULTRA' },
};
/** Loaded in this order: the picture is complete with the first three, everybody else joins later. */
const ORDER = ['trump', 'putin', 'zelensky', 'habeck', 'lindner', 'merkel', 'soeder', 'pistorius', 'scholz', 'merz', 'baerbock', 'weidel', 'gysi', 'wagenknecht', 'lauterbach'];
/** The three the menu is built around. */
const FRONT = ORDER.slice(0, 3);
const LEVEL: readonly QualityId[] = ['LOW', 'MEDIUM', 'HIGH', 'ULTRA'];
export const menuCast = (q: QualityId): string[] => ORDER.filter((id) => LEVEL.indexOf(HOMES[id].from) <= LEVEL.indexOf(q));

const RING: Spot = { x: 1.02, z: -3.5 }, DRILL: Spot = { x: -5.55, z: -1.5 }, STAND: Spot = { x: 7.2, z: -2.9 };

const SHOTS: Readonly<Record<Mood, Framing>> = {
  title: { at: [0.1, 1.05, 0.2], yaw: -8, pitch: 2, wide: 5.4, high: 2.7, fov: 32, up: { at: [0.04, 1.0, 0.2], yaw: -4, wide: 3.4, high: 2.4 } },
  home: { at: [0.2, 1.0, 0.1], yaw: -5, pitch: 3, wide: 5.6, high: 2.75, fov: 33, up: { at: [0.04, 0.98, 0.1], yaw: 0, wide: 3.4, high: 2.4 } },
  // the camera stands behind the three in front here and must not get any closer to them
  fight: { at: [RING.x, 0.98, RING.z], yaw: -10, pitch: 2, wide: 3.2, high: 2.1, fov: 46, reach: 3.35, up: { wide: 2.6 } },
  story: { at: [STAND.x + 0.3, 0.85, STAND.z + 0.2], yaw: 24, pitch: -1.5, wide: 3.3, high: 2.2, fov: 38, up: { at: [STAND.x, 0.95, STAND.z + 0.2], wide: 2.7, pitch: 1 } },
  training: { at: [DRILL.x, 0.98, DRILL.z], yaw: -20, pitch: 6, wide: 3.6, high: 2.2, fov: 36, up: { wide: 2.7 } },
  fighters: { at: [0, 1.05, 0.6], yaw: 8, pitch: 2, wide: 2.6, high: 2.3, fov: 30 },
  arenas: { at: [0, 2.7, -7], yaw: 7, pitch: 1.6, wide: 13, high: 6.4, fov: 46, up: { at: [0, 3.4, -9], wide: 9.5, high: 8, fov: 52 } },
  quiet: { at: [0.2, 1.05, -0.4], yaw: 6, pitch: 4, wide: 7.2, high: 2.9, fov: 33, up: { at: [0, 1.1, -0.4], wide: 4.6 } },
};
const AIR: Readonly<Record<Mood, Partial<Weather>>> = {
  title: { light: 0.3, beams: 0.15, smoke: 0.7, crowd: 0.05 },
  home: {},
  fight: { beams: 0.8, crowd: 0.75, smoke: 0.6, tint: '#ff7a3a', colour: 0.55 },
  story: { light: 0.62, beams: 0.1, smoke: 0.9, crowd: 0.02, tint: '#86a6ff', colour: 0.7 },
  training: { beams: 0.2, smoke: 0.2, crowd: 0.1, tint: '#dfe9ff', colour: 0.45 },
  fighters: { light: 1.05, beams: 0.6, crowd: 0.35 },
  arenas: { beams: 1, crowd: 0.5, smoke: 0.35 },
  quiet: { light: 0.8 },
};

/** Basic techniques one after the other: the first one shows them, the partner blocks and answers. */
const DRILLS: readonly (readonly [frame: number, who: 0 | 1, buttons: number])[] = [
  [30, 0, Btn.LP], [44, 0, Btn.LP], [95, 0, Btn.HP], [170, 0, Btn.LK], [250, 0, Btn.HK], [335, 1, Btn.LP], [350, 1, Btn.LP], [410, 1, Btn.HP], [500, 1, Btn.HK], [590, 0, Btn.LP], [604, 0, Btn.LP], [618, 0, Btn.HP], [700, 1, Btn.LK], [760, 1, Btn.HP],
];
function drill(frame: number): [number, number] {
  const f = frame % 820, out: [number, number] = [0, 0];
  for (const [at, who, b] of DRILLS) {
    if (f >= at && f < at + 3) out[who] |= b;
    // the partner knows what is coming
    if (f >= at - 6 && f < at + 26 && !out[who ? 0 : 1]) out[who ? 0 : 1] |= Btn.BLOCK;
  }
  return out;
}

const p = new Vector3(), DOWN = new Vector3(0, -1, 0), BULB = new Color('#ffe2b8');

/**
 * The stage behind the menu: who stands where, what they do with each other, and what the camera and the light make of it when another
 * item of the menu gets the attention.
 */
export class MenuStage {
  readonly theatre: Theatre;
  mood: Mood = 'title';
  /** somebody whose name may be shown at the moment */
  featured: string | null = null;
  onFeatured: ((id: string | null) => void) | null = null;
  timeline: Timeline | null = null;
  private q: QualityProfile;
  private sound: Sound;
  private nextBeat = 5;
  private lastBeat = '';
  private since = 0;
  private parade = 0;
  private seed = 5;
  private leaving = new Set<Performer>();
  private hiring = false;
  /** the device has its hands full, nobody else is let in */
  private full = false;
  private calm: boolean;
  private d = new Disposer();
  /** the light on the empty platform */
  private spot: BeamSet;
  private spotlight = 0;

  static async open(gr: GameRenderer, o: { calm: boolean; sound: Sound; mood?: Mood; seed?: number }): Promise<MenuStage> {
    // the platform is there before the figures; what they are made of is already on its way
    fetchAhead([...handFiles(gr.quality), ...FRONT.flatMap((id) => [getCharacter(id).model, ...sculptPictures(id, gr.quality)])]);
    const motion = loadMotion(), theatre = await Theatre.open(gr, { arena: 'regierungsviertel', first: SHOTS[o.mood ?? 'title'], calm: o.calm, sound: o.sound, seed: o.seed ?? Math.floor(Math.random() * 1e6), shade: { x: 0.4, z: -1.5, half: 6.6 } });
    await motion;
    const s = new MenuStage(gr, theatre, o.calm, o.sound);
    const first = await Promise.all(FRONT.map((id) => s.hire(id)));
    if (theatre.gone) return s;
    for (const f of first) s.settle(f);
    s.set(o.mood ?? 'title', true);
    // everybody has found their stance and the clothes hang still before the curtain goes up
    for (let i = 0; i < 90; i++) theatre.update(1 / 30);
    return s;
  }

  private constructor(gr: GameRenderer, theatre: Theatre, calm: boolean, sound: Sound) {
    this.q = gr.quality; this.theatre = theatre; this.calm = calm; this.sound = sound;
    // the platform of the missing lectern: the story asks where it has gone
    const { d } = this, base = new Mesh(d.add(new CylinderGeometry(0.86, 0.92, 0.15, 40)), d.add(new MeshStandardMaterial({ color: '#4a3323', roughness: 0.6 })));
    base.position.set(STAND.x, 0.075, STAND.z); base.receiveShadow = base.castShadow = true;
    this.spot = beams(d, 1, 14, 1.95, 0.05);
    theatre.scene.add(base, this.spot.mesh);
    theatre.blocks.push({ x: STAND.x, z: STAND.z, r: 0.92 });
  }

  private hire(id: string): Promise<Performer> { return this.theatre.hire(id, HOMES[id].side, { far: !['trump', 'putin', 'zelensky'].includes(id) }); }
  private settle(f: Performer) { const h = HOMES[f.id]; this.theatre.enter(f); f.place(h.x, h.z, h.heading); }

  /** Brings in everybody else, one at a time so that the picture does not stutter, and not during the opening. Whoever would appear out of nothing walks in. */
  async fill() {
    if (this.hiring) return;
    this.hiring = true;
    for (const id of menuCast(this.q.id)) {
      while (this.timeline && !this.theatre.gone) await new Promise((r) => setTimeout(r, 250));
      if (this.theatre.gone || this.full) return;
      if (this.theatre.who(id)) continue;
      const f = await this.hire(id).catch(() => null);
      if (!f) continue;
      if (this.theatre.gone) { f.dispose(); return; }
      this.settle(f);
      const h = HOMES[id];
      if (this.theatre.seen(h.x, h.z)) { const s = h.x >= 0.5 ? 1 : -1; f.place(s * 8.5, h.z - 1.2, -s * Math.PI / 2); f.walk({ path: [{ x: h.x + s * 0.9, z: h.z - 0.5 }, h], heading: h.heading }); }
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  /** Too slow: the last one who joined goes again, at best one who is not in the picture. Only the three in front always stay. */
  spare(): boolean {
    const th = this.theatre, l = th.cast.filter((f) => ORDER.indexOf(f.id) > 2 && !f.engaged && !th.booked.has(f)).sort((a, b) => ORDER.indexOf(b.id) - ORDER.indexOf(a.id));
    this.full = true;
    const f = l.find((x) => !th.seen(x.x, x.z)) ?? l[0];
    if (!f) return th.cast.length > 3;
    if (!th.seen(f.x, f.z)) { th.release(f); return true; }
    const s = f.x >= 0.3 ? 1 : -1;
    th.booked.add(f); f.walk({ path: [{ x: s * 9.8, z: f.z - 1.2 }], heading: s * Math.PI / 2, then: () => th.release(f) });
    return true;
  }

  set room(r: Room) { this.theatre.director.room = r; }
  point(x: number, y: number) { const d = this.theatre.director.pointer; d.x = x; d.y = y; }

  // ---------------------------------------------------------------- moods
  set(m: Mood, cut = false) {
    if (this.timeline || (m === this.mood && !cut)) { this.mood = m; return; }
    this.mood = m; this.since = 0; this.parade = 0;
    this.theatre.env.weather = { ...CALM, ...AIR[m] };
    if (m !== 'fighters') this.feature(null);
    this.ride(this.shot(m), m === 'home' ? 1.7 : 2, cut);
    // whatever was going on elsewhere may end; what this mood is about begins as soon as the camera is on its way
    this.nextBeat = m === 'fight' || m === 'training' ? 0.35 : m === 'home' ? 3 : 1.4;
    const b = this.theatre.bout;
    if (b && ((m === 'fight') !== (b.pair[0].id === 'habeck') || m === 'training' || m === 'story' || m === 'fighters')) b.stop();
  }

  /** Sends the camera somewhere, over the heads of those who stand in its way. */
  private ride(f: Framing, firm: number, cut = false) {
    const { director: d, cast } = this.theatre, from = d.cam.position, to = d.spot(f, p), dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz);
    let over = 0, down = l, first = l;
    if (l > 1) for (const q of cast) {
      const way = ((q.x - from.x) * dx + (q.z - from.z) * dz) / l, u = way / l;
      if (way < 0.3 || l - way < 0.2 || Math.hypot(from.x + dx * u - q.x, from.z + dz * u - q.z) > 0.85) continue;
      over = Math.max(over, q.eye + 1.05 - (from.y + (to.y - from.y) * u)); down = Math.min(down, l - way); first = Math.min(first, way);
    }
    // it comes down as soon as the last of them is left behind
    d.go(f, { cut, firm, over, down: down + 0.1, hold: first < 1.8 });
  }
  /** What is shown for a mood; only those who are there can train. */
  private shot(m: Mood): Framing { return m === 'training' && !this.pair(DRILL) ? SHOTS.fight : SHOTS[m]; }

  private feature(id: string | null) { if (id === this.featured) return; this.featured = id; this.onFeatured?.(id); }

  private pair(place: Spot): [Performer, Performer] | null {
    const w = this.theatre.who.bind(this.theatre), a = place === DRILL ? w('weidel') : w('habeck'), b = place === DRILL ? w('baerbock') : w('lindner');
    return a && b ? [a, b] : null;
  }

  /** Two square up and fight for a while. */
  private spar(place: Spot, o: Partial<BoutOptions> = {}): boolean {
    const both = this.pair(place), th = this.theatre;
    if (!both || th.bout || both.some((f) => !f.free && !f.guard)) return false;
    const opt: BoutOptions = { at: place, seed: this.seed++, skill: 0.62, seconds: 7, room: 1.2, onBlow: (_x, _y, _z, k) => { th.excitement = Math.min(1, th.excitement + 0.25 * k); if (this.mood === 'fight') th.director.shake(0.28 * k); }, ...o };
    let ready = 0;
    for (const i of [0, 1] as const) {
      const f = both[i], c = Bout.corner(opt, i), h = i ? -Math.PI / 2 : Math.PI / 2;
      th.booked.add(f); f.gaze = both[i ? 0 : 1];
      const set = () => { f.turn(h); f.guard = true; ready++; };
      if (Math.hypot(f.x - c.x, f.z - c.z) > 0.25) f.walk({ path: [c], heading: h, then: set }); else set();
    }
    const start = () => {
      if (th.gone) return;
      if (ready < 2 || both.some((f) => f.walking || Math.abs(Math.sin(f.heading)) < 0.97)) { this.later(0.1, start); return; }
      this.later(0.55, () => {
        if (th.gone || th.bout) return;
        const b = new Bout(both[0], both[1], opt);
        th.bout = b;
        const wait = () => { if (th.gone) return; if (!b.done) { this.later(0.2, wait); return; } this.after(both, place); };
        wait();
      });
    };
    start();
    return true;
  }
  /** After the exchange both catch their breath, one of them has something to add, and everybody goes back. */
  private after(both: readonly [Performer, Performer], place: Spot) {
    const th = this.theatre, r = th.rng, talker = r.int(2) as 0 | 1;
    for (const [i, f] of both.entries()) {
      f.guard = false;
      const h = HOMES[f.id], c = place === DRILL || place === RING ? h : { x: f.x, z: f.z, heading: f.heading };
      f.play(i === talker ? r.pick([f.manner.taunt, 'limber', 'shrug']) : r.pick(['adjust', 'limber', 'lookout']), { then: () => { f.walk({ path: [c], heading: c.heading, then: () => { th.booked.delete(f); } }); } });
    }
  }

  private waits: { t: number; run: () => void }[] = [];
  private later(s: number, run: () => void) { this.waits.push({ t: s, run }); }

  /** Two who stand next to each other turn to each other and have a word without words. */
  private chat(): boolean {
    const th = this.theatre, r = th.rng, l = th.cast.filter((f) => f.free && !f.guard && !th.booked.has(f) && f.id !== 'trump' && f.z < 0);
    const pairs: [Performer, Performer][] = [];
    for (const a of l) for (const b of l) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 2.4) pairs.push([a, b]);
    if (!pairs.length) return false;
    const [a, b] = r.pick(pairs), ha = a.heading, hb = b.heading, say = r.pick(['talk', 'argue', 'shrug']);
    for (const [f, o] of [[a, b], [b, a]] as const) { th.booked.add(f); f.gaze = o; const to = Math.atan2(o.x - f.x, o.z - f.z), d = Math.atan2(Math.sin(to - f.heading), Math.cos(to - f.heading)); f.turn(f.heading + Math.max(-1, Math.min(1, d * 0.75))); }
    this.later(0.9, () => a.play(say, { then: () => { b.play(r.pick(['shrug', 'adjust', 'laugh']), { then: () => { a.turn(ha); b.turn(hb); th.booked.delete(a); th.booked.delete(b); } }); } }));
    return true;
  }

  /** Somebody crosses the square behind the others and disappears in the dark again. */
  private stroll(): boolean {
    const th = this.theatre, r = th.rng, f = ['gysi', 'lauterbach', 'wagenknecht'].map((id) => th.who(id)).filter((x): x is Performer => !!x && x.free && !th.booked.has(x));
    if (!f.length) return false;
    const w = r.pick(f), s = w.x > 0 ? -1 : 1, z = -4.9 - r.next() * 0.4, stop = { x: r.range(-1.6, 0.4), z };
    th.booked.add(w); this.leaving.add(w);
    w.walk({ path: [{ x: w.x + s, z }, stop], heading: r.range(-0.4, 0.4), then: () => w.play(r.pick(w.manner.fidget), { then: () => w.walk({ path: [{ x: s * 9.6, z }], heading: -s * Math.PI / 2, then: () => { th.booked.delete(w); this.leaving.delete(w); } }) }) });
    return true;
  }

  /** The one in the middle does something for the audience, and the two at his sides react. */
  private lead(): boolean {
    const th = this.theatre, r = th.rng, t = th.who('trump');
    if (!t?.free) return false;
    const what = r.pick(['point', 'adjust', 'shrug', 'twist', 'point']);
    t.gaze = th.idle.audience;
    t.play(what, { rounds: 2 });
    for (const id of ['putin', 'zelensky']) { const f = th.who(id); if (f?.free) { f.gaze = t; if (what === 'twist') this.later(r.range(0.8, 1.6), () => { if (f.free) f.play(id === 'putin' ? 'adjust' : 'shrug'); }); } }
    return true;
  }

  private beat() {
    const { theatre: th, mood: m } = this, r = th.rng;
    if (m === 'title') { this.nextBeat = 4; return; }
    if (m === 'fight') { this.nextBeat = this.spar(RING, { seconds: 9 }) ? 3 : 1; return; }
    if (m === 'training') { const own = this.pair(DRILL); this.nextBeat = this.spar(own ? DRILL : RING, { seconds: 26, script: drill, gap: 1.35 }) ? 3 : 1; return; }
    if (m === 'story') { this.search(); this.nextBeat = 7; return; }
    if (m === 'fighters') { this.present(); return; }
    const all: Record<string, () => boolean> = { spar: () => this.spar(RING, { seconds: r.range(5, 8) }), chat: () => this.chat(), stroll: () => this.stroll(), lead: () => this.lead() };
    const names = Object.keys(all).filter((n) => n !== this.lastBeat);
    for (let i = 0; i < 4 && names.length; i++) { const n = names.splice(r.int(names.length), 1)[0]; if (all[n]()) { this.lastBeat = n; break; } }
    this.nextBeat = r.range(5, 9);
  }

  /** The hero of the story looks for what is missing. */
  private search() {
    const th = this.theatre, h = th.who('pistorius'), r = th.rng;
    if (!h?.free) return;
    th.booked.add(h);
    h.gaze = p.set(STAND.x, 0.25, STAND.z).clone();
    const at = r.pick([{ x: STAND.x + 1.25, z: STAND.z + 0.75, heading: -2.1 }, { x: STAND.x - 1.2, z: STAND.z + 0.55, heading: 1.95 }, { x: STAND.x + 0.35, z: STAND.z - 1.35, heading: 0.1 }]);
    const path = Math.hypot(at.x - h.x, at.z - h.z) > 1.7 ? [{ x: (at.x + h.x) / 2 + (h.z < STAND.z ? 1.3 : 0.2), z: Math.max(at.z, h.z) + 0.75 }, at] : [at];
    h.walk({ path, heading: at.heading, then: () => h.play(r.pick(['lookout', 'shrug', 'wait']), { seconds: 3.2, then: () => th.booked.delete(h) }) });
  }

  /** One after the other gets the attention: the camera goes there, they turn to it and show what they are like. */
  private present() {
    const th = this.theatre, l = ['trump', 'putin', 'zelensky', 'merkel', 'soeder', 'lindner', 'weidel', 'habeck', 'baerbock', 'pistorius'].map((id) => th.who(id)).filter((x): x is Performer => !!x && !x.engaged);
    const f = l[this.parade++ % l.length], h = HOMES[f.id], yaw = f.id === 'trump' ? 10 : h.x < 0.6 ? -28 : 30, shot: Framing = { at: [f.x, f.eye * 0.62, f.z], yaw, pitch: 1.5, wide: 2.3, high: f.eye * 1.35, fov: 30, up: { wide: 1.9 } };
    this.ride(shot, 1.9);
    th.booked.add(f); f.gaze = th.idle.audience;
    if (Math.abs(h.heading) > 0.5) f.turn((yaw / 180) * Math.PI * 0.7);
    this.later(0.75, () => {
      if (this.mood === 'fighters') { this.feature(f.id); th.director.go({ ...shot, at: [f.x, f.eye * 0.7, f.z], yaw: yaw * 0.7, wide: 2.0, high: f.eye * 1.15, up: { wide: 1.7 } }, { firm: 0.8 }); }
      const back = () => { f.turn(h.heading); th.booked.delete(f); };
      if (this.mood === 'fighters' && !f.walking && !f.engaged) f.play(th.rng.pick(f.manner.present), { rounds: 2, then: back }); else back();
    });
    this.nextBeat = 4.4;
  }

  // ---------------------------------------------------------------- opening
  /**
   * How the menu begins: darkness and the sound of the square, a light, two who face each other and try each other out, and then the one in
   * the middle. `title` is called when the name of the game belongs into the picture.
   */
  opening(o: { short?: boolean; title: () => void; done: () => void }) {
    const th = this.theatre, d = th.director, both = this.pair(RING), t = th.who('trump')!, k = o.short || !both ? 0 : 1;
    const wide: Framing = { at: [0.4, 2.5, -6], yaw: 13, pitch: 5, wide: 12, high: 6, fov: 42, up: { at: [0.4, 3, -8], yaw: 8, wide: 7.5, high: 7.5, fov: 52 } }, close: Framing = { ...SHOTS.fight, at: [RING.x, 1.05, RING.z], yaw: -7, wide: 2.9, up: { wide: 2.4 } };
    const cues: Cue[] = [];
    this.mood = 'home'; this.feature(null);
    const at = k ? 9 : 1.2;
    if (both && k) {
      const [a, b] = both, opt: BoutOptions = { at: RING, seed: 3, skill: 0.7, seconds: 2.7, gap: 1.75, script: openingMoves, onBlow: (_x, _y, _z, p2) => { th.director.shake(0.4 * p2); th.excitement = 1; } };
      cues.push(
        { at: 0, run: () => { th.fade = 1; th.env.weather = { ...CALM, light: 0.02, beams: 0, crowd: 0.1, smoke: 1 }; th.env.snap(); d.go(wide, { cut: true }); for (const i of [0, 1] as const) { const f = both[i], c = Bout.corner(opt, i); th.booked.add(f); f.place(c.x, c.z, i ? -Math.PI / 2 : Math.PI / 2); f.gaze = both[i ? 0 : 1]; } } },
        { at: 0.5, for: 1.6, run: (u) => { th.fade = 1 - 0.8 * u; } }, { at: 1.75, for: 0.5, run: (u) => { th.fade = 0.2 * (1 - u); } },
        { at: 1.7, passing: true, run: () => this.sound('gong', 0.7) },
        { at: 1.75, run: () => { th.env.weather = { ...CALM, light: 0.55, beams: 0.9, crowd: 0.4, smoke: 0.9, tint: '#ff8a4a', colour: 0.5 }; } },
        { at: 2.8, run: () => { this.ride(close, 1.35); } }, { at: 3.4, passing: true, run: () => this.sound('whoosh', 0.35) },
        { at: 4.6, run: () => { th.env.weather = { ...CALM, light: 0.95, beams: 0.8, crowd: 0.7, smoke: 0.7, tint: '#ff8a4a', colour: 0.45 }; a.guard = true; } }, { at: 5.0, run: () => { b.guard = true; } },
        { at: 5.6, passing: true, run: () => { if (!th.bout) th.bout = new Bout(a, b, opt); } },
        { at: 8.6, run: () => { th.bout?.stop(); } },
      );
    } else cues.push({ at: 0, run: () => { th.env.weather = { ...CALM, light: 0.05, beams: 0.2 }; th.env.snap(); d.go({ ...SHOTS.home, wide: 7.2, high: 3.2, pitch: 7, yaw: 12 }, { cut: true }); } }, { at: 0.35, passing: true, run: () => this.sound('gong', 0.6) });
    cues.push(
      { at, run: () => { th.env.weather = { ...CALM }; this.ride({ at: [0, 1.15, 0.55], yaw: -4, pitch: 1, wide: 3.1, high: 2.2, fov: 30, up: { wide: 2.2, high: 2.0 } }, k ? 1.75 : 2.2); t.gaze = th.idle.audience; } },
      { at: at + 0.9, run: () => { t.play('point'); } },
      { at: at + 1.45, run: () => { o.title(); } }, { at: at + 1.45, passing: true, run: () => { this.sound('finisherHit', 0.5); th.director.shake(0.35); } },
      { at: at + 3.2, run: () => { d.go(SHOTS.home, { firm: 1.3 }); } },
    );
    this.timeline = new Timeline(cues, at + 3.4, () => {
      this.timeline = null; this.nextBeat = 5; this.since = 0;
      // another item of the menu may have got the attention in the meantime
      if (this.mood !== 'home') { const m = this.mood; this.mood = 'home'; this.set(m); }
      if (both && k) { const [a, b] = both, leave = () => { if (th.bout) { this.later(0.2, leave); return; } this.after([a, b], RING); }; leave(); }
      o.done();
    });
  }

  // ---------------------------------------------------------------- picture
  update(dt: number) {
    const th = this.theatre;
    this.since += dt;
    this.timeline?.update(dt);
    for (const w of this.waits) w.t -= dt;
    const due = this.waits.filter((w) => w.t <= 0);
    if (due.length) { this.waits = this.waits.filter((w) => w.t > 0); for (const w of due) w.run(); }
    if (!this.timeline && (this.nextBeat -= dt) <= 0) this.beat();
    if (this.mood === 'arenas' && !this.timeline && !this.calm) { const f = SHOTS.arenas; th.director.follow({ ...f, yaw: f.yaw * Math.cos(this.since * 0.21), at: [2.4 * Math.sin(this.since * 0.13), f.at[1], f.at[2]] }, Math.min(2.4, 1.6 + this.since * 0.2)); }
    // the camera goes along with the two who fight, as soon as it has arrived
    if ((this.mood === 'fight' || this.mood === 'training') && !this.timeline && !this.calm && th.bout && this.since > 1.6) { this.accompany(th.bout); }
    this.spotlight += ((this.mood === 'story' ? 1 : 0) - this.spotlight) * Math.min(1, dt * 1.6);
    if (this.spotlight > 0.01) th.fx.lamp(BULB, STAND.x, 2.3, STAND.z + 0.1, 17 * this.spotlight);
    this.spot.mesh.visible = this.spotlight > 0.01; this.spot.aim(0, [STAND.x, 7, STAND.z], DOWN, BULB, 0.3 * this.spotlight); this.spot.commit();
    th.update(dt);
  }
  /** Keeps both fighters in the picture; it hurries when one of them is thrown. */
  private accompany(bout: Bout) {
    const f = this.shot(this.mood), { x, span, top } = bout.reach(), wide = Math.max(f.wide, span + 1.7), far = span + 1.2 > (f.up?.wide ?? f.wide) || top > 0.2;
    this.theatre.director.follow({ ...f, at: [f.at[0] + Math.max(-1.3, Math.min(1.3, x - f.at[0])), f.at[1] + 0.45 * top, bout.z], yaw: f.yaw + 9 * Math.sin((this.since - 1.6) * 0.35), wide, high: f.high + 0.9 * top, up: { wide: Math.max(f.up?.wide ?? wide, span + 1.2) } }, far ? 5 : 2.3);
  }
  draw() { this.theatre.draw(); }
  dispose() { this.theatre.dispose(); this.d.dispose(); this.waits = []; }
}

/** What the two of the opening do: one comes closer, the other lets him, and then it goes back and forth once. */
function openingMoves(f: number): [number, number] {
  const a = f < 26 ? Btn.RIGHT : f >= 30 && f < 33 ? Btn.LP : f >= 44 && f < 47 ? Btn.LP : f >= 118 && f < 150 ? Btn.BLOCK : 0;
  const b = f >= 24 && f < 62 ? Btn.BLOCK : f >= 74 && f < 77 ? Btn.HP : f >= 118 && f < 121 ? Btn.HK : 0;
  return [a, b];
}
