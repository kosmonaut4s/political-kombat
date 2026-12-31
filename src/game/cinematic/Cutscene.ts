import type { SfxId } from '@/game/audio/sfx';
import type { Expression } from '@/game/characters/CharacterModel';
import type { ArenaId } from '@/game/arenas/types';
import { loadMotion } from '@/game/animation/motion';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { markActor } from '@/game/rendering/PlanarReflection';
import { type Air, breathe, burst, confetti } from './airs';
import type { Sound } from './Bout';
import { between, type Framing } from './CameraDirector';
import { DialogueController, type Voice } from './Dialogue';
import type { Weather } from './environment';
import { CALM } from './environment';
import type { Gait } from './manners';
import type { Performer } from './Performer';
import { Theatre, type TheatreHost } from './Theatre';
import { type Thing, type ThingId, THINGS, Workshop } from './things';
import { type Cue, ease, Timeline } from './Timeline';
import { MathUtils, Quaternion, Vector3 } from 'three';

/** Who somebody is in a scene. The player chooses the hero, the chapter names the rival. */
export type Role = 'hero' | 'rival';
export type V3 = readonly [x: number, y: number, z: number];

/** A shot of a scene. With `of` it belongs to somebody: its middle is counted from their feet and from the height of their eyes, and it goes along with them. */
export interface Shot extends Framing { of?: Role }

/** How a thing stands there; what is left out stays as it is. Angles in degrees. */
export interface Placing {
  at?: V3;
  turn?: number;
  /** leaning to the front and to its left */
  tilt?: readonly [number, number];
  size?: number;
  /** how far has got what moves about it, see things */
  k?: number;
  shown?: boolean;
  /** in whose hand it is: then `at` is counted from the palm, y towards the index finger and z along the fingers, and with both hands from the middle between them */
  hold?: { who: Role; hand: 'l' | 'r' | 'both' } | null;
}
export interface Standing { at: readonly [x: number, z: number]; heading: number; rest?: string; /** not to be seen until somebody lets them stand or walk */ hidden?: boolean }

/** What can happen in a scene, each at a moment of its beat. All angles are degrees, headings as in Performer: 0 looks to the camera, 90 to the right. */
export type Moment = { at: number } & (
  /** a shot, or a ride from one to another that takes `for` seconds. It is cut to, unless `cut` is false: then the camera goes there */
  | { do: 'camera'; shot: Shot; to?: Shot; for?: number; cut?: boolean; firm?: number; /** the same pace all the way: a shot that is cut into and out of while the camera moves */ even?: boolean }
  /** a gesture; `present`, `taunt` and `beaten` are those of the figure, whoever it is */
  | { do: 'act'; who: Role; id: string; seconds?: number; rounds?: number; from?: number }
  | { do: 'rest'; who: Role; id: string }
  | { do: 'walk'; who: Role; path: readonly (readonly [number, number])[]; heading?: number; gait?: Gait; pace?: number; /** pose the arms keep on the way */ arms?: string }
  | { do: 'stand'; who: Role; on?: readonly [number, number]; heading?: number; rest?: string }
  | { do: 'turn'; who: Role; heading: number }
  | { do: 'leave'; who: Role }
  | { do: 'look'; who: Role; to: Role | 'camera' | V3 | null }
  | { do: 'face'; who: Role; mood: Partial<Expression> | null }
  | { do: 'sound'; id: SfxId; gain?: number; pan?: number }
  | { do: 'light'; weather: Partial<Weather>; snap?: boolean }
  | { do: 'air'; air: Air; x: number; z: number; for?: number; k?: number }
  /** a star at somebody's teeth */
  | { do: 'glint'; who: Role }
  | { do: 'flash'; power?: number; colour?: V3 }
  | { do: 'shake'; power?: number }
  | { do: 'crowd'; k: number }
  /** how fast everything but camera and narrator runs, 1 is as always */
  | { do: 'slow'; to: number; for?: number }
  /** confetti over a place, in a colour */
  | { do: 'rain'; x: number; accent: string; for: number; k?: number }
  /** where the clock of the arena stands (frames of a fight, see arenaRules.ts), and where it runs to in that time; after that it runs on by itself */
  | { do: 'rule'; pf: number; to?: number; for?: number }
  /** the whole picture gets darker or lighter */
  | { do: 'fade'; to: number; for?: number }
  | { do: 'thing'; id: string; to: Placing; for?: number; how?: 'soft' | 'even' | 'fall' | 'bounce' | 'out' }
);
/** One paragraph of the narrator and what is to be seen meanwhile. */
export interface Beat {
  /** seconds before the narrator begins, and before the next beat after the narrator has finished */
  say?: number;
  rest?: number;
  cues: readonly Moment[];
}
export interface ScenePlan {
  things?: Readonly<Record<string, Placing & { is: ThingId }>>;
  cast?: Partial<Record<Role, Standing>>;
  light?: Partial<Weather>;
  /** parts of the arena that are not there */
  without?: readonly string[];
  /** where shadows fall */
  shade?: { x: number; z: number; half: number };
  beats: readonly Beat[];
}
export interface CutsceneOptions {
  plan: ScenePlan;
  /** the narrator, a paragraph for each beat */
  text: readonly string[];
  arena: ArenaId;
  hero: { id: string; outfit?: number };
  rival: { id: string; outfit?: number };
  sound?: Sound;
  voice?: Voice | null;
  calm?: boolean;
  /** whoever wants it calm sees where each ride ends instead of the ride, and no flashes */
  still?: boolean;
  seed?: number;
  /** plays it somewhere else than in the arena, which then only says how steps sound and whether shoes are wet */
  host?: TheatreHost;
}

const RAD = Math.PI / 180;
/** Bars above and below, the lower one with the subtitles on it: what matters is shown between them. */
export const BARS = { top: 0.075, bottom: 0.17 } as const;
/** How much of the width of a shot is shown in an upright picture at least, and how much further away the camera may stand for it. */
const NARROW = 0.72, FURTHER = 1.5;
const HOW = { soft: ease, even: (u: number) => u, fall: (u: number) => u * u, out: (u: number) => 1 - (1 - u) ** 3, bounce: (u: number) => { const v = u / 0.62; return v < 1 ? v * v : 1 - 0.14 * Math.sin(((u - 0.62) / 0.38) * Math.PI) * (1 - u) * 2.2; } } as const;
const eyes = new Vector3(), pa = new Vector3(), pb = new Vector3(), qa = new Quaternion();

interface Prop { thing: Thing; at: [number, number, number]; turn: number; tilt: [number, number]; size: number; k: number; shown: boolean; hold: Placing['hold'] }

/**
 * Plays a scene that is written down as a plan: figures, things, camera, light, sound and the narrator, all on one timeline for each
 * paragraph. It can be stopped at any time, and each paragraph and the whole scene can be skipped; whatever has a lasting effect still
 * happens then, so that everybody stands where they belong afterwards.
 */
export class Cutscene {
  readonly theatre: Theatre;
  readonly length: number;
  /** paragraph that is being told; as many as there are when the scene is over */
  beat = -1;
  done = false;
  private halted = false;
  private o: CutsceneOptions;
  private shop: Workshop;
  private props = new Map<string, Prop>();
  private cast: Partial<Record<Role, Performer>> = {};
  private timeline = new Timeline([], 0);
  private talk = new DialogueController('');
  private shot: Shot;
  private firm = 1.9;
  /** a shot has been given that has not been taken yet */
  private cut = true;
  /** when the shot of now began: a ride that began earlier has nothing to say any more */
  private since = 0;
  private skipping = false;
  /** darkness ordered by the plan, and the short one behind which a skip hides */
  private dark = 0;
  private dip = 0;
  /** how fast it runs, and frames of the fight in the arena */
  private pace = 1;
  pf = 0;

  static async open(gr: GameRenderer, o: CutsceneOptions): Promise<Cutscene> {
    await loadMotion();
    const first = Cutscene.first(o.plan), shop = await Workshop.open(gr.quality), theatre = await Theatre.open(gr, { arena: o.arena, first, calm: o.calm, sound: o.sound, seed: o.seed ?? 5, shade: o.plan.shade, host: o.host });
    const c = new Cutscene(theatre, shop, o);
    try {
      await Promise.all((['hero', 'rival'] as const).map(async (role) => {
        const at = o.plan.cast?.[role];
        if (at) { const p = await theatre.hire(o[role].id, role === 'hero' ? 0 : 1, { outfit: o[role].outfit }); c.cast[role] = theatre.enter(p); theatre.booked.add(p); c.stand(role, at); p.visible = !at.hidden; }
      }));
      c.furnish();
      if (!o.host) await gr.prepare(theatre.scene, theatre.director.cam);
    } catch (e) { c.dispose(); throw e; }
    c.begin(0);
    return c;
  }
  /** The shot everything begins with. */
  private static first(p: ScenePlan): Framing { const c = p.beats[0].cues.find((x) => x.do === 'camera'); return c?.do === 'camera' && !c.shot.of ? c.shot : { at: [0, 1.2, 0], yaw: 0, pitch: 4, wide: 5, high: 2.6, fov: 32 }; }

  private constructor(theatre: Theatre, shop: Workshop, o: CutsceneOptions) {
    this.theatre = theatre; this.shop = shop; this.o = o; this.length = o.plan.beats.length; this.shot = Cutscene.first(o.plan);
    theatre.director.room = { x0: 0, y0: BARS.top, x1: 1, y1: 1 - BARS.bottom };
    theatre.env.weather = { ...CALM, ...o.plan.light }; theatre.env.snap();
    for (const n of o.plan.without ?? []) { const part = theatre.arena.root.getObjectByName(n); if (part) part.visible = false; }
  }
  private furnish() {
    for (const [name, { is, ...p }] of Object.entries(this.o.plan.things ?? {})) {
      const thing = THINGS[is](this.shop), prop: Prop = { thing, at: [0, 0, 0], turn: 0, tilt: [0, 0], size: 1, k: 0, shown: true, hold: null };
      this.props.set(name, prop); markActor(thing.object); this.theatre.scene.add(thing.object);
      this.put(prop, { ...prop, ...p } as Prop, true);
    }
  }
  /** Puts a thing where it belongs; `all`: whatever it was before. */
  private put(p: Prop, to: Omit<Prop, 'thing'>, all = false) {
    const o = p.thing.object, moved = all || to.k !== p.k;
    p.at = [...to.at]; p.turn = to.turn; p.tilt = [...to.tilt]; p.size = to.size; p.k = to.k; p.shown = to.shown; p.hold = to.hold;
    o.position.set(...p.at); o.rotation.set(p.tilt[0] * RAD, p.turn * RAD, p.tilt[1] * RAD, 'YXZ'); o.scale.setScalar(p.size); o.visible = p.shown;
    if (moved) p.thing.set?.(p.k);
  }

  who(role: Role): Performer | undefined { return this.cast[role]; }
  get paused(): boolean { return this.halted; }
  /** Seconds into the paragraph that is being told. They wait for the narrator like everything else. */
  get seconds(): number { return this.timeline.t; }
  /** Everything stands still, the narrator too. */
  pause(on: boolean) { if (on === this.halted) return; this.halted = on; if (!this.done) this.talk.hush(on); }
  /** The device cannot keep up: what is out of focus is what nobody misses. */
  spare(): boolean { const had = this.theatre.blur > 0; this.theatre.blur = 0; return had; }
  /** What the narrator is saying. */
  get line(): string | null { return this.talk.line; }
  private stand(role: Role, s: Partial<Standing>) {
    const p = this.cast[role]!;
    p.place(...(s.at ?? [p.x, p.z]), s.heading === undefined ? p.heading : s.heading * RAD); p.visible = true;
    if (s.rest) p.settle(this.own(p, s.rest));
    if (!p.gaze) this.gaze(role, role === 'hero' ? 'rival' : 'hero');
  }
  /** `present`, `taunt`, `beaten` and `own` stand for what this figure does then, whoever it is. */
  private own(p: Performer, id: string): string { return id === 'present' ? p.manner.present[0] : id === 'taunt' ? p.manner.taunt : id === 'beaten' ? p.manner.beaten : id === 'own' ? p.rests[0] : id; }
  private gaze(role: Role, at: Role | 'camera' | V3 | null) { const p = this.cast[role]!; p.gaze = at === null ? null : at === 'camera' ? this.theatre.idle.audience : typeof at === 'string' ? this.cast[at] ?? null : new Vector3(...at); }

  // ---------------------------------------------------------------- one paragraph after the other
  private begin(i: number) {
    this.beat = i; this.since = 0;
    const beat = this.o.plan.beats[i], talk = (this.talk = new DialogueController(this.o.text[i] ?? '', beat.say ?? 0.6, this.skipping ? null : this.o.voice ?? null));
    const cues = beat.cues.map((m) => this.cue(m)), end = cues.reduce((s, c) => Math.max(s, c.at + (c.for ?? 0)), 0);
    this.timeline = new Timeline(cues, Math.max(talk.length + (beat.rest ?? 0.7), end));
    this.timeline.update(0);
  }
  private forward() {
    if (this.beat + 1 < this.length) { this.begin(this.beat + 1); return; }
    this.beat = this.length; this.done = true; this.pace = 1; this.talk.stop();
    // nobody freezes when the story is told: from now on they do what they do while they wait. Whoever sits stays where they are
    for (const p of this.theatre.booked) if (p.rest !== 'seat' && p.rest !== p.manner.beaten) this.theatre.booked.delete(p);
  }
  /** Ends this paragraph at once. */
  next() {
    if (this.done) return;
    this.skipping = true; this.talk.stop(); this.timeline.skip(); this.arrive(); this.skipping = false;
    this.dip = 1; this.forward();
  }
  /** Ends the scene at once. */
  skip() {
    if (this.done) return;
    this.skipping = true; this.talk.stop();
    while (!this.done) { this.timeline.skip(); this.forward(); }
    this.arrive(); this.skipping = false; this.dip = 1;
  }
  /** Whoever is still on their way is there. */
  private arrive() { for (const [role, way] of this.ways) { const p = this.cast[role]!; if (p.walking) p.place(...way.at, way.heading); } this.cut = true; }
  private ways = new Map<Role, { at: [number, number]; heading: number }>();

  private cue(m: Moment): Cue {
    const { theatre: th } = this, dt = () => this.step;
    switch (m.do) {
      case 'camera': {
        const { shot, to } = m, take = (s: Shot, cut: boolean) => { if (m.at < this.since) return; this.since = m.at; this.shot = s; this.firm = m.firm ?? (to ? 9 : 1.9); if (cut) this.cut = true; };
        if (!to) return { at: m.at, run: () => take(shot, (m.cut ?? true) || this.skipping) };
        let first = true; const by = m.even ? (u: number) => u : ease;
        if (this.o.still) return { at: m.at, run: () => take(to, true) };
        return { at: m.at, for: m.for ?? 4, run: (u) => { take(u >= 1 ? { ...to, of: to.of } : { ...between(shot, to, by(u)), of: shot.of, focus: shot.focus, up: shot.up && to.up ? between({ ...shot, ...shot.up }, { ...to, ...to.up }, by(u)) : undefined }, (first && (m.cut ?? true)) || this.skipping); first = false; } };
      }
      case 'act': return { at: m.at, passing: true, run: () => { const p = this.cast[m.who]!; p.play(this.own(p, m.id), { seconds: m.seconds, rounds: m.rounds, from: m.from }); } };
      case 'rest': return { at: m.at, run: () => { const p = this.cast[m.who]!; p.settle(this.own(p, m.id)); } };
      case 'walk': return { at: m.at, run: () => {
        const p = this.cast[m.who]!, last = m.path[m.path.length - 1], heading = m.heading === undefined ? p.heading : m.heading * RAD;
        p.visible = true; this.ways.set(m.who, { at: [last[0], last[1]], heading });
        if (this.skipping) p.place(last[0], last[1], heading); else p.walk({ path: m.path.map(([x, z]) => ({ x, z })), gait: m.gait, pace: m.pace, heading, arms: m.arms });
        if (!p.gaze) this.gaze(m.who, m.who === 'hero' ? 'rival' : 'hero');
      } };
      case 'stand': return { at: m.at, run: () => this.stand(m.who, { at: m.on, heading: m.heading, rest: m.rest }) };
      case 'turn': return { at: m.at, run: () => { const p = this.cast[m.who]!; if (this.skipping) p.place(p.x, p.z, m.heading * RAD); else p.turn(m.heading * RAD); } };
      case 'leave': return { at: m.at, run: () => { this.cast[m.who]!.visible = false; } };
      case 'look': return { at: m.at, run: () => this.gaze(m.who, m.to) };
      case 'face': return { at: m.at, run: () => { this.cast[m.who]!.face = m.mood; } };
      case 'sound': return { at: m.at, passing: true, run: () => this.o.sound?.(m.id, m.gain, m.pan) };
      case 'light': return { at: m.at, run: () => { th.env.weather = { ...th.env.weather, ...m.weather }; if (m.snap || this.skipping) th.env.snap(); } };
      case 'air': return { at: m.at, for: m.for, passing: true, run: () => { if (m.for) breathe(m.air, th.fx, m.x, m.z, dt(), m.k ?? 1); else burst(m.air, th.fx, m.x, m.z); } };
      case 'glint': return { at: m.at, passing: true, run: () => {
        const p = this.cast[m.who]!, { position: from } = th.director.cam, g = th.fx.group.position;
        p.head(pa); pa.y -= 0.02; pb.copy(from).sub(pa).normalize(); pa.addScaledVector(pb, 0.17).sub(g);
        for (const [size, life, rot, spin] of [[0.42, 0.75, 0.1, 0.9], [0.2, 0.55, 0.85, -1.4]] as const) th.fx.particles.emit({ sprite: 'flare', x: pa.x, y: pa.y, z: pa.z, size, grow: 0.15, life, rot, spin, color: '#ffffff', power: 3.4 });
        this.o.sound?.('buff', 0.5);
      } };
      case 'flash': return { at: m.at, passing: true, run: () => { if (!this.o.still) th.flash(...((m.colour ?? [0.75, 0.85, 1]).map((c) => c * (m.power ?? 0.6)) as [number, number, number])); } };
      case 'shake': return { at: m.at, passing: true, run: () => th.director.shake(m.power ?? 0.5) };
      case 'crowd': return { at: m.at, passing: true, run: () => { th.excitement = m.k; } };
      case 'slow': { let from = -1; return { at: m.at, for: m.for ?? 0.25, run: (u) => { if (from < 0) from = this.pace; this.pace = from + (m.to - from) * u; } }; }
      case 'rain': return { at: m.at, for: m.for, passing: true, run: () => confetti(th.fx, m.x, dt(), m.k ?? 1, m.accent) };
      case 'rule': return { at: m.at, for: m.for, passing: true, run: (u) => { this.pf = m.pf + ((m.to ?? m.pf) - m.pf) * u; } };
      case 'fade': { let from = -1; return { at: m.at, for: m.for ?? 0.6, run: (u) => { if (from < 0) from = this.dark; this.dark = from + (m.to - from) * u; } }; }
      case 'thing': {
        const p = this.props.get(m.id)!, { to } = m, how = HOW[m.how ?? 'soft'];
        let a: Omit<Prop, 'thing'> | null = null;
        const run = (u: number) => {
          a ??= { at: [...p.at], turn: p.turn, tilt: [...p.tilt], size: p.size, k: p.k, shown: p.shown, hold: p.hold };
          const e = u >= 1 ? 1 : how(u), mix = (x: number, y: number | undefined) => (y === undefined ? x : x + (y - x) * e);
          this.put(p, { at: [mix(a.at[0], to.at?.[0]), mix(a.at[1], to.at?.[1]), mix(a.at[2], to.at?.[2])], turn: mix(a.turn, to.turn), tilt: [mix(a.tilt[0], to.tilt?.[0]), mix(a.tilt[1], to.tilt?.[1])], size: mix(a.size, to.size), k: mix(a.k, to.k), shown: to.shown ?? (to.at || to.k !== undefined ? true : a.shown), hold: to.hold === undefined ? a.hold : to.hold });
        };
        return m.for ? { at: m.at, for: m.for, run } : { at: m.at, run: () => run(1) };
      }
    }
  }

  // ---------------------------------------------------------------- pictures
  private step = 0;
  /** Where a shot is at the moment. */
  private resolve(s: Shot): Framing {
    const p = s.of && this.cast[s.of], move = (at: V3): [number, number, number] => (p ? [p.x + at[0], p.head(eyes).y * 0.25 + p.eye * 0.75 + at[1], p.z + at[2]] : [...at]);
    const f: Framing = p ? { ...s, at: move(s.at), up: s.up && { ...s.up, ...(s.up.at ? { at: move(s.up.at) } : {}) } } : s;
    return this.theatre.director.upright ? { ...f, up: { ...this.narrow({ ...f, ...f.up }), ...f.up } } : f;
  }
  /**
   * An upright picture has little room beside what matters: it is taken from nearer, but whoever is well inside of the shot stays in it. And the
   * camera takes a wider angle rather than backing into the wall.
   */
  private narrow(f: Framing): Partial<Framing> {
    const yaw = f.yaw * RAD, far = (FURTHER * Math.max(f.wide / 3.55, f.high / 1.51)) / Math.tan((f.fov * RAD) / 2), least = f.wide * NARROW;
    // what a wide screen really shows: where the height decides, it is more than the shot asks for, and whoever stands there belongs to it as well
    const seen = Math.max(f.wide, (f.high * 16) / 9 / (1 - BARS.top - BARS.bottom));
    let wide = least;
    for (const role of ['hero', 'rival'] as const) {
      const p = this.cast[role]; if (!p?.visible) continue;
      const x = p.x - f.at[0], z = p.z - f.at[2], near = far - x * Math.sin(yaw) - z * Math.cos(yaw), off = (Math.abs(x * Math.cos(yaw) - z * Math.sin(yaw)) * far) / Math.max(0.5, near);
      wide = Math.max(wide, least + (Math.min(1.12 * seen, Math.max(2 * off + 0.64, 2.24 * off)) - least) * (1 - MathUtils.smoothstep((2 * off) / seen, 0.78, 1.04)));
    }
    return { wide, reach: far };
  }
  update(dt: number) {
    if (this.halted) return;
    this.step = dt * this.pace; this.pf += this.step * 60;
    if (!this.done) {
      // the picture waits for a voice that needs longer
      if (this.talk.update(this.timeline.t, dt)) this.timeline.update(dt);
      if (this.timeline.done) this.forward();
    }
    const { theatre: th } = this, d = th.director, f = this.resolve(this.shot);
    if (this.cut) { d.go(f, { cut: true }); this.cut = false; } else d.follow(f, this.firm);
    for (const p of this.props.values()) if (p.shown) p.thing.update?.(th.time, this.step, th);
    this.dip = Math.max(0, this.dip - dt * 3.2);
    th.fade = 1 - (1 - this.dark) * (1 - this.dip);
    th.update(this.step, dt);
    for (const p of this.props.values()) if (p.hold && p.shown) this.carry(p);
  }
  /** Whatever is in a hand goes where the hand has gone in this picture. */
  private carry(p: Prop) {
    const { who, hand } = p.hold!, by = this.cast[who]!, o = p.thing.object;
    if (hand === 'both') {
      // on two arms it stays upright and gives way a little to the steps
      by.palm('l', pa); by.palm('r', pb); const lean = (pa.y - pb.y) * 1.2, t = this.theatre.time;
      o.position.copy(pa).add(pb).multiplyScalar(0.5); o.rotation.set(0.03 * Math.sin(t * 2.3) - 0.04, by.heading + p.turn * RAD, lean + 0.025 * Math.sin(t * 3.1), 'YXZ');
      o.position.x += Math.sin(by.heading) * p.at[2]; o.position.y += p.at[1]; o.position.z += Math.cos(by.heading) * p.at[2];
      return;
    }
    // out of the palm, towards the thumb, along the fingers: whoever looks the other way holds it in their other hand, whose palm is on the other side of that frame
    by.palm(hand, pa, qa); o.position.set(p.at[0] * by.view.direction * (hand === 'r' ? 1 : -1), p.at[1], p.at[2]).applyQuaternion(qa).add(pa); o.rotation.set(p.tilt[0] * RAD, p.turn * RAD, p.tilt[1] * RAD, 'YXZ'); o.quaternion.premultiply(qa);
  }
  /** How the stage looks, in numbers: a scene that was skipped has to end like one that was watched. */
  state() {
    const n = (v: number) => Math.round(v * 1000) / 1000 + 0, { light, colour, tint, crowd } = this.theatre.env.weather;
    return {
      cast: Object.fromEntries((['hero', 'rival'] as const).flatMap((r) => { const p = this.cast[r]; return p ? [[r, { x: n(p.x), z: n(p.z), heading: n(Math.atan2(Math.sin(p.heading), Math.cos(p.heading))), visible: p.visible, rest: p.rest }]] : []; })),
      things: Object.fromEntries([...this.props].map(([id, p]) => [id, { at: p.at.map(n), turn: n(p.turn), tilt: p.tilt.map(n), size: n(p.size), k: n(p.k), shown: p.shown, hold: p.hold ?? null }])),
      light: { light: n(light), colour: n(colour), tint, crowd: n(crowd) }, shot: { at: this.shot.at.map(n), yaw: n(this.shot.yaw), pitch: n(this.shot.pitch), wide: n(this.shot.wide), of: this.shot.of ?? null }, dark: n(this.dark),
    };
  }
  draw() { this.theatre.draw(); }
  dispose() { this.talk.stop(); this.theatre.dispose(); this.shop.dispose(); }
}
