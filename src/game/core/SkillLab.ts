import { buildFighterDef } from '@/game/characters/derive';
import { ROSTER } from '@/game/characters/roster';
import { ENERGY_MAX } from '@/game/combat/constants';
import { createMatch, perform, step } from '@/game/combat/sim';
import { Btn, type FighterDef, type MatchState, type MoveDef, type SimEnv, type SimEvent } from '@/game/combat/types';
import { isAnswer, lookOf } from '@/game/effects/skills/looks';
import { WORLD_MOVES, type WorldMoveId, type WorldQuality } from '@/game/effects/world/moves';

/** The three sets of the effect lab with their keys, as delivered. */
export const LAB_SETS: readonly { title: string; moves: readonly (readonly [key: string, id: WorldMoveId, kind: string])[] }[] = [
  { title: 'Plenum-Ultimates', moves: [['Q', 'misstrauensvotum', 'Ultimate'], ['W', 'bundestagsbeben', 'Ultimate'], ['E', 'sondervermoegen', 'Ultimate'], ['R', 'koalitionsbruch', 'Ultimate'], ['T', 'neuwahlen', 'Ultimate'], ['Z', 'artikelEins', 'Ultimate']] },
  { title: 'Deutschland-Set', moves: [['5', 'aktenlawine', 'Skill'], ['6', 'schuldenbremse', 'Skill'], ['7', 'ampelkrise', 'Skill'], ['8', 'zweitstimme', 'Skill'], ['9', 'torDerEinheit', 'Ultimate'], ['0', 'bundesadler', 'Ultimate']] },
  { title: 'Klassiker', moves: [['1', 'kanzlerblock', 'Defensiv'], ['2', 'gruenerWirbel', 'Skill'], ['3', 'schwarzfelsSchlag', 'Skill'], ['4', 'kanzlerKonter', 'Ultimate']] },
];
export const LAB_KEYS: ReadonlyMap<string, WorldMoveId> = new Map(LAB_SETS.flatMap((s) => s.moves.map(([k, id]) => [k, id] as const)));
const WIDE: ReadonlySet<WorldMoveId> = new Set(LAB_SETS[0].moves.map(([, id]) => id));

export interface LabValues { particles: number; size: number; speed: number; light: number; shake: number; motion: number; stop: number; startTime: number; contactTime: number; endTime: number }
/** Smallest and largest value and step of every knob, as in the lab. */
export const LAB_RANGES: { readonly [K in keyof LabValues]: readonly [min: number, max: number, step: number] } = {
  particles: [0, 2, 0.05], size: [0.4, 2, 0.05], speed: [0.4, 2, 0.05], light: [0, 2, 0.05], shake: [0, 2, 0.05], motion: [0, 1, 0.05], stop: [0, 220, 1],
  startTime: [0.12, 1.5, 0.01], contactTime: [0.12, 1.5, 0.01], endTime: [0.12, 2.4, 0.01],
};
export type LabPhase = 'idle' | 'start' | 'contact' | 'end';
export type LabMode = '' | 'start' | 'contact' | 'end';
export type LabQuality = 'auto' | WorldQuality;
/** What the effects are drawn with at the moment. */
export interface LabTuning { quality: WorldQuality; particles: number; light: number; size: number; motion: number; shake: number; contact: number; end: number }
/** How the picture is taken: the camera of the fight, or the one of the lab with its distance and the height it looks at. */
export interface LabPicture { own: boolean; distance: number; look: number; /** strength of the ring round the place of the contact */ ring: number; move: WorldMoveId }

/** What the lab needs from the fight it takes place in. */
export interface LabHost {
  readonly env: SimEnv;
  state(): MatchState;
  /** quality the effects have in a fight on this device */
  readonly quality: WorldQuality;
  /** what the other one is told to do */
  buttons(s: MatchState, who: 0 | 1): number;
  /** Both go to these places in a new match, nothing is left of what was before. */
  place(x0: number, x1: number): void;
  perform(who: 0 | 1, move: string): void;
  step(masks: [number, number]): SimEvent[];
  /** Moves the picture on: progress between the last two steps, steps gone by, seconds for bodies and for effects. */
  move(alpha: number, frames: number, body: number, effect: number): void;
  tune(t: LabTuning): void;
  /** a panel covers this share of the picture at its lower and at its right edge */
  cover(below: number, right: number): void;
  picture(p: LabPicture): void;
  /** lets go of a contact that is still running */
  release(): void;
}

/** prefix of attacks a figure only has while the lab is open */
const LENT = 'lab:';
const shows = (m: MoveDef, id: WorldMoveId, plain = false): boolean => { const w = lookOf(m)?.world; return w?.id === id && !isAnswer(m) && !(plain && w.style); };
/**
 * The attack that carries an effect: the figure's own one if it has it, otherwise it is borrowed from whoever does. So everybody can try all
 * sixteen, with the frames, boxes and bodies of the real attack.
 */
export function lend(def: FighterDef, id: WorldMoveId): string {
  const own = Object.values(def.moves).find((m) => !m.id.startsWith(LENT) && shows(m, id)), key = LENT + id;
  if (own) return own.id;
  if (def.moves[key]) return key;
  for (const c of ROSTER) {
    const from = buildFighterDef(c).moves, m = Object.values(from).find((x) => shows(x, id, true));
    if (!m) continue;
    const reply = m.counterInto && `${key}:${m.counterInto}`;
    if (reply) def.moves[reply] = { ...from[m.counterInto!], id: reply };
    def.moves[key] = { ...m, id: key, counterInto: reply };
    return key;
  }
  throw new Error(`no attack shows ${id}`);
}
/** Who has an attack with this effect in a fight, and what it is called there. */
export function bearers(id: WorldMoveId): { who: string; name: string }[] {
  return ROSTER.flatMap((c) => { const m = Object.values(buildFighterDef(c).moves).find((x) => shows(x, id)); return m ? [{ who: c.id, name: m.name }] : []; });
}
/** Takes back everything that was borrowed. */
export function giveBack(def: FighterDef) { for (const k of Object.keys(def.moves)) if (k.startsWith(LENT)) delete def.moves[k]; }

export interface Plan { move: string; gap: number; /** steps until the first contact, or until the attack is over */ steps: number; /** step in which the other one strikes, -1: never */ strike: number; met: boolean }
/** steps after which nothing more is going to meet */
const LONGEST = 170, STRIKE = 3;
const range = (from: number, to: number, by: number): number[] => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by);

/**
 * Plays an attack without picture to find out from where it meets, and when. Attacks that need a blow to answer get one. The simulation is
 * deterministic, so what happens here happens in the same way in front of the camera.
 */
export function rehearse(env: SimEnv, move: string, buttons: LabHost['buttons'], turned = false): Plan {
  const m = env.def[0].moves[move], waits = !!m.counterWindow, armed = !!m.armor && !m.flash && m.hits.length > 0 && lookOf(m)?.world?.id === 'kanzlerblock';
  // in vain: the preparation is over as soon as it cannot meet any more
  const over = m.projectile ? LONGEST : waits ? m.counterWindow![1] : m.startup + m.active;
  const run = (gap: number, strike: number): Plan & { felt: boolean } => {
    const s = createMatch(env, 'fight'), side = turned ? -1 : 1; let felt = false;
    s.f[0].x = -side * gap / 2; s.f[1].x = side * gap / 2; s.f[0].facing = turned ? -1 : 1; s.f[1].facing = turned ? 1 : -1; s.f[0].energy = ENERGY_MAX;
    perform(s, 0, move, env);
    for (let i = 1; i <= LONGEST; i++) {
      step(s, [0, strike < 0 ? buttons(s, 1) : blow(strike, i)], env); s.freeze = 0;
      for (const e of s.events) { if ((e.t === 'armor' || e.t === 'parry') && e.who === 0) felt = true; if (meets(e)) return { move, gap, steps: i, strike, met: true, felt }; }
      if (s.f[0].state !== 'ATTACKING' && !s.proj.length) return { move, gap, steps: Math.min(i, over), strike, met: false, felt };
    }
    return { move, gap, steps: over, strike, met: false, felt };
  };
  if (waits || armed) for (const strike of range(18, 0, -1)) for (const gap of [1.1, 1, 0.95, 0.9, 1.25, 1.4]) { const p = run(gap, strike); if (p.met && p.felt) return p; }
  // from as far away as it still meets, less a hand's breadth: neither from afar nor on top of each other
  const far = m.flash ? [2.4, 2.1, 1.8, 1.5, 1.2] : m.projectile ? [2.8, 2.4, 2, 1.6, 1.2] : range(2.3, 0.9, -0.1), first = far.map((g) => run(g, -1)).find((p) => p.met);
  if (!first) return run(m.flash ? 1.8 : 1.2, -1);
  if (m.flash || m.projectile) return first;
  const near = run(Math.max(0.95, first.gap - 0.2), -1);
  return near.met ? near : first;
}
const meets = (e: SimEvent): boolean => (e.t === 'hit' || e.t === 'block') && e.by === 0;
const blow = (from: number, i: number): number => (i > from && i <= from + STRIKE ? Btn.LP : 0);

/** pictures a second below which "Auto" takes a level less, twice in a row over this many pictures */
const SLOW = 46, SAMPLES = 28;
/** longest time one picture may stand for, in seconds; steps of the simulation that are shown at once */
const LONG = 0.067, CHUNK = 4;
/** where in the contact its picture is held, and where the fading away begins when it is wanted on its own */
const HELD = 0.35, LET_GO = 0.56;

/**
 * The skill lab: all sixteen effects of the supplied lab on the real figures. It is not an imitation of the fight but the fight itself, only at
 * another speed: the attack runs in the simulation, its boxes decide whether and when it meets, and the three phases stretch or squeeze the
 * steps in between to the seconds that are set. Knows neither canvas nor document.
 */
export class SkillLab {
  id: WorldMoveId = 'misstrauensvotum';
  phase: LabPhase = 'idle';
  /** 0..1 inside the phase */
  progress = 0;
  paused = false;
  /** the picture of the contact stands still */
  holding = false;
  /** a move has been chosen since the lab was opened or cleared */
  selected = false;
  readonly values: LabValues;
  hold = false; slow = false; calm: boolean; quality: LabQuality = 'auto';
  /** camera of the lab instead of that of the fight; the attacker stands on the right */
  studio = false; turned = false;
  plan: Plan | null = null;
  /** level "Auto" has come to, and pictures a second */
  auto: WorldQuality; fps = 0;
  /** width of the picture divided by its height */
  aspect = 16 / 9;
  /** called after every change that a panel shows, and after every picture */
  onChange: (() => void) | null = null; onPicture: (() => void) | null = null;

  private host: LabHost;
  private only: LabMode = '';
  private rest = 0;
  /** steps since the attack began, part of the next one that has gone by, and whether the last picture is out of date */
  private count = 0; private part = 0; private stale = true;
  private samples = 0; private sum = 0; private slowly = 0;
  private limit: number;

  /** `calm`: the player has asked for less movement; `pocket`: a phone, which may be slower before anything is left out */
  constructor(host: LabHost, calm: boolean, pocket: boolean) {
    this.host = host; this.calm = calm; this.auto = host.quality; this.limit = pocket ? 36 : SLOW;
    this.values = { particles: 1, size: 1, speed: 1, light: 1, shake: 1, motion: 1, stop: 0, startTime: 0, contactTime: 0, endTime: 0 };
    this.preset(); this.tune();
  }

  /** Times of the lab for this move. */
  preset() { const m = WORLD_MOVES[this.id], v = this.values; v.startTime = m.start; v.contactTime = m.contact; v.endTime = m.end; v.stop = m.stop; }
  /** Times the attack has in a fight. */
  fightTimes() {
    const m = this.host.env.def[0].moves[lend(this.host.env.def[0], this.id)], p = this.plan ?? this.rehearse(), last = m.hits.length ? m : this.host.env.def[0].moves[m.counterInto!];
    this.set('startTime', p.steps / 60); this.set('stop', Math.min(LAB_RANGES.stop[1], Math.round(((m.projectile?.hit ?? last.hits[0]).stop * 1000) / 60)));
    this.set('contactTime', WORLD_MOVES[this.id].contact); this.set('endTime', WORLD_MOVES[this.id].end);
  }
  set(k: keyof LabValues, v: number) { const [min, max] = LAB_RANGES[k]; this.values[k] = Math.max(min, Math.min(max, v)); this.touch(); }
  setQuality(q: LabQuality) { this.quality = q; this.touch(); }
  toggle(k: 'slow' | 'calm' | 'studio') { this[k] = !this[k]; this.touch(); }
  /** The attacker goes to the other side. */
  turn() { this.turned = !this.turned; if (this.phase === 'idle') this.clear(); else this.begin(this.id, this.only); }
  setHold(on: boolean) { this.hold = on; if (on) this.begin(this.id, 'contact'); else if (this.holding) { this.holding = false; this.only = ''; this.touch(); } }
  /** A panel covers this share of the picture at its lower and at its right edge: what matters moves out from under it. */
  cover(below: number, right: number) { this.host.cover(below, right); this.stale = true; }
  /** Something else has to be drawn although nothing moves. */
  refresh() { this.stale = true; }
  touch() { this.tune(); this.stale = true; this.onChange?.(); }

  private get level(): WorldQuality { return this.quality === 'auto' ? this.auto : this.quality; }
  /** Level the effects are drawn with. */
  get shown(): WorldQuality { return this.level; }
  private get motion(): number { return this.values.motion * (this.calm ? 0.3 : 1); }
  private tune() { const v = this.values; this.host.tune({ quality: this.level, particles: v.particles, light: v.light, size: v.size, motion: this.motion, shake: v.shake, contact: v.contactTime, end: v.endTime }); }
  /** Share of the three phases that is over. */
  get overall(): number {
    const { startTime: a, contactTime: b, endTime: c } = this.values, all = a + b + c;
    return this.phase === 'idle' ? 0 : (this.phase === 'start' ? this.progress * a : this.phase === 'contact' ? a + this.progress * b : a + b + this.progress * c) / all;
  }

  /** the step before the one in which it meets */
  private get last(): number { return Math.max(1, this.plan!.steps - 1); }
  private rehearse(): Plan { return rehearse(this.host.env, lend(this.host.env.def[0], this.id), this.host.buttons, this.turned); }
  private stand(gap: number) { const s = this.turned ? -1 : 1; this.host.place((-s * gap) / 2, (s * gap) / 2); this.host.state().f[0].energy = ENERGY_MAX; this.count = this.part = 0; }

  /** Starts a move, or only shows one of its phases. */
  begin(id: WorldMoveId, mode: LabMode = '') {
    if (id !== this.id) { this.id = id; this.preset(); }
    this.selected = true; this.paused = this.holding = false; this.only = mode; this.rest = 0;
    const p = (this.plan = this.rehearse());
    this.tune(); this.stand(p.gap); this.host.perform(0, p.move); this.enter('start'); this.next();
    if (mode === 'contact' || mode === 'end' || (!mode && this.hold)) {
      this.play(this.last, this.values.startTime, this.last); this.progress = 1; this.meet();
      if (mode === 'end') { this.rest = 0; if (this.phase === 'contact') { this.skip(LET_GO); this.host.release(); this.enter('end'); } }
    }
    this.stale = true; this.onChange?.();
  }
  /** Everybody goes back to their place. */
  clear() { this.paused = this.holding = false; this.only = ''; this.rest = 0; this.stand(this.plan?.gap ?? 2.8); this.enter('idle'); this.stale = true; this.onChange?.(); }
  /** Plays, stops and goes on, as the button of the lab does. */
  togglePause() {
    if (this.phase === 'idle') { this.begin(this.id); return; }
    if (this.holding) { this.holding = this.hold = this.paused = false; this.only = ''; } else { if (this.paused && this.progress >= 1) this.only = ''; this.paused = !this.paused; }
    this.onChange?.();
  }

  private enter(p: LabPhase) { this.phase = p; this.progress = 0; this.onChange?.(); }
  /** One step of the simulation. The pause of a hit is the business of the lab, which has a knob for it. */
  private next(): SimEvent[] {
    const p = this.plan, strikes = !!p && p.strike >= 0 && this.phase !== 'idle';
    this.count++;
    const events = this.host.step([0, strikes ? blow(p.strike, this.count) : this.host.buttons(this.host.state(), 1)]);
    this.host.state().freeze = 0;
    return events;
  }
  /** Shows some more steps in `seconds` of the lab. `last`: the step after which nobody goes on by themselves. */
  private play(frames: number, seconds: number, last = Infinity, body = frames / 60) {
    let left = frames;
    do {
      const f = Math.min(CHUNK, left), share = frames > 0 ? f / frames : 1; left -= f; this.part += f;
      while (this.part >= 1 && this.count < last) { this.next(); this.part--; }
      if (this.count >= last) this.part = Math.min(1, this.part);
      this.host.move(this.part, f, body * share, seconds * share);
    } while (left > 1e-6);
  }
  /** Goes on to a place inside the contact without showing what is before it. */
  private skip(to: number) { const s = to * this.values.contactTime; this.play(to * WORLD_MOVES[this.id].contact * 60, s); this.progress = to; }
  /** The step in which it meets, or does not. */
  private meet() {
    const met = this.next().some(meets);
    this.part = 1; this.host.move(1, 1, 1 / 60, 0); this.part = 1;
    if (!met) { this.enter('end'); return; }
    this.rest = this.values.stop / 1000; this.enter('contact');
    if (this.hold) { this.rest = 0; this.skip(HELD); this.holding = true; this.onChange?.(); }
  }

  /** `raw`: seconds since the last picture. Returns whether there is something new to draw. */
  run(raw: number): boolean {
    const moving = this.phase !== 'idle' && !this.paused && !this.holding, dt = Math.min(raw, LONG);
    if (this.phase === 'idle') this.play(dt * 60, dt);
    else if (moving) this.advance(dt);
    else if (!this.stale) return false;
    else this.host.move(this.part, 0, 0, 0);
    this.stale = false; if (moving) this.measure(raw);
    this.frame(); this.onPicture?.();
    return true;
  }
  private advance(dt: number) {
    if (this.rest > 0) { this.rest = Math.max(0, this.rest - dt); this.host.move(1, 0, 0, 0); return; }
    const v = this.values, m = WORLD_MOVES[this.id], long = this.phase === 'start' ? v.startTime : this.phase === 'contact' ? v.contactTime : v.endTime, before = this.progress;
    this.progress = Math.min(1, before + (dt * v.speed * (this.slow ? 1 / 3 : 1)) / long);
    const share = this.progress - before, seconds = share * long;
    if (this.phase === 'start') {
      this.play(share * this.last, seconds, this.last);
      if (this.progress >= 1) { if (this.only === 'start') { this.paused = true; this.onChange?.(); } else this.meet(); }
      return;
    }
    // bodies keep the speed they have in a fight, as long as nobody stretches the phase
    this.play(share * (this.phase === 'contact' ? m.contact : m.end) * 60, seconds);
    if (this.progress < 1) return;
    if (this.phase === 'end') this.enter('idle'); else if (this.only === 'contact') { this.paused = true; this.onChange?.(); } else this.enter('end');
  }
  /** Camera and ring for the picture that comes next. */
  private frame() {
    const m = WORLD_MOVES[this.id], wide = WIDE.has(this.id), k = !m.ultimate || this.phase === 'idle' ? 0 : this.phase === 'start' ? this.progress : this.phase === 'contact' ? 1 : 1 - this.progress, cinema = k * this.motion;
    this.host.picture({
      own: this.studio, move: this.id, ring: this.phase === 'contact' && this.progress < 0.4 ? 0.38 * (1 - this.progress / 0.4) : 0,
      distance: Math.max(6.65, (wide ? 6.3 : 5) / Math.max(0.65, this.aspect)) + (wide ? 0.21 : -0.47) * cinema, look: 1.02 + (wide ? 0.22 * cinema : 0),
    });
  }
  private measure(raw: number) {
    if (raw <= 0 || raw >= 0.38) return;
    this.sum += raw;
    if (++this.samples < SAMPLES) return;
    this.fps = Math.round(this.samples / this.sum); this.samples = this.sum = 0;
    this.slowly = this.fps < this.limit ? this.slowly + 1 : Math.max(0, this.slowly - 1);
    if (this.slowly >= 2 && this.quality === 'auto' && this.auto !== 'low') { this.auto = this.auto === 'high' ? 'medium' : 'low'; this.slowly = 0; this.touch(); }
  }
}
