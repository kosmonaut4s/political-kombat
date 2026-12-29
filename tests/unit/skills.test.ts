import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHARACTER_IDS, getCharacter } from '@/game/characters/roster';
import { ultimate, ULTIMATES } from '@/game/characters/ultimates';
import { Btn, type MatchState } from '@/game/combat/types';
import { AZURE, GOLD, GREEN, LAVA } from '@/game/effects/skills/given';
import { Track } from '@/game/effects/skills/brush';
import type { Act, Anchors } from '@/game/effects/skills/look';
import { LOOKS, lookOf } from '@/game/effects/skills/looks';
import { WORLD_IDS, WORLD_MOVES, type WorldMoveId } from '@/game/effects/world/moves';
import { rng } from '@/game/effects/skills/noise';
import { Easel, type Mark } from './easel';
import { Puppet, readMotion, type Shown, Stage } from './stage';

const { SPECIAL, RIGHT, DOWN, BLOCK, LP, HP, LK } = Btn;
const SPECIALS = [['sp0', 0], ['sp1', RIGHT], ['sp2', DOWN]] as const, FOE = (id: string) => (id === 'merkel' ? 'merz' : 'merkel');
const puppets = new Map<string, Puppet>(), puppet = (id: string) => { let p = puppets.get(id); if (!p) { p = new Puppet(id); puppets.set(id, p); } return p; };

beforeAll(() => { readMotion(); });
// sparks are scattered at random: the same scatter every time
beforeEach(() => { vi.spyOn(Math, 'random').mockImplementation(rng(7)); });
afterEach(() => { vi.restoreAllMocks(); });

const p = new Vector3(), way = new Vector3(), q = new Vector3();
function toLine(m: Mark, from: Vector3, to: Vector3): number {
  p.set(m.x, m.y, m.z); way.copy(to).sub(from);
  return p.distanceTo(q.copy(from).addScaledVector(way, Math.min(1, Math.max(0, p.clone().sub(from).dot(way) / Math.max(1e-9, way.lengthSq())))));
}
const BONES = (a: Anchors) => [[a.hips, a.chest], [a.chest, a.head], [a.chest, a.elbow], [a.elbow, a.hand], [a.hand, a.tip], [a.chest, a.offElbow], [a.offElbow, a.off], [a.hips, a.knee], [a.knee, a.foot], [a.hips, a.offKnee], [a.offKnee, a.offFoot]] as const;
/** Metres from something that is drawn to the bones of a figure or to what it holds. */
const toBody = (m: Mark, a: Anchors) => Math.min(...BONES(a).map(([x, y]) => toLine(m, x, y)));
const from = (m: Mark, t: Vector3) => Math.hypot(m.x - t.x, m.y - t.y, m.z - t.z);
const mean = (l: number[]) => l.reduce((s, x) => s + x, 0) / Math.max(1, l.length), most = (l: number[]) => Math.max(0, ...l);
const START = -0.7;

interface Picture { now: Shown; marks: Mark[]; e: Easel; i: number; cast: Mark[]; flight: Mark[]; burst: Mark[]; me: Anchors; foe: Anchors }
interface Play { gap?: number; frames?: number; theirs?: (i: number) => number; setup?: (s: MatchState) => void; quality?: 'LOW' | 'HIGH' }
/** Plays one attack of the first fighter and shows what is drawn in every picture. `see` returns true when it has seen enough. */
function play(id: string, foe: string, mine: (i: number) => number, see: (x: Picture, st: Stage) => boolean | void, { gap = 1.4, frames = 130, theirs = () => 0, setup, quality = 'HIGH' }: Play = {}) {
  const st = new Stage(puppet(id), puppet(foe), gap, setup), e = new Easel(st, quality), by = (l: Mark[], k: Mark['by']) => l.filter((m) => m.by === k);
  for (let i = 0; i < frames; i++) {
    const now = st.tick(mine(i), theirs(i)), marks = e.paint(now);
    if (see({ now, marks, e, i, cast: by(marks, 'cast'), flight: by(marks, 'flight'), burst: by(marks, 'burst'), me: e.actors[0].at, foe: e.actors[1].at }, st)) return;
  }
}
const press = (mask: number) => (i: number) => (i >= 3 && i < 6 ? mask : 0);
const of = (l: Mark[], ...kinds: string[]) => l.filter((m) => kinds.includes(m.kind));

describe('effects of all skills', () => {
  it('every special and every finisher has a look of its own, and what strikes shows its contact', () => {
    const used = new Set<string>();
    for (const c of CHARACTER_IDS.map(getCharacter)) {
      for (const m of [...c.specials, ...c.combos.flatMap((r) => (r.ender ? [r.ender] : []))]) {
        expect(lookOf(m), `${c.id} ${m.name}`).toBeDefined(); used.add(m.look!);
        const l = lookOf(m)!;
        expect(l.world ?? l.cast ?? l.flight, `${c.id} ${m.name}: nothing is seen while it runs`).toBeDefined();
        if (m.hits.length || m.projectile) expect(l.world ?? l.hit, `${c.id} ${m.name}: nothing is seen at the contact`).toBeDefined();
      }
      if (c.answer?.look) used.add(c.answer.look);
      used.add(ultimate(c.id)!.look!);
      for (const f of c.finishers) { expect(LOOKS[f.look]?.hit ?? LOOKS[f.look]?.world, `${c.id} ${f.name}`).toBeDefined(); used.add(f.look); }
    }
    expect(Object.keys(LOOKS).filter((k) => !used.has(k)), 'looks nobody uses').toEqual([]);
  });

  it.each(CHARACTER_IDS)('%s: what a special draws hangs on the bones', (id) => {
    for (const [name, mask] of SPECIALS) {
      const been: Vector3[] = [];
      let pictures = 0;
      play(id, FOE(id), press(SPECIAL | mask), ({ now, cast, e, i, me: at }) => {
        const f = now.s.f[0], m = f.state === 'ATTACKING' ? e.actors[0].def.moves[f.move!] : undefined, mine = cast.filter((x) => x.kind !== 'lamp');
        been.unshift(at.tip.clone()); been.length = Math.min(been.length, 24);
        if (!m || !mine.length) return;
        // a trail lies where fist, foot or tool have just been, light from above and marks on the floor belong to whoever stands there, and a dash or a passage lies on the way that was gone
        const lies = (x: Mark) => Math.abs(x.x - at.floor.x), onWay = (x: Mark) => Math.hypot(Math.max(0, Math.min(START, at.floor.x) - x.x, x.x - Math.max(START, at.floor.x)), Math.max(0, x.y - at.tall), Math.max(0, Math.abs(x.z) - 0.6));
        const off = (x: Mark) => Math.min(toBody(x, at), ...been.map((t) => from(x, t)), x.y < 0.12 || x.kind === 'cone' ? lies(x) : 9, m.teleport || m.anim === 'rush' ? onWay(x) : 9);
        const far = mine.map(off).sort((a, b) => a - b), where = `${name} ${m.look}, picture ${i}`;
        pictures++;
        expect(far[0], `${where}: nearest mark, metres from the body`).toBeLessThan(0.3);
        expect(far[far.length >> 1], `${where}: middle of all marks`).toBeLessThan(0.7);
        expect(far[far.length - 1], `${where}: farthest mark`).toBeLessThan(1.6);
      }, { setup: (s) => { s.f[0].x = START; s.f[1].x = START + 1.4; } });
      expect(pictures, `${id} ${name}`).toBeGreaterThan(10);
    }
  });

  it.each(CHARACTER_IDS)('%s: a contact is drawn and lit where the blow meets the body of the opponent', (id) => {
    for (const [name, mask] of SPECIALS) for (const gap of [0.95, 1.3, 2.2, 3.2]) {
      play(id, FOE(id), press(SPECIAL | mask), ({ now, burst, e, i, foe }) => {
        for (const h of now.events) if (h.t === 'hit' && h.by === 0) {
          const m = e.actors[0].def.moves[h.move], where = `${name} ${m.look}, ${gap} m, picture ${i}`, mine = burst.filter((x) => !['lamp', 'thrown'].includes(x.kind) && x.y > 0.12);
          expect(mine.length, where).toBeGreaterThan(0);
          expect(Math.min(...mine.map((x) => toBody(x, foe))), `${where}: from the opponent, metres`).toBeLessThan(0.45);
          if (!m.projectile) expect(Math.min(...mine.map((x) => Math.hypot(x.x - e.struck.x, x.y - e.struck.y))), `${where}: from the striking point, metres`).toBeLessThan(0.12);
          const lamps = of(burst, 'lamp').map((l) => ({ ...l, z: 0 }));
          expect(lamps.length, `${where}: light`).toBeGreaterThan(0);
          expect(Math.min(...lamps.map((x) => toBody(x, foe))), `${where}: light, metres from the opponent`).toBeLessThan(0.75);
        }
      }, { gap });
    }
  });

  it.each(CHARACTER_IDS)('%s: an interrupted special takes its effect with it', (id) => {
    for (const [name, mask] of SPECIALS) {
      let cut = -1, before = 0, left = 0;
      play(id, FOE(id), press(SPECIAL | mask), ({ now, cast, e, i }, st) => {
        const f = now.s.f[0], m = f.state === 'ATTACKING' ? e.actors[0].def.moves[f.move!] : undefined, mine = cast.filter((x) => x.kind !== 'thrown');
        if (cut < 0 && m && f.mf >= Math.max(8, Math.min(m.startup, m.projectile?.at ?? 99) - 2)) {
          before = mine.length; cut = i;
          Object.assign(st.s.f[0], { state: 'HITSTUN', sf: 0, stun: 40, move: null, mf: 0, y: 0, vx: 0, vy: 0 });
        } else if (cut >= 0 && i === cut + 12) { left = mine.length; return true; }
        return false;
      });
      expect(before, `${name}: drawn before`).toBeGreaterThan(0);
      expect(left, `${name}: still drawn 12 pictures later`).toBe(0);
    }
  });

  it.each(CHARACTER_IDS)('%s: every special is seen on the lowest quality as well', (id) => {
    for (const [name, mask] of SPECIALS) {
      let cast = 0, met = 0, hits = 0;
      play(id, FOE(id), press(SPECIAL | mask), (x) => {
        cast = Math.max(cast, x.cast.length + x.flight.length);
        for (const h of x.now.events) if (h.t === 'hit' && h.by === 0) { hits++; if (x.burst.length > 0) met++; }
      }, { gap: 1.1, quality: 'LOW' });
      expect(cast, `${name}: while it runs`).toBeGreaterThan(3);
      expect(met, `${name}: contacts`).toBe(hits);
    }
  });

  it.each(CHARACTER_IDS)('%s: at another place of the stage exactly the same is drawn there', (id) => {
    const MOVE = 1.7;
    for (const [name, mask] of SPECIALS) {
      const st = new Stage(puppet(id), puppet(FOE(id)), 1.4), here = new Easel(st), there = new Easel(st, 'HIGH', MOVE);
      for (let i = 0; i < 90; i++) {
        const now = st.tick(press(SPECIAL | mask)(i), 0), [a, b] = [here, there].map((e) => { vi.spyOn(Math, 'random').mockImplementation(rng(i + 5)); return e.paint(now); });
        expect(b.map((m) => m.kind), `${name}, picture ${i}`).toEqual(a.map((m) => m.kind));
        const off = a.map((m, k) => Math.hypot(b[k].x - m.x - MOVE, b[k].y - m.y, b[k].z - m.z));
        expect(Math.max(0, ...off), `${name}, picture ${i}: ${a[off.indexOf(Math.max(...off))]?.kind}`).toBeLessThan(0.001);
      }
    }
  });
});

/** What an effect of the lab has drawn: props by name, everything else by the kind of stroke. */
const things = (l: Mark[], ...names: string[]) => l.filter((m) => m.lab && names.includes(m.prop ?? m.kind));
const hitBy0 = (now: Shown) => now.events.some((x) => x.t === 'hit' && x.by === 0);
const attack = (now: Shown, e: Easel) => { const f = now.s.f[0]; return f.state === 'ATTACKING' ? e.actors[0].def.moves[f.move!] : undefined; };

describe('the eight skills of the effect lab', () => {
  it('all sixteen moves of the lab are used by the game, each by somebody', () => {
    const used = new Set<WorldMoveId>();
    for (const l of Object.values(LOOKS)) if (l.world) used.add(l.world.id);
    expect([...used].sort()).toEqual([...WORLD_IDS].sort()); expect(WORLD_IDS).toHaveLength(16);
  });

  it('Kanzlerblock: energy at the hands, a shield that goes along with the body and takes a blow, then a pressure wave', () => {
    expect(lookOf(getCharacter('scholz').specials[2])).toBe(LOOKS.block); expect(LOOKS.block.tint).toBe(AZURE);
    const wave: number[] = []; let hands = 0, shield = 0, felt = 0, met = -1, gone = -1;
    play('scholz', 'merkel', press(SPECIAL | DOWN), ({ now, marks, cast, burst, e, i, me }) => {
      const m = attack(now, e), [s] = things(cast, 'barrier');
      if (m && things(cast, 'aura').some((x) => from(x, me.hand) < 0.12)) hands++;
      if (m && s && met < 0) { shield++; expect((s.x - me.hand.x) * me.dir, `picture ${i}: the shield stands in front of the hand`).toBeGreaterThan(0.05); expect(Math.abs(s.x - me.hand.x)).toBeLessThan(0.4); expect(Math.abs(s.y - me.hand.y), `picture ${i}: at its height`).toBeLessThan(0.3); }
      // the blow of the opponent goes into the shield and does not end the attack
      if (now.events.some((x) => x.t === 'armor' && x.who === 0)) { felt++; expect(now.s.f[0].state).toBe('ATTACKING'); expect(burst.length, 'the shield answers the blow').toBeGreaterThan(0); }
      if (met < 0 && hitBy0(now)) met = i;
      if (met >= 0) { wave.push(most(things(burst, 'wave').map((x) => x.r))); if (gone < 0 && !marks.some((x) => x.lab)) gone = i; }
    }, { gap: 1.25, theirs: (i) => (i >= 6 && i < 8 ? LP : 0), frames: 170 });
    expect(hands, 'pictures with energy at the hand').toBeGreaterThan(8); expect(shield).toBeGreaterThan(5); expect(felt, 'blows taken by the shield').toBe(1);
    expect(met, 'it has met the opponent').toBeGreaterThan(0); expect(most(wave) - wave[0], 'the pressure wave runs outwards, metres').toBeGreaterThan(0.5); expect(gone, 'afterwards nothing is left').toBeGreaterThan(met);
  });

  it('Grüner Wirbel: the wind turns round the body, travels to the opponent, and a green wave breaks loose there', () => {
    expect(lookOf(getCharacter('habeck').specials[0])).toBe(LOOKS.spiral); expect(LOOKS.spiral.tint).toBe(GREEN);
    let round = 0, met = -1, last = -9, flown = 0; const wave: number[] = [], states = new Set<string>();
    play('habeck', 'merkel', press(SPECIAL), ({ now, cast, flight, burst, i, me }) => {
      const [pr] = now.s.proj, h = things(cast, 'curl');
      if (h.length && !pr && met < 0 && now.s.f[0].state === 'ATTACKING') { round++; expect(most(h.map((x) => Math.abs(x.x - me.chest.x))), `picture ${i}: the whirl is round the body`).toBeLessThan(0.35); }
      if (pr && things(flight, 'curl').length && met < 0) {
        const x = mean(things(flight, 'curl').map((v) => v.x));
        // it starts at the body and never leaps
        if (last > -9) expect(Math.abs(x - last), `picture ${i}: metres per picture`).toBeLessThan(0.25);
        last = x; flown++; if (pr.age > 14) expect(Math.abs(x - pr.x), `picture ${i}: the whirl is where the blow is`).toBeLessThan(0.12);
      }
      if (met < 0 && hitBy0(now)) met = i;
      if (met >= 0) { wave.push(most(things(burst, 'wave').map((x) => x.r))); states.add(now.s.f[1].state); }
    }, { gap: 3 });
    expect(round, 'pictures round the body').toBeGreaterThan(6); expect(flown).toBeGreaterThan(12); expect(met).toBeGreaterThan(0);
    expect(most(wave) - wave[0], 'the wave runs outwards, metres').toBeGreaterThan(0.8); expect([...states].some((x) => x === 'HITSTUN' || x === 'LAUNCHED'), 'the opponent reacts').toBe(true);
  });

  it('Schwarzfels-Schlag: rocks gather at the hammer and go along with it, a dark trail, splinters and a wave over the floor, the opponent flies', () => {
    expect(lookOf(getCharacter('merz').specials[2])).toBe(LOOKS.rock); expect(LOOKS.rock.tint).toBe(LAVA);
    const near: number[] = [], tips: Vector3[] = []; let met = -1, trail = 0, splinters = 0, wave = 0, launched = false;
    play('merz', 'merkel', press(SPECIAL | DOWN), ({ now, cast, burst, e, me }) => {
      const m = attack(now, e), f = now.s.f[0], rocks = things(cast, 'rock');
      if (m && met < 0 && rocks.length && f.mf <= m.startup) { near.push(mean(rocks.map((x) => from(x, me.tip)))); tips.push(me.tip.clone()); }
      if (m && f.mf > m.startup * 0.6 && things(cast, 'band').length) trail++;
      if (met < 0 && hitBy0(now)) met = 1;
      if (met >= 0) { splinters = Math.max(splinters, things(burst, 'rock').length); wave = Math.max(wave, ...things(burst, 'wave').filter((x) => x.y < 0.12).map((x) => x.r)); launched ||= now.s.f[1].state === 'LAUNCHED'; }
    }, { gap: 1.2 });
    expect(near.length).toBeGreaterThan(8); expect(most(near.slice(-4)), 'at the blow they are at the hammer').toBeLessThan(0.75); expect(near[0], 'they close in on it').toBeGreaterThan(near[near.length - 1]);
    expect(tips[0].distanceTo(tips[tips.length - 1]), 'way of the hammer, metres').toBeGreaterThan(0.3); expect(trail, 'pictures with a trail').toBeGreaterThan(3);
    expect(splinters).toBeGreaterThan(12); expect(wave, 'wave over the floor, metres').toBeGreaterThan(1.4); expect(launched).toBe(true);
  });

  it('Kanzler-Konter: gold round the whole body, the blow is caught, the picture stands still, and a golden wave answers', () => {
    expect(lookOf(getCharacter('merkel').specials[2])).toBe(LOOKS.riposte); expect(LOOKS.riposte.tint).toBe(GOLD); expect(LOOKS.riposte.punch, 'jolt of the camera').toBeGreaterThan(0.5);
    let low = 9, high = 0, caught = -1, still = 0, met = -1, grip = 9, dark = 0; const wave: number[] = [];
    play('merkel', 'merz', press(SPECIAL | DOWN), ({ now, cast, burst, e, i, me }, st) => {
      if (caught < 0 && now.s.f[0].state === 'ATTACKING') for (const x of cast) if (x.kind !== 'lamp') { low = Math.min(low, x.y); high = Math.max(high, x.y); }
      if (now.events.some((x) => x.t === 'parry' && x.who === 0)) { caught = i; expect(burst.length, 'light at the hand that catches').toBeGreaterThan(0); grip = Math.min(...of(burst, 'ring', 'glow').map((x) => Math.hypot(x.x - st.p[0].body.catch.at.x, x.y - st.p[0].body.catch.at.y))); }
      if (caught >= 0 && met < 0 && now.s.freeze > 0) still++;
      if (caught >= 0 && met < 0 && hitBy0(now)) met = i;
      if (met >= 0) wave.push(most(things(burst, 'wave').filter((x) => x.y < 0.12).map((x) => x.r)));
      dark = Math.max(dark, e.skills.dim); expect(me.tall).toBeGreaterThan(1.5);
    }, { gap: 0.95, theirs: (i) => (i >= 9 && i < 12 ? HP : 0) });
    expect(low, 'from the feet').toBeLessThan(0.2); expect(high, 'to the head').toBeGreaterThan(1.4); expect(dark, 'the scene becomes darker').toBeGreaterThan(0.35);
    expect(caught, 'the blow was caught').toBeGreaterThan(0); expect(grip, 'light at the hand, metres').toBeLessThan(0.1); expect(still, 'pictures that stand still').toBeGreaterThanOrEqual(12);
    expect(met, 'the answer has met').toBeGreaterThan(caught); expect(most(wave), 'golden wave over the floor, metres').toBeGreaterThan(2);
  });

  it('Aktenlawine: files whirl round the hand, a pile of them falls on the opponent and bursts', () => {
    let hand = 0, met = -1, spread = 0, high = 0;
    play('gysi', 'merkel', press(SPECIAL | DOWN), ({ now, cast, flight, burst, i, me }) => {
      const mine = things(cast, 'doc'); if (mine.length && met < 0) { hand++; expect(Math.min(...mine.map((x) => from(x, me.hand))), `picture ${i}`).toBeLessThan(0.7); }
      const [pr] = now.s.proj; for (const x of things(flight, 'doc')) high = Math.max(high, x.y); if (pr && things(flight, 'doc').length) expect(Math.abs(mean(things(flight, 'doc').map((x) => x.x)) - pr.x)).toBeLessThan(0.25);
      if (met < 0 && hitBy0(now)) met = i;
      const l = things(burst, 'doc'); if (l.length) spread = Math.max(spread, most(l.map((x) => x.x)) - Math.min(...l.map((x) => x.x)));
    }, { gap: 2.4 });
    expect(hand).toBeGreaterThan(8); expect(high, 'it comes from above, metres').toBeGreaterThan(3); expect(met).toBeGreaterThan(0); expect(spread, 'the files fly apart, metres').toBeGreaterThan(1.5);
  });

  it('Schuldenbremse: a brake disc grows at the hand, slides over the floor and grips', () => {
    let round = 0, met = -1, flown = 0;
    play('lindner', 'merkel', press(SPECIAL), ({ now, cast, flight, burst, i }) => {
      if (things(cast, 'disc').length) round++;
      const [d] = things(flight, 'disc'), [pr] = now.s.proj; if (d && pr) { flown++; expect(d.y - 0.5, `picture ${i}: it runs on the floor`).toBeLessThan(0.08); if (pr.age > 14) expect(Math.abs(d.x - pr.x)).toBeLessThan(0.12); }
      if (met < 0 && hitBy0(now)) { met = i; } if (met >= 0 && i === met + 6) expect(things(burst, 'beam').length, 'the brake shoes glow').toBeGreaterThan(3);
    }, { gap: 3 });
    expect(round).toBeGreaterThan(8); expect(flown).toBeGreaterThan(8); expect(met).toBeGreaterThan(0);
  });

  it('Ampelkrise ends a combo: a traffic light at the hand, red, yellow and green burst one after the other', () => {
    let lamps = 0, met = -1, parts = 0;
    play('scholz', 'merkel', (i) => (i >= 3 && i < 5 ? LP : i >= 13 && i < 15 ? LP : i >= 24 && i < 26 ? HP : 0), ({ now, cast, burst, i }) => {
      if (now.s.f[0].move === 's1' && things(cast, 'ball').length === 3) lamps++;
      if (met < 0 && now.events.some((x) => x.t === 'hit' && x.by === 0 && x.move === 's1')) met = i;
      if (met >= 0) parts = Math.max(parts, things(burst, 'beam').length);
    }, { gap: 0.95 });
    expect(lamps, 'pictures with three lamps').toBeGreaterThan(5); expect(met).toBeGreaterThan(0); expect(parts).toBeGreaterThan(40);
  });

  it('Zweitstimme ends a combo: a ballot paper appears, and the blow makes the cross on it', () => {
    let paper = 0, met = -1, cross = 0;
    play('lindner', 'merkel', (i) => (i >= 3 && i < 5 ? LP : i >= 13 && i < 15 ? LK : i >= 27 && i < 29 ? LP : i >= 39 && i < 41 ? HP : 0), ({ now, cast, burst, i }) => {
      if (now.s.f[0].move === 'l2' && things(cast, 'ballot').length === 1) { paper++; expect(things(cast, 'block').length, 'not marked yet').toBe(0); }
      if (met < 0 && now.events.some((x) => x.t === 'hit' && x.by === 0 && x.move === 'l2')) met = i;
      if (met >= 0) cross = Math.max(cross, things(burst, 'block').length);
    }, { gap: 0.95 });
    expect(paper).toBeGreaterThan(5); expect(met).toBeGreaterThan(0); expect(cross, 'strokes of the cross').toBe(2);
  });
});

describe('the closing words', () => {
  const films = CHARACTER_IDS.map(getCharacter).flatMap((c) => c.finishers.filter((f) => LOOKS[f.look].world).map((f) => [c.id, f.name, f.look] as const));
  it('some of them gather an effect of the lab', () => { expect(films.length).toBeGreaterThan(1); });
  it.each(films)('%s, %s: cut short before the blow, the film takes along what was gathering for it', (id, _name, look) => {
    const st = new Stage(puppet(id), puppet(FOE(id)), 2), e = new Easel(st), now = st.tick(0, 0), camera = new PerspectiveCamera(30, 16 / 9), { world } = e.skills;
    e.paint(now);
    const [me, foe] = e.actors, c: Act = { a: me.at, foe: foe.at, c: GOLD, dir: 1, p: 0, since: -999, x: 0, f: 0, dt: 1 / 60, trail: new Track() };
    const show = (pictures: number, film: boolean) => { for (let i = 0; i < pictures; i++) { if (film) { c.f++; c.p = Math.min(1, c.f / 92); c.since = c.f - 92; } e.marks = []; e.skills.update(camera, now.s, now.s, 1, 1 / 60, e.actors, false, film ? { look: LOOKS[look], c } : null); } return e.marks.filter((m) => m.lab).length; };
    expect(show(70, true), 'it gathers').toBeGreaterThan(0);
    show(15, false); expect(show(1, false), 'left at the side of the winner').toBe(0); expect(world.busy).toBe(false);
    // a blow that has landed dies away in its own time
    c.f = 0; show(92, true); e.skills.strike(LOOKS[look], foe.at.chest.x, foe.at.chest.y, 1, 1, '#ffffff', foe.at, me.at); show(2, true);
    show(15, false); expect(show(1, false), 'the blow is still seen').toBeGreaterThan(0); show(240, false); expect(world.busy).toBe(false);
  });
});

describe('the ultimates', () => {
  interface Seen { /** marks of the lab in the picture before the first blow */ ready: Mark[]; early: Mark[]; hit: Mark[]; late: Mark[]; dark: number; met: number; gone: number; most: number; caster: number; middle: number; struck: Vector3 }
  const seen = new Map<string, Seen>();
  const run = (id: string): Seen => {
    const known = seen.get(id); if (known) return known;
    const r: Seen = { ready: [], early: [], hit: [], late: [], dark: 0, met: -1, gone: -1, most: 0, caster: 0, middle: 0, struck: new Vector3() };
    play(id, FOE(id), press(SPECIAL | BLOCK), ({ now, marks, e, i, me, foe }) => {
      const l = marks.filter((m) => m.lab), m = attack(now, e), f = now.s.f[0];
      r.dark = Math.max(r.dark, e.skills.dim); r.most = Math.max(r.most, marks.length);
      if (r.met < 0 && m?.flash) { if (f.mf === Math.round(m.startup * 0.3)) r.early = l; r.ready = l; r.caster = me.chest.x; r.middle = (me.chest.x + foe.chest.x) / 2; }
      if (r.met < 0 && hitBy0(now)) { r.met = i; r.struck.copy(e.struck); expect(Math.min(...l.filter((x) => x.y > 0.2).map((x) => toBody(x, foe))), 'the first blow is seen on the body of the opponent').toBeLessThan(0.45); }
      if (i === r.met + 8) r.hit = l; if (i === r.met + 60) r.late = l;
      if (r.met >= 0 && r.gone < 0 && !l.length) r.gone = i;
    }, { gap: 1.8, frames: 380, setup: (s) => { s.f[0].energy = 100; } });
    seen.set(id, r); return r;
  };
  const top = (l: Mark[]) => most(l.map((x) => x.y)), centre = (l: Mark[]) => mean(l.map((x) => x.x));

  it.each(CHARACTER_IDS)('%s: grows during the preparation, darkens the scene, meets, and leaves nothing behind', (id) => {
    const r = run(id);
    expect(r.met, 'it has met').toBeGreaterThan(0); expect(r.dark).toBeGreaterThan(0.4); expect(r.dark).toBeLessThan(0.6);
    expect(r.ready.length, 'more at the end of the preparation than at its beginning').toBeGreaterThanOrEqual(r.early.length); expect(r.hit.length).toBeGreaterThan(20);
    expect(r.gone, 'pictures until everything has gone').toBeGreaterThan(r.met); expect(r.gone - r.met).toBeLessThan(240); expect(r.most, 'strokes in one picture').toBeLessThan(1500);
  });
  it.each(CHARACTER_IDS)('%s: its props are the ones of the move', (id) => {
    const r = run(id), { move } = ULTIMATES[id], all: Record<string, () => void> = {
      torDerEinheit: () => { expect(things(r.ready, 'gate')).toHaveLength(1); expect(Math.abs(centre(things(r.ready, 'gate')) - r.middle)).toBeLessThan(0.4); expect(things(r.hit, 'beam'), 'a ray from every pillar').toHaveLength(6); },
      bundesadler: () => { expect(things(r.ready, 'feather').length).toBeGreaterThan(24); expect(top(things(r.ready, 'feather')), 'over the head').toBeGreaterThan(2); expect(Math.abs(centre(things(r.early, 'feather')) - r.caster), 'over whoever calls it').toBeLessThan(0.6); expect(centre(things(r.hit, 'feather')), 'later over the opponent').toBeGreaterThan(r.middle); },
      misstrauensvotum: () => { expect(things(r.ready, 'board')).toHaveLength(1); expect(things(r.ready, 'dot')).toHaveLength(96); expect(things(r.hit, 'mist').length, 'votes on their way').toBeGreaterThan(4); },
      bundestagsbeben: () => { expect(things(r.ready, 'solid').length).toBeGreaterThan(150); expect(top(things(r.late, 'solid')), 'the seats take off').toBeGreaterThan(top(things(r.early, 'solid')) + 1.2); expect(things(r.hit, 'glint').length, 'cracks in the floor').toBeGreaterThan(40); },
      sondervermoegen: () => { expect(things(r.ready, 'coin').length).toBeGreaterThan(40); expect(things(r.ready, 'note').length).toBeGreaterThan(20); expect(centre(things(r.ready, 'coin')), 'the tornado has gone over to the opponent').toBeGreaterThan(centre(things(r.early, 'coin')) + 0.6); },
      koalitionsbruch: () => { const wide = (l: Mark[]) => most(l.map((x) => x.x)) - Math.min(...l.map((x) => x.x)); expect(things(r.ready, 'mist')).toHaveLength(6); expect(wide(things(r.early, 'mist')), 'three pillars meet').toBeGreaterThan(wide(things(r.ready, 'mist')) + 0.5); expect(things(r.hit, 'crystal').length, 'splinters').toBeGreaterThan(60); },
      neuwahlen: () => { expect(things(r.ready, 'urn')).toHaveLength(1); expect(things(r.ready, 'slip').length).toBeGreaterThan(40); expect(top(things(r.ready, 'slip')), 'the votes whirl up').toBeGreaterThan(2); },
      artikelEins: () => { expect(things(r.ready, 'book')).toHaveLength(1); const [d] = things(r.hit, 'dome'); expect(Math.abs(d.x - r.caster), 'the dome is over whoever calls it').toBeLessThan(0.35); expect(d.r).toBeGreaterThan(0.8); },
    };
    expect(WORLD_MOVES[move].ultimate).toBe(true); all[move]();
  });
  it('on the lowest quality they use fewer parts, but every one is there', () => {
    for (const id of ['merkel', 'soeder', 'merz', 'weidel', 'pistorius', 'lindner', 'scholz', 'habeck']) {
      let n = 0, props = 0;
      play(id, FOE(id), press(SPECIAL | BLOCK), ({ marks, i }) => { const l = marks.filter((m) => m.lab); n = Math.max(n, l.length); props = Math.max(props, l.filter((m) => m.kind === 'thing').length); return i > 120; }, { gap: 1.8, setup: (s) => { s.f[0].energy = 100; }, quality: 'LOW' });
      expect(n, id).toBeLessThan(run(id).most * 0.75); expect(props, id).toBeGreaterThan(0);
    }
  });
});
