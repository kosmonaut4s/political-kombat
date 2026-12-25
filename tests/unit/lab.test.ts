import { beforeAll, describe, expect, it } from 'vitest';
import { CHARACTER_IDS } from '@/game/characters/roster';
import { createMatch, perform, step } from '@/game/combat/sim';
import { Btn, type MatchRules, type MatchState, type SimEvent } from '@/game/combat/types';
import { giveBack, LAB_KEYS, LAB_RANGES, LAB_SETS, type LabHost, type LabPhase, type LabPicture, type LabTuning, type LabValues, lend, rehearse, SkillLab } from '@/game/core/SkillLab';
import { WORLD_IDS, WORLD_MOVES } from '@/game/effects/world/moves';
import { Easel, type Mark } from './easel';
import { envOf } from './helpers';
import { Puppet, readMotion, Stage } from './stage';

const RATE = 60, TRAINING = { training: { infiniteEnergy: true, regen: true }, time: 0, finishers: false } as Partial<MatchRules>;
const stands = () => 0, blocks = () => Btn.BLOCK, ducks = () => Btn.DOWN, leaps = (s: MatchState) => (s.frame % 50 < 4 ? Btn.UP : 0);
const meets = (e: SimEvent) => (e.t === 'hit' || e.t === 'block') && e.by === 0;

interface Log { events: { e: SimEvent; phase: LabPhase }[]; /** seconds shown of the bodies and of the effects */ body: number; effect: number; frames: number; drawn: number; picture: LabPicture | null; tuning: LabTuning | null; released: number; placed: number }
/** The lab on a real simulation, but without a picture. */
function bench(a = 'merz', b = 'scholz', partner: LabHost['buttons'] = stands, calm = false, pocket = false) {
  const env = envOf(a, b, TRAINING), log: Log = { events: [], body: 0, effect: 0, frames: 0, drawn: 0, picture: null, tuning: null, released: 0, placed: 0 };
  let s = createMatch(env, 'fight');
  const lab: SkillLab = new SkillLab({
    env, quality: 'high', state: () => s, buttons: partner,
    place: (x0, x1) => { s = createMatch(env, 'fight'); s.f[0].x = x0; s.f[1].x = x1; s.f[0].facing = x0 < x1 ? 1 : -1; s.f[1].facing = x0 < x1 ? -1 : 1; log.placed++; },
    perform: (who, id) => perform(s, who, id, env),
    step: (masks) => { step(s, masks, env); for (const e of s.events) log.events.push({ e, phase: lab.phase }); return s.events; },
    move: (alpha, frames, body, effect) => { expect(alpha).toBeGreaterThanOrEqual(0); expect(alpha).toBeLessThanOrEqual(1); log.frames += frames; log.body += body; log.effect += effect; },
    tune: (t) => { log.tuning = t; }, cover: () => {}, picture: (p) => { log.picture = p; }, release: () => { log.released++; },
  }, calm, pocket);
  /** Runs on until `until` is true or the time is up. Returns the pictures that were shown in each phase. */
  const run = (until: () => boolean = () => false, seconds = 12, rate = RATE) => {
    const n: Record<LabPhase, number> = { idle: 0, start: 0, contact: 0, end: 0 };
    for (let i = 0; i < seconds * rate && !until(); i++) { n[lab.phase]++; if (lab.run(1 / rate)) log.drawn++; }
    return n;
  };
  return { lab, log, run, env, state: () => s };
}
const idle = (l: SkillLab) => () => l.phase === 'idle';

describe('skill lab', () => {
  it('has the sixteen moves of the supplied lab on its keys', () => {
    const all = LAB_SETS.flatMap((s) => s.moves);
    expect(all.map(([, id]) => id).sort()).toEqual([...WORLD_IDS].sort());
    expect([...LAB_KEYS.keys()].join('')).toBe('QWERTZ5678901234');
    for (const [, id, kind] of all) if (WORLD_MOVES[id].ultimate) expect(kind).toBe('Ultimate');
  });

  it.each(CHARACTER_IDS)('%s can show every move, and it meets from both sides', (id) => {
    const env = envOf(id, id === 'merz' ? 'scholz' : 'merz', TRAINING), before = Object.keys(env.def[0].moves);
    for (const w of WORLD_IDS) for (const turned of [false, true]) {
      const key = lend(env.def[0], w), p = rehearse(env, key, stands, turned);
      expect(p.met, `${w}${turned ? ' to the left' : ''}`).toBe(true);
      expect(p.gap, w).toBeGreaterThan(0.8);
      // answers and shields get a blow they can deal with
      for (const [k, m] of Object.entries(env.def[0].moves)) { expect(m.id, 'picture and sound look a move up by its id').toBe(k); if (m.counterInto) expect(env.def[0].moves[m.counterInto]).toBeDefined(); }
      expect(p.strike >= 0, w).toBe(w === 'kanzlerKonter' || w === 'kanzlerblock');
    }
    expect(Object.keys(env.def[0].moves).length).toBeGreaterThan(before.length);
    giveBack(env.def[0]);
    expect(Object.keys(env.def[0].moves)).toEqual(before);
  });

  it('runs through the phases in the time that is set, whatever the frame rate', () => {
    for (const id of WORLD_IDS) for (const rate of [60, 25]) {
      const { lab, run, log } = bench();
      lab.begin(id);
      expect(lab.plan!.met).toBe(true); expect(log.events.some(({ e }) => meets(e)), `${id}: meets at once`).toBe(false);
      const n = run(idle(lab), 12, rate), m = WORLD_MOVES[id], slack = 3 / rate;
      expect(Math.abs(n.start / rate - m.start), `${id} preparation at ${rate}`).toBeLessThan(slack);
      expect(Math.abs(n.contact / rate - m.contact - m.stop / 1000), `${id} contact at ${rate}`).toBeLessThan(slack);
      expect(Math.abs(n.end / rate - m.end), `${id} end at ${rate}`).toBeLessThan(slack);
      // the simulation has met in the very step the preparation ends with
      const first = log.events.find(({ e }) => meets(e))!;
      expect(first.phase, id).toBe('start');
      // and the effect has been moved on by as much time as it has been seen for
      expect(Math.abs(log.effect - m.start - m.contact - m.end), `${id}: time of the effect`).toBeLessThan(0.14);
    }
  });

  it('meets in the step the rehearsal has found, against everybody who stands, ducks, jumps or blocks', () => {
    for (const partner of [stands, ducks, leaps, blocks]) for (const id of WORLD_IDS) {
      const { lab, run, log } = bench('habeck', 'soeder', partner);
      lab.begin(id);
      const { met, steps } = lab.plan!;
      let count = 0; const at = () => log.events.findIndex(({ e }) => meets(e)) >= 0;
      while (!at() && lab.phase === 'start' && count++ < 400) lab.run(1 / RATE);
      expect(at(), `${id}`).toBe(met);
      if (met) expect(steps, id).toBeGreaterThan(3);
      const n = run(idle(lab));
      // what misses goes out without a contact
      if (!met) expect(n.contact, id).toBe(0);
      expect(lab.phase).toBe('idle');
    }
  });

  it('is slower in slow motion and faster at a higher speed, but the pause of the hit stays', () => {
    const long = (f: (l: SkillLab) => void) => { const { lab, run } = bench(); lab.begin('schwarzfelsSchlag'); f(lab); return run(idle(lab)); };
    const usual = long(() => {}), slow = long((l) => l.toggle('slow')), fast = long((l) => l.set('speed', 2)), stop = WORLD_MOVES.schwarzfelsSchlag.stop * RATE / 1000;
    expect(slow.start / usual.start).toBeCloseTo(3, 0); expect(slow.end / usual.end).toBeCloseTo(3, 0);
    expect(fast.start / usual.start).toBeCloseTo(0.5, 1);
    expect(Math.abs((slow.contact - stop) / (usual.contact - stop) - 3)).toBeLessThan(0.35);
  });

  it('stops at the end of the phase that was asked for and goes on from there', () => {
    for (const id of ['gruenerWirbel', 'kanzlerKonter', 'bundesadler'] as const) {
      const { lab, run, log } = bench();
      lab.begin(id, 'start'); run(() => lab.paused);
      expect([lab.phase, lab.progress]).toEqual(['start', 1]); expect(log.events.some(({ e }) => meets(e))).toBe(false);
      // nothing moves, and nothing is drawn again
      const { drawn, frames } = log; run(undefined, 0.5); expect(log.drawn - drawn).toBeLessThanOrEqual(1); expect(log.frames).toBe(frames);
      lab.togglePause(); run(() => lab.phase === 'contact'); expect(lab.phase).toBe('contact');
      run(idle(lab)); expect(lab.phase).toBe('idle');

      lab.begin(id, 'contact'); expect(lab.phase).toBe('contact'); expect(lab.progress).toBe(0);
      run(() => lab.paused); expect([lab.phase, lab.progress]).toEqual(['contact', 1]);
      lab.togglePause(); run(() => lab.phase === 'end'); expect(lab.phase).toBe('end');

      const { released } = log; lab.begin(id, 'end'); expect(lab.phase).toBe('end'); expect(log.released).toBe(released + 1);
      run(idle(lab)); expect(lab.phase).toBe('idle');
    }
  });

  it('holds the picture of the contact until it is let go', () => {
    const { lab, run, log } = bench();
    lab.hold = true; lab.begin('torDerEinheit');
    expect(lab.holding).toBe(true); expect(lab.phase).toBe('contact'); expect(lab.progress).toBeCloseTo(0.35);
    run(undefined, 1); expect(lab.progress).toBeCloseTo(0.35); expect(log.picture!.ring).toBeGreaterThan(0);
    // another picture only when something has changed
    const { drawn } = log; run(undefined, 0.5); expect(log.drawn).toBe(drawn); lab.set('light', 1.5); run(undefined, 0.5); expect(log.drawn).toBe(drawn + 1); expect(log.tuning!.light).toBe(1.5);
    lab.togglePause(); expect(lab.hold).toBe(false); run(idle(lab)); expect(lab.phase).toBe('idle');
    lab.setHold(true); expect(lab.holding).toBe(true); lab.setHold(false); expect(lab.holding).toBe(false); expect(lab.phase).toBe('contact');
  });

  it('keeps every knob inside its range and passes it on', () => {
    const { lab, log } = bench('merkel', 'merz', stands, true);
    for (const k of Object.keys(LAB_RANGES) as (keyof LabValues)[]) {
      const [min, max] = LAB_RANGES[k]; lab.set(k, 99999); expect(lab.values[k]).toBe(max); lab.set(k, -5); expect(lab.values[k]).toBe(min);
    }
    lab.preset(); lab.set('motion', 1); expect(log.tuning!.motion, 'less movement was asked for').toBeCloseTo(0.3);
    lab.toggle('calm'); expect(log.tuning!.motion).toBe(1);
    lab.setQuality('low'); expect(log.tuning!.quality).toBe('low'); expect(lab.shown).toBe('low');
    // another move brings its own times, the same one keeps what was set
    lab.set('startTime', 1.2); lab.begin(lab.id); expect(lab.values.startTime).toBe(1.2); lab.begin('neuwahlen'); expect(lab.values.startTime).toBe(WORLD_MOVES.neuwahlen.start);
    lab.fightTimes(); expect(lab.values.startTime).toBeCloseTo(lab.plan!.steps / 60, 2);
  });

  it('takes a level less when the pictures come too slowly, but only in "Auto"', () => {
    const slowly = (l: SkillLab, n: number) => { for (let i = 0; i < n; i++) { if (l.phase === 'idle') l.begin('bundesadler'); l.run(1 / 30); } };
    const a = bench().lab; slowly(a, 70); expect(a.shown).toBe('medium'); slowly(a, 70); expect(a.shown).toBe('low'); slowly(a, 200); expect(a.shown).toBe('low');
    const b = bench().lab; b.setQuality('high'); slowly(b, 300); expect(b.shown).toBe('high');
    // a phone may be slower, but not much
    const c = bench('merz', 'scholz', stands, false, true).lab; for (let i = 0; i < 200; i++) { if (c.phase === 'idle') c.begin('bundesadler'); c.run(1 / 40); } expect(c.shown).toBe('high');
  });

  it('begins anew from both sides and cleans up behind itself', () => {
    const { lab, run, state } = bench();
    lab.begin('zweitstimme'); run(undefined, 0.3); lab.turn();
    expect(lab.phase).toBe('start'); expect(state().f[0].x).toBeGreaterThan(state().f[1].x); expect(state().f[0].facing).toBe(-1);
    run(() => lab.phase === 'contact'); expect(lab.phase).toBe('contact');
    lab.clear(); expect(lab.phase).toBe('idle'); expect(state().f.map((f) => f.state)).toEqual(['IDLE', 'IDLE']); expect(lab.overall).toBe(0);
  });
});

describe('knobs of the skill lab in the picture', () => {
  const puppets = new Map<string, Puppet>(), puppet = (id: string) => { let p = puppets.get(id); if (!p) { p = new Puppet(id); puppets.set(id, p); } return p; };
  beforeAll(() => { readMotion(); });
  /** What an effect of the lab draws on borrowed ground, from the first picture to the last. */
  function show(id: (typeof WORLD_IDS)[number], who: string, foe: string, t: { size: number; particles: number; light: number }) {
    const st = new Stage(puppet(who), puppet(foe), 2), { env } = st, key = lend(env.def[0], id), plan = rehearse(env, key, stands), e = new Easel(st, 'HIGH'), { world } = e.skills, seen: Mark[][] = [];
    world.tune({ size: t.size, motion: 1, shake: 1, contact: WORLD_MOVES[id].contact, end: WORLD_MOVES[id].end }); world.kit.use('high', t.particles, t.light);
    st.s.f[0].x = -plan.gap / 2; st.s.f[1].x = plan.gap / 2; st.s.f[0].energy = 100; perform(st.s, 0, key, env);
    for (let i = 1; i < plan.steps + 90; i++) seen.push(e.paint(st.tick(0, plan.strike >= 0 && i > plan.strike && i <= plan.strike + 3 ? Btn.LP : 0)).filter((m) => m.lab));
    return { seen, plan };
  }
  const wide = (l: Mark[][]) => Math.max(...l.map((m) => (m.length > 3 ? Math.max(...m.map((x) => x.x)) - Math.min(...m.map((x) => x.x)) : 0))), count = (l: Mark[][]) => l.reduce((n, m) => n + m.length, 0);

  it.each(WORLD_IDS)('%s follows size and number of particles on a figure that only borrows it', (id) => {
    const [who, foe] = id === 'neuwahlen' || id === 'ampelkrise' ? ['gysi', 'merz'] : ['wagenknecht', 'soeder'];
    const usual = show(id, who, foe, { size: 1, particles: 1, light: 1 }), much = show(id, who, foe, { size: 2, particles: 2, light: 2 }), little = show(id, who, foe, { size: 0.4, particles: 0, light: 0 });
    expect(usual.plan.met).toBe(true);
    for (const { seen, plan } of [usual, much, little]) {
      // something is to be seen before and after the contact, and nothing without a place
      expect(count(seen.slice(0, plan.steps)), 'before').toBeGreaterThan(5); expect(count(seen.slice(plan.steps, plan.steps + 20)), 'after').toBeGreaterThan(5);
      for (const m of seen.flat()) expect(Number.isFinite(m.x + m.y + m.z + m.r + m.a), `${m.kind}`).toBe(true);
    }
    expect(count(much.seen)).toBeGreaterThan(count(usual.seen)); expect(count(little.seen)).toBeLessThan(count(usual.seen));
    expect(wide(much.seen)).toBeGreaterThan(wide(usual.seen) * 1.1); expect(wide(little.seen)).toBeLessThan(wide(usual.seen));
  });
});
